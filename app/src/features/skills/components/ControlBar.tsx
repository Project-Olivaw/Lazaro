import { Power, Stop, Feather } from 'phosphor-react-native';
import { View } from 'react-native';

import { useActionStatus } from '@/features/robot/actionsStore';
import { limp, setAuto, stop, wake } from '@/features/robot/runtime';
import { useRobot } from '@/features/robot/store';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Toggle } from '@/ui/Toggle';
import { useTheme } from '@/ui/ThemeProvider';
import { controlAvailability } from '../logic/catalogue';

/** Wake · Stop · Limp, and Auto get-up — on the Live and Skills screens alike. */
export function ControlBar({ disabled }: { disabled: boolean }) {
  const t = useTheme();
  const mode = useRobot((s) => s.state?.mode ?? null);
  const auto = useRobot((s) => s.state?.auto ?? false);
  const can = controlAvailability(disabled ? null : mode);
  const wakeS = useActionStatus('wake');
  const stopS = useActionStatus('stop');
  const limpS = useActionStatus('limp');
  const autoS = useActionStatus('auto');
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        <Button
          style={{ flex: 1 }}
          label="Wake"
          tone={mode === 'limp' ? 'accent' : 'quiet'}
          status={wakeS}
          disabled={!can.wake}
          accessibilityHint="Powers J1, then J2, to the upright pose"
          icon={
            <Power size={t.sizes.icon} color={mode === 'limp' ? t.colors.accentInk : t.colors.text} weight="bold" />
          }
          onPress={() => void wake()}
        />
        <Button
          style={{ flex: 1 }}
          label="Stop"
          tone="quiet"
          status={stopS}
          disabled={!can.stop}
          accessibilityHint="Stops the skill and holds the current pose"
          icon={<Stop size={t.sizes.icon} color={t.colors.text} weight="fill" />}
          onPress={() => void stop()}
        />
        <Button
          style={{ flex: 1 }}
          label="Limp"
          tone="danger"
          status={limpS}
          disabled={!can.limp}
          accessibilityHint="Cuts servo power. Always works and clears faults"
          icon={<Feather size={t.sizes.icon} color={t.colors.stopInk} weight="bold" />}
          onPress={() => void limp()}
        />
      </View>
      <Toggle
        label="Auto get-up"
        hint="Stand up by itself after a fall (saved on the robot)."
        value={auto}
        pending={autoS === 'pending'}
        disabled={disabled || mode === null}
        onChange={(v) => void setAuto(v)}
      />
    </Card>
  );
}
