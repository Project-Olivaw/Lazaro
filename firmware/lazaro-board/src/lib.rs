//! Board support for Lázaro: Lolin/WeMos S2 Mini (ESP32-S2FN4R2 — single-core Xtensa LX7 @ 240 MHz,
//! **no FPU**, 320 KB SRAM, 4 MB flash, 2 MB PSRAM, native USB OTG only).
//!
//! The "HAL on top of the HAL": it knows the wiring and turns `esp-hal` peripherals into typed
//! parts, and hands the radio/timer peripherals back untouched. No policy lives here.
//!
//! | Function | S2 Mini pin | Notes |
//! |---|---|---|
//! | Servo J1 (base → bracket) signal | GPIO16 | LEDC ch0, timer 0, 50 Hz, 14-bit |
//! | Servo J2 (bracket → arm) signal | GPIO18 | LEDC ch1 |
//! | IMU SDA / SCL | GPIO33 / GPIO35 | I2C0, 400 kHz (same as Sesame) |
//! | Status LED | GPIO15 | on-board blue LED |
//! | Console | USB OTG FS (D− 19, D+ 20) | JSON lines + text CLI + `# ` logs |
//! | BOOT button | GPIO0 | ROM download mode when held at reset |
//!
//! The pin numbers are also in `hardware/params.toml` (→ `lazaro_params`); `board.rs` asserts they agree.

#![no_std]

pub mod board;
pub mod i2c;
pub mod led;
pub mod servo;
pub mod storage;
pub mod system;
pub mod usb;

pub use board::{BOARD_NAME, Board, BoardError, Radio};
pub use servo::{ServoPins, Servos};
pub use storage::{Storage, StorageError};
