import {
  EVENT_KINDS,
  FAULTS,
  MODES,
  RESETS,
  type Ack,
  type ClientMessage,
  type CmdOp,
  type EventKind,
  type Fault,
  type Hello,
  type Invalid,
  type Mode,
  type Pong,
  type ResetReason,
  type RobotEvent,
  type RobotState,
  type Sample,
  type ServerMessage,
  type SkillInfo,
  type Vec2,
  type Vec3,
} from './types';

/**
 * The wire codec. Pinned by `../fixtures/proto_{client,server}.json`, which the Rust encoder
 * (`firmware/lazaro-proto`) and the Python tools (`sim/src/lazaro_sim/proto.py`) test against
 * too — `codec.test.ts` reads those files in place.
 *
 * Decoding never throws: anything that is not a well-formed v1 message is `{t:'invalid'}`.
 * Encoding writes keys in the firmware's order, so the bytes match the fixtures exactly.
 */

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

function intArray(v: unknown, len: number): number[] | null {
  if (!Array.isArray(v) || v.length !== len || !v.every(isInt)) return null;
  return [...v];
}

function oneOf<T extends string>(list: readonly T[], v: unknown): T | 'unknown' {
  return isStr(v) && (list as readonly string[]).includes(v) ? (v as T) : 'unknown';
}

const invalid = (reason: string): Invalid => ({ t: 'invalid', reason });

/** Optional telemetry integer: missing → 0 (a field a stripped-down build may omit). */
const intOr0 = (v: unknown) => (isInt(v) ? v : 0);

function decodeSkill(v: unknown): SkillInfo | null {
  if (!isObj(v) || !isInt(v.id) || !isStr(v.name)) return null;
  return {
    id: v.id,
    name: v.name,
    title: isStr(v.title) && v.title ? v.title : v.name,
    catalog: v.catalog !== false,
  };
}

function decodeHello(o: Obj): Hello | Invalid {
  if (!isInt(o.v)) return invalid('hello without v');
  const skills = Array.isArray(o.skills) ? o.skills.map(decodeSkill) : [];
  if (skills.some((s) => s === null)) return invalid('hello with a malformed skill');
  return {
    t: 'hello',
    v: o.v,
    name: isStr(o.name) ? o.name : 'Lazaro',
    fw: isStr(o.fw) ? o.fw : '',
    board: isStr(o.board) ? o.board : '',
    imu: isStr(o.imu) ? o.imu : 'none',
    skills: skills as SkillInfo[],
  };
}

function decodeState(o: Obj): RobotState | Invalid {
  if (!isInt(o.ms) || !isInt(o.pitch_cdeg)) return invalid('state without ms/pitch_cdeg');
  const tgt = intArray(o.tgt, 2);
  if (!tgt) return invalid('state without tgt[2]');
  const acc = intArray(o.acc, 3) ?? [0, 0, 0];
  const gyr = intArray(o.gyr, 3) ?? [0, 0, 0];
  const reset = oneOf(RESETS, o.reset);
  return {
    t: 'state',
    ms: o.ms,
    mode: oneOf(MODES, o.mode) as Mode,
    skill: isStr(o.skill) ? o.skill : '',
    auto: o.auto === true,
    pitch_cdeg: o.pitch_cdeg,
    acc: acc as Vec3,
    gyr: gyr as Vec3,
    tgt: tgt as Vec2,
    falls: intOr0(o.falls),
    getups: intOr0(o.getups),
    fails: intOr0(o.fails),
    last_ms: intOr0(o.last_ms),
    best_ms: intOr0(o.best_ms),
    fault: oneOf(FAULTS, o.fault ?? 'none') as Fault,
    infer_us: intOr0(o.infer_us),
    rssi: intOr0(o.rssi),
    reset: (reset === 'unknown' ? 'other' : reset) as ResetReason,
  };
}

function decodeAck(o: Obj): Ack | Invalid {
  if (!isInt(o.seq) || !isBool(o.ok)) return invalid('ack without seq/ok');
  return { t: 'ack', seq: o.seq, ok: o.ok, err: isStr(o.err) ? o.err : o.ok ? '' : 'unknown' };
}

function decodeEvent(o: Obj): RobotEvent | Invalid {
  if (!isInt(o.ms) || !isStr(o.kind)) return invalid('event without ms/kind');
  return { t: 'event', ms: o.ms, kind: oneOf(EVENT_KINDS, o.kind) as EventKind, a: intOr0(o.a) };
}

function decodeSample(o: Obj): Sample | Invalid {
  const f = intArray(o.f, 13);
  const tgt = intArray(o.tgt, 2);
  if (!isInt(o.ms) || !f || !tgt) return invalid('sample without ms/f[13]/tgt[2]');
  return { t: 'sample', ms: o.ms, f, tgt: tgt as Vec2, mode: oneOf(MODES, o.mode) as Mode };
}

function decodePong(o: Obj): Pong | Invalid {
  return isInt(o.ms) ? { t: 'pong', ms: o.ms } : invalid('pong without ms');
}

/** Decodes one parsed JSON value. */
export function decodeServerValue(v: unknown): ServerMessage | Invalid {
  if (!isObj(v) || !isStr(v.t)) return invalid('not a message object');
  switch (v.t) {
    case 'hello':
      return decodeHello(v);
    case 'state':
      return decodeState(v);
    case 'ack':
      return decodeAck(v);
    case 'event':
      return decodeEvent(v);
    case 'sample':
      return decodeSample(v);
    case 'pong':
      return decodePong(v);
    default:
      return invalid(`unknown t: ${v.t}`);
  }
}

/** Decodes one WebSocket text frame (or one USB line). `#` log lines and non-JSON are invalid. */
export function decodeServerMessage(text: string): ServerMessage | Invalid {
  const line = text.trim();
  if (!line.startsWith('{')) return invalid('not JSON');
  try {
    return decodeServerValue(JSON.parse(line));
  } catch {
    return invalid('malformed JSON');
  }
}

// ------------------------------------------------------------------ encode

/** `cmd` args in the firmware's key order (`firmware/lazaro-proto/src/encode.rs`). */
function cmdArgs(op: CmdOp): Obj {
  switch (op.op) {
    case 'wake':
    case 'limp':
    case 'stop':
    case 'stats_reset':
      return {};
    case 'skill': {
      const out: Obj = { skill: op.skill };
      if (op.a !== undefined) out.a = Math.round(op.a);
      if (op.b !== undefined) out.b = Math.round(op.b);
      return out;
    }
    case 'input':
      return { a: Math.round(op.a) };
    case 'auto':
    case 'stream':
    case 'hil':
      return { on: op.on };
    case 'pose':
      return { a: Math.round(op.a), b: Math.round(op.b) };
    case 'calib':
      return op.what === 'trim' ? { what: 'trim', j: op.j, a: Math.round(op.a) } : { what: op.what };
    case 'wifi':
      return { ssid: op.ssid, pass: op.pass };
  }
}

export function encodeClientMessage(m: ClientMessage): string {
  switch (m.t) {
    case 'cmd': {
      const { t, seq, ...op } = m;
      return JSON.stringify({ t, seq, op: op.op, ...cmdArgs(op as CmdOp) });
    }
    case 'ping':
      return JSON.stringify({ t: 'ping' });
    case 'act':
      return JSON.stringify({ t: 'act', a: m.a.map(Math.round), c: m.c.map(Math.round) });
    case 'simctl':
      return JSON.stringify(m.op === 'push' ? { t: 'simctl', op: 'push', a: m.a } : { t: 'simctl', op: 'reset' });
  }
}

export const cmd = (seq: number, op: CmdOp): ClientMessage => ({ t: 'cmd', seq, ...op }) as ClientMessage;
