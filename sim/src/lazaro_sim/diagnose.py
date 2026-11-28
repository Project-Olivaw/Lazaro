"""`lazaro diagnose <skill>` — what the policy actually does, episode by episode.

Success rates hide *how* a policy fails. This prints, for each episode: the start, the tilt at a few
moments, the peak spin and current, the final joint angles and every field of the skill summary —
then counts the failure modes. Every reward bug found while building Lázaro was found this way
(docs/training/06-reward-debugging.md).
"""

from __future__ import annotations

import argparse
import math
from collections import Counter
from pathlib import Path

import numpy as np

from lazaro_sim.envs import make_env
from lazaro_sim.evaluate import sb3_policy
from lazaro_sim.train import latest_model

SNAP_S = (0.5, 1.0, 2.0)


def diagnose(skill: str, model: Path, episodes: int, seed0: int) -> Counter[str]:
    """Print one line per episode; return failure-mode counts."""
    policy = sb3_policy(model)
    env = make_env(skill)
    modes: Counter[str] = Counter()
    for i in range(episodes):
        obs, _ = env.reset(seed=seed0 + i)
        start = math.degrees(env.sim.pitch)
        pitches, peak_w, peak_i, t = [], 0.0, 0.0, 0
        while True:
            obs, _, term, trunc, info = env.step(policy(obs))
            t += 1
            pitches.append(math.degrees(env.sim.pitch))
            peak_w = max(peak_w, float(np.linalg.norm(env.sim.base_angvel)))
            peak_i = max(peak_i, env.sim.servo_current_a)
            if term or trunc:
                break
        snaps = [round(pitches[min(len(pitches) - 1, int(s * 50))]) for s in SNAP_S]
        j = np.round(np.degrees(env.sim.joints)).astype(int).tolist()
        flags = {k: v for k, v in info.items() if isinstance(v, bool) and k != "TimeLimit.truncated"}
        mode = (
            "success"
            if info.get("success")
            else ",".join(k for k, v in flags.items() if v and k != "success") or "failed"
        )
        modes[mode] += 1
        print(
            f"#{i:02d} start {start:+5.0f}°  tilt@{SNAP_S}s {snaps}  end {pitches[-1]:+5.0f}°  "
            f"peak |ω| {peak_w:4.1f} rad/s  peak I {peak_i:.2f} A  joints {j}  steps {t:3d}  → {mode}"
        )
    env.close()
    print("\nfailure modes:", dict(modes))
    return modes


def cli(a: argparse.Namespace) -> None:
    """`lazaro diagnose`."""
    diagnose(a.skill, a.model or latest_model(a.skill), a.episodes, a.seed)
