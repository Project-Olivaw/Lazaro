# pyright: reportAttributeAccessIssue=false
# (mujoco is a compiled extension without type stubs)
"""Domain randomisation: every episode gets a slightly different robot, so the policy cannot
over-fit to a model we know is wrong (masses guessed, clone servos, a cable pulling on the base).

`scale=0` gives the nominal robot (used by tests and for clean renders); `scale=1` the ranges
below; values in between shrink every range proportionally (curriculum / ablations).
"""

from __future__ import annotations

from dataclasses import dataclass

import mujoco
import numpy as np

from lazaro_sim.params import Params
from lazaro_sim.power import PowerState
from lazaro_sim.sensors import ImuState
from lazaro_sim.servo import ServoState


@dataclass(frozen=True)
class Ranges:
    """Half-widths (relative or absolute) of each randomised quantity at scale 1."""

    mass_rel: float = 0.15
    com_shift_m: float = 0.003
    friction: tuple[float, float] = (0.5, 1.1)
    stall_torque_rel: float = 0.25
    full_drive_error_rel: float = 0.35
    deadband_rel: float = 0.6
    speed_rel: float = 0.2
    damping_rel: float = 0.25
    latency_s: tuple[float, float] = (0.006, 0.026)
    imu_noise_scale: tuple[float, float] = (0.7, 1.6)
    mount_error_rad: float = 0.05
    gyro_residual_rel: float = 0.25
    port_limit_a: tuple[float, float] = (0.95, 1.5)
    source_resistance_ohm: tuple[float, float] = (0.25, 0.5)
    cable_force_n: float = 0.03


@dataclass
class Episode:
    """The randomised robot for one episode."""

    servo: ServoState
    imu: ImuState
    power: PowerState
    latency_s: float
    cable_force_n: np.ndarray
    cable_point_m: np.ndarray


class Randomizer:
    """Applies `Ranges` × `scale` to a model in place (restoring nominal values first)."""

    def __init__(self, model: mujoco.MjModel, params: Params, scale: float = 1.0, ranges: Ranges | None = None):
        self.m = model
        self.p = params
        self.scale = scale
        self.r = ranges or Ranges()
        self._mass = model.body_mass.copy()
        self._inertia = model.body_inertia.copy()
        self._ipos = model.body_ipos.copy()
        self._friction = model.geom_friction.copy()
        self._damping = model.dof_damping.copy()

    def _u(self, rng: np.random.Generator, half: float, size: int | tuple[int, ...] | None = None) -> np.ndarray:
        return np.asarray(rng.uniform(-half * self.scale, half * self.scale, size))

    def _span(self, rng: np.random.Generator, lo_hi: tuple[float, float], nominal: float) -> float:
        lo, hi = lo_hi
        lo = nominal + (lo - nominal) * self.scale
        hi = nominal + (hi - nominal) * self.scale
        return float(rng.uniform(lo, hi))

    def sample(self, rng: np.random.Generator) -> Episode:
        """Randomise the model and return the episode's servo/IMU/power state."""
        m, p, r = self.m, self.p, self.r
        k = 1.0 + self._u(rng, r.mass_rel, m.nbody)
        k[0] = 1.0
        m.body_mass[:] = self._mass * k
        m.body_inertia[:] = self._inertia * k[:, None]
        m.body_ipos[:] = self._ipos + self._u(rng, r.com_shift_m, (m.nbody, 3)) * (np.arange(m.nbody) > 0)[:, None]
        mu = self._span(rng, r.friction, float(self._friction[0, 0]))
        m.geom_friction[:] = self._friction
        m.geom_friction[:, 0] = mu
        m.dof_damping[:] = self._damping * (1.0 + self._u(rng, r.damping_rel, m.nv))

        servo = ServoState.nominal(p.servo)
        servo.stall_torque_nm = servo.stall_torque_nm * (1.0 + self._u(rng, r.stall_torque_rel, 2))
        servo.full_drive_error_rad = servo.full_drive_error_rad * (1.0 + self._u(rng, r.full_drive_error_rel, 2))
        servo.deadband_rad = servo.deadband_rad * (1.0 + self._u(rng, r.deadband_rel, 2))
        servo.no_load_speed_rad_s = servo.no_load_speed_rad_s * (1.0 + self._u(rng, r.speed_rel, 2))

        imu = ImuState.nominal(p.imu)
        imu.accel_bias_g = self._u(rng, p.imu.accel_bias_g, 3)
        imu.gyro_bias_rad_s = self._u(rng, p.imu.gyro_bias_rad_s * r.gyro_residual_rel, 3)
        imu.noise_scale = self._span(rng, r.imu_noise_scale, 1.0) if self.scale > 0 else 0.0
        imu.mount_error = _small_rotation(self._u(rng, r.mount_error_rad, 3))

        power = PowerState.nominal(p.power)
        power.port_limit_a = self._span(rng, r.port_limit_a, p.power.port_limit_a)
        power.source_resistance_ohm = self._span(rng, r.source_resistance_ohm, p.power.source_resistance_ohm)

        lat_mid = 0.5 * (p.control.latency_s[0] + p.control.latency_s[1])
        latency = self._span(rng, r.latency_s, lat_mid)
        force = np.array([float(self._u(rng, r.cable_force_n)), 0.0, float(self._u(rng, r.cable_force_n))])
        point = np.array([float(self._u(rng, 0.02)), float(self._u(rng, 0.03)), 0.004])
        return Episode(servo, imu, power, latency, force, point)


def _small_rotation(rv: np.ndarray) -> np.ndarray:
    """Rotation matrix for a rotation vector."""
    angle = float(np.linalg.norm(rv))
    if angle < 1e-12:
        return np.eye(3)
    k = rv / angle
    kx = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(angle) * kx + (1 - np.cos(angle)) * kx @ kx
