// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** One look for the whole video: the Project Olivaw brand (olivaw-makerkit/docs/brand.md). */
import { loadFont } from "@remotion/google-fonts/SourceSans3";

import { BRAND } from "./brand/tokens";

export const W = 1920;
export const H = 1080;
export const FPS = 30;

export const { fontFamily: FONT } = loadFont("normal", { weights: ["400", "600", "700", "900"], subsets: ["latin"] });

/**
 * Colours. The kit's cards use the brand names (paper, orange, iceblue ...). The older names stay so
 * project scenes keep working: `blue` is now the ice blue for lines and text, a second series next to
 * orange in a plot; `blueDark` the same, deeper; `tint` the orange tint.
 */
export const C = {
  ink: BRAND.ink,
  slate: "#3D3934", // between ink and grey
  muted: BRAND.grey,
  gray: "#A8A298", // light warm grey for inactive lines
  mist: BRAND.mist,
  paper: BRAND.paper,
  white: BRAND.white,
  black: BRAND.black,
  orange: BRAND.orange,
  orangeInk: BRAND.orangeInk,
  iceblue: BRAND.iceblue,
  red: BRAND.red,
  yellow: BRAND.yellow,
  blue: BRAND.iceblueInk,
  blueDark: "#195A72",
  tint: BRAND.orangeTint,
  green: BRAND.ok,
} as const;

/** Screw colours, the same code as in the manual. */
export const SCREW: Record<string, string> = {
  "M3 x 6": "#D84F9F",
  "M3 x 8": "#2F7DE1",
  "M3 x 12": "#2E9E4F",
  "M3 x 16": "#F0A500",
  "M3 x 20": "#D7263D",
};

/** Titles stay inside these margins; the YouTube progress bar covers the bottom ~70 px. */
export const SAFE = { x: 96, top: 84, bottom: 110 } as const;
