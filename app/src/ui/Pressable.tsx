import { useState, type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from './ThemeProvider';

/**
 * The kit's one press primitive: a short damped scale (RN Animated, native driver) instead of the
 * platform's opacity flash.
 */
export function Press({
  children,
  style,
  scaleTo,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}) {
  const t = useTheme();
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) =>
    Animated.timing(scale, { toValue: v, duration: t.motion.fast, useNativeDriver: true }).start();
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        to(scaleTo ?? t.motion.pressScale);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        rest.onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
