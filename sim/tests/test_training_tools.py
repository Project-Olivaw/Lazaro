"""The training tool-chain: config loading, overrides, callbacks, plots, grids, Optuna space."""

import dataclasses
import tomllib

import numpy as np
import pytest

from lazaro_sim.callbacks import filmstrip
from lazaro_sim.envs import make_env, make_skill
from lazaro_sim.grid import tile
from lazaro_sim.train import TrainConfig, checkpoints, train


def test_reward_weight_overrides_are_checked():
    s = make_skill("getup", {"energy_w": 0.2})
    assert getattr(s, "energy_w") == pytest.approx(0.2)  # noqa: B009
    with pytest.raises(KeyError):
        make_skill("getup", {"not_a_weight": 1.0})
    with pytest.raises(KeyError):
        make_skill("wave", {"energy_w": 0.1})  # wave exposes no tunables


def test_config_loads_by_name_or_path(tmp_path):
    cfg = TrainConfig.load("getup")
    assert cfg.skill == "getup" and cfg.eval_freq > 0 and cfg.overrides == {}
    p = tmp_path / "x.toml"
    import tomli_w

    p.write_text(tomli_w.dumps({**dataclasses.asdict(cfg), "overrides": {"energy_w": 0.1}}))
    assert TrainConfig.load(p).overrides == {"energy_w": 0.1}


def test_tile_and_filmstrip_shapes():
    f = np.zeros((12, 16, 3), np.uint8)
    rows = [[[f] * 3, [f] * 5], [[f] * 2, [f] * 4]]
    out = tile(rows, labels=["a", "b"])
    assert len(out) == 5 and out[0].shape == (24, 32, 3)
    assert filmstrip([f] * 10, n=4).shape == (12, 64, 3)


def test_a_tiny_run_writes_everything(tmp_path):
    cfg = dataclasses.replace(
        TrainConfig.load("getup"), n_envs=2, n_steps=128, batch_size=128, n_epochs=1, eval_freq=512, eval_episodes=2
    )
    seen = []
    final = train(
        cfg,
        timesteps=1024,
        out=tmp_path,
        subprocess_envs=False,
        mark_latest=False,
        report=lambda step, s: seen.append((step, s)),
    )
    assert final.exists() and (tmp_path / "best.zip").exists()
    assert len(seen) == 2 and all(0.0 <= s <= 1.0 for _, s in seen)
    assert list((tmp_path / "videos").glob("*.mp4"))
    run = tomllib.loads((tmp_path / "run.toml").read_text())
    assert run["config"]["skill"] == "getup" and "params" in run and run["git_commit"]
    from lazaro_sim.curves import read_scalars

    tags = read_scalars(tmp_path)
    assert "eval/success_rate" in tags and "rollout/ep_rew_mean" in tags
    assert checkpoints(tmp_path)[-1][1].name == "final.zip"


def test_optuna_space_respects_the_contract():
    optuna = pytest.importorskip("optuna")
    from lazaro_sim.tune import space

    base = TrainConfig.load("getup")
    trial = optuna.trial.FixedTrial(
        {
            "batch_size": 4096,
            "n_steps": 256,
            "learning_rate": 3e-4,
            "n_epochs": 8,
            "gamma": 0.99,
            "gae_lambda": 0.95,
            "clip_range": 0.2,
            "ent_coef": 1e-3,
            "log_std_init": -0.5,
            "w_energy_w": 0.1,
            "w_smooth_w": 0.05,
            "w_impact_w": 0.0,
            "w_stand_bonus": 1.0,
            "w_deep_start_p": 0.2,
        }
    )
    cfg = space(trial, base)
    assert cfg.net_arch == base.net_arch  # the firmware's 2×64 never changes
    assert cfg.batch_size <= cfg.n_steps * cfg.n_envs
    assert set(cfg.overrides) == {"energy_w", "smooth_w", "impact_w", "stand_bonus", "deep_start_p"}
    make_env("getup", overrides=cfg.overrides)  # overrides are valid
