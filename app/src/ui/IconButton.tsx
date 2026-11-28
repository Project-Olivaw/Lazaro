import type { ReactNode } from 'react';

import { tapFeedback } from '@/lib/haptics';
import { Press } from './Pressable';
import { useTheme } from './ThemeProvider';

export function IconButton({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={{
        width: t.sizes.tap,
        height: t.sizes.tap,
        borderRadius: t.radii.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: t.colors.surface,
        borderWidth: t.sizes.line,
        borderColor: t.colors.border,
        opacity: disabled ? t.opacity.disabled : 1,
      }}
    >
      {icon}
    </Press>
  );
}
