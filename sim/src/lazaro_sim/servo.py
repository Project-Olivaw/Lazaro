"""MG90S model: the servo's own P controller driving a DC motor through an H-bridge.

    duty    = clip((error ∓ deadband) / full_drive_error, -1, 1)      (0 inside the deadband)
    torque  = duty · stall_torque · (vbus / vnom)  −  (stall_torque / no_load_speed) · ω

The back-EMF term (the second one) is the joint `damping` in the MJCF, integrated implicitly by
MuJoCo, so this module only produces the drive torque. Supply current follows the PWM average:
I = I_stall · |duty| · max(0, |duty| − sign(duty)·ω/ω_nl) + I_idle.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from lazaro_sim.params import ServoParams


@dataclass
class ServoState:
    """Per-episode (randomised) servo constants for the two joints."""

    stall_torque_nm: np.ndarray
    full_drive_error_rad: np.ndarray
    deadband_rad: np.ndarray
    no_load_speed_rad_s: np.ndarray
    stall_current_a: float
    idle_current_a: float

    @staticmethod
    def nominal(p: ServoParams) -> ServoState:
        """Datasheet values on both joints."""
        two = np.ones(2)
        return ServoState(
            stall_torque_nm=two * p.stall_torque_nm,
            full_drive_error_rad=two * p.full_drive_error_rad,
            deadband_rad=two * p.deadband_rad,
            no_load_speed_rad_s=two * p.no_load_speed_rad_s,
            stall_current_a=p.stall_current_a,
            idle_current_a=p.idle_current_a,
        )


def duty(state: ServoState, target_rad: np.ndarray, q_rad: np.ndarray) -> np.ndarray:
    """H-bridge duty in [-1, 1] for each joint."""
    err = target_rad - q_rad
    mag = np.maximum(np.abs(err) - state.deadband_rad, 0.0)
    return np.clip(np.sign(err) * mag / state.full_drive_error_rad, -1.0, 1.0)


def drive_torque(state: ServoState, d: np.ndarray, vbus_ratio: float) -> np.ndarray:
    """Drive torque (N·m) for duty `d` at the current supply voltage ratio."""
    return d * state.stall_torque_nm * vbus_ratio


def supply_current(state: ServoState, d: np.ndarray, qdot: np.ndarray) -> float:
    """Total current both servos draw from VBUS (A)."""
    back = np.sign(d) * qdot / state.no_load_speed_rad_s
    motor = np.maximum(np.abs(d) - back, 0.0)
    return float(np.sum(state.stall_current_a * np.abs(d) * motor) + 2 * state.idle_current_a)
