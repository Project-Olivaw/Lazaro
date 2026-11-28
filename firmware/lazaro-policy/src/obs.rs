//! Observation frames. Mirror of `lazaro_sim.obs` (fixtures/obs.json).
//!
//! Frame (Q12): accel in the base frame (g, ±2) · gyro (rad/s ÷ 8, ±1.5) · last targets (÷ 90°) ·
//! last action · 3 command inputs. The policy input is the last `HISTORY` frames, newest first.

use lazaro_params::{ACCEL_MUL, FRAME_LEN, GYRO_MUL, HISTORY, N_COMMAND, OBS_LEN, TARGET_MUL};

use crate::fixed::{ONE, sat16};

/// Q14 rotation (rows), sensor → base.
pub type MountQ14 = [[i32; 3]; 3];
/// One frame.
pub type Frame = [i16; FRAME_LEN];

const ACCEL_CLAMP: i32 = 2 * ONE;
const GYRO_CLAMP: i32 = 3 * ONE / 2;
const MOUNT_SHIFT: u32 = 14;

/// Scale multipliers (×2⁻¹⁶); the defaults come from params.toml.
#[derive(Debug, Clone, Copy)]
pub struct Scales {
    /// Raw accel → Q12 g.
    pub accel_mul: i32,
    /// Raw gyro → Q12 (rad/s ÷ 8).
    pub gyro_mul: i32,
    /// Centidegrees → Q12 (÷ 90°).
    pub target_mul: i32,
}

impl Scales {
    /// The robot's scales.
    pub const ROBOT: Self = Self { accel_mul: ACCEL_MUL, gyro_mul: GYRO_MUL, target_mul: TARGET_MUL };
}

/// `m · v` with a Q14 matrix (floor shift).
#[must_use]
pub fn rotate(m: &MountQ14, v: [i32; 3]) -> [i32; 3] {
    let mut out = [0; 3];
    for (o, row) in out.iter_mut().zip(m) {
        *o = (row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) >> MOUNT_SHIFT;
    }
    out
}

/// Everything one frame is made of.
#[derive(Debug, Clone, Copy)]
pub struct FrameInputs<'a> {
    /// Raw accelerometer counts (chip frame).
    pub accel_raw: [i16; 3],
    /// Raw gyro counts (chip frame).
    pub gyro_raw: [i16; 3],
    /// Gyro bias measured at boot (raw counts).
    pub gyro_bias_raw: [i16; 3],
    /// Sensor → base rotation.
    pub mount: &'a MountQ14,
    /// Last commanded targets.
    pub targets_cdeg: [i32; 2],
    /// Last action.
    pub action_q12: [i32; 2],
    /// Command inputs.
    pub command_q12: [i16; N_COMMAND],
}

/// Build one Q12 frame.
#[must_use]
pub fn build_frame(i: &FrameInputs<'_>, sc: &Scales) -> Frame {
    let acc = rotate(i.mount, i.accel_raw.map(i32::from));
    let gyr = rotate(
        i.mount,
        [
            i32::from(i.gyro_raw[0]) - i32::from(i.gyro_bias_raw[0]),
            i32::from(i.gyro_raw[1]) - i32::from(i.gyro_bias_raw[1]),
            i32::from(i.gyro_raw[2]) - i32::from(i.gyro_bias_raw[2]),
        ],
    );
    let mut f = [0i16; FRAME_LEN];
    for k in 0..3 {
        f[k] = sat16(((acc[k] * sc.accel_mul) >> 16).clamp(-ACCEL_CLAMP, ACCEL_CLAMP));
        f[3 + k] = sat16(((gyr[k] * sc.gyro_mul) >> 16).clamp(-GYRO_CLAMP, GYRO_CLAMP));
    }
    for j in 0..2 {
        f[6 + j] = sat16(((i.targets_cdeg[j] * sc.target_mul) >> 16).clamp(-ONE, ONE));
        f[8 + j] = sat16(i.action_q12[j].clamp(-ONE, ONE));
    }
    for c in 0..N_COMMAND {
        f[10 + c] = sat16(i32::from(i.command_q12[c]).clamp(-ONE, ONE));
    }
    f
}

/// Base-frame accel (Q12 g) from a raw sample — used by the supervisor (tilt, fall detection).
#[must_use]
pub fn accel_base_q12(accel_raw: [i16; 3], mount: &MountQ14, sc: &Scales) -> [i32; 3] {
    rotate(mount, accel_raw.map(i32::from)).map(|a| (a * sc.accel_mul) >> 16)
}

/// The last `HISTORY` frames, newest first.
#[derive(Debug, Clone)]
pub struct History {
    frames: [Frame; HISTORY],
}

impl Default for History {
    fn default() -> Self {
        Self { frames: [[0; FRAME_LEN]; HISTORY] }
    }
}

impl History {
    /// Every slot = `f` (a skill starts with a full, constant history, like the simulator's reset).
    pub fn reset(&mut self, f: &Frame) {
        self.frames = [*f; HISTORY];
    }

    /// Insert the newest frame.
    pub fn push(&mut self, f: &Frame) {
        self.frames.copy_within(0..HISTORY - 1, 1);
        self.frames[0] = *f;
    }

    /// The policy input.
    #[must_use]
    pub fn flat(&self) -> [i16; OBS_LEN] {
        let mut out = [0i16; OBS_LEN];
        for (k, f) in self.frames.iter().enumerate() {
            out[k * FRAME_LEN..(k + 1) * FRAME_LEN].copy_from_slice(f);
        }
        out
    }

    /// Newest frame.
    #[must_use]
    pub fn newest(&self) -> &Frame {
        &self.frames[0]
    }
}
