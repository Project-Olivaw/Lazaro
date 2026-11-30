"""Flash a Lolin S2 Mini without guesswork (called by scripts/flash.sh).

The ESP32-S2 has no USB-serial chip: the chip itself is the USB device, and what the Mac sees
depends on what it is running:

    303a:3001  Lázaro firmware      → we send the "1200-baud touch": it reboots into download mode
    303a:0002  ROM download mode    → ready to flash
    other      other firmware (MicroPython, Arduino, blank…) → one manual boot dance is needed
    nothing    charge-only cable / not plugged in / no firmware with USB

Lessons from the first bring-up (2026-11-29), encoded below:
  * espflash's flasher stub times out over the S2's ROM USB ("Timeout while running MemData") —
    flash with `--no-stub`;
  * after a failed command the ROM keeps enumerating but stops answering — the next command must
    follow a *fresh* reset, so we issue exactly one espflash command per download-mode session;
  * with `--no-stub` the final FlashEnd may report "Other (0x1)" although the image was written —
    we then simply wait for the firmware to boot (one press of RST if it does not by itself).

Usage: python flash_s2.py <elf>       flash (needs pyserial; run through `uv run --project sim`)
       python flash_s2.py --check     is the robot there and answering? (no flashing)
"""

from __future__ import annotations

import contextlib
import json
import subprocess
import sys
import time

import serial
from serial.tools import list_ports

VID = 0x303A
PID_ROM = 0x0002
PID_FW = 0x3001


def devices() -> list[tuple[str, int]]:
    """(port, pid) of every Espressif USB device."""
    return [(p.device, p.pid or 0) for p in list_ports.comports() if p.vid == VID]


def find(pid: int) -> str | None:
    for dev, p in devices():
        if p == pid:
            return dev
    return None


def wait_for(pid: int, seconds: float, must_reappear: bool = False) -> str | None:
    """Wait until a device with `pid` is present (optionally after first disappearing)."""
    gone = not must_reappear
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        dev = find(pid)
        if dev is None:
            gone = True
        elif gone:
            return dev
        time.sleep(0.25)
    return None


def say(msg: str) -> None:
    print(f"==> {msg}", flush=True)


BOOT_DANCE = """
    On the S2 Mini:  hold the button 0  →  tap RST  →  release 0
    (if nothing appears: use a USB cable that carries data, and a port on the Mac itself)"""


def to_download_mode() -> str:
    """Get the board into ROM download mode; return its port."""
    rom = find(PID_ROM)
    if rom:
        say(f"board already in download mode on {rom}")
        return rom
    fw = find(PID_FW)
    if fw:
        say(f"Lázaro firmware running on {fw}: sending the 1200-baud touch")
        try:
            s = serial.Serial(fw, 1200)
            s.dtr = False
            time.sleep(0.2)
            s.close()
        except serial.SerialException as e:
            say(f"touch failed ({e}); falling back to the boot dance")
        rom = wait_for(PID_ROM, 10)
        if rom:
            return rom
    else:
        others = devices()
        say("no Lázaro firmware found" + (f" (other Espressif device: {others})" if others else ""))
    say("put the board in download mode:" + BOOT_DANCE)
    rom = wait_for(PID_ROM, 120)
    if not rom:
        sys.exit("no download-mode device appeared within 2 minutes")
    return rom


def espflash(port: str, elf: str) -> tuple[int, str]:
    cmd = [
        "espflash",
        "flash",
        "--chip",
        "esp32s2",
        "--port",
        port,
        "--before",
        "no-reset",
        "--after",
        "no-reset",
        "--no-stub",
        elf,
    ]
    say("flashing (no stub: slower but reliable over the S2's ROM USB, ~1 min) — don't press RST meanwhile")
    p = subprocess.run(cmd, capture_output=True, text=True)
    out = p.stdout + p.stderr
    quirk = "FlashEnd" in out  # benign with --no-stub: the image is written (see the module docstring)
    for line in out.splitlines():
        keep = ("Chip type", "Flash size", "MAC address", "App/part")
        if any(k in line for k in keep) or (not quirk and any(k in line for k in ("Error", "×", "╰"))):
            print("   " + line.strip())
    return p.returncode, out


def flash(elf: str) -> None:
    port = to_download_mode()
    time.sleep(0.5)
    code, out = espflash(port, elf)
    if code != 0 and "Failed to connect" in out:
        say("the download mode is stale (it answers once per reset) — one fresh boot dance, please:" + BOOT_DANCE)
        port = wait_for(PID_ROM, 120, must_reappear=True) or sys.exit("board did not come back")
        time.sleep(0.5)
        code, out = espflash(port, elf)
    written = code == 0 or "FlashEnd" in out
    if not written:
        sys.exit("flashing failed — see the lines above (docs/04-flash-firmware.md → troubleshooting)")
    if code != 0:
        say("image written (the ROM answered its usual harmless FlashEnd quirk, not an error)")
    say("rebooting into the new firmware (internal watchdog reset)…")
    subprocess.run(
        ["espflash", "reset", "--chip", "esp32s2", "--port", port, "--before", "no-reset", "--after", "watchdog-reset"],
        capture_output=True,
        text=True,
    )
    fw = wait_for(PID_FW, 8)
    if not fw:
        say("press RST once on the S2 Mini (not 0)")
        fw = wait_for(PID_FW, 90)
    if not fw:
        sys.exit("the firmware did not show up — press RST, then ./scripts/monitor.sh")
    verify(fw)


def verify(port: str) -> None:
    """Read the robot's first lines and print the essentials."""
    time.sleep(1.0)
    s = serial.Serial(port, 115200, timeout=0.2)
    s.write(b'{"t":"ping"}\nstatus\n')
    buf, end = b"", time.monotonic() + 3
    while time.monotonic() < end:
        buf += s.read(4096)
    s.close()
    state, pong = None, False
    for line in buf.decode(errors="replace").splitlines():
        if line.startswith('{"t":"state"'):
            with contextlib.suppress(json.JSONDecodeError):
                state = json.loads(line)
        pong |= line.startswith('{"t":"pong"')
    say(f"robot on {port}: ping {'answered' if pong else 'NOT answered'}")
    if state:
        print(
            f"   mode {state['mode']} · fault {state['fault']} · reset {state['reset']} · tick {state['infer_us']} µs"
        )
        if state["fault"] == "imu":
            print("   (fault imu = no IMU answered at boot — expected until it is wired; LED blinks fast)")
    print("   console: ./scripts/monitor.sh   (type `help`)")


def check() -> None:
    """Report what is on USB and, if it is the Lázaro firmware, that it answers."""
    devs = devices()
    if not devs:
        sys.exit("no Espressif USB device — check the cable (data, not charge-only) and use a port on the Mac itself")
    for dev, pid in devs:
        kind = {PID_FW: "Lázaro firmware", PID_ROM: "ROM download mode (ready to flash)"}.get(
            pid, f"other firmware (pid {pid:#06x})"
        )
        say(f"{dev}: {kind}")
        if pid == PID_FW:
            verify(dev)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    check() if sys.argv[1] == "--check" else flash(sys.argv[1])
