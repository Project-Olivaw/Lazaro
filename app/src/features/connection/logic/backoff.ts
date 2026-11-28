/**
 * Reconnect delays: 1 → 2 → 4 → 8 s, then 8 s flat. After MAX_RECONNECT_ATTEMPTS the connection
 * gives up and the app shows the error screen with one action, rather than spinning forever
 * behind a "reconnecting" that never ends.
 */

export const BACKOFF_BASE_MS = 1000;
export const BACKOFF_CAP_MS = 8000;
export const MAX_RECONNECT_ATTEMPTS = 8;

/** `attempt` is 1-based: the delay before the first retry is 1 s. */
export function backoffMs(attempt: number): number {
  if (!Number.isFinite(attempt) || attempt < 1) return BACKOFF_BASE_MS;
  const exp = Math.min(attempt - 1, 10);
  return Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** exp);
}

export function shouldGiveUp(attempt: number): boolean {
  return attempt > MAX_RECONNECT_ATTEMPTS;
}
