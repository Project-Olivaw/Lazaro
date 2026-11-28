//! IMU support for Lázaro.
//!
//! * [`driver`] — the MPU-6xxx family over async I2C. The GY-6500 (MPU-6500), the GY-91
//!   (MPU-9250 + BMP280) and the MPU-6050 share the accel/gyro register map; only WHO_AM_I and the
//!   separate accel low-pass register (6500/9250) differ.
//! * [`calib`] — gyro-bias and "level" (mount tilt) calibration from samples taken while still.
//! * [`tilt`] — integer upright/fallen tests for the supervisor and the telemetry pitch.
#![no_std]

pub mod calib;
pub mod driver;
pub mod regs;
pub mod tilt;

pub use driver::{Chip, Config, Error, Mpu6x, Sample};
