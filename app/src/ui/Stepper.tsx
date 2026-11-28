import { Minus, Plus } from 'phosphor-react-native';
import { View } from 'react-native';

import { tapFeedback } from '@/lib/haptics';
import { Press } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';

/** − value + with a label; steps are clamped by the caller's `onChange`. */
export function Stepper({
  label,
  value,
  format,
  onStep,
  canDec,
  canInc,
  disabled,
}: {
  label: string;
  value: number;
  format: (v: number) => string;
  onStep: (direction: 1 | -1) => void;
  canDec: boolean;
  canInc: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const btn = (dir: 1 | -1, enabled: boolean) => (
    <Press
      accessibilityRole="button"
      accessibilityLabel={`${dir > 0 ? 'Increase' : 'Decrease'} ${label}`}
      disabled={disabled || !enabled}
      onPress={() => {
        tapFeedback();
        onStep(dir);
      }}
      style={{
        width: t.sizes.stepper,
        height: t.sizes.stepper,
        borderRadius: t.radii.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: t.colors.surfaceAlt,
        borderWidth: t.sizes.line,
        borderColor: t.colors.border,
        opacity: disabled || !enabled ? t.opacity.disabled : 1,
      }}
    >
      {dir > 0 ? (
        <Plus size={t.sizes.icon} color={t.colors.text} weight="bold" />
      ) : (
        <Minus size={t.sizes.icon} color={t.colors.text} weight="bold" />
      )}
    </Press>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
      <Text variant="bodyStrong" style={{ flex: 1 }}>
        {label}
      </Text>
      {btn(-1, canDec)}
      <Text variant="numeral" tabular align="center" style={{ minWidth: t.sizes.tapLg * 1.6 }}>
        {format(value)}
      </Text>
      {btn(1, canInc)}
    </View>
  );
}
