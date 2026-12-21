// A tilt dial on a post: a round face standing in the xz plane (facing +y), ticks every 10 degrees
// hanging from the bezel, longer ones at 0, 60 and 90, and a needle that leans as the robot does
// (0 up, + toward +x). The two thresholds the firmware uses are marked: under 12 degrees is
// standing, over 60 degrees is fallen (firmware/lazaro-core/src/config.rs, lazaro-imu tilt).
import { builder } from "../../kit/core/part.mjs";
import * as g from "../../kit/core/geo.mjs";

const RAD = Math.PI / 180;

/** The stand and face. opts: { at: [x, y, z] the dial centre, r, from, to (degrees shown) }. */
export function dialStand(P, opts = {}) {
  const { r = 20, from = -40, to = 130 } = opts;
  const b = builder(P, { at: [0, 0, 0] }, opts.name ?? "dial");
  const [cx, cy, cz] = opts.at;
  const W = (a, rr, y = cy + 4.01) => [cx + rr * Math.sin(a * RAD), y, cz + rr * Math.cos(a * RAD)];
  const ring = (rr, y, a0 = 0, a1 = 360, n = 72) => g.path(b.F, P, Array.from({ length: n + 1 }, (_, i) => W(a0 + ((a1 - a0) * i) / n, rr, y)), a1 - a0 >= 360);
  // foot on the bench, a post, a collar under the face
  b.mat("black-alu", () => {
    b.box({ x: cx - 14, y: cy - 6, w: 28, d: 14, r: 2 }, 0, 4, { tone: "mid", name: "foot" }, { bevel: 0.5 });
    b.cyl(cx, cy + 1, 3.2, 4, cz - r - 4 - 2, { tone: "hi", name: "post", inner: "" }, { steps: 28 });
    b.cyl(cx, cy + 1, 4.6, cz - r - 6, 2.6, { tone: "mid", name: "collar" }, { steps: 28, bevel: 0.3 });
  });
  b.mat("steel", () => b.dotsAt([[cx - 10, cy - 2, 4], [cx + 10, cy - 2, 4], [cx - 10, cy + 5, 4], [cx + 10, cy + 5, 4]], { size: 0.55, tone: "mid" }));
  // the case: a short drum along y, a bezel ring on its front
  b.mat("black-alu", () => b.turned([cx, cy - 2, cz], [0, 1, 0], [[0, r + 2], [5, r + 2]], { tone: "mid", name: "case" }));
  b.mat("ivory", () => b.turned([cx, cy + 3, cz], [0, 1, 0], [[0, r], [1, r]], { tone: "hi", name: "face" }));
  // ticks every 10 degrees from the bezel inward; 0, 60 and 90 longer
  const minor = [];
  const major = [];
  for (let a = from; a <= to + 1e-6; a += 10) {
    const long = a === 0 || a === 60 || a === 90;
    (long ? major : minor).push(g.path(b.F, P, [W(a, r - 1.2), W(a, r - (long ? 5.4 : 3.2))]));
  }
  b.line(ring(r - 1.2, cy + 4.01, from, to, 60), { tone: "lo" });
  b.line(minor.join(""), { tone: "lo", free: "end" }).line(major.join(""), { tone: "mid", free: "end" });
  // the standing band (within 12 degrees) as a closed sector outline near the hub
  const band = [...Array.from({ length: 9 }, (_, i) => W(-12 + 3 * i, r - 8)), ...Array.from({ length: 9 }, (_, i) => W(12 - 3 * i, r - 10.5))];
  b.line(g.path(b.F, P, band, true), { tone: "mid" });
  b.anchor("centre", [cx, cy + 4.01, cz]);
  return b.done();
}

/** The needle and its hub, leaning `deg` from up. */
export function dialNeedle(P, opts = {}) {
  const { r = 20, deg = 0 } = opts;
  const b = builder(P, { at: [0, 0, 0] }, opts.name ?? "needle");
  const [cx, cy, cz] = opts.at;
  const a = deg * RAD;
  const tail = [cx - 4 * Math.sin(a), cy + 5.1, cz - 4 * Math.cos(a)];
  b.mat("black", () => b.turned([cx, cy + 4, cz], [0, 1, 0], [[0, 2.2], [0.8, 2.2]], { tone: "mid", name: "hub" }));
  const len = r - 4 + 4;
  const dir = [Math.sin(a), 0, Math.cos(a)];
  b.mat("black", () => b.bar(tail, dir, [[-0.6, -0.3], [0.6, -0.3], [0.25, 0.3], [-0.25, 0.3]], 0, len, { tone: "hi", name: "pointer" }));
  return b.done();
}
