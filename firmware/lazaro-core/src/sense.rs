//! What the supervisor derives from one IMU sample: base-frame accel/gyro (Q12) and the tilt tests.

use lazaro_imu::tilt::{self, CosSq};
use lazaro_policy::obs::{MountQ14, Scales, accel_base_q12, rotate};
use lazaro_policy::runner::ImuRaw;

use crate::config::QUIET_GYRO_Q12;

/// The robot's posture this tick.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Sense {
    /// Base-frame accel, Q12 g.
    pub acc: [i32; 3],
    /// Base-frame gyro (bias removed), Q12 of rad/s ÷ 8.
    pub gyr: [i32; 3],
}

impl Sense {
    /// From a raw sample.
    #[must_use]
    pub fn from_raw(imu: ImuRaw, bias: [i16; 3], mount: &MountQ14) -> Self {
        let sc = Scales::ROBOT;
        let acc = accel_base_q12(imu.accel, mount, &sc);
        let g = [
            i32::from(imu.gyro[0]) - i32::from(bias[0]),
            i32::from(imu.gyro[1]) - i32::from(bias[1]),
            i32::from(imu.gyro[2]) - i32::from(bias[2]),
        ];
        let gyr = rotate(mount, g).map(|v| (v * sc.gyro_mul) >> 16);
        Self { acc, gyr }
    }

    /// |gyro| below the quiet threshold.
    #[must_use]
    pub fn quiet(&self) -> bool {
        let [x, y, z] = self.gyr.map(i64::from);
        x * x + y * y + z * z < QUIET_GYRO_Q12 * QUIET_GYRO_Q12
    }

    /// Flat on its base (< 12°).
    #[must_use]
    pub fn flat(&self) -> bool {
        tilt::within(self.acc, CosSq::STAND)
    }

    /// Tilted beyond 60°.
    #[must_use]
    pub fn tipped(&self) -> bool {
        tilt::beyond(self.acc, CosSq::FALLEN)
    }

    /// +1 / −1: which side it is (or would be) lying on.
    #[must_use]
    pub fn side(&self) -> i32 {
        tilt::side(self.acc)
    }

    /// Telemetry tilt (centidegrees).
    #[must_use]
    pub fn pitch_cdeg(&self) -> i32 {
        tilt::pitch_cdeg(self.acc)
    }
}
