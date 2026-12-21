// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/**
 * A figure card: plays an anatomy figure's clip (public/figures/<id>.mp4). The clip is a whole
 * 1920 x 1080 card already (plate, corners, live readout), shot frame by frame from the figure's own
 * model by docs/figures/build.sh, so the motion is the model's and every frame is deterministic.
 * When the card runs longer than the clip, the last frame holds. Without the clip, a placeholder
 * says what to run.
 */
import React from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, staticFile, useVideoConfig } from "remotion";

import { MANIFEST } from "./layout";
import { useT } from "./motion";
import { C, FONT, SAFE } from "./theme";
import { Card } from "./types";

export const FigureCard: React.FC<{ card: Card; dur: number }> = ({ card }) => {
  const t = useT();
  const { fps } = useVideoConfig();
  const id = card.figure ?? card.id;
  const clip = MANIFEST.figures?.[id];
  if (clip === undefined) {
    return (
      <AbsoluteFill style={{ background: C.mist, fontFamily: FONT, color: C.ink, alignItems: "center", justifyContent: "center", textAlign: "center" }}>
        <div style={{ fontSize: 72, fontWeight: 900, padding: `0 ${SAFE.x}px` }}>{card.title}</div>
        <div style={{ fontSize: 34, color: C.muted, marginTop: 24 }}>figure "{id}": run docs/figures/build.sh, then ./sync-footage.sh</div>
      </AbsoluteFill>
    );
  }
  const start = Math.round((card.figureFrom ?? 0) * fps);
  const last = Math.max(0, Math.floor(clip * fps) - 2);
  const video = <OffthreadVideo src={staticFile(`figures/${id}.mp4`)} startFrom={start} muted />;
  return (
    <AbsoluteFill style={{ background: C.mist }}>
      {start / fps + t < clip - 2 / fps ? video : <Freeze frame={last - start}>{video}</Freeze>}
    </AbsoluteFill>
  );
};
