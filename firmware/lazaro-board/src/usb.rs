//! Native USB (OTG full-speed on GPIO19 D− / GPIO20 D+) — the S2 Mini's only USB path. The
//! firmware runs an `embassy-usb` CDC-ACM device on it for the serial CLI.

use esp_hal::peripherals::{GPIO19, GPIO20, USB_FS};
use esp_hal::usb::otg::Usb;
use esp_hal::usb::otg::embassy_usb_device::{Config, Driver};

/// The OTG peripheral and its two fixed pins.
pub struct UsbPins {
    /// USB OTG FS controller.
    pub usb: USB_FS<'static>,
    /// D+.
    pub dp: GPIO20<'static>,
    /// D−.
    pub dm: GPIO19<'static>,
}

/// The embassy-usb driver type.
pub type UsbDriver = Driver<'static>;

impl UsbPins {
    /// Build the embassy-usb driver. `ep_out_buffer` receives OUT packets for all endpoints.
    #[must_use]
    pub fn into_driver(self, ep_out_buffer: &'static mut [u8]) -> UsbDriver {
        let usb = Usb::new_fs(self.usb, self.dp, self.dm);
        Driver::new(usb, ep_out_buffer, Config::default())
    }
}
