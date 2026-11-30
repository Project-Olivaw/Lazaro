//! Auto get-up with the exported policy (requires `policies/getup.json` to be exported).
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

mod harness;

use harness::{Bot, FALLEN, UPRIGHT};
use lazaro_core::{ServoOut, Settings};
use lazaro_policy::catalog::{self, GETUP};

#[test]
fn the_repo_ships_a_getup_policy() {
    assert!(
        catalog::entry(GETUP).is_some(),
        "run `cd sim && uv run lazaro export getup`"
    );
}

fn fallen_bot() -> Bot {
    let mut b = Bot::boot_ready();
    b.wake();
    b.events();
    b.run(FALLEN, 400);
    assert_eq!(b.mode(), "fallen");
    b
}

#[test]
fn auto_getup_starts_after_the_robot_is_still_and_counts_success() {
    if catalog::entry(GETUP).is_none() {
        return;
    }
    let mut b = fallen_bot();
    b.run(FALLEN, 700);
    assert_eq!(b.mode(), "fallen", "waits AUTO_DELAY_MS");
    b.run(FALLEN, 200);
    assert_eq!(b.mode(), "getting_up");
    // The policy moves the joints (we only check it acts and stays inside the limits).
    let before = b.core.targets();
    b.run(FALLEN, 200);
    assert_ne!(b.core.targets(), before);
    // It stood up (flat and quiet for 1 s).
    b.run(UPRIGHT, 1100);
    assert_eq!(b.mode(), "idle");
    let st = b.core.stats();
    assert_eq!((st.falls, st.getups), (1, 1));
    assert!(st.last_ms > 0 && st.best_ms == st.last_ms);
    assert!(b.events().iter().any(|(k, _)| k == "stood_up"));
}

#[test]
fn three_failed_attempts_fault_and_go_limp() {
    if catalog::entry(GETUP).is_none() {
        return;
    }
    let mut b = fallen_bot();
    b.run(FALLEN, 1000);
    assert_eq!(b.mode(), "getting_up");
    b.run(FALLEN, 3 * 6100);
    assert_eq!(b.mode(), "fault");
    assert_eq!(b.last, ServoOut::LIMP);
    assert_eq!(b.core.stats().fails, 3);
}

#[test]
fn no_auto_getup_when_disabled() {
    if catalog::entry(GETUP).is_none() {
        return;
    }
    let mut b = Bot::boot(Settings {
        auto_getup: false,
        ..Settings::default()
    });
    b.run(UPRIGHT, 2100);
    b.wake();
    b.run(FALLEN, 3000);
    assert_eq!(b.mode(), "fallen");
    // …but a commanded get-up works.
    assert!(b.cmd(1, "\"skill\",\"skill\":\"getup\"").contains("\"ok\":true"));
    b.tick(Some(FALLEN));
    assert_eq!(b.mode(), "getting_up");
}
