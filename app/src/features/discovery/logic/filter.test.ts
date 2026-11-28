import { describe, expect, it } from 'vitest';

import { removeByInstance, serviceToCandidate, upsertCandidate, type ServiceLike } from './filter';

const svc = (over: Partial<ServiceLike> = {}): ServiceLike => ({
  name: 'lazaro',
  type: '_lazaro._tcp',
  host: null,
  addresses: ['fe80::1', '192.168.1.40'],
  port: 80,
  txt: { fw: 'lazaro', ver: '0.1.0', api: '1', id: '1a2b' },
  ...over,
});

describe('Bonjour → candidates', () => {
  it('maps a _lazaro._tcp record, preferring IPv4 and naming it by its TXT id', () => {
    expect(serviceToCandidate(svc(), 5)).toEqual({
      key: 'id:1a2b',
      instance: 'lazaro',
      host: '192.168.1.40',
      name: 'Lázaro 1a2b',
      id: '1a2b',
      version: '0.1.0',
      seenAt: 5,
    });
  });

  it('accepts NSD spellings of the type, keeps non-80 ports, ignores other services', () => {
    expect(serviceToCandidate(svc({ type: '._lazaro._tcp.', port: 8080 }), 0)?.host).toBe('192.168.1.40:8080');
    expect(serviceToCandidate(svc({ type: '_http._tcp' }), 0)).toBeNull();
    expect(serviceToCandidate(svc({ type: '_sesame._tcp' }), 0)).toBeNull();
  });

  it('falls back to the host name, then lazaro.local, then gives up', () => {
    expect(serviceToCandidate(svc({ addresses: [], host: 'lazaro.local.' }), 0)?.host).toBe('lazaro.local');
    expect(serviceToCandidate(svc({ addresses: [], txt: {} }), 0)).toMatchObject({
      host: 'lazaro.local',
      key: 'host:lazaro.local',
      name: 'Lázaro',
    });
    expect(serviceToCandidate(svc({ addresses: [], name: 'lazaro (2)' }), 0)).toBeNull();
  });

  it('merges by id or address, drops by instance name', () => {
    const a = serviceToCandidate(svc(), 0)!;
    const b = serviceToCandidate(svc({ name: 'lazaro (2)', addresses: ['192.168.1.41'], txt: { id: '9f00' } }), 0)!;
    let list = upsertCandidate([], b);
    list = upsertCandidate(list, a);
    list = upsertCandidate(list, { ...a, seenAt: 9 });
    expect(list.map((c) => c.name)).toEqual(['Lázaro 1a2b', 'Lázaro 9f00']);
    expect(list[0]!.seenAt).toBe(9);
    expect(removeByInstance(list, 'lazaro (2)').map((c) => c.id)).toEqual(['1a2b']);
    expect(removeByInstance(list, 'nope')).toBe(list);
  });
});
