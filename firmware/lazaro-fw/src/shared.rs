//! Everything tasks share, in one place:
//!
//! ```text
//!  ws_session ─┐                                  ┌─> control (50 Hz): IMU → Core::tick → LEDC
//!  usb ────────┼─ lock ─> Core (the whole brain) <┤        └─ events ─> EVENT_LOG ─> ws / usb
//!  wifi (rssi)─┘                                  └─ take_effect ─> effects ─┬─ flash / reset
//!  log::* ─> CONSOLE_OUT ─> usb                                              └─ WIFI_CMD ─> wifi
//! ```
//!
//! **Rule:** the locks are critical sections (interrupts off, including the radio's). Lock, call
//! one method, copy out what you need, unlock — never `await` while holding them.

use core::cell::RefCell;

use embassy_sync::blocking_mutex::Mutex;
use embassy_sync::blocking_mutex::raw::CriticalSectionRawMutex;
use embassy_sync::channel::Channel;
use embassy_sync::pipe::Pipe;
use embassy_sync::signal::Signal;
use heapless::String;
use lazaro_core::Core;
use lazaro_core::events::EventLog;

use crate::config;

/// The mutex flavour used for everything shared.
pub type Raw = CriticalSectionRawMutex;
/// The robot brain behind its lock.
pub type SharedCore = Mutex<Raw, RefCell<Core>>;

/// Run `f` with the core locked. Keep `f` short and synchronous.
pub fn with_core<R>(core: &SharedCore, f: impl FnOnce(&mut Core) -> R) -> R {
    core.lock(|cell| f(&mut cell.borrow_mut()))
}

/// Milliseconds since boot (the core's clock; wraps after 49 days, the core uses wrapping math).
pub fn now_ms() -> u32 {
    embassy_time::Instant::now().as_millis() as u32
}

/// Every event, for every reader (each keeps a cursor).
pub static EVENT_LOG: Mutex<Raw, RefCell<EventLog>> = Mutex::new(RefCell::new(EventLog::new()));

/// Run `f` on the event log.
pub fn with_events<R>(f: impl FnOnce(&mut EventLog) -> R) -> R {
    EVENT_LOG.lock(|cell| f(&mut cell.borrow_mut()))
}

/// Saved network.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WifiCreds {
    /// SSID.
    pub ssid: String<32>,
    /// Passphrase (empty = open network).
    pub pass: String<64>,
}

/// Requests for the Wi-Fi task.
pub enum WifiCmd {
    /// Join this network (the AP stays up).
    Connect(WifiCreds),
}

/// Wi-Fi task inbox.
pub static WIFI_CMD: Channel<Raw, WifiCmd, 2> = Channel::new();

/// Out-of-band system requests that do not come from the core (the USB 1200-baud touch).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SystemCmd {
    /// Reset into the ROM USB download mode.
    EnterBootloader,
}

/// Effects task inbox for [`SystemCmd`].
pub static SYSTEM: Signal<Raw, SystemCmd> = Signal::new();

/// "The core may have new effects": raised after commands so the effects task drains at once.
pub static EFFECTS_KICK: Signal<Raw, ()> = Signal::new();

/// Bytes for the USB console: log lines (`# …`), replies, telemetry lines.
pub static CONSOLE_OUT: Pipe<Raw, { config::CONSOLE_OUT_BYTES }> = Pipe::new();

/// Queue a complete line without blocking; dropped whole if it does not fit (lines never
/// interleave, and a missing host never stalls the firmware).
pub fn console_try_write_line(bytes: &[u8]) -> bool {
    critical_section::with(|_| {
        if CONSOLE_OUT.free_capacity() < bytes.len() {
            return false;
        }
        CONSOLE_OUT.try_write(bytes).is_ok_and(|n| n == bytes.len())
    })
}

/// Render a line with `f` and queue it on the console (with the newline).
pub fn console_line(f: impl FnOnce(&mut lazaro_proto::encode::SliceWriter<'_>) -> core::fmt::Result) {
    let mut buf = [0u8; 600];
    let mut w = lazaro_proto::encode::SliceWriter::new(&mut buf[..599]);
    if f(&mut w).is_err() {
        return;
    }
    let n = w.len();
    buf[n] = b'\n';
    console_try_write_line(&buf[..=n]);
}
