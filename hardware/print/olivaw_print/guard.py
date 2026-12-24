"""Olivaw makerkit file: change it in olivaw-makerkit/kit/print, then `kit apply`.

Runs one heavy command under a memory cap: guard.py <max GB> <max seconds> <command ...>

One at a time (a lock file), waits for free memory before it starts, and stops the command when it goes over its
cap or when the computer has less than 20 % free. macOS only. A 16 GB Mac has restarted three times without it.
"""
import atexit
import fcntl
import os
import signal
import subprocess
import sys
import tempfile
import time

cap, limit, cmd = float(sys.argv[1]), float(sys.argv[2]), sys.argv[3:]


def free():
    return int(subprocess.run(["sysctl", "-n", "kern.memorystatus_level"], capture_output=True, text=True).stdout or 50)


def used(root):
    rows = [list(map(int, r.split())) for r in subprocess.run(["ps", "-axo", "pid=,ppid=,rss="], capture_output=True, text=True).stdout.splitlines()]
    tree, grew = {root}, True
    while grew:
        more = {p for p, q, _ in rows if q in tree} - tree; tree |= more; grew = bool(more)
    return sum(r for p, _, r in rows if p in tree) / 1e6


lock = open(os.path.join(tempfile.gettempdir(), "armour-guard.lock"), "w")
try:
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    print("[guard] another heavy job is running; waiting for it", flush=True); fcntl.flock(lock, fcntl.LOCK_EX)
t = time.time()
while free() < 33:
    if time.time() - t > 240:
        sys.exit("[guard] not started: only %d %% of the memory is free" % free())
    time.sleep(4)
try:
    p = subprocess.Popen(cmd, start_new_session=True, env={**os.environ, "OLIVAW_GUARD": "1"})
except FileNotFoundError:
    sys.exit("[guard] not started: %s is not installed" % cmd[0])
signal.signal(signal.SIGTERM, lambda *_: sys.exit(1)); atexit.register(lambda: p.poll() is None and os.killpg(p.pid, signal.SIGKILL))   # stopped by hand: take the command along
t = time.time(); peak, low, why = 0.0, 100, None
while p.poll() is None:
    m, f = used(p.pid), free(); peak, low = max(peak, m), min(low, f)
    why = "over its cap" if m > cap else "computer short of memory" if f < 20 else "out of time" if time.time() - t > limit else None
    if why:
        os.killpg(p.pid, signal.SIGKILL); p.wait(); break
    time.sleep(.4)
print("[guard] %s, %.0f s, peak %.1f GB, lowest free %d %%" % (why or "done", time.time() - t, peak, low), flush=True)
sys.exit(1 if why else p.returncode)
