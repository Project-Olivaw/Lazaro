import { View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './ThemeProvider';

export type PillTone = 'neutral' | 'live' | 'good' | 'warn' | 'bad' | 'accent';

/** A status chip: a dot and a short mono label. */
export function Pill({ label, tone = 'neutral', dot = true }: { label: string; tone?: PillTone; dot?: boolean }) {
  const t = useTheme();
  const c = t.colors;
  const look = {
    neutral: { bg: c.surfaceAlt, fg: c.textMuted, border: c.border },
    live: { bg: c.liveSoft, fg: c.live, border: c.liveSoft },
    good: { bg: c.goodSoft, fg: c.good, border: c.goodSoft },
    warn: { bg: c.warnSoft, fg: c.warn, border: c.warnSoft },
    bad: { bg: c.badSoft, fg: c.bad, border: c.badSoft },
    accent: { bg: c.accentSoft, fg: c.accentText, border: c.accentSoft },
  }[tone];
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: t.spacing.xs,
        paddingHorizontal: t.spacing.sm,
        paddingVertical: t.spacing.xxs,
        borderRadius: t.radii.pill,
        backgroundColor: look.bg,
        borderColor: look.border,
        borderWidth: t.sizes.line,
      }}
    >
      {dot ? (
        <View
          style={{ width: t.sizes.dot, height: t.sizes.dot, borderRadius: t.radii.pill, backgroundColor: look.fg }}
        />
      ) : null}
      <Text variant="eyebrow" style={{ color: look.fg }}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}
