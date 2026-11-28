import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { selectionFeedback } from '@/lib/haptics';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';

/** A labelled switch. `pending` dims the knob while the robot has not confirmed yet. */
export function Toggle({
  label,
  hint,
  value,
  onChange,
  disabled,
  pending,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  pending?: boolean;
}) {
  const t = useTheme();
  const [x] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(x, { toValue: value ? 1 : 0, duration: t.motion.base, useNativeDriver: true }).start();
  }, [value, x, t.motion.base]);
  const travel = t.sizes.toggleW - t.sizes.toggleKnob - t.spacing.xs;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled: !!disabled, busy: !!pending }}
      disabled={disabled}
      onPress={() => {
        selectionFeedback();
        onChange(!value);
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.md,
        minHeight: t.sizes.tap,
        opacity: disabled ? t.opacity.disabled : 1,
      }}
    >
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="bodyStrong">{label}</Text>
        {hint ? (
          <Text variant="bodySmall" color="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      <View
        style={{
          width: t.sizes.toggleW,
          height: t.sizes.toggleH,
          borderRadius: t.radii.pill,
          backgroundColor: value ? t.colors.accent : t.colors.surfacePressed,
          borderWidth: t.sizes.line,
          borderColor: value ? t.colors.accent : t.colors.borderStrong,
          justifyContent: 'center',
          paddingHorizontal: t.spacing.xxs,
        }}
      >
        <Animated.View
          style={{
            width: t.sizes.toggleKnob,
            height: t.sizes.toggleKnob,
            borderRadius: t.radii.pill,
            backgroundColor: value ? t.colors.accentInk : t.colors.textMuted,
            opacity: pending ? t.opacity.pulse : 1,
            transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) }],
          }}
        />
      </View>
    </Pressable>
  );
}
