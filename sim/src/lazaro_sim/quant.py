"""The fixed-point MLP — the reference for `lazaro-policy::mlp` (bit-exact, pinned by fixtures).

    x (Q12 i16) → [ acc_i64 = Σ Wq·x + bq ; z = acc >> shift ; tanh_lut(z) ] × hidden → linear out

Weights are i16 with a per-layer power-of-two scale 2^shift; biases are i32 at scale 2^(shift+12)
so they add straight into the accumulator. The ESP32-S2 has no FPU: this keeps the whole control
path in integers (≈ 6 k MACs per tick, well under a millisecond).
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from lazaro_sim.fixed import ONE, Q, clamp, sat16

TANH_STEP_SHIFT = 6
"""LUT spacing = 2^6 Q12 counts = 1/64."""
TANH_LEN = 257
"""Covers |z| ∈ [0, 4]."""
MAX_SHIFT = 14


def tanh_table() -> list[int]:
    """Q12 tanh samples at |z| = k/64, k = 0..256."""
    return [round(math.tanh(k / 64.0) * ONE) for k in range(TANH_LEN)]


TANH = tanh_table()


def tanh_q12(z: int) -> int:
    """Odd, piecewise-linear tanh on Q12 input; saturates beyond |z| = 4."""
    a = -z if z < 0 else z
    idx = a >> TANH_STEP_SHIFT
    if idx >= TANH_LEN - 1:
        y = TANH[TANH_LEN - 1]
    else:
        frac = a & ((1 << TANH_STEP_SHIFT) - 1)
        y = TANH[idx] + (((TANH[idx + 1] - TANH[idx]) * frac) >> TANH_STEP_SHIFT)
    return -y if z < 0 else y


@dataclass
class QLayer:
    """One dense layer: `w[out][in]` i16, `b[out]` i32, scale shift, activation."""

    w: list[list[int]]
    b: list[int]
    shift: int
    tanh: bool

    @staticmethod
    def quantize(weight: np.ndarray, bias: np.ndarray, tanh: bool) -> QLayer:
        """Pick the largest shift that keeps every weight in i16."""
        peak = float(np.max(np.abs(weight))) or 1.0
        shift = min(MAX_SHIFT, math.floor(math.log2(32767.0 / peak)))
        w = np.clip(np.round(weight * (1 << shift)), -32768, 32767).astype(int)
        b = np.round(bias * float(1 << (shift + Q))).astype(int)
        return QLayer(w.tolist(), b.tolist(), shift, tanh)

    def forward(self, x: list[int]) -> list[int]:
        """Integer forward pass (Python ints are exact; Rust uses i64)."""
        out = []
        for row, bias in zip(self.w, self.b, strict=True):
            acc = bias
            for wi, xi in zip(row, x, strict=True):
                acc += wi * xi
            z = acc >> self.shift
            z = clamp(z, -(1 << 30), (1 << 30))
            out.append(tanh_q12(z) if self.tanh else sat16(z))
        return out


@dataclass
class QuantPolicy:
    """A whole exported policy."""

    skill: str
    obs_len: int
    layers: list[QLayer]
    meta: dict[str, Any]

    def forward_q12(self, x: list[int]) -> list[int]:
        """Q12 obs → Q12 action, clamped to ±1."""
        h = x
        for layer in self.layers:
            h = layer.forward(h)
        return [clamp(v, -ONE, ONE) for v in h]

    def act(self, obs: np.ndarray) -> np.ndarray:
        """Float obs (= Q12/4096, as the env produces) → float action."""
        xq = [round(v * ONE) for v in obs]
        return np.asarray(self.forward_q12(xq), dtype=float) / ONE

    def to_json(self) -> dict[str, Any]:
        """Serialisable form (policies/<skill>.json)."""
        return {
            "skill": self.skill,
            "obs_len": self.obs_len,
            "format": "lazaro-mlp-q12-v1",
            "layers": [{"w": l.w, "b": l.b, "shift": l.shift, "tanh": l.tanh} for l in self.layers],
            "meta": self.meta,
        }

    def save(self, path: Path) -> None:
        """Write JSON."""
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(self.to_json(), separators=(",", ":")) + "\n")

    @staticmethod
    def load(path: Path) -> QuantPolicy:
        """Read JSON."""
        raw = json.loads(path.read_text())
        layers = [QLayer(l["w"], l["b"], l["shift"], l["tanh"]) for l in raw["layers"]]
        return QuantPolicy(raw["skill"], raw["obs_len"], layers, raw.get("meta", {}))


def from_sb3(model_path: Path, skill: str) -> tuple[QuantPolicy, Any]:
    """Quantise the deterministic actor of an SB3 PPO model. Returns (quantised, float torch actor)."""
    import torch
    from stable_baselines3 import PPO

    model = PPO.load(model_path, device="cpu")
    pol = model.policy
    linears: list[torch.nn.Linear] = [m for m in pol.mlp_extractor.policy_net if isinstance(m, torch.nn.Linear)]
    assert isinstance(pol.action_net, torch.nn.Linear)
    linears.append(pol.action_net)
    layers = []
    for i, lin in enumerate(linears):
        w = lin.weight.detach().numpy().astype(float)
        b = lin.bias.detach().numpy().astype(float)
        layers.append(QLayer.quantize(w, b, tanh=i < len(linears) - 1))
    obs_len = linears[0].in_features
    return QuantPolicy(skill, obs_len, layers, {}), model
