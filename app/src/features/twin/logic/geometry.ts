/**
 * The 2D digital twin: Lázaro's side view (the x–z plane of motion) from `state`.
 *
 * Numbers mirror `../hardware/params.toml` (the single source of truth; `geometry.test.ts`
 * re-reads it so a CAD change cannot silently drift from the twin). Frames, as there:
 *   - base frame: origin at the centre of the base plate's BOTTOM face, +z up, +x along the
 *     plane of motion (the side the arm swings to at positive joint angles);
 *   - joint angle 0 = the link points straight up; positive = right-hand rotation about +y,
 *     which tips the link towards +x. `pitch_cdeg` + = the whole robot tipped towards +x.
 *
 * World frame for drawing: ground at z = 0, robot pivoting on the plate's bottom edge on the side
 * it tips to, and lifted if a pose would push any part below the ground (it is then propped up).
 */

export type Pt = { x: number; z: number };

export const GEOMETRY = {
  base: { lengthX: 50, thickness: 4 },
  /** Servo 1 body hanging from its wall (CAD v1): 12.2 wide (x), 22.8 tall (z), centred at z = 24.5. */
  servo1: { width: 12.2, height: 22.8, centerZ: 24.5 },
  j1: { x: 0, z: 30 },
  /** Bracket carrying servo 2 (CAD v1): J1 → J2 is 40 along the link; collision box 14 wide, z −8…52. */
  link1: { length: 40, width: 14, fromZ: -8, toZ: 52 },
  /** The arm: 110 long, 10 wide, 8 of it behind the J2 axis. */
  beam: { length: 110, width: 10, overhang: 8 },
} as const;

export const cdegToRad = (cdeg: number) => ((Number.isFinite(cdeg) ? cdeg : 0) / 100) * (Math.PI / 180);

/** Right-hand rotation about +y in the x–z plane: positive tips +z towards +x. */
export function rotate(p: Pt, rad: number): Pt {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: p.x * c + p.z * s, z: -p.x * s + p.z * c };
}

const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, z: a.z + b.z });

/** A rectangle along a link axis: `from`…`to` along the axis, `width` across, starting at `origin`. */
function bar(origin: Pt, rad: number, from: number, to: number, width: number): Pt[] {
  const h = width / 2;
  return [
    { x: -h, z: from },
    { x: h, z: from },
    { x: h, z: to },
    { x: -h, z: to },
  ].map((p) => add(origin, rotate(p, rad)));
}

export type TwinPose = {
  plate: Pt[];
  servo1: Pt[];
  link1: Pt[];
  beam: Pt[];
  j1: Pt;
  j2: Pt;
  armRoot: Pt;
  armTip: Pt;
  /** How far the robot was lifted to keep everything above the ground (mm). */
  lift: number;
};

/** The robot in its own base frame (no pitch). */
export function bodyPose(tgt: readonly [number, number]): Omit<TwinPose, 'lift'> {
  const g = GEOMETRY;
  const a1 = cdegToRad(tgt[0]);
  const a2 = a1 + cdegToRad(tgt[1]); // J2 is relative to link 1
  const half = g.base.lengthX / 2;
  const j1: Pt = { x: g.j1.x, z: g.j1.z };
  const j2 = add(j1, rotate({ x: 0, z: g.link1.length }, a1));
  return {
    plate: [
      { x: -half, z: 0 },
      { x: half, z: 0 },
      { x: half, z: g.base.thickness },
      { x: -half, z: g.base.thickness },
    ],
    servo1: bar({ x: 0, z: g.servo1.centerZ }, 0, -g.servo1.height / 2, g.servo1.height / 2, g.servo1.width),
    link1: bar(j1, a1, g.link1.fromZ, g.link1.toZ, g.link1.width),
    beam: bar(j2, a2, -g.beam.overhang, g.beam.length - g.beam.overhang, g.beam.width),
    j1,
    j2,
    armRoot: add(j2, rotate({ x: 0, z: -g.beam.overhang }, a2)),
    armTip: add(j2, rotate({ x: 0, z: g.beam.length - g.beam.overhang }, a2)),
  };
}

/** The robot in the world: tipped by `pitch_cdeg` about its plate edge, resting on the ground. */
export function twinPose(pitchCdeg: number, tgt: readonly [number, number]): TwinPose {
  const body = bodyPose(tgt);
  const pitch = cdegToRad(pitchCdeg);
  const side = Math.sign(pitch);
  const pivot: Pt = { x: (side * GEOMETRY.base.lengthX) / 2, z: 0 };
  const turned = rotate(pivot, pitch);
  const shift: Pt = { x: pivot.x - turned.x, z: pivot.z - turned.z };
  const place = (p: Pt) => add(rotate(p, pitch), shift);
  const placed = {
    plate: body.plate.map(place),
    servo1: body.servo1.map(place),
    link1: body.link1.map(place),
    beam: body.beam.map(place),
    j1: place(body.j1),
    j2: place(body.j2),
    armRoot: place(body.armRoot),
    armTip: place(body.armTip),
  };
  const minZ = Math.min(...[...placed.plate, ...placed.servo1, ...placed.link1, ...placed.beam].map((p) => p.z));
  const lift = minZ < 0 ? -minZ : 0;
  if (lift === 0) return { ...placed, lift };
  const up = (p: Pt): Pt => ({ x: p.x, z: p.z + lift });
  return {
    plate: placed.plate.map(up),
    servo1: placed.servo1.map(up),
    link1: placed.link1.map(up),
    beam: placed.beam.map(up),
    j1: up(placed.j1),
    j2: up(placed.j2),
    armRoot: up(placed.armRoot),
    armTip: up(placed.armTip),
    lift,
  };
}

// ------------------------------------------------------------------ drawing

/** The fixed world window the twin is drawn in (mm). Fixed so the robot never jumps in scale. */
export const VIEW = { minX: -200, maxX: 200, minZ: -14, maxZ: 196 } as const;
export const VIEW_ASPECT = (VIEW.maxX - VIEW.minX) / (VIEW.maxZ - VIEW.minZ);

export type Viewport = { width: number; height: number };

/** World mm → screen px (y down). */
export function toScreen(p: Pt, vp: Viewport): { x: number; y: number } {
  const sx = vp.width / (VIEW.maxX - VIEW.minX);
  const sy = vp.height / (VIEW.maxZ - VIEW.minZ);
  const s = Math.min(sx, sy);
  const ox = (vp.width - s * (VIEW.maxX - VIEW.minX)) / 2;
  const oy = (vp.height - s * (VIEW.maxZ - VIEW.minZ)) / 2;
  return { x: ox + (p.x - VIEW.minX) * s, y: oy + (VIEW.maxZ - p.z) * s };
}

/** An SVG `points` attribute. */
export function svgPoints(pts: readonly Pt[], vp: Viewport): string {
  return pts
    .map((p) => {
      const s = toScreen(p, vp);
      return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
    })
    .join(' ');
}

/** Scale (px per mm) for line widths and joint radii. */
export function pxPerMm(vp: Viewport): number {
  return Math.min(vp.width / (VIEW.maxX - VIEW.minX), vp.height / (VIEW.maxZ - VIEW.minZ));
}
