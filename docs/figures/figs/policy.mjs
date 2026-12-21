// Fig 2: the policy as an instrument. Every 20 ms the firmware builds a 39-value observation (three
// frames of 13: accelerometer, gyro, last targets, last action, command), runs two layers of 64
// neurons and a 2-value output in 16-bit integers (6 720 multiply-adds), and the limiter turns the
// output into servo targets. Each value is a pin: the left bank is the observation, the two square
// banks the hidden layers, the horns the targets. The numbers are the real ones from one get-up in
// the simulator (tools/getup_data.py, the same run as Fig 1), computed by the same integer code.
import { benchPlate } from "../kit/parts/bench.mjs";
import { esp32S2Mini } from "../kit/parts/esp32.mjs";
import { servoHorn, servoMg90s } from "../kit/parts/servos.mjs";
import { smooth } from "../kit/core/time.mjs";
import { bankBlock, bankPins } from "./lib/pins.mjs";
import { META, TICKS } from "./data/getup.mjs";

const SHOW = 34; // ticks shown: the get-up is over by tick 32
const PER = 0.25; // s of figure time per 20 ms tick
const HOLD = 1.0;
const OBS = { at: [-8, 52, 0], cols: 13, rows: 3 };
const H1 = { at: [-8, 4, 0], cols: 8, rows: 8 };
const H2 = { at: [-8, -38, 0], cols: 8, rows: 8 };
const BOARD = { at: [34, 22, 1.6], rot: 90 };
const SERVO = [[24, -44, 0], [48, -44, 0]];
const SHAFT_X = 22.8 / 2 - 6.1;
const MACS = 39 * 64 + 64 * 64 + 64 * 2;

/** Values between tick n and n + 1, eased over the first 0.1 s of the step. */
function stateAt(t) {
  const f = Math.max(0, Math.min(SHOW - 1, (t - HOLD) / PER));
  const n = Math.floor(f);
  const w = smooth(0, 0.4, f - n);
  const a = TICKS[n];
  const b = TICKS[Math.min(SHOW - 1, n + 1)];
  const mix = (key) => a[key].map((v, i) => (n + 1 < SHOW && f > n ? v + (b[key][i] - v) * w : v));
  return { n: f >= SHOW - 1 ? SHOW - 1 : n + (w > 0.5 ? 1 : 0), x: mix("x"), h1: mix("h1"), h2: mix("h2"), tg: mix("tg") };
}

const sign = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(Math.round(x))}°`;

export default {
  id: "policy",
  fig: "Fig 2",
  title: "The policy, in integers",
  hint: "one 20 ms tick every quarter second",
  caption: `Each pin is one number of the network on the S2 Mini: 39 observations (left, three frames of 13), two hidden layers of 64, and the two servo targets the horns turn to. Bright pins are positive, dark ones negative; full height is 1.0 (4096 in Q12). ${MACS} integer multiply-adds per tick, no floating point. Values from the get-up of Fig 1 (seed ${META.seed}). Only the signal wires are drawn; their pads are illustrative.`,
  keys: [{ mark: "lit", label: "J1 horn: the target the policy sends" }, { mark: "hi", label: "pins: one per value, dark = negative" }],
  width: 900,
  height: 560,
  camera: { azimuth: 36, pad: 26 },
  model: {
    duration: HOLD + SHOW * PER + 1,
    at: (t) => stateAt(t),
    readout: (s) => `tick ${s.n} · J1 → ${sign(s.tg[0] / 100)} · J2 → ${sign(s.tg[1] / 100)}`,
  },
  scene(sc, s) {
    sc.add("bench", (P) => benchPlate(P, { at: [6, -4, 0], w: 120, d: 168 }));
    for (const [name, bank, values] of [["obs", OBS, s.x], ["h1", H1, s.h1], ["h2", H2, s.h2]]) {
      sc.add(name, (P) => bankBlock(P, { ...bank, name }));
      sc.add(`${name}-pins`, (P) => bankPins(P, { ...bank, values, name: `${name}-pins` }), { live: true });
    }
    sc.add("board", (P) => esp32S2Mini(P, BOARD));
    SERVO.forEach((at, i) => {
      const name = `j${i + 1}`;
      sc.add(name, (P) => servoMg90s(P, { at, rot: -90, horn: false, name }));
      const shaft = [at[0], at[1] - SHAFT_X, 28.5];
      sc.add(`${name}-horn`, (P) => servoHorn(P, { at: shaft, angle: 180 - s.tg[i] / 100, lit: i === 0, name: `${name}-horn` }), { live: true });
      const cable = sc.anchor(name, "cable");
      const pad = sc.anchor("board", `pin:${[27, 3][i]}`);
      const z = 9 + 5 * i;
      const route = [cable, [cable[0], cable[1] + 6, cable[2]], [cable[0], cable[1] + 12, z], [pad[0], pad[1] - 8, z], [pad[0], pad[1], pad[2] + 6], pad];
      sc.cable(`${name}-signal`, route, 0.5, { material: "wire-orange", fillet: 9 });
    });
  },
  still: HOLD + 12 * PER,
  stills: [{ name: "fig-policy", t: HOLD + 12 * PER }],
  video: { from: 0, to: HOLD + SHOW * PER + 1 },
};
