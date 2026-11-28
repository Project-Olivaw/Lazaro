import { View } from 'react-native';

import { LinkBanner } from '@/features/connection/components/LinkBanner';
import { FaultBanner } from '@/features/robot/components/FaultBanner';
import { ModePill } from '@/features/robot/components/ModePill';
import { useLive } from '@/features/robot/hooks';
import { NO_SKILLS, useRobot } from '@/features/robot/store';
import { ControlBar } from '@/features/skills/components/ControlBar';
import { LeanCard, LieDownCard, SimpleSkillCard, WaveCard } from '@/features/skills/components/SkillCards';
import { catalogue, skillAvailability, type CatalogueEntry } from '@/features/skills/logic/catalogue';
import { Card } from '@/ui/Card';
import { Screen, useWideLayout } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';

/** The catalogue: whatever policies this firmware ships (`hello.skills`), each with its controls. */
export default function Skills() {
  const t = useTheme();
  const live = useLive();
  const wide = useWideLayout();
  const skills = useRobot((s) => s.hello?.skills ?? NO_SKILLS);
  const mode = useRobot((s) => s.state?.mode ?? null);
  const availability = skillAvailability(live ? mode : null);
  const entries = catalogue(skills);

  const card = (e: CatalogueEntry) => {
    switch (e.kind) {
      case 'lie_down':
        return <LieDownCard key={e.name} entry={e} availability={availability} />;
      case 'wave':
        return <WaveCard key={e.name} entry={e} availability={availability} />;
      case 'lean':
        return <LeanCard key={e.name} entry={e} availability={availability} />;
      default:
        return <SimpleSkillCard key={e.name} entry={e} availability={availability} />;
    }
  };
  const half = Math.ceil(entries.length / 2);

  return (
    <Screen
      tabbed
      eyebrow={`${entries.length} skills on this firmware`}
      title="Skills"
      action={<ModePill />}
      banner={
        <>
          <LinkBanner />
          <FaultBanner />
        </>
      }
    >
      <ControlBar disabled={!live} />
      {entries.length === 0 ? (
        <Card>
          <Text variant="body" color="textMuted">
            This firmware reports no skills. Export a policy (`uv run lazaro export`) and reflash.
          </Text>
        </Card>
      ) : wide ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.spacing.md }}>{entries.slice(0, half).map(card)}</View>
          <View style={{ flex: 1, gap: t.spacing.md }}>{entries.slice(half).map(card)}</View>
        </View>
      ) : (
        entries.map(card)
      )}
    </Screen>
  );
}
