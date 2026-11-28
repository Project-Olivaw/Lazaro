//! The three command inputs a skill's policy sees (mirror of each `Skill.command` in the sim).
//!
//! wave  → (sin φ, cos φ, amplitude), φ advancing at the requested frequency
//! lean  → (target tilt ÷ 30°, 0, 0), updated live by the phone
//! `lie_down` → (side ±1, 0, 0)

use lazaro_params::{N_COMMAND, POLICY_HZ, SINE_LEN, SINE_Q12};

use crate::catalog::{LEAN, LIE_DOWN, SkillId, WAVE};
use crate::fixed::{ONE, permille_to_q12};

/// Wave frequency range the policy was trained on (millihertz).
pub const WAVE_FREQ_MHZ: (i32, i32) = (500, 1500);
/// Wave amplitude range the policy was trained on (‰).
pub const WAVE_AMP_PERMILLE: (i32, i32) = (300, 1000);

/// Per-skill command state.
#[derive(Debug, Clone, Copy, Default)]
pub struct CommandGen {
    skill: SkillId,
    phase: u32,
    phase_step: u32,
    a: i16,
}

impl CommandGen {
    /// Start `skill` with its two integer arguments (meaning depends on the skill, see docs/protocol.md).
    #[must_use]
    pub fn new(skill: SkillId, arg_a: i32, arg_b: i32) -> Self {
        let mut g = Self { skill, ..Self::default() };
        match skill {
            WAVE => {
                let f = if arg_a == 0 { 1000 } else { arg_a.clamp(WAVE_FREQ_MHZ.0, WAVE_FREQ_MHZ.1) };
                let amp = if arg_b == 0 { 800 } else { arg_b.clamp(WAVE_AMP_PERMILLE.0, WAVE_AMP_PERMILLE.1) };
                // 2^32 per cycle; f (mHz) / 1000 / POLICY_HZ cycles per tick.
                g.phase_step = ((u64::from(f as u32) << 32) / (1000 * u64::from(POLICY_HZ))) as u32;
                g.a = permille_to_q12(amp);
            }
            LEAN => g.a = permille_to_q12(arg_a),
            LIE_DOWN => g.a = if arg_a < 0 { -(ONE as i16) } else { ONE as i16 },
            _ => {}
        }
        g
    }

    /// Live input (the lean target, ‰).
    pub fn set_input(&mut self, permille: i32) {
        if self.skill == LEAN {
            self.a = permille_to_q12(permille);
        }
    }

    /// Advance one tick and return the inputs for the frame built now.
    pub fn step(&mut self) -> [i16; N_COMMAND] {
        match self.skill {
            WAVE => {
                self.phase = self.phase.wrapping_add(self.phase_step);
                let idx = (self.phase >> 24) as usize % SINE_LEN;
                let cos_idx = (idx + SINE_LEN / 4) % SINE_LEN;
                [SINE_Q12[idx], SINE_Q12[cos_idx], self.a]
            }
            LEAN | LIE_DOWN => [self.a, 0, 0],
            _ => [0; N_COMMAND],
        }
    }
}
