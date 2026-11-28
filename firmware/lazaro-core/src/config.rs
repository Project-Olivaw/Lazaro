//! Every supervisor tunable, with its unit in the name.

/// Control period.
pub const TICK_MS: u32 = lazaro_params::TICK_MS;
/// Tilt beyond 60° for this long ⇒ fallen.
pub const FALL_CONFIRM_MS: u32 = 300;
/// Flat (< 12°) and quiet for this long ⇒ standing (get-up succeeded).
pub const STAND_CONFIRM_MS: u32 = 1000;
/// Lying still for this long before auto get-up starts.
pub const AUTO_DELAY_MS: u32 = 800;
/// After a commanded lie-down, wait longer before auto get-up (it was asked to lie down!).
pub const AUTO_AFTER_LIE_DOWN_MS: u32 = 3000;
/// A get-up attempt that has not succeeded by now has failed.
pub const GETUP_TIMEOUT_MS: u32 = 6000;
/// Failed attempts in a row before giving up (protects the MG90S from stalling forever).
pub const MAX_GETUP_ATTEMPTS: u8 = 3;
/// Lie-down: tipped beyond 60° this long ⇒ done (the policy hands over to `Fallen`).
pub const LIE_DONE_MS: u32 = 200;
/// Lie-down gives up after this.
pub const LIE_TIMEOUT_MS: u32 = 5000;
/// Wave ends by itself after this.
pub const WAVE_MAX_MS: u32 = 30_000;
/// Lean ends by itself after this.
pub const LEAN_MAX_MS: u32 = 120_000;
/// Lean target returns to 0 if the phone stops sending inputs for this long (deadman).
pub const LEAN_DEADMAN_MS: u32 = 1000;
/// HIL: no action for this long ⇒ hold the pose and raise a link fault.
pub const HIL_DEADMAN_MS: u32 = 250;
/// Wake: J2 is powered this long after J1 (halves the inrush on USB).
pub const WAKE_STAGGER_MS: u32 = 400;
/// Wake: then hold this long before reporting idle.
pub const WAKE_SETTLE_MS: u32 = 400;
/// Consecutive missing IMU samples (ticks) before an IMU fault.
pub const IMU_MISS_LIMIT: u32 = 10;
/// Quiet = |gyro| below this, Q12 of (rad/s ÷ 8): 512 = 1 rad/s.
pub const QUIET_GYRO_Q12: i64 = 512;
/// Ticks averaged by a calibration.
pub const CALIB_TICKS: u32 = lazaro_imu::calib::CALIB_SAMPLES;
/// Boot gyro calibration retries before falling back to zero bias.
pub const BOOT_GYRO_TRIES: u8 = 5;
/// Largest pulse trim accepted.
pub const TRIM_MAX_US: i32 = 250;
