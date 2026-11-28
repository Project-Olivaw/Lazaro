//! Calibration from samples taken while the robot is still.
//!
//! Gyro bias: the mean of N samples, rejected if the robot moved (span too large).
//! Level: the mean accel while the base sits flat defines "up"; we compute the rotation that maps
//! it onto +z and fold it into the sensor→base mount matrix. This runs once, on request, outside
//! the control path, so it may use soft-float (`libm`).

use crate::tilt::Q14_ONE;

/// Samples averaged by a calibration (1 s at 100 Hz).
pub const CALIB_SAMPLES: u32 = 100;
/// Largest gyro excursion (raw counts) accepted as "still": ≈ 3 °/s at ±500 °/s.
pub const STILL_GYRO_SPAN: i32 = 200;
/// Largest accel excursion (raw counts) accepted as "still": ≈ 0.05 g at ±4 g.
pub const STILL_ACCEL_SPAN: i32 = 410;

/// Why a calibration was rejected.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CalibError {
    /// The robot moved.
    Moved,
    /// The accel reading is far from 1 g or points down (robot not flat / IMU upside down).
    NotLevel,
}

/// Running mean + span over 3 axes.
#[derive(Debug, Clone, Copy)]
pub struct Averager {
    sum: [i64; 3],
    min: [i32; 3],
    max: [i32; 3],
    n: u32,
}

impl Default for Averager {
    fn default() -> Self {
        Self { sum: [0; 3], min: [i32::MAX; 3], max: [i32::MIN; 3], n: 0 }
    }
}

impl Averager {
    /// Add one sample.
    pub fn add(&mut self, v: [i16; 3]) {
        for k in 0..3 {
            let x = i32::from(v[k]);
            self.sum[k] += i64::from(x);
            self.min[k] = self.min[k].min(x);
            self.max[k] = self.max[k].max(x);
        }
        self.n += 1;
    }

    /// Samples so far.
    #[must_use]
    pub fn count(&self) -> u32 {
        self.n
    }

    /// Mean (rounded to nearest).
    #[must_use]
    pub fn mean(&self) -> [i32; 3] {
        let n = i64::from(self.n.max(1));
        self.sum.map(|s| if s >= 0 { (s + n / 2) / n } else { -((-s + n / 2) / n) } as i32)
    }

    /// Largest max − min over the axes.
    #[must_use]
    pub fn span(&self) -> i32 {
        (0..3).map(|k| self.max[k].saturating_sub(self.min[k])).max().unwrap_or(0)
    }
}

/// Gyro bias from an averager filled while still.
///
/// # Errors
///
/// [`CalibError::Moved`] if the gyro span exceeds [`STILL_GYRO_SPAN`].
pub fn gyro_bias(avg: &Averager) -> Result<[i16; 3], CalibError> {
    if avg.span() > STILL_GYRO_SPAN {
        return Err(CalibError::Moved);
    }
    Ok(avg.mean().map(|m| m.clamp(i32::from(i16::MIN), i32::from(i16::MAX)) as i16))
}

/// New sensor→base mount (Q14) such that the averaged accel (`accel_mean_raw`, chip frame) maps to
/// +z through `current` followed by the level correction.
///
/// # Errors
///
/// [`CalibError::Moved`] if the accel span is too large, [`CalibError::NotLevel`] if the reading is
/// not ~1 g or the correction exceeds 30° (the board is mounted wrong — fix `mount_rotation`).
pub fn level_mount(
    avg: &Averager,
    current: &[[i32; 3]; 3],
    accel_lsb_per_g: i32,
) -> Result<[[i32; 3]; 3], CalibError> {
    if avg.span() > STILL_ACCEL_SPAN {
        return Err(CalibError::Moved);
    }
    let m = avg.mean();
    let cur = current.map(|r| r.map(|v| v as f32 / Q14_ONE as f32));
    let raw = [m[0] as f32, m[1] as f32, m[2] as f32];
    // Gravity direction in the current base frame.
    let mut g = [0f32; 3];
    for (i, gi) in g.iter_mut().enumerate() {
        *gi = cur[i][0] * raw[0] + cur[i][1] * raw[1] + cur[i][2] * raw[2];
    }
    let norm = libm::sqrtf(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
    let one_g = accel_lsb_per_g as f32;
    if norm < 0.8 * one_g || norm > 1.2 * one_g {
        return Err(CalibError::NotLevel);
    }
    let v = [g[0] / norm, g[1] / norm, g[2] / norm];
    // Rotation taking v onto z: axis = v × z, cos = v·z.
    let c = v[2];
    if c < libm::cosf(30f32.to_radians()) {
        return Err(CalibError::NotLevel);
    }
    let (ax, ay) = (v[1], -v[0]);
    let s = libm::sqrtf(ax * ax + ay * ay);
    let r = if s < 1e-6 {
        [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
    } else {
        let (kx, ky) = (ax / s, ay / s);
        let t = 1.0 - c;
        // Rodrigues with k = (kx, ky, 0).
        [
            [c + kx * kx * t, kx * ky * t, ky * s],
            [kx * ky * t, c + ky * ky * t, -kx * s],
            [-ky * s, kx * s, c],
        ]
    };
    let mut out = [[0i32; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            let v: f32 = (0..3).map(|k| r[i][k] * cur[k][j]).sum();
            out[i][j] = libm::roundf(v * Q14_ONE as f32) as i32;
        }
    }
    Ok(out)
}
