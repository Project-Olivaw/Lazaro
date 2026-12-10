// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** YouTube thumbnail, 1280x720. Uses footage/thumb.jpg (a real photo) when it exists, else the CAD picture. */
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";

import { PROJECT } from "../project";
import { MANIFEST } from "./layout";
import { C, FONT } from "./theme";
import { picSrc } from "./types";

export const Thumbnail: React.FC = () => {
  const photo = MANIFEST.stills.includes("thumb");
  const [first, ...rest] = PROJECT.thumb.lines;
  const longest = Math.max(...PROJECT.thumb.lines.map((l) => l.length));
  const word: React.CSSProperties = { fontSize: Math.min(132, Math.round(1090 / longest)), fontWeight: 900, lineHeight: 0.95, letterSpacing: -3, WebkitTextStroke: photo ? `10px ${C.ink}` : undefined, paintOrder: "stroke fill" };
  return (
    <AbsoluteFill style={{ background: photo ? "#000" : C.paper, fontFamily: FONT }}>
      {photo ? (
        <Img src={staticFile("footage/thumb.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <>
          {PROJECT.hero && <Img src={picSrc(PROJECT.hero)} style={{ position: "absolute", right: 16, top: 40, width: 690, height: 640, objectFit: "contain" }} />}
          <div style={{ position: "absolute", inset: 0, background: C.yellow, clipPath: "polygon(0 0, 52% 0, 36% 100%, 0 100%)" }} />
          <div style={{ position: "absolute", inset: 0, background: C.blue, clipPath: "polygon(52% 0, 53.5% 0, 37.5% 100%, 36% 100%)" }} />
        </>
      )}
      <div style={{ position: "absolute", left: 54, top: 60, color: photo ? C.paper : C.ink }}>
        <div style={word}>{first}</div>
        {rest.map((l) => (
          <div key={l} style={{ ...word, color: photo ? C.yellow : C.blue }}>{l}</div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 54, bottom: 56, background: C.red, color: C.paper, fontSize: 64, fontWeight: 900, padding: "6px 30px", borderRadius: 16, transform: "rotate(-3deg)" }}>
        {PROJECT.thumb.badge}
      </div>
    </AbsoluteFill>
  );
};
