// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** What sits on top of footage: step badge, "you need" chips, manual picture, chapter bar. */
import React from "react";
import { Img } from "remotion";

import { C, FONT, SAFE, SCREW, W } from "./theme";
import { easeOut, presence, rise, seg, spring } from "./motion";
import { picSrc } from "./types";

const shadow = "0 10px 34px rgba(0,0,0,0.28)";

/** Top-left: the step number in an orange block and its title on a paper pill. */
export const StepBadge: React.FC<{ t: number; dur: number; badge: string; title: string }> = ({ t, dur, badge, title }) => {
  if (!badge && !title) return null;
  const s = spring(t, 0.15);
  return (
    <div style={{ position: "absolute", left: SAFE.x, top: SAFE.top, display: "flex", alignItems: "stretch", opacity: presence(t, 0.1, dur, 0.25), transform: `scale(${0.8 + 0.2 * s})`, transformOrigin: "left top", boxShadow: shadow, borderRadius: 18, overflow: "hidden", fontFamily: FONT }}>
      {badge && <div style={{ background: C.orange, color: C.white, fontWeight: 900, fontSize: 64, padding: "6px 28px", lineHeight: 1.15 }}>{badge}</div>}
      {title && (
        <div style={{ background: C.paper, color: C.ink, fontWeight: 700, fontSize: 46, padding: "0 30px", display: "flex", alignItems: "center", clipPath: `inset(0 ${(1 - easeOut(seg(t, 0.3, 0.8))) * 100}% 0 0)` }}>{title}</div>
      )}
    </div>
  );
};

const Chip: React.FC<{ text: string }> = ({ text }) => {
  const [qty, ...rest] = text.split(" x ");
  const name = rest.join(" x ");
  const dot = SCREW[name];
  return (
    <div style={{ background: C.paper, borderRadius: 14, padding: "10px 20px 10px 14px", display: "flex", alignItems: "center", gap: 12, fontSize: 32, color: C.ink, boxShadow: shadow }}>
      <span style={{ fontWeight: 900, minWidth: 34, textAlign: "right" }}>{qty}</span>
      <span style={{ color: C.gray, fontSize: 24 }}>×</span>
      {dot && <span style={{ width: 22, height: 22, borderRadius: 11, background: dot, border: `2px solid ${C.ink}` }} />}
      <span style={{ fontWeight: 600 }}>{name}</span>
    </div>
  );
};

/** Bottom-left: the parts of this step, one chip after another. */
export const NeedChips: React.FC<{ t: number; dur: number; need: string[] }> = ({ t, dur, need }) => {
  const end = Math.min(dur - 0.3, 8);
  return (
    <div style={{ position: "absolute", left: SAFE.x, bottom: SAFE.bottom, display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start", fontFamily: FONT }}>
      {need.map((n, i) => (
        <div key={n} style={rise(t, 0.6 + i * 0.12, end)}>
          <Chip text={n} />
        </div>
      ))}
    </div>
  );
};

/** Bottom-right: the picture of this step from the manual, on a white card. */
export const ManualPic: React.FC<{ t: number; dur: number; pic: string; big?: boolean }> = ({ t, dur, pic, big = false }) => {
  const w = big ? 900 : 520;
  const s = spring(t, 0.4, 13, 0.8);
  return (
    <div style={{ position: "absolute", right: SAFE.x, bottom: SAFE.bottom, width: w, height: w * 0.62, background: C.paper, borderRadius: 22, boxShadow: shadow, border: `3px solid ${C.orange}`, opacity: presence(t, 0.35, dur, 0.25), transform: `scale(${0.85 + 0.15 * s})`, transformOrigin: "right bottom", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <Img src={picSrc(pic)} style={{ maxWidth: "92%", maxHeight: "90%", objectFit: "contain" }} />
    </div>
  );
};

/** A thin bar on the top edge: one block per chapter, the current one filling. */
export const ChapterBar: React.FC<{ T: number; chapters: { name: string; from: number; dur: number }[]; total: number }> = ({ T, chapters, total }) => (
  <div style={{ position: "absolute", left: 0, top: 0, width: W, height: 10, display: "flex", gap: 4, background: "rgba(0,0,0,0.25)" }}>
    {chapters.map((c) => (
      <div key={c.name + c.from} style={{ width: `${(c.dur / total) * 100}%`, background: "rgba(255,255,255,0.45)" }}>
        <div style={{ height: "100%", width: `${seg(T, c.from, c.from + c.dur) * 100}%`, background: C.orange }} />
      </div>
    ))}
  </div>
);

/** Name strap for the first seconds of the video. */
export const LowerThird: React.FC<{ t: number; from: number; to: number; name: string; line: string }> = ({ t, from, to, name, line }) => (
  <div style={{ position: "absolute", left: SAFE.x, bottom: SAFE.bottom, fontFamily: FONT, ...rise(t, from, to) }}>
    <div style={{ display: "flex", boxShadow: shadow, borderRadius: 14, overflow: "hidden" }}>
      <div style={{ width: 14, background: C.orange }} />
      <div style={{ background: C.paper, padding: "12px 28px" }}>
        <div style={{ fontSize: 40, fontWeight: 900, color: C.ink }}>{name}</div>
        <div style={{ fontSize: 28, fontWeight: 600, color: C.muted }}>{line}</div>
      </div>
    </div>
  </div>
);
