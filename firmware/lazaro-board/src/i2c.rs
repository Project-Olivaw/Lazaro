//! The I2C bus (400 kHz; pins per board, see the crate docs): the IMU (MPU-6500 family).
//!
//! The bus sits behind an async mutex so the control loop and an `i2c scan` can both
//! use it; the lock is only held for one transaction, never across unrelated awaits.

use embassy_embedded_hal::shared_bus::asynch::i2c::I2cDevice;
use embassy_sync::blocking_mutex::raw::CriticalSectionRawMutex;
use embassy_sync::mutex::Mutex;
use esp_hal::Async;
use esp_hal::i2c::master::{Config, I2c, SoftwareTimeout};
use esp_hal::gpio::AnyPin;
use esp_hal::peripherals::I2C0;
use esp_hal::time::{Duration, Rate};
use static_cell::StaticCell;

use crate::board::BoardError;

/// Bus clock (the MPU-6500 is rated for 400 kHz).
pub const I2C_HZ: u32 = 400_000;
/// First and last 7-bit addresses probed by [`scan`] (0x00–0x07 and 0x78–0x7F are reserved).
pub const SCAN_RANGE: core::ops::RangeInclusive<u8> = 0x08..=0x77;

/// The shared bus.
pub type I2cBus = Mutex<CriticalSectionRawMutex, I2c<'static, Async>>;
/// One user of the shared bus (implements `embedded_hal_async::i2c::I2c`).
pub type SharedI2c = I2cDevice<'static, CriticalSectionRawMutex, I2c<'static, Async>>;

static BUS: StaticCell<I2cBus> = StaticCell::new();

/// Configure I2C0 on the board's SDA/SCL pins.
///
/// # Errors
///
/// [`BoardError::I2c`] if the clock configuration is rejected or the bus was already taken.
pub fn init(
    i2c0: I2C0<'static>,
    sda: AnyPin<'static>,
    scl: AnyPin<'static>,
) -> Result<&'static I2cBus, BoardError> {
    let config = Config::default()
        .with_frequency(Rate::from_hz(I2C_HZ))
        // A stuck bus (no pull-ups, shorted SDA) must not hang the control loop forever.
        .with_software_timeout(SoftwareTimeout::Transaction(Duration::from_millis(100)));
    let i2c = I2c::new(i2c0, config)
        .map_err(|_| BoardError::I2c)?
        .with_sda(sda)
        .with_scl(scl)
        .into_async();
    BUS.try_init(Mutex::new(i2c))
        .map(|b| &*b)
        .ok_or(BoardError::I2c)
}

/// A device handle on the shared bus.
#[must_use]
pub fn device(bus: &'static I2cBus) -> SharedI2c {
    I2cDevice::new(bus)
}

/// Probe every address in [`SCAN_RANGE`] with an address-only write and report the ones that ACK.
/// Returns how many answered.
pub async fn scan(bus: &I2cBus, mut found: impl FnMut(u8)) -> usize {
    let mut count = 0;
    for addr in SCAN_RANGE {
        let ack = {
            let mut i2c = bus.lock().await;
            i2c.write_async(addr, &[]).await.is_ok()
        };
        if ack {
            found(addr);
            count += 1;
        }
    }
    count
}
