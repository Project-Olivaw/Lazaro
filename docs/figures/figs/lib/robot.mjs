// Lázaro drawn for the figures, from hardware/params.toml and the Fusion parameters in
// hardware/cad/fusion/build_lazaro.py. Base frame: origin at the centre of the plate's bottom face,
// x in the plane of motion, y toward the horns, z up. Both servo shafts lie along +y, so every part is
// a prism along y whose cross-section turns in the xz plane: the base by the tilt, the bracket by J1,
// the arm by J1 + J2. Positive angles tip toward +x, as in the simulator.
import { builder } from "../../kit/core/part.mjs";
import * as g from "../../kit/core/geo.mjs";

const RAD = Math.PI / 180;

// Sizes in mm (params.toml [base] [j1] [j2] [beam], CAD parameters for the rest).
export const D = {
  plate: { x: 25, y: 35, h: 4 },
  tongue: { w: 10, l: 6, h: 2.5 },
  mcu: { x0: -23.8, x1: 1.8, y0: -35, y1: -0.7 },
  imu: { x0: 6.5, x1: 21.5, y0: -30.5, y1: -5.5 },
  wall: { x: 8.8, y0: -0.6, y1: 2.4, z0: 4, z1: 42.25 },
  j1: { z: 30, seat: 13 },
  link: 40,
  j2: { seat: 27 },
  bracket: { x: 8.8, y0: 13.4, y1: 19, z0: -8, z1: 52.25 },
  arm: { half: 5, y0: 30, y1: 36, root: -8, tip: 102 },
  servo: { half: 6.1, len: 22.8, shaft: 5.9, body: 22.5, boss: 4, tabSpan: 32.5, tabZ: 15.9, tabT: 2.5, hole: 13.9 },
};

/** A convex rounded rectangle in a plane, as a polygon (corner radius r, n points per corner). */
export function roundRect(x0, x1, z0, z1, r = 0, n = 4) {
  if (r <= 0) return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const out = [];
  const corner = (cx, cz, a0) => {
    for (let i = 0; i <= n; i++) {
      const a = (a0 + (90 * i) / n) * RAD;
      out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
    }
  };
  corner(x1 - r, z0 + r, -90);
  corner(x1 - r, z1 - r, 0);
  corner(x0 + r, z1 - r, 90);
  corner(x0 + r, z0 + r, 180);
  return out;
}

/** Rotation in the xz plane by `deg` about +y: tips +z toward +x. */
export const turn = (deg, [ox, oz] = [0, 0]) => {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return ([x, z]) => [ox + x * c + z * s, oz - x * s + z * c];
};

/** The three frames of a pose: base, link (origin J1), arm (origin J2), each local xz to world xz. */
export function framesOf({ s = 0, z = 0, tilt = 0, j1 = 0, j2 = 0 }) {
  const base = turn(tilt, [s, z]);
  const J1 = base([0, D.j1.z]);
  const link = turn(tilt + j1, J1);
  const J2 = link([0, D.link]);
  const arm = turn(tilt + j1 + j2, J2);
  return { base, link, arm, J1, J2 };
}

/** World xz points that bound the robot in a pose (for fitting the camera over a motion). */
export function envelope(pose) {
  const { base, link, arm } = framesOf(pose);
  const P = D.plate;
  const pts = [[-P.x, 0], [P.x, 0], [-P.x, P.h], [P.x, P.h], [0, D.wall.z1]].map(base);
  pts.push(...[[-D.bracket.x, D.bracket.z0], [D.bracket.x, D.bracket.z1]].map(link));
  pts.push(...[[-D.arm.half, D.arm.root], [D.arm.half, D.arm.tip + D.arm.half]].map(arm));
  return pts.flatMap(([x, zz]) => [[x, -P.y - D.tongue.l, zz], [x, D.arm.y1, zz]]);
}

/**
 * The robot in a pose. opts: { s, z, tilt, j1, j2 } (mm and degrees, as the simulator logs them),
 * `lit` lights the arm. Anchors: `j1`, `j2` (shaft centres on the horn side), `tip` (arm tip).
 */
export function robot(P, opts = {}) {
  const b = builder(P, { at: [0, 0, 0] }, opts.name ?? "lazaro");
  const fr = framesOf(opts);
  const S = D.servo;
  // A local convex polygon in frame T as a prism from y0 to y1.
  const slab = (T, poly, y0, y1, style, o = {}) => {
    const pts = poly.map(T).map(([x, zz]) => [-x, zz]);
    return b.bar([0, y0, 0], [0, 1, 0], pts, 0, y1 - y0, style, o);
  };
  const disc = (T, at, y0, y1, r, style, o = {}) => {
    const [x, zz] = T(at);
    return b.turned([x, y0, zz], [0, 1, 0], [[0, r], [y1 - y0, r]], style, o);
  };
  const W3 = (T, [x, zz], y) => { const [wx, wz] = T([x, zz]); return [wx, y, wz]; };
  const face = (T, pts, y, closed = true) => g.path(b.F, P, pts.map((q) => W3(T, q, y)), closed);
  const dark = (d) => b.raw(`<path class="iso-fill" style="fill:var(--anatomy-shade-0)" d="${d}"/>`);
  const circle = (T, [cx, cz], r, y, n = 24) => face(T, Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cz + r * Math.sin((i / n) * 2 * Math.PI)]), y);

  // A servo in frame T with its shaft at local (0, shaftZ): body hangs below the shaft along -z,
  // the output boss and spline point to +y and end on the horn seat.
  const servo = (T, shaftZ, seat, name, back) => {
    const top = shaftZ + S.shaft;
    const bot = top - S.len;
    const yTop = seat - S.boss;
    const y0 = yTop - S.body;
    const yTab = y0 + S.tabZ;
    const mid = top - S.len / 2;
    const body = (ya, yb) => b.mat("black", () => slab(T, roundRect(-S.half, S.half, bot, top, 0.8), ya, yb, { tone: "mid", name: `${name}-case` }));
    return [
      [W3(T, [0, mid], (y0 + back) / 2), () => body(y0, back)],
      [W3(T, [0, mid], (back + yTop) / 2), () => {
        body(back, yTop);
        const side = (x, zz, ya, yb) => g.path(b.F, P, [W3(T, [x, zz], ya), W3(T, [x, zz], yb)]);
        b.line(side(S.half + 0.01, mid + 3, y0 + 4, y0 + 15) + side(S.half + 0.01, mid, y0 + 4, y0 + 12) + side(S.half + 0.01, mid - 3, y0 + 4, y0 + 13.5), { tone: "lo", free: true });
      }],
      [W3(T, [0, mid], yTab + 1), () => b.mat("black", () => {
        slab(T, roundRect(-S.half, S.half, mid - S.tabSpan / 2, mid + S.tabSpan / 2, 0.6), yTab, yTab + S.tabT, { tone: "hi", name: `${name}-tabs` });
        for (const dz of [-S.hole, S.hole]) disc(T, [0, mid + dz], yTab + S.tabT, yTab + S.tabT + 1.2, 1.9, { tone: "hi", name: `${name}-screw` });
      })],
      [W3(T, [0, shaftZ], yTop + 1), () => {
        b.mat("black", () => disc(T, [0, shaftZ], yTop, seat - 1.5, 5.9, { tone: "hi", name: `${name}-boss` }));
        b.mat("brass", () => disc(T, [0, shaftZ], seat - 1.5, seat, 2.4, { tone: "hi", name: `${name}-spline` }));
      }],
    ];
  };

  const parts = [];
  // Base: plate, cable tongue, boards in their pockets, the J1 wall.
  const Pl = D.plate;
  b.mat("print-white", () => {
    slab(fr.base, roundRect(-Pl.x, Pl.x, 0, Pl.h, 0.6), -Pl.y, Pl.y, { tone: "hi", name: "plate" });
    slab(fr.base, roundRect(-D.tongue.w / 2, D.tongue.w / 2, 0, D.tongue.h, 0.4), -Pl.y - D.tongue.l, -Pl.y, { tone: "mid", name: "tongue" });
  });
  const top = Pl.h;
  const M = D.mcu;
  parts.push([W3(fr.base, [(M.x0 + M.x1) / 2, top], (M.y0 + M.y1) / 2), () => {
    b.mat("pcb-blue", () => slab(fr.base, roundRect(M.x0, M.x1, top, top + 0.6, 0.2), M.y0, M.y1, { tone: "mid", name: "s2mini" }));
    b.mat("black", () => slab(fr.base, roundRect(-14.5, -7.5, top + 0.6, top + 1.5, 0.2), -22, -15, { tone: "hi", name: "esp32s2" }));
    b.mat("tin", () => slab(fr.base, roundRect(-15.5, -6.5, top + 0.6, top + 3.8, 0.8), -36.5, -29, { tone: "mid", name: "usbc" }));
    b.mat("tin", () => slab(fr.base, roundRect(-6, -3, top + 0.6, top + 1.4, 0.2), -24, -21, { tone: "hi", name: "crystal" }));
    // two rows of eight pads along each long edge, from the antenna end; the antenna's keep-out
    const z1 = top + 0.61;
    const pads = [M.x0 + 1.3, M.x0 + 3.84, M.x1 - 3.84, M.x1 - 1.3].flatMap((x) => Array.from({ length: 8 }, (_, i) => W3(fr.base, [x, z1], M.y1 - 9.6 - i * 2.54)));
    b.mat("tin", () => b.dotsAt(pads, { size: 0.55, tone: "mid" }));
    b.line(g.path(b.F, P, [[M.x0 + 6, M.y1 - 1], [M.x1 - 6, M.y1 - 1], [M.x1 - 6, M.y1 - 7.6], [M.x0 + 6, M.y1 - 7.6]].map(([x, y]) => W3(fr.base, [x, z1], y)), true), { tone: "faint" });
  }]);
  for (const x of [M.x0 - 1.2, M.x1]) {
    parts.push([W3(fr.base, [x + 0.6, top + 1.2], -17.85), () => b.mat("print-white", () => slab(fr.base, roundRect(x, x + 1.2, top, top + 2.5, 0.3), -20.85, -14.85, { tone: "hi", name: "clip" }))]);
  }
  const I = D.imu;
  parts.push([W3(fr.base, [(I.x0 + I.x1) / 2, top], (I.y0 + I.y1) / 2), () => {
    b.mat("pcb-purple", () => slab(fr.base, roundRect(I.x0, I.x1, top, top + 0.6, 0.2), I.y0, I.y1, { tone: "mid", name: "gy6500" }));
    b.mat("black", () => slab(fr.base, roundRect(12.5, 15.5, top + 0.6, top + 1.5, 0.1), -19.5, -16.5, { tone: "hi", name: "mpu6500" }));
    b.mat("tin", () => {
      for (const x of [9, 19]) disc(fr.base, [x, top + 0.6], -8, -7.4, 1.9, { tone: "hi", name: "imu-screw" });
    });
    // ten header holes along the long edge: VCC GND SCL SDA EDA ECL AD0 INT NCS FSYNC
    const holes = Array.from({ length: 10 }, (_, i) => W3(fr.base, [I.x0 + 1.4, top + 0.61], I.y0 + 1.1 + i * 2.54));
    b.mat("tin", () => b.dotsAt(holes, { size: 0.5, tone: "mid" }));
  }]);
  const Wl = D.wall;
  const j1 = servo(fr.base, D.j1.z, D.j1.seat, "j1", Wl.y0);
  parts.push(j1[0]);
  parts.push([W3(fr.base, [0, (Wl.z0 + Wl.z1) / 2], (Wl.y0 + Wl.y1) / 2), () => b.mat("print-white", () => slab(fr.base, roundRect(-Wl.x, Wl.x, Wl.z0, Wl.z1, 1.2), Wl.y0, Wl.y1, { tone: "hi", name: "wall" }))]);
  parts.push(...j1.slice(1));

  // Link: J1's horn (its hub sits in the bracket's pocket), the bracket, servo J2 in its window.
  const Br = D.bracket;
  parts.push([W3(fr.link, [0, 0], D.j1.seat + 1), () => b.mat("ivory", () => disc(fr.link, [0, 0], D.j1.seat, D.j1.seat + 4.5, 3.8, { tone: "hi", name: "horn-j1" }))]);
  const j2 = servo(fr.link, D.link, D.j2.seat, "j2", Br.y0);
  parts.push(j2[0]);
  parts.push([W3(fr.link, [0, 22], (Br.y0 + Br.y1) / 2), () => b.mat("print-white", () => {
    const hub = [[-7, Br.z0], [7, Br.z0], [Br.x, Br.z0 + 6], [Br.x, Br.z1 - 1.2], [Br.x - 1.2, Br.z1], [-Br.x + 1.2, Br.z1], [-Br.x, Br.z1 - 1.2], [-Br.x, Br.z0 + 6]];
    slab(fr.link, hub, Br.y0, Br.y1, { tone: "hi", name: "bracket" });
    const hole = circle(fr.link, [0, 0], 2.3, Br.y1 + 0.01);
    dark(hole);
    b.line(hole, { tone: "lo" });
    const win = face(fr.link, roundRect(-6.4, 6.4, 22.8, 46.2, 0.8), Br.y1 + 0.01);
    b.line(win, { tone: "lo" });
  })]);
  parts.push(...j2.slice(1));

  // Arm: J2's horn, then the bar on it.
  const Ar = D.arm;
  parts.push([W3(fr.arm, [0, 0], D.j2.seat + 1.5), () => b.mat("ivory", () => {
    disc(fr.arm, [0, 0], D.j2.seat, Ar.y0, 3.8, { tone: "hi", name: "horn" });
  })]);
  parts.push([W3(fr.arm, [0, 45], (Ar.y0 + Ar.y1) / 2), () => b.mat("print-orange", () => {
    const n = 10;
    const tip = Array.from({ length: n + 1 }, (_, i) => [Ar.half * Math.cos((i / n) * Math.PI), Ar.tip + Ar.half * Math.sin((i / n) * Math.PI)]);
    slab(fr.arm, [[-Ar.half, Ar.root + 1], [-Ar.half + 1, Ar.root], [Ar.half - 1, Ar.root], [Ar.half, Ar.root + 1], ...tip], Ar.y0, Ar.y1, { tone: "hi", lit: opts.lit, name: "arm" });
    const hole = circle(fr.arm, [0, 0], 2.3, Ar.y1 + 0.01);
    dark(hole);
    b.line(hole, { tone: "lo" });
    b.line(face(fr.arm, roundRect(-3.2, 3.2, Ar.tip - 14, Ar.tip + 1, 1.2), Ar.y1 + 0.01), { tone: "faint" });
  })]);
  b.sorted(parts);
  b.anchor("j1", W3(fr.link, [0, 0], Br.y1)).anchor("j2", W3(fr.arm, [0, 0], Ar.y1)).anchor("tip", W3(fr.arm, [0, Ar.tip + Ar.half], (Ar.y0 + Ar.y1) / 2));
  return b.done();
}

