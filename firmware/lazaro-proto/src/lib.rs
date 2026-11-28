//! Wire protocol v1 (docs/protocol.md): newline-delimited JSON, the same on every transport —
//! WebSocket for the app, USB CDC for the Mac tools, stdin/stdout for SITL.
//!
//! Parsing is pure (`parse`), encoding writes into any `core::fmt::Write` (`encode`). The Python
//! twin (`sim/src/lazaro_sim/proto.py`) and the app's codec are pinned to this one by
//! `fixtures/proto_client.json` / `proto_server.json`.
#![no_std]

pub mod encode;
pub mod parse;
pub mod types;

pub use parse::{Calib, ClientMsg, Command, ParseError, parse};
pub use types::{ErrCode, EventKind, Fault, Mode, ResetReason, SkillInfo, StateMsg};

/// Protocol version (in `hello`).
pub const VERSION: u32 = 1;
/// Longest line either side may send.
pub const MAX_LINE: usize = 512;
