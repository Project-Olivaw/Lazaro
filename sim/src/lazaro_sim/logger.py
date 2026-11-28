"""Record the robot's observation stream to an `.npz` (and optionally drive a servo step test).

Step test — the cheapest system identification you can do with an IMU and no encoders:
tape the IMU board to the ARM (beam) with the chip's y axis along J2's shaft, hold the base, and
run `lazaro log --step-test --out steps.npz`. J2 is commanded through ±40° steps; the gyro's y rate
is the arm's angular speed, so `lazaro sysid steps.npz` can measure latency and top speed.
"""

from __future__ import annotations

import argparse
import threading
import time
from pathlib import Path

import numpy as np

from lazaro_sim.link import SerialLink

STEPS_CDEG = [0, 4000, -4000, 4000, 0, -4000, 0]
STEP_HOLD_S = 1.2


def record(port: str | None, seconds: float, out: Path, step_test: bool) -> Path:
    """Log `sample` lines (50 Hz) and, in step-test mode, the command times."""
    link = SerialLink(port)
    link.wait_ack(link.cmd("stream", on=True))
    ms, frames, tgts, cmds = [], [], [], []
    stop = threading.Event()

    def stepper() -> None:
        link.wait_ack(link.cmd("wake"))
        time.sleep(1.5)
        for c in STEPS_CDEG:
            cmds.append((time.monotonic(), c))
            link.send({"t": "cmd", "seq": 0, "op": "pose", "a": 0, "b": c})
            time.sleep(STEP_HOLD_S)
        stop.set()

    t0 = time.monotonic()
    if step_test:
        threading.Thread(target=stepper, daemon=True).start()
    host_t = []
    for m in link.lines(None if step_test else seconds):
        if m.get("t") == "sample":
            ms.append(m["ms"])
            frames.append(m["f"])
            tgts.append(m["tgt"])
            host_t.append(time.monotonic() - t0)
        if step_test and stop.is_set():
            break
    link.send({"t": "cmd", "seq": 0, "op": "stream", "on": False})
    link.close()
    np.savez(
        out,
        ms=np.asarray(ms),
        frames=np.asarray(frames),
        targets=np.asarray(tgts),
        host_t=np.asarray(host_t),
        cmd_t=np.asarray([c[0] - t0 for c in cmds]),
        cmd_cdeg=np.asarray([c[1] for c in cmds]),
    )
    print(f"{len(ms)} samples → {out}")
    return out


def cli(a: argparse.Namespace) -> None:
    """`lazaro log`."""
    record(a.port, a.seconds, a.out, a.step_test)
