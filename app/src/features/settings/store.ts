import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ThemeMode } from '@/ui/ThemeProvider';
import { forget, remember, type Recent } from './logic/recents';

type Prefs = { themeMode: ThemeMode; haptics: boolean; tiltInvert: boolean; lastManualHost: string };

type SettingsStore = {
  hydrated: boolean;
  prefs: Prefs;
  recents: Recent[];
  setPref: <K extends keyof Prefs>(k: K, v: Prefs[K]) => void;
  remember: (r: Recent) => void;
  forget: (key: string) => void;
};

const DEFAULTS: Prefs = { themeMode: 'system', haptics: true, tiltInvert: false, lastManualHost: '' };

/** Phone-side preferences and recent robots (AsyncStorage). Robot-side settings live on the robot. */
export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      hydrated: false,
      prefs: DEFAULTS,
      recents: [],
      setPref: (k, v) => set((s) => ({ prefs: { ...s.prefs, [k]: v } })),
      remember: (r) => set((s) => ({ recents: remember(s.recents, r) })),
      forget: (key) => set((s) => ({ recents: forget(s.recents, key) })),
    }),
    {
      name: 'lazaro.settings.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ prefs: s.prefs, recents: s.recents }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Pick<SettingsStore, 'prefs' | 'recents'>>;
        return { ...current, prefs: { ...DEFAULTS, ...p.prefs }, recents: p.recents ?? [] };
      },
      onRehydrateStorage: () => () => useSettings.setState({ hydrated: true }),
    },
  ),
);
