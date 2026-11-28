import { WifiSlash } from 'phosphor-react-native';
import { View } from 'react-native';

import { LinkButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';
import { retryNow } from '../controller';
import { useConnection } from '../store';

/** Lost / reconnecting, drawn in place over the robot screens (they stay up, greyed). */
export function LinkBanner() {
  const t = useTheme();
  const s = useConnection((c) => c.state);
  if (s.tag !== 'lost' && s.tag !== 'reconnecting') return null;
  const reason =
    s.tag === 'lost'
      ? s.reason === 'stale'
        ? 'The robot went quiet.'
        : s.reason === 'failures'
          ? 'Commands stopped getting answers.'
          : 'The connection closed.'
      : `Trying ${s.target.host} again (attempt ${s.attempt})…`;
  return (
    <Card tone="warn">
      <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' }}>
        <WifiSlash size={t.sizes.iconLg} color={t.colors.warn} weight="bold" />
        <View style={{ flex: 1, gap: t.spacing.xxs }}>
          <Text variant="heading" color="warn">
            {s.tag === 'lost' ? 'Link lost' : 'Reconnecting'}
          </Text>
          <Text variant="bodySmall" color="text">
            {reason} Showing the last known state.
          </Text>
        </View>
        {s.tag === 'lost' ? <LinkButton label="Retry now" color="accent" onPress={retryNow} /> : null}
      </View>
    </Card>
  );
}
