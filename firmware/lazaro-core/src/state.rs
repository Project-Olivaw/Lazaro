//! The supervisor's states (the wire `Mode` is derived from these).

use lazaro_imu::calib::Averager;
use lazaro_policy::PolicyRunner;
use lazaro_policy::catalog::SkillId;
use lazaro_proto::{Fault, Mode};

/// What a calibration measures.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CalKind {
    /// Gyro bias (any posture, keep still).
    Gyro,
    /// Mount tilt (flat on the base, keep still).
    Level,
}

/// Where to go after a calibration.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum After {
    /// Servos off.
    Limp,
    /// Holding the pose.
    Idle,
}

/// Supervisor state.
#[derive(Debug, Clone)]
pub enum State {
    /// Averaging samples while still.
    Calibrating {
        /// What.
        kind: CalKind,
        /// Samples so far.
        avg: Averager,
        /// Next state.
        after: After,
        /// Attempts (boot gyro calibration retries).
        tries: u8,
    },
    /// No pulses.
    Limp,
    /// Powering J1, then J2.
    Waking {
        /// Start time.
        since: u32,
    },
    /// Holding / moving to `goal` through the limiter.
    Idle {
        /// Where the joints are heading.
        goal: [i32; 2],
    },
    /// A skill policy (wave, lean, lie down).
    Skill {
        /// The policy.
        runner: PolicyRunner,
        /// Start time.
        started: u32,
        /// Last live input (lean deadman).
        last_input: u32,
        /// Lie-down: lying-and-quiet since.
        done_since: Option<u32>,
    },
    /// On its side.
    Fallen {
        /// Detected at.
        since: u32,
        /// Still since (auto get-up waits for this).
        quiet_since: Option<u32>,
        /// It was asked to lie down.
        after_lie_down: bool,
    },
    /// Running a get-up policy.
    GettingUp {
        /// The policy (getup or getup_gentle).
        runner: PolicyRunner,
        /// Attempt start.
        started: u32,
        /// Attempt number (1-based).
        attempt: u8,
        /// Flat-and-quiet since.
        stand_since: Option<u32>,
    },
    /// The Mac drives the actions.
    Hil {
        /// Frame builder + limiter.
        runner: PolicyRunner,
        /// Last action received.
        last_act: u32,
    },
    /// Stopped (servos limp) until `wake` / `limp`.
    Fault(Fault),
}

impl State {
    /// The wire mode.
    #[must_use]
    pub fn mode(&self) -> Mode {
        match self {
            Self::Calibrating { .. } => Mode::Calibrating,
            Self::Limp => Mode::Limp,
            Self::Waking { .. } => Mode::Waking,
            Self::Idle { .. } => Mode::Idle,
            Self::Skill { .. } => Mode::Skill,
            Self::Fallen { .. } => Mode::Fallen,
            Self::GettingUp { .. } => Mode::GettingUp,
            Self::Hil { .. } => Mode::Hil,
            Self::Fault(_) => Mode::Fault,
        }
    }

    /// The running skill, if any.
    #[must_use]
    pub fn skill(&self) -> Option<SkillId> {
        match self {
            Self::Skill { runner, .. } | Self::GettingUp { runner, .. } => Some(runner.skill),
            _ => None,
        }
    }

    /// Servos receive pulses in this state (Waking handles its own stagger).
    #[must_use]
    pub fn powered(&self) -> bool {
        !matches!(
            self,
            Self::Limp
                | Self::Fault(_)
                | Self::Calibrating {
                    after: After::Limp,
                    ..
                }
        )
    }
}
