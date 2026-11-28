# pyright: reportAttributeAccessIssue=false
# (mujoco is a compiled extension without type stubs)
"""Live digital twin: the MuJoCo model mirrors the real robot's attitude and joint targets.

Great for videos (robot and twin side by side) and for spotting a mis-mounted IMU or a reversed
servo in seconds. Reads `state` lines over USB (--port) or the robot's WebSocket (--ws).
macOS: the viewer needs `uv run mjpython -m lazaro_sim.cli twin …`.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
import threading
from typing import Any

import mujoco
import numpy as np

from lazaro_sim.model import build_model
from lazaro_sim.sim import CDEG, quat_from_euler


class Twin:
    """Pose the model from telemetry (kinematic: no physics, just what the robot reports)."""

    def __init__(self) -> None:
        self.m = build_model()
        self.d = mujoco.MjData(self.m)
        self.j = [self.m.joint("j1").qposadr[0], self.m.joint("j2").qposadr[0]]
        self.lock = threading.Lock()

    def apply(self, state: dict[str, Any]) -> None:
        """Set base pitch/roll from the accelerometer and the joints from the targets."""
        ax, ay, az = (float(v) for v in state["acc"])
        pitch = math.atan2(-ax, az)
        roll = math.atan2(ay, math.hypot(ax, az))
        with self.lock:
            self.d.qpos[3:7] = quat_from_euler(roll, pitch, 0.0)
            self.d.qpos[self.j[0]] = state["tgt"][0] * CDEG
            self.d.qpos[self.j[1]] = state["tgt"][1] * CDEG
            mujoco.mj_kinematics(self.m, self.d)
            self.d.qpos[2] += 0.001 - min(float(self.d.geom_xpos[:, 2].min()), 0.0)


def _usb(twin: Twin, port: str | None) -> None:
    from lazaro_sim.link import SerialLink

    link = SerialLink(port, echo_logs=False)
    for m in link.lines():
        if m.get("t") == "state":
            twin.apply(m)


def _ws(twin: Twin, url: str) -> None:
    from websockets.sync.client import connect

    with connect(url) as ws:
        for raw in ws:
            m = json.loads(raw)
            if m.get("t") == "state":
                twin.apply(m)


def cli(a: argparse.Namespace) -> None:
    """`lazaro twin [--port P | --ws URL]`."""
    import mujoco.viewer

    twin = Twin()
    src = threading.Thread(target=_usb if a.port else _ws, args=(twin, a.port or a.ws), daemon=True)
    src.start()
    with mujoco.viewer.launch_passive(twin.m, twin.d) as v:
        while v.is_running() and src.is_alive():
            with twin.lock:
                v.sync()
            asyncio.run(asyncio.sleep(0.02))
    _ = np
