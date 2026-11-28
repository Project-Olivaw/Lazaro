"""Talking to the real robot from the Mac/PC: USB serial (newline JSON) or WebSocket."""

from __future__ import annotations

import json
import time
from collections.abc import Iterator
from typing import Any

PRODUCT = "Lazaro Robot"
ESPRESSIF_VID = 0x303A


def find_port() -> str:
    """The robot's USB port (by product string / Espressif VID)."""
    from serial.tools import list_ports

    ports = list(list_ports.comports())
    for p in ports:
        if (p.product or "").startswith(PRODUCT) or p.vid == ESPRESSIF_VID:
            return p.device
    names = ", ".join(p.device for p in ports) or "none"
    raise SystemExit(f"robot not found on USB (ports: {names}). Plug it in, or pass --port.")


class SerialLink:
    """Line-oriented JSON over the USB CDC port. Lines starting with `#` (logs) are printed."""

    def __init__(self, port: str | None = None, echo_logs: bool = True) -> None:
        import serial

        self.port = port or find_port()
        self.s = serial.Serial(self.port, 115200, timeout=0.05)
        self.echo_logs = echo_logs
        self.buf = b""
        self.seq = 100

    def send(self, obj: dict[str, Any]) -> None:
        """Send one message."""
        self.s.write((json.dumps(obj, separators=(",", ":")) + "\n").encode())

    def cmd(self, op: str, **args: Any) -> int:
        """Send a command with a fresh seq; returns the seq."""
        self.seq += 1
        self.send({"t": "cmd", "seq": self.seq, "op": op, **args})
        return self.seq

    def lines(self, timeout_s: float | None = None) -> Iterator[dict[str, Any]]:
        """Decoded JSON lines as they arrive (forever, or until `timeout_s`)."""
        end = None if timeout_s is None else time.monotonic() + timeout_s
        while end is None or time.monotonic() < end:
            chunk = self.s.read(4096)
            if chunk:
                self.buf += chunk
            while b"\n" in self.buf:
                raw, self.buf = self.buf.split(b"\n", 1)
                line = raw.decode(errors="replace").strip()
                if not line:
                    continue
                if line.startswith("#"):
                    if self.echo_logs:
                        print(line)
                    continue
                try:
                    yield json.loads(line)
                except json.JSONDecodeError:
                    print(line)

    def wait_ack(self, seq: int, timeout_s: float = 2.0) -> dict[str, Any]:
        """Block until the ack for `seq`."""
        for m in self.lines(timeout_s):
            if m.get("t") == "ack" and m.get("seq") == seq:
                if not m.get("ok"):
                    raise SystemExit(f"robot refused: {m.get('err')}")
                return m
        raise SystemExit(f"no ack for seq {seq} (is the firmware running?)")

    def close(self) -> None:
        """Close the port."""
        self.s.close()
