"""`lazaro grid` — many randomised robots in one video (the "hundreds of robots learning" shot).

* default: rows × cols robots, each with its own randomised masses / servos / friction / IMU and its
  own start pose, all running the same policy;
* `--progress`: every ROW is a checkpoint of one run (early → late), every COLUMN a fixed seed —
  the same robots at 500 k, 1 M, … steps: you see the skill appear.

Each cell is rendered off-screen and tiled; rows are labelled. Output: MP4 or GIF by suffix.
"""

# pyright: reportAttributeAccessIssue=false
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from lazaro_sim import REPO_ROOT
from lazaro_sim.envs import make_env
from lazaro_sim.evaluate import Policy, sb3_policy
from lazaro_sim.train import checkpoints, latest_model, latest_run

CELL = (160, 120)  # w, h


def _episode_frames(skill: str, policy: Policy, seed: int, randomize: float, every: int = 2) -> list[np.ndarray]:
    import mujoco

    env = make_env(skill, randomize)
    obs, _ = env.reset(seed=seed, options={"u": 0.3} if skill.startswith("getup") else {})
    r = mujoco.Renderer(env.sim.m, CELL[1], CELL[0])
    cam = mujoco.MjvCamera()
    cam.distance, cam.azimuth, cam.elevation = 0.34, 90.0, -10.0

    def shot() -> np.ndarray:
        cam.lookat[:] = [float(env.sim.d.qpos[0]), float(env.sim.d.qpos[1]), 0.05]
        cam.azimuth = env.sim.yaw_deg + 90.0  # always look at the plane of motion
        r.update_scene(env.sim.d, cam)
        return r.render().copy()

    frames = [shot()]
    k = 0
    while True:
        obs, _, term, trunc, info = env.step(policy(obs))
        k += 1
        if k % every == 0:
            frames.append(shot())
        if term or trunc:
            break
    ok = bool(info.get("success"))
    r.close()
    env.close()
    # A thin green/red border tells success at a glance.
    color = np.array([60, 200, 90] if ok else [220, 70, 70], dtype=np.uint8)
    for f in frames[-12:]:
        f[:3], f[-3:], f[:, :3], f[:, -3:] = color, color, color, color
    return frames


def _label(img: np.ndarray, text: str) -> np.ndarray:
    pil = Image.fromarray(img)
    d = ImageDraw.Draw(pil)
    d.rectangle([0, 0, 8 + 7 * len(text), 16], fill=(0, 0, 0))
    d.text((4, 2), text, fill=(255, 255, 255))
    return np.asarray(pil)


def tile(rows: list[list[list[np.ndarray]]], labels: list[str] | None = None) -> list[np.ndarray]:
    """rows × cols × frames → frames of the tiled grid (short episodes hold their last frame)."""
    n = max(len(c) for row in rows for c in row)
    out = []
    for t in range(n):
        lines = []
        for i, row in enumerate(rows):
            cells = [c[min(t, len(c) - 1)] for c in row]
            line = np.concatenate(cells, axis=1)
            if labels:
                line = _label(line, labels[i])
            lines.append(line)
        out.append(np.concatenate(lines, axis=0))
    return out


def write(frames: list[np.ndarray], out: Path) -> Path:
    """MP4 (25 fps) or GIF."""
    import imageio.v3 as iio

    out.parent.mkdir(parents=True, exist_ok=True)
    if out.suffix == ".gif":
        iio.imwrite(out, frames, duration=40, loop=0)
    else:
        iio.imwrite(out, frames, fps=25, codec="libx264")
    return out


def grid(skill: str, model: Path, rows: int, cols: int, randomize: float, out: Path) -> Path:
    """Same policy, rows × cols randomised robots."""
    policy = sb3_policy(model)
    cells = [[_episode_frames(skill, policy, 7000 + r * cols + c, randomize) for c in range(cols)] for r in range(rows)]
    return write(tile(cells), out)


def progress(skill: str, run: Path, rows: int, cols: int, randomize: float, out: Path) -> Path:
    """Rows = checkpoints early → late, columns = the same seeds."""
    cks = checkpoints(run)
    if not cks:
        raise SystemExit(f"no checkpoints in {run}")
    pick = [cks[i] for i in np.linspace(0, len(cks) - 1, min(rows, len(cks))).round().astype(int)]
    cells, labels = [], []
    for steps, path in pick:
        policy = sb3_policy(path)
        cells.append([_episode_frames(skill, policy, 8000 + c, randomize) for c in range(cols)])
        labels.append("final" if path.name == "final.zip" else f"{steps / 1e6:.1f} M steps")
    return write(tile(cells, labels), out)


def cli(a: argparse.Namespace) -> None:
    """`lazaro grid <skill>`."""
    images = REPO_ROOT / "docs" / "images"
    if a.progress:
        run = a.run or latest_run(a.skill)
        out = a.out or images / f"progress-{a.skill}.mp4"
        print(progress(a.skill, run, a.rows, a.cols, a.randomize, out))
    else:
        model = a.model or latest_model(a.skill)
        out = a.out or images / f"grid-{a.skill}.mp4"
        print(grid(a.skill, model, a.rows, a.cols, a.randomize, out))
