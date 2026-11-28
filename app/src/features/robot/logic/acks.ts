/**
 * Seq/ack bookkeeping for the WebSocket, as plain data.
 *
 * Every `cmd` with `seq ≠ 0` sits in `pending` until the robot's `{"t":"ack","seq":n}` arrives
 * (→ acked or failed with its `err`) or the timeout passes (→ failed, `timeout`). Nothing is
 * ever assumed to have worked. `seq` 0 is fire-and-forget (`input` at 10 Hz) and never enters
 * the book.
 */

export const ACK_TIMEOUT_MS = 2000;
/** The firmware's seq is a u32; 0 is reserved for fire-and-forget. */
const U32 = 0x1_0000_0000;

export type Pending<M = unknown> = { seq: number; sentAt: number; meta: M };
export type AckBook<M = unknown> = { nextSeq: number; pending: readonly Pending<M>[] };

export type Settled<M = unknown> =
  | { seq: number; meta: M; outcome: 'acked'; latencyMs: number }
  | { seq: number; meta: M; outcome: 'failed'; error: string };

export function createBook<M>(startSeq = 1): AckBook<M> {
  return { nextSeq: startSeq >>> 0 || 1, pending: [] };
}

export function nextSeqAfter(seq: number): number {
  const n = (seq + 1) % U32;
  return n === 0 ? 1 : n;
}

/** Allocates a seq and records it as pending. */
export function register<M>(book: AckBook<M>, meta: M, now: number): { book: AckBook<M>; seq: number } {
  const seq = book.nextSeq;
  return { seq, book: { nextSeq: nextSeqAfter(seq), pending: [...book.pending, { seq, sentAt: now, meta }] } };
}

/** Applies an ack. An ack for an unknown (already expired) seq is ignored. */
export function settle<M>(
  book: AckBook<M>,
  ack: { seq: number; ok: boolean; err?: string },
  now: number,
): { book: AckBook<M>; settled: Settled<M> | null } {
  const entry = book.pending.find((p) => p.seq === ack.seq);
  if (!entry) return { book, settled: null };
  const rest = book.pending.filter((p) => p.seq !== ack.seq);
  const settled: Settled<M> = ack.ok
    ? { seq: entry.seq, meta: entry.meta, outcome: 'acked', latencyMs: Math.max(0, now - entry.sentAt) }
    : { seq: entry.seq, meta: entry.meta, outcome: 'failed', error: ack.err || 'unknown' };
  return { book: { ...book, pending: rest }, settled };
}

/** Everything older than `timeoutMs` fails with `timeout`. */
export function expire<M>(
  book: AckBook<M>,
  now: number,
  timeoutMs = ACK_TIMEOUT_MS,
): { book: AckBook<M>; expired: Settled<M>[] } {
  const expired: Settled<M>[] = [];
  const keep: Pending<M>[] = [];
  for (const p of book.pending) {
    if (now - p.sentAt >= timeoutMs) expired.push({ seq: p.seq, meta: p.meta, outcome: 'failed', error: 'timeout' });
    else keep.push(p);
  }
  return expired.length ? { book: { ...book, pending: keep }, expired } : { book, expired };
}

/** The socket closed: whatever was in flight will never be acked. */
export function failAll<M>(book: AckBook<M>, error: string): { book: AckBook<M>; failed: Settled<M>[] } {
  const failed = book.pending.map((p): Settled<M> => ({ seq: p.seq, meta: p.meta, outcome: 'failed', error }));
  return { book: { ...book, pending: [] }, failed };
}

/** A transport failure counts towards "the link is gone"; a robot's `err` does not. */
export const isTransportError = (error: string) => error === 'timeout' || error === 'closed' || error === 'offline';
