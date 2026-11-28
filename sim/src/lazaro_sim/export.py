"""Trained SB3 model → quantised policy: `policies/<skill>.json`, the firmware's generated Rust
module, a bit-exact golden fixture, and `policies/manifest.toml` (the default catalogue).

A skill enters the catalogue only if its float AND quantised evaluations clear the bar in
`SUCCESS_BAR` (metrics written by `lazaro eval --write` / `--quantized --write`).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np
import tomli_w

from lazaro_sim import FIXTURES_DIR, POLICIES_DIR, REPO_ROOT
from lazaro_sim.envs import SKILLS, make_env
from lazaro_sim.fixed import ONE
from lazaro_sim.quant import QuantPolicy, from_sb3
from lazaro_sim.rustgen import HEADER, array
from lazaro_sim.train import RUNS_DIR, latest_model

GEN_DIR = REPO_ROOT / "firmware" / "lazaro-policy" / "src" / "generated"
SUCCESS_BAR = {"getup": 0.95, "getup_gentle": 0.9, "lie_down": 0.85, "wave": 0.85, "lean": 0.8}
FIXTURE_SAMPLES = 48


def collect_obs(skill: str, model: Any, n: int, seed: int = 777) -> np.ndarray:
    """Observations visited by the float policy (what the quantised one must agree on)."""
    env = make_env(skill)
    obs, _ = env.reset(seed=seed)
    out = []
    ep = 0
    while len(out) < n:
        out.append(obs.copy())
        a, _ = model.predict(obs, deterministic=True)
        obs, _, term, trunc, _ = env.step(a)
        if term or trunc:
            ep += 1
            obs, _ = env.reset(seed=seed + ep)
    env.close()
    return np.asarray(out)


def export_skill(skill: str, model_path: Path) -> dict[str, Any]:
    """Quantise one skill and write its artifacts. Returns the agreement stats."""
    qp, model = from_sb3(model_path, skill)
    obs = collect_obs(skill, model, 2000)
    fa = np.clip(np.asarray([model.predict(o, deterministic=True)[0] for o in obs]), -1, 1)
    qa = np.asarray([qp.act(o) for o in obs])
    err = np.abs(fa - qa)
    qp.meta = {
        "source_model": str(model_path.relative_to(REPO_ROOT))
        if model_path.is_relative_to(REPO_ROOT)
        else str(model_path),
        "quant_max_abs_err": float(err.max()),
        "quant_mean_abs_err": float(err.mean()),
        "skill_id": list(SKILLS).index(skill),
        "title": SKILLS[skill].title,
    }
    qp.save(POLICIES_DIR / f"{skill}.json")
    _write_fixture(skill, qp, obs, fa)
    _write_rust(skill, qp)
    return qp.meta


def _write_fixture(skill: str, qp: QuantPolicy, obs: np.ndarray, float_actions: np.ndarray) -> None:
    rng = np.random.default_rng(5)
    idx = rng.choice(len(obs), FIXTURE_SAMPLES, replace=False)
    cases = []
    for i in idx:
        xq = [round(float(v) * ONE) for v in obs[i]]
        cases.append(
            {"obs_q12": xq, "action_q12": qp.forward_q12(xq), "float_action": [float(v) for v in float_actions[i]]}
        )
    FIXTURES_DIR.mkdir(exist_ok=True)
    (FIXTURES_DIR / f"policy_{skill}.json").write_text(json.dumps({"skill": skill, "cases": cases}) + "\n")


def _write_rust(skill: str, qp: QuantPolicy) -> None:
    GEN_DIR.mkdir(parents=True, exist_ok=True)
    src = HEADER.format(cmd="export", src=f"policies/{skill}.json")
    src += "//! Quantised policy weights.\n\nuse crate::mlp::{Layer, Mlp};\n\n"
    decls = []
    for i, layer in enumerate(qp.layers):
        rows, cols = len(layer.w), len(layer.w[0])
        src += array(f"L{i}_W", "i16", (v for row in layer.w for v in row))
        src += array(f"L{i}_B", "i32", layer.b)
        decls.append(
            f"    Layer {{ w: &L{i}_W, b: &L{i}_B, rows: {rows}, cols: {cols}, shift: {layer.shift}, "
            f"tanh: {'true' if layer.tanh else 'false'} }},"
        )
    src += f"\n/// The `{skill}` policy.\npub static POLICY: Mlp = Mlp {{\n    obs_len: {qp.obs_len},\n    layers: &[\n"
    src += "\n".join("    " + d for d in decls) + "\n    ],\n};\n"
    (GEN_DIR / f"{skill}.rs").write_text(src)


def _metric(skill: str, quant: bool) -> float | None:
    p = POLICIES_DIR / "metrics" / f"{skill}{'_quant' if quant else ''}.json"
    if not p.exists():
        return None
    return float(json.loads(p.read_text())["success_rate"])


def write_manifest_and_catalog() -> dict[str, Any]:
    """`policies/manifest.toml` + `generated/mod.rs` from whatever is exported."""
    skills: dict[str, Any] = {}
    mods = []
    entries = []
    for sid, (name, cls) in enumerate(SKILLS.items()):
        jp = POLICIES_DIR / f"{name}.json"
        if not jp.exists():
            continue
        fl, qu = _metric(name, False), _metric(name, True)
        bar = SUCCESS_BAR[name]
        catalog = fl is not None and qu is not None and fl >= bar and qu >= bar
        skills[name] = {
            "id": sid,
            "title": cls.title,
            "file": f"{name}.json",
            "catalog": catalog,
            "success_bar": bar,
            "success_float": fl if fl is not None else -1.0,
            "success_quantized": qu if qu is not None else -1.0,
        }
        mods.append(f"pub mod {name};")
        entries.append(
            f'    Entry {{ id: {sid}, name: "{name}", catalog: {"true" if catalog else "false"}, '
            f"policy: &{name}::POLICY }},"
        )
    (POLICIES_DIR / "manifest.toml").write_text(
        "# @generated by `uv run lazaro export` — the default catalogue. `catalog = true` only when the\n"
        "# float and quantised policies both clear `success_bar` in randomised simulation.\n"
        + tomli_w.dumps({"skills": skills})
    )
    src = HEADER.format(cmd="export", src="policies/manifest.toml")
    src += "//! The exported skills (catalogue order = skill id).\n\n#![allow(missing_docs)]\n\n"
    src += "use crate::catalog::Entry;\n\n" + "\n".join(mods) + "\n\n"
    src += "/// Every exported policy, flagged whether it passed the catalogue bar.\n"
    src += "pub static ENTRIES: &[Entry] = &[\n" + "\n".join(entries) + "\n];\n"
    GEN_DIR.mkdir(parents=True, exist_ok=True)
    (GEN_DIR / "mod.rs").write_text(src)
    return skills


def cli(a: argparse.Namespace) -> None:
    """`lazaro export [skills…]`."""
    if a.manifest_only:
        print(json.dumps(write_manifest_and_catalog(), indent=2))
        return
    names = a.skills or [s for s in SKILLS if (RUNS_DIR / s / "latest").exists()]
    for s in names:
        meta = export_skill(s, latest_model(s))
        print(f"{s}: max |float−quant| = {meta['quant_max_abs_err']:.4f}")
    print(json.dumps(write_manifest_and_catalog(), indent=2))
