//! The policy engine the robot runs every 20 ms, entirely in integers (the ESP32-S2 has no FPU).
//!
//! `obs` builds the Q12 observation exactly like the simulator (`lazaro_sim.obs`), `mlp` runs the
//! quantised network exported by `uv run lazaro export`, `limits` turns its action into joint
//! targets through the same slew/budget limiter the policy was trained with. Every piece is pinned
//! bit-for-bit to the Python reference by the golden files in `../../fixtures/`.
#![no_std]

pub mod catalog;
pub mod command;
pub mod fixed;
pub mod limits;
pub mod mlp;
pub mod obs;
pub mod runner;

#[rustfmt::skip]
#[allow(clippy::all, clippy::pedantic)]
pub mod generated;

pub use catalog::{Entry, SkillId};
pub use runner::PolicyRunner;
