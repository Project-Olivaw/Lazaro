import { create } from 'zustand';

import { removeByInstance, upsertCandidate, type Candidate } from './logic/filter';

export type BrowseProblem = 'policyDenied' | 'permission' | 'failed' | null;

type DiscoveryStore = {
  candidates: Candidate[];
  browsing: boolean;
  problem: BrowseProblem;
  found: (c: Candidate) => void;
  lost: (instance: string) => void;
  setBrowsing: (b: boolean) => void;
  setProblem: (p: BrowseProblem) => void;
  reset: () => void;
};

export const useDiscovery = create<DiscoveryStore>((set) => ({
  candidates: [],
  browsing: false,
  problem: null,
  found: (c) => set((s) => ({ candidates: upsertCandidate(s.candidates, c), problem: null })),
  lost: (instance) =>
    set((s) => {
      const next = removeByInstance(s.candidates, instance);
      return next === s.candidates ? s : { candidates: next };
    }),
  setBrowsing: (browsing) => set({ browsing }),
  setProblem: (problem) => set({ problem }),
  reset: () => set({ candidates: [], problem: null }),
}));
