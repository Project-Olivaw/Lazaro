//! Upright / fallen tests on the base-frame accel (Q12 g), integer only (control path), plus a
//! soft-float pitch for telemetry.

/// 1.0 in Q14 (mount matrices).
pub const Q14_ONE: i32 = 1 << 14;

/// cos²(θ) in Q12, precomputed: the supervisor compares az² against cos²·|a|² (no sqrt).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CosSq(pub i64);

impl CosSq {
    /// cos²(12°) — "flat on its base".
    pub const STAND: Self = Self(3919);
    /// cos²(60°) — beyond this the robot has fallen.
    pub const FALLEN: Self = Self(1024);
}

/// The base normal is within θ of vertical (and pointing up).
#[must_use]
pub fn within(acc_q12: [i32; 3], c: CosSq) -> bool {
    let [x, y, z] = acc_q12.map(i64::from);
    let n2 = x * x + y * y + z * z;
    z > 0 && (z * z) << 12 >= c.0 * n2
}

/// Tilted beyond θ (or upside down).
#[must_use]
pub fn beyond(acc_q12: [i32; 3], c: CosSq) -> bool {
    !within(acc_q12, c)
}

/// Which side it lies on: +1 when the base tipped towards +x, −1 towards −x.
#[must_use]
pub fn side(acc_q12: [i32; 3]) -> i32 {
    // The accelerometer reads world-up. When the base normal tips towards +x, world-up seen
    // from the base leans towards −x, so a negative x reading means "fell towards +x".
    if acc_q12[0] <= 0 { 1 } else { -1 }
}

/// Signed tilt in the plane of motion, centidegrees (+ = towards +x). Telemetry only.
#[must_use]
pub fn pitch_cdeg(acc_q12: [i32; 3]) -> i32 {
    let p = libm::atan2f(-acc_q12[0] as f32, acc_q12[2] as f32);
    libm::roundf(p.to_degrees() * 100.0) as i32
}
