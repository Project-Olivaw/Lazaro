import { describe, expect, it } from 'vitest';

import { BACKOFF_CAP_MS, MAX_RECONNECT_ATTEMPTS, backoffMs, shouldGiveUp } from './backoff';
import {
  CONNECT_TIMEOUT_MS,
  MAX_COMMAND_FAILURES,
  STALE_MS,
  canCommand,
  hasRobot,
  initialState,
  targetOf,
  transition,
  wantsSocket,
  type ConnEvent,
  type ConnState,
  type EventType,
  type StateTag,
} from './machine';

const T = { host: '192.168.1.40', name: 'Lázaro' };
const NOW = 10_000;

/** One sample per state, positioned so a TICK at NOW is "not yet" except where noted. */
const STATES: Record<StateTag, ConnState> = {
  idle: { tag: 'idle' },
  joiningAp: { tag: 'joiningAp', startedAt: 9_000 },
  connecting: { tag: 'connecting', target: T, startedAt: 9_000 },
  connected: { tag: 'connected', target: T, since: 0, lastMessageAt: 9_000, failures: 0 },
  lost: { tag: 'lost', target: T, reason: 'stale', lostAt: 9_000, attempt: 1, retryAt: 9_500 },
  reconnecting: { tag: 'reconnecting', target: T, attempt: 2, startedAt: 9_000 },
  error: { tag: 'error', kind: 'unreachable', detail: 'x', target: T, at: 0 },
};

const EVENTS: Record<EventType, ConnEvent> = {
  CONNECT: { type: 'CONNECT', target: T, now: NOW },
  CONNECTED: { type: 'CONNECTED', now: NOW },
  CONNECT_FAILED: { type: 'CONNECT_FAILED', reason: 'unreachable', detail: 'closed', now: NOW },
  MESSAGE: { type: 'MESSAGE', now: NOW },
  COMMAND_FAILED: { type: 'COMMAND_FAILED', now: NOW },
  LINK_DOWN: { type: 'LINK_DOWN', now: NOW },
  TICK: { type: 'TICK', now: NOW },
  RETRY_NOW: { type: 'RETRY_NOW', now: NOW },
  DISCONNECT: { type: 'DISCONNECT' },
  AP_JOIN_START: { type: 'AP_JOIN_START', now: NOW },
  AP_JOINED: { type: 'AP_JOINED', now: NOW },
  AP_JOIN_FAILED: { type: 'AP_JOIN_FAILED', reason: 'Cancelled', now: NOW },
};

/**
 * The full transition table for the sample states above. Any (state, event) pair NOT listed
 * must return the very same object: ignored, not reconstructed.
 */
const TABLE: Record<StateTag, Partial<Record<EventType, StateTag>>> = {
  idle: { CONNECT: 'connecting', AP_JOIN_START: 'joiningAp' },
  joiningAp: { CONNECT: 'connecting', DISCONNECT: 'idle', AP_JOINED: 'connecting', AP_JOIN_FAILED: 'error' },
  connecting: { CONNECT: 'connecting', CONNECTED: 'connected', CONNECT_FAILED: 'error', DISCONNECT: 'idle' },
  connected: {
    CONNECT: 'connecting',
    MESSAGE: 'connected',
    COMMAND_FAILED: 'connected',
    LINK_DOWN: 'lost',
    DISCONNECT: 'idle',
  },
  lost: { CONNECT: 'connecting', TICK: 'reconnecting', RETRY_NOW: 'reconnecting', DISCONNECT: 'idle' },
  reconnecting: { CONNECT: 'connecting', CONNECTED: 'connected', CONNECT_FAILED: 'lost', DISCONNECT: 'idle' },
  error: { CONNECT: 'connecting', DISCONNECT: 'idle', AP_JOIN_START: 'joiningAp' },
};

describe('connection machine: the full state × event matrix', () => {
  for (const [tag, state] of Object.entries(STATES) as [StateTag, ConnState][]) {
    describe(tag, () => {
      for (const [type, event] of Object.entries(EVENTS) as [EventType, ConnEvent][]) {
        const expected = TABLE[tag][type];
        it(`${type} → ${expected ?? '(ignored)'}`, () => {
          const next = transition(state, event);
          if (expected === undefined) expect(next).toBe(state);
          else {
            expect(next.tag).toBe(expected);
            expect(next).not.toBe(state);
          }
        });
      }
    });
  }

  it('the matrix covers every state tag and every event type', () => {
    expect(Object.keys(STATES)).toHaveLength(7);
    expect(Object.keys(EVENTS)).toHaveLength(12);
  });
});

describe('connection machine: scenarios', () => {
  const run = (s: ConnState, ...events: ConnEvent[]) => events.reduce(transition, s);

  it('happy path: connect → hello → connected', () => {
    const s = run(initialState, { type: 'CONNECT', target: T, now: 0 }, { type: 'CONNECTED', now: 300 });
    expect(s).toMatchObject({ tag: 'connected', since: 300, lastMessageAt: 300, failures: 0 });
    expect(canCommand(s)).toBe(true);
    expect(hasRobot(s)).toBe(true);
    expect(wantsSocket(s)).toBe(true);
    expect(targetOf(s)).toEqual(T);
  });

  it(`no hello within ${CONNECT_TIMEOUT_MS} ms → unreachable, keeping the target for Retry`, () => {
    const s = run(initialState, { type: 'CONNECT', target: T, now: 0 });
    expect(transition(s, { type: 'TICK', now: CONNECT_TIMEOUT_MS - 1 })).toBe(s);
    expect(transition(s, { type: 'TICK', now: CONNECT_TIMEOUT_MS })).toMatchObject({
      tag: 'error',
      kind: 'unreachable',
      target: T,
    });
    expect(transition(s, { type: 'CONNECT_FAILED', reason: 'notLazaro', detail: 'protocol v2', now: 1 })).toMatchObject(
      { tag: 'error', kind: 'notLazaro', detail: 'protocol v2' },
    );
  });

  it(`stale after ${STALE_MS} ms of silence`, () => {
    const c = STATES.connected;
    expect(transition(c, { type: 'TICK', now: 9_000 + STALE_MS }).tag).toBe('connected');
    expect(transition(c, { type: 'TICK', now: 9_000 + STALE_MS + 1 })).toMatchObject({ tag: 'lost', reason: 'stale' });
  });

  it('an older or equal MESSAGE does not churn the state', () => {
    const c = STATES.connected;
    expect(transition(c, { type: 'MESSAGE', now: 8_000 })).toBe(c);
    expect(transition(c, { type: 'MESSAGE', now: 9_000 })).toBe(c);
  });

  it(`${MAX_COMMAND_FAILURES} command failures in a row → lost; a message resets the count`, () => {
    let s: ConnState = STATES.connected;
    s = run(s, EVENTS.COMMAND_FAILED, EVENTS.COMMAND_FAILED);
    expect(s).toMatchObject({ tag: 'connected', failures: 2 });
    s = run(s, { type: 'MESSAGE', now: 9_500 });
    expect(s).toMatchObject({ tag: 'connected', failures: 0 });
    s = run(s, EVENTS.COMMAND_FAILED, EVENTS.COMMAND_FAILED, EVENTS.COMMAND_FAILED);
    expect(s).toMatchObject({ tag: 'lost', reason: 'failures' });
  });

  it('reconnects with 1 → 2 → 4 → 8 s backoff, then gives up', () => {
    let s = transition(STATES.connected, { type: 'LINK_DOWN', now: 0 });
    expect(s).toMatchObject({ tag: 'lost', reason: 'socketClosed', attempt: 1, retryAt: 1000 });
    const delays: number[] = [];
    let now = 0;
    for (;;) {
      if (s.tag !== 'lost') break;
      delays.push(s.retryAt - now);
      now = s.retryAt;
      expect(transition(s, { type: 'TICK', now: now - 1 })).toBe(s);
      s = transition(s, { type: 'TICK', now });
      expect(s.tag).toBe('reconnecting');
      s = transition(s, { type: 'CONNECT_FAILED', reason: 'unreachable', detail: 'closed', now });
    }
    expect(delays).toEqual([1000, 2000, 4000, 8000, 8000, 8000, 8000, 8000]);
    expect(s).toMatchObject({ tag: 'error', kind: 'gaveUp', target: T });
  });

  it('a reconnect attempt that never hears hello times out into the next backoff', () => {
    const r = STATES.reconnecting;
    expect(transition(r, { type: 'TICK', now: 9_000 + CONNECT_TIMEOUT_MS - 1 })).toBe(r);
    expect(transition(r, { type: 'TICK', now: 9_000 + CONNECT_TIMEOUT_MS })).toMatchObject({
      tag: 'lost',
      attempt: 3,
      retryAt: 9_000 + CONNECT_TIMEOUT_MS + 4000,
    });
  });

  it('a reconnect that succeeds lands back in connected with a fresh clock', () => {
    expect(run(STATES.reconnecting, { type: 'CONNECTED', now: 12_000 })).toMatchObject({
      tag: 'connected',
      since: 12_000,
      lastMessageAt: 12_000,
      failures: 0,
    });
  });

  it('robot Wi-Fi: join → connect to 192.168.4.1; a failed join is an error with the reason', () => {
    const j = run(initialState, { type: 'AP_JOIN_START', now: 0 });
    expect(j.tag).toBe('joiningAp');
    expect(run(j, { type: 'AP_JOINED', now: 5 })).toMatchObject({
      tag: 'connecting',
      target: { host: '192.168.4.1' },
    });
    expect(run(j, { type: 'AP_JOIN_FAILED', reason: 'The join was cancelled.', now: 5 })).toMatchObject({
      tag: 'error',
      kind: 'joinFailed',
      detail: 'The join was cancelled.',
      target: null,
    });
    // Joining is not offered while a robot is attached.
    expect(transition(STATES.connected, { type: 'AP_JOIN_START', now: 1 })).toBe(STATES.connected);
  });

  it('only connecting / connected / reconnecting hold a socket', () => {
    const holding = (Object.values(STATES) as ConnState[]).filter(wantsSocket).map((s) => s.tag);
    expect(holding).toEqual(['connecting', 'connected', 'reconnecting']);
    expect(targetOf(STATES.idle)).toBeNull();
  });
});

describe('backoff', () => {
  it('1, 2, 4, 8, 8 s', () => {
    expect([1, 2, 3, 4, 5, 20].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 8000, BACKOFF_CAP_MS]);
    expect(backoffMs(0)).toBe(1000);
    expect(backoffMs(Number.NaN)).toBe(1000);
    expect(shouldGiveUp(MAX_RECONNECT_ATTEMPTS)).toBe(false);
    expect(shouldGiveUp(MAX_RECONNECT_ATTEMPTS + 1)).toBe(true);
  });
});
