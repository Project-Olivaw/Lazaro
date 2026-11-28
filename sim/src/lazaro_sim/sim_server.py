"""A simulated Lázaro behind the robot's real WebSocket API (`ws://<mac>:8080/api/v1/ws`).

MuJoCo + the firmware core (`lazaro-sitl`) run in real time at 50 Hz; every line the core emits
(hello, state, events, acks) goes to the connected clients unchanged, and every line a client
sends goes to the core unchanged. The app cannot tell it from the robot — except `hello.board`
says "MuJoCo SITL", which unlocks the simulator-only controls:

    {"t":"simctl","op":"push","a":1}     knock it over towards +x (-1: towards -x)
    {"t":"simctl","op":"reset"}          stand it back up (and re-wake)
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import json
import time
from typing import Any

from websockets.asyncio.server import ServerConnection, serve

from lazaro_sim.sitl import SitlRobot

PATH = "/api/v1/ws"


class Server:
    """Owns the robot and the clients."""

    def __init__(self, viewer: bool = False) -> None:
        self.robot = SitlRobot(randomize=0.3, seed=int(time.time()) % 10_000)
        self.robot.boot()
        self.clients: set[ServerConnection] = set()
        self.inbox: asyncio.Queue[str] = asyncio.Queue()
        self.viewer = None
        if viewer:
            import mujoco.viewer

            self.viewer = mujoco.viewer.launch_passive(self.robot.sim.m, self.robot.sim.d)

    async def handler(self, ws: ServerConnection) -> None:
        """One client."""
        if ws.request is None or ws.request.path.split("?")[0] != PATH:
            await ws.close(code=1008, reason="use /api/v1/ws")
            return
        self.clients.add(ws)
        await ws.send(json.dumps(self.robot.core.hello, separators=(",", ":")))
        try:
            async for msg in ws:
                if isinstance(msg, str):
                    await self.inbox.put(msg.strip())
        finally:
            self.clients.discard(ws)

    def _simctl(self, m: dict[str, Any]) -> None:
        op = m.get("op")
        if op == "push":
            side = 1.0 if int(m.get("a", 1)) >= 0 else -1.0
            self.robot.sim.flick(side * 10.0)
        elif op == "reset":
            self.robot.close()
            self.robot = SitlRobot(randomize=0.3, seed=int(time.time()) % 10_000)
            self.robot.boot()

    async def loop(self) -> None:
        """50 Hz real-time lock-step; broadcast what the core says."""
        period = 0.02
        nxt = time.perf_counter()
        while True:
            while not self.inbox.empty():
                line = self.inbox.get_nowait()
                try:
                    m = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if m.get("t") == "simctl":
                    self._simctl(m)
                else:
                    self.robot.send(line)
            r = self.robot._core_tick()
            out = [json.dumps(ln, separators=(",", ":")) for ln in r.lines if ln.get("t") != "sample"]
            if out and self.clients:
                for ws in list(self.clients):
                    for s in out:
                        try:
                            await ws.send(s)
                        except Exception:
                            self.clients.discard(ws)
                            break
            if self.viewer is not None:
                self.viewer.sync()
            nxt += period
            await asyncio.sleep(max(0.0, nxt - time.perf_counter()))


async def main(host: str, port: int, viewer: bool) -> None:
    """Serve until interrupted."""
    srv = Server(viewer)
    async with serve(srv.handler, host, port):
        print(
            f"lazaro sim-server on ws://{host}:{port}{PATH}  (iOS Simulator: ws://localhost:{port}{PATH})", flush=True
        )
        await srv.loop()


def cli(a: argparse.Namespace) -> None:
    """`lazaro sim-server`."""
    with contextlib.suppress(KeyboardInterrupt):
        asyncio.run(main(a.host, a.port, a.viewer))
