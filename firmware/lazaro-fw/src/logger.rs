//! `log` backend. Every line goes to the serial console prefixed with `# ` so CLI tools can skip it
//! (`docs/protocol.md`); console lines are dropped, never blocked on, when the host is not reading.
//!
//! The console is the S2 Mini's native USB CDC port; lines also go to UART0 via esp-println
//! (reachable only with a USB-UART adapter on GPIO43). JSON tools skip lines starting with `#`.

use core::fmt::Write as _;

use heapless::String;

use crate::config;
use crate::shared::console_try_write_line;

/// Longest console line; longer messages are cut.
const LINE_MAX: usize = 200;

struct DualLogger;

static LOGGER: DualLogger = DualLogger;

impl log::Log for DualLogger {
    fn enabled(&self, metadata: &log::Metadata<'_>) -> bool {
        metadata.level() <= config::LOG_LEVEL
    }

    fn log(&self, record: &log::Record<'_>) {
        if !self.enabled(record.metadata()) {
            return;
        }
        let ms = crate::shared::now_ms();
        esp_println::println!("{ms:>8} {:<5} {}", record.level(), record.args());

        let mut line: String<LINE_MAX> = String::new();
        // A full buffer just truncates the mirrored line.
        let _ = write!(line, "# {ms} {} {}", record.level(), record.args());
        let mut bytes = [0u8; LINE_MAX + 1];
        let n = line.len();
        bytes[..n].copy_from_slice(line.as_bytes());
        bytes[n] = b'\n';
        console_try_write_line(&bytes[..=n]);
    }

    fn flush(&self) {}
}

/// Install the logger. Call once, first thing in `main`, before anything else can log.
pub fn init() {
    // The ESP32-S2 has no atomic compare-and-swap, so `log::set_logger` does not exist on that
    // target; the racy variants work on every chip and are the only option there.
    #[allow(unsafe_code)]
    // SAFETY: called exactly once from `main` before the scheduler, interrupts or any other task
    // that could log are started, so nothing races with the install.
    unsafe {
        let _ = log::set_logger_racy(&LOGGER);
        log::set_max_level_racy(config::LOG_LEVEL);
    }
}
