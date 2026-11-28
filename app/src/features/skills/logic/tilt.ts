import { LEAN_FULL_SCALE_DEG, LEAN_PERMILLE, clamp } from '../../robot/logic/commands';

/**
 * Tilt mode: the phone's roll steers the robot's lean.
 *
 * The lean target is ‰ of 30°, so a 1:1 feel falls out: roll the phone 30° and the robot is
 * asked to lean 30°. A dead-band around level keeps a hand's tremor from twitching the robot;
 * past it the mapping is rescaled so it is continuous (0 at the band's edge, ±1000 at full scale)
 * and clamped to ±1000. A light low-pass smooths sensor noise before it goes on the wire.
 */

export const TILT_DEFAULTS = {
  deadbandDeg: 3,
  fullScaleDeg: LEAN_FULL_SCALE_DEG,
  /** `input` cadence; the robot needs ≥ 2 Hz and zeroes the target after 1 s of silence. */
  sendHz: 10,
  /** DeviceMotion update interval. */
  sensorMs: 50,
  /** Exponential smoothing factor per sensor sample (0 = frozen, 1 = raw). */
  alpha: 0.35,
} as const;

export type TiltOptions = { invert?: boolean; deadbandDeg?: number; fullScaleDeg?: number };

export const radToDeg = (rad: number) => (rad * 180) / Math.PI;

/** Phone roll (radians, + = right edge down) → lean target ‰. */
export function rollToPermille(rollRad: number, opts: TiltOptions = {}): number {
  const db = opts.deadbandDeg ?? TILT_DEFAULTS.deadbandDeg;
  const fs = opts.fullScaleDeg ?? TILT_DEFAULTS.fullScaleDeg;
  if (!Number.isFinite(rollRad) || fs <= db) return 0;
  const deg = radToDeg(rollRad) * (opts.invert ? -1 : 1);
  const mag = Math.abs(deg);
  if (mag <= db) return 0;
  const scaled = (Math.sign(deg) * (mag - db) * LEAN_PERMILLE.max) / (fs - db);
  const out = Math.round(clamp(scaled, LEAN_PERMILLE.min, LEAN_PERMILLE.max));
  return out === 0 ? 0 : out; // never -0 on the wire
}

/** One step of exponential smoothing; a non-finite sample keeps the previous value. */
export function smooth(prev: number, next: number, alpha: number = TILT_DEFAULTS.alpha): number {
  if (!Number.isFinite(next)) return prev;
  if (!Number.isFinite(prev)) return next;
  const a = clamp(alpha, 0, 1);
  return prev + a * (next - prev);
}
