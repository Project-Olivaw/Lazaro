import { Broadcast, MagnifyingGlass, WifiHigh } from 'phosphor-react-native';
import { Alert, View } from 'react-native';

import { useBrowse } from '@/features/discovery/browse';
import { useDiscovery } from '@/features/discovery/store';
import { ManualEntry } from '@/features/connection/components/ManualEntry';
import { RobotRow } from '@/features/connection/components/RobotRow';
import { openAppSettings } from '@/features/connection/androidPermission';
import { canJoinInApp, connect, disconnect, startApJoin } from '@/features/connection/controller';
import { hasRobot, type ConnState } from '@/features/connection/logic/machine';
import { useConnection } from '@/features/connection/store';
import { AP_IP, AP_PASSWORD, AP_SSID_PREFIX } from '@/features/robot/logic/types';
import { useSettings } from '@/features/settings/store';
import { Button, LinkButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen, useWideLayout } from '@/ui/Screen';
import { Eyebrow, Text } from '@/ui/Text';
import { useTheme } from '@/ui/ThemeProvider';

/**
 * Connect: robots found by Bonjour (`_lazaro._tcp`), the robot's own Wi-Fi (`Lazaro-xxxx` →
 * 192.168.4.1), recent robots, and an address field (`localhost:8080` for the simulator).
 * Connecting / failed are drawn here too; a robot answering moves to the robot tabs.
 */
export default function Connect() {
  const t = useTheme();
  const state = useConnection((s) => s.state);
  const wide = useWideLayout();
  useBrowse(!hasRobot(state) && state.tag !== 'connecting');

  const status =
    state.tag === 'connecting' || state.tag === 'joiningAp' ? (
      <Progress state={state} />
    ) : state.tag === 'error' ? (
      <Failure state={state} />
    ) : null;

  const left = (
    <>
      <Discovered />
      <OwnWifi busy={state.tag === 'joiningAp'} />
    </>
  );
  const right = (
    <>
      <Recents />
      <Card title="By address">
        <ManualEntry />
      </Card>
    </>
  );

  return (
    <Screen
      eyebrow="Lázaro · controller"
      title="Wake the robot that stands itself up"
      subtitle="Find it on this Wi-Fi, join its own network, or type the simulator’s address."
      banner={status}
    >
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

function Progress({ state }: { state: Extract<ConnState, { tag: 'connecting' | 'joiningAp' }> }) {
  return (
    <Card tone="accent" title={state.tag === 'joiningAp' ? 'Joining its Wi-Fi' : 'Connecting'}>
      <Text variant="heading" color="accentText">
        {state.tag === 'joiningAp'
          ? `Pick a ${AP_SSID_PREFIX}xxxx network in the system sheet`
          : `Opening ws://${state.target.host}/api/v1/ws`}
      </Text>
      <Text variant="bodySmall" color="text">
        {state.tag === 'joiningAp'
          ? `Password ${AP_PASSWORD}. Then the app connects to ${AP_IP}.`
          : 'Waiting for the robot’s hello…'}
      </Text>
      <LinkButton label="Cancel" color="accent" onPress={disconnect} />
    </Card>
  );
}

function Failure({ state }: { state: Extract<ConnState, { tag: 'error' }> }) {
  const t = useTheme();
  const title = {
    unreachable: `Can’t reach ${state.target?.host ?? 'the robot'}`,
    notLazaro: 'That isn’t a Lázaro (or not this protocol)',
    gaveUp: 'Lost the robot',
    joinFailed: 'Couldn’t join its Wi-Fi',
  }[state.kind];
  const hint = {
    unreachable:
      'Same Wi-Fi as the robot? For the simulator use <your-mac-ip>:8080 (localhost:8080 in the iOS Simulator).',
    notLazaro: 'Check the address and the firmware version.',
    gaveUp: 'It may have powered off, browned out, or moved to another network.',
    joinFailed: '',
  }[state.kind];
  const target = state.target;
  return (
    <Card tone="bad" title={`Error · ${state.kind}`}>
      <Text variant="heading" color="bad">
        {title}
      </Text>
      <Text variant="bodySmall" color="text">
        {state.detail} {hint}
      </Text>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        {target ? (
          <Button style={{ flex: 1 }} label="Try again" onPress={() => connect(target)} />
        ) : (
          <Button style={{ flex: 1 }} label="Try again" onPress={startApJoin} />
        )}
        <Button style={{ flex: 1 }} tone="quiet" label="Dismiss" onPress={disconnect} />
      </View>
      {state.kind === 'joinFailed' && /Settings/.test(state.detail) ? (
        <LinkButton label="Open Settings" color="accent" onPress={openAppSettings} />
      ) : null}
    </Card>
  );
}

function Discovered() {
  const t = useTheme();
  const candidates = useDiscovery((s) => s.candidates);
  const browsing = useDiscovery((s) => s.browsing);
  const problem = useDiscovery((s) => s.problem);
  const native = canJoinInApp();
  return (
    <Card
      title="On this network"
      right={browsing && native ? <Broadcast size={t.sizes.icon} color={t.colors.live} weight="bold" /> : undefined}
    >
      {candidates.map((c) => (
        <RobotRow
          key={c.key}
          name={c.name}
          host={c.host}
          {...(c.version ? { detail: `fw ${c.version}` } : {})}
          onPress={() => connect({ host: c.host, name: c.name, ...(c.id ? { id: c.id } : {}) })}
        />
      ))}
      {candidates.length === 0 ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' }}>
          <MagnifyingGlass size={t.sizes.iconLg} color={t.colors.textFaint} />
          <Text variant="bodySmall" color="textMuted" style={{ flex: 1 }}>
            {!native
              ? 'Bonjour discovery needs the development build (not Expo Go). Use an address below.'
              : problem === 'policyDenied'
                ? 'Local Network access is off for Lázaro: Settings → Privacy & Security → Local Network.'
                : problem === 'permission'
                  ? 'Allow Nearby devices for Lázaro to look for robots.'
                  : 'Listening for _lazaro._tcp… A robot on your home Wi-Fi shows up here.'}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

function OwnWifi({ busy }: { busy: boolean }) {
  const t = useTheme();
  const native = canJoinInApp();
  return (
    <Card title="Its own Wi-Fi">
      <Text variant="bodySmall" color="textMuted">
        Every Lázaro runs an access point, {AP_SSID_PREFIX}xxxx (password {AP_PASSWORD}). Join it and the robot is at{' '}
        {AP_IP}.
      </Text>
      {native ? (
        <Button
          label="Join robot Wi-Fi"
          status={busy ? 'pending' : 'rest'}
          disabled={busy}
          icon={<WifiHigh size={t.sizes.icon} color={t.colors.accentInk} weight="bold" />}
          onPress={startApJoin}
        />
      ) : null}
      <Button
        tone="quiet"
        label={native ? `I joined it in Settings → connect to ${AP_IP}` : `Connect to ${AP_IP}`}
        onPress={() => connect({ host: AP_IP, name: 'Lázaro (its own Wi-Fi)' })}
      />
    </Card>
  );
}

function Recents() {
  const recents = useSettings((s) => s.recents);
  const forget = useSettings((s) => s.forget);
  if (!recents.length) return null;
  return (
    <Card title="Recent">
      {recents.map((r) => (
        <RobotRow
          key={r.key}
          name={r.name}
          host={r.host}
          {...(r.board ? { detail: r.board } : {})}
          onPress={() => connect({ host: r.host, name: r.name, ...(r.id ? { id: r.id } : {}) })}
          onLongPress={() =>
            Alert.alert(`Forget ${r.name}?`, r.host, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Forget', style: 'destructive', onPress: () => forget(r.key) },
            ])
          }
        />
      ))}
      <Eyebrow>Long-press to forget</Eyebrow>
    </Card>
  );
}
