import { errorFeedback, impactHeavy, successFeedback } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { getLink } from '../connection/controller';
import { canCommand } from '../connection/logic/machine';
import { connState } from '../connection/store';
import { useActions } from './actionsStore';
import type { CmdResult } from './link';
import * as C from './logic/commands';
import { ackMessage } from './logic/errors';
import type { CmdOp } from './logic/types';
import { useRobot } from './store';

/**
 * Every command goes through `run`: it marks the action pending (the button shows a spinner),
 * sends it with a fresh `seq`, and resolves it to acked (success haptic) or failed (error haptic,
 * a toast saying why) from the robot's `ack` — or from the 2 s timeout. The robot's echoed
 * `state`, not this, is what the UI then shows as the truth.
 */

const OFFLINE: CmdResult = { ok: false, error: 'offline' };

export async function run(key: string, op: CmdOp, opts: { quiet?: boolean } = {}): Promise<CmdResult> {
  const actions = useActions.getState();
  const token = actions.begin(key, Date.now());
  const link = getLink();
  const r = link && canCommand(connState()) ? await link.send(op) : OFFLINE;
  useActions.getState().resolve(key, token, Date.now(), r.ok ? { ok: true } : { ok: false, error: r.error });
  if (r.ok) {
    if (!opts.quiet) successFeedback();
  } else {
    errorFeedback();
    toast({ tone: 'bad', title: 'Not done', body: ackMessage(r.error, useRobot.getState().state?.mode) });
  }
  return r;
}

/** Fire-and-forget (`seq` 0): the 10 Hz lean input. */
export function fire(op: CmdOp): boolean {
  const link = getLink();
  return !!link && canCommand(connState()) && link.fire(op);
}

// ---------------------------------------------------------------- the named actions

export const wake = () => run('wake', C.wake());
export const limp = () => {
  impactHeavy();
  return run('limp', C.limp());
};
export const stop = () => {
  impactHeavy();
  return run('stop', C.stop());
};
export const setAuto = (on: boolean) => run('auto', C.setAuto(on), { quiet: true });
export const runSkill = (name: string) => run(`skill:${name}`, C.runSkill(name));
export const lieDown = (side: C.Side) => run('skill:lie_down', C.lieDown(side));
export const wave = (freqMhz: number, ampPermille: number) => run('skill:wave', C.wave(freqMhz, ampPermille));
export const startLean = () => run('skill:lean', C.lean(0));
export const statsReset = () => run('stats_reset', C.statsReset());
export const calibLevel = () => run('calib:level', C.calib('level'));
export const calibSave = () => run('calib:save', C.calib('save'));
export const sendWifi = (ssid: string, pass: string) => run('wifi', C.wifi(ssid, pass));

export async function setTrim(joint: 0 | 1, us: number) {
  const v = Math.round(C.clamp(us, C.TRIM_US.min, C.TRIM_US.max));
  const r = await run(`trim:${joint}`, C.trim(joint, v), { quiet: true });
  if (r.ok) useRobot.getState().setTrim(joint, v);
  return r;
}

/** Simulator-only (`lazaro sim-server`): no ack exists, so "sent" is as good as it gets. */
export function simctl(op: 'push' | 'reset', side: 1 | -1 = 1): boolean {
  const key = op === 'reset' ? 'sim:reset' : `sim:push${side > 0 ? '+' : '-'}`;
  const actions = useActions.getState();
  const token = actions.begin(key, Date.now());
  const link = getLink();
  const ok =
    !!link &&
    canCommand(connState()) &&
    link.simctl(op === 'reset' ? { t: 'simctl', op: 'reset' } : { t: 'simctl', op: 'push', a: side });
  useActions.getState().resolve(key, token, Date.now(), ok ? { ok: true } : { ok: false, error: 'offline' });
  if (ok) impactHeavy();
  else errorFeedback();
  return ok;
}
