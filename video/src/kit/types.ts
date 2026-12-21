// Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
/**
 * The shapes a tutorial video is made of. A `slot` is a piece of footage: it shows a placeholder
 * until footage/<id>.mp4 exists. A `card` is drawn in code. A project lists them in src/timeline.ts
 * and describes itself in src/project.ts.
 */
import { staticFile } from "remotion";

export type Slot = {
  kind: "slot";
  /** file name: footage/<id>.mp4 (or .mov) */
  id: string;
  chapter: string;
  badge: string;
  title: string;
  need: string[];
  /** picture shown in the corner: a manual picture name, or a path under public/ */
  pic?: string;
  /** what to record */
  film: string;
  /** what to say (voice-over or to camera); empty = no words */
  say: string;
  /** placeholder length; a real clip uses its own length */
  secs: number;
  in?: number;
  out?: number;
  /** drop the clip's own sound */
  mute?: boolean;
};

/** Two columns joined by coloured lines: wiring, pin maps, "this goes to that". */
export type Pairs = { left: string; right: string; rows: [a: string, b: string, color: string][]; note: string };

export type Card = {
  kind: "card";
  id: string;
  chapter: string;
  /** "title" | "chapter" | "parts" | "pairs" | "end" | "figure", or the name of a scene in src/scenes/index.ts */
  card: string;
  title: string;
  sub: string;
  say: string;
  secs: number;
  pairs?: Pairs;
  /**
   * For card "figure": the id of an anatomy figure. Its clip is public/figures/<id>.mp4, built by
   * docs/figures/build.sh and copied by sync-footage.sh. `secs` 0 plays the whole clip; a longer
   * card holds the clip's last frame.
   */
  figure?: string;
  /** seconds into the figure's clip to start from */
  figureFrom?: number;
};
export type Seg = Slot | Card;

export type Project = {
  slug: string;
  name: string;
  /** the name split over the lines of the title card */
  titleLines: string[];
  kicker: string;
  author: string;
  handle: string;
  org: string;
  /** without https:// */
  repo: string;
  /** end card and video description */
  links: { what: string; url: string }[];
  /** picture of the finished robot; empty = none yet */
  hero: string;
  /** picture on chapter cards; empty = none */
  map: string;
  thumb: { lines: string[]; badge: string };
  parts: { items: [pic: string, qty: string, name: string][]; footer: string };
  youtube: { titles: string[]; about: string; partsLine: string; tags: string };
};

/** A manual picture name ("a1") or a path under public/ ("assets/hero.png"). */
export const picSrc = (pic: string): string => staticFile(pic.includes("/") ? pic : `manual/${pic}.png`);

export const slot = (s: Omit<Slot, "kind" | "need" | "secs" | "badge" | "title"> & Partial<Pick<Slot, "need" | "secs" | "badge" | "title">>): Slot => ({
  kind: "slot",
  need: [],
  secs: 10,
  badge: "",
  title: "",
  ...s,
});

export const card = (id: string, chapter: string, kind: string, title: string, sub: string, secs: number, say = "", extra: Partial<Card> = {}): Card => ({
  kind: "card",
  id,
  chapter,
  card: kind,
  title,
  sub,
  say,
  secs,
  ...extra,
});

/** One step of the assembly manual, as written to docs/manual/steps.json. */
export type Step = { id: string; title: string; tag: string; need: string[]; img: string; text: string };

/**
 * Turns the manual's steps into segments: a chapter card when the step letter changes, then one
 * slot per step that has a shot. Steps without a shot are left out of the video.
 */
export const stepSegments = (
  steps: Step[],
  o: {
    /** step id -> what to film, what to say */
    shots: Record<string, [film: string, say: string]>;
    /** step letter -> chapter name, what it makes */
    chapters: Record<string, [name: string, makes: string]>;
    /** letters that get no chapter card */
    noCard?: string[];
    /** slot id -> seconds inside the clip */
    trims?: Record<string, { in?: number; out?: number; mute?: boolean }>;
    /** extra segments placed right after a step */
    after?: Record<string, Seg[]>;
    secs?: number;
  },
): Seg[] => {
  const out: Seg[] = [];
  let last = "";
  for (const st of steps) {
    const shot = o.shots[st.id];
    if (!shot) continue;
    const letter = st.id[0];
    const [name, makes] = o.chapters[letter] ?? [letter, ""];
    if (letter !== last && !(o.noCard ?? []).includes(letter)) out.push(card(`chapter-${letter.toLowerCase()}`, name, "chapter", `${letter}  ${name}`, makes, 4));
    last = letter;
    const id = st.id.toLowerCase();
    out.push(slot({ id, chapter: name, badge: st.id, title: st.title, need: st.need, pic: st.img, film: shot[0], say: shot[1], secs: o.secs ?? 10, ...(o.trims ?? {})[id] }));
    out.push(...((o.after ?? {})[st.id] ?? []));
  }
  return out;
};
