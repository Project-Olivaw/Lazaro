/**
 * Every action acknowledges itself. One record per action key (`skill:getup`, `wake`, `auto`,
 * `trim:1`…):
 *
 *   tap → pending (pulse) → acked (success haptic, then fades)
 *                         → failed (error haptic + reason; stays until retried or replaced)
 *
 * Results are matched by `token`, so a slow answer to an old tap can never overwrite the state
 * of a newer one.
 */

export type ActionStatus = 'pending' | 'acked' | 'failed';
export type ActionRecord = { status: ActionStatus; token: number; at: number; error?: string };
export type ActionBook = Readonly<Record<string, ActionRecord>>;

/** How long an ack stays visible before the control returns to rest. */
export const ACK_VISIBLE_MS = 1400;
/** A failure fades too, eventually: a stale red chip from minutes ago helps nobody. */
export const FAIL_VISIBLE_MS = 8000;

export function begin(book: ActionBook, key: string, token: number, now: number): ActionBook {
  return { ...book, [key]: { status: 'pending', token, at: now } };
}

export function resolve(
  book: ActionBook,
  key: string,
  token: number,
  now: number,
  result: { ok: true } | { ok: false; error: string },
): ActionBook {
  const cur = book[key];
  if (!cur || cur.token !== token) return book;
  const next: ActionRecord = result.ok
    ? { status: 'acked', token, at: now }
    : { status: 'failed', token, at: now, error: result.error };
  return { ...book, [key]: next };
}

/** Drops acks older than ACK_VISIBLE_MS and failures older than FAIL_VISIBLE_MS. */
export function prune(book: ActionBook, now: number): ActionBook {
  let changed = false;
  const out: Record<string, ActionRecord> = {};
  for (const [k, r] of Object.entries(book)) {
    const ttl = r.status === 'acked' ? ACK_VISIBLE_MS : r.status === 'failed' ? FAIL_VISIBLE_MS : Infinity;
    if (now - r.at > ttl) {
      changed = true;
      continue;
    }
    out[k] = r;
  }
  return changed ? out : book;
}

export function statusOf(book: ActionBook, key: string): ActionStatus | 'rest' {
  return book[key]?.status ?? 'rest';
}
