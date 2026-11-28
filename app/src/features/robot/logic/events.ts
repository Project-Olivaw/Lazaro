import { RESETS, type Fault, type RobotEvent, type SkillInfo } from './types';

/**
 * Robot events, as a log a person can read. The robot's own counters (`state.falls` …) are the
 * truth for the numbers; this log is the story of the last few minutes, newest first.
 */

export type Tone = 'neutral' | 'live' | 'good' | 'warn' | 'bad';

export type LoggedEvent = RobotEvent & { id: number; at: number };

export const EVENT_LOG_MAX = 60;

export function pushEvent(
  log: readonly LoggedEvent[],
  ev: RobotEvent,
  id: number,
  at: number,
  max = EVENT_LOG_MAX,
): LoggedEvent[] {
  return [{ ...ev, id, at }, ...log].slice(0, max);
}

const FAULT_CODES: Record<number, Fault> = { 1: 'imu', 2: 'getup_failed', 3: 'brownout', 4: 'link' };

export function describeEvent(
  ev: RobotEvent,
  skills: readonly SkillInfo[] = [],
): { title: string; detail: string; tone: Tone } {
  switch (ev.kind) {
    case 'boot':
      return { title: 'Booted', detail: `Reset: ${RESETS[ev.a] ?? `reason ${ev.a}`}`, tone: 'neutral' };
    case 'fell':
      return {
        title: ev.a > 0 ? 'Fell to the right (+x)' : ev.a < 0 ? 'Fell to the left (−x)' : 'Fell over',
        detail: 'Lying on its side',
        tone: 'warn',
      };
    case 'stood_up':
      return { title: 'Stood up', detail: ev.a > 0 ? `in ${formatSeconds(ev.a)}` : 'Upright again', tone: 'good' };
    case 'getup_failed':
      return {
        title: `Get-up attempt ${ev.a} failed`,
        detail: ev.a >= 3 ? 'Third strike: the servos go limp' : 'Trying again',
        tone: ev.a >= 3 ? 'bad' : 'warn',
      };
    case 'skill_done':
      return {
        title: `Finished ${skills.find((s) => s.id === ev.a)?.title ?? `skill ${ev.a}`}`,
        detail: 'Holding the pose',
        tone: 'live',
      };
    case 'fault': {
      const f = faultInfo(FAULT_CODES[ev.a] ?? 'unknown');
      return { title: f?.title ?? 'Fault', detail: f?.short ?? `code ${ev.a}`, tone: 'bad' };
    }
    case 'calibrated':
      return ev.a === 0
        ? { title: 'Gyro calibrated', detail: 'Bias stored', tone: 'good' }
        : ev.a === 1
          ? { title: 'Level calibrated', detail: 'Flat is now 0°. Save to keep it.', tone: 'good' }
          : { title: 'Calibration rejected', detail: 'It moved, or it is not on a flat surface', tone: 'bad' };
    case 'unknown':
      return { title: 'Event', detail: `a = ${ev.a}`, tone: 'neutral' };
  }
}

export type FaultInfo = { title: string; short: string; body: string };

/** What the fault banner says. `none` → no banner. */
export function faultInfo(fault: Fault): FaultInfo | null {
  switch (fault) {
    case 'none':
      return null;
    case 'brownout':
      return {
        title: 'Brown-out',
        short: "USB can't feed the servos",
        body: "The last reset was a brown-out: USB can't feed the servos. Both MG90S together can pull more than a laptop port gives. Use a powered hub or a stronger 5 V supply, and prefer Gentle get up.",
      };
    case 'imu':
      return {
        title: 'IMU not answering',
        short: 'No tilt sensor',
        body: 'Skills and auto get-up need the IMU. Check the I²C wiring (SDA 33, SCL 35) and power-cycle the robot.',
      };
    case 'getup_failed':
      return {
        title: 'Get-up failed 3 times',
        short: 'Servos went limp',
        body: 'It tried three times and went limp to protect the servos. Help it onto a flat surface, then Wake.',
      };
    case 'link':
      return {
        title: 'HIL link lost',
        short: 'The Mac went quiet',
        body: 'The Mac stopped sending actions for 250 ms; the robot is holding its pose. Limp clears the fault.',
      };
    case 'unknown':
      return {
        title: 'Fault',
        short: 'Unknown fault',
        body: 'The robot reports a fault this app does not know. Limp clears it.',
      };
  }
}

/** 1840 → "1.84 s"; 0 → "—" (none yet). */
export function formatSeconds(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  return `${(ms / 1000).toFixed(2)} s`;
}
