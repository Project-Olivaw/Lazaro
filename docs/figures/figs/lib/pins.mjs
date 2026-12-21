// A pin bank: a machined block with a grid of bores and one pin per value standing out of each.
// A pin's height is the value's size (Q12, 4096 = 1.0, clamped to 1); bright steel pins are
// positive, dark ones negative, so a whole layer of the network reads at a glance. Used for the
// observation (3 frames of 13) and the two hidden layers (64 each) of the policy figure.
import * as k from "../../kit/vendor/anatomy/kit/iso-kit.mjs";
import { builder } from "../../kit/core/part.mjs";
import * as g from "../../kit/core/geo.mjs";

export const BANK = { pitch: 4, margin: 3.2, h: 6, pinR: 0.9, full: 12, least: 0.8 };

/** The block's plan for `cols` along y and `rows` along x (rows grow toward -x, the back). */
export const planOf = (cols, rows) => {
  const w = (rows - 1) * BANK.pitch + 2 * BANK.margin;
  const d = (cols - 1) * BANK.pitch + 2 * BANK.margin;
  return { x: -w / 2, y: -d / 2, w, d, r: 1.2 };
};

/** The block alone (static). opts: { at, cols, rows }. */
export function bankBlock(P, opts = {}) {
  const { cols, rows } = opts;
  const b = builder(P, opts, opts.name ?? "bank");
  const { F } = b;
  const plan = planOf(cols, rows);
  const H = BANK.h;
  b.mat("black-alu", () => {
    b.box(plan, 0, H, { tone: "mid", name: "block", inner: k.lineSvg(g.seam(F, P, plan, 1.4, 4), { tone: "faint" }) }, { bevel: 0.5 });
    b.line(g.planLine(F, P, k.insetPlan(plan, 1.4), H, 4), { tone: "lo" });
  });
  const bores = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) bores.push(cellOf(plan, cols, rows, r, c));
  b.raw(`<path class="iso-fill" style="fill:var(--anatomy-shade-0)" d="${bores.map(([x, y]) => g.circleTop(F, P, x, y, BANK.pinR + 0.35, H + 0.01, 16)).join("")}"/>`);
  b.mat("steel", () => b.dotsAt(k.corners(plan, 1.6).map(([x, y]) => [x, y, H]), { size: 0.45, tone: "mid" }));
  b.anchor("top", [0, 0, H]);
  return b.done();
}

function cellOf(plan, cols, rows, r, c) {
  return [plan.x + plan.w - BANK.margin - r * BANK.pitch, plan.y + BANK.margin + c * BANK.pitch];
}

/** The pins for `values` (row-major: rows of `cols`), live. opts: { at, cols, rows, values }. */
export function bankPins(P, opts = {}) {
  const { cols, rows, values } = opts;
  const b = builder(P, opts, opts.name ?? "pins");
  const plan = planOf(cols, rows);
  const H = BANK.h;
  const entries = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = values[r * cols + c] / 4096;
      const [x, y] = cellOf(plan, cols, rows, r, c);
      const h = BANK.least + Math.min(1, Math.abs(v)) * BANK.full;
      entries.push([[x, y, H + h / 2], () => b.mat(v >= 0 ? "tin" : "black", () => b.cyl(x, y, BANK.pinR, H, h, { tone: "hi", name: "pin" }, { steps: 16, bevel: 0.2 }))]);
    }
  }
  b.sorted(entries);
  return b.done();
}
