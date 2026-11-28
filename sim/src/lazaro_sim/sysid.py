"""Fit the MG90S model to a step-test log (see `lazaro_sim.logger`): actuation latency and top
speed of J2 under load, compared with `hardware/params.toml`.

Method: for each commanded step, latency = first time |gyro_y| exceeds 15 % of its peak after the
target changed on the robot (the `targets` column), speed = the peak |gyro_y| during the move.
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path

import numpy as np

from lazaro_sim.fixed import ONE
from lazaro_sim.params import load

GYRO_SCALE = 8.0  # frame gyro = rad/s ÷ 8


def analyse(path: Path) -> dict[str, float]:
    """Latency (ms) and peak speed (°/s) medians over the steps in the log."""
    z = np.load(path)
    t = z["ms"].astype(float) / 1000.0
    gy = z["frames"][:, 4].astype(float) / ONE * GYRO_SCALE
    tgt = z["targets"][:, 1]
    changes = np.flatnonzero(np.diff(tgt) != 0) + 1
    # Group consecutive target changes (the limiter ramps a step over several ticks).
    starts = [c for i, c in enumerate(changes) if i == 0 or c - changes[i - 1] > 3]
    lat, spd = [], []
    for s in starts:
        win = slice(s, min(len(t), s + 60))
        g = np.abs(gy[win])
        if g.size == 0 or g.max() < 0.5:
            continue
        on = int(np.argmax(g > 0.15 * g.max()))
        lat.append((t[win][on] - t[s]) * 1000.0)
        spd.append(math.degrees(float(g.max())))
    if not lat:
        raise SystemExit("no steps found — was the IMU on the arm and the test running?")
    return {"steps": float(len(lat)), "latency_ms": float(np.median(lat)), "peak_speed_dps": float(np.median(spd))}


def cli(a: argparse.Namespace) -> None:
    """`lazaro sysid log.npz`."""
    r = analyse(a.log)
    p = load()
    lo, hi = (v * 1000 for v in p.control.latency_s)
    print(f"steps analysed:   {r['steps']:.0f}")
    print(f"latency:          {r['latency_ms']:.0f} ms   (sim randomises {lo:.0f}–{hi:.0f} ms)")
    print(
        f"peak speed (J2):  {r['peak_speed_dps']:.0f} °/s "
        f"(params no_load_speed_dps = {p.raw['servo']['no_load_speed_dps']:.0f}, "
        f"limiter cap = {p.control.max_step_cdeg / 100 * p.control.policy_hz:.0f} °/s)"
    )
    print("If latency is outside the randomised range or the speed is far below the model, update")
    print("hardware/params.toml ([control].latency_ms / [servo].no_load_speed_dps) and re-train.")
