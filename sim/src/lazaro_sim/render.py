# pyright: reportAttributeAccessIssue=false
# (mujoco is a compiled extension without type stubs)
"""Videos of the policies (docs, README, YouTube) and an interactive viewer."""

from __future__ import annotations

import argparse
import time
from pathlib import Path

import numpy as np

from lazaro_sim import POLICIES_DIR, REPO_ROOT
from lazaro_sim.envs import make_env
from lazaro_sim.evaluate import Policy, sb3_policy

IMAGES = REPO_ROOT / "docs" / "images"


def load_policy(skill: str, quantized: bool) -> Policy:
    """Float (latest SB3 run) or quantised (policies/<skill>.json) policy."""
    if quantized:
        from lazaro_sim.quant import QuantPolicy

        return QuantPolicy.load(POLICIES_DIR / f"{skill}.json").act
    from lazaro_sim.train import latest_model

    return sb3_policy(latest_model(skill))


def record(skill: str, policy: Policy, episodes: int, seed: int, out: Path, randomize: float = 0.6) -> Path:
    """Render `episodes` episodes back to back into a GIF or MP4 (by suffix), 25 fps."""
    import imageio.v3 as iio

    env = make_env(skill, randomize=randomize, render_mode="rgb_array")
    frames: list[np.ndarray] = []
    for k in range(episodes):
        obs, _ = env.reset(seed=seed + k, options={"u": 0.2} if skill.startswith("getup") else {})
        frames += [env.render()] * 12
        step = 0
        while True:
            obs, _, term, trunc, _ = env.step(policy(obs))
            if step % 2 == 0:
                frames.append(env.render())
            step += 1
            if term or trunc:
                break
        frames += [frames[-1]] * 12
    env.close()
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.suffix == ".gif":
        small = [f[::2, ::2] for f in frames]
        iio.imwrite(out, small, duration=40, loop=0)
    else:
        iio.imwrite(out, frames, fps=25, codec="libx264")
    return out


def cli(a: argparse.Namespace) -> None:
    """`lazaro render <skill>`."""
    out = a.out or IMAGES / f"sim-{a.skill}{'-quant' if a.quantized else ''}.gif"
    policy = sb3_policy(a.model) if a.model else load_policy(a.skill, a.quantized)
    print(record(a.skill, policy, a.episodes, a.seed, out))


def view(a: argparse.Namespace) -> None:
    """`lazaro view <skill>` — interactive viewer (macOS: run with `uv run mjpython -m lazaro_sim.cli view …`)."""
    import mujoco.viewer

    env = make_env(a.skill, randomize=0.6)
    policy = load_policy(a.skill, a.quantized)
    obs, _ = env.reset(seed=int(time.time()))
    with mujoco.viewer.launch_passive(env.sim.m, env.sim.d) as v:
        while v.is_running():
            t0 = time.perf_counter()
            obs, _, term, trunc, _ = env.step(policy(obs))
            if term or trunc:
                obs, _ = env.reset(seed=int(time.time()))
            v.sync()
            time.sleep(max(0.0, 0.02 - (time.perf_counter() - t0)))
