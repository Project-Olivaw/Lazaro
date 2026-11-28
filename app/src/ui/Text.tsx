import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import type { ColorToken, Theme } from './theme';
import { useTheme } from './ThemeProvider';

type Variant = keyof Theme['typography'];

export type TextProps = RNTextProps & {
  variant?: Variant;
  color?: ColorToken;
  align?: TextStyle['textAlign'];
  /** Tabular figures, so live numbers do not jitter as digits change. */
  tabular?: boolean;
};

export function Text({ variant = 'body', color = 'text', align, tabular, style, ...rest }: TextProps) {
  const t = useTheme();
  return (
    <RNText
      {...rest}
      style={[
        t.typography[variant],
        { color: t.colors[color], textAlign: align },
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  );
}

/** Monospaced uppercase kicker above a section ("LIVE · 20 HZ"). */
export function Eyebrow({ children, color = 'textFaint', ...rest }: Omit<TextProps, 'variant'>) {
  return (
    <Text variant="eyebrow" color={color} {...rest}>
      {typeof children === 'string' ? children.toUpperCase() : children}
    </Text>
  );
}
