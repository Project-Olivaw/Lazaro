//! Register map (shared by MPU-6050 / 6500 / 9250 / 9255).
#![allow(missing_docs)]

pub const SMPLRT_DIV: u8 = 0x19;
pub const CONFIG: u8 = 0x1A;
pub const GYRO_CONFIG: u8 = 0x1B;
pub const ACCEL_CONFIG: u8 = 0x1C;
/// MPU-6500/9250 only: accel DLPF.
pub const ACCEL_CONFIG2: u8 = 0x1D;
pub const INT_PIN_CFG: u8 = 0x37;
pub const ACCEL_XOUT_H: u8 = 0x3B;
pub const USER_CTRL: u8 = 0x6A;
pub const PWR_MGMT_1: u8 = 0x6B;
pub const PWR_MGMT_2: u8 = 0x6C;
pub const WHO_AM_I: u8 = 0x75;

/// PWR_MGMT_1: device reset.
pub const RESET: u8 = 0x80;
/// PWR_MGMT_1: PLL with the X gyro as clock source.
pub const CLK_PLL: u8 = 0x01;
