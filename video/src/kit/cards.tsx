// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/**
 * Cards drawn in code: title, chapter, parts, pairs (wiring), end. Their content comes from src/project.ts.
 * Brand: paper grounds, black chapter cards, one orange element, the badge on title and end cards.
 */
import React from "react";
import { AbsoluteFill, Img } from "remotion";

import { PROJECT } from "../project";
import { BADGE, DISPLAY, DISPLAY_WEIGHT } from "./brand";
import { easeOut, presence, rise, seg, spring, useT } from "./motion";
import { C, FONT, SAFE } from "./theme";
import { Card, picSrc } from "./types";

/** The two rules under the word in the badge: orange, then a shorter ice blue. */
const Rules: React.FC = () => (
  <>
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 30, height: 16, background: C.orange }} />
    <div style={{ position: "absolute", left: "6%", right: "6%", bottom: 8, height: 12, background: C.iceblue }} />
  </>
);

/** Font size so the longest line fits `width` in the display face (about 0.7 em per character). */
const fit = (lines: string[], width: number, max: number) => Math.min(max, Math.round(width / (0.7 * Math.max(...lines.map((l) => l.length)))));

export const TitleCard: React.FC<{ card: Card }> = ({ card }) => {
  const t = useT();
  return (
    <AbsoluteFill style={{ background: C.paper, fontFamily: FONT, color: C.ink }}>
      {PROJECT.hero && <Img src={picSrc(PROJECT.hero)} style={{ position: "absolute", right: 60, top: 120, width: 1000, height: 800, objectFit: "contain", transform: `scale(${0.96 + 0.04 * easeOut(seg(t, 0, 5))})` }} />}
      <Img src={BADGE} style={{ position: "absolute", left: SAFE.x, top: SAFE.top + 20, width: 150, height: 150, transform: `scale(${spring(t, 0.05)})` }} />
      <div style={{ position: "absolute", left: SAFE.x, top: 320, borderLeft: `16px solid ${C.orange}`, paddingLeft: 40 }}>
        <div style={{ fontSize: 40, fontWeight: 700, color: C.orangeInk, letterSpacing: 3, ...rise(t, 0.2, 9) }}>{card.sub.toUpperCase()}</div>
        {PROJECT.titleLines.map((line, i) => (
          <div key={line} style={{ fontFamily: DISPLAY, fontSize: fit(PROJECT.titleLines, 760, 132), fontWeight: DISPLAY_WEIGHT, lineHeight: 1.05, marginTop: 8, ...rise(t, 0.35 + i * 0.15, 9) }}>{line}</div>
        ))}
        <div style={{ fontSize: 40, fontWeight: 600, color: C.muted, marginTop: 26, ...rise(t, 0.9, 9) }}>by {PROJECT.author}</div>
      </div>
      <Rules />
    </AbsoluteFill>
  );
};

export const ChapterCard: React.FC<{ card: Card; dur: number }> = ({ card, dur }) => {
  const t = useT();
  const [letter, ...rest] = card.title.split("  ");
  return (
    <AbsoluteFill style={{ background: C.black, fontFamily: FONT, color: C.paper, opacity: presence(t, 0, dur + 1, 0.15) }}>
      {PROJECT.map && <Img src={picSrc(PROJECT.map)} style={{ position: "absolute", right: 90, top: 210, height: 640, borderRadius: 30, background: C.paper, padding: 24, opacity: 0.96 }} />}
      <div style={{ position: "absolute", left: SAFE.x, top: 400, display: "flex", alignItems: "center", gap: 44 }}>
        <div style={{ width: 260, height: 260, borderRadius: 40, background: C.orange, color: C.black, fontFamily: DISPLAY, fontSize: 180, fontWeight: DISPLAY_WEIGHT, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${spring(t, 0.05)})` }}>{letter}</div>
        <div>
          <div style={{ fontFamily: DISPLAY, fontSize: fit([rest.join(" ")], PROJECT.map ? 780 : 1300, 96), fontWeight: DISPLAY_WEIGHT, lineHeight: 1.05, ...rise(t, 0.25, dur + 1) }}>{rest.join(" ")}</div>
          <div style={{ fontSize: 44, fontWeight: 600, marginTop: 16, color: C.iceblue, ...rise(t, 0.5, dur + 1) }}>{card.sub}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const PartsCard: React.FC<{ card: Card; dur: number }> = ({ card, dur }) => {
  const t = useT();
  return (
    <AbsoluteFill style={{ background: C.mist, fontFamily: FONT, color: C.ink }}>
      <div style={{ position: "absolute", left: SAFE.x, top: SAFE.top + 10, fontSize: 84, fontWeight: 900, ...rise(t, 0.1, dur + 1) }}>
        {card.title} <span style={{ color: C.orangeInk }}>· {card.sub}</span>
      </div>
      <div style={{ position: "absolute", left: SAFE.x, right: SAFE.x, top: 250, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 28 }}>
        {PROJECT.parts.items.map(([pic, qty, name], i) => (
          <div key={pic} style={{ background: C.white, borderRadius: 24, height: 320, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, boxShadow: "0 6px 20px rgba(0,0,0,0.10)", opacity: seg(t, 0.5 + i * 0.22, 0.7 + i * 0.22), transform: `scale(${spring(t, 0.5 + i * 0.22)})` }}>
            <Img src={picSrc(pic)} style={{ height: 190, maxWidth: "80%", objectFit: "contain" }} />
            <div style={{ fontSize: 38 }}><b style={{ fontWeight: 900, fontSize: 50 }}>{qty}</b> <span style={{ color: C.gray }}>×</span> {name}</div>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: SAFE.x, bottom: SAFE.bottom - 20, fontSize: 36, fontWeight: 600, color: C.muted, ...rise(t, 3, dur + 1) }}>
        {PROJECT.parts.footer}
      </div>
    </AbsoluteFill>
  );
};

export const PairsCard: React.FC<{ card: Card; dur: number }> = ({ card, dur }) => {
  const t = useT();
  const p = card.pairs;
  if (!p) return null;
  const box: React.CSSProperties = { position: "absolute", top: 240, width: 420, borderRadius: 24, color: C.paper, fontSize: 54, fontWeight: 900, padding: "26px 0", textAlign: "center" };
  const pitch = Math.min(82, 500 / p.rows.length);
  return (
    <AbsoluteFill style={{ background: C.mist, fontFamily: FONT, color: C.ink }}>
      <div style={{ position: "absolute", left: SAFE.x, top: SAFE.top + 10, fontSize: 84, fontWeight: 900, ...rise(t, 0.1, dur + 1) }}>{card.title}</div>
      <div style={{ ...box, left: 260, background: C.ink }}>{p.left}</div>
      <div style={{ ...box, right: 260, background: C.red }}>{p.right}</div>
      {p.rows.map(([a, b, col], i) => {
        const k = easeOut(seg(t, 0.8 + i * 0.5, 1.3 + i * 0.5));
        return (
          <div key={a + b} style={{ position: "absolute", left: 260, right: 260, top: 400 + i * pitch, height: pitch - 18, display: "flex", alignItems: "center", fontSize: 42, fontWeight: 700 }}>
            <div style={{ width: 420, textAlign: "center", background: C.paper, borderRadius: 12, padding: "6px 0" }}>{a}</div>
            <div style={{ flex: 1, height: 10, margin: "0 14px", background: "#dfe5ea", borderRadius: 5 }}>
              <div style={{ width: `${k * 100}%`, height: "100%", background: col, borderRadius: 5 }} />
            </div>
            <div style={{ width: 420, textAlign: "center", background: C.paper, borderRadius: 12, padding: "6px 0", opacity: k }}>{b}</div>
          </div>
        );
      })}
      <div style={{ position: "absolute", left: SAFE.x, right: SAFE.x, bottom: SAFE.bottom - 30, fontSize: 36, fontWeight: 600, color: C.muted, textAlign: "center", ...rise(t, 1.5 + p.rows.length * 0.5, dur + 1) }}>
        {p.note}
      </div>
    </AbsoluteFill>
  );
};

export const EndCard: React.FC<{ card: Card; dur: number }> = ({ card, dur }) => {
  const t = useT();
  return (
    <AbsoluteFill style={{ background: C.paper, fontFamily: FONT, color: C.ink }}>
      {PROJECT.hero && <Img src={picSrc(PROJECT.hero)} style={{ position: "absolute", right: 70, top: 150, width: 820, height: 700, objectFit: "contain" }} />}
      <div style={{ position: "absolute", left: SAFE.x, top: 150 }}>
        <div style={{ fontFamily: DISPLAY, fontSize: fit([card.title], 900, 104), fontWeight: DISPLAY_WEIGHT, ...rise(t, 0.1, dur + 1) }}>{card.title}</div>
        {PROJECT.links.slice(0, 4).map(({ what, url }, i) => (
          <div key={url} style={{ marginTop: 34, ...rise(t, 0.6 + i * 0.3, dur + 1) }}>
            <div style={{ fontSize: 34, fontWeight: 600, color: C.muted }}>{what}</div>
            <div style={{ fontSize: 46, fontWeight: 700, color: C.orangeInk }}>{url}</div>
          </div>
        ))}
        <div style={{ marginTop: 50, display: "flex", alignItems: "center", gap: 26, ...rise(t, 1.8, dur + 1) }}>
          <Img src={BADGE} style={{ width: 120, height: 120 }} />
          <div>
            <div style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: DISPLAY_WEIGHT, letterSpacing: 2 }}>PROJECT OLIVAW</div>
            <div style={{ fontSize: 36, fontWeight: 600, color: C.muted }}>{PROJECT.author} · {PROJECT.handle}</div>
          </div>
        </div>
      </div>
      <Rules />
    </AbsoluteFill>
  );
};
