"""What you see while a policy trains (TensorBoard) and the periodic check that keeps the best one.

* `SkillMetricsCallback` — every episode that ends during training reports its skill summary
  (`success`, `time_to_stand_s`, `peak_current_a`, …); their means are logged under `skill/` every
  rollout. This is the curve to watch: `rollout/ep_rew_mean` can rise while success does not.
* `EvalCallback` — every `eval_freq` steps: N deterministic episodes on fresh randomised robots,
  logged under `eval/`; the best model so far is saved as `best.zip`; one episode is rendered to
  `videos/step_<n>.mp4` and a filmstrip of it is logged as an image (TensorBoard → Images).
  An optional `report` hook lets Optuna prune bad trials early (`lazaro_sim.tune`).
"""

from __future__ import annotations

import statistics
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
from stable_baselines3.common.callbacks import BaseCallback
from stable_baselines3.common.logger import Image

from lazaro_sim.envs import make_env


def _numeric(info: dict[str, Any]) -> dict[str, float]:
    out: dict[str, float] = {}
    for k, v in info.items():
        if isinstance(v, bool) or (isinstance(v, int | float) and k not in ("TimeLimit.truncated",)):
            out[k] = float(v)
    return out


class SkillMetricsCallback(BaseCallback):
    """Log the means of each finished episode's skill summary under `skill/`."""

    def __init__(self) -> None:
        super().__init__()
        self.buf: dict[str, list[float]] = {}

    def _on_step(self) -> bool:
        for done, info in zip(self.locals["dones"], self.locals["infos"], strict=True):
            if done and "success" in info:
                for k, v in _numeric(
                    {k: v for k, v in info.items() if k not in ("episode", "terminal_observation")}
                ).items():
                    self.buf.setdefault(k, []).append(v)
        return True

    def _on_rollout_end(self) -> None:
        for k, vals in self.buf.items():
            name = "success_rate" if k == "success" else k
            self.logger.record(f"skill/{name}", float(np.mean(vals)))
        self.buf = {}


def evaluate_policy_episodes(
    skill: str,
    act: Callable[[np.ndarray], np.ndarray],
    n: int,
    seed0: int,
    overrides: dict[str, float] | None = None,
) -> list[dict[str, Any]]:
    """Run `n` deterministic episodes on fresh randomised robots; return their summaries."""
    env = make_env(skill, 1.0, overrides=overrides)
    out = []
    for i in range(n):
        obs, _ = env.reset(seed=seed0 + i)
        while True:
            obs, _, term, trunc, info = env.step(act(obs))
            if term or trunc:
                out.append(info)
                break
    env.close()
    return out


def filmstrip(frames: list[np.ndarray], n: int = 6) -> np.ndarray:
    """`n` evenly spaced frames side by side (HWC uint8)."""
    idx = np.linspace(0, len(frames) - 1, n).round().astype(int)
    return np.concatenate([frames[i] for i in idx], axis=1)


class EvalCallback(BaseCallback):
    """Periodic evaluation + best-model checkpoint + video/filmstrip."""

    def __init__(
        self,
        skill: str,
        run_dir: Path,
        eval_freq: int,
        n_episodes: int = 20,
        video: bool = True,
        overrides: dict[str, float] | None = None,
        report: Callable[[int, float], None] | None = None,
    ) -> None:
        super().__init__()
        self.skill = skill
        self.run_dir = run_dir
        self.eval_freq = eval_freq
        self.n_episodes = n_episodes
        self.video = video
        self.overrides = overrides
        self.report = report
        self.next_eval = eval_freq
        self.best = -1.0
        self.history: list[tuple[int, float]] = []

    def _act(self, obs: np.ndarray) -> np.ndarray:
        a, _ = self.model.predict(obs, deterministic=True)
        return np.asarray(a)

    def _on_step(self) -> bool:
        if self.num_timesteps < self.next_eval:
            return True
        self.next_eval += self.eval_freq
        eps = evaluate_policy_episodes(self.skill, self._act, self.n_episodes, 90_000, self.overrides)
        success = sum(bool(e["success"]) for e in eps) / len(eps)
        self.history.append((self.num_timesteps, success))
        self.logger.record("eval/success_rate", success)
        keys = {k for e in eps for k in _numeric(e)} - {"success"}
        for k in sorted(keys):
            vals = [_numeric(e)[k] for e in eps if k in _numeric(e)]
            if vals:
                self.logger.record(f"eval/{k}_median", statistics.median(vals))
        if success > self.best:
            self.best = success
            self.model.save(self.run_dir / "best.zip")
        if self.video:
            self._record_video()
        self.logger.dump(self.num_timesteps)
        if self.report is not None:
            self.report(self.num_timesteps, success)  # may raise optuna.TrialPruned
        return True

    def _record_video(self) -> None:
        import imageio.v3 as iio

        env = make_env(self.skill, 0.6, render_mode="rgb_array", overrides=self.overrides)
        obs, _ = env.reset(seed=4242 + len(self.history))
        frames = [env.render()]
        k = 0
        while True:
            obs, _, term, trunc, _ = env.step(self._act(obs))
            k += 1
            if k % 2 == 0:
                frames.append(env.render())
            if term or trunc:
                break
        env.close()
        out = self.run_dir / "videos" / f"step_{self.num_timesteps:09d}.mp4"
        out.parent.mkdir(parents=True, exist_ok=True)
        iio.imwrite(out, frames, fps=25, codec="libx264")
        strip = filmstrip([f[::2, ::2] for f in frames])
        self.logger.record("eval/filmstrip", Image(strip, "HWC"), exclude=("stdout", "log", "json", "csv"))
