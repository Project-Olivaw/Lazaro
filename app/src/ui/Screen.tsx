import type { ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Eyebrow, Text } from './Text';
import { useTheme } from './ThemeProvider';

/**
 * Page shell: safe areas, header (eyebrow + title + action), optional banner and pinned footer.
 * Content is centred and capped at `contentMax` so tablets and landscape never stretch a form
 * across the whole glass; `useWideLayout()` tells a screen when to go two-column.
 */
export function Screen({
  children,
  eyebrow,
  title,
  subtitle,
  action,
  banner,
  footer,
  scroll = true,
  style,
  tabbed,
}: {
  children: ReactNode;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  banner?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  style?: ViewStyle;
  /** Inside the tab navigator: the tab bar owns the bottom inset. */
  tabbed?: boolean;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = tabbed ? 0 : insets.bottom;
  const header =
    eyebrow || title || action ? (
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.md, marginBottom: t.spacing.xs }}>
        <View style={{ flex: 1, gap: t.spacing.xs }}>
          {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
          {title ? <Text variant="title">{title}</Text> : null}
          {subtitle ? (
            <Text variant="body" color="textMuted">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {action}
      </View>
    ) : null;
  const inner: ViewStyle = {
    width: '100%',
    maxWidth: t.sizes.contentMax,
    alignSelf: 'center',
    gap: t.spacing.md,
  };
  const pad = {
    paddingHorizontal: Math.max(t.spacing.lg, insets.left, insets.right),
    paddingTop: insets.top + t.spacing.md,
  };
  return (
    <View style={[{ flex: 1, backgroundColor: t.colors.bg }, style]}>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[pad, { paddingBottom: (footer ? t.spacing.lg : bottom) + t.spacing.xl }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={inner}>
            {header}
            {banner}
            {children}
          </View>
        </ScrollView>
      ) : (
        <View style={[pad, { flex: 1, paddingBottom: footer ? 0 : bottom + t.spacing.md }]}>
          <View style={[inner, { flex: 1 }]}>
            {header}
            {banner}
            {children}
          </View>
        </View>
      )}
      {footer ? (
        <View
          style={{
            paddingHorizontal: t.spacing.lg,
            paddingTop: t.spacing.sm,
            paddingBottom: bottom + t.spacing.md,
            gap: t.spacing.sm,
            width: '100%',
            maxWidth: t.sizes.contentMax,
            alignSelf: 'center',
          }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/** Two columns once the window is wide enough (landscape phones, tablets, foldables). */
export function useWideLayout(): boolean {
  const { width } = useWindowDimensions();
  const t = useTheme();
  return width >= t.sizes.wideBreakpoint;
}
