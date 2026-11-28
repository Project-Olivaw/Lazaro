/**
 * The rolling tilt chart: the last few seconds of `pitch_cdeg`, on the robot's clock (`state.ms`).
 * A clock that runs backwards means the robot rebooted: the history starts over.
 */

export type TiltSample = { t: number; pitch: number };

export const HISTORY_MS = 10_000;
/** ±90° fills the chart: lying on a side touches the edge. */
export const CHART_RANGE_CDEG = 9000;

export function pushSample(h: readonly TiltSample[], s: TiltSample, windowMs = HISTORY_MS): TiltSample[] {
  const last = h[h.length - 1];
  if (last && s.t < last.t) return [s];
  if (last && s.t === last.t) return [...h.slice(0, -1), s];
  const from = s.t - windowMs;
  const firstKept = h.findIndex((p) => p.t >= from);
  const kept = firstKept === -1 ? [] : h.slice(firstKept);
  return [...kept, s];
}

/** An SVG path: time runs left → right over the window ending at the newest sample; 0° mid-height. */
export function chartPath(
  h: readonly TiltSample[],
  vp: { width: number; height: number },
  windowMs = HISTORY_MS,
  rangeCdeg = CHART_RANGE_CDEG,
): string {
  const last = h[h.length - 1];
  if (!last || vp.width <= 0 || vp.height <= 0) return '';
  const start = last.t - windowMs;
  const mid = vp.height / 2;
  return h
    .map((p, i) => {
      const x = ((p.t - start) / windowMs) * vp.width;
      const clamped = Math.max(-rangeCdeg, Math.min(rangeCdeg, p.pitch));
      const y = mid - (clamped / rangeCdeg) * mid;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}
