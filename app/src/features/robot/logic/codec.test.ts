/// <reference types="node" />
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { cmd, decodeServerMessage, encodeClientMessage } from './codec';
import * as C from './commands';
import type { ClientMessage } from './types';

/**
 * The golden wire fixtures, read IN PLACE from `../fixtures/` (shared with the Rust firmware and
 * the Python tools; never copied). Regenerate them with `uv run lazaro fixtures`, not by hand.
 */
type Case = { json: string; fields: Record<string, unknown> };
const load = (name: string): Case[] =>
  JSON.parse(readFileSync(new URL(`../../../../../fixtures/${name}`, import.meta.url), 'utf8')) as Case[];

const server = load('proto_server.json');
const client = load('proto_client.json');

describe('proto_server.json → decodeServerMessage', () => {
  it('has cases', () => expect(server.length).toBeGreaterThanOrEqual(9));

  for (const c of server) {
    it(`decodes ${c.json.slice(0, 48)}…`, () => {
      const m = decodeServerMessage(c.json);
      expect(m.t).not.toBe('invalid');
      // Field by field: every wire field lands typed, and nothing is invented.
      expect(m).toEqual(c.fields);
      for (const [k, v] of Object.entries(c.fields)) expect((m as Record<string, unknown>)[k]).toEqual(v);
    });
  }

  it('types the hello, state and ack the way the app reads them', () => {
    const hello = decodeServerMessage(server[0]!.json);
    if (hello.t !== 'hello') throw new Error('expected hello');
    expect(hello.skills.map((s) => [s.name, s.catalog])).toEqual([
      ['getup', true],
      ['wave', false],
    ]);
    const state = server.map((c) => decodeServerMessage(c.json)).find((m) => m.t === 'state');
    if (state?.t !== 'state') throw new Error('expected state');
    expect(state.mode).toBe('getting_up');
    expect(state.tgt).toEqual([4500, -9000]);
    const brown = decodeServerMessage(server[2]!.json);
    expect(brown).toMatchObject({ t: 'state', fault: 'brownout', reset: 'brownout', rssi: 0 });
  });

  it('decodes the error acks the robot sends for moonwalk/dance (bad_skill, unknown_op)', () => {
    expect(decodeServerMessage('{"t":"ack","seq":16,"ok":false,"err":"bad_skill"}')).toEqual({
      t: 'ack',
      seq: 16,
      ok: false,
      err: 'bad_skill',
    });
    expect(decodeServerMessage('{"t":"ack","seq":17,"ok":false,"err":"unknown_op"}')).toEqual({
      t: 'ack',
      seq: 17,
      ok: false,
      err: 'unknown_op',
    });
  });

  it('never throws on junk; unknown enums degrade instead of failing the message', () => {
    for (const junk of ['', '# log line', 'help', '{', '[]', '{"t":1}', '{"t":"nope"}', '{"t":"ack","seq":"x"}'])
      expect(decodeServerMessage(junk).t).toBe('invalid');
    const s = decodeServerMessage(server[1]!.json.replace('"getting_up"', '"moonwalking"'));
    expect(s).toMatchObject({ t: 'state', mode: 'unknown' });
    expect(decodeServerMessage('{"t":"event","ms":1,"kind":"new_thing","a":2}')).toMatchObject({ kind: 'unknown' });
  });
});

describe('proto_client.json ← encodeClientMessage', () => {
  /** What the app builds for each fixture case (by its exact JSON). */
  const built: Record<string, ClientMessage> = {
    [client[0]!.json]: cmd(1, C.runSkill('getup')),
    [client[1]!.json]: cmd(2, C.wave(1200, 800)),
    [client[2]!.json]: cmd(3, C.lean(-450)),
    [client[3]!.json]: cmd(4, C.lieDown(-1)),
    [client[4]!.json]: cmd(5, C.stop()),
    [client[5]!.json]: cmd(6, C.limp()),
    [client[6]!.json]: cmd(7, C.wake()),
    [client[7]!.json]: cmd(8, C.setAuto(true)),
    [client[8]!.json]: cmd(0, C.leanInput(700)),
    [client[9]!.json]: cmd(9, C.pose(-4500, 3000)),
    [client[10]!.json]: cmd(10, C.calib('level')),
    [client[11]!.json]: cmd(11, C.trim(1, -35)),
    [client[12]!.json]: cmd(12, C.wifi('Casa 5G', 's3cr3t!')),
    [client[13]!.json]: cmd(13, C.statsReset()),
    [client[14]!.json]: cmd(14, { op: 'stream', on: false }),
    [client[15]!.json]: cmd(15, { op: 'hil', on: true }),
    [client[16]!.json]: cmd(16, C.runSkill('moonwalk')),
    [client[18]!.json]: { t: 'ping' },
    [client[19]!.json]: { t: 'act', a: [1234, -4096], c: [0, 0, 2048] },
  };
  /** Cases the app never sends: an op the firmware does not know. */
  const NEVER_SENT = new Set(['{"t":"cmd","seq":17,"op":"dance"}']);

  for (const c of client) {
    if (NEVER_SENT.has(c.json)) continue;
    it(`encodes ${c.json}`, () => {
      const m = built[c.json];
      expect(m, 'every fixture case the app can send has a builder').toBeDefined();
      const encoded = encodeClientMessage(m!);
      expect(JSON.parse(encoded)).toEqual(c.fields);
      // Key order matches the firmware's encoder too: byte-identical lines.
      expect(encoded).toBe(c.json);
    });
  }

  it('covers every fixture case except the never-sent ones', () => {
    expect(Object.keys(built).length + NEVER_SENT.size).toBe(client.length);
  });

  it('encodes the simulator controls', () => {
    expect(encodeClientMessage({ t: 'simctl', op: 'push', a: 1 })).toBe('{"t":"simctl","op":"push","a":1}');
    expect(encodeClientMessage({ t: 'simctl', op: 'push', a: -1 })).toBe('{"t":"simctl","op":"push","a":-1}');
    expect(encodeClientMessage({ t: 'simctl', op: 'reset' })).toBe('{"t":"simctl","op":"reset"}');
  });

  it('clamps arguments to the protocol ranges', () => {
    expect(C.wave(9999, 1)).toEqual({ op: 'skill', skill: 'wave', a: 1500, b: 300 });
    expect(C.lean(-4000)).toMatchObject({ a: -1000 });
    expect(C.leanInput(Number.NaN)).toEqual({ op: 'input', a: 0 });
    expect(C.trim(0, 999)).toMatchObject({ a: 250 });
    expect(C.trim(0, 12.6)).toMatchObject({ a: 13 });
  });

  it('validates the Wi-Fi form', () => {
    expect(C.wifiFormError('', 'whatever1')).toMatch(/name/);
    expect(C.wifiFormError('Casa', 'short')).toMatch(/8/);
    expect(C.wifiFormError('Casa', '')).toBeNull();
    expect(C.wifiFormError('Casa 5G', 's3cr3t!x')).toBeNull();
  });
});
