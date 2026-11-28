"""Action → joint target mapping and the slew/budget limiter. Integer, mirrored bit for bit by
`lazaro-policy::limits` in the firmware; `fixtures/limiter.json` pins both sides.

Why a combined budget: on USB power both MG90S slamming at once is what sags VBUS. Limiting the
*sum* of the per-tick steps keeps the peak current down; the policies are trained inside it.
"""

from __future__ import annotations

from dataclasses import dataclass

from lazaro_sim.fixed import ONE, Q, clamp


@dataclass(frozen=True)
class JointLimits:
    """Joint ranges (centidegrees) and the per-tick step limits."""

    lo_cdeg: tuple[int, int]
    hi_cdeg: tuple[int, int]
    max_step_cdeg: int
    budget_step_cdeg: int


def action_to_target(a_q12: int, lo_cdeg: int, hi_cdeg: int) -> int:
    """Map a Q12 action in [-1, 1] to centidegrees: 0 → 0, +1 → hi, -1 → lo."""
    a = clamp(a_q12, -ONE, ONE)
    if a >= 0:
        return (a * hi_cdeg) >> Q
    return -(((-a) * (-lo_cdeg)) >> Q)


def limit_step(prev_cdeg: tuple[int, int], want_cdeg: tuple[int, int], lim: JointLimits) -> tuple[int, int]:
    """One 20 ms tick of the limiter: clamp each joint's step, then scale both steps so their
    absolute sum stays within the budget, then clamp to the joint range."""
    steps = [clamp(w - p, -lim.max_step_cdeg, lim.max_step_cdeg) for p, w in zip(prev_cdeg, want_cdeg, strict=True)]
    total = abs(steps[0]) + abs(steps[1])
    if total > lim.budget_step_cdeg:
        # (step * budget) / total, rounded toward zero, computed with non-negative operands only.
        steps = [(1 if s >= 0 else -1) * ((abs(s) * lim.budget_step_cdeg) // total) for s in steps]
    out = [clamp(p + s, lo, hi) for p, s, lo, hi in zip(prev_cdeg, steps, lim.lo_cdeg, lim.hi_cdeg, strict=True)]
    return (out[0], out[1])
