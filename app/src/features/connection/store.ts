import { create } from 'zustand';

import { initialState, transition, type ConnEvent, type ConnState } from './logic/machine';

type ConnectionStore = { state: ConnState; dispatch: (e: ConnEvent) => ConnState };

type Listener = (prev: ConnState, next: ConnState, e: ConnEvent) => void;
const listeners = new Set<Listener>();

/** Effects subscribe here; the store itself stays a plain reducer holder. */
export function onTransition(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const useConnection = create<ConnectionStore>((set, get) => ({
  state: initialState,
  dispatch: (e) => {
    const prev = get().state;
    const next = transition(prev, e);
    if (next !== prev) {
      set({ state: next });
      for (const l of listeners) l(prev, next, e);
    }
    return next;
  },
}));

export const dispatch = (e: ConnEvent) => useConnection.getState().dispatch(e);
export const connState = () => useConnection.getState().state;
