//! Q12 fixed point: 4096 == 1.0. Only shifts and clamps — Rust's `>>` on signed integers is an
//! arithmetic (flooring) shift, exactly like Python's, so the two references agree bit for bit.

/// Fraction bits.
pub const Q: u32 = 12;
/// 1.0 in Q12.
pub const ONE: i32 = 1 << Q;

/// Saturate an `i32` to `i16`.
#[must_use]
pub const fn sat16(v: i32) -> i16 {
    if v > i16::MAX as i32 {
        i16::MAX
    } else if v < i16::MIN as i32 {
        i16::MIN
    } else {
        v as i16
    }
}

/// Saturate an `i64` to `i32`.
#[must_use]
pub const fn sat32(v: i64) -> i32 {
    if v > i32::MAX as i64 {
        i32::MAX
    } else if v < i32::MIN as i64 {
        i32::MIN
    } else {
        v as i32
    }
}

/// Permille (‰) → Q12, clamped to ±1.
#[must_use]
pub fn permille_to_q12(p: i32) -> i16 {
    let q = (p.clamp(-1000, 1000) * ONE) / 1000;
    q as i16
}
