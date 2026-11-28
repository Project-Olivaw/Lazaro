import { View } from 'react-native';

import { selectionFeedback } from '@/lib/haptics';
import { Press } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  label: string;
}) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        padding: t.spacing.xxs,
        gap: t.spacing.xxs,
        borderRadius: t.radii.control,
        backgroundColor: t.colors.surfaceAlt,
        borderWidth: t.sizes.line,
        borderColor: t.colors.border,
        opacity: disabled ? t.opacity.disabled : 1,
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => {
              if (on) return;
              selectionFeedback();
              onChange(o.value);
            }}
            style={{
              flex: 1,
              minHeight: t.sizes.stepper,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: t.radii.control - t.spacing.xxs,
              backgroundColor: on ? t.colors.accentSoft : t.colors.transparent,
            }}
          >
            <Text variant="label" color={on ? 'accentText' : 'textMuted'}>
              {o.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}
