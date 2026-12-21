// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** The whole tutorial: every segment of the timeline in order, under the chapter bar. */
import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from "remotion";

import { SCENES } from "../scenes";
import { ChapterCard, EndCard, PairsCard, PartsCard, TitleCard } from "./cards";
import { FigureCard } from "./FigureCard";
import { MANIFEST, chapters, place, totalSeconds } from "./layout";
import { useT } from "./motion";
import { ChapterBar } from "./overlays";
import { SlotScene } from "./SlotScene";
import { Card } from "./types";

const BUILT_IN: Record<string, React.FC<{ card: Card; dur: number }>> = {
  title: TitleCard,
  chapter: ChapterCard,
  parts: PartsCard,
  pairs: PairsCard,
  end: EndCard,
  figure: FigureCard,
};

const CardScene: React.FC<{ card: Card; dur: number }> = ({ card, dur }) => {
  const Scene = SCENES[card.card] ?? BUILT_IN[card.card];
  if (!Scene) throw new Error(`timeline: no scene called "${card.card}" (card ${card.id})`);
  return <Scene card={card} dur={dur} />;
};

const Bar: React.FC = () => <ChapterBar T={useT()} chapters={chapters()} total={totalSeconds()} />;

export const Tutorial: React.FC = () => {
  const { fps } = useVideoConfig();
  const f = (s: number): number => Math.round(s * fps);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {place().map((p) => (
        <Sequence key={p.seg.id} from={f(p.from)} durationInFrames={f(p.from + p.dur) - f(p.from)} name={p.seg.id}>
          {p.seg.kind === "slot" ? <SlotScene slot={p.seg} dur={p.dur} hasClip={p.hasClip} /> : <CardScene card={p.seg} dur={p.dur} />}
          {/* optional voice-over recorded separately: footage/vo/<id>.m4a */}
          {MANIFEST.audio.includes(p.seg.id) && <Audio src={staticFile(`footage/vo/${p.seg.id}.m4a`)} />}
        </Sequence>
      ))}
      {MANIFEST.audio.includes("music") && <Audio src={staticFile("footage/vo/music.m4a")} volume={() => 0.1} loop />}
      <Bar />
    </AbsoluteFill>
  );
};
