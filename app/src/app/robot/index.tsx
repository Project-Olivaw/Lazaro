import { View } from 'react-native';

import { LinkBanner } from '@/features/connection/components/LinkBanner';
import { FaultBanner } from '@/features/robot/components/FaultBanner';
import { ModePill } from '@/features/robot/components/ModePill';
import { SimControls } from '@/features/robot/components/SimControls';
import { Telemetry } from '@/features/robot/components/Telemetry';
import { useCardWidth, useLive } from '@/features/robot/hooks';
import { formatDeg } from '@/features/robot/logic/format';
import { useRobot } from '@/features/robot/store';
import { ControlBar } from '@/features/skills/components/ControlBar';
import { TiltChart } from '@/features/twin/components/TiltChart';
import { Twin } from '@/features/twin/components/Twin';
import { Card } from '@/ui/Card';
import { Screen, useWideLayout } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';

/** Live: the digital twin, the tilt trace, the numbers, and the always-there controls. */
export default function Live() {
  const t = useTheme();
  const live = useLive();
  const wide = useWideLayout();
  const width = useCardWidth(wide ? 2 : 1);
  const hello = useRobot((s) => s.hello);
  const host = useRobot((s) => s.host);
  const pitch = useRobot((s) => s.state?.pitch_cdeg);

  const twin = (
    <Card title="Side view" right={<ModePill />}>
      <Twin width={width} stale={!live} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="mono" color="textFaint">
          −x
        </Text>
        <Text variant="numeral" color="live" tabular>
          {pitch === undefined ? '—' : formatDeg(pitch)}
        </Text>
        <Text variant="mono" color="textFaint">
          +x
        </Text>
      </View>
    </Card>
  );
  const chart = (
    <Card title="Tilt · last 10 s">
      <TiltChart width={width} />
    </Card>
  );
  const imuMissing =
    hello?.imu === 'none' ? (
      <Card tone="warn" title="No IMU">
        <Text variant="bodySmall" color="text">
          The IMU did not answer at boot. The twin cannot tilt and the robot will refuse skills (unavailable).
        </Text>
      </Card>
    ) : null;

  return (
    <Screen
      tabbed
      eyebrow={hello ? `${hello.name} · ${host ?? ''}` : 'Live'}
      title="Live"
      banner={
        <>
          <LinkBanner />
          <FaultBanner />
          {imuMissing}
        </>
      }
    >
      {wide ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.spacing.md }}>
            {twin}
            {chart}
          </View>
          <View style={{ flex: 1, gap: t.spacing.md }}>
            <ControlBar disabled={!live} />
            <Telemetry />
            <SimControls disabled={!live} />
          </View>
        </View>
      ) : (
        <>
          {twin}
          <ControlBar disabled={!live} />
          {chart}
          <Telemetry />
          <SimControls disabled={!live} />
        </>
      )}
    </Screen>
  );
}
