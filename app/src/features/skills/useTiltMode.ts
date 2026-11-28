import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { DeviceMotion } from 'expo-sensors';
import { useCallback, useEffect, useRef, useState } from 'react';

import { toast } from '@/lib/toast';
import { useConnection } from '../connection/store';
import { leanInput } from '../robot/logic/commands';
import { fire, startLean, stop } from '../robot/runtime';
import { useRobot } from '../robot/store';
import { useSettings } from '../settings/store';
import { TILT_DEFAULTS, radToDeg, rollToPermille, smooth } from './logic/tilt';

const KEEP_AWAKE_TAG = 'lazaro-tilt';
/** After `lean` is acked the robot needs a beat before its state says `skill: lean`. */
const START_GRACE_MS = 1500;

export type TiltReading = { rollDeg: number; target: number };

/**
 * Tilt mode: `{"op":"skill","skill":"lean"}` (acked), then the phone's roll as
 * `{"t":"cmd","seq":0,"op":"input","a":‰}` at 10 Hz until stopped. It ends by itself when the
 * link drops or the robot leaves `lean` (it fell, someone pressed Limp): the robot's own deadman
 * returns the target to 0 after 1 s without input anyway.
 */
export function useTiltMode() {
  const invert = useSettings((s) => s.prefs.tiltInvert);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [reading, setReading] = useState<TiltReading>({ rollDeg: 0, target: 0 });
  const smoothed = useRef(Number.NaN);
  const target = useRef(0);
  const startedAt = useRef(0);
  const activeRef = useRef(false);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const start = useCallback(async () => {
    setStarting(true);
    try {
      const available = await DeviceMotion.isAvailableAsync().catch(() => false);
      if (!available) {
        toast({ tone: 'warn', title: 'No motion sensor', body: 'Tilt mode needs a phone with a gyroscope.' });
        return;
      }
      const perm = await DeviceMotion.requestPermissionsAsync().catch(() => null);
      if (perm && !perm.granted) {
        toast({ tone: 'warn', title: 'Motion access is off', body: 'Allow Motion & Fitness for Lázaro in Settings.' });
        return;
      }
      const r = await startLean();
      if (r.ok) {
        startedAt.current = Date.now();
        setActive(true);
      }
    } finally {
      setStarting(false);
    }
  }, []);

  const end = useCallback(() => {
    if (!activeRef.current) return;
    setActive(false);
    void stop();
  }, []);

  // Sensor → smoothed roll → ‰; a 10 Hz clock puts it on the wire and refreshes the readout.
  useEffect(() => {
    if (!active) return;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    DeviceMotion.setUpdateInterval(TILT_DEFAULTS.sensorMs);
    const sub = DeviceMotion.addListener((m) => {
      smoothed.current = smooth(smoothed.current, m.rotation?.gamma ?? Number.NaN);
      target.current = rollToPermille(smoothed.current, { invert });
    });
    const clock = setInterval(() => {
      fire(leanInput(target.current));
      setReading({
        rollDeg: Number.isFinite(smoothed.current) ? radToDeg(smoothed.current) : 0,
        target: target.current,
      });
    }, 1000 / TILT_DEFAULTS.sendHz);
    return () => {
      sub.remove();
      clearInterval(clock);
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
      smoothed.current = Number.NaN;
      target.current = 0;
    };
  }, [active, invert]);

  // Ends by itself: the link went away, or the robot is no longer running `lean`.
  useEffect(() => {
    if (!active) return;
    const offConn = useConnection.subscribe((s) => {
      if (s.state.tag !== 'connected') setActive(false);
    });
    const offRobot = useRobot.subscribe((s) => {
      const leaning = s.state?.mode === 'skill' && s.state.skill === 'lean';
      if (!leaning && Date.now() - startedAt.current > START_GRACE_MS) setActive(false);
    });
    return () => {
      offConn();
      offRobot();
    };
  }, [active]);

  // Leaving the screen mid-lean stops the skill.
  useEffect(
    () => () => {
      if (activeRef.current) void stop();
    },
    [],
  );

  return { active, starting, reading, start, end };
}
