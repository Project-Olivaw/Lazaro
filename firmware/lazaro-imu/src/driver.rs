//! MPU-6xxx over `embedded-hal-async` I2C.

use embedded_hal_async::delay::DelayNs;
use embedded_hal_async::i2c::I2c;

use crate::regs;

/// Which chip answered.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Chip {
    /// InvenSense MPU-6050 (GY-521).
    Mpu6050,
    /// MPU-6500 (GY-6500).
    Mpu6500,
    /// MPU-9250 (GY-91 / GY-9250) — the magnetometer is not used.
    Mpu9250,
    /// MPU-9255.
    Mpu9255,
}

impl Chip {
    /// From the WHO_AM_I register.
    #[must_use]
    pub const fn from_who_am_i(v: u8) -> Option<Self> {
        match v {
            0x68 => Some(Self::Mpu6050),
            0x70 => Some(Self::Mpu6500),
            0x71 => Some(Self::Mpu9250),
            0x73 => Some(Self::Mpu9255),
            _ => None,
        }
    }

    /// Human name.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Mpu6050 => "MPU6050",
            Self::Mpu6500 => "MPU6500",
            Self::Mpu9250 => "MPU9250",
            Self::Mpu9255 => "MPU9255",
        }
    }

    /// Has the separate accel DLPF register (0x1D).
    #[must_use]
    pub const fn has_accel_config2(self) -> bool {
        !matches!(self, Self::Mpu6050)
    }
}

/// Driver error.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error<E> {
    /// Bus error (no ACK: wrong address, no pull-ups, NCS floating on a GY-91…).
    Bus(E),
    /// Something answered, but not an MPU-6xxx (the value read).
    UnknownChip(u8),
}

/// Full-scale and filter configuration (register codes, see `lazaro_params`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Config {
    /// ACCEL_CONFIG FS code (1 = ±4 g).
    pub accel_fs: u8,
    /// GYRO_CONFIG FS code (1 = ±500 °/s).
    pub gyro_fs: u8,
    /// DLPF code for gyro and accel (3 ≈ 41–45 Hz).
    pub dlpf: u8,
    /// Output rate = 1 kHz / (1 + div).
    pub sample_div: u8,
}

impl Config {
    /// What the simulator assumes (params.toml).
    pub const ROBOT: Self = Self {
        accel_fs: lazaro_params::IMU_ACCEL_FS,
        gyro_fs: lazaro_params::IMU_GYRO_FS,
        dlpf: lazaro_params::IMU_DLPF,
        sample_div: (1000 / lazaro_params::IMU_HZ - 1) as u8,
    };
}

/// One reading, raw counts, chip frame.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Sample {
    /// Accelerometer.
    pub accel: [i16; 3],
    /// Gyro.
    pub gyro: [i16; 3],
    /// Die temperature (raw).
    pub temp: i16,
}

/// The driver.
pub struct Mpu6x<I> {
    i2c: I,
    addr: u8,
    chip: Chip,
}

impl<I: I2c> Mpu6x<I> {
    /// Read WHO_AM_I at `addr` and identify the chip.
    ///
    /// # Errors
    ///
    /// [`Error::Bus`] if nothing ACKs, [`Error::UnknownChip`] for a foreign WHO_AM_I.
    pub async fn probe(mut i2c: I, addr: u8) -> Result<Self, (I, Error<I::Error>)> {
        let mut who = [0u8];
        if let Err(e) = i2c.write_read(addr, &[regs::WHO_AM_I], &mut who).await {
            return Err((i2c, Error::Bus(e)));
        }
        match Chip::from_who_am_i(who[0]) {
            Some(chip) => Ok(Self { i2c, addr, chip }),
            None => Err((i2c, Error::UnknownChip(who[0]))),
        }
    }

    /// The identified chip.
    #[must_use]
    pub fn chip(&self) -> Chip {
        self.chip
    }

    async fn write(&mut self, reg: u8, v: u8) -> Result<(), Error<I::Error>> {
        self.i2c.write(self.addr, &[reg, v]).await.map_err(Error::Bus)
    }

    /// Reset, wake on the PLL clock, set rate, ranges and low-pass filters.
    ///
    /// # Errors
    ///
    /// [`Error::Bus`] on any failed write.
    pub async fn init(&mut self, cfg: Config, delay: &mut impl DelayNs) -> Result<(), Error<I::Error>> {
        self.write(regs::PWR_MGMT_1, regs::RESET).await?;
        delay.delay_ms(100).await;
        self.write(regs::PWR_MGMT_1, regs::CLK_PLL).await?;
        self.write(regs::PWR_MGMT_2, 0).await?;
        self.write(regs::SMPLRT_DIV, cfg.sample_div).await?;
        self.write(regs::CONFIG, cfg.dlpf & 0x07).await?;
        self.write(regs::GYRO_CONFIG, (cfg.gyro_fs & 0x03) << 3).await?;
        self.write(regs::ACCEL_CONFIG, (cfg.accel_fs & 0x03) << 3).await?;
        if self.chip.has_accel_config2() {
            self.write(regs::ACCEL_CONFIG2, cfg.dlpf & 0x07).await?;
        }
        delay.delay_ms(20).await;
        Ok(())
    }

    /// Burst-read accel, temperature and gyro (14 bytes from ACCEL_XOUT_H).
    ///
    /// # Errors
    ///
    /// [`Error::Bus`] if the transfer fails.
    pub async fn read(&mut self) -> Result<Sample, Error<I::Error>> {
        let mut b = [0u8; 14];
        self.i2c.write_read(self.addr, &[regs::ACCEL_XOUT_H], &mut b).await.map_err(Error::Bus)?;
        Ok(decode(&b))
    }

    /// Give the bus back.
    pub fn release(self) -> I {
        self.i2c
    }
}

/// Big-endian burst → sample.
#[must_use]
pub fn decode(b: &[u8; 14]) -> Sample {
    let w = |i: usize| i16::from_be_bytes([b[i], b[i + 1]]);
    Sample { accel: [w(0), w(2), w(4)], temp: w(6), gyro: [w(8), w(10), w(12)] }
}
