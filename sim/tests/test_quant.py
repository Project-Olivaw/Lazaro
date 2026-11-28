"""The integer MLP tracks the float network it was quantised from."""

import itertools
import math

import numpy as np

from lazaro_sim.fixed import ONE
from lazaro_sim.quant import QLayer, QuantPolicy, tanh_q12


def _float_forward(ws, bs, x):
    h = x
    for i, (w, b) in enumerate(zip(ws, bs, strict=True)):
        h = w @ h + b
        if i < len(ws) - 1:
            h = np.tanh(h)
    return np.clip(h, -1, 1)


def test_tanh_lut():
    for z in range(-30000, 30000, 37):
        assert abs(tanh_q12(z) / ONE - math.tanh(z / ONE)) < 1e-3


def test_random_network_quantises_within_one_percent():
    rng = np.random.default_rng(0)
    sizes = [39, 64, 64, 2]
    ws = [rng.normal(0, 1 / math.sqrt(a), (b, a)) for a, b in itertools.pairwise(sizes)]
    bs = [rng.normal(0, 0.1, b) for b in sizes[1:]]
    layers = [QLayer.quantize(w, b, tanh=i < 2) for i, (w, b) in enumerate(zip(ws, bs, strict=True))]
    qp = QuantPolicy("test", 39, layers, {})
    worst = 0.0
    for _ in range(300):
        x = np.clip(rng.normal(0, 0.6, 39), -2, 2)
        xq = np.round(x * ONE) / ONE
        worst = max(worst, float(np.abs(qp.act(xq) - _float_forward(ws, bs, xq)).max()))
    assert worst < 0.01


def test_save_load_round_trip(tmp_path):
    layer = QLayer.quantize(np.array([[0.5, -0.25]]), np.array([0.1]), tanh=False)
    qp = QuantPolicy("x", 2, [layer], {"k": 1})
    qp.save(tmp_path / "x.json")
    back = QuantPolicy.load(tmp_path / "x.json")
    assert back.forward_q12([4096, 4096]) == qp.forward_q12([4096, 4096])
