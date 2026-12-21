// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** A footage slot: your clip if footage/<id>.mp4 exists, else a placeholder that says what to film. */
import React from "react";
import { AbsoluteFill, OffthreadVideo, staticFile, useVideoConfig } from "remotion";

import { LowerThird, ManualPic, NeedChips, StepBadge } from "./overlays";
import { useT } from "./motion";
import { C, FONT, SAFE } from "./theme";
import { PROJECT } from "../project";
import { Slot } from "./types";

const Placeholder: React.FC<{ slot: Slot; t: number; dur: number }> = ({ slot, t, dur }) => (
  <AbsoluteFill style={{ background: `repeating-linear-gradient(135deg, ${C.slate} 0 60px, #333c47 60px 120px)`, fontFamily: FONT, color: C.paper }}>
    <div style={{ position: "absolute", left: SAFE.x, top: 300, width: 1050 }}>
      <div style={{ display: "inline-block", background: C.yellow, color: C.ink, fontWeight: 900, fontSize: 30, padding: "4px 18px", borderRadius: 8, letterSpacing: 2 }}>YOUR FOOTAGE HERE</div>
      <div style={{ fontSize: 76, fontWeight: 900, marginTop: 18, fontFamily: "monospace" }}>footage/{slot.id}.mp4</div>
      <div style={{ fontSize: 42, fontWeight: 600, marginTop: 20, lineHeight: 1.25 }}>{slot.film}</div>
      {slot.say && (
        <div style={{ fontSize: 34, marginTop: 26, lineHeight: 1.3, color: "#cfd8e0", borderLeft: `8px solid ${C.orange}`, paddingLeft: 22 }}>
          <b style={{ color: C.paper }}>Say:</b> “{slot.say}”
        </div>
      )}
    </div>
    <div style={{ position: "absolute", right: SAFE.x, top: SAFE.top, fontSize: 40, fontWeight: 700, fontFamily: "monospace", color: C.yellow }}>
      {Math.max(0, dur - t).toFixed(1)} s
    </div>
  </AbsoluteFill>
);

export const SlotScene: React.FC<{ slot: Slot; dur: number; hasClip: boolean }> = ({ slot, dur, hasClip }) => {
  const t = useT();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {hasClip ? (
        <OffthreadVideo src={staticFile(`footage/${slot.id}.mp4`)} trimBefore={Math.round((slot.in ?? 0) * fps)} muted={slot.mute ?? false} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <Placeholder slot={slot} t={t} dur={dur} />
      )}
      {hasClip && <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.3) 100%)" }} />}
      <StepBadge t={t} dur={dur} badge={slot.badge} title={slot.title} />
      {hasClip && <NeedChips t={t} dur={dur} need={slot.need} />}
      {slot.pic && <ManualPic t={t} dur={dur} pic={slot.pic} />}
      {slot.id === "hook" && <LowerThird t={t} from={1.2} to={6.5} name={PROJECT.author} line={PROJECT.org} />}
    </AbsoluteFill>
  );
};
