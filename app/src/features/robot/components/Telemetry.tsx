import { View } from 'react-native';

import { StatTile } from '@/ui/StatTile';
import { useTheme } from '@/ui/ThemeProvider';
import { formatDeg, formatRssi, formatUptime, rssiBars } from '../logic/format';
import { useRobot } from '../store';

/** The live numbers under the twin. */
export function Telemetry() {
  const t = useTheme();
  const s = useRobot((r) => r.state);
  const rtt = useRobot((r) => r.rttMs);
  const bars = s ? rssiBars(s.rssi) : 0;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
      <StatTile label="Tilt" value={s ? formatDeg(s.pitch_cdeg) : '—'} color="live" />
      <StatTile label="J1" value={s ? formatDeg(s.tgt[0], 0) : '—'} />
      <StatTile label="J2" value={s ? formatDeg(s.tgt[1], 0) : '—'} />
      <StatTile label="Tick" value={s ? `${s.infer_us} µs` : '—'} caption="infer_us" />
      <StatTile
        label="RSSI"
        value={s ? formatRssi(s.rssi) : '—'}
        caption={s ? (bars ? '▮'.repeat(bars) + '▯'.repeat(4 - bars) : 'robot’s own Wi-Fi') : undefined}
      />
      <StatTile
        label="Ping"
        value={rtt === null ? '—' : `${rtt} ms`}
        caption={s ? `up ${formatUptime(s.ms)}` : undefined}
      />
    </View>
  );
}
