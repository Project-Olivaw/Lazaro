import { describe, expect, it } from 'vitest';

import { TILT_DEFAULTS, rollToPermille, smooth } from './tilt';

const deg = (d: number) => (d * Math.PI) / 180;

describe('tilt: phone roll → lean ‰', () => {
  it('is zero inside the dead-band (and exactly at its edge)', () => {
    for (const d of [0, 1, -2.9, 3, -3]) expect(rollToPermille(deg(d))).toBe(0);
    expect(Object.is(rollToPermille(deg(-1)), -0)).toBe(false);
  });

  it('is continuous past the band and reaches ±1000 at 30°', () => {
    expect(rollToPermille(deg(3.27))).toBe(10); // (0.27 / 27) · 1000
    expect(rollToPermille(deg(16.5))).toBe(500);
    expect(rollToPermille(deg(-16.5))).toBe(-500);
    expect(rollToPermille(deg(30))).toBe(1000);
    expect(rollToPermille(deg(-30))).toBe(-1000);
  });

  it('clamps beyond full scale', () => {
    expect(rollToPermille(deg(75))).toBe(1000);
    expect(rollToPermille(deg(-89))).toBe(-1000);
  });

  it('is monotonic', () => {
    let prev = -Infinity;
    for (let d = -45; d <= 45; d += 0.5) {
      const v = rollToPermille(deg(d));
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('inverts, takes custom bands, and is safe on garbage', () => {
    expect(rollToPermille(deg(30), { invert: true })).toBe(-1000);
    expect(rollToPermille(deg(10), { deadbandDeg: 0, fullScaleDeg: 20 })).toBe(500);
    expect(rollToPermille(Number.NaN)).toBe(0);
    expect(rollToPermille(deg(10), { deadbandDeg: 30, fullScaleDeg: 30 })).toBe(0);
  });

  it('sends at 10 Hz', () => expect(TILT_DEFAULTS.sendHz).toBe(10));
});

describe('smoothing', () => {
  it('moves a fraction of the way and ignores non-finite samples', () => {
    expect(smooth(0, 100, 0.25)).toBe(25);
    expect(smooth(10, Number.NaN)).toBe(10);
    expect(smooth(Number.NaN, 4)).toBe(4);
    expect(smooth(0, 100, 7)).toBe(100);
  });
});
