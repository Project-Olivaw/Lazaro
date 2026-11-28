import { useEffect, useState } from 'react';
import { Animated, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToasts } from '@/lib/toast';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';

/** The one toast, at the top, dismissed by a tap or after `toastMs`. */
export function ToastHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const current = useToasts((s) => s.current);
  const dismiss = useToasts((s) => s.dismiss);
  const [fade] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!current) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: t.motion.base, useNativeDriver: true }).start();
    const id = current.id;
    const timer = setTimeout(() => dismiss(id), t.motion.toastMs);
    return () => clearTimeout(timer);
  }, [current, dismiss, fade, t.motion.base, t.motion.toastMs]);

  if (!current) return null;
  const c = t.colors;
  const look = {
    info: { bg: c.surface, border: c.borderStrong, fg: 'text' as const },
    good: { bg: c.goodSoft, border: c.good, fg: 'good' as const },
    warn: { bg: c.warnSoft, border: c.warn, fg: 'warn' as const },
    bad: { bg: c.badSoft, border: c.bad, fg: 'bad' as const },
  }[current.tone];
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: insets.top + t.spacing.sm,
        left: t.spacing.lg,
        right: t.spacing.lg,
        alignItems: 'center',
        opacity: fade,
      }}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={`${current.title}. ${current.body ?? ''}`}
        onPress={() => dismiss(current.id)}
        style={[
          {
            width: '100%',
            maxWidth: t.sizes.formMax,
            padding: t.spacing.md,
            gap: t.spacing.xxs,
            borderRadius: t.radii.control,
            backgroundColor: look.bg,
            borderWidth: t.sizes.line,
            borderColor: look.border,
          },
          t.shadows.float,
        ]}
      >
        <Text variant="bodyStrong" color={look.fg}>
          {current.title}
        </Text>
        {current.body ? (
          <Text variant="bodySmall" color="text">
            {current.body}
          </Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
