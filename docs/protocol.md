# Wire protocol v1

One protocol, three transports. Every message is **one JSON object per line** (UTF-8, `\n`-terminated
on byte streams; one object per text frame on WebSocket).

| Transport | Endpoint | Used by |
|---|---|---|
| WebSocket | `ws://lazaro.local/api/v1/ws` (home Wi-Fi) or `ws://192.168.4.1/api/v1/ws` (robot's AP `Lazaro-xxxx`, password `levantate`) | the phone app, `lazaro twin --ws` |
| USB CDC | `/dev/cu.usbmodem*` (macOS), `/dev/ttyACM*` (Linux), product name `Lazaro Robot` | `lazaro hil`, `lazaro log`, `lazaro twin --port`, a terminal |
| stdin/stdout | `firmware/target/release/lazaro-sitl` | `lazaro sitl`, `lazaro sim-server` |
| WebSocket (simulated) | `ws://<your-mac>:8080/api/v1/ws` | the app against `lazaro sim-server` |

On USB, lines starting with `#` are logs and lines that are not JSON are the human console
(`help`). Pinned by `fixtures/proto_client.json` and `fixtures/proto_server.json`: the Rust
encoder (`firmware/lazaro-proto`), the Python tools (`sim/src/lazaro_sim/proto.py`) and the app
(`app/src/features/robot/logic/`) all test against them.

Units are in the names: `_ms`, `_cdeg` (centidegrees), `_q12` / arrays of Q12 (4096 = 1.0),
`‰` (permille, 1000 = 1.0).

## Robot → client

### `hello` — once per connection
```json
{"t":"hello","v":1,"name":"Lazaro","fw":"0.1.0","board":"Lolin S2 Mini (ESP32-S2)","imu":"MPU6500",
 "skills":[{"id":0,"name":"getup","title":"Get up","catalog":true}]}
```
`skills` lists every policy compiled into the firmware. `catalog:false` means it was exported but
did not pass the success bar in simulation — show it as *experimental*. `imu` is `"none"` when the
IMU did not answer at boot. `board` is `"MuJoCo SITL"` on the simulator.

### `state` — 20 Hz on WebSocket, 5 Hz on USB
```json
{"t":"state","ms":123456,"mode":"getting_up","skill":"getup","auto":true,"pitch_cdeg":-8734,
 "acc":[-4012,12,690],"gyr":[3,-1520,0],"tgt":[4500,-9000],"falls":3,"getups":2,"fails":1,
 "last_ms":1840,"best_ms":1520,"fault":"none","infer_us":412,"rssi":-57,"reset":"poweron"}
```
| Field | Meaning |
|---|---|
| `mode` | `limp` (servos free) · `waking` (powering one servo at a time) · `idle` (holding a pose) · `skill` (wave / lean / lie_down running) · `fallen` · `getting_up` · `hil` (Mac drives) · `calibrating` (keep still) · `fault` |
| `skill` | running skill name, `""` if none |
| `auto` | auto get-up enabled |
| `pitch_cdeg` | tilt in the plane of motion; + = tipped towards +x (the side the arm swings to at positive angles). ±9000 = lying on its side |
| `acc` | base-frame accelerometer, Q12 g (4096 = 1 g; upright ≈ `[0,0,4096]`) |
| `gyr` | base-frame gyro, Q12 of rad/s ÷ 8 |
| `tgt` | joint targets J1, J2 in centidegrees (0 = arm straight up) |
| `falls` / `getups` / `fails` | counters since boot or `stats_reset` |
| `last_ms` / `best_ms` | last / best get-up time (0 = none yet) |
| `fault` | `none` · `imu` · `getup_failed` (3 attempts failed → limp) · `brownout` (last reset was a brown-out: USB could not feed the servos) · `link` (HIL deadman) |
| `infer_us` | duration of the last control tick |
| `rssi` | station RSSI (dBm), 0 = not on a home network |
| `reset` | `poweron` · `brownout` · `watchdog` · `software` · `other` |

### `ack` — reply to every `cmd` with `seq` ≠ 0
```json
{"t":"ack","seq":7,"ok":true,"err":""}
{"t":"ack","seq":8,"ok":false,"err":"bad_skill"}
```
`err`: `unknown_op` · `bad_skill` (no such skill) · `unavailable` (not trained/exported, or no IMU) ·
`bad_arg` · `busy` (wrong mode: e.g. a skill while limp → send `wake` first; calibrating) · `fault`.

### `event`
```json
{"t":"event","ms":1500,"kind":"stood_up","a":1480}
```
| `kind` | `a` |
|---|---|
| `boot` | reset reason index |
| `fell` | side: +1 / −1 |
| `stood_up` | get-up time, ms |
| `getup_failed` | attempt number (1–3) |
| `skill_done` | skill id |
| `fault` | 1 imu · 2 getup_failed · 3 brownout · 4 link |
| `calibrated` | 0 gyro · 1 level · −1 rejected (robot moved / not level) |

### `sample` — every 20 ms while streaming (USB) or in HIL
```json
{"t":"sample","ms":40,"f":[4096,0,0,0,0,0,0,0,0,0,0,0,0],"tgt":[0,0],"mode":"hil"}
```
`f` is the policy observation frame (13 × Q12): base accel (3), gyro (3), last targets (2), last
action (2), command inputs (3) — exactly `lazaro_sim.obs.build_frame`.

### `pong`
```json
{"t":"pong","ms":77}
```

## Client → robot

### `cmd`
```json
{"t":"cmd","seq":1,"op":"skill","skill":"getup"}
```
`seq` 0 = fire-and-forget (no ack). One `op` per message:

| `op` | Args | Effect |
|---|---|---|
| `wake` | — | limp → power J1, then J2 400 ms later, to the upright pose → `idle` |
| `limp` | — | cut the PWM (always works, clears faults) |
| `stop` | — | stop the skill, hold the current pose |
| `skill` | `skill`, `a`, `b` | run a skill (needs `idle`/`fallen`/`skill`). `getup`, `getup_gentle`: no args. `lie_down`: `a` = side ±1. `wave`: `a` = frequency mHz (500–1500, 0 = 1000), `b` = amplitude ‰ (300–1000, 0 = 800). `lean`: `a` = target ‰ of 30° |
| `input` | `a` | live input while `lean` runs (‰). Send ≥ 2 Hz: after 1 s without input the target returns to 0 |
| `auto` | `on` | auto get-up on/off (persisted) |
| `pose` | `a`, `b` | move J1, J2 to centidegrees through the limiter (needs powered servos) |
| `calib` | `what` = `level` · `gyro` · `trim` (`j` 0/1, `a` µs ±250) · `save` · `clear` | `level`: robot flat and still for 2 s. `trim` applies at once; `save` persists |
| `wifi` | `ssid`, `pass` | join a network (saved); then use `lazaro.local` |
| `stats_reset` | — | zero the counters |
| `stream` | `on` | USB `sample` stream |
| `hil` | `on` | hardware-in-the-loop: the robot sends `sample`s, the Mac answers `act`; 250 ms without `act` → hold + `link` fault |
| `bootloader` | — | reboot into the ROM USB downloader (flashing) |

### `act` — HIL only
```json
{"t":"act","a":[1234,-4096],"c":[0,0,2048]}
```
Action (Q12, 2 joints) and command inputs (Q12, 3). The robot runs them through the same limiter
the policies were trained with.

### `ping`
```json
{"t":"ping"}
```

## Simulator only (`lazaro sim-server`)
```json
{"t":"simctl","op":"push","a":1}
{"t":"simctl","op":"reset"}
```
Knock the simulated robot over towards ±x, or stand it back up.
