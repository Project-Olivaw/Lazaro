import { create } from 'zustand';

import { pushEvent, type LoggedEvent } from './logic/events';
import { pushSample, type TiltSample } from './logic/history';
import type { Hello, RobotEvent, RobotState } from './logic/types';

/**
 * What the robot last said. The robot's own `state` is the truth the UI draws; nothing here is
 * ever set optimistically by a button.
 */
type RobotStore = {
  host: string | null;
  hello: Hello | null;
  state: RobotState | null;
  stateAt: number;
  history: TiltSample[];
  events: LoggedEvent[];
  rttMs: number | null;
  /**
   * Trims are write-only on the wire (no message reports them back), so this is what THIS phone
   * last sent during this connection, starting at 0.
   */
  trims: [number, number];
  setHello: (hello: Hello, host: string) => void;
  setState: (state: RobotState, at: number) => void;
  addEvent: (event: RobotEvent, at: number) => void;
  setRtt: (ms: number | null) => void;
  setTrim: (joint: 0 | 1, us: number) => void;
  clear: () => void;
};

let eventId = 1;

const EMPTY = {
  host: null,
  hello: null,
  state: null,
  stateAt: 0,
  history: [] as TiltSample[],
  events: [] as LoggedEvent[],
  rttMs: null,
  trims: [0, 0] as [number, number],
};

export const useRobot = create<RobotStore>((set) => ({
  ...EMPTY,
  setHello: (hello, host) => set((s) => (s.host === host ? { hello, host } : { ...EMPTY, hello, host, trims: [0, 0] })),
  setState: (state, at) =>
    set((s) => ({ state, stateAt: at, history: pushSample(s.history, { t: state.ms, pitch: state.pitch_cdeg }) })),
  addEvent: (event, at) => set((s) => ({ events: pushEvent(s.events, event, eventId++, at) })),
  setRtt: (rttMs) => set({ rttMs }),
  setTrim: (joint, us) => set((s) => ({ trims: joint === 0 ? [us, s.trims[1]] : [s.trims[0], us] })),
  clear: () => set({ ...EMPTY, trims: [0, 0] }),
}));

/** Selectors with stable fallbacks (a fresh `[]` in a selector loops under React 19.3). */
export const NO_SKILLS: Hello['skills'] = [];
