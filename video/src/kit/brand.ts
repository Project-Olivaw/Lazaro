// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/**
 * The Project Olivaw badge and display face for the cards (olivaw-makerkit/docs/brand.md).
 * Imported as files by the bundler, so only Remotion code may import this module: tools/docs.ts
 * runs in Node, which is why theme.ts stays free of it.
 */
import { cancelRender, continueRender, delayRender } from "remotion";

import fontUrl from "./brand/SairaExpanded-ExtraBold.ttf";
import badgeUrl from "./brand/olivaw-badge-512.png";
import { TYPE } from "./brand/tokens";
import { FONT } from "./theme";

/** The badge, transparent outside its orange ring. Keep it at 96 px or larger on a 1080p card. */
export const BADGE = badgeUrl;

/** Saira Expanded ExtraBold: titles, chapter names, thumbnail words. Capitals or short titles only. */
export const DISPLAY = `"${TYPE.display.family}", ${FONT}`;
export const DISPLAY_WEIGHT = TYPE.display.weight;

if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Loading the display face");
  new FontFace(TYPE.display.family, `url(${fontUrl})`, { weight: String(TYPE.display.weight) })
    .load()
    .then((face) => {
      document.fonts.add(face);
      continueRender(handle);
    })
    .catch((err) => cancelRender(err));
}
