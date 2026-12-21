// Fig 3: the bench wiring of docs/03-wiring-bench.md, and the wake that tests it. Everything runs
// from the USB cable: VBUS feeds a rail on a perfboard with the 1000 uF and 100 nF capacitors, both
// servos take power from the rail and their signal from the S2 Mini, the IMU takes 3.3 V and I2C.
// The firmware boots limp; `wake` powers J1, then J2 400 ms later (config.rs WAKE_STAGGER_MS), and
// each servo drives to its centre like the simulator's servo model: full speed (545 deg/s at USB
// voltage, params.toml [servo]) above 6 degrees of error, proportionally slower inside it.
import { benchPlate } from "../kit/parts/bench.mjs";
import { esp32S2Mini } from "../kit/parts/esp32.mjs";
import { servoHorn, servoMg90s } from "../kit/parts/servos.mjs";
import { capacitor, perfboard, r0603 } from "../kit/parts/smd.mjs";
import { leadOf } from "../kit/parts/connectors.mjs";
import { gy6500, tieMount, usbcPlug } from "./lib/boards.mjs";

const SLOW = 4;
const WAKE = 1.0; // figure s at which `wake` arrives
const STAGGER = 0.4; // s, firmware
const SPEED = 545; // deg/s, no-load at USB voltage
const FULL = 6; // deg of error for full drive
const REST = [38, -52]; // where the horns were left by hand, degrees
const BOARD = [0, 0, 1.6];
const PERF = { at: [0, -34, 1.6], nx: 12, ny: 6, traces: [[[0, 3], [11, 3]], [[0, 2], [11, 2]]] };
const SERVO = [[-14, -68, 0], [14, -68, 0]];
const SHAFT = 22.8 / 2 - 6.1;

const approach = (q, dt) => {
  const err = -q;
  const rate = SPEED * Math.min(1, Math.max(0, Math.abs(err) - 0.8) / FULL);
  const stepDeg = Math.min(Math.abs(err), rate * dt);
  return q + Math.sign(err) * stepDeg;
};

const sign = (x) => `${x >= 0.5 ? "+" : x <= -0.5 ? "−" : ""}${Math.abs(Math.round(x))}°`;

export default {
  id: "wiring",
  fig: "Fig 3",
  title: "Bench wiring and wake",
  hint: "wake: J1 first, J2 400 ms later",
  caption: "The bench build, all powered by the USB cable. VBUS and GND go to a rail on the perfboard with the 1000 uF electrolytic (stripe to GND) and a 100 nF ceramic; the servos take power from the rail and their signal from GPIO 16 (J1) and 18 (J2); the IMU takes 3V3, GND and I2C on 33 (SDA) and 35 (SCL), and needs NCS to 3V3 and AD0 to GND (not drawn). Pad positions and wire colours are illustrative: follow the silkscreen and the table in docs/03. After the wake command J1 drives to its centre, J2 follows 400 ms later, both at the speed the simulator uses; shown 4 times slower.",
  keys: [{ mark: "lit", label: "J1 horn" }, { mark: "hi", label: "rail: VBUS red, GND black" }],
  width: 900,
  height: 560,
  camera: { azimuth: 36, pad: 26 },
  model: {
    duration: WAKE + 4.5,
    init: () => ({ q: [...REST], t: 0 }),
    input: () => ({}),
    step: (s, _u, dt) => {
      const t = s.t + dt;
      const sim = Math.max(0, (t - WAKE) / SLOW);
      const on = [sim > 0, sim > STAGGER];
      return { t, q: s.q.map((q, i) => (on[i] ? approach(q, dt / SLOW) : q)) };
    },
    readout: (s) => {
      const ms = Math.max(0, Math.round(((s.t - WAKE) / SLOW) * 1000));
      return `${s.t < WAKE ? "limp" : `wake +${ms} ms`} · J1 ${sign(s.q[0])} · J2 ${sign(s.q[1])}`;
    },
  },
  scene(sc, s) {
    sc.add("bench", (P) => benchPlate(P, { at: [6, -14, 0], w: 108, d: 140 }));
    sc.add("board", (P) => esp32S2Mini(P, { at: BOARD }));
    sc.add("imu", (P) => gy6500(P, { at: [-1.7, 30, 1.6] }));
    sc.add("perf", (P) => perfboard(P, { ...PERF, name: "perf" }));
    const hole = (i, j) => sc.anchor("perf", `h:${i},${j}`);
    sc.add("ecap", (P) => capacitor(P, { at: [hole(7, 2)[0] + 1.27, (hole(7, 2)[1] + hole(7, 3)[1]) / 2, 1.6], rot: 90, legs: 2, h: 11, d: 6.3, name: "ecap" }));
    sc.add("ccap", (P) => r0603(P, { at: [hole(9, 2)[0] + 1.27, (hole(9, 2)[1] + hole(9, 3)[1]) / 2, 1.6], rot: 90, name: "ccap" }));
    sc.add("plug", (P) => usbcPlug(P, { at: [sc.anchor("board", "usb")[0] + 0.6, 0, 1.6], zc: 1.6 }));
    sc.add("tie", (P) => tieMount(P, { at: [52, 0, 0], zc: 3 }));
    sc.cable("usb", [sc.anchor("plug", "cable"), [52 - 4.2, 0, 3]], 1.5, { material: "wire-black", fillet: 0 });
    const pad = (i) => sc.anchor("board", `pin:${i}`);
    const up = [0, 0, 1];
    // IMU: VCC GND SCL SDA to the S2 Mini's inner row on that side
    [["VCC", 24, "wire-white"], ["GND", 25, "wire-black"], ["SCL", 26, "wire-green"], ["SDA", 27, "wire-yellow"]].forEach(([pin, i, material]) => {
      sc.cable(`imu-${pin}`, leadOf(sc.anchor("imu", `pin:${pin}`), up, pad(i), up, { out: 3, lift: 3 }), 0.45, { material, fillet: 6 });
    });
    // power: VBUS and GND to the rail
    // VBUS and GND climb off the board and come down on the rail at a slant, VBUS under GND
    const drop = (from, to, top) => [from, [from[0], from[1], from[2] + top], [to[0], to[1] + 9, from[2] + top], [to[0], to[1], to[2] + 3], to];
    sc.cable("vbus", drop(pad(3), hole(4, 2), 8), 0.5, { material: "wire-red", fillet: 6 });
    sc.cable("gnd", drop(pad(4), hole(5, 3), 13), 0.5, { material: "wire-black", fillet: 6 });
    SERVO.forEach((at, i) => {
      const name = `j${i + 1}`;
      sc.add(name, (P) => servoMg90s(P, { at, rot: -90, horn: false, name }));
      sc.add(`${name}-horn`, (P) => servoHorn(P, { at: [at[0], at[1] - SHAFT, 28.5], angle: 90 - s.q[i], lit: i === 0, name: `${name}-horn` }), { live: true });
      const c = sc.anchor(name, "cable");
      const side = i === 0 ? 1 : -1; // the signal lead on the side toward the board's middle
      const lead = (dx) => [c[0] + dx * side, c[1], c[2]];
      const out = [0, 1, 0];
      const rail = i === 0 ? [0, 1] : [11, 11];
      sc.cable(`${name}-gnd`, leadOf(lead(-1.3), out, hole(rail[0], 3), up, { out: [4, 3], lift: i === 0 ? 2 : 7, rise: false }), 0.45, { material: "wire-brown", fillet: 7 });
      sc.cable(`${name}-vcc`, leadOf(lead(0), out, hole(rail[1], 2), up, { out: [4, 3], lift: i === 0 ? 5 : 2, rise: false }), 0.45, { material: "wire-red", fillet: 7 });
      sc.cable(`${name}-sig`, leadOf(lead(1.3), out, pad(i === 0 ? 1 : 7), up, { out: [4, 4], lift: 9, rise: false }), 0.45, { material: "wire-orange", fillet: 8 });
    });
  },
  still: WAKE + 0.2 * SLOW,
  stills: [{ name: "fig-wiring", t: WAKE + 0.2 * SLOW }],
  video: { from: 0, to: WAKE + 4.5 },
};
