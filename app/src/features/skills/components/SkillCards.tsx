import { ArrowFatLineUp, DeviceRotate, HandWaving } from 'phosphor-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useActionStatus } from '@/features/robot/actionsStore';
import { WAVE_AMP_PERMILLE, WAVE_FREQ_MHZ, type Side } from '@/features/robot/logic/commands';
import { lieDown, limp, runSkill, wake, wave } from '@/features/robot/runtime';
import { useSettings } from '@/features/settings/store';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Pill } from '@/ui/Pill';
import { Segmented } from '@/ui/Segmented';
import { Slider } from '@/ui/Slider';
import { Text } from '@/ui/Text';
import { Toggle } from '@/ui/Toggle';
import { useTheme } from '@/ui/ThemeProvider';
import type { Availability, CatalogueEntry } from '../logic/catalogue';
import { TILT_DEFAULTS } from '../logic/tilt';
import { useTiltMode } from '../useTiltMode';

/** The card frame every skill shares: title, experimental chip, blurb, and why it is greyed. */
function SkillFrame({
  entry,
  availability,
  children,
}: {
  entry: CatalogueEntry;
  availability: Availability;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <Card
      title={entry.name}
      right={entry.experimental ? <Pill label="Experimental" tone="warn" dot={false} /> : undefined}
    >
      <View style={{ gap: t.spacing.xxs }}>
        <Text variant="heading">{entry.title}</Text>
        <Text variant="bodySmall" color="textMuted">
          {entry.blurb}
          {entry.experimental ? ' Exported, but below the simulation success bar.' : ''}
        </Text>
      </View>
      {children}
      {availability.ok ? null : <Unavailable availability={availability} />}
    </Card>
  );
}

function Unavailable({ availability }: { availability: Exclude<Availability, { ok: true }> }) {
  const t = useTheme();
  const wakeS = useActionStatus('wake');
  const limpS = useActionStatus('limp');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
      <Text variant="label" color="warn" style={{ flex: 1 }}>
        {availability.reason}
      </Text>
      {availability.fix === 'wake' ? (
        <Button size="sm" label="Wake" status={wakeS} onPress={() => void wake()} />
      ) : availability.fix === 'limp' ? (
        <Button size="sm" tone="danger" label="Limp" status={limpS} onPress={() => void limp()} />
      ) : null}
    </View>
  );
}

export function SimpleSkillCard({ entry, availability }: { entry: CatalogueEntry; availability: Availability }) {
  const t = useTheme();
  const status = useActionStatus(`skill:${entry.name}`);
  return (
    <SkillFrame entry={entry} availability={availability}>
      <Button
        label={entry.kind === 'other' ? `Run ${entry.name}` : entry.title}
        status={status}
        disabled={!availability.ok}
        icon={<ArrowFatLineUp size={t.sizes.icon} color={t.colors.accentInk} weight="bold" />}
        onPress={() => void runSkill(entry.name)}
      />
    </SkillFrame>
  );
}

export function LieDownCard({ entry, availability }: { entry: CatalogueEntry; availability: Availability }) {
  const [side, setSide] = useState<Side>(1);
  const status = useActionStatus('skill:lie_down');
  return (
    <SkillFrame entry={entry} availability={availability}>
      <Segmented
        label="Side"
        value={side}
        onChange={setSide}
        options={[
          { value: -1, label: '← Left (−x)' },
          { value: 1, label: 'Right (+x) →' },
        ]}
      />
      <Button
        label={`Lie down ${side > 0 ? 'right' : 'left'}`}
        status={status}
        disabled={!availability.ok}
        onPress={() => void lieDown(side)}
      />
    </SkillFrame>
  );
}

export function WaveCard({ entry, availability }: { entry: CatalogueEntry; availability: Availability }) {
  const t = useTheme();
  const [freq, setFreq] = useState<number>(WAVE_FREQ_MHZ.default);
  const [amp, setAmp] = useState<number>(WAVE_AMP_PERMILLE.default);
  const status = useActionStatus('skill:wave');
  return (
    <SkillFrame entry={entry} availability={availability}>
      <Slider
        label="Frequency"
        value={freq}
        min={WAVE_FREQ_MHZ.min}
        max={WAVE_FREQ_MHZ.max}
        step={WAVE_FREQ_MHZ.step}
        format={(v) => `${(v / 1000).toFixed(2)} Hz`}
        onChange={setFreq}
      />
      <Slider
        label="Amplitude"
        value={amp}
        min={WAVE_AMP_PERMILLE.min}
        max={WAVE_AMP_PERMILLE.max}
        step={WAVE_AMP_PERMILLE.step}
        format={(v) => `${Math.round(v / 10)}%`}
        onChange={setAmp}
      />
      <Button
        label="Wave"
        status={status}
        disabled={!availability.ok}
        icon={<HandWaving size={t.sizes.icon} color={t.colors.accentInk} weight="bold" />}
        onPress={() => void wave(freq, amp)}
      />
    </SkillFrame>
  );
}

export function LeanCard({ entry, availability }: { entry: CatalogueEntry; availability: Availability }) {
  const t = useTheme();
  const tilt = useTiltMode();
  const invert = useSettings((s) => s.prefs.tiltInvert);
  const setPref = useSettings((s) => s.setPref);
  const frac = tilt.reading.target / 1000;
  return (
    <SkillFrame entry={entry} availability={tilt.active ? { ok: true } : availability}>
      <View
        accessible
        accessibilityLabel={`Phone roll ${tilt.reading.rollDeg.toFixed(0)} degrees, lean target ${tilt.reading.target} per mille`}
        style={{ gap: t.spacing.sm, opacity: tilt.active ? 1 : t.opacity.disabled }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="mono" color="textMuted">
            roll {tilt.reading.rollDeg >= 0 ? '+' : '−'}
            {Math.abs(tilt.reading.rollDeg).toFixed(1)}°
          </Text>
          <Text variant="mono" color="live" tabular>
            target {tilt.reading.target} ‰
          </Text>
        </View>
        <View
          style={{ height: t.sizes.track * 2, borderRadius: t.radii.pill, backgroundColor: t.colors.surfacePressed }}
        >
          <View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: frac >= 0 ? '50%' : `${50 + frac * 50}%`,
              width: `${Math.abs(frac) * 50}%`,
              borderRadius: t.radii.pill,
              backgroundColor: t.colors.live,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: '50%',
              top: -t.spacing.xxs,
              bottom: -t.spacing.xxs,
              width: t.sizes.line,
              backgroundColor: t.colors.textFaint,
            }}
          />
        </View>
        <Text variant="bodySmall" color="textFaint">
          Roll the phone like a steering wheel: {TILT_DEFAULTS.fullScaleDeg}° of roll asks for a{' '}
          {TILT_DEFAULTS.fullScaleDeg}° lean. ±{TILT_DEFAULTS.deadbandDeg}° around level does nothing. Sent at{' '}
          {TILT_DEFAULTS.sendHz} Hz.
        </Text>
      </View>
      <Toggle
        label="Invert"
        hint="If the robot leans the opposite way to your phone."
        value={invert}
        onChange={(v) => setPref('tiltInvert', v)}
      />
      {tilt.active ? (
        <Button label="Stop tilt mode" tone="danger" onPress={tilt.end} />
      ) : (
        <Button
          label="Start tilt mode"
          status={tilt.starting ? 'pending' : 'rest'}
          disabled={!availability.ok || tilt.starting}
          icon={<DeviceRotate size={t.sizes.icon} color={t.colors.accentInk} weight="bold" />}
          onPress={() => void tilt.start()}
        />
      )}
    </SkillFrame>
  );
}
