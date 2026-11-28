import { Lightning, Warning } from 'phosphor-react-native';
import { View } from 'react-native';

import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';
import { faultInfo } from '../logic/events';
import { useRobot } from '../store';

/** The robot's `fault`, explained. Brown-out gets the plain version: USB can't feed the servos. */
export function FaultBanner() {
  const t = useTheme();
  const fault = useRobot((s) => s.state?.fault ?? 'none');
  const info = faultInfo(fault);
  if (!info) return null;
  const Icon = fault === 'brownout' ? Lightning : Warning;
  return (
    <Card tone="bad">
      <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: t.spacing.md }}>
        <Icon size={t.sizes.iconLg} color={t.colors.bad} weight="bold" />
        <View style={{ flex: 1, gap: t.spacing.xxs }}>
          <Text variant="heading" color="bad">
            {info.title} — {info.short}
          </Text>
          <Text variant="bodySmall" color="text">
            {info.body}
          </Text>
        </View>
      </View>
    </Card>
  );
}
