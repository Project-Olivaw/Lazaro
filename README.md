# Lázaro — the robot that taught itself to stand up

> *«Lázaro, levántate y anda.»* Two micro servos, an IMU and an ESP32-S2. No hand-written moves:
> every behaviour is a neural network trained by **reinforcement learning in MuJoCo**, then
> squeezed into **integer maths** so it runs on a chip without a floating-point unit.

![Lázaro getting up in simulation](docs/images/sim-getup.gif)

**[Español](README.es.md)** · Part of Project Olivaw · MIT licence

## What it does
- **Gets up by itself.** Knock it over and it detects the fall, waits until it is still, and levers
  itself back onto its base with the arm. In simulation the firmware's own code does this in
  **0.7 s median, 95 % of the time on the first try** (see [results](#results)).
- **A catalogue of learned skills** (each a separate policy): get up, gentle get up, lie down, wave
  and lean (balancing on the edge of its base: tilt your phone and it leans with you).
- **Phone app** (Expo, iOS/Android): live 2-D twin, skill buttons, tilt mode, a get-up stopwatch,
  stats, Wi-Fi and calibration. Works against the real robot or the simulator.
- **Runs from your computer's USB port** — no battery for the bench build. The current budget of a
  USB port is modelled in the simulator, so the policies learn not to brown it out.

## How it works
```text
 hardware/params.toml ──► MuJoCo model + MG90S / MPU-6500 / USB-power models ──► PPO (Stable-Baselines3)
        │                                                                              │
        │                                                     quantise to i16 + tanh LUT (bit-exact)
        ▼                                                                              ▼
 firmware constants ──► lazaro-core (Rust, no_std): supervisor · fall detection · auto get-up · integer MLP
                                    │                       │
                         ESP32-S2 (lazaro-fw)       lazaro-sitl ◄─► MuJoCo   (the same code, tested in sim)
                                    │
                    Wi-Fi WebSocket ─┴─ USB JSON lines ──► phone app · Mac tools (HIL, twin, logging)
```
The robot only observes what it can actually measure — accelerometer, gyro, and the targets it
sent last (hobby servos have no position feedback). Everything the simulator and the firmware
share is either generated from one file or pinned by **golden fixtures** both sides test against.

## Build it — the guide
| Step | |
|---|---|
| [00 · Overview](docs/00-overview.md) | what you are building and in which order |
| [01 · Bill of materials](docs/01-bom.md) | ≈ 25 USD of parts |
| [02 · Tools setup](docs/02-tools-setup.md) | Rust + Xtensa toolchain, uv, pnpm |
| [03 · Wiring on the bench](docs/03-wiring-bench.md) | before printing anything — with diagrams |
| [04 · Flash the firmware](docs/04-flash-firmware.md) | the S2 Mini boot dance |
| [05 · Calibrate](docs/05-calibrate.md) | IMU level, servo trims |
| [06 · Simulate](docs/06-simulate.md) | the robot in MuJoCo, firmware-in-the-loop |
| [07 · Train](docs/07-train.md) | PPO, rewards, domain randomisation — **full [training guide](docs/training/README.md)**: train, watch (TensorBoard, live viewer, grids), evaluate, tune (Optuna), debug rewards |
| [08 · Deploy a policy](docs/08-deploy-policy.md) | quantise → firmware, and hardware-in-the-loop first |
| [09 · Phone app](docs/09-phone-app.md) | build it, connect, tilt mode |
| [10 · Print and assemble](docs/10-print-and-assemble.md) | CAD prompt for Fusion, printing, assembly |
| [11 · System identification & tuning](docs/11-sysid-and-tuning.md) | make the sim match *your* robot |
| [12 · Troubleshooting](docs/12-troubleshooting.md) | brown-outs, IMU not found, it won't get up |
| [13 · Next steps](docs/13-next-steps.md) | battery, Isaac Lab / MJX on a GPU, new skills |
| [Protocol](docs/protocol.md) · [Shot list](docs/shot-list.md) | the wire protocol · photos/video to take |

## Watch it learn
Rows are checkpoints of one training run (0.5 M steps → final), columns the same five randomised
robots — `uv run lazaro grid getup --progress`. More in the [training guide](docs/training/README.md).

![learning to get up](docs/images/progress-getup.gif)

## Quick start (no hardware)
```bash
./scripts/setup.sh                      # toolchains + dependencies
./scripts/verify.sh                     # every test: sim, firmware, app (no hardware needed)
cd sim
uv run lazaro eval getup --quantized    # the integer policy in randomised simulation
uv run lazaro sitl getup                # the firmware's own code, knocked over 60 times
uv run lazaro sim-server                # a simulated robot for the phone app: ws://<mac>:8080/api/v1/ws
```
With hardware: wire it ([03](docs/03-wiring-bench.md)), `./scripts/flash.sh`, `./scripts/monitor.sh`, type `help`.

## Repository
```text
hardware/   params.toml (the single source of truth) · BOM · wiring diagrams + schematic · CAD prompt · STL
sim/        Python (uv): MuJoCo model, envs, training, export, SITL, sim-server, HIL, twin, sysid
firmware/   Rust: lazaro-{params,policy,proto,imu,net,core,sitl} (host-tested) + lazaro-{board,fw} (ESP32-S2)
app/        Expo SDK 58 phone app
policies/   exported policies (JSON), metrics, manifest (the default catalogue)
fixtures/   golden files shared by Python, Rust and TypeScript
docs/       this guide
```

## Results
Measured in randomised simulation (masses ±15 %, friction 0.5–1.1, servo strength ±25 %, latency
6–26 ms, IMU noise/bias/mount error, a USB cable tugging the base). Regenerate with
`./scripts/train-all.sh`; the numbers live in [`policies/metrics/`](policies/metrics) and
[`policies/manifest.toml`](policies/manifest.toml).

| Skill | Float policy | Integer policy (robot) | Firmware-in-the-loop | Notes |
|---|---|---|---|---|
| Get up | 96.5 % · 0.72 s median | 96.0 % | 95.5 % auto get-up · 0.72 s median | 200 / 200 / 44 episodes, 0 brown-outs |

Other skills: see the manifest — a skill only enters the default catalogue when both its float and
integer versions clear its success bar. **Nothing has run on a real robot yet**: the bench
bring-up is the next step ([03](docs/03-wiring-bench.md) → [05](docs/05-calibrate.md) →
[08](docs/08-deploy-policy.md)).

## Credits
Inspired by a reel of a 2-servo robot teaching itself to stand (ESP32-C3 + MG90S + MPU6050).
This is an independent, open re-implementation on a Lolin S2 Mini, with its own simulator,
firmware and app. Pieces of the firmware plumbing come from Project Olivaw's `sesame-fw`.
