//! Skill command inputs.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

use lazaro_policy::catalog::{GETUP, LEAN, LIE_DOWN, WAVE};
use lazaro_policy::command::CommandGen;

#[test]
fn wave_phase_completes_one_cycle_per_period() {
    // 1 Hz at 50 Hz: after 50 ticks the phase is back where it started (± one LUT step).
    let mut g = CommandGen::new(WAVE, 1000, 800);
    let first = g.step();
    for _ in 0..49 {
        g.step();
    }
    let again = g.step();
    assert!((i32::from(first[0]) - i32::from(again[0])).abs() < 120, "{first:?} {again:?}");
    assert_eq!(first[2], 3276); // 0.8 in Q12
    // sin² + cos² ≈ 1
    let s = f64::from(first[0]) / 4096.0;
    let c = f64::from(first[1]) / 4096.0;
    assert!((s * s + c * c - 1.0).abs() < 0.01);
}

#[test]
fn lean_follows_live_input_and_clamps() {
    let mut g = CommandGen::new(LEAN, 500, 0);
    assert_eq!(g.step(), [2048, 0, 0]);
    g.set_input(-2000);
    assert_eq!(g.step(), [-4096, 0, 0]);
}

#[test]
fn lie_down_side_and_getup_zero() {
    assert_eq!(CommandGen::new(LIE_DOWN, -1, 0).step(), [-4096, 0, 0]);
    assert_eq!(CommandGen::new(LIE_DOWN, 1, 0).step(), [4096, 0, 0]);
    assert_eq!(CommandGen::new(GETUP, 0, 0).step(), [0, 0, 0]);
}
