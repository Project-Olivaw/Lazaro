// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** Motion helpers. Every value is a pure function of time in seconds. */
import { useCurrentFrame, useVideoConfig } from "remotion";

export const useT = (): number => useCurrentFrame() / useVideoConfig().fps;

export const clamp = (x: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, x));
/** 0 before `a`, 1 after `b`, linear between. */
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const easeOut = (p: number): number => 1 - (1 - p) ** 4;
export const easeInOut = (p: number): number => (p < 0.5 ? 8 * p ** 4 : 1 - 8 * (1 - p) ** 4);

/** Step response of a damped spring released at t0 (a small overshoot). */
export const spring = (t: number, t0: number, w = 16, z = 0.75): number => {
  const u = t - t0;
  if (u <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + (z / Math.sqrt(1 - z * z)) * Math.sin(wd * u));
};

/** On from `a`, off before `b`: 0..1 with a short ease at both ends. */
export const presence = (t: number, a: number, b: number, fade = 0.3): number =>
  Math.min(easeOut(seg(t, a, a + fade)), 1 - seg(t, b - fade, b));

/** Style for something that rises in at `a` and leaves at `b`. */
export const rise = (t: number, a: number, b: number, dy = 28): { opacity: number; transform: string } => {
  const p = presence(t, a, b);
  return { opacity: p, transform: `translateY(${(1 - easeOut(seg(t, a, a + 0.45))) * dy}px)` };
};
