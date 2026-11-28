/** Small number formats for the live and stats screens. */

const MINUS = '−';

const signed = (s: string) => (s.startsWith('-') ? MINUS + s.slice(1) : s);

/** −8734 → "−87.3°". */
export function formatDeg(cdeg: number, digits = 1): string {
  if (!Number.isFinite(cdeg)) return '—';
  const v = (cdeg / 100).toFixed(digits);
  return `${signed(Number(v) === 0 ? (0).toFixed(digits) : v)}°`;
}

/** 0 = not on a home network (AP only). */
export function rssiBars(rssi: number): 0 | 1 | 2 | 3 | 4 {
  if (!Number.isFinite(rssi) || rssi === 0) return 0;
  if (rssi >= -55) return 4;
  if (rssi >= -67) return 3;
  if (rssi >= -75) return 2;
  return 1;
}

export function formatRssi(rssi: number): string {
  return rssi === 0 ? 'AP only' : `${signed(String(Math.round(rssi)))} dBm`;
}

/** Share of get-ups that worked, or null before the first attempt. */
export function successRate(getups: number, fails: number): number | null {
  const total = getups + fails;
  return total > 0 ? getups / total : null;
}

export function formatPercent(r: number | null): string {
  return r === null ? '—' : `${Math.round(r * 100)}%`;
}

/** Robot uptime: "42 s", "4 m 12 s", "2 h 03 m". */
export function formatUptime(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} m ${String(s % 60).padStart(2, '0')} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`;
}

/** "12:04:31" from a phone timestamp, without Intl (Hermes-safe, deterministic in tests). */
export function clockTime(at: number, offsetMinutes = new Date(at).getTimezoneOffset()): string {
  const d = new Date(at - offsetMinutes * 60_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}
