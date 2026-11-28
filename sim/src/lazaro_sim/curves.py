"""Training plots for the docs and for comparing runs.

* `lazaro curves <skill> [--runs A B …]` — learning curves read from the runs' TensorBoard logs:
  episode return, training success (`skill/success_rate`) and eval success (`eval/success_rate`).
* `lazaro progress <skill> [--run DIR]` — evaluates every checkpoint of a run on the same
  randomised robots and plots success vs. training steps (the honest learning curve: it uses the
  deterministic policy, like the robot does). Writes `progress.json` next to the run.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

from lazaro_sim import REPO_ROOT
from lazaro_sim.evaluate import aggregate, run_episodes, sb3_policy
from lazaro_sim.train import RUNS_DIR, checkpoints, latest_run

IMAGES = REPO_ROOT / "docs" / "images"
TAGS = {
    "rollout/ep_rew_mean": "episode return (training)",
    "skill/success_rate": "success rate (training episodes)",
    "eval/success_rate": "success rate (deterministic eval)",
}


def read_scalars(run: Path) -> dict[str, tuple[list[int], list[float]]]:
    """Every scalar series in a run's TensorBoard logs."""
    from tensorboard.backend.event_processing.event_accumulator import EventAccumulator

    out: dict[str, tuple[list[int], list[float]]] = {}
    for ev_dir in sorted({p.parent for p in (run / "tb").rglob("events.out.tfevents.*")}):
        acc = EventAccumulator(str(ev_dir), size_guidance={"scalars": 0})
        acc.Reload()
        for tag in acc.Tags().get("scalars", []):
            xs, ys = out.setdefault(tag, ([], []))
            for e in acc.Scalars(tag):
                xs.append(e.step)
                ys.append(e.value)
    return out


def ema(ys: list[float], alpha: float) -> list[float]:
    """TensorBoard-style exponential smoothing (alpha = weight of the past, 0 = none)."""
    out, acc = [], None
    for y in ys:
        acc = y if acc is None else alpha * acc + (1 - alpha) * y
        out.append(acc)
    return out


def plot_curves(skill: str, runs: list[Path], out: Path, smooth: float = 0.95) -> Path:
    """One panel per tag present, one line per run."""
    data = {run: read_scalars(run) for run in runs}
    tags = [t for t in TAGS if any(t in d for d in data.values())]
    if not tags:
        raise SystemExit("no TensorBoard scalars found — has the run logged anything yet?")
    fig, axes = plt.subplots(1, len(tags), figsize=(5.2 * len(tags), 3.6), squeeze=False)
    for ax, tag in zip(axes[0], tags, strict=True):
        for run, d in data.items():
            if tag in d:
                xs, ys = d[tag]
                x = [v / 1e6 for v in xs]
                if tag.startswith("eval/"):
                    ax.plot(x, ys, "o-", label=run.name, lw=1.6, ms=4)
                else:
                    (line,) = ax.plot(x, ema(ys, smooth), label=run.name, lw=1.8)
                    ax.plot(x, ys, color=line.get_color(), alpha=0.15, lw=0.8)
        ax.set_title(TAGS[tag], fontsize=10)
        ax.set_xlabel("environment steps (millions)")
        ax.grid(alpha=0.3)
    axes[0][0].legend(fontsize=7, loc="lower right")
    fig.suptitle(f"{skill}: learning curves", fontsize=12)
    fig.tight_layout()
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=120)
    plt.close(fig)
    return out


def progress(skill: str, run: Path, episodes: int, out: Path) -> Path:
    """Success vs. steps over the run's checkpoints (same robots for every checkpoint)."""
    rows = []
    for steps, path in checkpoints(run):
        agg = aggregate(skill, run_episodes(skill, sb3_policy(path), n=episodes, seed0=30_000))
        label = "final" if path.name == "final.zip" else str(steps)
        rows.append({"steps": steps, "checkpoint": label, **agg})
        print(f"{label:>10}: success {agg['success_rate']:.2f}")
    (run / "progress.json").write_text(json.dumps(rows, indent=2) + "\n")
    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    ax.plot([r["steps"] / 1e6 for r in rows], [r["success_rate"] * 100 for r in rows], "o-", lw=2)
    ax.set_xlabel("environment steps (millions)")
    ax.set_ylabel("success (%)")
    ax.set_ylim(0, 100)
    ax.grid(alpha=0.3)
    ax.set_title(f"{skill}: success of each checkpoint ({episodes} randomised robots)", fontsize=10)
    fig.tight_layout()
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=120)
    plt.close(fig)
    return out


def cli_curves(a: argparse.Namespace) -> None:
    """`lazaro curves`."""
    runs = a.runs or [latest_run(a.skill)]
    runs = [r if r.exists() else RUNS_DIR / a.skill / r for r in runs]
    print(plot_curves(a.skill, runs, a.out or IMAGES / f"curves-{a.skill}.png"))


def cli_progress(a: argparse.Namespace) -> None:
    """`lazaro progress`."""
    run = a.run or latest_run(a.skill)
    print(progress(a.skill, run, a.episodes, a.out or IMAGES / f"success-vs-steps-{a.skill}.png"))
