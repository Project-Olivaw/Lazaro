import { describe, expect, it } from 'vitest';

import { MAX_RECENTS, forget, recentKey, remember, type Recent } from './recents';

const r = (host: string, lastSeen: number, id?: string): Recent => ({
  key: recentKey(host, id),
  host,
  name: 'Lázaro',
  lastSeen,
  ...(id ? { id } : {}),
});

describe('recents', () => {
  it('newest first, deduped by key or host, bounded', () => {
    let list = remember([], r('192.168.1.40', 1));
    list = remember(list, r('localhost:8080', 2));
    list = remember(list, r('192.168.1.40', 3, '1a2b'));
    expect(list.map((x) => [x.host, x.key])).toEqual([
      ['192.168.1.40', 'id:1a2b'],
      ['localhost:8080', 'host:localhost:8080'],
    ]);
    for (let i = 0; i < 20; i++) list = remember(list, r(`10.0.0.${i}`, 10 + i));
    expect(list).toHaveLength(MAX_RECENTS);
    expect(forget(list, list[0]!.key)).toHaveLength(MAX_RECENTS - 1);
  });
});
