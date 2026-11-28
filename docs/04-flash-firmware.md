# 04 · Flash the firmware

```bash
./scripts/flash.sh       # builds firmware/lazaro-fw and flashes it
./scripts/monitor.sh     # the console: logs (# …), JSON telemetry, and a command line
```

## The first time: the boot dance
The S2 Mini has no USB-serial chip; the ESP32-S2 itself is the USB device. To be flashed it must
be in its ROM download mode:

1. hold the button labelled **0** (BOOT),
2. tap **RST**,
3. release **0**,
4. run `./scripts/flash.sh` (it waits up to 60 s for the port).

After that, no buttons: the script sends a *1200-baud touch* to the running firmware, which reboots
into the downloader by itself. If the robot does not start after flashing, press **RST** once.

## What you should see
```text
# 120 INFO lazaro 0.1.0 on Lolin S2 Mini (ESP32-S2), reset: PowerOn
# 180 INFO imu: MPU6500 at 0x68
# 300 INFO wifi: AP 'Lazaro-1a2b' (password 'levantate') at 192.168.4.1
{"t":"hello","v":1,"name":"Lazaro",…,"skills":[{"id":0,"name":"getup","title":"Get up","catalog":true}]}
{"t":"state","ms":2200,"mode":"limp",…}
```
For its first 2 s the robot measures the gyro bias (mode `calibrating`, LED fast blink) — **keep it
still on the table while it boots**.

## The console
Type `help`. Every human command is translated into the same JSON the app sends
([protocol](protocol.md)), so the console, the app and the Mac tools exercise one code path.

| Command | Does |
|---|---|
| `status` | one `state` line |
| `wake` / `limp` / `stop` | power the servos (staggered) / cut them / hold the pose |
| `pose <j1> <j2>` | joint targets in centidegrees, e.g. `pose 4500 -3000` |
| `getup`, `gentle`, `lie 1`, `wave 1000 800`, `lean 500` | skills |
| `auto on\|off` | auto get-up |
| `level`, `trim <0\|1> <µs>`, `save` | calibration ([05](05-calibrate.md)) |
| `wifi <ssid> <password>` | join your network → `lazaro.local` |
| `stream on` | 50 Hz `sample` lines (what the Mac tools read) |
| `bootloader` | reboot into the ROM downloader |

The status LED: blip every 2 s = limp · 1 Hz = idle · solid = running a skill · 2 Hz = fallen ·
4 Hz = calibrating · 8 Hz = fault.
