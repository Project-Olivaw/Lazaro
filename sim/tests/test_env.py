"""Gym contract of every skill env."""

import numpy as np
import pytest

from lazaro_sim.envs import SKILLS, make_env
from lazaro_sim.obs import FRAME_LEN


@pytest.mark.parametrize("skill", list(SKILLS))
def test_reset_step_contract(skill):
    env = make_env(skill)
    obs, _ = env.reset(seed=0)
    assert obs.shape == env.observation_space.shape == (3 * FRAME_LEN,)
    assert env.observation_space.contains(obs)
    for _ in range(30):
        obs, r, term, trunc, info = env.step(env.action_space.sample())
        assert np.isfinite(r) and env.observation_space.contains(obs)
        if term or trunc:
            assert "success" in info
            break


def test_same_seed_same_episode():
    a, b = make_env("getup"), make_env("getup")
    oa, _ = a.reset(seed=42)
    ob, _ = b.reset(seed=42)
    assert np.array_equal(oa, ob)
    act = np.array([0.3, -0.5], dtype=np.float32)
    ra = rb = 0.0
    for _ in range(20):
        oa, ra, *_ = a.step(act)
        ob, rb, *_ = b.step(act)
    assert np.array_equal(oa, ob) and ra == rb


def test_observation_carries_last_targets_and_action():
    env = make_env("getup", randomize=0.0)
    env.reset(seed=1)
    obs, *_ = env.step(np.array([1.0, -1.0], dtype=np.float32))
    newest = obs[:FRAME_LEN]
    assert newest[8] == pytest.approx(1.0) and newest[9] == pytest.approx(-1.0)
    # The limiter allows at most 10° (= 0.111 of 90°) per joint per tick.
    assert abs(newest[6] - obs[FRAME_LEN + 6]) <= 0.112


def test_episode_length_matches_skill():
    env = make_env("lie_down")
    env.reset(seed=3)
    n = 0
    while True:
        *_, term, trunc, _ = env.step(np.zeros(2, dtype=np.float32))
        n += 1
        if term or trunc:
            break
    assert n <= round(SKILLS["lie_down"].episode_s * 50)
