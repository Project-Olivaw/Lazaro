//! `Board::init`: peripherals in, typed parts out. The only place that knows the wiring.

use esp_hal::peripherals::{FLASH, FROM_CPU_INTR0, Peripherals, TIMG0, WIFI};

use crate::i2c::I2cBus;
use crate::led::Led;
use crate::servo::ServoPins;
use crate::usb::UsbPins;

/// Human-readable board name.
pub const BOARD_NAME: &str = "Lolin S2 Mini (ESP32-S2)";

// The wiring below must match hardware/params.toml (the simulator and the docs read that file).
const _: () = assert!(lazaro_params::SERVO_J1_GPIO == 16);
const _: () = assert!(lazaro_params::SERVO_J2_GPIO == 18);
const _: () = assert!(lazaro_params::I2C_SDA_GPIO == 33);
const _: () = assert!(lazaro_params::I2C_SCL_GPIO == 35);
const _: () = assert!(lazaro_params::LED_GPIO == 15);

/// Board bring-up failure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum BoardError {
    /// LEDC timer/channel configuration was rejected.
    Pwm,
    /// I2C configuration was rejected.
    I2c,
}

impl core::fmt::Display for BoardError {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        match self {
            Self::Pwm => f.write_str("LEDC servo PWM configuration rejected"),
            Self::I2c => f.write_str("I2C bus configuration rejected"),
        }
    }
}

/// Radio and scheduler peripherals handed back to the binary untouched.
pub struct Radio {
    /// Wi-Fi peripheral.
    pub wifi: WIFI<'static>,
    /// Timer group 0 (esp-rtos time base).
    pub timg0: TIMG0<'static>,
    /// Software interrupt 0 (esp-rtos context switches).
    pub sw_int0: FROM_CPU_INTR0<'static>,
}

/// Everything the firmware tasks need.
pub struct Board {
    /// The two servo outputs, unconfigured (see [`crate::servo::Servos::new`]).
    pub servos: ServoPins,
    /// The shared I2C bus (IMU).
    pub i2c: &'static I2cBus,
    /// Native USB.
    pub usb: UsbPins,
    /// The on-board LED.
    pub led: Led,
    /// SPI flash (settings storage).
    pub flash: FLASH<'static>,
    /// Radio + scheduler peripherals.
    pub radio: Radio,
}

impl Board {
    /// Split the peripherals along Lázaro's wiring. Servos are **not** driven: no PWM until the
    /// control task configures LEDC, and then duty 0 (limp) until the core commands a pose.
    ///
    /// # Errors
    ///
    /// [`BoardError::I2c`] if the I2C bus rejects its configuration.
    pub fn init(p: Peripherals) -> Result<Self, BoardError> {
        crate::system::clear_rom_download_request();
        let i2c = crate::i2c::init(p.I2C0, p.GPIO33.into(), p.GPIO35.into())?;
        Ok(Self {
            servos: ServoPins { ledc: p.LEDC, pins: [p.GPIO16.into(), p.GPIO18.into()] },
            i2c,
            usb: UsbPins { usb: p.USB_FS, dp: p.GPIO20, dm: p.GPIO19 },
            led: Led::new(p.GPIO15.into()),
            flash: p.FLASH,
            radio: Radio { wifi: p.WIFI, timg0: p.TIMG0, sw_int0: p.FROM_CPU_INTR0 },
        })
    }
}
