"""Typed view of `hardware/params.toml` — the one file that describes the robot.

Everything else (MJCF, servo/IMU/power models, firmware constants) is derived from it. Values
are kept in the file's units; the `*_si` helpers convert once, here, at the boundary.
"""

from __future__ import annotations

import math
import tomllib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from lazaro_sim import PARAMS_PATH

MM = 1e-3
G = 1e-3


def _vec(v: Any) -> tuple[float, float, float]:
    x, y, z = (float(a) for a in v)
    return (x, y, z)


@dataclass(frozen=True)
class ServoParams:
    """MG90S electro-mechanical model parameters."""

    stall_torque_nm: float
    no_load_speed_rad_s: float
    stall_current_a: float
    idle_current_a: float
    full_drive_error_rad: float
    deadband_rad: float
    armature_kgm2: float
    frictionloss_nm: float
    backlash_rad: float


@dataclass(frozen=True)
class PowerParams:
    """USB bench supply model."""

    vbus_v: float
    source_resistance_ohm: float
    mcu_current_a: float
    port_limit_a: float
    brownout_hold_s: float
    servo_budget_a: float


@dataclass(frozen=True)
class ImuParams:
    """MPU-6500 family sensor model and mounting."""

    model: str
    i2c_addr: int
    accel_range_g: int
    gyro_range_dps: int
    dlpf_hz: float
    sample_hz: int
    accel_noise_g: float
    gyro_noise_rad_s: float
    accel_bias_g: float
    gyro_bias_rad_s: float
    pos_m: tuple[float, float, float]
    mount_rotation: tuple[tuple[float, float, float], ...]


@dataclass(frozen=True)
class ControlParams:
    """Timing and the shared target limiter."""

    policy_hz: int
    physics_dt_s: float
    history: int
    max_step_cdeg: int
    budget_step_cdeg: int
    latency_s: tuple[float, float]

    @property
    def decimation(self) -> int:
        """Physics steps per policy step."""
        return round(1.0 / (self.policy_hz * self.physics_dt_s))


@dataclass(frozen=True)
class Params:
    """The whole robot description (raw TOML kept in `raw` for codegen and the CAD prompt)."""

    raw: dict[str, Any]
    servo: ServoParams
    power: PowerParams
    imu: ImuParams
    control: ControlParams
    joint_ranges_rad: tuple[tuple[float, float], tuple[float, float]]

    def section(self, name: str) -> dict[str, Any]:
        """A raw TOML section."""
        return self.raw[name]

    @property
    def joint_range_cdeg(self) -> tuple[tuple[int, int], tuple[int, int]]:
        """Joint limits in centidegrees (what the firmware stores)."""
        j1 = self.raw["j1"]["range_deg"]
        j2 = self.raw["j2"]["range_deg"]
        return (
            (round(j1[0] * 100), round(j1[1] * 100)),
            (round(j2[0] * 100), round(j2[1] * 100)),
        )


def load(path: Path = PARAMS_PATH) -> Params:
    """Load and validate `params.toml`."""
    raw = tomllib.loads(path.read_text())
    s = raw["servo"]
    servo = ServoParams(
        stall_torque_nm=float(s["stall_torque_nm"]),
        no_load_speed_rad_s=math.radians(float(s["no_load_speed_dps"])),
        stall_current_a=float(s["stall_current_a"]),
        idle_current_a=float(s["idle_current_a"]),
        full_drive_error_rad=math.radians(float(s["full_drive_error_deg"])),
        deadband_rad=math.radians(float(s["deadband_deg"])),
        armature_kgm2=float(s["armature_kgm2"]),
        frictionloss_nm=float(s["frictionloss_nm"]),
        backlash_rad=math.radians(float(s["backlash_deg"])),
    )
    p = raw["power"]
    power = PowerParams(
        vbus_v=float(p["vbus_v"]),
        source_resistance_ohm=float(p["source_resistance_ohm"]),
        mcu_current_a=float(p["mcu_current_a"]),
        port_limit_a=float(p["port_limit_a"]),
        brownout_hold_s=float(p["brownout_hold_ms"]) * 1e-3,
        servo_budget_a=float(p["servo_budget_a"]),
    )
    i = raw["imu"]
    rot = tuple(_vec(r) for r in i["mount_rotation"])
    imu = ImuParams(
        model=str(i["model"]),
        i2c_addr=int(i["i2c_addr"]),
        accel_range_g=int(i["accel_range_g"]),
        gyro_range_dps=int(i["gyro_range_dps"]),
        dlpf_hz=float(i["dlpf_hz"]),
        sample_hz=int(i["sample_hz"]),
        accel_noise_g=float(i["accel_noise_mg"]) * 1e-3,
        gyro_noise_rad_s=math.radians(float(i["gyro_noise_dps"])),
        accel_bias_g=float(i["accel_bias_mg"]) * 1e-3,
        gyro_bias_rad_s=math.radians(float(i["gyro_bias_dps"])),
        pos_m=tuple(a * MM for a in _vec(i["pos_mm"])),  # type: ignore[arg-type]
        mount_rotation=rot,
    )
    c = raw["control"]
    control = ControlParams(
        policy_hz=int(c["policy_hz"]),
        physics_dt_s=float(c["physics_dt_ms"]) * 1e-3,
        history=int(c["history"]),
        max_step_cdeg=int(c["max_step_cdeg"]),
        budget_step_cdeg=int(c["budget_step_cdeg"]),
        latency_s=(float(c["latency_ms"][0]) * 1e-3, float(c["latency_ms"][1]) * 1e-3),
    )
    j1 = raw["j1"]["range_deg"]
    j2 = raw["j2"]["range_deg"]
    ranges = (
        (math.radians(j1[0]), math.radians(j1[1])),
        (math.radians(j2[0]), math.radians(j2[1])),
    )
    params = Params(raw=raw, servo=servo, power=power, imu=imu, control=control, joint_ranges_rad=ranges)
    _validate(params)
    return params


def _validate(p: Params) -> None:
    c = p.control
    if abs(c.decimation * c.physics_dt_s * c.policy_hz - 1.0) > 1e-9:
        raise ValueError("policy period must be a whole number of physics steps")
    if p.imu.sample_hz % c.policy_hz != 0:
        raise ValueError("imu.sample_hz must be a multiple of control.policy_hz")
    for lo, hi in p.joint_ranges_rad:
        if not lo < 0.0 < hi:
            raise ValueError("joint ranges must contain 0 (the upright pose)")
    if c.budget_step_cdeg < c.max_step_cdeg:
        raise ValueError("budget_step_cdeg must be >= max_step_cdeg")
