import { create } from 'zustand';

import { begin, prune, resolve, statusOf, type ActionBook, type ActionStatus } from './logic/actions';

type ActionsStore = {
  book: ActionBook;
  begin: (key: string, now: number) => number;
  resolve: (key: string, token: number, now: number, result: { ok: true } | { ok: false; error: string }) => void;
  prune: (now: number) => void;
  clear: () => void;
};

let token = 1;

export const useActions = create<ActionsStore>((set) => ({
  book: {},
  begin: (key, now) => {
    const t = token++;
    set((s) => ({ book: begin(s.book, key, t, now) }));
    return t;
  },
  resolve: (key, t, now, result) => set((s) => ({ book: resolve(s.book, key, t, now, result) })),
  prune: (now) =>
    set((s) => {
      const next = prune(s.book, now);
      return next === s.book ? s : { book: next };
    }),
  clear: () => set({ book: {} }),
}));

export function useActionStatus(key: string): ActionStatus | 'rest' {
  return useActions((s) => statusOf(s.book, key));
}
