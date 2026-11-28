import { describe, expect, it } from 'vitest';

import { EVENT_LOG_MAX, describeEvent, faultInfo, formatSeconds, pushEvent } from './events';
import { clockTime, formatDeg, formatPercent, formatRssi, formatUptime, rssiBars, successRate } from './format';
import { chartPath, pushSample, type TiltSample } from './history';
import { FAULTS, type RobotEvent } from './types';

const ev = (kind: RobotEvent['kind'], a: number): RobotEvent => ({ t: 'event', ms: 1, kind, a });

describe('events', () => {
  it('reads every kind', () => {
    expect(describeEvent(ev('fell', 1)).title).toMatch(/right/);
    expect(describeEvent(ev('fell', -1)).title).toMatch(/left/);
    expect(describeEvent(ev('fell', 0)).title).toBe('Fell over');
    expect(describeEvent(ev('stood_up', 1480))).toMatchObject({ detail: 'in 1.48 s', tone: 'good' });
    expect(describeEvent(ev('getup_failed', 3)).tone).toBe('bad');
    expect(describeEvent(ev('skill_done', 3), [{ id: 3, name: 'wave', title: 'Wave', catalog: false }]).title).toBe(
      'Finished Wave',
    );
    expect(describeEvent(ev('fault', 3)).detail).toBe("USB can't feed the servos");
    expect(describeEvent(ev('calibrated', -1)).title).toBe('Calibration rejected');
    expect(describeEvent(ev('calibrated', 1)).title).toBe('Level calibrated');
    expect(describeEvent(ev('boot', 1)).detail).toBe('Reset: brownout');
    expect(describeEvent(ev('unknown', 5)).title).toBe('Event');
  });

  it('keeps the newest first, bounded', () => {
    let log = pushEvent([], ev('fell', 1), 1, 100);
    log = pushEvent(log, ev('stood_up', 900), 2, 200);
    expect(log.map((e) => e.id)).toEqual([2, 1]);
    for (let i = 3; i < 200; i++) log = pushEvent(log, ev('fell', 1), i, i);
    expect(log).toHaveLength(EVENT_LOG_MAX);
    expect(log[0]!.id).toBe(199);
  });

  it('has a banner for every fault but none', () => {
    for (const f of FAULTS) expect(faultInfo(f) === null).toBe(f === 'none');
    expect(faultInfo('brownout')!.body).toMatch(/USB can't feed the servos/);
  });
});

describe('formats', () => {
  it('seconds, degrees, rssi, rates, uptime, clock', () => {
    expect(formatSeconds(1840)).toBe('1.84 s');
    expect(formatSeconds(0)).toBe('—');
    expect(formatDeg(-8734)).toBe('−87.3°');
    expect(formatDeg(-4)).toBe('0.0°');
    expect(formatDeg(4500, 0)).toBe('45°');
    expect([0, -40, -60, -70, -90].map(rssiBars)).toEqual([0, 4, 3, 2, 1]);
    expect(formatRssi(0)).toBe('AP only');
    expect(formatRssi(-57)).toBe('−57 dBm');
    expect(successRate(2, 1)).toBeCloseTo(2 / 3);
    expect(successRate(0, 0)).toBeNull();
    expect(formatPercent(2 / 3)).toBe('67%');
    expect(formatUptime(42_000)).toBe('42 s');
    expect(formatUptime(252_000)).toBe('4 m 12 s');
    expect(formatUptime(7_380_000)).toBe('2 h 03 m');
    expect(clockTime(Date.UTC(2026, 0, 1, 12, 4, 31), 0)).toBe('12:04:31');
  });
});

describe('tilt history', () => {
  it('keeps a sliding window and restarts when the robot clock runs backwards', () => {
    let h: TiltSample[] = [];
    for (let t = 0; t <= 12_000; t += 50) h = pushSample(h, { t, pitch: t });
    expect(h[0]!.t).toBe(2000);
    expect(h[h.length - 1]!.t).toBe(12_000);
    expect(pushSample(h, { t: 10, pitch: 0 })).toEqual([{ t: 10, pitch: 0 }]);
    expect(pushSample(h, { t: 12_000, pitch: 5 }).at(-1)).toEqual({ t: 12_000, pitch: 5 });
  });

  it('draws 0° mid-height and clamps at ±90°', () => {
    const vp = { width: 100, height: 40 };
    const p = chartPath(
      [
        { t: 0, pitch: 0 },
        { t: 5000, pitch: 9000 },
        { t: 10_000, pitch: -20_000 },
      ],
      vp,
    );
    expect(p).toBe('M0.0 20.0 L50.0 0.0 L100.0 40.0');
    expect(chartPath([], vp)).toBe('');
  });
});
