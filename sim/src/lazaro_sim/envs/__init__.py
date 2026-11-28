"""Skill registry and env factory."""

from __future__ import annotations

from collections.abc import Callable

from lazaro_sim.envs.base import LazaroEnv
from lazaro_sim.envs.skill import Skill
from lazaro_sim.envs.skills import GetUp, GetUpGentle, Lean, LieDown, Wave

SKILLS: dict[str, type[Skill]] = {s.name: s for s in (GetUp, GetUpGentle, LieDown, Wave, Lean)}
"""Catalogue order = firmware skill ids (index in this dict)."""


def make_env(skill: str, randomize: float = 1.0, render_mode: str | None = None) -> LazaroEnv:
    """A fresh env for `skill`."""
    return LazaroEnv(SKILLS[skill](), randomize=randomize, render_mode=render_mode)


def env_factory(skill: str, randomize: float = 1.0, seed: int = 0) -> Callable[[], LazaroEnv]:
    """Picklable constructor for vectorised envs."""

    def _make() -> LazaroEnv:
        env = make_env(skill, randomize)
        env.reset(seed=seed)
        return env

    return _make


__all__ = ["SKILLS", "LazaroEnv", "Skill", "env_factory", "make_env"]
