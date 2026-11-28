# pyright: reportAttributeAccessIssue=false
# (mujoco is a compiled extension without type stubs)
"""The simulated robot without any RL: physics + MG90S servos + latency + IMU + USB power.

One `tick()` is one 20 ms control period. Everything that drives the robot (the RL env, the
firmware-in-the-loop bridge, the app's sim-server, renders) goes through this class, so they all
see the same robot.
"""

from __future__ import annotations

import math
from collections import deque
from dataclasses import dataclass

import mujoco
import numpy as np

from lazaro_sim.model import build_model
from lazaro_sim.params import Params, load
from lazaro_sim.randomization import Episode, Randomizer
from lazaro_sim.servo import drive_torque, duty, supply_current

CDEG = math.pi / 18000.0


@dataclass(frozen=True)
class Pose:
    """An initial configuration: base pitch about +y (rad), small roll/yaw, joint angles (rad)."""

    pitch: float
    joints: tuple[float, float]
    roll: float = 0.0
    yaw: float = 0.0
    drop_m: float = 0.002


def quat_from_euler(roll: float, pitch: float, yaw: float) -> np.ndarray:
    """MuJoCo (w, x, y, z) quaternion for intrinsic z-y-x (yaw, pitch, roll)."""
    q = np.zeros(4)
    mujoco.mju_euler2Quat(q, np.array([roll, pitch, yaw]), "xyz")
    return q


class Sim:
    """A randomisable Lázaro in MuJoCo."""

    def __init__(self, params: Params | None = None, randomize: float = 1.0, seed: int | None = None):
        self.p = params or load()
        self.m = build_model(self.p)
        self.d = mujoco.MjData(self.m)
        self.rng = np.random.default_rng(seed)
        self.rand = Randomizer(self.m, self.p, scale=randomize)
        self.dt = self.p.control.physics_dt_s
        self.decimation = self.p.control.decimation
        self.vnom = self.p.power.vbus_v
        self.base_id = self.m.body("base").id
        self.jq = np.array([self.m.joint("j1").qposadr[0], self.m.joint("j2").qposadr[0]])
        self.jv = np.array([self.m.joint("j1").dofadr[0], self.m.joint("j2").dofadr[0]])
        self.ep: Episode = self.rand.sample(self.rng)
        self.target_rad = np.zeros(2)
        self.queue: deque[tuple[float, np.ndarray]] = deque()
        self.servo_current_a = 0.0
        self.vbus_ratio = 1.0
        self.limp = False

    # ---------------------------------------------------------------- reset / placement
    def reset(self, pose: Pose, settle_s: float = 0.4) -> None:
        """New randomised episode starting from `pose`, settled with the servos holding it."""
        self.ep = self.rand.sample(self.rng)
        mujoco.mj_resetData(self.m, self.d)
        self.d.qpos[3:7] = quat_from_euler(pose.roll, pose.pitch, pose.yaw)
        self.d.qpos[self.jq] = pose.joints
        mujoco.mj_forward(self.m, self.d)
        self.d.qpos[2] += -self._lowest_point() + pose.drop_m
        mujoco.mj_forward(self.m, self.d)
        self.target_rad = np.array(pose.joints, dtype=float)
        self.queue.clear()
        self.limp = False
        for _ in range(max(1, round(settle_s / (self.dt * self.decimation)))):
            self.tick()
        self.ep.power.peak_current_a = 0.0
        self.ep.power.overload_s = 0.0
        self.ep.power.brownout = False

    def _lowest_point(self) -> float:
        lowest = math.inf
        for g in range(self.m.ngeom):
            if self.m.geom_type[g] != mujoco.mjtGeom.mjGEOM_BOX:
                continue
            half = self.m.geom_size[g]
            rot = self.d.geom_xmat[g].reshape(3, 3)
            corners = np.array([[sx, sy, sz] for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]) * half
            z = (corners @ rot.T)[:, 2] + self.d.geom_xpos[g][2]
            lowest = min(lowest, float(z.min()))
        return lowest

    # ---------------------------------------------------------------- driving
    def command(self, targets_cdeg: tuple[int, int] | list[int]) -> None:
        """Queue new joint targets; they reach the servos after the episode's latency."""
        t = self.d.time + self.ep.latency_s
        self.queue.append((t, np.array(targets_cdeg, dtype=float) * CDEG))

    def set_limp(self, limp: bool) -> None:
        """No PWM pulses: the servos stop driving (gears + back-EMF still resist)."""
        self.limp = limp

    def tick(self) -> None:
        """Advance one control period (`decimation` physics steps)."""
        for _ in range(self.decimation):
            while self.queue and self.queue[0][0] <= self.d.time:
                self.target_rad = self.queue.popleft()[1]
            q = self.d.qpos[self.jq]
            qd = self.d.qvel[self.jv]
            dd = np.zeros(2) if self.limp else duty(self.ep.servo, self.target_rad, q)
            self.d.ctrl[:] = drive_torque(self.ep.servo, dd, self.vbus_ratio)
            self.servo_current_a = supply_current(self.ep.servo, dd, qd)
            self.vbus_ratio = self.ep.power.step(self.servo_current_a, self.dt, self.vnom)
            self.d.xfrc_applied[self.base_id, :3] = self._cable_force()
            mujoco.mj_step(self.m, self.d)
            self.ep.imu.update(self.d.sensordata[0:3], self.d.sensordata[3:6], self.dt, self.rng)

    def _cable_force(self) -> np.ndarray:
        return self.ep.cable_force_n

    def push(self, impulse_ns: np.ndarray) -> None:
        """Apply an instantaneous push (N·s, world frame) to the base's centre of mass."""
        self.d.qvel[0:3] += impulse_ns / float(np.sum(self.m.body_mass[1:]))

    def flick(self, omega_rad_s: float) -> None:
        """Knock the robot like a finger would: spin the base about the y axis (+ tips it towards +x)."""
        self.d.qvel[4] += omega_rad_s

    # ---------------------------------------------------------------- truth (for rewards)
    @property
    def base_rot(self) -> np.ndarray:
        """Base orientation (world ← base)."""
        return self.d.xmat[self.base_id].reshape(3, 3)

    @property
    def pitch(self) -> float:
        """Signed tilt in the plane of motion (rad): + when the base tips towards +x."""
        r = self.base_rot
        return math.atan2(r[0, 2], r[2, 2])

    @property
    def yaw_deg(self) -> float:
        """Heading of the base's x axis in the world (deg) — cameras use it to stay side-on."""
        r = self.base_rot
        return math.degrees(math.atan2(r[1, 0], r[0, 0]))

    @property
    def uprightness(self) -> float:
        """cos(tilt) of the base normal vs. world up, in [-1, 1]."""
        return float(self.base_rot[2, 2])

    @property
    def base_angvel(self) -> np.ndarray:
        """Base angular velocity (rad/s, base frame)."""
        return self.d.qvel[3:6].copy()

    @property
    def joints(self) -> np.ndarray:
        """Measured joint angles (rad) — the robot itself cannot see these."""
        return self.d.qpos[self.jq].copy()

    @property
    def joint_vel(self) -> np.ndarray:
        """Joint speeds (rad/s)."""
        return self.d.qvel[self.jv].copy()

    @property
    def beam_tip_z(self) -> float:
        """Height of the beam tip (m)."""
        return float(self.d.site("beam_tip").xpos[2])

    @property
    def imu_raw(self) -> tuple[np.ndarray, np.ndarray]:
        """Latest int16 accel/gyro counts, as the firmware would read them."""
        return self.ep.imu.accel_raw.copy(), self.ep.imu.gyro_raw.copy()
