/** The robots this phone has talked to, newest first. Keyed by mDNS id when known, else host. */

export type Recent = {
  key: string;
  host: string;
  name: string;
  id?: string;
  fw?: string;
  board?: string;
  lastSeen: number;
};

export const MAX_RECENTS = 6;

export const recentKey = (host: string, id?: string) => (id ? `id:${id}` : `host:${host}`);

export function remember(list: readonly Recent[], r: Recent, max = MAX_RECENTS): Recent[] {
  const rest = list.filter((x) => x.key !== r.key && x.host !== r.host);
  return [r, ...rest].slice(0, max);
}

export function forget(list: readonly Recent[], key: string): Recent[] {
  return list.filter((x) => x.key !== key);
}
