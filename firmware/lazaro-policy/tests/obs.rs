//! fixtures/obs.json — observation frames must match the simulator bit for bit.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

mod common;

use lazaro_policy::obs::{FrameInputs, History, MountQ14, Scales, build_frame};

#[test]
fn frames_match_python() {
    let fx = common::fixture("obs.json");
    let sc = Scales::ROBOT;
    assert_eq!(i64::from(sc.accel_mul), fx["accel_mul"].as_i64().unwrap());
    assert_eq!(i64::from(sc.gyro_mul), fx["gyro_mul"].as_i64().unwrap());
    assert_eq!(i64::from(sc.target_mul), fx["target_mul"].as_i64().unwrap());
    for c in fx["cases"].as_array().unwrap() {
        let rows = c["mount_q14"].as_array().unwrap();
        let mount: MountQ14 = core::array::from_fn(|i| common::ints::<3>(&rows[i]));
        let f = build_frame(
            &FrameInputs {
                accel_raw: common::i16s::<3>(&c["accel_raw"]),
                gyro_raw: common::i16s::<3>(&c["gyro_raw"]),
                gyro_bias_raw: common::i16s::<3>(&c["gyro_bias_raw"]),
                mount: &mount,
                targets_cdeg: common::ints::<2>(&c["targets_cdeg"]),
                action_q12: common::ints::<2>(&c["action_q12"]),
                command_q12: common::i16s::<3>(&c["command_q12"]),
            },
            &sc,
        );
        assert_eq!(f, common::i16s::<13>(&c["frame_q12"]), "{c}");
    }
}

#[test]
fn history_is_newest_first() {
    let mut h = History::default();
    h.reset(&[1; 13]);
    h.push(&[2; 13]);
    let x = h.flat();
    assert_eq!(x[0], 2);
    assert_eq!(x[13], 1);
    assert_eq!(x[26], 1);
    h.push(&[3; 13]);
    let x = h.flat();
    assert_eq!((x[0], x[13], x[26]), (3, 2, 1));
}
