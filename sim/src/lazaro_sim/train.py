"""PPO training (Stable-Baselines3) for one skill, configured by `sim/configs/<skill>.toml`.

Outputs `sim/runs/<skill>/<stamp>/`: TensorBoard logs, checkpoints and `final.zip`. The policy is
a plain MLP (tanh, 2×64) because that is what the firmware's fixed-point engine runs.
"""

from __future__ import annotations

import time
import tomllib
from dataclasses import dataclass
from pathlib import Path

import torch
from stable_baselines3 import PPO
from stable_baselines3.common.callbacks import CheckpointCallback
from stable_baselines3.common.vec_env import SubprocVecEnv, VecMonitor

from lazaro_sim import REPO_ROOT
from lazaro_sim.envs import SKILLS, env_factory

CONFIG_DIR = REPO_ROOT / "sim" / "configs"
RUNS_DIR = REPO_ROOT / "sim" / "runs"


@dataclass(frozen=True)
class TrainConfig:
    """One skill's PPO settings."""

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

    @staticmethod
    def load(skill: str) -> TrainConfig:
        """`configs/<skill>.toml`."""
        raw = tomllib.loads((CONFIG_DIR / f"{skill}.toml").read_text())
        if raw["skill"] not in SKILLS:
            raise ValueError(f"unknown skill {raw['skill']!r}")
        return TrainConfig(**raw)


def train(cfg: TrainConfig, timesteps: int | None = None, out: Path | None = None, init: Path | None = None) -> Path:
    """Train and return the path of the final model zip."""
    torch.set_num_threads(1)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    run_dir = out or RUNS_DIR / cfg.skill / stamp
    run_dir.mkdir(parents=True, exist_ok=True)
    envs = SubprocVecEnv([env_factory(cfg.skill, cfg.randomize, cfg.seed * 1000 + i) for i in range(cfg.n_envs)])
    envs = VecMonitor(envs, info_keywords=("success",))
    model = PPO(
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
    if init is not None:
        # Fine-tune: start from an earlier run's weights (same network shape), keep this config.
        model.set_parameters(str(init), exact_match=True, device="cpu")
    ckpt = CheckpointCallback(save_freq=max(1, 500_000 // cfg.n_envs), save_path=str(run_dir / "ckpt"))
    model.learn(total_timesteps=timesteps or cfg.total_timesteps, callback=ckpt, progress_bar=False)
    final = run_dir / "final.zip"
    model.save(final)
    envs.close()
    (RUNS_DIR / cfg.skill / "latest").write_text(str(final))
    return final


def latest_model(skill: str) -> Path:
    """The most recent `final.zip` for `skill`."""
    marker = RUNS_DIR / skill / "latest"
    if not marker.exists():
        raise FileNotFoundError(f"no trained model for {skill!r}; run `uv run lazaro train {skill}`")
    return Path(marker.read_text().strip())
