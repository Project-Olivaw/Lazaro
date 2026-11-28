//! Enumerations and the state message.

/// What the robot is doing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Mode {
    /// No PWM: servos free.
    #[default]
    Limp,
    /// Powering the servos one at a time.
    Waking,
    /// Holding the last targets.
    Idle,
    /// Running a skill's policy.
    Skill,
    /// Lying on its side (auto get-up may follow).
    Fallen,
    /// Running the get-up policy on its own.
    GettingUp,
    /// Actions come from the Mac (hardware-in-the-loop).
    Hil,
    /// Averaging the IMU (keep still).
    Calibrating,
    /// Stopped after a fault; send `limp`/`wake` to recover.
    Fault,
}

impl Mode {
    /// Wire name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Limp => "limp",
            Self::Waking => "waking",
            Self::Idle => "idle",
            Self::Skill => "skill",
            Self::Fallen => "fallen",
            Self::GettingUp => "getting_up",
            Self::Hil => "hil",
            Self::Calibrating => "calibrating",
            Self::Fault => "fault",
        }
    }
}

/// Last fault.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Fault {
    /// None.
    #[default]
    None,
    /// The IMU stopped answering.
    Imu,
    /// Three get-up attempts in a row failed (servo protection).
    GetupFailed,
    /// The last reset was a brown-out (USB could not supply the servos).
    Brownout,
    /// The HIL/deadman link went quiet.
    Link,
}

impl Fault {
    /// Wire name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Imu => "imu",
            Self::GetupFailed => "getup_failed",
            Self::Brownout => "brownout",
            Self::Link => "link",
        }
    }
}

/// Events pushed to clients.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EventKind {
    /// Booted (`a` = reset reason index).
    Boot,
    /// Fell over (`a` = side: +1 / -1).
    Fell,
    /// Stood up (`a` = get-up time in ms).
    StoodUp,
    /// A get-up attempt timed out (`a` = attempt number).
    GetupFailed,
    /// A skill finished (`a` = skill id).
    SkillDone,
    /// A fault was raised (`a` = fault index).
    Fault,
    /// A calibration finished (`a` = 0 level, 1 gyro).
    Calibrated,
}

impl EventKind {
    /// Wire name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Boot => "boot",
            Self::Fell => "fell",
            Self::StoodUp => "stood_up",
            Self::GetupFailed => "getup_failed",
            Self::SkillDone => "skill_done",
            Self::Fault => "fault",
            Self::Calibrated => "calibrated",
        }
    }
}

/// Why the chip last reset.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum ResetReason {
    /// Power applied.
    #[default]
    PowerOn,
    /// Supply sagged below the brown-out threshold.
    Brownout,
    /// A watchdog fired.
    Watchdog,
    /// Panic handler / software reset.
    Software,
    /// Anything else.
    Other,
}

impl ResetReason {
    /// Wire name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::PowerOn => "poweron",
            Self::Brownout => "brownout",
            Self::Watchdog => "watchdog",
            Self::Software => "software",
            Self::Other => "other",
        }
    }
}

/// `ack.err` codes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrCode {
    /// Success.
    None,
    /// Unknown `op`.
    UnknownOp,
    /// Unknown or untrained skill.
    BadSkill,
    /// Missing/out-of-range argument.
    BadArg,
    /// Not now (e.g. calibrating).
    Busy,
    /// In fault: clear it first.
    Fault,
    /// Not available on this build.
    Unavailable,
}

impl ErrCode {
    /// Wire name (`""` for success).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::None => "",
            Self::UnknownOp => "unknown_op",
            Self::BadSkill => "bad_skill",
            Self::BadArg => "bad_arg",
            Self::Busy => "busy",
            Self::Fault => "fault",
            Self::Unavailable => "unavailable",
        }
    }
}

/// One catalogue entry in `hello`.
#[derive(Debug, Clone, Copy)]
pub struct SkillInfo {
    /// Skill id.
    pub id: u8,
    /// Name.
    pub name: &'static str,
    /// Title.
    pub title: &'static str,
    /// Passed the catalogue bar.
    pub catalog: bool,
}

/// The periodic `state` message (field order is the wire order).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct StateMsg {
    /// Uptime.
    pub ms: u32,
    /// Mode.
    pub mode: Mode,
    /// Running skill name (`""` if none).
    pub skill: &'static str,
    /// Auto get-up enabled.
    pub auto: bool,
    /// Tilt in the plane of motion (+ = towards +x), centidegrees.
    pub pitch_cdeg: i32,
    /// Base-frame accel, Q12 g.
    pub acc: [i32; 3],
    /// Base-frame gyro, Q12 (rad/s ÷ 8).
    pub gyr: [i32; 3],
    /// Joint targets, centidegrees.
    pub tgt: [i32; 2],
    /// Falls since boot / stats reset.
    pub falls: u32,
    /// Successful get-ups.
    pub getups: u32,
    /// Failed get-up attempts.
    pub fails: u32,
    /// Last get-up time (ms, 0 = none yet).
    pub last_ms: u32,
    /// Best get-up time (ms, 0 = none yet).
    pub best_ms: u32,
    /// Fault.
    pub fault: Fault,
    /// Last policy inference time (µs).
    pub infer_us: u32,
    /// Station RSSI (dBm, 0 = not connected).
    pub rssi: i32,
    /// Reset reason.
    pub reset: ResetReason,
}
