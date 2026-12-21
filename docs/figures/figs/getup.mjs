// Fig 1: the get-up. Lázaro lies on its side; the trained policy turns J1 to lever the plate back
// onto the bench while J2 keeps the arm clear. The motion is a replay of the simulator (MuJoCo,
// the quantised policy policies/getup.json, nominal robot), written by tools/getup_data.py: nothing
// here is hand-animated. Shown four times slower than it happens.
import { benchPlate } from "../kit/parts/bench.mjs";
import { envelope, robot } from "./lib/robot.mjs";
import { dialNeedle, dialStand } from "./lib/dial.mjs";
import { META, POSES } from "./data/getup.mjs";

const HOLD = 1.0; // s lying still before the replay starts
const SLOW = 4; // the replay runs this many times slower than the simulator
const SIM = 1.0; // s of simulator time shown
const BENCH = { at: [56, -6, 0], w: 226, d: 104 };
const DIAL = { at: [118, -50, 52], r: 22 };

/** The simulator's pose at sim time u (s), linear between the 10 ms samples. */
function poseAt(u) {
  const f = Math.max(0, Math.min(POSES.length - 1, u / META.dt_pose_s));
  const i = Math.min(POSES.length - 2, Math.floor(f));
  const w = f - i;
  const [a, b] = [POSES[i], POSES[i + 1]];
  const v = a.map((x, n) => x + (b[n] - x) * w);
  return { s: v[0], z: v[1], tilt: v[2], j1: v[3], j2: v[4], u };
}

const simTime = (t) => Math.max(0, Math.min(SIM, (t - HOLD) / SLOW));
const sign = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(Math.round(x))}°`;

export default {
  id: "getup",
  fig: "Fig 1",
  title: "Getting up",
  hint: "a replay of the simulator, 4x slower",
  caption: `Lázaro on its side. The policy swings J1 to lever the plate back onto the bench and folds the arm with J2. A replay of MuJoCo with the quantised policy (seed ${META.seed}, nominal robot): standing after ${META.time_to_stand_s.toFixed(2)} s, shown 4 times slower.`,
  keys: [{ mark: "lit", label: "the arm (orange PLA+)" }, { mark: "hi", label: "tilt dial: the IMU's view, 60° means fallen" }],
  width: 900,
  height: 560,
  camera: { azimuth: 62, pad: 24, extra: POSES.filter((_, i) => i % 4 === 0).flatMap((p) => envelope({ s: p[0], z: p[1], tilt: p[2], j1: p[3], j2: p[4] })) },
  model: {
    duration: HOLD + SIM * SLOW + 1,
    at: (t) => poseAt(simTime(t)),
    readout: (s) => `${s.u.toFixed(2)} s · tilt ${sign(s.tilt)} · J1 ${sign(s.j1)} J2 ${sign(s.j2)}`,
  },
  scene(sc, s) {
    sc.add("bench", (P) => benchPlate(P, BENCH));
    sc.add("dial", (P) => dialStand(P, DIAL));
    sc.add("needle", (P) => dialNeedle(P, { ...DIAL, deg: s.tilt }), { live: true });
    sc.add("robot", (P) => robot(P, { ...s, lit: true }), { live: true });
  },
  // The audit and the painter's order use the standing pose, where the plate sits on the bench.
  still: HOLD + SIM * SLOW + 0.5,
  stills: [{ name: "fig-getup", t: HOLD + 0.3 * SLOW }],
  video: { from: 0, to: HOLD + SIM * SLOW + 1 },
};
