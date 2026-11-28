import { WS_PATH } from '../../robot/logic/types';

/**
 * Manual host entry: `192.168.1.40`, `lazaro.local`, `localhost:8080` (the simulator),
 * `<mac-ip>:8080`, or a pasted `ws://…/api/v1/ws` URL. Normalised to `host[:port]` (port 80
 * dropped) — the one form recents, targets and the socket URL all use.
 */

export type HostParse = { ok: true; host: string } | { ok: false; error: string };

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export function parseHost(input: string): HostParse {
  let s = input.trim().toLowerCase();
  if (!s) return { ok: false, error: 'Type an address.' };
  s = s.replace(/^(wss?|https?):\/\//, '');
  s = s.replace(/[/?#].*$/, '');
  if (!s) return { ok: false, error: 'Type an address.' };
  if (/\s/.test(s)) return { ok: false, error: 'Addresses have no spaces.' };

  const m = /^([^:]+)(?::(\d+))?$/.exec(s);
  if (!m) return { ok: false, error: 'That does not look like an address (IPv6 is not supported).' };
  const name = m[1]!;
  const port = m[2] === undefined ? 80 : Number(m[2]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, error: 'The port must be 1–65535.' };

  if (/^[\d.]+$/.test(name)) {
    const parts = name.split('.');
    if (parts.length !== 4 || parts.some((p) => p === '' || Number(p) > 255 || (p.length > 1 && p.startsWith('0'))))
      return { ok: false, error: 'That IP address is not valid.' };
  } else {
    const labels = name.replace(/\.$/, '').split('.');
    if (labels.some((l) => !LABEL.test(l))) return { ok: false, error: 'That host name is not valid.' };
  }
  const host = name.replace(/\.$/, '');
  return { ok: true, host: port === 80 ? host : `${host}:${port}` };
}

export const wsUrl = (host: string) => `ws://${host}${WS_PATH}`;

/** `lazaro sim-server` listens on 8080: a hint for the UI, never a decision (the board says). */
export const looksLikeSimulator = (host: string) => /:8080$/.test(host);
