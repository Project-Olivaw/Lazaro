import { Pill } from '@/ui/Pill';
import { modeLabel, modeTone } from '../../skills/logic/catalogue';
import { useRobot } from '../store';

export function ModePill() {
  const mode = useRobot((s) => s.state?.mode ?? null);
  const skill = useRobot((s) => s.state?.skill ?? '');
  if (!mode) return <Pill label="Waiting" tone="neutral" />;
  return <Pill label={modeLabel(mode, skill)} tone={modeTone(mode)} />;
}
