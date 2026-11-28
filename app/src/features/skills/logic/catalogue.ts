import type { Mode, SkillInfo } from '../../robot/logic/types';

/**
 * The skill catalogue comes from `hello.skills` — whatever policies this firmware was built with.
 * Known names get their dedicated controls (side picker, wave sliders, tilt mode); anything else
 * gets a plain Run button. `catalog:false` = exported but below the simulation success bar:
 * shown, labelled experimental.
 */

export type SkillKind = 'getup' | 'getup_gentle' | 'lie_down' | 'wave' | 'lean' | 'other';

export type CatalogueEntry = {
  id: number;
  name: string;
  title: string;
  kind: SkillKind;
  experimental: boolean;
  blurb: string;
};

const KNOWN: Record<Exclude<SkillKind, 'other'>, { order: number; title: string; blurb: string }> = {
  getup: { order: 0, title: 'Get up', blurb: 'The learned policy: from either side to standing.' },
  getup_gentle: { order: 1, title: 'Gentle get up', blurb: 'Slower, softer on the servos and the USB supply.' },
  lie_down: { order: 2, title: 'Lie down', blurb: 'Lowers itself onto one side.' },
  wave: { order: 3, title: 'Wave', blurb: 'Swings the arm while balancing.' },
  lean: { order: 4, title: 'Lean', blurb: 'Holds a lean target. Tilt mode steers it with your phone.' },
};

export function kindOf(name: string): SkillKind {
  return name in KNOWN ? (name as SkillKind) : 'other';
}

export function catalogue(skills: readonly SkillInfo[]): CatalogueEntry[] {
  return skills
    .map((s): CatalogueEntry => {
      const kind = kindOf(s.name);
      const known = kind === 'other' ? null : KNOWN[kind];
      return {
        id: s.id,
        name: s.name,
        title: s.title || known?.title || s.name,
        kind,
        experimental: !s.catalog,
        blurb: known?.blurb ?? 'A policy this firmware ships with.',
      };
    })
    .sort((a, b) => order(a) - order(b) || a.id - b.id);
}

const order = (e: CatalogueEntry) => (e.kind === 'other' ? 100 : KNOWN[e.kind].order);

export function skillName(skills: readonly SkillInfo[], id: number): string {
  return skills.find((s) => s.id === id)?.title ?? `skill ${id}`;
}

export type Availability = { ok: true } | { ok: false; reason: string; fix: 'wake' | 'limp' | null };

const OK: Availability = { ok: true };

/**
 * Whether a skill can start in this mode (protocol: needs `idle`/`fallen`/`skill`). The robot
 * still has the last word (`busy` ack); this only keeps the buttons from lying.
 */
export function skillAvailability(mode: Mode | null): Availability {
  switch (mode) {
    case null:
      return { ok: false, reason: 'Waiting for the robot…', fix: null };
    case 'idle':
    case 'fallen':
    case 'skill':
    case 'unknown':
      return OK;
    case 'limp':
      return { ok: false, reason: 'Wake first', fix: 'wake' };
    case 'waking':
      return { ok: false, reason: 'Waking up…', fix: null };
    case 'getting_up':
      return { ok: false, reason: 'Getting up…', fix: null };
    case 'calibrating':
      return { ok: false, reason: 'Calibrating — keep it still', fix: null };
    case 'hil':
      return { ok: false, reason: 'The Mac is driving (HIL)', fix: null };
    case 'fault':
      return { ok: false, reason: 'Fault — Limp clears it, then Wake', fix: 'limp' };
  }
}

/** The three always-there buttons. Limp always works (it also clears faults). */
export function controlAvailability(mode: Mode | null): { wake: boolean; stop: boolean; limp: boolean } {
  if (mode === null) return { wake: false, stop: false, limp: false };
  return {
    wake: mode === 'limp' || mode === 'unknown',
    stop: mode !== 'limp' && mode !== 'hil',
    limp: true,
  };
}

const MODE_LABEL: Record<Mode, string> = {
  limp: 'Limp',
  waking: 'Waking',
  idle: 'Holding',
  skill: 'Skill',
  fallen: 'Fallen',
  getting_up: 'Getting up',
  hil: 'HIL',
  calibrating: 'Calibrating',
  fault: 'Fault',
  unknown: 'Unknown',
};

export type ModeTone = 'neutral' | 'live' | 'good' | 'warn' | 'bad';

const MODE_TONE: Record<Mode, ModeTone> = {
  limp: 'neutral',
  waking: 'live',
  idle: 'good',
  skill: 'live',
  fallen: 'warn',
  getting_up: 'live',
  hil: 'live',
  calibrating: 'warn',
  fault: 'bad',
  unknown: 'neutral',
};

export function modeLabel(mode: Mode, skill: string): string {
  if (mode === 'skill' && skill) return `Skill · ${skill.replace(/_/g, ' ')}`;
  return MODE_LABEL[mode];
}

export const modeTone = (mode: Mode): ModeTone => MODE_TONE[mode];
