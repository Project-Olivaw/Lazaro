//! Resets and the reset reason.
//!
//! The ESP32-S2 ROM checks `RTC_CNTL_OPTION1_REG.FORCE_DOWNLOAD_BOOT` (bit 0) on every reset that
//! does not clear the RTC domain. If set, it starts the USB downloader instead of the app — what
//! holding BOOT does, and what the "1200-baud touch" triggers. A power cycle or RST clears it.

use esp_hal::peripherals::LPWR;
use esp_hal::rtc_cntl::SocResetReason;

/// Software reset.
pub fn reboot() -> ! {
    esp_hal::system::software_reset()
}

/// Reset into the ROM USB download mode (flash without the button dance).
pub fn reboot_to_rom_download() -> ! {
    LPWR::regs().options1().modify(|_, w| w.force_download_boot().set_bit());
    esp_hal::system::software_reset()
}

/// Clear a stale download-mode request (call early at boot; harmless if not set).
pub fn clear_rom_download_request() {
    LPWR::regs().options1().modify(|_, w| w.force_download_boot().clear_bit());
}

/// Why the chip last reset, coarsely.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reset {
    /// Power applied / RST pressed.
    PowerOn,
    /// VDD sagged below the brown-out threshold — on USB power this means the servos drew too much.
    Brownout,
    /// A watchdog fired.
    Watchdog,
    /// Software reset or panic.
    Software,
    /// Anything else.
    Other,
}

/// The last reset reason.
#[must_use]
pub fn reset_reason() -> Reset {
    match esp_hal::system::reset_reason() {
        Some(SocResetReason::ChipPowerOn) => Reset::PowerOn,
        Some(SocResetReason::SysBrownOut) => Reset::Brownout,
        Some(SocResetReason::CoreSw | SocResetReason::Cpu0Sw) => Reset::Software,
        Some(
            SocResetReason::CoreMwdt0
            | SocResetReason::CoreMwdt1
            | SocResetReason::CoreRtcWdt
            | SocResetReason::Cpu0Mwdt0
            | SocResetReason::Cpu0Mwdt1
            | SocResetReason::Cpu0RtcWdt
            | SocResetReason::SysRtcWdt
            | SocResetReason::SysSuperWdt,
        ) => Reset::Watchdog,
        _ => Reset::Other,
    }
}
