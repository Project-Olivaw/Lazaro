import { TextInput, View, type TextInputProps } from 'react-native';

import { Text } from './Text';
import { useTheme } from './ThemeProvider';

export function TextField({
  label,
  error,
  ...rest
}: Omit<TextInputProps, 'style' | 'placeholderTextColor'> & { label: string; error?: string | null }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.xs }}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
        style={[
          t.typography.input,
          {
            color: t.colors.text,
            minHeight: t.sizes.tap,
            paddingHorizontal: t.spacing.md,
            borderRadius: t.radii.control,
            backgroundColor: t.colors.surfaceAlt,
            borderWidth: t.sizes.line,
            borderColor: error ? t.colors.bad : t.colors.border,
          },
        ]}
      />
      {error ? (
        <Text variant="bodySmall" color="bad">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
