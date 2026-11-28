//! The S2 Mini's on-board LED (GPIO15, active high).

use esp_hal::gpio::{AnyPin, Level, Output, OutputConfig};

/// Status LED.
pub struct Led(Output<'static>);

impl Led {
    /// Configure the pin as an output, LED off.
    #[must_use]
    pub fn new(pin: AnyPin<'static>) -> Self {
        Self(Output::new(pin, Level::Low, OutputConfig::default()))
    }

    /// On / off.
    pub fn set(&mut self, on: bool) {
        self.0.set_level(if on { Level::High } else { Level::Low });
    }
}
