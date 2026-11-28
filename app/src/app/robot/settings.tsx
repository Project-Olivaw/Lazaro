import { Crosshair, FloppyDisk, PlugsConnected, WifiHigh } from 'phosphor-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { LinkBanner } from '@/features/connection/components/LinkBanner';
import { disconnect } from '@/features/connection/controller';
import { useActionStatus } from '@/features/robot/actionsStore';
import { useLive } from '@/features/robot/hooks';
import { TRIM_US, wifiFormError } from '@/features/robot/logic/commands';
import { MDNS_HOST, PROTOCOL_VERSION, SIM_BOARD } from '@/features/robot/logic/types';
import { calibLevel, calibSave, sendWifi, setTrim } from '@/features/robot/runtime';
import { useRobot } from '@/features/robot/store';
import { useSettings } from '@/features/settings/store';
import { toast } from '@/lib/toast';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Pill } from '@/ui/Pill';
import { Screen, useWideLayout } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { THEME_MODES, useTheme, type ThemeMode } from '@/ui/ThemeProvider';
import { Toggle } from '@/ui/Toggle';

const signedUs = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} µs`;

/** Robot-side settings (Wi-Fi, calibration) over the wire, phone-side preferences, and the robot's identity. */
export default function Settings() {
  const t = useTheme();
  const wide = useWideLayout();
  const left = (
    <>
      <WifiCard />
      <CalibrationCard />
    </>
  );
  const right = (
    <>
      <RobotInfo />
      <AppPrefs />
      <Button tone="quiet" label="Disconnect" onPress={disconnect} />
    </>
  );
  return (
    <Screen tabbed eyebrow="Settings" title="Robot and app" banner={<LinkBanner />}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.spacing.md }}>{left}</View>
          <View style={{ flex: 1, gap: t.spacing.md }}>{right}</View>
        </View>
      ) : (
        <>
          {left}
          {right}
        </>
      )}
    </Screen>
  );
}

function WifiCard() {
  const t = useTheme();
  const live = useLive();
  const status = useActionStatus('wifi');
  const [ssid, setSsid] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const e = wifiFormError(ssid, pass);
    setError(e);
    if (e) return;
    const r = await sendWifi(ssid.trim(), pass);
    if (r.ok) {
      setPass('');
      toast({
        tone: 'good',
        title: `Joining ${ssid.trim()}`,
        body: `Saved on the robot. On that network it answers at ${MDNS_HOST}; its own Wi-Fi stays up too.`,
      });
    }
  };
  return (
    <Card title="Home Wi-Fi">
      <Text variant="bodySmall" color="textMuted">
        The robot joins this network and remembers it. Its own access point keeps running, so you can always come back
        through it.
      </Text>
      <TextField label="Network name (SSID)" value={ssid} onChangeText={setSsid} placeholder="Casa 5G" />
      <TextField
        label="Password"
        value={pass}
        onChangeText={setPass}
        secureTextEntry
        placeholder="8–63 characters, empty for open"
        error={error}
        returnKeyType="send"
        onSubmitEditing={() => void submit()}
      />
      <Button
        label="Send to the robot"
        status={status}
        disabled={!live || !ssid.trim()}
        icon={<WifiHigh size={t.sizes.icon} color={t.colors.accentInk} weight="bold" />}
        onPress={() => void submit()}
      />
    </Card>
  );
}

function CalibrationCard() {
  const t = useTheme();
  const live = useLive();
  const mode = useRobot((s) => s.state?.mode ?? null);
  const trims = useRobot((s) => s.trims);
  const levelS = useActionStatus('calib:level');
  const saveS = useActionStatus('calib:save');
  const calibrating = mode === 'calibrating';
  const step = (j: 0 | 1) => (dir: 1 | -1) => void setTrim(j, trims[j] + dir * TRIM_US.step);
  return (
    <Card title="Calibration" right={calibrating ? <Pill label="Keep still" tone="warn" /> : undefined}>
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="heading">Level</Text>
        <Text variant="bodySmall" color="textMuted">
          Place Lázaro flat on the table, upright, and keep it completely still for 2 seconds. The robot rejects the
          calibration if it moves or is not level.
        </Text>
      </View>
      <Button
        label={calibrating ? 'Calibrating — hands off' : 'Calibrate level'}
        status={calibrating ? 'pending' : levelS}
        disabled={!live || calibrating}
        icon={<Crosshair size={t.sizes.icon} color={t.colors.accentInk} weight="bold" />}
        onPress={() => void calibLevel()}
      />
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="heading">Servo trims</Text>
        <Text variant="bodySmall" color="textMuted">
          Fine-tune each servo&apos;s zero (±{TRIM_US.max} µs). Applied at once; the robot does not report trims back,
          so these start at 0 each connection.
        </Text>
      </View>
      {([0, 1] as const).map((j) => (
        <Stepper
          key={j}
          label={j === 0 ? 'J1 (base servo)' : 'J2 (arm servo)'}
          value={trims[j]}
          format={signedUs}
          onStep={step(j)}
          canDec={trims[j] > TRIM_US.min}
          canInc={trims[j] < TRIM_US.max}
          disabled={!live}
        />
      ))}
      <Button
        tone="quiet"
        label="Save calibration"
        status={saveS}
        disabled={!live}
        icon={<FloppyDisk size={t.sizes.icon} color={t.colors.text} />}
        onPress={() => void calibSave()}
      />
    </Card>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.spacing.md }}>
      <Text variant="label" color="textMuted">
        {k}
      </Text>
      <Text variant="mono" color="text" style={{ flexShrink: 1 }} numberOfLines={1}>
        {v}
      </Text>
    </View>
  );
}

function RobotInfo() {
  const hello = useRobot((s) => s.hello);
  const host = useRobot((s) => s.host);
  const reset = useRobot((s) => s.state?.reset);
  const t = useTheme();
  return (
    <Card
      title="This robot"
      right={hello?.board === SIM_BOARD ? <Pill label="Simulator" tone="accent" dot={false} /> : undefined}
    >
      <View style={{ gap: t.spacing.sm }}>
        <Row k="Name" v={hello?.name ?? '—'} />
        <Row k="Address" v={host ?? '—'} />
        <Row k="Firmware" v={hello?.fw ?? '—'} />
        <Row k="Board" v={hello?.board ?? '—'} />
        <Row k="IMU" v={hello?.imu ?? '—'} />
        <Row k="Protocol" v={hello ? `v${hello.v} (app v${PROTOCOL_VERSION})` : '—'} />
        <Row k="Skills" v={hello ? String(hello.skills.length) : '—'} />
        <Row k="Last reset" v={reset ?? '—'} />
      </View>
    </Card>
  );
}

function AppPrefs() {
  const t = useTheme();
  const prefs = useSettings((s) => s.prefs);
  const setPref = useSettings((s) => s.setPref);
  const labels: Record<ThemeMode, string> = { system: 'System', dark: 'Dark', light: 'Light' };
  return (
    <Card title="This phone">
      <Segmented
        label="Appearance"
        value={prefs.themeMode}
        onChange={(v) => setPref('themeMode', v)}
        options={THEME_MODES.map((m) => ({ value: m, label: labels[m] }))}
      />
      <Toggle label="Haptics" value={prefs.haptics} onChange={(v) => setPref('haptics', v)} />
      <View style={{ flexDirection: 'row', gap: t.spacing.sm, alignItems: 'center' }}>
        <PlugsConnected size={t.sizes.icon} color={t.colors.textFaint} />
        <Text variant="bodySmall" color="textFaint" style={{ flex: 1 }}>
          No accounts, no analytics: the app talks only to your robot.
        </Text>
      </View>
    </Card>
  );
}
