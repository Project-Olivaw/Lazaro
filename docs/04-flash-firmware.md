# 04 · Flash the firmware

```bash
./scripts/flash.sh     # build + flash + reboot + check that the robot answers
./scripts/check.sh     # is it connected and answering? (no flashing)
./scripts/monitor.sh   # the console: logs (# …), JSON telemetry, and a command line
```

## How the S2 Mini shows up on USB
The S2 Mini has **no USB-serial chip**: the ESP32-S2 itself is the USB device, so what your
computer sees depends on what the chip is running.

| `system_profiler SPUSBHostDataType` shows | Meaning | What `flash.sh` does |
|---|---|---|
| **Project Olivaw**, `303a:3001`, `/dev/cu.usbmodemlazaro_xxxxxx1` | Lázaro firmware running | everything automatic: the *1200-baud touch* reboots it into download mode |
| **Espressif**, `303a:0002`, `/dev/cu.usbmodem01` | ROM download mode | flashes straight away |
| another `303a:…` | some other firmware (MicroPython, Arduino, factory test…) | asks for one boot dance |
| nothing at all (LED may still glow!) | charge-only cable, a hub, or firmware without USB | asks for one boot dance; see below |

**A glowing LED only proves power**, not data: a charge-only cable powers the board and the Mac
still sees nothing.

## The first flash (once per board): the boot dance
1. Plug the S2 Mini **directly into the Mac** with a cable you know carries data.
2. **Hold the button `0`** → **tap `RST`** → **release `0`**. The Mac now sees *Espressif* `303a:0002`.
3. `./scripts/flash.sh` (start it before or after the dance — it waits up to 2 minutes).

macOS asks once whether to allow the accessory (*System Settings → Privacy & Security → Allow
accessories to connect*): allow it.

## Every flash after that: no buttons
While the Lázaro firmware runs, `flash.sh`:
1. builds `firmware/lazaro-fw`;
2. opens the robot's port at **1200 baud and drops DTR** — the firmware sees this "touch" and
   reboots into the ROM download mode (`303a:0002`);
3. flashes with `espflash … --no-stub` (≈ 1 min for the 770 KB image);
4. reboots the chip with an **internal watchdog reset** (`espflash reset --after watchdog-reset`);
5. waits for `303a:3001`, sends a ping and `status`, and prints mode / fault / reset reason.

```text
==> Lázaro firmware running on /dev/cu.usbmodemlazaro_ff0c1a1: sending the 1200-baud touch
==> flashing (no stub: slower but reliable over the S2's ROM USB, ~1 min)
   Chip type:         esp32s2 (revision v0.0)
   Flash size:        4MB
   MAC address:       70:04:1d:ff:0c:1a
   App/part. size:    771,472/4,128,768 bytes, 18.69%
==> rebooting into the new firmware (internal watchdog reset)…
==> robot on /dev/cu.usbmodemlazaro_ff0c1a1: answered ping ✓
   mode limp · fault imu · reset software · tick 257 µs
```
(The real output of the first bench bring-up, 2026-11-29. `fault imu` = no IMU wired yet.)

## Why the script does it this way (lessons from the first bring-up)
| Symptom | Cause | What the script does |
|---|---|---|
| `Timeout while running MemData command` | espflash's flasher *stub* does not upload reliably over the S2's ROM USB | always `--no-stub` |
| `Failed to connect to the device` although the port is listed | after a failed command the ROM keeps enumerating but stops answering; each reset allows one command | one espflash command per download-mode session; if the ROM is stale it asks for one fresh boot dance and retries once |
| `Error while running FlashEnd command · Other (0x1)` at the very end | a ROM quirk with `--no-stub`; the image *is* written (seen on both S2 revisions, v0.0 and v1.0) | treated as success (printed as a note, not an error), then the watchdog reset |
| robot does not reappear after flashing | it stayed in the ROM | the script asks you to press **RST** once and waits |

`scripts/flash_s2.py` holds the logic (it uses USB vendor/product IDs, not port names); run it
with `uv run --project sim python scripts/flash_s2.py <elf>`.

**Don't press RST while it flashes** — only when the script says `press RST once`. A press
mid-write leaves a half-written image (harmless: boot dance and flash again). After a manual RST the
status says `reset poweron`; after the script's own reboot it says `reset software`.

## What you should see
`./scripts/monitor.sh` (or `./scripts/check.sh` for a one-shot test):
```text
# 120 INFO lazaro 0.1.0 on Lolin S2 Mini (ESP32-S2), reset: PowerOn
# 180 INFO imu: MPU6500 at 0x68            (or: imu: not found … — fine before step 1 of docs/03)
# 300 INFO wifi: AP 'Lazaro-1a2b' (password 'levantate') at 192.168.4.1
{"t":"hello","v":1,"name":"Lazaro",…,"skills":[…]}
{"t":"state","ms":2200,"mode":"limp",…}
```
For its first 2 s the robot measures the gyro bias (mode `calibrating`) — **keep it still while it
boots**.

### The LED, and a 10-second connection test
| LED (GPIO15, blue) | Mode |
|---|---|
| blip every 2 s | limp |
| 1 Hz | waking / idle |
| solid | running a skill / getting up / HIL |
| 2 Hz | fallen |
| 4 Hz | calibrating |
| **8 Hz** | **fault** — e.g. no IMU answered at boot |

Type `wake` in the console → the LED goes to 1 Hz; `limp` → a blip every 2 s. If the LED follows
your commands, the Mac ↔ robot link works both ways.

## The console
Type `help`. Every human command is translated into the same JSON the app sends
([protocol](protocol.md)), so the console, the app and the Mac tools exercise one code path.

| Command | Does |
|---|---|
| `status` | one `state` line |
| `wake` / `limp` / `stop` | power the servos (staggered) / cut them / hold the pose |
| `pose <j1> <j2>` | joint targets in centidegrees, e.g. `pose 4500 -3000` |
| `getup`, `gentle`, `lie 1`, `wave 1000 800`, `lean 500` | skills (need the IMU) |
| `auto on\|off` | auto get-up |
| `level`, `trim <0\|1> <µs>`, `save` | calibration ([05](05-calibrate.md)) |
| `wifi <ssid> <password>` | join your network → `lazaro.local` |
| `stream on` | 50 Hz `sample` lines (what the Mac tools read) |
| `bootloader` | reboot into the ROM downloader |

**Bench mode:** if no IMU answered at boot, `wake`, `pose` and `stop` still work (fall detection
off) so you can test the servos before the IMU is wired; skills answer `busy`. An IMU that was
present at boot and then disappears is still a fault (the robot goes limp).
