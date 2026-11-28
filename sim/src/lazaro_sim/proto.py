"""Wire protocol v1 — newline-delimited JSON, identical on every transport:

    WebSocket  ws://<robot>/api/v1/ws     (the app, the Mac twin)
    USB CDC    /dev/cu.usbmodem*           (hil, log, twin; lines not starting with `{` are CLI text)
    SITL       stdin/stdout of lazaro-sitl (the Rust core inside MuJoCo; adds `sim` / `servo`)

Spec: docs/protocol.md. Encoders here produce byte-identical strings to `lazaro-proto` (compact
separators, fixed key order); `fixtures/proto_*.json` pin Rust, Python and the app together.
"""

from __future__ import annotations

import json
from typing import Any

from lazaro_sim import FIXTURES_DIR

VERSION = 1
MODES = ("limp", "waking", "idle", "skill", "fallen", "getting_up", "hil", "calibrating", "fault")
FAULTS = ("none", "imu", "getup_failed", "brownout", "link")
EVENTS = ("boot", "fell", "stood_up", "getup_failed", "skill_done", "fault", "calibrated")
OPS = (
    "skill",
    "stop",
    "limp",
    "wake",
    "auto",
    "input",
    "pose",
    "calib",
    "wifi",
    "stats_reset",
    "stream",
    "hil",
    "bootloader",
)
CALIB = ("level", "gyro", "trim", "save", "clear")
ERRORS = ("", "unknown_op", "bad_skill", "bad_arg", "busy", "fault", "unavailable")


def dumps(obj: dict[str, Any]) -> str:
    """Compact JSON, key order as given (what the Rust encoder writes)."""
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)


# ------------------------------------------------------------------ robot → client
def hello(fw: str, board: str, imu: str, skills: list[dict[str, Any]]) -> str:
    """Sent once per connection."""
    return dumps({"t": "hello", "v": VERSION, "name": "Lazaro", "fw": fw, "board": board, "imu": imu, "skills": skills})


def state(**f: Any) -> str:
    """Periodic state; `f` must hold every field of STATE_FIELDS, in any order."""
    return dumps({"t": "state", **{k: f[k] for k in STATE_FIELDS}})


STATE_FIELDS = (
    "ms",
    "mode",
    "skill",
    "auto",
    "pitch_cdeg",
    "acc",
    "gyr",
    "tgt",
    "falls",
    "getups",
    "fails",
    "last_ms",
    "best_ms",
    "fault",
    "infer_us",
    "rssi",
    "reset",
)


def ack(seq: int, ok: bool, err: str = "") -> str:
    """Command acknowledgement."""
    return dumps({"t": "ack", "seq": seq, "ok": ok, "err": err})


def event(ms: int, kind: str, a: int = 0) -> str:
    """Something happened."""
    return dumps({"t": "event", "ms": ms, "kind": kind, "a": a})


def sample(ms: int, frame: list[int], tgt: list[int], mode: str) -> str:
    """Per-tick observation frame (USB stream / HIL)."""
    return dumps({"t": "sample", "ms": ms, "f": frame, "tgt": tgt, "mode": mode})


def pong(ms: int) -> str:
    """Reply to ping."""
    return dumps({"t": "pong", "ms": ms})


# ------------------------------------------------------------------ client → robot
def cmd(seq: int, op: str, **args: Any) -> str:
    """A command; `seq` 0 asks for no ack."""
    return dumps({"t": "cmd", "seq": seq, "op": op, **args})


def act(a: list[int], c: list[int]) -> str:
    """HIL action (Q12) + command inputs (Q12)."""
    return dumps({"t": "act", "a": a, "c": c})


def parse(line: str) -> dict[str, Any]:
    """Decode one line."""
    return json.loads(line)


# ------------------------------------------------------------------ fixtures
def client_cases() -> list[dict[str, Any]]:
    """Client messages + the fields the firmware must decode from them."""
    cases = [
        cmd(1, "skill", skill="getup"),
        cmd(2, "skill", skill="wave", a=1200, b=800),
        cmd(3, "skill", skill="lean", a=-450),
        cmd(4, "skill", skill="lie_down", a=-1),
        cmd(5, "stop"),
        cmd(6, "limp"),
        cmd(7, "wake"),
        cmd(8, "auto", on=True),
        cmd(0, "input", a=700),
        cmd(9, "pose", a=-4500, b=3000),
        cmd(10, "calib", what="level"),
        cmd(11, "calib", what="trim", j=1, a=-35),
        cmd(12, "wifi", ssid="Casa 5G", **{"pass": "s3cr3t!"}),
        cmd(13, "stats_reset"),
        cmd(14, "stream", on=False),
        cmd(15, "hil", on=True),
        cmd(16, "skill", skill="moonwalk"),
        cmd(17, "dance"),
        dumps({"t": "ping"}),
        act([1234, -4096], [0, 0, 2048]),
    ]
    return [{"json": c, "fields": parse(c)} for c in cases]


def server_cases() -> list[dict[str, Any]]:
    """Robot messages the firmware must encode byte-for-byte (the app decodes them)."""
    skills = [
        {"id": 0, "name": "getup", "title": "Get up", "catalog": True},
        {"id": 3, "name": "wave", "title": "Wave", "catalog": False},
    ]
    st = {
        "ms": 123456,
        "mode": "getting_up",
        "skill": "getup",
        "auto": True,
        "pitch_cdeg": -8734,
        "acc": [-4012, 12, 690],
        "gyr": [3, -1520, 0],
        "tgt": [4500, -9000],
        "falls": 3,
        "getups": 2,
        "fails": 1,
        "last_ms": 1840,
        "best_ms": 1520,
        "fault": "none",
        "infer_us": 412,
        "rssi": -57,
        "reset": "poweron",
    }
    msgs = [
        hello("0.1.0", "Lolin S2 Mini", "MPU6500", skills),
        state(**st),
        state(
            **{
                **st,
                "mode": "idle",
                "skill": "",
                "auto": False,
                "pitch_cdeg": 0,
                "fault": "brownout",
                "rssi": 0,
                "reset": "brownout",
            }
        ),
        ack(7, True),
        ack(8, False, "bad_skill"),
        event(99, "fell", 0),
        event(1500, "stood_up", 1480),
        sample(40, [4096, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0], "hil"),
        pong(77),
    ]
    return [{"json": m, "fields": parse(m)} for m in msgs]


def write_fixtures() -> list[str]:
    """Write proto_client.json / proto_server.json."""
    FIXTURES_DIR.mkdir(exist_ok=True)
    (FIXTURES_DIR / "proto_client.json").write_text(json.dumps(client_cases(), indent=1, ensure_ascii=False) + "\n")
    (FIXTURES_DIR / "proto_server.json").write_text(json.dumps(server_cases(), indent=1, ensure_ascii=False) + "\n")
    return ["proto_client.json", "proto_server.json"]
