//! Lázaro's brain without hardware. The device crate feeds it IMU samples and protocol lines and
//! writes the servo pulses it returns; the SITL binary does the same against MuJoCo. Everything
//! here is `no_std`, allocation-free and host-tested (see `tests/`).
//!
//! ```text
//!   boot → Calibrating(gyro) → Limp ──wake──▶ Waking ─▶ Idle ◀──────────────┐
//!                                              │  skill ▶ Skill ──done──────┤
//!               fall (tilt > 60° for 300 ms) ──┼──────▶ Fallen ──auto──▶ GettingUp
//!                                              │          ▲   timeout×3 ▶ Fault (limp)
//!                                              └── hil ▶ Hil (Mac sends actions; deadman)
//! ```
#![no_std]

pub mod cli;
pub mod commands;
pub mod config;
pub mod core;
pub mod events;
pub mod sense;
pub mod servo;
pub mod settings;
pub mod state;
pub mod stats;
pub mod supervisor;
pub mod telemetry;

pub use crate::core::{BootInfo, Core, Effect};
pub use servo::ServoOut;
pub use settings::Settings;
