"""`lazaro watch <skill>` — watch a policy learn, live, in the MuJoCo viewer.

Point it at a run that is still training: it plays episodes on freshly randomised robots and,
whenever a newer checkpoint appears in `ckpt/` (every 500 k steps) or the run finishes, it swaps to
it and prints how far training has got. Leave it open next to TensorBoard.

macOS needs MuJoCo's launcher for the viewer window:  `uv run mjpython -m lazaro_sim.cli watch getup`
Linux:                                                 `uv run lazaro watch getup`
"""

# pyright: reportAttributeAccessIssue=false
from __future__ import annotations

import argparse
import time
from pathlib import Path

import numpy as np

from lazaro_sim.envs import make_env
from lazaro_sim.train import checkpoints, latest_run


def _newest(run: Path) -> tuple[int, Path] | None:
    cks = checkpoints(run)
    best = run / "best.zip"
    if cks:
        return cks[-1]
    return (0, best) if best.exists() else None


def watch(skill: str, run: Path | None, randomize: float, slowmo: float) -> None:
    """Viewer loop (blocks until the window is closed)."""
    import mujoco.viewer
    from stable_baselines3 import PPO

    run = run or latest_run(skill)
    env = make_env(skill, randomize)
    print(f"watching {run} — waiting for the first checkpoint…" if _newest(run) is None else f"watching {run}")
    current: tuple[int, Path] | None = None
    model = None
    obs, _ = env.reset(seed=int(time.time()))
    episode = 0
    with mujoco.viewer.launch_passive(env.sim.m, env.sim.d) as v:
        while v.is_running():
            newest = _newest(run)
            if newest is not None and newest != current:
                current = newest
                model = PPO.load(newest[1], device="cpu")
                label = "final" if newest[1].name == "final.zip" else f"{newest[0]:,} steps"
                print(f"→ now playing {label} ({newest[1].name})")
            t0 = time.perf_counter()
            if model is None:
                action = np.zeros(2, dtype=np.float32)
            else:
                action, _ = model.predict(obs, deterministic=True)
            obs, _, term, trunc, info = env.step(action)
            if term or trunc:
                episode += 1
                print(f"   episode {episode}: success={info.get('success')}")
                obs, _ = env.reset(seed=int(time.time()) + episode)
            v.sync()
            time.sleep(max(0.0, 0.02 * slowmo - (time.perf_counter() - t0)))


def cli(a: argparse.Namespace) -> None:
    """`lazaro watch`."""
    watch(a.skill, a.run, a.randomize, a.slowmo)
