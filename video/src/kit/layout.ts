// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/** Turns the timeline plus whatever footage exists into start times. Shared by the video and tools/docs.ts. */
import manifestJson from "../footage.json";
import { TIMELINE } from "../timeline";
import { Seg } from "./types";

/** What sync-footage.sh found: clip lengths, stills, audio, and figure clip lengths (seconds). */
export type Manifest = { clips: Record<string, number>; stills: string[]; audio: string[]; figures?: Record<string, number> };
export const MANIFEST = manifestJson as Manifest;

export type Placed = { seg: Seg; from: number; dur: number; hasClip: boolean };

export const durationOf = (seg: Seg, m: Manifest = MANIFEST): number => {
  if (seg.kind === "card") {
    const clip = seg.figure ? m.figures?.[seg.figure] : undefined;
    if (seg.secs > 0 || clip === undefined) return seg.secs > 0 ? seg.secs : 6;
    return Math.max(1, clip - (seg.figureFrom ?? 0));
  }
  const clip = m.clips[seg.id];
  if (clip === undefined) return seg.secs;
  return Math.max(1, (seg.out ?? clip) - (seg.in ?? 0));
};

export const place = (m: Manifest = MANIFEST): Placed[] => {
  let t = 0;
  return TIMELINE.map((seg) => {
    const dur = durationOf(seg, m);
    const p = { seg, from: t, dur, hasClip: seg.kind === "slot" && m.clips[seg.id] !== undefined };
    t += dur;
    return p;
  });
};

export const totalSeconds = (m: Manifest = MANIFEST): number => place(m).reduce((s, p) => s + p.dur, 0);

/** Chapters in order with their start time. */
export const chapters = (m: Manifest = MANIFEST): { name: string; from: number; dur: number }[] => {
  const out: { name: string; from: number; dur: number }[] = [];
  for (const p of place(m)) {
    const prev = out[out.length - 1];
    if (prev && prev.name === p.seg.chapter) prev.dur += p.dur;
    else out.push({ name: p.seg.chapter, from: p.from, dur: p.dur });
  }
  return out;
};
