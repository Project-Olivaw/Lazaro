import { wsUrl } from '../connection/logic/host';
import {
  ACK_TIMEOUT_MS,
  createBook,
  expire,
  failAll,
  isTransportError,
  register,
  settle,
  type AckBook,
  type Settled,
} from './logic/acks';
import { decodeServerMessage, encodeClientMessage } from './logic/codec';
import type { ClientMessage, CmdOp, Hello, RobotEvent, RobotState } from './logic/types';

/**
 * One WebSocket to one robot (`ws://<host>/api/v1/ws`), with seq/ack and the heartbeat.
 *
 * The link makes ONE attempt per `open()`; retrying and backoff belong to the connection machine,
 * so there is a single clock. It reports `hello` (the connection is real), everything the robot
 * says, and `closed` — whether before or after hello.
 */

export const HEARTBEAT_MS = 2000;
const EXPIRY_TICK_MS = 250;

export type CmdResult = { ok: true; latencyMs: number } | { ok: false; error: string };

export type LinkEvent =
  | { type: 'hello'; hello: Hello; at: number }
  | { type: 'state'; state: RobotState; at: number }
  | { type: 'event'; event: RobotEvent; at: number }
  | { type: 'pong'; rttMs: number | null; at: number }
  | { type: 'alive'; at: number }
  | { type: 'closed'; beforeHello: boolean; reason: string }
  | { type: 'transportFailure'; at: number };

type Resolver = (r: CmdResult) => void;

export class RobotLink {
  private ws: WebSocket | null = null;
  private book: AckBook<Resolver> = createBook<Resolver>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private expiry: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<(e: LinkEvent) => void>();
  private gotHello = false;
  private pingSentAt: number | null = null;
  private disposed = false;

  constructor(readonly host: string) {}

  subscribe(l: (e: LinkEvent) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private emit(e: LinkEvent) {
    for (const l of this.listeners) l(e);
  }

  get live(): boolean {
    return this.gotHello && this.ws?.readyState === 1;
  }

  open() {
    if (this.disposed || this.ws) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl(this.host));
    } catch (e) {
      this.emit({ type: 'closed', beforeHello: true, reason: e instanceof Error ? e.message : 'Bad address' });
      return;
    }
    this.ws = ws;
    ws.onmessage = (m) => {
      if (this.ws === ws && typeof m.data === 'string') this.onMessage(m.data);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.onGone(
        e.reason || (this.gotHello ? 'The robot closed the connection' : `${this.host} refused the connection`),
      );
    };
    ws.onerror = () => {
      // onclose follows with the details.
    };
    this.expiry = setInterval(() => this.expirePending(), EXPIRY_TICK_MS);
  }

  /** Closes for good: no more events, in-flight commands fail with `closed`. */
  dispose() {
    this.disposed = true;
    this.listeners.clear();
    this.teardown('closed');
  }

  private teardown(error: string) {
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      try {
        ws.close();
      } catch {
        // already closed
      }
    }
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.expiry) clearInterval(this.expiry);
    this.heartbeat = null;
    this.expiry = null;
    const { book, failed } = failAll(this.book, error);
    this.book = book;
    for (const f of failed) this.deliver(f);
  }

  private onGone(reason: string) {
    const beforeHello = !this.gotHello;
    this.teardown('closed');
    this.emit({ type: 'closed', beforeHello, reason });
  }

  private onMessage(text: string) {
    const msg = decodeServerMessage(text);
    const at = Date.now();
    if (msg.t === 'invalid') return;
    switch (msg.t) {
      case 'hello':
        this.gotHello = true;
        this.startHeartbeat();
        this.emit({ type: 'hello', hello: msg, at });
        break;
      case 'state':
        this.emit({ type: 'state', state: msg, at });
        break;
      case 'event':
        this.emit({ type: 'event', event: msg, at });
        break;
      case 'ack': {
        const r = settle(this.book, msg, at);
        this.book = r.book;
        if (r.settled) this.deliver(r.settled);
        break;
      }
      case 'pong':
        this.emit({ type: 'pong', rttMs: this.pingSentAt === null ? null : at - this.pingSentAt, at });
        this.pingSentAt = null;
        break;
      case 'sample':
        break;
    }
    this.emit({ type: 'alive', at });
  }

  private startHeartbeat() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    const beat = () => {
      if (this.write({ t: 'ping' })) this.pingSentAt = Date.now();
    };
    beat();
    this.heartbeat = setInterval(beat, HEARTBEAT_MS);
  }

  private deliver(s: Settled<Resolver>) {
    if (s.outcome === 'acked') s.meta({ ok: true, latencyMs: s.latencyMs });
    else {
      if (isTransportError(s.error)) this.emit({ type: 'transportFailure', at: Date.now() });
      s.meta({ ok: false, error: s.error });
    }
  }

  private expirePending() {
    const { book, expired } = expire(this.book, Date.now(), ACK_TIMEOUT_MS);
    this.book = book;
    for (const e of expired) this.deliver(e);
  }

  private write(m: ClientMessage): boolean {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(encodeClientMessage(m));
      return true;
    } catch {
      return false;
    }
  }

  /** A `cmd` with a fresh seq; resolves on its ack, on timeout, or when the socket closes. */
  send(op: CmdOp): Promise<CmdResult> {
    if (!this.live) return Promise.resolve({ ok: false, error: 'offline' });
    return new Promise<CmdResult>((resolve) => {
      const r = register(this.book, resolve, Date.now());
      this.book = r.book;
      if (!this.write({ t: 'cmd', seq: r.seq, ...op } as ClientMessage)) {
        const s = settle(this.book, { seq: r.seq, ok: false, err: 'closed' }, Date.now());
        this.book = s.book;
        if (s.settled) this.deliver(s.settled);
      }
    });
  }

  /** `seq` 0: fire-and-forget (the 10 Hz lean `input`). */
  fire(op: CmdOp): boolean {
    return this.live && this.write({ t: 'cmd', seq: 0, ...op } as ClientMessage);
  }

  /** Simulator-only messages (no ack). */
  simctl(m: Extract<ClientMessage, { t: 'simctl' }>): boolean {
    return this.live && this.write(m);
  }
}
