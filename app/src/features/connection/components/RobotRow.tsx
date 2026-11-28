import { CaretRight } from 'phosphor-react-native';
import { View } from 'react-native';

import { Press } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';

/** One connectable robot: name, address and a short detail (firmware, "found just now"…). */
export function RobotRow({
  name,
  host,
  detail,
  onPress,
  onLongPress,
}: {
  name: string;
  host: string;
  detail?: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const t = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={`Connect to ${name} at ${host}`}
      accessibilityHint={onLongPress ? 'Long press to forget' : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.md,
        minHeight: t.sizes.tapLg,
        paddingHorizontal: t.spacing.lg,
        paddingVertical: t.spacing.md,
        borderRadius: t.radii.control,
        backgroundColor: t.colors.surface,
        borderWidth: t.sizes.line,
        borderColor: t.colors.border,
      }}
    >
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="bodyStrong">{name}</Text>
        <Text variant="mono" color="textMuted">
          {host}
          {detail ? ` · ${detail}` : ''}
        </Text>
      </View>
      <CaretRight size={t.sizes.icon} color={t.colors.textFaint} />
    </Press>
  );
}
