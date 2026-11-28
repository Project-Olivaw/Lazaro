import { useWindowDimensions } from 'react-native';

import { useConnection } from '../connection/store';
import { useTheme } from '@/ui/ThemeProvider';

/** The link is live (commands can go out). Everything else greys the controls. */
export function useLive(): boolean {
  return useConnection((s) => s.state.tag === 'connected');
}

/** Inner width of a full-width card at the current window size (for SVG drawings). */
export function useCardWidth(columns: 1 | 2 = 1): number {
  const { width } = useWindowDimensions();
  const t = useTheme();
  const content = Math.min(width - t.spacing.lg * 2, t.sizes.contentMax);
  const column = columns === 2 ? (content - t.spacing.md) / 2 : content;
  return Math.max(0, Math.floor(column - t.spacing.lg * 2 - t.sizes.line * 2));
}
