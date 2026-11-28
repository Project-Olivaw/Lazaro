import { View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';

import { useRobot } from '@/features/robot/store';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';
import { formatDeg } from '../../robot/logic/format';
import { GEOMETRY, VIEW, VIEW_ASPECT, pxPerMm, svgPoints, toScreen, twinPose } from '../logic/geometry';

const GRID_MM = 50;

/**
 * The live side view, drawn from `state` alone: base plate tipped by `pitch_cdeg`, link 1 at
 * `tgt[0]`, the arm at `tgt[1]` relative to it. Ghosted until the first state arrives, and while
 * the link is not live.
 */
export function Twin({ width, stale }: { width: number; stale: boolean }) {
  const t = useTheme();
  const c = t.colors;
  const state = useRobot((s) => s.state);
  const height = Math.round(width / VIEW_ASPECT);
  const vp = { width, height };
  const pose = twinPose(state?.pitch_cdeg ?? 0, state?.tgt ?? [0, 0]);
  const k = pxPerMm(vp);
  const stroke = t.sizes.twinStroke;
  const ground = toScreen({ x: VIEW.minX, z: 0 }, vp).y;
  const ticks: number[] = [];
  for (let x = Math.ceil(VIEW.minX / GRID_MM) * GRID_MM; x <= VIEW.maxX; x += GRID_MM) ticks.push(x);
  const j = (p: { x: number; z: number }) => toScreen(p, vp);
  const j1 = j(pose.j1);
  const j2 = j(pose.j2);
  const tip = j(pose.armTip);
  const desc = state
    ? `Robot side view. Tilt ${formatDeg(state.pitch_cdeg)}, joint 1 ${formatDeg(state.tgt[0])}, joint 2 ${formatDeg(state.tgt[1])}.`
    : 'Robot side view, waiting for state.';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={desc}
      style={{ opacity: stale || !state ? t.opacity.stale : 1 }}
    >
      <Svg width={width} height={height}>
        {ticks.map((x) => {
          const p = toScreen({ x, z: 0 }, vp);
          return (
            <Line
              key={x}
              x1={p.x}
              x2={p.x}
              y1={toScreen({ x, z: VIEW.maxZ }, vp).y}
              y2={ground}
              stroke={c.twinGrid}
              strokeWidth={t.sizes.line}
            />
          );
        })}
        <Line x1={0} x2={width} y1={ground} y2={ground} stroke={c.twinGround} strokeWidth={stroke} />
        <Polygon points={svgPoints(pose.plate, vp)} fill={c.twinBodyFill} stroke={c.twinBody} strokeWidth={stroke} />
        <Polygon points={svgPoints(pose.servo1, vp)} fill={c.twinBodyFill} stroke={c.twinBody} strokeWidth={stroke} />
        <Polygon points={svgPoints(pose.link1, vp)} fill={c.twinBodyFill} stroke={c.twinBody} strokeWidth={stroke} />
        <Polygon points={svgPoints(pose.beam, vp)} fill={c.twinArmFill} stroke={c.twinArm} strokeWidth={stroke} />
        <Circle
          cx={j1.x}
          cy={j1.y}
          r={GEOMETRY.link1.width * 0.22 * k}
          fill={c.surface}
          stroke={c.twinJoint}
          strokeWidth={stroke}
        />
        <Circle
          cx={j2.x}
          cy={j2.y}
          r={t.sizes.twinJointMm * k}
          fill={c.surface}
          stroke={c.twinJoint}
          strokeWidth={stroke}
        />
        <Circle cx={tip.x} cy={tip.y} r={t.sizes.twinJointMm * 0.6 * k} fill={c.twinArm} />
      </Svg>
      {pose.lift > 0.5 ? (
        <Text variant="mono" color="textFaint" style={{ position: 'absolute', right: 0, top: 0 }}>
          propped on the arm
        </Text>
      ) : null}
    </View>
  );
}
