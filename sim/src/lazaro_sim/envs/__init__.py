"""Skill registry and env factory."""

from __future__ import annotations

from collections.abc import Callable, Mapping

from lazaro_sim.envs.base import LazaroEnv
from lazaro_sim.envs.skill import Skill
from lazaro_sim.envs.skills import GetUp, GetUpGentle, Lean, LieDown, Wave

SKILLS: dict[str, type[Skill]] = {s.name: s for s in (GetUp, GetUpGentle, LieDown, Wave, Lean)}
"""Catalogue order = firmware skill ids (index in this dict)."""


def make_skill(skill: str, overrides: Mapping[str, float] | None = None) -> Skill:
    """A skill instance with tunable reward weights overridden (see `Skill.TUNABLES`)."""
    s = SKILLS[skill]()
    for k, v in (overrides or {}).items():
        if k not in s.TUNABLES:
            raise KeyError(f"{skill} has no tunable {k!r} (tunables: {sorted(s.TUNABLES)})")
        setattr(s, k, float(v))
    return s


def make_env(
    skill: str,
    randomize: float = 1.0,
    render_mode: str | None = None,
    overrides: Mapping[str, float] | None = None,
) -> LazaroEnv:
    """A fresh env for `skill`."""
    return LazaroEnv(make_skill(skill, overrides), randomize=randomize, render_mode=render_mode)


def env_factory(
    skill: str, randomize: float = 1.0, seed: int = 0, overrides: Mapping[str, float] | None = None
) -> Callable[[], LazaroEnv]:
    """Picklable constructor for vectorised envs."""
    ov = dict(overrides or {})

    def _make() -> LazaroEnv:
        env = make_env(skill, randomize, overrides=ov)
        env.reset(seed=seed)
        return env

    return _make


__all__ = ["SKILLS", "LazaroEnv", "Skill", "env_factory", "make_env", "make_skill"]
