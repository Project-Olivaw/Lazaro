import type { CalibWhat, CmdOp } from './types';

/**
 * The commands the app sends, with the protocol's ranges applied client-side so a slider can
 * never produce a `bad_arg`. (The robot still validates; this just keeps the UI honest.)
 */

export const WAVE_FREQ_MHZ = { min: 500, max: 1500, default: 1000, step: 50 } as const;
export const WAVE_AMP_PERMILLE = { min: 300, max: 1000, default: 800, step: 50 } as const;
/** Lean target is ‰ of 30°. */
export const LEAN_PERMILLE = { min: -1000, max: 1000 } as const;
export const LEAN_FULL_SCALE_DEG = 30;
export const TRIM_US = { min: -250, max: 250, step: 5 } as const;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clampInt = (v: number, lo: number, hi: number) => Math.round(clamp(Number.isFinite(v) ? v : 0, lo, hi));

export type Side = 1 | -1;

export const wake = (): CmdOp => ({ op: 'wake' });
export const limp = (): CmdOp => ({ op: 'limp' });
export const stop = (): CmdOp => ({ op: 'stop' });
export const statsReset = (): CmdOp => ({ op: 'stats_reset' });
export const setAuto = (on: boolean): CmdOp => ({ op: 'auto', on });

/** A skill with no arguments (`getup`, `getup_gentle`, or anything new the firmware lists). */
export const runSkill = (skill: string): CmdOp => ({ op: 'skill', skill });

export const lieDown = (side: Side): CmdOp => ({ op: 'skill', skill: 'lie_down', a: side });

export const wave = (freqMhz: number, ampPermille: number): CmdOp => ({
  op: 'skill',
  skill: 'wave',
  a: clampInt(freqMhz, WAVE_FREQ_MHZ.min, WAVE_FREQ_MHZ.max),
  b: clampInt(ampPermille, WAVE_AMP_PERMILLE.min, WAVE_AMP_PERMILLE.max),
});

export const lean = (targetPermille: number): CmdOp => ({
  op: 'skill',
  skill: 'lean',
  a: clampInt(targetPermille, LEAN_PERMILLE.min, LEAN_PERMILLE.max),
});

/** Live lean input while `lean` runs (sent with seq 0: fire-and-forget, ≥ 2 Hz). */
export const leanInput = (targetPermille: number): CmdOp => ({
  op: 'input',
  a: clampInt(targetPermille, LEAN_PERMILLE.min, LEAN_PERMILLE.max),
});

export const pose = (j1Cdeg: number, j2Cdeg: number): CmdOp => ({
  op: 'pose',
  a: clampInt(j1Cdeg, -9000, 9000),
  b: clampInt(j2Cdeg, -9000, 9000),
});

export const calib = (what: CalibWhat): CmdOp => ({ op: 'calib', what });

export const trim = (joint: 0 | 1, us: number): CmdOp => ({
  op: 'calib',
  what: 'trim',
  j: joint,
  a: clampInt(us, TRIM_US.min, TRIM_US.max),
});

export const wifi = (ssid: string, pass: string): CmdOp => ({ op: 'wifi', ssid, pass });

/** Validation for the Wi-Fi form (WPA2: 8–63 chars, or empty for an open network). */
export function wifiFormError(ssid: string, pass: string): string | null {
  if (!ssid.trim()) return 'Enter the network name.';
  if (ssid.length > 32) return 'Network names are at most 32 characters.';
  if (pass.length > 0 && pass.length < 8) return 'Wi-Fi passwords are at least 8 characters.';
  if (pass.length > 63) return 'Wi-Fi passwords are at most 63 characters.';
  return null;
}
