import { useState } from 'react';
import { View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { selectionFeedback } from '@/lib/haptics';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';

/** Position ↔ stepped value. */
export function snap(v: number, min: number, max: number, step: number): number {
  const s = Math.round((Math.min(max, Math.max(min, v)) - min) / step) * step + min;
  return Math.min(max, Math.max(min, Number(s.toFixed(6))));
}

/**
 * A horizontal slider on the plain responder system (no gesture library): touch or drag anywhere
 * on the track. Adjustable for screen readers: increment / decrement move one step.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);

  const at = (e: GestureResponderEvent) => {
    if (width <= 0) return;
    const next = snap(min + (e.nativeEvent.locationX / width) * (max - min), min, max, step);
    if (next !== value) {
      selectionFeedback();
      onChange(next);
    }
  };

  const frac = max > min ? (value - min) / (max - min) : 0;
  const thumb = t.sizes.thumb;
  return (
    <View style={{ gap: t.spacing.xs, opacity: disabled ? t.opacity.disabled : 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="label" color="textMuted">
          {label}
        </Text>
        <Text variant="mono" color="text" tabular>
          {format(value)}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: format(value) }}
        accessibilityState={{ disabled: !!disabled }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (disabled) return;
          if (e.nativeEvent.actionName === 'increment') onChange(snap(value + step, min, max, step));
          if (e.nativeEvent.actionName === 'decrement') onChange(snap(value - step, min, max, step));
        }}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={at}
        onResponderMove={at}
        style={{ height: t.sizes.tap, justifyContent: 'center' }}
      >
        <View
          pointerEvents="none"
          style={{ height: t.sizes.track, borderRadius: t.radii.pill, backgroundColor: t.colors.surfacePressed }}
        >
          <View
            style={{
              width: `${frac * 100}%`,
              height: t.sizes.track,
              borderRadius: t.radii.pill,
              backgroundColor: t.colors.accent,
            }}
          />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: Math.min(Math.max(0, frac * width - thumb / 2), Math.max(0, width - thumb)),
            width: thumb,
            height: thumb,
            borderRadius: t.radii.pill,
            backgroundColor: t.colors.surface,
            borderWidth: t.sizes.lineStrong * 2,
            borderColor: t.colors.accent,
          }}
        />
      </View>
    </View>
  );
}
