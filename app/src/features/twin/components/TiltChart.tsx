import { View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { useRobot } from '@/features/robot/store';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';
import { CHART_RANGE_CDEG, HISTORY_MS, chartPath } from '../../robot/logic/history';

/** The last 10 s of pitch: 0° in the middle, ±90° (lying on a side) at the edges. */
export function TiltChart({ width }: { width: number }) {
  const t = useTheme();
  const c = t.colors;
  const history = useRobot((s) => s.history);
  const height = t.sizes.chartHeight;
  const half = height / 2;
  const at = (cdeg: number) => half - (cdeg / CHART_RANGE_CDEG) * half;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Tilt over the last ${HISTORY_MS / 1000} seconds`}
      style={{ gap: t.spacing.xs }}
    >
      <Svg width={width} height={height}>
        {[-4500, 4500].map((v) => (
          <Line
            key={v}
            x1={0}
            x2={width}
            y1={at(v)}
            y2={at(v)}
            stroke={c.twinGrid}
            strokeWidth={t.sizes.line}
            strokeDasharray="4 4"
          />
        ))}
        <Line x1={0} x2={width} y1={half} y2={half} stroke={c.border} strokeWidth={t.sizes.line} />
        <Path
          d={chartPath(history, { width, height })}
          fill="none"
          stroke={c.live}
          strokeWidth={t.sizes.chartStroke}
          strokeLinejoin="round"
        />
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="mono" color="textFaint">
          −{HISTORY_MS / 1000} s
        </Text>
        <Text variant="mono" color="textFaint">
          ±90° · now
        </Text>
      </View>
    </View>
  );
}
