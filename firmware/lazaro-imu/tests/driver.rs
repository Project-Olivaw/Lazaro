//! The driver against a scripted I2C bus.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

use embassy_futures::block_on;
use embedded_hal_mock::eh1::delay::NoopDelay;
use embedded_hal_mock::eh1::i2c::{Mock, Transaction as T};
use lazaro_imu::driver::{Chip, Config, Error, Mpu6x};
use lazaro_imu::regs;

const ADDR: u8 = 0x68;

#[test]
fn probes_and_initialises_an_mpu6500() {
    let cfg = Config::ROBOT;
    let expect = [
        T::write_read(ADDR, vec![regs::WHO_AM_I], vec![0x70]),
        T::write(ADDR, vec![regs::PWR_MGMT_1, 0x80]),
        T::write(ADDR, vec![regs::PWR_MGMT_1, 0x01]),
        T::write(ADDR, vec![regs::PWR_MGMT_2, 0x00]),
        T::write(ADDR, vec![regs::SMPLRT_DIV, 9]),
        T::write(ADDR, vec![regs::CONFIG, 3]),
        T::write(ADDR, vec![regs::GYRO_CONFIG, 1 << 3]),
        T::write(ADDR, vec![regs::ACCEL_CONFIG, 1 << 3]),
        T::write(ADDR, vec![regs::ACCEL_CONFIG2, 3]),
        T::write_read(ADDR, vec![regs::ACCEL_XOUT_H], vec![0x00, 0x10, 0xFF, 0xF0, 0x20, 0x00, 0x01, 0x02, 0x00, 0x05, 0xFF, 0xFB, 0x80, 0x00]),
    ];
    let mut bus = Mock::new(&expect);
    block_on(async {
        let mut imu = Mpu6x::probe(bus.clone(), ADDR).await.map_err(|(_, e)| e).unwrap();
        assert_eq!(imu.chip(), Chip::Mpu6500);
        imu.init(cfg, &mut NoopDelay::new()).await.unwrap();
        let s = imu.read().await.unwrap();
        assert_eq!(s.accel, [16, -16, 8192]);
        assert_eq!(s.temp, 0x0102);
        assert_eq!(s.gyro, [5, -5, i16::MIN]);
    });
    bus.done();
}

#[test]
fn mpu6050_skips_the_accel_dlpf_register() {
    let expect = [
        T::write_read(ADDR, vec![regs::WHO_AM_I], vec![0x68]),
        T::write(ADDR, vec![regs::PWR_MGMT_1, 0x80]),
        T::write(ADDR, vec![regs::PWR_MGMT_1, 0x01]),
        T::write(ADDR, vec![regs::PWR_MGMT_2, 0x00]),
        T::write(ADDR, vec![regs::SMPLRT_DIV, 9]),
        T::write(ADDR, vec![regs::CONFIG, 3]),
        T::write(ADDR, vec![regs::GYRO_CONFIG, 1 << 3]),
        T::write(ADDR, vec![regs::ACCEL_CONFIG, 1 << 3]),
    ];
    let mut bus = Mock::new(&expect);
    block_on(async {
        let mut imu = Mpu6x::probe(bus.clone(), ADDR).await.map_err(|(_, e)| e).unwrap();
        assert_eq!(imu.chip(), Chip::Mpu6050);
        imu.init(Config::ROBOT, &mut NoopDelay::new()).await.unwrap();
    });
    bus.done();
}

#[test]
fn gy91_reports_mpu9250_and_foreign_chips_are_rejected() {
    assert_eq!(Chip::from_who_am_i(0x71), Some(Chip::Mpu9250));
    assert_eq!(Chip::from_who_am_i(0x73), Some(Chip::Mpu9255));
    // A BMP280 (0x58) or anything else must not be mistaken for the IMU.
    let expect = [T::write_read(ADDR, vec![regs::WHO_AM_I], vec![0x58])];
    let mut bus = Mock::new(&expect);
    let r = block_on(Mpu6x::probe(bus.clone(), ADDR));
    assert!(matches!(r, Err((_, Error::UnknownChip(0x58)))));
    bus.done();
}

#[test]
fn accepted_who_am_i_matches_params() {
    for v in lazaro_params::IMU_WHO_AM_I {
        assert!(Chip::from_who_am_i(v).is_some(), "{v:#x}");
    }
}
