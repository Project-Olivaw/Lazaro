//! Protocol commands → state changes. Pure: the reply is an `ErrCode` to put in the ack.

use core::fmt::{self, Write};

use lazaro_imu::calib::Averager;
use lazaro_policy::PolicyRunner;
use lazaro_policy::catalog::{self, GETUP, GETUP_GENTLE, LEAN, LIE_DOWN, WAVE};
use lazaro_policy::command::CommandGen;
use lazaro_proto::encode;
use lazaro_proto::{Calib, ClientMsg, Command, ErrCode, Fault, ParseError, parse};

use crate::config::TRIM_MAX_US;
use crate::core::{Core, Effect};
use crate::settings::Settings;
use crate::state::{After, CalKind, State};
use crate::stats::Stats;

impl Core {
    /// Parse one protocol line, apply it, and write the reply line (ack / pong) into `out`, if any.
    /// Returns whether something was written.
    ///
    /// # Errors
    ///
    /// Only if `out` overflows.
    pub fn handle_line(
        &mut self,
        now_ms: u32,
        line: &[u8],
        out: &mut impl Write,
    ) -> Result<bool, fmt::Error> {
        self.now = now_ms;
        match parse(line) {
            Ok(ClientMsg::Ping) => encode::pong(out, now_ms).map(|()| true),
            Ok(ClientMsg::Act { a, c }) => {
                self.act(a, c);
                Ok(false)
            }
            Ok(ClientMsg::Cmd { seq, cmd }) => {
                let err = self.command(cmd);
                if seq == 0 {
                    Ok(false)
                } else {
                    encode::ack(out, seq, err).map(|()| true)
                }
            }
            Err(ParseError::UnknownOp { seq }) if seq != 0 => {
                encode::ack(out, seq, ErrCode::UnknownOp).map(|()| true)
            }
            Err(ParseError::BadArg { seq }) if seq != 0 => {
                encode::ack(out, seq, ErrCode::BadArg).map(|()| true)
            }
            Err(_) => Ok(false),
        }
    }

    /// HIL action from the Mac.
    pub fn act(&mut self, a: [i32; 2], c: [i16; 3]) {
        if let State::Hil { runner, last_act } = &mut self.state {
            runner.set_command(c);
            runner.apply_action(a);
            *last_act = self.now;
        }
    }

    /// Apply a command.
    pub fn command(&mut self, cmd: Command) -> ErrCode {
        let powered = matches!(
            self.state,
            State::Idle { .. }
                | State::Skill { .. }
                | State::Fallen { .. }
                | State::GettingUp { .. }
                | State::Hil { .. }
        );
        let calibrating = matches!(self.state, State::Calibrating { .. });
        match cmd {
            Command::Limp => {
                self.state = State::Limp;
                self.powered = [false; 2];
                self.fault = Fault::None;
            }
            Command::Wake => {
                if calibrating {
                    return ErrCode::Busy;
                }
                if !powered {
                    self.targets = [0, 0];
                    self.fault = Fault::None;
                    self.state = State::Waking { since: self.now };
                }
            }
            Command::Stop => {
                if !powered {
                    return if matches!(self.state, State::Fault(_)) {
                        ErrCode::Fault
                    } else {
                        ErrCode::Busy
                    };
                }
                self.state = State::Idle { goal: self.targets };
            }
            Command::Skill { name, a, b } => return self.start_skill(name.as_str(), a, b, powered),
            Command::Auto(on) => {
                self.settings.auto_getup = on;
                self.effect(Effect::SaveSettings(self.settings));
            }
            Command::Input(p) => {
                if let State::Skill {
                    runner, last_input, ..
                } = &mut self.state
                {
                    runner.set_input(p);
                    *last_input = self.now;
                }
            }
            Command::Pose(t) => {
                if !powered {
                    return ErrCode::Busy;
                }
                self.state = State::Idle {
                    goal: lazaro_policy::limits::Limits::ROBOT.clamp(t),
                };
            }
            Command::Calib(c) => return self.calib(&c, calibrating),
            Command::Wifi { ssid, pass } => self.effect(Effect::WifiConnect { ssid, pass }),
            Command::StatsReset => self.stats = Stats::default(),
            Command::Stream(on) => self.streaming = on,
            Command::Hil(on) => {
                if on {
                    if !powered || !self.imu_ok() {
                        return ErrCode::Busy;
                    }
                    let runner = PolicyRunner::new(GETUP, None, self.targets, CommandGen::default());
                    self.state = State::Hil {
                        runner,
                        last_act: self.now,
                    };
                } else if matches!(self.state, State::Hil { .. }) {
                    self.state = State::Idle { goal: self.targets };
                }
            }
            Command::Bootloader => {
                self.state = State::Limp;
                self.powered = [false; 2];
                self.effect(Effect::Bootloader);
            }
        }
        ErrCode::None
    }

    fn start_skill(&mut self, name: &str, a: i32, b: i32, powered: bool) -> ErrCode {
        let Some(id) = catalog::id_of(name) else {
            return ErrCode::BadSkill;
        };
        let Some(entry) = catalog::entry(id) else {
            return ErrCode::Unavailable;
        };
        if matches!(self.state, State::Fault(_)) {
            return ErrCode::Fault;
        }
        if !powered || !self.imu_ok() {
            return ErrCode::Busy;
        }
        let upright = !self.sense.tipped();
        match id {
            GETUP | GETUP_GENTLE => match self.start_getup(id, 1) {
                Some(s) => self.state = s,
                None => return ErrCode::Unavailable,
            },
            LIE_DOWN | WAVE | LEAN if upright => {
                let runner =
                    PolicyRunner::new(id, Some(entry.policy), self.targets, CommandGen::new(id, a, b));
                self.state = State::Skill {
                    runner,
                    started: self.now,
                    last_input: self.now,
                    done_since: None,
                };
            }
            _ => return ErrCode::Busy,
        }
        ErrCode::None
    }

    fn calib(&mut self, c: &Calib, calibrating: bool) -> ErrCode {
        if calibrating {
            return ErrCode::Busy;
        }
        let after = if matches!(self.state, State::Limp | State::Fault(_)) {
            After::Limp
        } else {
            After::Idle
        };
        match c {
            Calib::Level | Calib::Gyro => {
                if !self.imu_ok() {
                    return ErrCode::Unavailable;
                }
                let kind = if *c == Calib::Level {
                    CalKind::Level
                } else {
                    CalKind::Gyro
                };
                self.state = State::Calibrating {
                    kind,
                    avg: Averager::default(),
                    after,
                    tries: 0,
                };
            }
            Calib::Trim { joint, us } => {
                self.settings.trims_us[usize::from(*joint)] = (*us).clamp(-TRIM_MAX_US, TRIM_MAX_US) as i16;
            }
            Calib::Save => self.effect(Effect::SaveSettings(self.settings)),
            Calib::Clear => {
                self.settings = Settings {
                    auto_getup: self.settings.auto_getup,
                    ..Settings::default()
                };
                self.effect(Effect::SaveSettings(self.settings));
            }
        }
        ErrCode::None
    }
}
