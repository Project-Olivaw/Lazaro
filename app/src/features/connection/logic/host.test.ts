import { describe, expect, it } from 'vitest';

import { looksLikeSimulator, parseHost, wsUrl } from './host';

const ok = (input: string) => {
  const r = parseHost(input);
  if (!r.ok) throw new Error(`${input}: ${r.error}`);
  return r.host;
};

describe('manual host entry', () => {
  it('normalises the forms people type or paste', () => {
    expect(ok('192.168.1.40')).toBe('192.168.1.40');
    expect(ok('  Lazaro.local  ')).toBe('lazaro.local');
    expect(ok('lazaro.local.')).toBe('lazaro.local');
    expect(ok('localhost:8080')).toBe('localhost:8080');
    expect(ok('192.168.1.12:8080')).toBe('192.168.1.12:8080');
    expect(ok('192.168.4.1:80')).toBe('192.168.4.1');
    expect(ok('ws://192.168.1.12:8080/api/v1/ws')).toBe('192.168.1.12:8080');
    expect(ok('http://lazaro.local/')).toBe('lazaro.local');
  });

  it('rejects junk with a reason', () => {
    for (const bad of [
      '',
      '   ',
      'ws://',
      'my robot',
      '300.1.1.1',
      '1.2.3',
      '01.2.3.4',
      'host:0',
      'host:70000',
      '-x.local',
      'fe80::1',
    ])
      expect(parseHost(bad).ok, bad).toBe(false);
  });

  it('builds the socket URL and spots the simulator port', () => {
    expect(wsUrl('localhost:8080')).toBe('ws://localhost:8080/api/v1/ws');
    expect(wsUrl('192.168.4.1')).toBe('ws://192.168.4.1/api/v1/ws');
    expect(looksLikeSimulator('localhost:8080')).toBe(true);
    expect(looksLikeSimulator('lazaro.local')).toBe(false);
  });
});
