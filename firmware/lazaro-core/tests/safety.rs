//! Safety contract — never weaken these.
#![allow(clippy::pedantic, missing_docs, clippy::unwrap_used)]

mod harness;

use harness::{Bot, FALLEN, UPRIGHT};
use lazaro_core::{ServoOut, Settings};

#[test]
fn boots_limp_and_stays_limp_until_wake() {
    let mut b = Bot::boot(Settings::default());
    assert_eq!(b.mode(), "calibrating");
    for _ in 0..300 {
        assert_eq!(b.tick(Some(UPRIGHT)), ServoOut::LIMP);
    }
    assert_eq!(b.mode(), "limp");
    let ev = b.events();
    assert!(ev.iter().any(|(k, a)| k == "calibrated" && *a == 0), "{ev:?}");
}

#[test]
fn wake_powers_one_servo_at_a_time() {
    let mut b = Bot::boot_ready();
    b.cmd(1, "\"wake\"");
    let first = b.tick(Some(UPRIGHT));
    assert!(first.pulses_us[0].is_some() && first.pulses_us[1].is_none());
    b.run(UPRIGHT, 400);
    assert!(b.last.pulses_us[0].is_some() && b.last.pulses_us[1].is_some());
    b.run(UPRIGHT, 400);
    assert_eq!(b.mode(), "idle");
    assert_eq!(b.last.pulses_us, [Some(1500), Some(1500)]);
}

#[test]
fn limp_always_works_and_cuts_pulses() {
    let mut b = Bot::boot_ready();
    b.wake();
    b.cmd(2, "\"limp\"");
    assert_eq!(b.tick(Some(UPRIGHT)), ServoOut::LIMP);
    assert_eq!(b.mode(), "limp");
}

#[test]
fn skills_and_poses_need_powered_servos() {
    let mut b = Bot::boot_ready();
    assert!(
        b.cmd(3, "\"pose\",\"a\":100,\"b\":100")
            .contains("\"err\":\"busy\"")
    );
    let r = b.cmd(4, "\"skill\",\"skill\":\"getup\"");
    assert!(r.contains("\"ok\":false"), "{r}");
}

#[test]
fn lost_imu_raises_a_fault_and_goes_limp() {
    let mut b = Bot::boot_ready();
    b.wake();
    for _ in 0..12 {
        b.tick(None);
    }
    assert_eq!(b.mode(), "fault");
    assert_eq!(b.last, ServoOut::LIMP);
    assert!(b.events().iter().any(|(k, a)| k == "fault" && *a == 1));
    // `limp` clears the fault, `wake` powers back up once samples return.
    b.cmd(5, "\"limp\"");
    b.run(UPRIGHT, 100);
    b.wake();
}

#[test]
fn a_fall_is_detected_after_the_confirm_window() {
    let mut b = Bot::boot(Settings {
        auto_getup: false,
        ..Settings::default()
    });
    b.run(UPRIGHT, 2100);
    b.wake();
    b.events();
    b.run(FALLEN, 260);
    assert_eq!(b.mode(), "idle");
    b.run(FALLEN, 100);
    assert_eq!(b.mode(), "fallen");
    assert_eq!(b.core.stats().falls, 1);
    assert_eq!(b.events(), vec![("fell".to_owned(), 1)]);
    // Stood back up by hand ⇒ idle.
    b.run(UPRIGHT, 40);
    assert_eq!(b.mode(), "idle");
}

#[test]
fn hil_deadman_holds_the_pose() {
    let mut b = Bot::boot_ready();
    b.wake();
    assert!(b.cmd(6, "\"hil\",\"on\":true").contains("\"ok\":true"));
    b.send(r#"{"t":"act","a":[4096,0],"c":[0,0,0]}"#);
    b.tick(Some(UPRIGHT));
    assert_eq!(b.mode(), "hil");
    assert_eq!(b.core.targets()[0], 1000, "one limited step towards +90°");
    b.run(UPRIGHT, 300);
    assert_eq!(b.mode(), "idle");
    assert!(b.events().iter().any(|(k, a)| k == "fault" && *a == 4));
}

fn tick_at(c: &mut lazaro_core::Core, now: &mut u32) -> ServoOut {
    *now += 20;
    c.tick(*now, None)
}

#[test]
fn without_an_imu_the_servos_can_still_be_woken_and_posed() {
    use lazaro_core::{BootInfo, Core};
    use lazaro_proto::ResetReason;
    let mut core = Core::new(
        Settings::default(),
        BootInfo {
            reset: ResetReason::PowerOn,
            imu: None,
            fw: "test",
            board: "host",
        },
    );
    let mut now = 0u32;
    for _ in 0..50 {
        assert_eq!(tick_at(&mut core, &mut now), ServoOut::LIMP, "boots limp");
    }
    let mut out = String::new();
    core.handle_line(now, br#"{"t":"cmd","seq":1,"op":"wake"}"#, &mut out)
        .unwrap();
    for _ in 0..50 {
        tick_at(&mut core, &mut now);
    }
    assert_eq!(core.mode().as_str(), "idle");
    assert_eq!(tick_at(&mut core, &mut now).pulses_us, [Some(1500), Some(1500)]);
    out.clear();
    core.handle_line(
        now,
        br#"{"t":"cmd","seq":2,"op":"pose","a":3000,"b":0}"#,
        &mut out,
    )
    .unwrap();
    for _ in 0..10 {
        tick_at(&mut core, &mut now);
    }
    assert_eq!(core.targets(), [3000, 0]);
    // Skills still need the IMU.
    out.clear();
    core.handle_line(
        now,
        br#"{"t":"cmd","seq":3,"op":"skill","skill":"wave"}"#,
        &mut out,
    )
    .unwrap();
    assert!(out.contains("\"ok\":false"), "{out}");
}
