/**
 * Wire protocol v1 (`../docs/protocol.md`), as TypeScript. Units are in the names:
 * `_ms`, `_cdeg` (centidegrees), `_us`, Q12 arrays (4096 = 1.0), ‰ (1000 = 1.0).
 *
 * Unknown enum strings from a newer firmware decode to `'unknown'` instead of failing the
 * whole message, so an added mode never blanks the live screen.
 */

export const PROTOCOL_VERSION = 1;
export const WS_PATH = '/api/v1/ws';

/** The robot's own access point: `Lazaro-xxxx` (last two MAC bytes), always up. */
export const AP_SSID_PREFIX = 'Lazaro-';
export const AP_PASSWORD = 'levantate';
export const AP_IP = '192.168.4.1';
export const MDNS_HOST = 'lazaro.local';
export const SERVICE_TYPE = '_lazaro._tcp';
/** `hello.board` on `lazaro sim-server`: unlocks the simulator controls. */
export const SIM_BOARD = 'MuJoCo SITL';

export const MODES = [
  'limp',
  'waking',
  'idle',
  'skill',
  'fallen',
  'getting_up',
  'hil',
  'calibrating',
  'fault',
] as const;
export type KnownMode = (typeof MODES)[number];
export type Mode = KnownMode | 'unknown';

export const FAULTS = ['none', 'imu', 'getup_failed', 'brownout', 'link'] as const;
export type KnownFault = (typeof FAULTS)[number];
export type Fault = KnownFault | 'unknown';

export const RESETS = ['poweron', 'brownout', 'watchdog', 'software', 'other'] as const;
export type ResetReason = (typeof RESETS)[number];

export const ACK_ERRORS = ['unknown_op', 'bad_skill', 'unavailable', 'bad_arg', 'busy', 'fault'] as const;
export type AckError = (typeof ACK_ERRORS)[number];

export const EVENT_KINDS = ['boot', 'fell', 'stood_up', 'getup_failed', 'skill_done', 'fault', 'calibrated'] as const;
export type KnownEventKind = (typeof EVENT_KINDS)[number];
export type EventKind = KnownEventKind | 'unknown';

export type SkillInfo = { id: number; name: string; title: string; catalog: boolean };

export type Hello = {
  t: 'hello';
  v: number;
  name: string;
  fw: string;
  board: string;
  imu: string;
  skills: SkillInfo[];
};

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export type RobotState = {
  t: 'state';
  ms: number;
  mode: Mode;
  skill: string;
  auto: boolean;
  pitch_cdeg: number;
  acc: Vec3;
  gyr: Vec3;
  tgt: Vec2;
  falls: number;
  getups: number;
  fails: number;
  last_ms: number;
  best_ms: number;
  fault: Fault;
  infer_us: number;
  rssi: number;
  reset: ResetReason;
};

/** `err` is `''` when ok. Kept as a string: the UI maps known codes and shows unknown ones raw. */
export type Ack = { t: 'ack'; seq: number; ok: boolean; err: string };

export type RobotEvent = { t: 'event'; ms: number; kind: EventKind; a: number };

export type Sample = { t: 'sample'; ms: number; f: number[]; tgt: Vec2; mode: Mode };

export type Pong = { t: 'pong'; ms: number };

export type ServerMessage = Hello | RobotState | Ack | RobotEvent | Sample | Pong;

export type Invalid = { t: 'invalid'; reason: string };

// ------------------------------------------------------------------ client → robot

export type CalibWhat = 'level' | 'gyro' | 'save' | 'clear';

/** One `op` per `cmd`. `bootloader` is deliberately absent: the app never reflashes a robot. */
export type CmdOp =
  | { op: 'wake' }
  | { op: 'limp' }
  | { op: 'stop' }
  | { op: 'stats_reset' }
  | { op: 'skill'; skill: string; a?: number; b?: number }
  | { op: 'input'; a: number }
  | { op: 'auto'; on: boolean }
  | { op: 'stream'; on: boolean }
  | { op: 'hil'; on: boolean }
  | { op: 'pose'; a: number; b: number }
  | { op: 'calib'; what: CalibWhat }
  | { op: 'calib'; what: 'trim'; j: 0 | 1; a: number }
  | { op: 'wifi'; ssid: string; pass: string };

export type OpName = CmdOp['op'];

export type ClientMessage =
  | ({ t: 'cmd'; seq: number } & CmdOp)
  | { t: 'ping' }
  | { t: 'act'; a: Vec2; c: Vec3 }
  | { t: 'simctl'; op: 'push'; a: 1 | -1 }
  | { t: 'simctl'; op: 'reset' };
