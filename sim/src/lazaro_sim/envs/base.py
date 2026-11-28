# pyright: reportAttributeAccessIssue=false
# (mujoco is a compiled extension without type stubs)
"""Gymnasium env: the policy sees exactly what the firmware sees (Q12 frames from raw IMU counts,
its own last targets and actions) and acts through the same integer limiter."""

from __future__ import annotations

from typing import Any

import gymnasium as gym
import numpy as np

from lazaro_sim.envs.skill import Skill, StepTruth
from lazaro_sim.fixed import ONE, to_q12
from lazaro_sim.limits import JointLimits, action_to_target, limit_step
from lazaro_sim.obs import FRAME_LEN, History, ObsScales, build_frame, mount_matrix_q14
from lazaro_sim.params import Params, load
from lazaro_sim.sim import CDEG, Sim


def make_limits(p: Params) -> JointLimits:
    """The limiter configuration from params.toml."""
    (l1, h1), (l2, h2) = p.joint_range_cdeg
    return JointLimits((l1, l2), (h1, h2), p.control.max_step_cdeg, p.control.budget_step_cdeg)


class LazaroEnv(gym.Env[np.ndarray, np.ndarray]):
    """One skill, one robot. Observation: `history × FRAME_LEN` floats (= Q12 / 4096)."""

    metadata = {"render_modes": ["rgb_array"], "render_fps": 50}

    def __init__(
        self,
        skill: Skill,
        randomize: float = 1.0,
        params: Params | None = None,
        render_mode: str | None = None,
    ) -> None:
        self.p = params or load()
        self.skill = skill
        self.sim = Sim(self.p, randomize=randomize)
        self.lim = make_limits(self.p)
        self.scales = ObsScales.for_ranges(self.p.imu.accel_range_g, self.p.imu.gyro_range_dps)
        self.mount = mount_matrix_q14(self.p.imu.mount_rotation)
        self.hist = History(self.p.control.history)
        n = self.p.control.history * FRAME_LEN
        self.observation_space = gym.spaces.Box(-4.0, 4.0, (n,), np.float32)
        self.action_space = gym.spaces.Box(-1.0, 1.0, (2,), np.float32)
        self.render_mode = render_mode
        self._renderer: Any = None
        self.targets: tuple[int, int] = (0, 0)
        self.action_q12: tuple[int, int] = (0, 0)
        self.t = 0.0
        self.steps = 0
        self.max_steps = round(skill.episode_s * self.p.control.policy_hz)

    # ------------------------------------------------------------------ gym API
    def reset(self, *, seed: int | None = None, options: dict[str, Any] | None = None):
        super().reset(seed=seed)
        if seed is not None:
            self.sim.rng = np.random.default_rng(seed)
        rng = self.sim.rng
        pose = self.skill.begin(rng, options or {})
        self.sim.reset(pose, settle_s=self.skill.settle_s)
        j = self.sim.target_rad / CDEG
        self.targets = (round(j[0]), round(j[1]))
        self.action_q12 = (to_q12(j[0] / self.lim.hi_cdeg[0]), to_q12(j[1] / self.lim.hi_cdeg[1]))
        self.t = 0.0
        self.steps = 0
        self.hist.reset(self._frame())
        return self._obs(), {}

    def step(self, action: np.ndarray):
        a = np.clip(np.asarray(action, dtype=float), -1.0, 1.0)
        aq = (to_q12(a[0]), to_q12(a[1]))
        want = (
            action_to_target(aq[0], self.lim.lo_cdeg[0], self.lim.hi_cdeg[0]),
            action_to_target(aq[1], self.lim.lo_cdeg[1], self.lim.hi_cdeg[1]),
        )
        prev_action = self.action_q12
        self.targets = limit_step(self.targets, want, self.lim)
        self.action_q12 = aq
        self.sim.command(self.targets)
        self.skill.before_tick(self.sim, self.t)
        self.sim.tick()
        self.t += 1.0 / self.p.control.policy_hz
        self.steps += 1
        self.hist.push(self._frame())
        truth = StepTruth(
            sim=self.sim,
            t=self.t,
            action=a,
            prev_action=np.array(prev_action, dtype=float) / ONE,
            targets_rad=np.array(self.targets, dtype=float) * CDEG,
            servo_current_a=self.sim.servo_current_a,
            brownout=self.sim.ep.power.brownout,
        )
        reward, terminated, info = self.skill.reward(truth)
        if truth.brownout:
            terminated = True
            info["brownout"] = True
        truncated = self.steps >= self.max_steps
        if terminated or truncated:
            info.update(self.skill.summary())
        return self._obs(), float(reward), terminated, truncated, info

    # ------------------------------------------------------------------ helpers
    def _frame(self) -> list[int]:
        acc, gyr = self.sim.imu_raw
        cmd = [to_q12(c) for c in self.skill.command(self.t)]
        return build_frame(
            [int(v) for v in acc],
            [int(v) for v in gyr],
            [0, 0, 0],
            self.mount,
            self.targets,
            self.action_q12,
            cmd,
            self.scales,
        )

    def _obs(self) -> np.ndarray:
        return np.asarray(self.hist.flat(), dtype=np.float32) / ONE

    def render(self):
        if self._renderer is None:
            import mujoco

            self._renderer = mujoco.Renderer(self.sim.m, 480, 640)
            self._cam = mujoco.MjvCamera()
            self._cam.lookat[:] = [0.0, 0.0, 0.05]
            self._cam.distance = 0.36
            self._cam.azimuth = 90.0
            self._cam.elevation = -8.0
        self._cam.azimuth = self.sim.yaw_deg + 90.0  # side-on to the plane of motion
        self._cam.lookat[0] = float(self.sim.d.qpos[0])
        self._cam.lookat[1] = float(self.sim.d.qpos[1])
        self._renderer.update_scene(self.sim.d, self._cam)
        return self._renderer.render()

    def close(self) -> None:
        if self._renderer is not None:
            self._renderer.close()
            self._renderer = None
