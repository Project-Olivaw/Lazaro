"""The observation contract: raw IMU counts + joint targets + action + command → Q12 frame.

Integer and mirrored bit for bit by `lazaro-policy::obs` (pinned by `fixtures/obs.json`). One
frame is `FRAME_LEN` values; the policy sees the last `history` frames, newest first.

    [ax, ay, az]  accelerometer in the BASE frame, in g, clamped to ±2
    [gx, gy, gz]  gyro in the base frame, rad/s ÷ 8, clamped to ±1.5
    [t1, t2]      the last commanded joint targets, ÷ 90°
    [a1, a2]      the last action
    [c0, c1, c2]  the skill's command inputs (e.g. wave phase, lean target), zero if unused
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

from lazaro_sim.fixed import ONE, clamp, sat16

FRAME_LEN = 13
N_COMMAND = 3
ACCEL_CLAMP_Q12 = 2 * ONE
GYRO_CLAMP_Q12 = 3 * ONE // 2
TARGET_FULL_CDEG = 9000
MOUNT_SHIFT = 14
"""The mount rotation is stored as Q14 integers (16384 == 1.0)."""


@dataclass(frozen=True)
class ObsScales:
    """Integer multipliers (×2^-16) from raw sensor counts to Q12, derived from the IMU ranges."""

    accel_mul: int
    gyro_mul: int
    target_mul: int

    @staticmethod
    def for_ranges(accel_range_g: int, gyro_range_dps: int) -> ObsScales:
        """Scales for an MPU-6xxx configured at ±`accel_range_g` g and ±`gyro_range_dps` °/s."""
        accel_lsb_per_g = 32768 / accel_range_g
        gyro_lsb_per_dps = 32768 / gyro_range_dps
        accel_mul = round(ONE / accel_lsb_per_g * 65536)
        gyro_mul = round(ONE * math.pi / 180.0 / 8.0 / gyro_lsb_per_dps * 65536)
        target_mul = round(ONE / TARGET_FULL_CDEG * 65536)
        return ObsScales(accel_mul, gyro_mul, target_mul)


def mount_matrix_q14(rows: Sequence[Sequence[float]]) -> tuple[tuple[int, int, int], ...]:
    """Sensor→base rotation as Q14 integers."""
    return tuple(tuple(round(v * (1 << MOUNT_SHIFT)) for v in r) for r in rows)  # type: ignore[return-value]


def rotate_q14(m: Sequence[Sequence[int]], v: Sequence[int]) -> tuple[int, int, int]:
    """`m · v` with Q14 `m`, result in v's units (floor shift)."""
    out = [(m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]) >> MOUNT_SHIFT for i in range(3)]
    return (out[0], out[1], out[2])


def build_frame(
    accel_raw: Sequence[int],
    gyro_raw: Sequence[int],
    gyro_bias_raw: Sequence[int],
    mount_q14: Sequence[Sequence[int]],
    targets_cdeg: Sequence[int],
    action_q12: Sequence[int],
    command_q12: Sequence[int],
    sc: ObsScales,
) -> list[int]:
    """One Q12 observation frame. `gyro_bias_raw` is what the firmware measured at boot."""
    acc = rotate_q14(mount_q14, accel_raw)
    gyr = rotate_q14(mount_q14, [g - b for g, b in zip(gyro_raw, gyro_bias_raw, strict=True)])
    frame = [clamp((a * sc.accel_mul) >> 16, -ACCEL_CLAMP_Q12, ACCEL_CLAMP_Q12) for a in acc]
    frame += [clamp((g * sc.gyro_mul) >> 16, -GYRO_CLAMP_Q12, GYRO_CLAMP_Q12) for g in gyr]
    frame += [clamp((t * sc.target_mul) >> 16, -ONE, ONE) for t in targets_cdeg]
    frame += [clamp(a, -ONE, ONE) for a in action_q12]
    frame += [clamp(c, -ONE, ONE) for c in command_q12]
    return [sat16(v) for v in frame]


class History:
    """The last `n` frames, newest first — the policy input is their concatenation."""

    def __init__(self, n: int) -> None:
        self.n = n
        self.frames: list[list[int]] = []

    def reset(self, frame: list[int]) -> None:
        """Fill every slot with `frame` (what the firmware does when a skill starts)."""
        self.frames = [list(frame) for _ in range(self.n)]

    def push(self, frame: list[int]) -> None:
        """Insert the newest frame."""
        self.frames = [list(frame), *self.frames[: self.n - 1]]

    def flat(self) -> list[int]:
        """Concatenated Q12 input vector."""
        return [v for f in self.frames for v in f]
