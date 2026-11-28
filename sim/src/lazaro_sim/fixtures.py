"""Cross-language golden files in `fixtures/` (Rust and the app assert the same files).

    limiter.json   — action→target mapping + the slew/budget limiter, bit-exact
    obs.json       — raw IMU counts + targets + action + command → Q12 frame, bit-exact
    sine.json      — wave phase → (sin, cos) Q12 from the shared LUT
Protocol fixtures (`proto_*.json`) are written by `lazaro_sim.proto`.
"""

from __future__ import annotations

import argparse
import json

import numpy as np

from lazaro_sim import FIXTURES_DIR
from lazaro_sim.envs.base import make_limits
from lazaro_sim.limits import action_to_target, limit_step
from lazaro_sim.obs import ObsScales, build_frame, mount_matrix_q14
from lazaro_sim.params import load


def limiter_cases(n: int = 200, seed: int = 1) -> dict:
    """Random sequences through the limiter, including saturating ones."""
    p = load()
    lim = make_limits(p)
    rng = np.random.default_rng(seed)
    cases = []
    prev = (0, 0)
    for _ in range(n):
        a = [int(v) for v in rng.integers(-5000, 5001, 2)]
        want = (
            action_to_target(a[0], lim.lo_cdeg[0], lim.hi_cdeg[0]),
            action_to_target(a[1], lim.lo_cdeg[1], lim.hi_cdeg[1]),
        )
        out = limit_step(prev, want, lim)
        cases.append({"prev_cdeg": list(prev), "action_q12": a, "want_cdeg": list(want), "out_cdeg": list(out)})
        prev = out
    return {
        "lo_cdeg": list(lim.lo_cdeg),
        "hi_cdeg": list(lim.hi_cdeg),
        "max_step_cdeg": lim.max_step_cdeg,
        "budget_step_cdeg": lim.budget_step_cdeg,
        "cases": cases,
    }


def obs_cases(n: int = 100, seed: int = 2) -> dict:
    """Random raw inputs (incl. saturating ones and a non-identity mount) → frames."""
    p = load()
    sc = ObsScales.for_ranges(p.imu.accel_range_g, p.imu.gyro_range_dps)
    rng = np.random.default_rng(seed)
    mounts = [
        mount_matrix_q14(p.imu.mount_rotation),
        mount_matrix_q14([[0, -1, 0], [1, 0, 0], [0, 0, 1]]),
        mount_matrix_q14([[0.9986, 0, 0.0523], [0, 1, 0], [-0.0523, 0, 0.9986]]),
    ]
    cases = []
    for i in range(n):
        m = mounts[i % len(mounts)]
        acc = (
            [int(v) for v in rng.integers(-32768, 32768, 3)] if i % 4 == 0 else [int(v) for v in rng.normal(0, 6000, 3)]
        )
        gyr = [int(v) for v in rng.integers(-32768, 32768, 3)]
        bias = [int(v) for v in rng.integers(-200, 201, 3)]
        tgt = [int(v) for v in rng.integers(-9000, 9001, 2)]
        act = [int(v) for v in rng.integers(-5000, 5001, 2)]
        cmd = [int(v) for v in rng.integers(-5000, 5001, 3)]
        frame = build_frame(acc, gyr, bias, m, tgt, act, cmd, sc)
        cases.append(
            {
                "accel_raw": acc,
                "gyro_raw": gyr,
                "gyro_bias_raw": bias,
                "mount_q14": [list(r) for r in m],
                "targets_cdeg": tgt,
                "action_q12": act,
                "command_q12": cmd,
                "frame_q12": frame,
            }
        )
    return {"accel_mul": sc.accel_mul, "gyro_mul": sc.gyro_mul, "target_mul": sc.target_mul, "cases": cases}


def write_all() -> list[str]:
    """Write every fixture this module owns."""
    FIXTURES_DIR.mkdir(exist_ok=True)
    files = {"limiter.json": limiter_cases(), "obs.json": obs_cases(), "skills.json": skills_table()}
    for name, data in files.items():
        (FIXTURES_DIR / name).write_text(json.dumps(data, indent=1) + "\n")
    from lazaro_sim import proto

    files_proto = proto.write_fixtures()
    return list(files) + files_proto


def cli(_a: argparse.Namespace) -> None:
    """`lazaro fixtures`."""
    for f in write_all():
        print(f"fixtures/{f}")


def skills_table() -> list[dict]:
    """Skill ids, names and titles (the firmware's catalogue table must match)."""
    from lazaro_sim.envs import SKILLS

    return [{"id": i, "name": n, "title": c.title} for i, (n, c) in enumerate(SKILLS.items())]
