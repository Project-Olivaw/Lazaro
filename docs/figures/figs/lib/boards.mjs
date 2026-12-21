// Parts the kit does not have yet, written like kit parts (local frame, z up, top face at z = 0):
// the GY-6500 IMU breakout, a USB-C plug on its cable, and a cable-tie mount.
// GY-6500: about 15 x 25 mm [measure] (kit/parts/SOURCES.md), MPU-6500 QFN 3 x 3 x 0.9 (TDK),
// ten pads at 2.54 mm along one long edge: VCC GND SCL SDA EDA ECL AD0 INT NCS FSYNC.
import * as k from "../../kit/vendor/anatomy/kit/iso-kit.mjs";
import { builder } from "../../kit/core/part.mjs";
import * as g from "../../kit/core/geo.mjs";
import { chip, hole, ic, pads, silkBox } from "../../kit/parts/common.mjs";

export const GY6500_PINS = ["VCC", "GND", "SCL", "SDA", "EDA", "ECL", "AD0", "INT", "NCS", "FSYNC"];

/** GY-6500: pads along local -y edge, x from left to right. Anchors `pin:<name>`. */
export function gy6500(P, opts = {}) {
  const b = builder(P, opts, opts.name ?? "gy6500");
  const { F } = b;
  const L = 25.4;
  const W = 15.2;
  const T = 1.6;
  const plan = { x: -L / 2, y: -W / 2, w: L, d: W, r: 0.8 };
  const xs = GY6500_PINS.map((_, i) => -L / 2 + 1.27 + i * 2.54);
  const y = -W / 2 + 1.5;
  b.mat("pcb-purple", () => {
    b.box(plan, -T, T, { tone: "mid", name: "pcb", inner: k.lineSvg(g.seam(F, P, plan, -T / 2, 3), { tone: "faint" }) }, { steps: 3, bevel: 0.3 });
    silkBox(b, { x: -L / 2 + 0.5, y: y + 1.3, w: L - 1, d: 0.01, r: 0 }, 0, "faint");
  });
  for (const x of [-L / 2 + 2.6, L / 2 - 2.6]) hole(b, x, W / 2 - 2.6, 0, 1.5, { ring: 0.4 });
  pads(b, xs.map((x) => [x, y]), 0, { r: 0.8, tip: 0 });
  b.sorted([
    [[-1, 2, 0.5], () => ic(b, -1, 2.2, 0, { w: 3, d: 3, h: 0.9, n: 4, pitch: 0.5, lead: 0.25, sides: 4 })],
    [[5.2, 2, 0.5], () => ic(b, 5.2, 2.2, 0, { w: 2.9, d: 1.6, h: 1.0, n: 3, pitch: 0.95, lead: 0.45, marks: false })],
    ...[[-6, 0.6, "x"], [-6, 3.6, "x"], [2.8, 4.8, "y"], [8.2, 0.8, "y"], [9.8, 4.4, "x"]].map(([x, yy, along]) => [[x, yy, 0.3], () => chip(b, x, yy, 0, { along, mat: "ceramic", l: 1.0, w: 0.5, h: 0.35, cap: 0.2 })]),
  ]);
  xs.forEach((x, i) => b.anchor(`pin:${GY6500_PINS[i]}`, [x, y, 0]));
  return b.done();
}

/** A USB-C plug with its strain relief, mating face at local x = 0 facing -x, cable leaving +x. */
export function usbcPlug(P, opts = {}) {
  const b = builder(P, opts, opts.name ?? "usbc-plug");
  const zc = opts.zc ?? 1.6;
  const body = (x0, x1, w, h, mat, tone, name) => b.mat(mat, () => b.box({ x: x0, y: -w / 2, w: x1 - x0, d: w, r: Math.min(1.4, h / 2) }, zc - h / 2, h, { tone, name }, { steps: 4, bevel: 0.3 }));
  body(0, 6.5, 8.2, 2.4, "tin", "hi", "shell");
  body(6.5, 20, 11, 6.2, "black", "mid", "overmould");
  body(20, 25, 6, 4.6, "black", "lo", "boot");
  b.anchor("cable", [25, 0, zc]);
  return b.done();
}

/** A cable-tie mount on the bench with a tie round the cable: the cable ends on its `face`. */
export function tieMount(P, opts = {}) {
  const b = builder(P, opts, opts.name ?? "tie-mount");
  const zc = opts.zc ?? 2.4;
  b.mat("black", () => {
    b.box({ x: -6, y: -6, w: 12, d: 12, r: 1.4 }, 0, 1.2, { tone: "mid", name: "pad" }, { bevel: 0.3 });
    b.box({ x: -4.2, y: -4.2, w: 8.4, d: 8.4, r: 0.8 }, 1.2, zc + 1.8 - 1.2, { tone: "hi", name: "block" }, { bevel: 0.3 });
  });
  const slot = g.path(b.F, P, [[-4.21, -1.6, zc + 0.2], [-4.21, 1.6, zc + 0.2], [-4.21, 1.6, zc + 1.2], [-4.21, -1.6, zc + 1.2]], true);
  b.raw(`<path class="iso-fill" style="fill:var(--anatomy-shade-0)" d="${slot}"/>`).line(slot, { tone: "lo" });
  b.anchor("face", [-4.2, 0, zc]);
  return b.done();
}
