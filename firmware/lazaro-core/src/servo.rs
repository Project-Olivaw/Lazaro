//! Joint targets → servo pulse widths (trims, direction, clamps). `None` = no pulses (limp).

use lazaro_params::{DIRECTION, PULSE_CENTER_US, PULSE_MAX_US, PULSE_MIN_US, US_PER_KDEG};

/// What the device writes to the two LEDC channels this tick.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct ServoOut {
    /// Pulse width per joint, `None` = limp.
    pub pulses_us: [Option<u16>; 2],
}

impl ServoOut {
    /// Both limp.
    pub const LIMP: Self = Self {
        pulses_us: [None, None],
    };
}

/// Pulse for `joint` at `cdeg` with `trim_us`, clamped to the servo's safe range.
#[must_use]
pub fn pulse_us(joint: usize, cdeg: i32, trim_us: i16) -> u16 {
    let dir = DIRECTION[joint & 1];
    let us = PULSE_CENTER_US + i32::from(trim_us) + dir * (cdeg * US_PER_KDEG) / 100_000;
    us.clamp(PULSE_MIN_US, PULSE_MAX_US) as u16
}

/// Pulses for both joints; unpowered joints get `None`.
#[must_use]
pub fn output(targets_cdeg: [i32; 2], trims_us: [i16; 2], powered: [bool; 2]) -> ServoOut {
    let mut out = ServoOut::LIMP;
    for j in 0..2 {
        if powered[j] {
            out.pulses_us[j] = Some(pulse_us(j, targets_cdeg[j], trims_us[j]));
        }
    }
    out
}
