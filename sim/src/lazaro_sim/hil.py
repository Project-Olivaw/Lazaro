"""Hardware-in-the-loop: the policy runs on the Mac, the robot only senses and moves.

The safest first contact between a trained policy and the real robot: you can stop it from the
keyboard, plot everything, and compare float vs. quantised. The robot runs the actions through its
own limiter and holds the pose if the Mac goes quiet for 250 ms (deadman).

    robot ──sample (frame)──▶ Mac: history → policy → action ──act──▶ robot (limiter → servos)
"""

from __future__ import annotations

import argparse
import time

import numpy as np

from lazaro_sim.fixed import ONE
from lazaro_sim.link import SerialLink
from lazaro_sim.obs import FRAME_LEN
from lazaro_sim.params import load
from lazaro_sim.render import load_policy


def run(skill: str, port: str | None, quantized: bool, seconds: float) -> None:
    """Drive the robot with `skill`'s policy for `seconds`."""
    p = load()
    policy = load_policy(skill, quantized)
    link = SerialLink(port)
    print(f"HIL on {link.port}: {skill} ({'quantised' if quantized else 'float'}) for {seconds:.0f} s — Ctrl-C stops")
    link.wait_ack(link.cmd("wake"))
    time.sleep(1.0)
    link.wait_ack(link.cmd("hil", on=True))
    history: list[list[int]] = []
    t_end = time.monotonic() + seconds
    n = 0
    try:
        for m in link.lines():
            if time.monotonic() > t_end:
                break
            if m.get("t") == "event":
                print(f"event: {m['kind']} {m['a']}")
            if m.get("t") != "sample" or m.get("mode") != "hil":
                continue
            frame = [int(v) for v in m["f"]][:FRAME_LEN]
            history = [frame, *history][: p.control.history]
            while len(history) < p.control.history:
                history.append(frame)
            obs = np.asarray([v for f in history for v in f], dtype=np.float32) / ONE
            a = np.clip(policy(obs), -1, 1)
            link.send({"t": "act", "a": [round(float(a[0]) * ONE), round(float(a[1]) * ONE)], "c": frame[10:13]})
            n += 1
    except KeyboardInterrupt:
        pass
    finally:
        link.send({"t": "cmd", "seq": 0, "op": "hil", "on": False})
        link.send({"t": "cmd", "seq": 0, "op": "stop"})
        link.close()
        print(f"HIL done: {n} actions sent")


def cli(a: argparse.Namespace) -> None:
    """`lazaro hil <skill>`."""
    run(a.skill, a.port, a.quantized, a.seconds)
