//! Two MG90S on the LEDC: one low-speed timer at 50 Hz, 14-bit duty, channels 0 and 1.
//!
//! 14 bits over 20 ms is 1.22 µs per tick (≈ 0.11° on an MG90S). Pulse widths come from
//! `lazaro-core`; this module only converts µs → duty ticks. Duty 0 = no pulses = limp.

use esp_hal::gpio::{AnyPin, DriveMode};
use esp_hal::ledc::channel::{self, ChannelHW as _, ChannelIFace as _};
use esp_hal::ledc::timer::{self, TimerIFace as _};
use esp_hal::ledc::{LSGlobalClkSource, Ledc, LowSpeed};
use esp_hal::peripherals::LEDC;
use esp_hal::time::Rate;
use lazaro_params::{PWM_DUTY_BITS, PWM_PERIOD_US};
use static_cell::StaticCell;

use crate::board::BoardError;

/// Servo channels.
pub const SERVO_COUNT: usize = 2;
/// Full-scale duty (exclusive).
pub const DUTY_MAX: u32 = 1 << PWM_DUTY_BITS;

/// `round(pulse_us × 2^14 / 20000)`, saturating just below 100 % duty.
#[must_use]
pub const fn pulse_to_duty(pulse_us: u16) -> u32 {
    let duty = (pulse_us as u32 * DUTY_MAX + PWM_PERIOD_US / 2) / PWM_PERIOD_US;
    if duty >= DUTY_MAX { DUTY_MAX - 1 } else { duty }
}

/// The LEDC block and the two servo GPIOs, not yet configured (J1, J2).
pub struct ServoPins {
    /// LED PWM controller.
    pub ledc: LEDC<'static>,
    /// Signal pins: J1, J2.
    pub pins: [AnyPin<'static>; SERVO_COUNT],
}

type Pwm = channel::Channel<'static, LowSpeed>;

/// The configured outputs. Limp at start.
pub struct Servos {
    channels: [Pwm; SERVO_COUNT],
    last: [u32; SERVO_COUNT],
}

static TIMER0: StaticCell<timer::Timer<'static, LowSpeed>> = StaticCell::new();

impl Servos {
    /// Configure timer 0 (APB clock, 50 Hz, 14-bit) and both channels at duty 0 (limp).
    ///
    /// # Errors
    ///
    /// [`BoardError::Pwm`] if LEDC rejects the configuration (or this is called twice).
    pub fn new(p: ServoPins) -> Result<Self, BoardError> {
        let mut ledc = Ledc::new(p.ledc);
        ledc.set_global_slow_clock(LSGlobalClkSource::APBClk);
        let timer = TIMER0.try_init(ledc.timer::<LowSpeed>(timer::Number::Timer0)).ok_or(BoardError::Pwm)?;
        timer
            .configure(timer::config::Config {
                duty: timer::config::Duty::Duty14Bit,
                clock_source: timer::LSClockSource::APBClk,
                frequency: Rate::from_hz(1_000_000 / PWM_PERIOD_US),
            })
            .map_err(|_| BoardError::Pwm)?;
        let timer: &'static timer::Timer<'static, LowSpeed> = timer;
        let [j1, j2] = p.pins;
        let channels = [
            ledc.channel::<LowSpeed>(channel::Number::Channel0, j1),
            ledc.channel::<LowSpeed>(channel::Number::Channel1, j2),
        ];
        let mut servos = Self { channels, last: [0; SERVO_COUNT] };
        for ch in &mut servos.channels {
            ch.configure(channel::config::Config { timer, duty_pct: 0, drive_mode: DriveMode::PushPull })
                .map_err(|_| BoardError::Pwm)?;
        }
        Ok(servos)
    }

    /// Write one frame; `None` = limp. A new duty takes effect at the next 20 ms period.
    pub fn write(&mut self, pulses_us: &[Option<u16>; SERVO_COUNT]) {
        for ((ch, last), pulse) in self.channels.iter().zip(&mut self.last).zip(pulses_us) {
            let duty = pulse.map_or(0, pulse_to_duty);
            if duty != *last {
                ch.set_duty_hw(duty);
                *last = duty;
            }
        }
    }

    /// Both limp.
    pub fn limp(&mut self) {
        self.write(&[None; SERVO_COUNT]);
    }
}
