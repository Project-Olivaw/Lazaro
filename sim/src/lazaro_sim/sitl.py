"""Software-in-the-loop: MuJoCo plays the hardware, the *firmware's own core* (`lazaro-sitl`, the
Rust `lazaro-core` + quantised policies) plays the robot. Nothing Python decides what the robot
does here — this is the proof that the on-device path works, short of a real robot.

    MuJoCo ──raw IMU counts──▶ lazaro-sitl (Core::tick) ──joint targets──▶ MuJoCo servos
"""

from __future__ import annotations

import argparse
import json
import math
import statistics
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from lazaro_sim import POLICIES_DIR, REPO_ROOT
from lazaro_sim.sim import Pose, Sim

FIRMWARE = REPO_ROOT / "firmware"
BINARY = FIRMWARE / "target" / "release" / "lazaro-sitl"
DEG = math.pi / 180.0


def build_binary() -> Path:
    """`cargo build --release -p lazaro-sitl` (fast when up to date)."""
    subprocess.run(["cargo", "build", "--release", "-q", "-p", "lazaro-sitl"], cwd=FIRMWARE, check=True)
    return BINARY


@dataclass
class TickResult:
    """What the core answered for one tick."""

    targets_cdeg: tuple[int, int]
    pulses: tuple[int | None, int | None]
    mode: str
    lines: list[dict[str, Any]] = field(default_factory=list)


class SitlCore:
    """A running `lazaro-sitl` process."""

    def __init__(self, auto_getup: bool = True, binary: Path | None = None) -> None:
        args = [str(binary or build_binary())]
        if not auto_getup:
            args.append("--no-auto")
        self.p = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self.hello = self._read()
        self.pending: list[dict[str, Any]] = []

    def _read(self) -> dict[str, Any]:
        assert self.p.stdout is not None
        line = self.p.stdout.readline()
        if not line:
            raise RuntimeError("lazaro-sitl exited")
        return json.loads(line)

    def send(self, line: str) -> None:
        """Any protocol line (cmd / ping / act)."""
        assert self.p.stdin is not None
        self.p.stdin.write(line + "\n")
        self.p.stdin.flush()
        if ('"seq":0' not in line and line.startswith('{"t":"cmd"')) or line.startswith('{"t":"ping"'):
            self.pending.append(self._read())

    def tick(self, ms: int, acc: np.ndarray | None, gyr: np.ndarray | None) -> TickResult:
        """One 20 ms tick; returns the servo command and every other line emitted."""
        assert self.p.stdin is not None
        msg: dict[str, Any] = {"t": "sim", "ms": ms}
        if acc is not None and gyr is not None:
            msg["acc"] = [int(v) for v in acc]
            msg["gyr"] = [int(v) for v in gyr]
        self.p.stdin.write(json.dumps(msg, separators=(",", ":")) + "\n")
        self.p.stdin.flush()
        servo = self._read()
        if servo.get("t") != "servo":
            raise RuntimeError(f"unexpected line {servo}")
        lines: list[dict[str, Any]] = []
        assert self.p.stdout is not None
        # The core prints events / state / sample after the servo line; a sentinel ping ends them.
        self.p.stdin.write('{"t":"ping"}\n')
        self.p.stdin.flush()
        while True:
            line = self._read()
            if line.get("t") == "pong":
                break
            lines.append(line)
        lines = self.pending + lines
        self.pending = []
        p = servo["p"]
        return TickResult((servo["tgt"][0], servo["tgt"][1]), (p[0], p[1]), servo["mode"], lines)

    def close(self) -> None:
        """Stop the process."""
        if self.p.stdin:
            self.p.stdin.close()
        self.p.wait(timeout=5)


class SitlRobot:
    """MuJoCo + the Rust core, stepped together at 50 Hz."""

    def __init__(self, randomize: float = 1.0, seed: int = 0, auto_getup: bool = True, binary: Path | None = None):
        self.sim = Sim(randomize=randomize, seed=seed)
        self.core = SitlCore(auto_getup=auto_getup, binary=binary)
        self.ms = 0
        self.events: list[dict[str, Any]] = []
        self.last: TickResult | None = None

    def boot(self, pose: Pose | None = None) -> None:
        """Place the robot, let the core calibrate its gyro (physics paused, robot still), wake it."""
        self.sim.reset(pose or Pose(0.0, (0.0, 0.0)), settle_s=0.5)
        self.sim.set_limp(True)
        for _ in range(110):
            self._core_tick(step_physics=False)
        self.sim.set_limp(False)
        self.core.send('{"t":"cmd","seq":1,"op":"wake"}')
        self.run(1.0)

    def _core_tick(self, step_physics: bool = True) -> TickResult:
        self.ms += 20
        acc, gyr = self.sim.imu_raw
        r = self.core.tick(self.ms, acc, gyr)
        self.events += [ln for ln in r.lines if ln.get("t") == "event"]
        self.sim.set_limp(r.pulses == (None, None))
        if r.pulses != (None, None):
            self.sim.command(r.targets_cdeg)
        if step_physics:
            self.sim.tick()
        self.last = r
        return r

    def run(self, seconds: float) -> None:
        """Advance in lock-step."""
        for _ in range(round(seconds * 50)):
            self._core_tick()

    def send(self, line: str) -> None:
        """Forward a protocol line to the core."""
        self.core.send(line)

    @property
    def mode(self) -> str:
        """The core's mode."""
        return self.last.mode if self.last else "boot"

    def close(self) -> None:
        """Stop the core."""
        self.core.close()


def _knock_over(robot: SitlRobot, rng: np.random.Generator) -> bool:
    """Tip the robot over like a finger flick (random pose + spin about y, harder each try)."""
    j1, j2 = rng.uniform(-60, 60, 2)
    robot.send(json.dumps({"t": "cmd", "seq": 0, "op": "pose", "a": int(j1 * 100), "b": int(j2 * 100)}))
    robot.run(0.4)
    side = 1.0 if rng.random() < 0.5 else -1.0
    for k in range(6):
        if any(e["kind"] == "fell" for e in robot.events):
            return True
        robot.sim.flick(side * float(rng.uniform(7.0, 9.0) + 1.5 * k))
        robot.run(1.0)
    return any(e["kind"] == "fell" for e in robot.events)


def eval_auto_getup(episodes: int, seed0: int = 50_000) -> dict[str, Any]:
    """Knock the robot over; the core must detect it and get up by itself."""
    binary = build_binary()
    results = []
    for i in range(episodes):
        rng = np.random.default_rng(seed0 + i)
        robot = SitlRobot(seed=seed0 + i, binary=binary)
        try:
            robot.boot()
            robot.events.clear()
            fell = _knock_over(robot, rng)
            robot.run(12.0)
            ev = [e["kind"] for e in robot.events]
            stood = [e for e in robot.events if e["kind"] == "stood_up"]
            results.append(
                {
                    "fell": fell,
                    "success": fell and bool(stood) and robot.sim.uprightness > math.cos(15 * DEG),
                    "getup_ms": stood[0]["a"] if stood else None,
                    "attempts": ev.count("getup_failed") + (1 if stood else 0),
                    "final_mode": robot.mode,
                    "events": ev,
                }
            )
        finally:
            robot.close()
    valid = [r for r in results if r["fell"]]
    times = [r["getup_ms"] for r in valid if r["getup_ms"] is not None]
    return {
        "test": "sitl_auto_getup",
        "episodes": len(results),
        "knocked_over": len(valid),
        "success_rate": sum(r["success"] for r in valid) / max(1, len(valid)),
        "getup_ms_median": statistics.median(times) if times else None,
        "getup_ms_p90": float(np.percentile(times, 90)) if times else None,
        "first_try_rate": sum(1 for r in valid if r["success"] and r["attempts"] == 1) / max(1, len(valid)),
        "faults": sum(1 for r in valid if r["final_mode"] == "fault"),
    }


def eval_commanded(skill: str, episodes: int, seed0: int = 60_000) -> dict[str, Any]:
    """Command a skill from standing and check the outcome the firmware reports."""
    binary = build_binary()
    ok = 0
    for i in range(episodes):
        rng = np.random.default_rng(seed0 + i)
        robot = SitlRobot(seed=seed0 + i, auto_getup=False, binary=binary)
        try:
            robot.boot()
            robot.events.clear()
            if skill == "lie_down":
                side = 1 if rng.random() < 0.5 else -1
                robot.send(json.dumps({"t": "cmd", "seq": 0, "op": "skill", "skill": "lie_down", "a": side}))
                robot.run(5.0)
                ok += robot.mode == "fallen" and robot.sim.pitch * side > 60 * DEG
            elif skill == "wave":
                robot.send(
                    json.dumps(
                        {
                            "t": "cmd",
                            "seq": 0,
                            "op": "skill",
                            "skill": "wave",
                            "a": int(rng.uniform(600, 1400)),
                            "b": 800,
                        }
                    )
                )
                robot.run(6.0)
                ok += robot.mode == "skill" and not any(e["kind"] == "fell" for e in robot.events)
            elif skill == "lean":
                target = int(rng.uniform(-900, 900))
                robot.send(json.dumps({"t": "cmd", "seq": 0, "op": "skill", "skill": "lean", "a": target}))
                errs = []
                for _ in range(6):
                    robot.send(json.dumps({"t": "cmd", "seq": 0, "op": "input", "a": target}))
                    robot.run(0.5)
                    errs.append(abs(robot.sim.pitch / DEG - target / 1000 * 30))
                ok += robot.mode == "skill" and statistics.median(errs[2:]) < 10
            elif skill in ("getup", "getup_gentle"):
                robot.send('{"t":"cmd","seq":0,"op":"auto","on":false}')
                _knock_over(robot, rng)
                robot.run(1.0)
                robot.send(json.dumps({"t": "cmd", "seq": 0, "op": "skill", "skill": skill}))
                robot.run(8.0)
                ok += any(e["kind"] == "stood_up" for e in robot.events)
        finally:
            robot.close()
    return {"test": f"sitl_{skill}", "episodes": episodes, "success_rate": ok / max(1, episodes)}


def cli(a: argparse.Namespace) -> None:
    """`lazaro sitl <skill> [--auto]`."""
    if a.auto or a.skill == "getup":
        res = eval_auto_getup(a.episodes)
        name = "sitl_auto_getup"
    else:
        res = eval_commanded(a.skill, a.episodes)
        name = f"sitl_{a.skill}"
    print(json.dumps(res, indent=2))
    if a.write:
        (POLICIES_DIR / "metrics").mkdir(parents=True, exist_ok=True)
        (POLICIES_DIR / "metrics" / f"{name}.json").write_text(json.dumps(res, indent=2) + "\n")
