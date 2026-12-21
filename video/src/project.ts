/** What this video is about: names, links, thumbnail words, the parts card, the YouTube text. */
import { Project } from "./kit/types";

export const PROJECT: Project = {
  slug: "lazaro",
  name: "Lázaro",
  titleLines: ["Lázaro"],
  kicker: "The robot that taught itself to stand up",
  author: "Juan Manuel Young Hoyos",
  handle: "@Youngermaster",
  org: "Project Olivaw",
  repo: "github.com/Project-Olivaw/Lazaro",
  links: [
    { what: "Models, firmware, simulator, app", url: "github.com/Project-Olivaw/Lazaro" },
    { what: "Step-by-step guide", url: "github.com/Project-Olivaw/Lazaro/tree/master/docs" },
  ],
  hero: "hero",
  map: "map",
  thumb: { lines: ["IT LEARNED", "TO GET UP"], badge: "2 SERVOS · 25 USD" },
  parts: {
    items: [
      ["part-base", "1", "base"], ["part-bracket", "1", "bracket"], ["part-arm", "1", "arm"], ["part-servo", "2", "MG90S servos"],
      ["part-s2mini", "1", "ESP32-S2 Mini"], ["part-imu", "1", "IMU"], ["part-tap", "12", "small screws"], ["part-horn", "2", "servo horns"],
    ],
    footer: "plus a capacitor and a USB-C cable · about 25 USD · full list in the repo",
  },
  youtube: {
    titles: [
      "This 25 dollar robot taught itself to stand up",
      "I trained a robot to get up by itself (reinforcement learning on an ESP32)",
      "Lázaro: reinforcement learning from MuJoCo to a 5 dollar chip, full build",
    ],
    about:
      "Two micro servos, an IMU and an ESP32-S2. Nobody wrote its moves: a neural network learned them in a simulator, then got squeezed into integer maths to run on a chip with no floating point.\nEverything is free and open: models, firmware, simulator, training code and the phone app.",
    partsLine: "Parts: Lolin S2 Mini (ESP32-S2), 2 x MG90S, MPU-6500 IMU, 1000 uF capacitor, USB-C cable, about 35 g of PLA+ (white body, orange arm).",
    tags: "reinforcement learning, mujoco, esp32, sim to real, 3d printed robot, mg90s, robot learns, ppo, rust embedded, tinyml",
  },
};
