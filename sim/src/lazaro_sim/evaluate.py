"""Evaluation: run a trained policy over N randomised episodes and report the skill's metrics.

`policy` is any callable obs → action, so the same loop evaluates the float torch policy, the
quantised integer policy (what the robot runs), and the Rust core through SITL.
"""

from __future__ import annotations

import json
import statistics
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np

from lazaro_sim.envs import make_env

Policy = Callable[[np.ndarray], np.ndarray]


def run_episodes(
    skill: str, policy: Policy, n: int = 200, randomize: float = 1.0, seed0: int = 10_000
) -> list[dict[str, Any]]:
    """Per-episode summaries."""
    env = make_env(skill, randomize)
    out = []
    for i in range(n):
        obs, _ = env.reset(seed=seed0 + i)
        total = 0.0
        while True:
            obs, r, term, trunc, info = env.step(policy(obs))
            total += r
            if term or trunc:
                break
        info["return"] = total
        out.append(info)
    env.close()
    return out


def aggregate(skill: str, episodes: list[dict[str, Any]]) -> dict[str, Any]:
    """Success rate + medians of the numeric metrics."""
    agg: dict[str, Any] = {
        "skill": skill,
        "episodes": len(episodes),
        "success_rate": sum(bool(e["success"]) for e in episodes) / max(1, len(episodes)),
    }
    keys = {k for e in episodes for k, v in e.items() if isinstance(v, int | float) and not isinstance(v, bool)}
    for k in sorted(keys):
        vals = [float(e[k]) for e in episodes if isinstance(e.get(k), int | float) and not isinstance(e.get(k), bool)]
        if vals:
            agg[f"{k}_median"] = statistics.median(vals)
            agg[f"{k}_p90"] = float(np.percentile(vals, 90))
    agg["brownouts"] = sum(bool(e.get("brownout")) for e in episodes)
    return agg


def sb3_policy(path: Path) -> Policy:
    """Deterministic float policy from an SB3 zip."""
    from stable_baselines3 import PPO

    model = PPO.load(path, device="cpu")

    def act(obs: np.ndarray) -> np.ndarray:
        a, _ = model.predict(obs, deterministic=True)
        return np.asarray(a)

    return act


def write_metrics(agg: dict[str, Any], path: Path) -> None:
    """Pretty JSON."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(agg, indent=2, sort_keys=True) + "\n")
