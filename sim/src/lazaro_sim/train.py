"""PPO training (Stable-Baselines3) for one skill, configured by `sim/configs/<skill>.toml`.

A run lives in `sim/runs/<skill>/<stamp>/`:

    tb/            TensorBoard logs (rollout/, train/, skill/, eval/ incl. filmstrips)
    ckpt/          a checkpoint every 500 k steps (for `lazaro progress` / `grid --progress`)
    videos/        one evaluation episode per eval (MP4)
    best.zip       the checkpoint with the best eval success so far
    final.zip      the last weights
    run.toml       the exact config + params.toml + git commit — enough to reproduce the run

The policy is a plain MLP (tanh, 2×64) because that is what the firmware's fixed-point engine runs.
"""

from __future__ import annotations

import subprocess
import time
import tomllib
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import tomli_w
import torch
from stable_baselines3 import PPO
from stable_baselines3.common.callbacks import BaseCallback, CheckpointCallback
from stable_baselines3.common.vec_env import DummyVecEnv, SubprocVecEnv, VecMonitor

from lazaro_sim import PARAMS_PATH, REPO_ROOT
from lazaro_sim.callbacks import EvalCallback, SkillMetricsCallback
from lazaro_sim.envs import SKILLS, env_factory

CONFIG_DIR = REPO_ROOT / "sim" / "configs"
RUNS_DIR = REPO_ROOT / "sim" / "runs"


@dataclass(frozen=True)
class TrainConfig:
    """One skill's PPO settings (+ evaluation cadence and reward-weight overrides)."""

    skill: str
    total_timesteps: int
    n_envs: int
    n_steps: int
    batch_size: int
    n_epochs: int
    learning_rate: float
    gamma: float
    gae_lambda: float
    clip_range: float
    ent_coef: float
    log_std_init: float
    net_arch: list[int]
    randomize: float
    seed: int
    eval_freq: int = 250_000
    eval_episodes: int = 20
    video: bool = True
    overrides: dict[str, float] = field(default_factory=dict)

    @staticmethod
    def load(skill_or_path: str | Path) -> TrainConfig:
        """`configs/<skill>.toml`, or any TOML file path (e.g. a tuned config)."""
        p = Path(skill_or_path)
        if p.suffix != ".toml":
            p = CONFIG_DIR / f"{skill_or_path}.toml"
        raw = tomllib.loads(p.read_text())
        if raw["skill"] not in SKILLS:
            raise ValueError(f"unknown skill {raw['skill']!r}")
        return TrainConfig(**raw)


def _git_commit() -> str:
    try:
        return subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"], cwd=REPO_ROOT, capture_output=True, text=True, check=True
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def _snapshot(cfg: TrainConfig, run_dir: Path, init: Path | None) -> None:
    doc: dict[str, Any] = {
        "git_commit": _git_commit(),
        "started": time.strftime("%Y-%m-%d %H:%M:%S"),
        "init": str(init) if init else "",
        "config": asdict(cfg),
        "params": tomllib.loads(PARAMS_PATH.read_text()),
    }
    (run_dir / "run.toml").write_text(tomli_w.dumps(doc))


def build_model(cfg: TrainConfig, envs: Any, run_dir: Path) -> PPO:
    """The PPO learner for `cfg`."""
    return PPO(
        "MlpPolicy",
        envs,
        n_steps=cfg.n_steps,
        batch_size=cfg.batch_size,
        n_epochs=cfg.n_epochs,
        learning_rate=cfg.learning_rate,
        gamma=cfg.gamma,
        gae_lambda=cfg.gae_lambda,
        clip_range=cfg.clip_range,
        ent_coef=cfg.ent_coef,
        policy_kwargs={
            "net_arch": {"pi": cfg.net_arch, "vf": [128, 128]},
            "activation_fn": torch.nn.Tanh,
            "log_std_init": cfg.log_std_init,
        },
        tensorboard_log=str(run_dir / "tb"),
        seed=cfg.seed,
        device="cpu",
        verbose=1,
    )


def train(
    cfg: TrainConfig,
    timesteps: int | None = None,
    out: Path | None = None,
    init: Path | None = None,
    report: Callable[[int, float], None] | None = None,
    subprocess_envs: bool = True,
    mark_latest: bool = True,
) -> Path:
    """Train and return the path of the final model zip.

    `report(step, eval_success)` is called after every evaluation (Optuna pruning hooks in here).
    """
    torch.set_num_threads(1)
    run_dir = out or RUNS_DIR / cfg.skill / time.strftime("%Y%m%d-%H%M%S")
    run_dir.mkdir(parents=True, exist_ok=True)
    _snapshot(cfg, run_dir, init)
    factories = [env_factory(cfg.skill, cfg.randomize, cfg.seed * 1000 + i, cfg.overrides) for i in range(cfg.n_envs)]
    fns: list[Callable[[], Any]] = list(factories)
    vec = SubprocVecEnv(fns) if subprocess_envs and cfg.n_envs > 1 else DummyVecEnv(fns)
    envs = VecMonitor(vec, info_keywords=("success",))
    model = build_model(cfg, envs, run_dir)
    if init is not None:
        # Fine-tune: start from an earlier run's weights (same network shape), keep this config.
        model.set_parameters(str(init), exact_match=True, device="cpu")
    callbacks: list[BaseCallback] = [
        CheckpointCallback(save_freq=max(1, 500_000 // cfg.n_envs), save_path=str(run_dir / "ckpt")),
        SkillMetricsCallback(),
    ]
    if cfg.eval_freq > 0:
        callbacks.append(
            EvalCallback(cfg.skill, run_dir, cfg.eval_freq, cfg.eval_episodes, cfg.video, cfg.overrides, report)
        )
    try:
        model.learn(total_timesteps=timesteps or cfg.total_timesteps, callback=callbacks, progress_bar=False)
    finally:
        envs.close()
    final = run_dir / "final.zip"
    model.save(final)
    if mark_latest:
        (RUNS_DIR / cfg.skill / "latest").write_text(str(final))
    return final


def latest_model(skill: str) -> Path:
    """The most recent `final.zip` for `skill`."""
    marker = RUNS_DIR / skill / "latest"
    if not marker.exists():
        raise FileNotFoundError(f"no trained model for {skill!r}; run `uv run lazaro train {skill}`")
    return Path(marker.read_text().strip())


def latest_run(skill: str) -> Path:
    """The newest run directory for `skill` (finished or still training)."""
    runs = sorted(p for p in (RUNS_DIR / skill).glob("*") if p.is_dir())
    if not runs:
        raise FileNotFoundError(f"no runs for {skill!r} in {RUNS_DIR / skill}")
    return runs[-1]


def checkpoints(run_dir: Path) -> list[tuple[int, Path]]:
    """(steps, zip) for every checkpoint of a run, oldest first (final.zip last)."""
    out = []
    for p in (run_dir / "ckpt").glob("rl_model_*_steps.zip"):
        out.append((int(p.stem.split("_")[2]), p))
    out.sort()
    final = run_dir / "final.zip"
    if final.exists():
        out.append(((out[-1][0] if out else 0) + 1, final))
    return out
