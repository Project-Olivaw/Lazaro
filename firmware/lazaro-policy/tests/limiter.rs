//! fixtures/limiter.json — the limiter must match the simulator bit for bit.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

mod common;

use lazaro_policy::limits::Limits;

#[test]
fn limiter_matches_python() {
    let fx = common::fixture("limiter.json");
    let lim = Limits::ROBOT;
    assert_eq!(lim.lo_cdeg, common::ints::<2>(&fx["lo_cdeg"]));
    assert_eq!(lim.hi_cdeg, common::ints::<2>(&fx["hi_cdeg"]));
    assert_eq!(i64::from(lim.max_step_cdeg), fx["max_step_cdeg"].as_i64().unwrap());
    assert_eq!(i64::from(lim.budget_step_cdeg), fx["budget_step_cdeg"].as_i64().unwrap());
    let cases = fx["cases"].as_array().unwrap();
    assert!(cases.len() >= 100);
    for c in cases {
        let want = lim.actions_to_targets(common::ints::<2>(&c["action_q12"]));
        assert_eq!(want, common::ints::<2>(&c["want_cdeg"]), "{c}");
        let out = lim.step(common::ints::<2>(&c["prev_cdeg"]), want);
        assert_eq!(out, common::ints::<2>(&c["out_cdeg"]), "{c}");
    }
}

#[test]
fn limiter_never_exceeds_budget() {
    let lim = Limits::ROBOT;
    for a in [-4096, -2000, 0, 3000, 4096] {
        for b in [-4096, -1, 0, 1, 4096] {
            let prev = [0, 0];
            let out = lim.step(prev, lim.actions_to_targets([a, b]));
            assert!(out[0].abs() + out[1].abs() <= lim.budget_step_cdeg);
            assert!(out[0].abs() <= lim.max_step_cdeg && out[1].abs() <= lim.max_step_cdeg);
        }
    }
}
