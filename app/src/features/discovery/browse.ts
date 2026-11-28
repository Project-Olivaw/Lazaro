import { LazaroNet, type ServiceRecord } from 'lazaro-net';
import { useEffect } from 'react';

import { SERVICE_TYPE } from '../robot/logic/types';
import { serviceToCandidate } from './logic/filter';
import { useDiscovery } from './store';

/**
 * Bonjour/NSD over modules/lazaro-net, for `_lazaro._tcp`. Filtering and merging are pure
 * (logic/filter.ts). Browses only while `active` (the Connect screen is up and no robot attached).
 */
export function useBrowse(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const d = useDiscovery.getState();
    d.reset();
    d.setBrowsing(true);
    const subs = [
      LazaroNet.addListener('serviceFound', (s: ServiceRecord) => {
        const c = serviceToCandidate(s, Date.now());
        if (c) useDiscovery.getState().found(c);
      }),
      LazaroNet.addListener('serviceLost', (s) => useDiscovery.getState().lost(s.name)),
      LazaroNet.addListener('browseError', (e) =>
        useDiscovery
          .getState()
          .setProblem(e.code === 'POLICY_DENIED' ? 'policyDenied' : e.code === 'PERMISSION' ? 'permission' : 'failed'),
      ),
    ];
    try {
      LazaroNet.startBrowse([SERVICE_TYPE]);
    } catch {
      d.setProblem('failed');
    }
    return () => {
      for (const s of subs) s.remove();
      try {
        LazaroNet.stopBrowse();
      } catch {
        // nothing was running
      }
      useDiscovery.getState().setBrowsing(false);
    };
  }, [active]);
}

export const nativeNetAvailable = () => LazaroNet.isAvailable();
