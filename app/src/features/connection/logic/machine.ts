import { AP_IP } from '../../robot/logic/types';
import { backoffMs, shouldGiveUp } from './backoff';

/**
 * The connection, as one pure reducer.
 *
 *   idle ─CONNECT→ connecting ─hello→ connected ─(socket closed | stale | 3 failures)→ lost
 *     lost ─backoff→ reconnecting ─hello→ connected
 *                                 └─fail→ lost (next backoff) … → error(gaveUp)
 *   idle ─AP_JOIN_START→ joiningAp ─AP_JOINED→ connecting(192.168.4.1)
 *
 * Time is an input (`now` on every event that needs it): the machine is the only clock — connect
 * timeouts, staleness and backoff all fall out of TICKs. Side effects live in `../controller.ts`,
 * which watches the state and does what entering each state implies (open a socket, close it…).
 * Every (state, event) pair is either a transition below or returns the SAME object; the reducer
 * never throws, and `machine.test.ts` walks the whole matrix.
 */

export type Target = { host: string; name?: string; id?: string };

export type ErrorKind = 'unreachable' | 'notLazaro' | 'gaveUp' | 'joinFailed';
export type LostReason = 'stale' | 'failures' | 'socketClosed';

export type ConnState =
  | { tag: 'idle' }
  | { tag: 'joiningAp'; startedAt: number }
  | { tag: 'connecting'; target: Target; startedAt: number }
  | { tag: 'connected'; target: Target; since: number; lastMessageAt: number; failures: number }
  | { tag: 'lost'; target: Target; reason: LostReason; lostAt: number; attempt: number; retryAt: number }
  | { tag: 'reconnecting'; target: Target; attempt: number; startedAt: number }
  | { tag: 'error'; kind: ErrorKind; detail: string; target: Target | null; at: number };

export type StateTag = ConnState['tag'];

export type ConnEvent =
  | { type: 'CONNECT'; target: Target; now: number }
  | { type: 'CONNECTED'; now: number }
  | { type: 'CONNECT_FAILED'; reason: 'unreachable' | 'notLazaro'; detail: string; now: number }
  | { type: 'MESSAGE'; now: number }
  | { type: 'COMMAND_FAILED'; now: number }
  | { type: 'LINK_DOWN'; now: number }
  | { type: 'TICK'; now: number }
  | { type: 'RETRY_NOW'; now: number }
  | { type: 'DISCONNECT' }
  | { type: 'AP_JOIN_START'; now: number }
  | { type: 'AP_JOINED'; now: number }
  | { type: 'AP_JOIN_FAILED'; reason: string; now: number };

export type EventType = ConnEvent['type'];

/** No `hello` within this long after opening the socket → the attempt failed. */
export const CONNECT_TIMEOUT_MS = 5000;
/** State arrives at 20 Hz and pong every 2 s: 3 s of silence means the link is gone. */
export const STALE_MS = 3000;
/** Three command timeouts in a row and the link is presumed gone. */
export const MAX_COMMAND_FAILURES = 3;

export const initialState: ConnState = { tag: 'idle' };

export const AP_TARGET: Target = { host: AP_IP, name: 'Lázaro (its own Wi-Fi)' };

const connecting = (target: Target, now: number): ConnState => ({ tag: 'connecting', target, startedAt: now });
const connected = (target: Target, now: number): ConnState => ({
  tag: 'connected',
  target,
  since: now,
  lastMessageAt: now,
  failures: 0,
});
const lost = (target: Target, reason: LostReason, now: number, attempt = 1): ConnState => ({
  tag: 'lost',
  target,
  reason,
  lostAt: now,
  attempt,
  retryAt: now + backoffMs(attempt),
});
const errorState = (kind: ErrorKind, detail: string, target: Target | null, now: number): ConnState => ({
  tag: 'error',
  kind,
  detail,
  target,
  at: now,
});

function retryFailed(s: Extract<ConnState, { tag: 'reconnecting' }>, now: number): ConnState {
  const attempt = s.attempt + 1;
  if (shouldGiveUp(attempt)) return errorState('gaveUp', `No answer after ${s.attempt} tries`, s.target, now);
  return lost(s.target, 'stale', now, attempt);
}

export function transition(state: ConnState, event: ConnEvent): ConnState {
  // Global intents: the person always wins.
  switch (event.type) {
    case 'DISCONNECT':
      return state.tag === 'idle' ? state : initialState;
    case 'CONNECT':
      return connecting(event.target, event.now);
    case 'AP_JOIN_START':
      return state.tag === 'idle' || state.tag === 'error' ? { tag: 'joiningAp', startedAt: event.now } : state;
    default:
      break;
  }

  switch (state.tag) {
    case 'idle':
    case 'error':
      return state;

    case 'joiningAp':
      switch (event.type) {
        case 'AP_JOINED':
          return connecting(AP_TARGET, event.now);
        case 'AP_JOIN_FAILED':
          return errorState('joinFailed', event.reason, null, event.now);
        default:
          return state;
      }

    case 'connecting':
      switch (event.type) {
        case 'CONNECTED':
          return connected(state.target, event.now);
        case 'CONNECT_FAILED':
          return errorState(event.reason, event.detail, state.target, event.now);
        case 'TICK':
          return event.now - state.startedAt >= CONNECT_TIMEOUT_MS
            ? errorState(
                'unreachable',
                `${state.target.host} did not answer within ${CONNECT_TIMEOUT_MS / 1000} s.`,
                state.target,
                event.now,
              )
            : state;
        default:
          return state;
      }

    case 'connected':
      switch (event.type) {
        case 'MESSAGE':
          return state.failures === 0 && state.lastMessageAt >= event.now
            ? state
            : { ...state, lastMessageAt: Math.max(state.lastMessageAt, event.now), failures: 0 };
        case 'COMMAND_FAILED': {
          const failures = state.failures + 1;
          return failures >= MAX_COMMAND_FAILURES ? lost(state.target, 'failures', event.now) : { ...state, failures };
        }
        case 'LINK_DOWN':
          return lost(state.target, 'socketClosed', event.now);
        case 'TICK':
          return event.now - state.lastMessageAt > STALE_MS ? lost(state.target, 'stale', event.now) : state;
        default:
          return state;
      }

    case 'lost':
      switch (event.type) {
        case 'TICK':
          return event.now >= state.retryAt ? reconnecting(state, event.now) : state;
        case 'RETRY_NOW':
          return reconnecting(state, event.now);
        default:
          return state;
      }

    case 'reconnecting':
      switch (event.type) {
        case 'CONNECTED':
          return connected(state.target, event.now);
        case 'CONNECT_FAILED':
          return retryFailed(state, event.now);
        case 'TICK':
          return event.now - state.startedAt >= CONNECT_TIMEOUT_MS ? retryFailed(state, event.now) : state;
        default:
          return state;
      }
  }
}

function reconnecting(s: Extract<ConnState, { tag: 'lost' }>, now: number): ConnState {
  return { tag: 'reconnecting', target: s.target, attempt: s.attempt, startedAt: now };
}

/** Commands can go out. */
export const canCommand = (s: ConnState) => s.tag === 'connected';

/** A robot is (or was just) attached: the robot screens stay up, greyed when not live. */
export const hasRobot = (s: ConnState) => s.tag === 'connected' || s.tag === 'lost' || s.tag === 'reconnecting';

/** A socket should be open (or opening) in this state. */
export const wantsSocket = (s: ConnState) =>
  s.tag === 'connecting' || s.tag === 'connected' || s.tag === 'reconnecting';

export function targetOf(s: ConnState): Target | null {
  switch (s.tag) {
    case 'connecting':
    case 'connected':
    case 'lost':
    case 'reconnecting':
    case 'error':
      return s.target;
    default:
      return null;
  }
}
