//! The on-board LED tells the mode at a glance (no app needed on the bench):
//! limp = short blip every 2 s · idle = slow breathe-ish 1 Hz · skill / getting up = on ·
//! fallen = 2 Hz · calibrating = 4 Hz · fault = 8 Hz.

use embassy_time::{Duration, Timer};
use lazaro_board::led::Led;
use lazaro_proto::Mode;

use crate::shared::{SharedCore, now_ms, with_core};

/// Blink forever.
#[embassy_executor::task]
pub async fn run(core: &'static SharedCore, mut led: Led) {
    loop {
        let mode = with_core(core, |c| c.mode());
        let t = now_ms();
        let on = match mode {
            Mode::Limp => t % 2000 < 60,
            Mode::Waking | Mode::Idle => t % 1000 < 500,
            Mode::Skill | Mode::GettingUp | Mode::Hil => true,
            Mode::Fallen => t % 500 < 250,
            Mode::Calibrating => t % 250 < 125,
            Mode::Fault => t % 125 < 62,
        };
        led.set(on);
        Timer::after(Duration::from_millis(25)).await;
    }
}
