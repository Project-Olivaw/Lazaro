// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/**
 * YouTube thumbnail, 1280x720. Uses footage/thumb.jpg (a real photo) when it exists, else the CAD picture.
 * Brand: a black panel (the badge's space field) with an orange edge, words in the display face, the
 * first line in paper and the rest in orange, the badge in the top-right corner, the red pill.
 */
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";

import { PROJECT } from "../project";
import { BADGE, DISPLAY, DISPLAY_WEIGHT } from "./brand";
import { MANIFEST } from "./layout";
import { C } from "./theme";
import { picSrc } from "./types";

export const Thumbnail: React.FC = () => {
  const photo = MANIFEST.stills.includes("thumb");
  const [first, ...rest] = PROJECT.thumb.lines;
  const longest = Math.max(...PROJECT.thumb.lines.map((l) => l.length));
  const word: React.CSSProperties = {
    fontFamily: DISPLAY, fontSize: Math.min(124, Math.round(700 / (0.74 * longest))), fontWeight: DISPLAY_WEIGHT,
    lineHeight: 1.02, letterSpacing: -1, WebkitTextStroke: `10px ${C.black}`, paintOrder: "stroke fill",
  };
  return (
    <AbsoluteFill style={{ background: photo ? C.black : C.paper, fontFamily: DISPLAY }}>
      {photo ? (
        <Img src={staticFile("footage/thumb.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <>
          {PROJECT.hero && <Img src={picSrc(PROJECT.hero)} style={{ position: "absolute", right: 16, top: 50, width: 690, height: 640, objectFit: "contain" }} />}
          <div style={{ position: "absolute", inset: 0, background: C.black, clipPath: "polygon(0 0, 56% 0, 40% 100%, 0 100%)" }} />
          <div style={{ position: "absolute", inset: 0, background: C.orange, clipPath: "polygon(56% 0, 57.6% 0, 41.6% 100%, 40% 100%)" }} />
        </>
      )}
      <Img src={BADGE} style={{ position: "absolute", right: 30, top: 26, width: 128, height: 128 }} />
      <div style={{ position: "absolute", left: 54, top: 64, color: C.paper }}>
        <div style={word}>{first}</div>
        {rest.map((l) => (
          <div key={l} style={{ ...word, color: C.orange }}>{l}</div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 54, bottom: 56, background: C.red, color: C.white, fontFamily: DISPLAY, fontSize: 52, fontWeight: DISPLAY_WEIGHT, padding: "8px 30px", borderRadius: 16, transform: "rotate(-3deg)" }}>
        {PROJECT.thumb.badge}
      </div>
    </AbsoluteFill>
  );
};
