//! Command handling, settings and telemetry.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

mod harness;

use harness::{Bot, UPRIGHT};
use lazaro_core::settings::SETTINGS_LEN;
use lazaro_core::{Effect, Settings};

#[test]
fn acks_carry_errors() {
    let mut b = Bot::boot_ready();
    b.wake();
    assert_eq!(
        b.cmd(1, "\"skill\",\"skill\":\"moonwalk\""),
        r#"{"t":"ack","seq":1,"ok":false,"err":"bad_skill"}"#
    );
    assert_eq!(
        b.cmd(2, "\"dance\""),
        r#"{"t":"ack","seq":2,"ok":false,"err":"unknown_op"}"#
    );
    assert_eq!(
        b.cmd(3, "\"auto\""),
        r#"{"t":"ack","seq":3,"ok":false,"err":"bad_arg"}"#
    );
    assert_eq!(b.cmd(0, "\"stop\""), "", "seq 0 = no ack");
    assert_eq!(
        b.send(r#"{"t":"ping"}"#),
        format!("{{\"t\":\"pong\",\"ms\":{}}}", b.now)
    );
    assert_eq!(b.send("not json"), "");
}

#[test]
fn pose_moves_through_the_limiter_and_clamps() {
    let mut b = Bot::boot_ready();
    b.wake();
    b.cmd(1, "\"pose\",\"a\":20000,\"b\":-3000");
    b.tick(Some(UPRIGHT));
    let t = b.core.targets();
    assert!(t[0] > 0 && t[0] <= 1000 && t[1] < 0, "{t:?}");
    b.run(UPRIGHT, 1000);
    assert_eq!(b.core.targets(), [9000, -3000]);
}

#[test]
fn trims_shift_pulses_and_are_clamped() {
    let mut b = Bot::boot_ready();
    b.wake();
    b.cmd(1, "\"calib\",\"what\":\"trim\",\"j\":1,\"a\":-40");
    b.cmd(2, "\"calib\",\"what\":\"trim\",\"j\":0,\"a\":9999");
    let out = b.tick(Some(UPRIGHT));
    assert_eq!(out.pulses_us, [Some(1750), Some(1460)]);
    b.cmd(3, "\"calib\",\"what\":\"save\"");
    assert!(matches!(b.core.take_effect(), Some(Effect::SaveSettings(s)) if s.trims_us == [250, -40]));
}

#[test]
fn level_calibration_updates_the_mount() {
    let mut b = Bot::boot_ready();
    // Chip ~3° off: the robot is flat but the sensor reads a tilt.
    let tilted = lazaro_policy::runner::ImuRaw {
        accel: [429, 0, 8181],
        gyro: [0, 0, 0],
    };
    b.cmd(1, "\"calib\",\"what\":\"level\"");
    assert_eq!(b.mode(), "calibrating");
    assert!(b.cmd(2, "\"wake\"").contains("busy"));
    b.run(tilted, 2100);
    assert_eq!(b.mode(), "limp");
    assert!(b.core.settings().leveled);
    let m = b.core.settings().mount_q14;
    let x = (m[0][0] * 429 + m[0][2] * 8181) >> 14;
    assert!(x.abs() < 10, "corrected x = {x}");
    assert!(matches!(b.core.take_effect(), Some(Effect::SaveSettings(_))));
}

#[test]
fn settings_round_trip_and_reject_corruption() {
    let s = Settings {
        trims_us: [12, -34],
        auto_getup: false,
        leveled: true,
        ..Settings::default()
    };
    let bytes = s.to_bytes();
    assert_eq!(bytes.len(), SETTINGS_LEN);
    assert_eq!(Settings::from_bytes(&bytes), Some(s));
    let mut bad = bytes;
    bad[6] ^= 1;
    assert_eq!(Settings::from_bytes(&bad), None);
    assert_eq!(Settings::from_bytes(&bytes[..10]), None);
}

#[test]
fn wifi_and_bootloader_become_effects() {
    let mut b = Bot::boot_ready();
    b.cmd(1, r#""wifi","ssid":"Casa \"5G\"","pass":"x""#);
    match b.core.take_effect() {
        Some(Effect::WifiConnect { ssid, pass }) => {
            assert_eq!(ssid.as_str(), "Casa \"5G\"");
            assert_eq!(pass.as_str(), "x");
        }
        e => panic!("{e:?}"),
    }
    b.cmd(2, "\"bootloader\"");
    assert_eq!(b.core.take_effect(), Some(Effect::Bootloader));
}

#[test]
fn state_and_hello_are_valid_json() {
    let mut b = Bot::boot_ready();
    b.wake();
    let mut s = String::new();
    b.core.write_state(&mut s).unwrap();
    let v: serde_json::Value = serde_json::from_str(&s).unwrap();
    assert_eq!(v["mode"], "idle");
    assert_eq!(v["acc"][2], 4096);
    let mut h = String::new();
    b.core.write_hello(&mut h).unwrap();
    let v: serde_json::Value = serde_json::from_str(&h).unwrap();
    assert_eq!(v["imu"], "MPU6500");
    assert!(v["skills"].is_array());
}
