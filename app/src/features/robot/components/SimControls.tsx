import { ArrowCounterClockwise, ArrowLeft, ArrowRight } from 'phosphor-react-native';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Pill } from '@/ui/Pill';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';
import { useActionStatus } from '../actionsStore';
import { SIM_BOARD } from '../logic/types';
import { simctl } from '../runtime';
import { useRobot } from '../store';

/** Only on `lazaro sim-server` (`hello.board === "MuJoCo SITL"`): knock it over, or reset. */
export function SimControls({ disabled }: { disabled: boolean }) {
  const t = useTheme();
  const board = useRobot((s) => s.hello?.board);
  const left = useActionStatus('sim:push-');
  const right = useActionStatus('sim:push+');
  const reset = useActionStatus('sim:reset');
  if (board !== SIM_BOARD) return null;
  return (
    <Card title="Simulator" right={<Pill label="MuJoCo SITL" tone="accent" dot={false} />}>
      <Text variant="bodySmall" color="textMuted">
        A push on the simulated robot, to watch it get up. Reset stands it back up and re-wakes it.
      </Text>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        <Button
          style={{ flex: 1 }}
          tone="quiet"
          label="Knock left"
          status={left}
          disabled={disabled}
          icon={<ArrowLeft size={t.sizes.icon} color={t.colors.text} weight="bold" />}
          onPress={() => simctl('push', -1)}
        />
        <Button
          style={{ flex: 1 }}
          tone="quiet"
          label="Knock right"
          status={right}
          disabled={disabled}
          icon={<ArrowRight size={t.sizes.icon} color={t.colors.text} weight="bold" />}
          onPress={() => simctl('push', 1)}
        />
      </View>
      <Button
        tone="ghost"
        label="Reset simulation"
        status={reset}
        disabled={disabled}
        icon={<ArrowCounterClockwise size={t.sizes.icon} color={t.colors.text} />}
        onPress={() => simctl('reset')}
      />
    </Card>
  );
}
