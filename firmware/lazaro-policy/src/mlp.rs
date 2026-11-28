//! Quantised MLP. Mirror of `lazaro_sim.quant` (fixtures/policy_<skill>.json, bit-exact).
//!
//! Per layer: `acc = b + Σ w·x` in i64, `z = acc >> shift` (Q12), then the tanh LUT on hidden
//! layers. Weights i16 at scale 2^shift, biases i32 at 2^(shift+12).

use lazaro_params::{TANH_LEN, TANH_Q12, TANH_STEP_SHIFT};

use crate::fixed::{ONE, sat16};

/// Widest layer the engine supports (scratch buffers are this long).
pub const MAX_WIDTH: usize = 128;

/// One dense layer, row-major `w[row * cols + col]`.
#[derive(Debug)]
pub struct Layer {
    /// Weights.
    pub w: &'static [i16],
    /// Biases.
    pub b: &'static [i32],
    /// Outputs.
    pub rows: usize,
    /// Inputs.
    pub cols: usize,
    /// Weight scale = 2^shift.
    pub shift: u32,
    /// tanh after this layer.
    pub tanh: bool,
}

/// A whole network.
#[derive(Debug)]
pub struct Mlp {
    /// Input length.
    pub obs_len: usize,
    /// Layers, input first.
    pub layers: &'static [Layer],
}

/// Why a network cannot run.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MlpError {
    /// Input length or layer chaining mismatch, or a layer wider than [`MAX_WIDTH`].
    Shape,
}

/// Odd, piecewise-linear tanh on a Q12 input.
#[must_use]
pub fn tanh_q12(z: i32) -> i16 {
    let a = z.unsigned_abs();
    let idx = (a >> TANH_STEP_SHIFT) as usize;
    let y = if idx >= TANH_LEN - 1 {
        i32::from(TANH_Q12[TANH_LEN - 1])
    } else {
        let lo = i32::from(TANH_Q12[idx]);
        let hi = i32::from(TANH_Q12[idx + 1]);
        let frac = (a & ((1 << TANH_STEP_SHIFT) - 1)) as i32;
        lo + (((hi - lo) * frac) >> TANH_STEP_SHIFT)
    };
    if z < 0 { -y as i16 } else { y as i16 }
}

impl Layer {
    fn forward(&self, x: &[i16], out: &mut [i16]) {
        for (r, o) in out.iter_mut().enumerate().take(self.rows) {
            let row = &self.w[r * self.cols..(r + 1) * self.cols];
            let mut acc = i64::from(self.b[r]);
            for (w, xi) in row.iter().zip(x) {
                acc += i64::from(*w) * i64::from(*xi);
            }
            let z = (acc >> self.shift).clamp(-(1 << 30), 1 << 30) as i32;
            *o = if self.tanh { tanh_q12(z) } else { sat16(z) };
        }
    }
}

impl Mlp {
    /// Check the shapes once (call at boot / in tests).
    ///
    /// # Errors
    ///
    /// [`MlpError::Shape`] if the layers do not chain or exceed [`MAX_WIDTH`].
    pub fn validate(&self) -> Result<(), MlpError> {
        let mut width = self.obs_len;
        for l in self.layers {
            if l.cols != width || l.rows > MAX_WIDTH || l.w.len() != l.rows * l.cols || l.b.len() != l.rows {
                return Err(MlpError::Shape);
            }
            width = l.rows;
        }
        if width != 2 { Err(MlpError::Shape) } else { Ok(()) }
    }

    /// Q12 observation → Q12 action (clamped to ±1).
    ///
    /// # Errors
    ///
    /// [`MlpError::Shape`] if `x` has the wrong length or the network is malformed.
    pub fn forward(&self, x: &[i16]) -> Result<[i32; 2], MlpError> {
        if x.len() != self.obs_len || x.len() > MAX_WIDTH {
            return Err(MlpError::Shape);
        }
        let mut a = [0i16; MAX_WIDTH];
        let mut b = [0i16; MAX_WIDTH];
        a[..x.len()].copy_from_slice(x);
        let mut width = x.len();
        for l in self.layers {
            if l.cols != width || l.rows > MAX_WIDTH {
                return Err(MlpError::Shape);
            }
            l.forward(&a[..width], &mut b[..l.rows]);
            width = l.rows;
            core::mem::swap(&mut a, &mut b);
        }
        if width != 2 {
            return Err(MlpError::Shape);
        }
        Ok([i32::from(a[0]).clamp(-ONE, ONE), i32::from(a[1]).clamp(-ONE, ONE)])
    }
}
