import type { ReactNode } from 'react';
import { ActivityIndicator, View, type ViewStyle } from 'react-native';

import { tapFeedback } from '@/lib/haptics';
import { Press } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';

export type ButtonTone = 'accent' | 'quiet' | 'danger' | 'ghost' | 'live';
export type ButtonStatus = 'rest' | 'pending' | 'acked' | 'failed';

/**
 * A button that shows its command's fate: pending (spinner), acked (live border), failed (bad
 * border). The robot's echoed state — not the button — is what the UI treats as the truth.
 */
export function Button({
  label,
  onPress,
  tone = 'accent',
  icon,
  disabled,
  status = 'rest',
  style,
  size = 'md',
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  icon?: ReactNode;
  disabled?: boolean;
  status?: ButtonStatus;
  style?: ViewStyle;
  size?: 'sm' | 'md' | 'lg';
  accessibilityHint?: string;
}) {
  const t = useTheme();
  const c = t.colors;
  const look = {
    accent: { bg: c.accent, fg: c.accentInk, border: c.accent },
    quiet: { bg: c.surfaceAlt, fg: c.text, border: c.border },
    danger: { bg: c.stop, fg: c.stopInk, border: c.stop },
    ghost: { bg: c.transparent, fg: c.text, border: c.transparent },
    live: { bg: c.liveSoft, fg: c.live, border: c.live },
  }[tone];
  const border = status === 'failed' ? c.bad : status === 'acked' ? c.live : look.border;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: status === 'pending' }}
      disabled={disabled}
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: t.spacing.sm,
          minHeight: size === 'lg' ? t.sizes.tapLg : size === 'sm' ? t.sizes.stepper : t.sizes.tap,
          paddingHorizontal: size === 'sm' ? t.spacing.md : t.spacing.lg,
          borderRadius: t.radii.control,
          backgroundColor: look.bg,
          borderWidth: status === 'acked' || status === 'failed' ? t.sizes.lineStrong : t.sizes.line,
          borderColor: border,
          opacity: disabled ? t.opacity.disabled : 1,
        },
        style ?? null,
      ]}
    >
      {status === 'pending' ? <ActivityIndicator size="small" color={look.fg} /> : icon ? <View>{icon}</View> : null}
      <Text variant="button" style={{ color: look.fg }} numberOfLines={1}>
        {label}
      </Text>
    </Press>
  );
}

/** Inline text action ("Try again"), for secondary recoveries under a primary button. */
export function LinkButton({
  label,
  onPress,
  color = 'textMuted',
}: {
  label: string;
  onPress: () => void;
  color?: 'textMuted' | 'accent' | 'live';
}) {
  const t = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ paddingVertical: t.spacing.sm, alignSelf: 'center' }}
      scaleTo={0.99}
    >
      <Text variant="label" color={color} style={{ textDecorationLine: 'underline' }}>
        {label}
      </Text>
    </Press>
  );
}
