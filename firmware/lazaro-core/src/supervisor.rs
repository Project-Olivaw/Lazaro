//! The per-tick state machine.

use lazaro_imu::calib::{Averager, gyro_bias, level_mount};
use lazaro_params::ACCEL_LSB_PER_G;
use lazaro_policy::PolicyRunner;
use lazaro_policy::catalog::{self, GETUP, LEAN, LIE_DOWN, SkillId, WAVE};
use lazaro_policy::command::CommandGen;
use lazaro_policy::limits::Limits;
use lazaro_proto::{EventKind, Fault};

use crate::config::{
    AUTO_AFTER_LIE_DOWN_MS, AUTO_DELAY_MS, BOOT_GYRO_TRIES, CALIB_TICKS, FALL_CONFIRM_MS, GETUP_TIMEOUT_MS,
    HIL_DEADMAN_MS, LEAN_DEADMAN_MS, LEAN_MAX_MS, LIE_DONE_MS, LIE_TIMEOUT_MS, MAX_GETUP_ATTEMPTS,
    STAND_CONFIRM_MS, WAKE_SETTLE_MS, WAKE_STAGGER_MS, WAVE_MAX_MS,
};
use crate::core::{Core, Effect};
use crate::state::{After, CalKind, State};

fn since(now: u32, t: u32) -> u32 {
    now.wrapping_sub(t)
}

impl Core {
    /// Advance the state machine by one tick.
    pub(crate) fn step(&mut self) {
        let now = self.now;
        let mut state = core::mem::replace(&mut self.state, State::Limp);
        let next = match &mut state {
            State::Calibrating {
                kind,
                avg,
                after,
                tries,
            } => self.step_calibrating(*kind, avg, *after, tries),
            State::Limp | State::Fault(_) => {
                self.powered = [false; 2];
                None
            }
            State::Waking { since: t0 } => {
                let dt = since(now, *t0);
                self.powered = [true, dt >= WAKE_STAGGER_MS];
                (dt >= WAKE_STAGGER_MS + WAKE_SETTLE_MS).then_some(State::Idle { goal: [0, 0] })
            }
            State::Idle { goal } => {
                self.powered = [true; 2];
                self.targets = Limits::ROBOT.step(self.targets, *goal);
                if self.imu_ok() {
                    self.watch_fall(false)
                } else {
                    None
                }
            }
            State::Skill {
                runner,
                started,
                last_input,
                done_since,
            } => self.step_skill(runner, *started, *last_input, done_since),
            State::Fallen {
                since: t0,
                quiet_since,
                after_lie_down,
            } => self.step_fallen(*t0, quiet_since, *after_lie_down),
            State::GettingUp {
                runner,
                started,
                attempt,
                stand_since,
            } => self.step_getting_up(runner, *started, *attempt, stand_since),
            State::Hil { runner, last_act } => {
                self.frame = runner.observe(self.imu, self.gyro_bias, &self.settings.mount_q14);
                self.targets = runner.targets_cdeg;
                if since(now, *last_act) > HIL_DEADMAN_MS {
                    self.fault = Fault::Link;
                    self.events.push(now, EventKind::Fault, Fault::Link as i32);
                    Some(State::Idle { goal: self.targets })
                } else {
                    None
                }
            }
        };
        self.state = next.unwrap_or(state);
    }

    fn step_calibrating(
        &mut self,
        kind: CalKind,
        avg: &mut Averager,
        after: After,
        tries: &mut u8,
    ) -> Option<State> {
        let sample = match kind {
            CalKind::Gyro => self.imu.gyro,
            CalKind::Level => self.imu.accel,
        };
        avg.add(sample);
        if avg.count() < CALIB_TICKS {
            return None;
        }
        let ok = match kind {
            CalKind::Gyro => gyro_bias(avg).map(|b| self.gyro_bias = b).is_ok(),
            CalKind::Level => level_mount(avg, &self.settings.mount_q14, ACCEL_LSB_PER_G)
                .map(|m| {
                    self.settings.mount_q14 = m;
                    self.settings.leveled = true;
                    self.effect(Effect::SaveSettings(self.settings));
                })
                .is_ok(),
        };
        *tries += 1;
        if !ok && kind == CalKind::Gyro && *tries < BOOT_GYRO_TRIES {
            *avg = Averager::default();
            return None;
        }
        self.events
            .push(self.now, EventKind::Calibrated, if ok { kind as i32 } else { -1 });
        Some(match after {
            After::Limp => State::Limp,
            After::Idle => State::Idle { goal: self.targets },
        })
    }

    /// Fall detection shared by every upright state. `lying_ok` suppresses it (lie-down).
    fn watch_fall(&mut self, lying_ok: bool) -> Option<State> {
        if lying_ok || !self.sense.tipped() {
            self.fall_since = None;
            return None;
        }
        let t0 = *self.fall_since.get_or_insert(self.now);
        if since(self.now, t0) < FALL_CONFIRM_MS {
            return None;
        }
        self.fall_since = None;
        self.stats.falls += 1;
        self.events.push(self.now, EventKind::Fell, self.sense.side());
        Some(State::Fallen {
            since: self.now,
            quiet_since: None,
            after_lie_down: false,
        })
    }

    fn step_skill(
        &mut self,
        runner: &mut PolicyRunner,
        started: u32,
        last_input: u32,
        done_since: &mut Option<u32>,
    ) -> Option<State> {
        let now = self.now;
        self.powered = [true; 2];
        if runner.skill == LEAN && since(now, last_input) > LEAN_DEADMAN_MS {
            runner.set_input(0);
        }
        self.frame = runner.observe(self.imu, self.gyro_bias, &self.settings.mount_q14);
        if runner.act().is_err() {
            return Some(State::Idle { goal: self.targets });
        }
        self.targets = runner.targets_cdeg;
        let elapsed = since(now, started);
        let skill = runner.skill;
        let done = |core: &mut Self| {
            core.events.push(now, EventKind::SkillDone, i32::from(skill));
            Some(State::Idle { goal: core.targets })
        };
        match skill {
            LIE_DOWN => {
                // The policy owns the tip; once it is over (tipped this long) the supervisor holds
                // the servos in `Fallen` and the robot settles by itself (sim: episode ends on arrival).
                if self.sense.tipped() {
                    let t0 = *done_since.get_or_insert(now);
                    if since(now, t0) >= LIE_DONE_MS {
                        self.events.push(now, EventKind::SkillDone, i32::from(skill));
                        return Some(State::Fallen {
                            since: now,
                            quiet_since: Some(now),
                            after_lie_down: true,
                        });
                    }
                } else {
                    *done_since = None;
                }
                if elapsed > LIE_TIMEOUT_MS {
                    return done(self);
                }
                None
            }
            WAVE if elapsed > WAVE_MAX_MS => done(self),
            LEAN if elapsed > LEAN_MAX_MS => done(self),
            _ => self.watch_fall(false),
        }
    }

    fn step_fallen(&mut self, t0: u32, quiet_since: &mut Option<u32>, after_lie_down: bool) -> Option<State> {
        let now = self.now;
        self.powered = [true; 2];
        if self.sense.flat() && self.sense.quiet() {
            // Someone stood it up by hand.
            return Some(State::Idle { goal: self.targets });
        }
        if !self.settings.auto_getup {
            return None;
        }
        if self.sense.quiet() {
            quiet_since.get_or_insert(now);
        } else {
            *quiet_since = None;
        }
        let wait = if after_lie_down {
            AUTO_AFTER_LIE_DOWN_MS
        } else {
            AUTO_DELAY_MS
        };
        let ready = quiet_since.is_some_and(|q| since(now, q) >= wait) && since(now, t0) >= wait;
        ready.then(|| self.start_getup(GETUP, 1)).flatten()
    }

    /// A get-up attempt with `skill`'s policy (None if it was not exported).
    pub(crate) fn start_getup(&mut self, skill: SkillId, attempt: u8) -> Option<State> {
        let e = catalog::entry(skill)?;
        let runner = PolicyRunner::new(skill, Some(e.policy), self.targets, CommandGen::new(skill, 0, 0));
        Some(State::GettingUp {
            runner,
            started: self.now,
            attempt,
            stand_since: None,
        })
    }

    fn step_getting_up(
        &mut self,
        runner: &mut PolicyRunner,
        started: u32,
        attempt: u8,
        stand_since: &mut Option<u32>,
    ) -> Option<State> {
        let now = self.now;
        self.powered = [true; 2];
        self.frame = runner.observe(self.imu, self.gyro_bias, &self.settings.mount_q14);
        if runner.act().is_err() {
            return Some(State::Idle { goal: self.targets });
        }
        self.targets = runner.targets_cdeg;
        if self.sense.flat() && self.sense.quiet() {
            let t0 = *stand_since.get_or_insert(now);
            if since(now, t0) >= STAND_CONFIRM_MS {
                let took = since(t0, started);
                self.stats.stood_up(took);
                self.events.push(now, EventKind::StoodUp, took as i32);
                return Some(State::Idle { goal: self.targets });
            }
        } else {
            *stand_since = None;
        }
        if since(now, started) <= GETUP_TIMEOUT_MS {
            return None;
        }
        self.stats.fails += 1;
        self.events.push(now, EventKind::GetupFailed, i32::from(attempt));
        if attempt >= MAX_GETUP_ATTEMPTS {
            self.fault = Fault::GetupFailed;
            self.powered = [false; 2];
            self.events.push(now, EventKind::Fault, Fault::GetupFailed as i32);
            return Some(State::Fault(Fault::GetupFailed));
        }
        let skill = runner.skill;
        self.start_getup(skill, attempt + 1)
    }
}
