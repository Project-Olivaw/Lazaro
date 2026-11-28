"""The catalogue: get up, gentle get up, lie down, wave, lean."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from lazaro_sim.envs.skill import Skill, StepTruth, power_penalty, smooth_penalty
from lazaro_sim.sim import Pose

DEG = math.pi / 180.0
SERVO_BUDGET_A = 0.9


def _random_joints(rng: np.random.Generator, lim_deg: float = 90.0) -> tuple[float, float]:
    j = rng.uniform(-lim_deg, lim_deg, 2) * DEG
    return (float(j[0]), float(j[1]))


class GetUp(Skill):
    """From wherever it landed to flat on its base, arm up, still — and stay there."""

    name = "getup"
    title = "Get up"
    episode_s = 5.0
    energy_w = 0.02
    smooth_w = 0.02
    impact_w = 0.0
    stand_bonus = 1.0
    deep_start_p = 0.0
    """Curriculum: share of fallen starts rolled past 105° (the as-built robot can rest at ~145°).
    Training-only — `lazaro eval` keeps the default distribution so success rates stay comparable."""
    TUNABLES = {
        "deep_start_p": (0.0, 0.5),
        "energy_w": (0.0, 0.3),
        "smooth_w": (0.0, 0.2),
        "impact_w": (0.0, 0.1),
        "stand_bonus": (0.5, 2.0),
    }

    def begin(self, rng: np.random.Generator, options: dict[str, Any]) -> Pose:
        self.rng = rng
        self.stand_run = 0.0
        self.time_to_stand: float | None = None
        self.peak_current = 0.0
        self.peak_angvel = 0.0
        self.brownout = False
        self.started_standing = False
        side = 1.0 if rng.random() < 0.5 else -1.0
        u = float(options.get("u", rng.random()))
        roll, yaw = float(rng.uniform(-0.08, 0.08)), float(rng.uniform(-math.pi, math.pi))
        if u < 0.7:  # fallen on its side (optionally "deep": rolled over onto the servo stack)
            deep = rng.random() < self.deep_start_p
            pitch = side * float(rng.uniform(105.0, 150.0) if deep else rng.uniform(75.0, 105.0)) * DEG
            return Pose(pitch, _random_joints(rng), roll, yaw, drop_m=float(rng.uniform(0.0, 0.01)))
        if u < 0.88:  # mid-fall: may land either way during the settle
            pitch = side * float(rng.uniform(20.0, 75.0)) * DEG
            return Pose(pitch, _random_joints(rng), roll, yaw)
        self.started_standing = True
        return Pose(float(rng.uniform(-3.0, 3.0)) * DEG, _random_joints(rng, 35.0), roll, yaw)

    def before_tick(self, sim, t: float) -> None:
        if t > 2.0 and self.rng.random() < 0.004:
            sim.push(np.array([self.rng.uniform(-0.004, 0.004), 0.0, 0.0]))

    def reward(self, s: StepTruth) -> tuple[float, bool, dict[str, Any]]:
        up = s.sim.uprightness
        w = float(np.linalg.norm(s.sim.base_angvel))
        standing = s.standing
        self.stand_run = self.stand_run + self.dt if standing else 0.0
        if self.time_to_stand is None and self.stand_run >= 0.5:
            self.time_to_stand = s.t - 0.5
        self.peak_current = max(self.peak_current, s.servo_current_a)
        self.peak_angvel = max(self.peak_angvel, w)
        self.brownout |= s.brownout
        r = 0.5 * (up + 1.0)
        if standing:
            r += self.stand_bonus + 0.5 * math.exp(-float(np.sum(s.targets_rad**2)) / 0.3)
        r -= power_penalty(s, SERVO_BUDGET_A, self.energy_w)
        r -= smooth_penalty(s, self.smooth_w)
        r -= self.impact_w * max(0.0, w - 4.0) ** 2
        return r, False, {}

    def summary(self) -> dict[str, Any]:
        return {
            "success": self.stand_run >= 1.0 and not self.brownout,
            "time_to_stand_s": self.time_to_stand,
            "started_standing": self.started_standing,
            "peak_current_a": self.peak_current,
            "peak_angvel_rad_s": self.peak_angvel,
            "brownout": self.brownout,
        }


class GetUpGentle(GetUp):
    """Same goal, but every amp and every slam costs: slower, quieter, kinder to the servos."""

    name = "getup_gentle"
    title = "Gentle get up"
    episode_s = 6.0
    energy_w = 0.25
    smooth_w = 0.15
    impact_w = 0.05


class LieDown(Skill):
    """From standing, tip over onto the commanded side without slamming.

    The policy owns only the dynamic phase: the episode ends when the robot arrives (tipped beyond
    `ARRIVE_DEG` on the commanded side). Holding still afterwards is the firmware supervisor's job
    (`Fallen` holds the servos). v1–v3 tried to learn "arrive *and* lie still" in one reward and
    never stopped twitching once there (0 % three times) — see docs/07-train.md.
    """

    name = "lie_down"
    title = "Lie down"
    episode_s = 4.0

    def begin(self, rng: np.random.Generator, options: dict[str, Any]) -> Pose:
        self.side = float(options.get("side", 1.0 if rng.random() < 0.5 else -1.0))
        self.peak_angvel = 0.0
        self.peak_current = 0.0
        self.brownout = False
        self.arrived = False
        self.wrong_side = False
        self.final_pitch = 0.0
        self.prev_phi: float | None = None
        return Pose(float(rng.uniform(-3.0, 3.0)) * DEG, _random_joints(rng, 30.0))

    def command(self, t: float) -> tuple[float, float, float]:
        return (self.side, 0.0, 0.0)

    def reward(self, s: StepTruth) -> tuple[float, bool, dict[str, Any]]:
        pitch = s.sim.pitch
        w = float(np.linalg.norm(s.sim.base_angvel))
        self.peak_angvel = max(self.peak_angvel, w)
        self.peak_current = max(self.peak_current, s.servo_current_a)
        self.brownout |= s.brownout
        self.final_pitch = pitch
        # Potential-based shaping (does not change the optimum) + a time cost: every step is ≤ 0
        # apart from progress, so arriving early is never "worse" than dawdling (no survival bias).
        phi = float(np.clip(self.side * pitch / (ARRIVE_DEG * DEG), -1.0, 1.0))
        r = (phi - (self.prev_phi if self.prev_phi is not None else phi)) * 5.0 - 0.05
        self.prev_phi = phi
        r -= 0.05 * max(0.0, w - 4.0) ** 2
        r -= power_penalty(s, SERVO_BUDGET_A, 0.02) + smooth_penalty(s, 0.02)
        if self.side * pitch >= ARRIVE_DEG * DEG:
            self.arrived = True
            r += 5.0 - 0.5 * max(0.0, w - GENTLE_PEAK)
            return r, True, {}
        if self.side * pitch <= -60.0 * DEG:
            self.wrong_side = True
            return r - 5.0, True, {}
        return r, False, {}

    def summary(self) -> dict[str, Any]:
        return {
            # "Gentle" = peak spin < 9 rad/s; a passive fall from standing reaches ≈ 14 rad/s.
            "success": self.arrived and self.peak_angvel < GENTLE_PEAK and not self.brownout,
            "arrived": self.arrived,
            "wrong_side": self.wrong_side,
            "peak_angvel_rad_s": self.peak_angvel,
            "final_pitch_deg": self.final_pitch / DEG,
            "peak_current_a": self.peak_current,
            "brownout": self.brownout,
        }


ARRIVE_DEG = 70.0
STILL = 0.8
GENTLE_PEAK = 9.0


class Wave(Skill):
    """Stay standing while the arm waves to the beat given by the phase inputs."""

    name = "wave"
    title = "Wave"
    episode_s = 6.0

    def begin(self, rng: np.random.Generator, options: dict[str, Any]) -> Pose:
        self.freq = float(options.get("freq", rng.uniform(0.5, 1.5)))
        self.amp = float(options.get("amp", rng.uniform(0.3, 1.0)))
        self.phase0 = float(rng.uniform(0, 2 * math.pi))
        self.err_sum = 0.0
        self.n = 0
        self.fell = False
        self.brownout = False
        return Pose(float(rng.uniform(-2.0, 2.0)) * DEG, _random_joints(rng, 20.0))

    def _phase(self, t: float) -> float:
        return self.phase0 + 2 * math.pi * self.freq * t

    def command(self, t: float) -> tuple[float, float, float]:
        ph = self._phase(t)
        return (math.sin(ph), math.cos(ph), self.amp)

    def reward(self, s: StepTruth) -> tuple[float, bool, dict[str, Any]]:
        want = self.amp * 60.0 * DEG * math.sin(self._phase(s.t))
        err = float(s.sim.joints[1]) - want
        if s.t > 0.5:
            self.err_sum += err * err
            self.n += 1
        self.brownout |= s.brownout
        fell = s.sim.uprightness < math.cos(45.0 * DEG)
        self.fell |= fell
        r = math.exp(-((err / 0.25) ** 2)) + (0.5 if s.standing else 0.0)
        r -= 0.5 * float(s.sim.joints[0] ** 2)
        r -= power_penalty(s, SERVO_BUDGET_A, 0.02) + smooth_penalty(s, 0.005)
        if fell:
            r -= 10.0
        return r, fell, {}

    def summary(self) -> dict[str, Any]:
        rms = math.sqrt(self.err_sum / max(1, self.n)) / DEG
        return {
            "success": not self.fell and rms < 12.0 and not self.brownout,
            "rms_error_deg": rms,
            "fell": self.fell,
            "brownout": self.brownout,
        }


class Lean(Skill):
    """Balance on the edge of the base at the commanded tilt (c0 × 30°): the phone's tilt mode."""

    name = "lean"
    title = "Lean (tilt mode)"
    episode_s = 8.0
    max_lean_deg = 30.0

    def begin(self, rng: np.random.Generator, options: dict[str, Any]) -> Pose:
        self.rng = rng
        self.next_change = 0.0
        self.target = 0.0
        self.err_sum = 0.0
        self.n = 0
        self.fell = False
        self.brownout = False
        self.fixed = options.get("target")
        self.settle_s = Skill.settle_s
        if options.get("flat") or rng.random() < 0.5:
            return Pose(float(rng.uniform(-2.0, 2.0)) * DEG, _random_joints(rng, 20.0))
        # Start already tipped (barely settled) with a matching target: a policy that only ever
        # starts flat never visits a tilted state and settles for "stay flat" (v1: 14 %).
        tilt = float(rng.choice([-1.0, 1.0]) * rng.uniform(5.0, 35.0))
        self.target = float(np.clip(tilt / self.max_lean_deg, -1.0, 1.0))
        self.next_change = float(rng.uniform(1.5, 3.0))
        self.settle_s = 0.04
        return Pose(tilt * DEG, _random_joints(rng, 90.0))

    def command(self, t: float) -> tuple[float, float, float]:
        return (self.target, 0.0, 0.0)

    def before_tick(self, sim, t: float) -> None:
        if self.fixed is not None:
            self.target = float(self.fixed)
        elif t >= self.next_change:
            self.target = 0.0 if self.rng.random() < 0.25 else float(self.rng.uniform(-1.0, 1.0))
            self.next_change = t + float(self.rng.uniform(1.5, 3.0))

    def reward(self, s: StepTruth) -> tuple[float, bool, dict[str, Any]]:
        want = self.target * self.max_lean_deg * DEG
        err = s.sim.pitch - want
        if s.t > 1.0:
            self.err_sum += err * err
            self.n += 1
        self.brownout |= s.brownout
        fell = abs(s.sim.pitch) > 70.0 * DEG
        self.fell |= fell
        w = float(np.linalg.norm(s.sim.base_angvel))
        # v1/v2 terminated on a fall while every step paid a positive reward: ending early cost the
        # whole rest of the episode, so "stay flat" was the only safe policy and it never leaned.
        # v3: never terminate; the tracking term is ≤ 0 (−1 per 30° of error, capped at −2), so a
        # fall simply keeps costing until the episode ends, and staying flat is not free.
        r = -min(abs(err), 60.0 * DEG) / (30.0 * DEG) + 0.5 * math.exp(-((err / 0.06) ** 2)) - 0.02 * w * w
        r -= power_penalty(s, SERVO_BUDGET_A, 0.02) + smooth_penalty(s, 0.02)
        return r, False, {}

    def summary(self) -> dict[str, Any]:
        rms = math.sqrt(self.err_sum / max(1, self.n)) / DEG
        return {
            "success": not self.fell and rms < 8.0 and not self.brownout,
            "rms_error_deg": rms,
            "fell": self.fell,
            "brownout": self.brownout,
        }
