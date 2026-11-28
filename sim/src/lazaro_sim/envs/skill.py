"""What a skill is: where episodes start, what command inputs the policy sees, and the reward.

Rewards use simulator truth (tilt, joint angles, current) — the policy itself only ever sees the
firmware observation. Each skill also reports a `summary()` with its success metric so `eval`
can gate the catalogue on it.
"""

from __future__ import annotations

import math
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

import numpy as np

from lazaro_sim.sim import Pose, Sim

STAND_TILT_RAD = math.radians(12.0)
STAND_ANGVEL = 1.0


@dataclass
class StepTruth:
    """Everything a reward may look at after one control tick."""

    sim: Sim
    t: float
    action: np.ndarray
    prev_action: np.ndarray
    targets_rad: np.ndarray
    servo_current_a: float
    brownout: bool

    @property
    def standing(self) -> bool:
        """Base flat on the table and still."""
        return (
            self.sim.uprightness > math.cos(STAND_TILT_RAD)
            and float(np.linalg.norm(self.sim.base_angvel)) < STAND_ANGVEL
        )


class Skill(ABC):
    """Base class; subclasses are registered in `lazaro_sim.envs.SKILLS`."""

    name: str = ""
    """Catalogue id (also the firmware's skill id and the policy file name)."""
    title: str = ""
    episode_s: float = 5.0
    settle_s: float = 0.4
    dt: float = 0.02
    TUNABLES: dict[str, tuple[float, float]] = {}
    """Reward weights `lazaro tune` may search: name → (low, high). Never the success metric."""

    @abstractmethod
    def begin(self, rng: np.random.Generator, options: dict[str, Any]) -> Pose:
        """Reset per-episode state and return the starting pose."""

    def command(self, t: float) -> tuple[float, float, float]:
        """The skill's command inputs at time `t` (each in [-1, 1])."""
        return (0.0, 0.0, 0.0)

    def before_tick(self, sim: Sim, t: float) -> None:  # noqa: B027 - optional hook
        """Disturbances (pushes) applied before the physics tick."""

    @abstractmethod
    def reward(self, s: StepTruth) -> tuple[float, bool, dict[str, Any]]:
        """(reward, terminated, info) for one tick."""

    @abstractmethod
    def summary(self) -> dict[str, Any]:
        """Episode metrics; must contain `success` (bool)."""


def power_penalty(s: StepTruth, budget_a: float, energy_w: float) -> float:
    """Penalise current above the sustained budget, plus (optionally) all current."""
    over = max(0.0, s.servo_current_a - budget_a)
    return 2.0 * over + energy_w * s.servo_current_a + (5.0 if s.brownout else 0.0)


def smooth_penalty(s: StepTruth, w: float) -> float:
    """Penalise action jumps (servo chatter heats the MG90S and sags VBUS)."""
    return w * float(np.sum((s.action - s.prev_action) ** 2))
