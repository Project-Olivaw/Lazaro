//! Calibration and tilt maths.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

use lazaro_imu::calib::{Averager, CalibError, gyro_bias, level_mount};
use lazaro_imu::tilt::{CosSq, beyond, pitch_cdeg, side, within};

const ID: [[i32; 3]; 3] = [[16384, 0, 0], [0, 16384, 0], [0, 0, 16384]];

#[test]
fn gyro_bias_is_the_mean_when_still() {
    let mut a = Averager::default();
    for k in 0..100 {
        a.add([20 + (k % 3) as i16, -7, 3]);
    }
    assert_eq!(gyro_bias(&a).unwrap(), [21, -7, 3]);
}

#[test]
fn gyro_bias_rejects_motion() {
    let mut a = Averager::default();
    a.add([0, 0, 0]);
    a.add([900, 0, 0]);
    assert_eq!(gyro_bias(&a), Err(CalibError::Moved));
}

#[test]
fn level_corrects_a_small_tilt() {
    // Chip tilted ~5° about y: accel reads (sin5°, 0, cos5°) g at ±4 g (8192 LSB/g).
    let (s, c) = (5f64.to_radians().sin(), 5f64.to_radians().cos());
    let mut a = Averager::default();
    for _ in 0..100 {
        a.add([(s * 8192.0) as i16, 0, (c * 8192.0) as i16]);
    }
    let m = level_mount(&a, &ID, 8192).unwrap();
    // Applying the new mount to the reading must give (≈0, 0, ≈1 g).
    let v = [(s * 8192.0) as i32, 0, (c * 8192.0) as i32];
    let out: Vec<i32> = m.iter().map(|r| (r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) >> 14).collect();
    assert!(out[0].abs() < 15 && out[1].abs() < 15, "{out:?}");
    assert!((out[2] - 8192).abs() < 15, "{out:?}");
}

#[test]
fn level_rejects_a_robot_on_its_side() {
    let mut a = Averager::default();
    for _ in 0..10 {
        a.add([-8100, 0, 1200]);
    }
    assert_eq!(level_mount(&a, &ID, 8192), Err(CalibError::NotLevel));
}

#[test]
fn tilt_tests_agree_with_the_simulator_poses() {
    let upright = [0, 0, 4096];
    let fallen_pos = [-4051, 0, -601]; // sim: fell towards +x (pitch ≈ +98°)
    assert!(within(upright, CosSq::STAND));
    assert!(beyond(fallen_pos, CosSq::FALLEN));
    assert_eq!(side(fallen_pos), 1);
    assert_eq!(side([4051, 0, -601]), -1);
    assert!((pitch_cdeg(fallen_pos) - 9844).abs() < 20, "{}", pitch_cdeg(fallen_pos));
    // 10° is standing, 15° is not, 50° is not fallen, 70° is.
    let at = |deg: f64| [(-deg.to_radians().sin() * 4096.0) as i32, 0, (deg.to_radians().cos() * 4096.0) as i32];
    assert!(within(at(10.0), CosSq::STAND));
    assert!(!within(at(15.0), CosSq::STAND));
    assert!(within(at(50.0), CosSq::FALLEN));
    assert!(beyond(at(70.0), CosSq::FALLEN));
}
