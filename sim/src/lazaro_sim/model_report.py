# pyright: reportAttributeAccessIssue=false
# (mujoco is a compiled extension without type stubs)
"""`lazaro check-model`: what the simulator believes about the robot — run it after re-weighing
the printed parts and updating hardware/params.toml."""

from __future__ import annotations

import argparse
import math

import mujoco
import numpy as np

from lazaro_sim.model import build_model
from lazaro_sim.params import load
from lazaro_sim.sim import Pose, Sim


def cli(_a: argparse.Namespace) -> None:
    """Print masses, COM, stability margins and the servo torque budget."""
    p = load()
    m = build_model(p)
    d = mujoco.MjData(m)
    mujoco.mj_forward(m, d)
    total = float(m.body_mass.sum())
    print("bodies:")
    for b in range(1, m.nbody):
        print(f"  {m.body(b).name:6s} {m.body_mass[b] * 1000:6.1f} g")
    print(f"  total  {total * 1000:6.1f} g")
    com = d.subtree_com[1]
    half = p.section("base")["length_x_mm"] / 2
    print(f"COM upright, arm up: x={com[0] * 1000:+.1f} mm z={com[2] * 1000:.1f} mm (base edge at ±{half:.0f} mm)")
    s = Sim(p, randomize=0.0)
    worst = 0.0
    for a1 in np.linspace(-90, 90, 13):
        for a2 in np.linspace(-90, 90, 13):
            s.reset(Pose(0.0, (math.radians(a1), math.radians(a2))), settle_s=0.0)
            mujoco.mj_forward(s.m, s.d)
            worst = max(worst, abs(float(s.d.subtree_com[1][0])) * 1000)
    print(f"largest COM shift over the joint range: {worst:.1f} mm (falls on its own beyond ±{half:.0f} mm)")
    sv = p.servo
    l1 = p.section("link1")
    hold = (l1["mass_g"] / 1000 * 9.81 * l1["com_mm"][2] / 1000) + (
        p.section("beam")["mass_g"] / 1000 * 9.81 * (l1["length_mm"] + p.section("beam")["length_mm"] / 2) / 1000
    )
    print(
        f"J1 holding torque, arm horizontal: {hold * 1000:.0f} mN·m of {sv.stall_torque_nm * 1000:.0f} mN·m stall "
        f"({hold / sv.stall_torque_nm * 100:.0f} %)"
    )
