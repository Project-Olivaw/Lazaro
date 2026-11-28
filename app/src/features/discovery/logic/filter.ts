import { SERVICE_TYPE } from '../../robot/logic/types';

/**
 * Which Bonjour/NSD results are Lázaro robots, as connectable candidates.
 *
 * The firmware advertises `_lazaro._tcp` on port 80 with TXT `fw=lazaro ver api id` (id = last
 * two MAC bytes, the same suffix as its `Lazaro-xxxx` AP). Every robot's instance name is
 * `lazaro`, so a second one on the LAN becomes `lazaro (2)` — the TXT id is the real identity.
 */

/** Mirrors `ServiceRecord` from modules/lazaro-net, kept structural so logic/ stays native-free. */
export type ServiceLike = {
  name: string;
  type: string;
  host: string | null;
  addresses: readonly string[];
  port: number;
  txt: Readonly<Record<string, string>>;
};

export type Candidate = {
  key: string;
  /** mDNS instance name, for matching a later `serviceLost`. */
  instance: string;
  host: string;
  name: string;
  id?: string;
  version?: string;
  seenAt: number;
};

const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;

export function isLazaroService(s: ServiceLike): boolean {
  return s.type.replace(/^\.|\.$/g, '') === SERVICE_TYPE;
}

/** Prefer IPv4 (the robot has no IPv6 stack worth trusting), then the host name. */
export function bestAddress(s: ServiceLike): string | null {
  const v4 = s.addresses.find((a) => IPV4.test(a));
  if (v4) return v4;
  if (s.host) return s.host.replace(/\.$/, '');
  // Unresolved: the instance name is the mDNS host name on the first robot.
  const n = s.name.trim().toLowerCase();
  return /^lazaro$/.test(n) ? 'lazaro.local' : null;
}

export function serviceToCandidate(s: ServiceLike, now: number): Candidate | null {
  if (!isLazaroService(s)) return null;
  const addr = bestAddress(s);
  if (!addr) return null;
  const host = s.port && s.port !== 80 ? `${addr}:${s.port}` : addr;
  const id = s.txt.id?.trim() || undefined;
  const c: Candidate = {
    key: id ? `id:${id}` : `host:${host}`,
    instance: s.name,
    host,
    name: id ? `Lázaro ${id}` : 'Lázaro',
    seenAt: now,
  };
  if (id) c.id = id;
  if (s.txt.ver) c.version = s.txt.ver;
  return c;
}

/** Same robot (by id or by address) → replace; else append. Sorted by name for a steady list. */
export function upsertCandidate(list: readonly Candidate[], c: Candidate): Candidate[] {
  const i = list.findIndex((x) => x.key === c.key || x.host === c.host);
  const next = i === -1 ? [...list, c] : list.map((x, j) => (j === i ? { ...x, ...c } : x));
  return next.sort((a, b) => a.name.localeCompare(b.name) || a.host.localeCompare(b.host));
}

export function removeByInstance(list: readonly Candidate[], instance: string): Candidate[] {
  const next = list.filter((c) => c.instance !== instance);
  return next.length === list.length ? (list as Candidate[]) : next;
}
