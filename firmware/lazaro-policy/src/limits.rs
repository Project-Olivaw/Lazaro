//! Action → joint targets → slew/budget limiter. Mirror of `lazaro_sim.limits` (fixtures/limiter.json).
//!
//! The combined budget exists for USB power: both MG90S slamming at once is what sags VBUS. The
//! policies were trained inside this limiter, so the robot behaves like the simulation did.

use lazaro_params::{BUDGET_STEP_CDEG, JOINT_HI_CDEG, JOINT_LO_CDEG, MAX_STEP_CDEG};

use crate::fixed::{ONE, Q};

/// Limiter configuration (the defaults come from params.toml).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limits {
    /// Lower joint limits (centidegrees).
    pub lo_cdeg: [i32; 2],
    /// Upper joint limits (centidegrees).
    pub hi_cdeg: [i32; 2],
    /// Per-joint step per tick.
    pub max_step_cdeg: i32,
    /// Combined step per tick.
    pub budget_step_cdeg: i32,
}

impl Limits {
    /// The robot's limits.
    pub const ROBOT: Self = Self {
        lo_cdeg: JOINT_LO_CDEG,
        hi_cdeg: JOINT_HI_CDEG,
        max_step_cdeg: MAX_STEP_CDEG,
        budget_step_cdeg: BUDGET_STEP_CDEG,
    };

    /// Map one joint's Q12 action in [-1, 1] to centidegrees (0 → 0, +1 → hi, -1 → lo).
    #[must_use]
    pub fn action_to_target(&self, joint: usize, a_q12: i32) -> i32 {
        let a = a_q12.clamp(-ONE, ONE);
        if a >= 0 {
            (a * self.hi_cdeg[joint]) >> Q
        } else {
            -(((-a) * (-self.lo_cdeg[joint])) >> Q)
        }
    }

    /// Both joints.
    #[must_use]
    pub fn actions_to_targets(&self, a_q12: [i32; 2]) -> [i32; 2] {
        [self.action_to_target(0, a_q12[0]), self.action_to_target(1, a_q12[1])]
    }

    /// One tick: clamp each step, scale both into the combined budget, clamp to the range.
    #[must_use]
    pub fn step(&self, prev_cdeg: [i32; 2], want_cdeg: [i32; 2]) -> [i32; 2] {
        let mut steps = [0i32; 2];
        for j in 0..2 {
            steps[j] = (want_cdeg[j] - prev_cdeg[j]).clamp(-self.max_step_cdeg, self.max_step_cdeg);
        }
        let total = steps[0].abs() + steps[1].abs();
        if total > self.budget_step_cdeg {
            for s in &mut steps {
                let mag = (s.abs() * self.budget_step_cdeg) / total;
                *s = if *s >= 0 { mag } else { -mag };
            }
        }
        let mut out = [0i32; 2];
        for j in 0..2 {
            out[j] = (prev_cdeg[j] + steps[j]).clamp(self.lo_cdeg[j], self.hi_cdeg[j]);
        }
        out
    }

    /// Clamp a target pair to the joint ranges (direct `pose` commands).
    #[must_use]
    pub fn clamp(&self, t: [i32; 2]) -> [i32; 2] {
        [t[0].clamp(self.lo_cdeg[0], self.hi_cdeg[0]), t[1].clamp(self.lo_cdeg[1], self.hi_cdeg[1])]
    }

    /// Q12 action that maps (approximately) back to `targets` — what a skill starts with.
    #[must_use]
    pub fn targets_to_action(&self, t: [i32; 2]) -> [i32; 2] {
        let mut a = [0i32; 2];
        for j in 0..2 {
            // Python: round(t / hi * 4096) — computed here with integer rounding.
            let hi = self.hi_cdeg[j];
            let num = t[j] * ONE;
            let r = if num >= 0 { (num + hi / 2) / hi } else { -((-num + hi / 2) / hi) };
            a[j] = r.clamp(-ONE, ONE);
        }
        a
    }
}
