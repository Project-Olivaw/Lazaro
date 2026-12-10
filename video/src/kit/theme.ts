// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** One look for the whole video: the colours of the assembly manual. */
import { loadFont } from "@remotion/google-fonts/SourceSans3";

export const W = 1920;
export const H = 1080;
export const FPS = 30;

export const { fontFamily: FONT } = loadFont("normal", { weights: ["400", "600", "700", "900"], subsets: ["latin"] });

export const C = {
  ink: "#1E2830",
  slate: "#39424E",
  muted: "#5E6B73",
  gray: "#9AA7AF",
  mist: "#F4F6F7",
  paper: "#FFFFFF",
  blue: "#1F5FBF",
  blueDark: "#17488F",
  tint: "#EAF1FB",
  red: "#D7263D",
  yellow: "#F5B700",
  orange: "#F28C28",
  green: "#2E9E4F",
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
