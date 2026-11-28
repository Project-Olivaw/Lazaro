import { describe, expect, it } from 'vitest';

import { ACK_TIMEOUT_MS, createBook, expire, failAll, isTransportError, nextSeqAfter, register, settle } from './acks';
import { ACK_VISIBLE_MS, FAIL_VISIBLE_MS, begin, prune, resolve, statusOf, type ActionBook } from './actions';
import { ackMessage } from './errors';

describe('ack book: pending → acked / failed / timeout', () => {
  it('allocates increasing seqs starting at 1 and never 0', () => {
    let book = createBook<string>();
    const seqs: number[] = [];
    for (const m of ['a', 'b', 'c']) {
      const r = register(book, m, 0);
      book = r.book;
      seqs.push(r.seq);
    }
    expect(seqs).toEqual([1, 2, 3]);
    expect(book.pending).toHaveLength(3);
    expect(nextSeqAfter(0xffff_ffff)).toBe(1);
    expect(createBook(0).nextSeq).toBe(1);
  });

  it('an ok ack settles as acked with latency; a failed ack carries the robot err', () => {
    let book = createBook<string>();
    ({ book } = register(book, 'wake', 1000));
    ({ book } = register(book, 'skill', 1010));
    const a = settle(book, { seq: 1, ok: true, err: '' }, 1042);
    expect(a.settled).toEqual({ seq: 1, meta: 'wake', outcome: 'acked', latencyMs: 42 });
    const b = settle(a.book, { seq: 2, ok: false, err: 'busy' }, 1100);
    expect(b.settled).toEqual({ seq: 2, meta: 'skill', outcome: 'failed', error: 'busy' });
    expect(b.book.pending).toHaveLength(0);
  });

  it('ignores an ack for an unknown or already-settled seq', () => {
    const { book } = register(createBook<string>(), 'x', 0);
    const once = settle(book, { seq: 1, ok: true }, 5);
    expect(settle(once.book, { seq: 1, ok: true }, 6).settled).toBeNull();
    expect(settle(book, { seq: 99, ok: true }, 6)).toEqual({ book, settled: null });
  });

  it(`expires after ${ACK_TIMEOUT_MS} ms with "timeout", keeps the young ones`, () => {
    let book = createBook<string>();
    ({ book } = register(book, 'old', 0));
    ({ book } = register(book, 'young', 1500));
    const early = expire(book, ACK_TIMEOUT_MS - 1);
    expect(early.expired).toEqual([]);
    expect(early.book).toBe(book);
    const r = expire(book, ACK_TIMEOUT_MS);
    expect(r.expired).toEqual([{ seq: 1, meta: 'old', outcome: 'failed', error: 'timeout' }]);
    expect(r.book.pending.map((p) => p.meta)).toEqual(['young']);
    // A late ack after the timeout changes nothing.
    expect(settle(r.book, { seq: 1, ok: true }, 2500).settled).toBeNull();
  });

  it('fails everything in flight when the socket closes', () => {
    let book = createBook<string>();
    ({ book } = register(book, 'a', 0));
    ({ book } = register(book, 'b', 0));
    const r = failAll(book, 'closed');
    expect(r.failed.map((f) => f.outcome === 'failed' && f.error)).toEqual(['closed', 'closed']);
    expect(r.book.pending).toEqual([]);
    expect(r.book.nextSeq).toBe(3);
  });

  it('only transport errors count towards a lost link', () => {
    expect(['timeout', 'closed', 'offline'].every(isTransportError)).toBe(true);
    expect(['busy', 'bad_skill', 'fault', 'unavailable'].some(isTransportError)).toBe(false);
  });
});

describe('action records (the runtime the UI reads)', () => {
  it('pending → acked, then fades after ACK_VISIBLE_MS', () => {
    let b: ActionBook = {};
    b = begin(b, 'wake', 1, 0);
    expect(statusOf(b, 'wake')).toBe('pending');
    b = resolve(b, 'wake', 1, 100, { ok: true });
    expect(statusOf(b, 'wake')).toBe('acked');
    expect(prune(b, 100 + ACK_VISIBLE_MS)).toBe(b);
    expect(statusOf(prune(b, 101 + ACK_VISIBLE_MS), 'wake')).toBe('rest');
  });

  it('pending → failed keeps the reason, longer than an ack', () => {
    let b: ActionBook = begin({}, 'skill:getup', 7, 0);
    b = resolve(b, 'skill:getup', 7, 50, { ok: false, error: 'busy' });
    expect(b['skill:getup']).toMatchObject({ status: 'failed', error: 'busy' });
    expect(statusOf(prune(b, 50 + ACK_VISIBLE_MS + 1), 'skill:getup')).toBe('failed');
    expect(statusOf(prune(b, 51 + FAIL_VISIBLE_MS), 'skill:getup')).toBe('rest');
  });

  it('a slow answer to an old tap never overwrites a newer one', () => {
    let b: ActionBook = begin({}, 'stop', 1, 0);
    b = begin(b, 'stop', 2, 10);
    const stale = resolve(b, 'stop', 1, 20, { ok: false, error: 'timeout' });
    expect(stale).toBe(b);
    expect(statusOf(resolve(b, 'stop', 2, 30, { ok: true }), 'stop')).toBe('acked');
  });

  it('pending never expires by itself (the ack book times it out)', () => {
    const b = begin({}, 'x', 1, 0);
    expect(prune(b, 1e9)).toBe(b);
  });
});

describe('ack messages', () => {
  it('explains every protocol err and transport failure', () => {
    for (const e of [
      'unknown_op',
      'bad_skill',
      'unavailable',
      'bad_arg',
      'busy',
      'fault',
      'timeout',
      'closed',
      'offline',
    ])
      expect(ackMessage(e)).not.toMatch(/The robot said/);
    expect(ackMessage('busy', 'limp')).toMatch(/Wake it first/);
    expect(ackMessage('weird')).toBe('The robot said: weird.');
  });
});
