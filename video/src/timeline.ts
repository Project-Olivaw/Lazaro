/**
 * The whole video as data. A `slot` is a piece of footage: it shows a placeholder until
 * footage/<id>.mp4 exists. A `card` is drawn in code. Build steps come from the assembly manual
 * (docs/manual/steps.json). The two simulator slots are filled by prepare.sh from docs/images.
 */
import stepsJson from "../../docs/manual/steps.json";
import { C } from "./kit/theme";
import { Seg, Step, card, slot, stepSegments } from "./kit/types";

/** What to film and what to say for each manual step. */
const SHOTS: Record<string, [film: string, say: string]> = {
  A1: ["Top view: the S2 Mini clicks into its pocket", "The brain goes in first. It sits under the servo, so the wires are soldered flat."],
  A2: ["Close-up: IMU into its pocket, two screws, point at the arrows", "This sensor is how it knows which way is up. It must not wobble."],
  A3: ["From the side: servo through the wall, two screws", "First servo, on the wall."],
  B1: ["Servo through the bracket window, two screws", "Second servo, in the bracket."],
  B2: ["Bracket turned over, horn into its recess, two tiny screws", ""],
  C1: ["Horn into the arm, two tiny screws", "The arm is just a stick with a horn."],
  D1: ["Bracket onto the first servo, held straight up, centre screw", "Servos at centre, then everything goes on pointing straight up."],
  D2: ["Arm onto the second servo, centre screw; then move both joints by hand", ""],
};

/** Trims once the footage exists: seconds inside the clip. Example: a1: { in: 2, out: 14 }. */
const TRIMS: Record<string, { in?: number; out?: number; mute?: boolean }> = {};

const CHAPTER: Record<string, [name: string, makes: string]> = {
  A: ["Base", "both boards and the first servo"],
  B: ["Link", "the bracket and the second servo"],
  C: ["Arm", "a stick with a horn"],
  D: ["Together", "link on, arm on"],
};

const builds = stepSegments(stepsJson as Step[], { shots: SHOTS, chapters: CHAPTER, trims: TRIMS });

export const TIMELINE: Seg[] = [
  slot({ id: "hook", chapter: "Intro", secs: 10, film: "Push the robot over with a finger. It waits, then gets up by itself. One take, table level", say: "Nobody programmed that move. This robot worked it out by itself." }),
  card("title", "Intro", "title", "Lázaro", "The robot that taught itself to stand up", 5),
  slot({ id: "sim-grid", chapter: "How it learned", title: "Learning in simulation", mute: true, film: "(already in the repo) the grid of simulated robots", say: "It practised in a simulator first. Thousands of falls, a little reward every time it ended up standing." }),
  slot({ id: "sim-progress", chapter: "How it learned", title: "Half a million tries later", mute: true, film: "(already in the repo) early and late checkpoints side by side", say: "At the start it just twitches. Half a million tries later, it has a plan." }),
  card("how-getup", "How it learned", "figure", "Getting up, four times slower", "", 0, "This is one of its get-ups, replayed from the simulator. The arm levers the body off the table.", { figure: "getup" }),
  card("chip", "How it learned", "pairs", "From the simulator to the chip", "", 12, "Then the network is squeezed into whole numbers, because this five dollar chip cannot do decimals.", {
    pairs: {
      left: "Simulator",
      right: "ESP32-S2",
      rows: [["neural network", "the same network", C.orange], ["decimals", "whole numbers only", C.blue], ["laptop", "5 dollar chip", C.slate]],
      note: "The numbers that come out are identical, bit for bit. A test checks it.",
    },
  }),
  card("how-policy", "How it learned", "figure", "The network, in whole numbers", "", 0, "Each pin is one number in the network. Fifty times a second, about seven thousand multiplications, and two servo angles come out.", { figure: "policy" }),
  card("parts", "Parts", "parts", "What you need", "about 25 USD", 12, "Two hobby servos, a motion sensor, an ESP32 and three printed parts. About twenty-five dollars."),
  slot({ id: "bench", chapter: "Parts", title: "Bench test first", secs: 12, film: "Everything wired loose on the table, USB in, both servos twitch to centre", say: "Wire it loose on the table first and test it. Then it goes into the print." }),
  card("how-wiring", "Parts", "figure", "Wiring on the bench", "", 0, "It all runs off the USB cable. On wake, the first servo moves and the second waits four hundred milliseconds.", { figure: "wiring" }),
  ...builds,
  slot({ id: "wake", chapter: "First run", title: "First power-on", film: "USB in, the robot snaps to straight. Then the phone app with the live twin", say: "Power on. It stands straight, and the app shows what it feels." }),
  slot({ id: "getup", chapter: "First run", secs: 14, film: "Three get-ups in a row from different falls, one of them a failure if you have one", say: "And then you knock it over. It does not always work, and that is the interesting part." }),
  card("end", "First run", "end", "Build your own", "", 10, "Everything is on GitHub: the models, the simulator, the training code and the app."),
];
