import { ArrowCounterClockwise, Timer, Trophy } from 'phosphor-react-native';
import { Alert, View } from 'react-native';

import { LinkBanner } from '@/features/connection/components/LinkBanner';
import { useActionStatus } from '@/features/robot/actionsStore';
import { useLive } from '@/features/robot/hooks';
import { describeEvent, formatSeconds, type Tone } from '@/features/robot/logic/events';
import { clockTime, formatPercent, formatUptime, successRate } from '@/features/robot/logic/format';
import { statsReset } from '@/features/robot/runtime';
import { NO_SKILLS, useRobot } from '@/features/robot/store';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen, useWideLayout } from '@/ui/Screen';
import { StatTile } from '@/ui/StatTile';
import type { ColorToken } from '@/ui/theme';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';

const TONE_COLOR: Record<Tone, ColorToken> = {
  neutral: 'textMuted',
  live: 'live',
  good: 'good',
  warn: 'warn',
  bad: 'bad',
};

/** The scoreboard: falls, get-ups, the stopwatch, and the story of the last few minutes. */
export default function Stats() {
  const t = useTheme();
  const live = useLive();
  const wide = useWideLayout();
  const s = useRobot((r) => r.state);
  const events = useRobot((r) => r.events);
  const skills = useRobot((r) => r.hello?.skills ?? NO_SKILLS);
  const resetS = useActionStatus('stats_reset');

  const confirmReset = () =>
    Alert.alert('Reset the counters?', 'Falls, get-ups, fails and the get-up times go back to zero on the robot.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => void statsReset() },
    ]);

  const stopwatch = (
    <Card title="Get-up stopwatch">
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        <View style={{ flex: 1, gap: t.spacing.xs }}>
          <View style={{ flexDirection: 'row', gap: t.spacing.xs, alignItems: 'center' }}>
            <Timer size={t.sizes.icon} color={t.colors.live} />
            <Text variant="label" color="textMuted">
              Last
            </Text>
          </View>
          <Text variant="stopwatch" color="live" tabular adjustsFontSizeToFit numberOfLines={1}>
            {s ? formatSeconds(s.last_ms) : '—'}
          </Text>
        </View>
        <View style={{ flex: 1, gap: t.spacing.xs }}>
          <View style={{ flexDirection: 'row', gap: t.spacing.xs, alignItems: 'center' }}>
            <Trophy size={t.sizes.icon} color={t.colors.good} />
            <Text variant="label" color="textMuted">
              Best
            </Text>
          </View>
          <Text variant="stopwatch" color="good" tabular adjustsFontSizeToFit numberOfLines={1}>
            {s ? formatSeconds(s.best_ms) : '—'}
          </Text>
        </View>
      </View>
      <Text variant="bodySmall" color="textFaint">
        From lying on its side to standing still, timed on the robot.
      </Text>
    </Card>
  );

  const counters = (
    <Card title={s ? `Since boot or reset · up ${formatUptime(s.ms)}` : 'Counters'}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
        <StatTile label="Falls" value={s ? String(s.falls) : '—'} color="warn" />
        <StatTile label="Get-ups" value={s ? String(s.getups) : '—'} color="good" />
        <StatTile label="Fails" value={s ? String(s.fails) : '—'} color="bad" />
        <StatTile label="Success" value={s ? formatPercent(successRate(s.getups, s.fails)) : '—'} />
      </View>
      <Button
        tone="quiet"
        label="Reset counters"
        status={resetS}
        disabled={!live}
        icon={<ArrowCounterClockwise size={t.sizes.icon} color={t.colors.text} />}
        onPress={confirmReset}
      />
    </Card>
  );

  const log = (
    <Card title="Recent events">
      {events.length === 0 ? (
        <Text variant="bodySmall" color="textMuted">
          Nothing yet. Falls, get-ups, failed attempts, finished skills and calibrations appear here.
        </Text>
      ) : (
        events.slice(0, 30).map((e) => {
          const d = describeEvent(e, skills);
          return (
            <View
              key={e.id}
              accessible
              accessibilityLabel={`${d.title}. ${d.detail}`}
              style={{
                flexDirection: 'row',
                gap: t.spacing.md,
                paddingVertical: t.spacing.xs,
                borderBottomWidth: t.sizes.line,
                borderBottomColor: t.colors.hairline,
              }}
            >
              <Text variant="mono" color="textFaint">
                {clockTime(e.at)}
              </Text>
              <View style={{ flex: 1, gap: t.spacing.xxs }}>
                <Text variant="bodyStrong" color={TONE_COLOR[d.tone]}>
                  {d.title}
                </Text>
                <Text variant="bodySmall" color="textMuted">
                  {d.detail}
                </Text>
              </View>
            </View>
          );
        })
      )}
    </Card>
  );

  return (
    <Screen tabbed eyebrow="Stats" title="Falls and get-ups" banner={<LinkBanner />}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.spacing.md }}>
            {stopwatch}
            {counters}
          </View>
          <View style={{ flex: 1 }}>{log}</View>
        </View>
      ) : (
        <>
          {stopwatch}
          {counters}
          {log}
        </>
      )}
    </Screen>
  );
}
