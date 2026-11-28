import { View } from 'react-native';

import type { ColorToken } from './theme';
import { Eyebrow, Text } from './Text';
import { useTheme } from './ThemeProvider';

/** One number with its name: "FALLS 3". */
export function StatTile({
  label,
  value,
  color = 'text',
  big,
  caption,
}: {
  label: string;
  value: string;
  color?: ColorToken;
  big?: boolean;
  caption?: string;
}) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${caption ? `, ${caption}` : ''}`}
      style={{
        flex: 1,
        minWidth: t.sizes.tapLg * 2,
        padding: t.spacing.md,
        gap: t.spacing.xxs,
        borderRadius: t.radii.control,
        backgroundColor: t.colors.surfaceAlt,
        borderWidth: t.sizes.line,
        borderColor: t.colors.border,
      }}
    >
      <Eyebrow>{label}</Eyebrow>
      <Text variant={big ? 'stopwatch' : 'numeral'} color={color} tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {caption ? (
        <Text variant="bodySmall" color="textFaint">
          {caption}
        </Text>
      ) : null}
    </View>
  );
}
