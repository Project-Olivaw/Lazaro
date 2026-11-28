import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Eyebrow } from './Text';
import { useTheme } from './ThemeProvider';

export type CardTone = 'plain' | 'live' | 'accent' | 'warn' | 'bad';

/** A panel. `title` is an eyebrow; `right` sits on the same line (a pill, a toggle). */
export function Card({
  children,
  tone = 'plain',
  title,
  right,
  style,
}: {
  children?: ReactNode;
  tone?: CardTone;
  title?: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const c = t.colors;
  const look = {
    plain: { bg: c.surface, border: c.border },
    live: { bg: c.liveSoft, border: c.live },
    accent: { bg: c.accentSoft, border: c.accent },
    warn: { bg: c.warnSoft, border: c.warn },
    bad: { bg: c.badSoft, border: c.bad },
  }[tone];
  return (
    <View
      style={[
        {
          backgroundColor: look.bg,
          borderColor: look.border,
          borderWidth: t.sizes.line,
          borderRadius: t.radii.panel,
          padding: t.spacing.lg,
          gap: t.spacing.md,
        },
        style,
      ]}
    >
      {title || right ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.sm }}
        >
          {title ? <Eyebrow>{title}</Eyebrow> : <View />}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}
