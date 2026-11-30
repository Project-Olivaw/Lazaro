//! `Core`: the seam with the device crate (and the SITL binary). Add to this API; never change an
//! existing signature without updating `lazaro-fw` and `lazaro-sitl` in the same change.

use heapless::{Deque, String};
use lazaro_imu::calib::Averager;
use lazaro_policy::obs::{Frame, FrameInputs, Scales, build_frame};
use lazaro_policy::runner::ImuRaw;
use lazaro_proto::parse::{PASS_LEN, SSID_LEN};
use lazaro_proto::{EventKind, Fault, ResetReason};

use crate::config::IMU_MISS_LIMIT;
use crate::events::{Event, Events};
use crate::sense::Sense;
use crate::servo::{self, ServoOut};
use crate::settings::Settings;
use crate::state::{After, CalKind, State};
use crate::stats::Stats;

/// Something the device must do outside the control loop.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Effect {
    /// Write these settings to flash.
    SaveSettings(Settings),
    /// Join this network (and remember it).
    WifiConnect {
        /// SSID.
        ssid: String<SSID_LEN>,
        /// Passphrase.
        pass: String<PASS_LEN>,
    },
    /// Reboot into the ROM bootloader.
    Bootloader,
}

/// Facts the device knows at boot.
#[derive(Debug, Clone, Copy)]
pub struct BootInfo {
    /// Why the chip reset.
    pub reset: ResetReason,
    /// IMU chip name, or `None` if it did not answer.
    pub imu: Option<&'static str>,
    /// Firmware version.
    pub fw: &'static str,
    /// Board name.
    pub board: &'static str,
}

/// The robot.
#[derive(Debug)]
pub struct Core {
    pub(crate) state: State,
    pub(crate) settings: Settings,
    pub(crate) gyro_bias: [i16; 3],
    pub(crate) targets: [i32; 2],
    pub(crate) powered: [bool; 2],
    pub(crate) imu: ImuRaw,
    pub(crate) imu_misses: u32,
    pub(crate) sense: Sense,
    pub(crate) frame: Frame,
    pub(crate) stats: Stats,
    pub(crate) events: Events,
    pub(crate) effects: Deque<Effect, 4>,
    pub(crate) now: u32,
    pub(crate) boot: BootInfo,
    pub(crate) fall_since: Option<u32>,
    pub(crate) streaming: bool,
    pub(crate) rssi: i32,
    pub(crate) infer_us: u32,
    pub(crate) fault: Fault,
}

impl Core {
    /// A freshly booted robot: servos limp, gyro calibration first (if the IMU answered).
    #[must_use]
    pub fn new(settings: Settings, boot: BootInfo) -> Self {
        let state = if boot.imu.is_some() {
            State::Calibrating {
                kind: CalKind::Gyro,
                avg: Averager::default(),
                after: After::Limp,
                tries: 0,
            }
        } else {
            State::Limp
        };
        let fault = match (boot.reset, boot.imu) {
            (_, None) => Fault::Imu,
            (ResetReason::Brownout, _) => Fault::Brownout,
            _ => Fault::None,
        };
        let mut core = Self {
            state,
            settings,
            gyro_bias: [0; 3],
            targets: [0; 2],
            powered: [false; 2],
            imu: ImuRaw::default(),
            imu_misses: 0,
            sense: Sense::default(),
            frame: [0; lazaro_params::FRAME_LEN],
            stats: Stats::default(),
            events: Events::default(),
            effects: Deque::new(),
            now: 0,
            boot,
            fall_since: None,
            streaming: false,
            rssi: 0,
            infer_us: 0,
            fault,
        };
        core.events.push(0, EventKind::Boot, boot.reset as i32);
        if fault != Fault::None {
            core.events.push(0, EventKind::Fault, fault as i32);
        }
        core
    }

    /// One 20 ms control tick with the latest IMU sample (`None` if the read failed).
    pub fn tick(&mut self, now_ms: u32, imu: Option<ImuRaw>) -> ServoOut {
        self.now = now_ms;
        match imu {
            Some(s) => {
                self.imu = s;
                self.imu_misses = 0;
                self.sense = Sense::from_raw(s, self.gyro_bias, &self.settings.mount_q14);
            }
            None => self.imu_misses = self.imu_misses.saturating_add(1),
        }
        // Bench mode: booted without an IMU, the servos may still be woken and posed (fall
        // detection off) — wiring the servos before the IMU must be testable. An IMU that was
        // there at boot and then disappears is still a fault (tests/safety.rs).
        let bench =
            self.boot.imu.is_none() && matches!(self.state, State::Waking { .. } | State::Idle { .. });
        if self.imu_ok() || bench || matches!(self.state, State::Limp | State::Fault(_)) {
            self.step();
        } else if self.imu_misses == IMU_MISS_LIMIT {
            self.raise(Fault::Imu);
        }
        self.frame = self.idle_frame();
        servo::output(self.targets, self.settings.trims_us, self.powered)
    }

    /// The IMU answered at boot and is still answering.
    #[must_use]
    pub fn imu_ok(&self) -> bool {
        self.boot.imu.is_some() && self.imu_misses < IMU_MISS_LIMIT
    }

    pub(crate) fn raise(&mut self, f: Fault) {
        self.fault = f;
        self.state = State::Fault(f);
        self.powered = [false; 2];
        self.events.push(self.now, EventKind::Fault, f as i32);
    }

    fn idle_frame(&self) -> Frame {
        if let State::Skill { .. } | State::GettingUp { .. } | State::Hil { .. } = self.state {
            return self.frame;
        }
        let lim = lazaro_policy::limits::Limits::ROBOT;
        build_frame(
            &FrameInputs {
                accel_raw: self.imu.accel,
                gyro_raw: self.imu.gyro,
                gyro_bias_raw: self.gyro_bias,
                mount: &self.settings.mount_q14,
                targets_cdeg: self.targets,
                action_q12: lim.targets_to_action(self.targets),
                command_q12: [0; 3],
            },
            &Scales::ROBOT,
        )
    }

    /// Next event to broadcast.
    pub fn pop_event(&mut self) -> Option<Event> {
        self.events.pop()
    }

    /// Next effect for the device.
    pub fn take_effect(&mut self) -> Option<Effect> {
        self.effects.pop_front()
    }

    /// Effects are waiting.
    #[must_use]
    pub fn has_effects(&self) -> bool {
        !self.effects.is_empty()
    }

    pub(crate) fn effect(&mut self, e: Effect) {
        if self.effects.is_full() {
            self.effects.pop_front();
        }
        let _ = self.effects.push_back(e);
    }

    /// Station RSSI for telemetry (0 = not connected).
    pub fn set_rssi(&mut self, dbm: i32) {
        self.rssi = dbm;
    }

    /// Measured duration of the last `tick` (µs), for telemetry.
    pub fn set_infer_us(&mut self, us: u32) {
        self.infer_us = us;
    }

    /// `sample` lines requested on the USB link.
    #[must_use]
    pub fn streaming(&self) -> bool {
        self.streaming || matches!(self.state, State::Hil { .. })
    }

    /// Current settings.
    #[must_use]
    pub fn settings(&self) -> &Settings {
        &self.settings
    }

    /// The wire mode.
    #[must_use]
    pub fn mode(&self) -> lazaro_proto::Mode {
        self.state.mode()
    }

    /// Current joint targets (centidegrees).
    #[must_use]
    pub fn targets(&self) -> [i32; 2] {
        self.targets
    }

    /// Counters.
    #[must_use]
    pub fn stats(&self) -> Stats {
        self.stats
    }

    /// Measured gyro bias (raw counts).
    #[must_use]
    pub fn gyro_bias(&self) -> [i16; 3] {
        self.gyro_bias
    }

    /// Latest observation frame (Q12).
    #[must_use]
    pub fn frame(&self) -> &Frame {
        &self.frame
    }
}
