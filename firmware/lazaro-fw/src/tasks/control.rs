//! The 50 Hz control loop: read the IMU, tick the core (supervisor + policy), write both servo
//! duties, publish events, and feed the USB telemetry lines.
//!
//! LEDC keeps generating the last pulse in hardware, so a late tick only delays an update and
//! never glitches a servo. The core decides everything; this task only moves bytes.

use embassy_time::{Duration, Instant, Ticker};
use lazaro_board::i2c::SharedI2c;
use lazaro_board::{ServoPins, Servos};
use lazaro_core::telemetry::write_event;
use lazaro_imu::Mpu6x;
use lazaro_policy::runner::ImuRaw;

use crate::config;
use crate::shared::{EFFECTS_KICK, SharedCore, console_line, now_ms, with_core, with_events};

/// Owns the servos and the IMU. Servos stay limp until the core returns pulse widths.
#[embassy_executor::task]
pub async fn run(core: &'static SharedCore, pins: ServoPins, mut imu: Option<Mpu6x<SharedI2c>>) {
    let mut servos = match Servos::new(pins) {
        Ok(s) => s,
        Err(e) => {
            log::error!("control: {e} — servos disabled, robot stays limp");
            return;
        }
    };
    servos.limp();
    log::info!("control: 2 servos on LEDC (50 Hz / 14-bit), limp until commanded");
    let mut ticker = Ticker::every(Duration::from_millis(config::CONTROL_PERIOD_MS));
    let mut last_state = 0u32;
    let mut usb_cursor = with_events(|l| l.head());
    let mut imu_errors = 0u32;
    loop {
        ticker.next().await;
        let sample = match imu.as_mut() {
            Some(dev) => match dev.read().await {
                Ok(s) => Some(ImuRaw { accel: s.accel, gyro: s.gyro }),
                Err(_) => {
                    imu_errors += 1;
                    if imu_errors.is_power_of_two() {
                        log::warn!("control: IMU read failed ({imu_errors} so far)");
                    }
                    None
                }
            },
            None => None,
        };
        let now = now_ms();
        let t0 = Instant::now();
        let (out, streaming, had_effects) = with_core(core, |c| {
            let out = c.tick(now, sample);
            while let Some(e) = c.pop_event() {
                with_events(|l| l.push(e));
            }
            (out, c.streaming(), c.has_effects())
        });
        let took = Instant::now().duration_since(t0).as_micros() as u32;
        with_core(core, |c| c.set_infer_us(took));
        servos.write(&out.pulses_us);
        if had_effects {
            EFFECTS_KICK.signal(());
        }
        // USB telemetry: events as they happen, `sample` every tick when streaming, `state` at 5 Hz.
        while let Some((id, e)) = with_events(|l| l.after(usb_cursor)) {
            usb_cursor = id;
            console_line(|w| write_event(w, &e));
        }
        if streaming {
            with_core(core, |c| console_line(|w| c.write_sample(w)));
        }
        if now.wrapping_sub(last_state) >= config::USB_STATE_PERIOD_MS {
            last_state = now;
            with_core(core, |c| console_line(|w| c.write_state(w)));
        }
    }
}
