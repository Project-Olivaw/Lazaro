import { create } from 'zustand';

/** App-wide transient notices ("Back in touch", "Calibration rejected"). One at a time, newest wins. */
export type ToastTone = 'info' | 'good' | 'warn' | 'bad';
export type Toast = { id: number; tone: ToastTone; title: string; body?: string };

type ToastStore = { current: Toast | null; show: (t: Omit<Toast, 'id'>) => void; dismiss: (id?: number) => void };

let nextId = 1;
export const useToasts = create<ToastStore>((set, get) => ({
  current: null,
  show: (t) => set({ current: { ...t, id: nextId++ } }),
  dismiss: (id) => {
    const cur = get().current;
    if (!cur || (id !== undefined && cur.id !== id)) return;
    set({ current: null });
  },
}));

export const toast = (t: Omit<Toast, 'id'>) => useToasts.getState().show(t);
