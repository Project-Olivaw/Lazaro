/// <reference types="node" />
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { GEOMETRY, VIEW, bodyPose, rotate, svgPoints, toScreen, twinPose, type Pt } from './geometry';

const near = (p: Pt, x: number, z: number) => {
  expect(p.x).toBeCloseTo(x, 6);
  expect(p.z).toBeCloseTo(z, 6);
};

describe('twin geometry: known angles → known points', () => {
  it('upright, arm straight up', () => {
    const p = twinPose(0, [0, 0]);
    near(p.j1, 0, 30);
    near(p.j2, 0, 70);
    near(p.armRoot, 0, 62);
    near(p.armTip, 0, 172);
    expect(p.lift).toBe(0);
    near(p.plate[0]!, -25, 0);
    near(p.plate[2]!, 25, 4);
  });

  it('J1 at +90° lays link 1 and the arm along +x', () => {
    const p = twinPose(0, [9000, 0]);
    near(p.j2, 40, 30);
    near(p.armRoot, 32, 30);
    near(p.armTip, 142, 30);
  });

  it('J2 is relative to link 1: +90° then −90° points the arm up again', () => {
    const p = twinPose(0, [9000, -9000]);
    near(p.j2, 40, 30);
    near(p.armTip, 40, 132);
  });

  it('negative angles tip towards −x', () => {
    const p = twinPose(0, [-4500, 0]);
    near(p.j2, -40 * Math.SQRT1_2, 30 + 40 * Math.SQRT1_2);
  });

  it('pitch +90°: lying on its +x side, pivoted on the +x plate edge', () => {
    const p = twinPose(9000, [0, 0]);
    near(p.j1, 55, 25);
    near(p.armTip, 197, 25);
    // The plate is now vertical, its bottom face at x = 25, resting on the ground.
    expect(Math.min(...p.plate.map((q) => q.x))).toBeCloseTo(25, 6);
    expect(Math.min(...p.plate.map((q) => q.z))).toBeCloseTo(0, 6);
    expect(p.lift).toBe(0);
  });

  it('pitch −90° mirrors pitch +90°', () => {
    const a = twinPose(9000, [0, 0]);
    const b = twinPose(-9000, [0, 0]);
    near(b.j1, -a.j1.x, a.j1.z);
    near(b.armTip, -a.armTip.x, a.armTip.z);
  });

  it('a pose that would dig into the ground lifts the robot instead (propped on the arm)', () => {
    const p = twinPose(9000, [9000, 0]); // on its side, arm pushing straight down
    // J1 sits 25 mm up; link 1 (40) and the arm past J2 (102) point straight down: the tip is 117 under.
    expect(p.lift).toBeCloseTo(40 + 102 - 25, 6);
    near(p.armTip, 55, 0);
    const allZ = [...p.plate, ...p.servo1, ...p.link1, ...p.beam].map((q) => q.z);
    expect(Math.min(...allZ)).toBeCloseTo(0, 6);
  });

  it('every pose rests on the ground, never under it', () => {
    for (const pitch of [-9000, -4500, -1200, 0, 800, 4500, 9000])
      for (const a of [-9000, -3000, 0, 4500, 9000])
        for (const b of [-9000, 0, 9000]) {
          const p = twinPose(pitch, [a, b]);
          const z = [...p.plate, ...p.servo1, ...p.link1, ...p.beam].map((q) => q.z);
          expect(Math.min(...z)).toBeCloseTo(0, 6);
        }
  });

  it('rotation convention: +90° takes +z to +x', () => {
    near(rotate({ x: 0, z: 1 }, Math.PI / 2), 1, 0);
    near(rotate({ x: 1, z: 0 }, Math.PI / 2), 0, -1);
  });

  it('the body pose ignores pitch and keeps the beam 110 mm long', () => {
    const b = bodyPose([1234, -4321]);
    expect(Math.hypot(b.armTip.x - b.armRoot.x, b.armTip.z - b.armRoot.z)).toBeCloseTo(110, 6);
    expect(Math.hypot(b.j2.x - b.j1.x, b.j2.z - b.j1.z)).toBeCloseTo(40, 6);
  });
});

describe('twin drawing', () => {
  it('maps the world window onto the viewport, y down', () => {
    const vp = { width: 400, height: 210 };
    expect(toScreen({ x: VIEW.minX, z: VIEW.maxZ }, vp)).toEqual({ x: 0, y: 0 });
    const g = toScreen({ x: 0, z: 0 }, vp);
    expect(g.x).toBeCloseTo(200, 6);
    expect(g.y).toBeCloseTo(196, 6);
    expect(svgPoints([{ x: 0, z: 0 }], vp)).toBe('200.0,196.0');
  });
});

/** Minimal TOML reader for `[section] key = number` lines: enough to cross-check the CAD numbers. */
function readParams(): (section: string, key: string) => number | number[] {
  const text = readFileSync(new URL('../../../../../hardware/params.toml', import.meta.url), 'utf8');
  const table = new Map<string, string>();
  let section = '';
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*$/, '').trim();
    const sec = /^\[(.+)\]$/.exec(line);
    if (sec) section = sec[1]!;
    const kv = /^([a-z0-9_]+)\s*=\s*(.+)$/.exec(line);
    if (kv) table.set(`${section}.${kv[1]}`, kv[2]!);
  }
  return (s, k) => {
    const v = table.get(`${s}.${k}`);
    if (v === undefined) throw new Error(`params.toml has no ${s}.${k}`);
    return v.startsWith('[') ? (JSON.parse(v) as number[]) : Number(v);
  };
}

describe('GEOMETRY mirrors hardware/params.toml', () => {
  const p = readParams();
  it('base, J1, link 1, J2, beam', () => {
    expect(GEOMETRY.base.lengthX).toBe(p('base', 'length_x_mm'));
    expect(GEOMETRY.base.thickness).toBe(p('base', 'thickness_mm'));
    const j1 = p('j1', 'pos_mm') as number[];
    expect([GEOMETRY.j1.x, GEOMETRY.j1.z]).toEqual([j1[0], j1[2]]);
    expect(GEOMETRY.link1.length).toBe(p('link1', 'length_mm'));
    expect(GEOMETRY.link1.length).toBe((p('j2', 'pos_mm') as number[])[2]);
    const size = p('link1', 'size_mm') as number[];
    const centre = p('link1', 'box_center_mm') as number[];
    expect(GEOMETRY.link1.width).toBe(size[0]);
    expect(GEOMETRY.link1.fromZ).toBe(centre[2]! - size[2]! / 2);
    expect(GEOMETRY.link1.toZ).toBe(centre[2]! + size[2]! / 2);
    expect(GEOMETRY.beam.length).toBe(p('beam', 'length_mm'));
    expect(GEOMETRY.beam.width).toBe(p('beam', 'width_mm'));
    expect(GEOMETRY.beam.overhang).toBe(p('beam', 'root_overhang_mm'));
    const servo = p('servo1_mount', 'body_size_mm') as number[];
    expect(GEOMETRY.servo1.width).toBe(servo[0]);
    expect(GEOMETRY.servo1.height).toBe(servo[2]);
    expect(GEOMETRY.servo1.centerZ).toBe((p('servo1_mount', 'body_center_mm') as number[])[2]);
  });
});
