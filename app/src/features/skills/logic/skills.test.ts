import { describe, expect, it } from 'vitest';

import type { Mode } from '../../robot/logic/types';
import { MODES } from '../../robot/logic/types';
import { catalogue, controlAvailability, kindOf, modeLabel, skillAvailability, skillName } from './catalogue';

const HELLO_SKILLS = [
  { id: 4, name: 'lean', title: 'Lean (tilt mode)', catalog: true },
  { id: 3, name: 'wave', title: 'Wave', catalog: false },
  { id: 9, name: 'backflip', title: '', catalog: false },
  { id: 0, name: 'getup', title: 'Get up', catalog: true },
  { id: 2, name: 'lie_down', title: 'Lie down', catalog: true },
  { id: 1, name: 'getup_gentle', title: 'Gentle get up', catalog: true },
];

describe('catalogue from hello.skills', () => {
  it('orders known skills first, keeps titles, flags catalog:false as experimental', () => {
    const c = catalogue(HELLO_SKILLS);
    expect(c.map((e) => e.name)).toEqual(['getup', 'getup_gentle', 'lie_down', 'wave', 'lean', 'backflip']);
    expect(c.find((e) => e.name === 'wave')).toMatchObject({ kind: 'wave', experimental: true });
    expect(c.find((e) => e.name === 'lean')).toMatchObject({ title: 'Lean (tilt mode)', experimental: false });
    expect(c.find((e) => e.name === 'backflip')).toMatchObject({ kind: 'other', title: 'backflip' });
  });

  it('knows its kinds', () => {
    expect(kindOf('getup')).toBe('getup');
    expect(kindOf('moonwalk')).toBe('other');
    expect(skillName(HELLO_SKILLS, 3)).toBe('Wave');
    expect(skillName(HELLO_SKILLS, 42)).toBe('skill 42');
  });
});

describe('availability by mode', () => {
  const runnable: Mode[] = ['idle', 'fallen', 'skill', 'unknown'];

  it('skills run only in idle / fallen / skill', () => {
    for (const m of MODES) expect(skillAvailability(m).ok, m).toBe(runnable.includes(m));
    expect(skillAvailability(null)).toMatchObject({ ok: false });
  });

  it('limp says "Wake first" and offers Wake; fault offers Limp', () => {
    expect(skillAvailability('limp')).toEqual({ ok: false, reason: 'Wake first', fix: 'wake' });
    expect(skillAvailability('fault')).toMatchObject({ ok: false, fix: 'limp' });
    expect(skillAvailability('calibrating')).toMatchObject({ ok: false, fix: null });
  });

  it('wake only from limp, limp always, stop whenever something holds', () => {
    expect(controlAvailability('limp')).toEqual({ wake: true, stop: false, limp: true });
    expect(controlAvailability('getting_up')).toEqual({ wake: false, stop: true, limp: true });
    expect(controlAvailability('fault').limp).toBe(true);
    expect(controlAvailability(null)).toEqual({ wake: false, stop: false, limp: false });
  });

  it('labels modes', () => {
    expect(modeLabel('getting_up', 'getup')).toBe('Getting up');
    expect(modeLabel('skill', 'lie_down')).toBe('Skill · lie down');
  });
});
