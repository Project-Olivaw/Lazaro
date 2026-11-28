import { LazaroNet } from 'lazaro-net';
import { AppState, type AppStateStatus } from 'react-native';

import { errorFeedback, successFeedback, warningFeedback } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { useActions } from '../robot/actionsStore';
import { RobotLink, type LinkEvent } from '../robot/link';
import { describeEvent } from '../robot/logic/events';
import { AP_PASSWORD, AP_SSID_PREFIX, PROTOCOL_VERSION, type RobotEvent } from '../robot/logic/types';
import { useRobot } from '../robot/store';
import { recentKey } from '../settings/logic/recents';
import { useSettings } from '../settings/store';
import { ensureJoinPermission } from './androidPermission';
import type { ConnState, StateTag, Target } from './logic/machine';
import { deniedReason } from './logic/permission';
import { connState, dispatch, onTransition } from './store';

/**
 * The connection's side effects. The machine (logic/machine.ts) decides WHAT state we are in;
 * this module does what entering each state implies — open a socket, close it, join the robot's
 * Wi-Fi — and turns everything that happens on the wire back into machine events.
 *
 * Exactly one link exists at a time, owned here; the runtime reaches it via `getLink()`.
 */

const TICK_MS = 250;
const ALIVE_DISPATCH_MS = 200;
/** After joining the AP the phone is often still associating; give DHCP a moment. */
const AP_SETTLE_MS = 1500;

let link: RobotLink | null = null;
let target: Target | null = null;
let lastAliveDispatch = 0;
let lastRobotMs: number | null = null;

export function getLink(): RobotLink | null {
  return link;
}

// ---------------------------------------------------------------- lifecycle

export function initController(): () => void {
  const offTransition = onTransition((prev, next) => {
    // A CONNECT while connecting (another robot) re-enters connecting with a new target.
    if (prev.tag === next.tag && next.tag !== 'connecting') return;
    enter(next, prev);
  });
  const tick = setInterval(() => {
    const now = Date.now();
    dispatch({ type: 'TICK', now });
    useActions.getState().prune(now);
  }, TICK_MS);
  const appState = AppState.addEventListener('change', onAppState);
  return () => {
    offTransition();
    clearInterval(tick);
    appState.remove();
    disposeLink();
  };
}

function onAppState(s: AppStateStatus) {
  if (s === 'active' && connState().tag === 'lost') dispatch({ type: 'RETRY_NOW', now: Date.now() });
}

function enter(next: ConnState, prev: ConnState) {
  const was: StateTag = prev.tag;
  switch (next.tag) {
    case 'connecting':
      lastRobotMs = null;
      openLink(next.target);
      return;
    case 'reconnecting':
      openLink(next.target);
      return;
    case 'connected':
      successFeedback();
      if (was === 'reconnecting' || was === 'lost')
        toast({ tone: 'good', title: 'Back in touch', body: 'The robot is answering again.' });
      return;
    case 'lost':
      disposeLink();
      if (was === 'connected') {
        warningFeedback();
        useActions.getState().clear();
      }
      return;
    case 'joiningAp':
      void joinAp();
      return;
    case 'idle':
      disposeLink();
      useRobot.getState().clear();
      useActions.getState().clear();
      return;
    case 'error':
      disposeLink();
      errorFeedback();
      return;
  }
}

// ---------------------------------------------------------------- intents

export function connect(t: Target) {
  dispatch({ type: 'CONNECT', target: t, now: Date.now() });
}

export function disconnect() {
  dispatch({ type: 'DISCONNECT' });
}

export function retryNow() {
  dispatch({ type: 'RETRY_NOW', now: Date.now() });
}

/** One tap: the system sheet for `Lazaro-…` (iOS NEHotspotConfiguration, Android WifiNetworkSpecifier). */
export function startApJoin() {
  dispatch({ type: 'AP_JOIN_START', now: Date.now() });
}

export const canJoinInApp = () => LazaroNet.isAvailable();

async function joinAp() {
  const perm = await ensureJoinPermission();
  if (perm.answer !== 'granted' && perm.permission) {
    if (connState().tag === 'joiningAp')
      dispatch({ type: 'AP_JOIN_FAILED', reason: deniedReason(perm.permission, perm.answer), now: Date.now() });
    return;
  }
  if (connState().tag !== 'joiningAp') return;
  try {
    const ssid = await LazaroNet.joinNetwork(AP_SSID_PREFIX, AP_PASSWORD);
    if (connState().tag !== 'joiningAp') return;
    toast({ tone: 'info', title: `Joined ${ssid}`, body: 'Opening the link to 192.168.4.1…' });
    await new Promise((r) => setTimeout(r, AP_SETTLE_MS));
    if (connState().tag === 'joiningAp') dispatch({ type: 'AP_JOINED', now: Date.now() });
  } catch (e) {
    const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
    const reason =
      code === 'USER_DENIED'
        ? 'The join was cancelled.'
        : code === 'UNSUPPORTED'
          ? 'This build can’t join networks by itself. Join Lazaro-xxxx in Settings → Wi-Fi (password levantate), then connect to 192.168.4.1.'
          : code === 'UNAVAILABLE'
            ? 'No Lazaro-xxxx network answered. Is the robot powered and nearby?'
            : e instanceof Error
              ? e.message
              : 'The phone couldn’t join the robot’s Wi-Fi.';
    if (connState().tag === 'joiningAp') dispatch({ type: 'AP_JOIN_FAILED', reason, now: Date.now() });
  }
}

// ---------------------------------------------------------------- the link

function openLink(t: Target) {
  disposeLink();
  target = t;
  const l = new RobotLink(t.host);
  link = l;
  l.subscribe((e) => {
    if (link === l) onLinkEvent(e, l);
  });
  l.open();
}

function disposeLink() {
  link?.dispose();
  link = null;
}

function onLinkEvent(e: LinkEvent, l: RobotLink) {
  const tag = connState().tag;
  switch (e.type) {
    case 'hello': {
      if (tag !== 'connecting' && tag !== 'reconnecting') {
        useRobot.getState().setHello(e.hello, l.host);
        return;
      }
      if (e.hello.v !== PROTOCOL_VERSION) {
        dispatch({
          type: 'CONNECT_FAILED',
          reason: 'notLazaro',
          detail: `${l.host} speaks protocol v${e.hello.v}; this app speaks v${PROTOCOL_VERSION}.`,
          now: e.at,
        });
        return;
      }
      useRobot.getState().setHello(e.hello, l.host);
      const t = target;
      useSettings.getState().remember({
        key: recentKey(l.host, t?.id),
        host: l.host,
        name: t?.name ?? e.hello.name,
        ...(t?.id ? { id: t.id } : {}),
        fw: e.hello.fw,
        board: e.hello.board,
        lastSeen: e.at,
      });
      dispatch({ type: 'CONNECTED', now: e.at });
      return;
    }
    case 'state': {
      if (lastRobotMs !== null && e.state.ms + 1000 < lastRobotMs) {
        warningFeedback();
        toast({
          tone: e.state.reset === 'brownout' ? 'bad' : 'warn',
          title: 'Lázaro restarted',
          body:
            e.state.reset === 'brownout'
              ? "It was a brown-out: USB can't feed the servos."
              : `Reset reason: ${e.state.reset}. Counters start over.`,
        });
      }
      lastRobotMs = e.state.ms;
      useRobot.getState().setState(e.state, e.at);
      return;
    }
    case 'event':
      useRobot.getState().addEvent(e.event, e.at);
      onRobotEvent(e.event);
      return;
    case 'pong':
      useRobot.getState().setRtt(e.rttMs);
      return;
    case 'alive':
      if (e.at - lastAliveDispatch >= ALIVE_DISPATCH_MS) {
        lastAliveDispatch = e.at;
        dispatch({ type: 'MESSAGE', now: e.at });
      }
      return;
    case 'transportFailure':
      dispatch({ type: 'COMMAND_FAILED', now: e.at });
      return;
    case 'closed':
      if (tag === 'connecting' || tag === 'reconnecting')
        dispatch({ type: 'CONNECT_FAILED', reason: 'unreachable', detail: e.reason, now: Date.now() });
      else if (tag === 'connected') dispatch({ type: 'LINK_DOWN', now: Date.now() });
      return;
  }
}

/** The events worth interrupting for; the Stats log shows all of them. */
function onRobotEvent(ev: RobotEvent) {
  const skills = useRobot.getState().hello?.skills ?? [];
  const d = describeEvent(ev, skills);
  switch (ev.kind) {
    case 'fault':
    case 'calibrated':
      if (d.tone === 'bad') errorFeedback();
      else successFeedback();
      toast({ tone: d.tone === 'bad' ? 'bad' : 'good', title: d.title, body: d.detail });
      return;
    case 'getup_failed':
      if (ev.a >= 3) {
        errorFeedback();
        toast({ tone: 'bad', title: d.title, body: d.detail });
      }
      return;
    default:
      return;
  }
}
