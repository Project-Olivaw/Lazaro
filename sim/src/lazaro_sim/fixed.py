"""Integer helpers that behave exactly like the Rust firmware (`lazaro-policy::fixed`).

Rust `>>` on signed ints is an arithmetic shift (floor), and so is Python's — we only ever use
shifts and clamps here, never `/` on negative numbers, so both sides agree bit for bit.
"""

from __future__ import annotations

Q = 12
"""Fixed-point fraction bits for observations and actions: 4096 == 1.0."""
ONE = 1 << Q
I16_MIN = -32768
I16_MAX = 32767


def clamp(v: int, lo: int, hi: int) -> int:
    """`v.clamp(lo, hi)`."""
    return lo if v < lo else hi if v > hi else v


def mul_shift(v: int, mul: int, shift: int) -> int:
    """`(v as i32 * mul) >> shift` (floor)."""
    return (v * mul) >> shift


def sat16(v: int) -> int:
    """Saturate to i16."""
    return clamp(v, I16_MIN, I16_MAX)


def to_q12(x: float) -> int:
    """Float → Q12 i16 with rounding (only used on the host side: sim and export)."""
    return sat16(round(x * ONE))
