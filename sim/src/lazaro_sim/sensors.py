"""MPU-6500-family IMU: MuJoCo's ideal accelerometer/gyro → what the firmware actually reads.

Chain per physics step: ideal specific force / rate (site frame) → mount error rotation (the chip
is never perfectly square on the plate) → first-order low-pass at the DLPF bandwidth → at
`sample_hz`: + bias + white noise → saturate → quantise to int16 counts (sample-and-hold).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from lazaro_sim.params import ImuParams

GRAVITY = 9.81


@dataclass
class ImuState:
    """Per-episode IMU constants (biases, noise, mount error) + filter/sample state."""

    p: ImuParams
    accel_bias_g: np.ndarray
    gyro_bias_rad_s: np.ndarray
    noise_scale: float
    mount_error: np.ndarray
    """3×3 rotation sensor-ideal → sensor-actual (small)."""
    lp_accel: np.ndarray = field(default_factory=lambda: np.zeros(3))
    lp_gyro: np.ndarray = field(default_factory=lambda: np.zeros(3))
    accel_raw: np.ndarray = field(default_factory=lambda: np.zeros(3, dtype=np.int64))
    gyro_raw: np.ndarray = field(default_factory=lambda: np.zeros(3, dtype=np.int64))
    sample_timer_s: float = 0.0
    primed: bool = False

    @staticmethod
    def nominal(p: ImuParams) -> ImuState:
        """No bias, no noise, perfect mount."""
        return ImuState(p, np.zeros(3), np.zeros(3), 0.0, np.eye(3))

    @property
    def accel_lsb_per_g(self) -> float:
        return 32768.0 / self.p.accel_range_g

    @property
    def gyro_lsb_per_rad_s(self) -> float:
        return 32768.0 / math.radians(self.p.gyro_range_dps)

    def update(self, accel_site: np.ndarray, gyro_site: np.ndarray, dt: float, rng: np.random.Generator) -> None:
        """Feed the ideal site-frame readings (m/s², rad/s) for one physics step of `dt`."""
        # MuJoCo's site frame is the BASE frame (the site has no rotation); express the readings
        # in the chip frame: base = R_mount · chip  →  chip = R_mountᵀ · base.
        mount = np.asarray(self.p.mount_rotation, dtype=float)
        a_chip = self.mount_error @ (mount.T @ (accel_site / GRAVITY))
        g_chip = self.mount_error @ (mount.T @ gyro_site)
        if not self.primed:
            self.lp_accel, self.lp_gyro, self.primed = a_chip.copy(), g_chip.copy(), True
        alpha = 1.0 - math.exp(-2.0 * math.pi * self.p.dlpf_hz * dt)
        self.lp_accel += alpha * (a_chip - self.lp_accel)
        self.lp_gyro += alpha * (g_chip - self.lp_gyro)
        self.sample_timer_s -= dt
        if self.sample_timer_s <= 0.0:
            self.sample_timer_s += 1.0 / self.p.sample_hz
            self._sample(rng)

    def _sample(self, rng: np.random.Generator) -> None:
        a = self.lp_accel + self.accel_bias_g + rng.normal(0, self.p.accel_noise_g * self.noise_scale, 3)
        g = self.lp_gyro + self.gyro_bias_rad_s + rng.normal(0, self.p.gyro_noise_rad_s * self.noise_scale, 3)
        self.accel_raw = np.clip(np.round(a * self.accel_lsb_per_g), -32768, 32767).astype(np.int64)
        self.gyro_raw = np.clip(np.round(g * self.gyro_lsb_per_rad_s), -32768, 32767).astype(np.int64)
