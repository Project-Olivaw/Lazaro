# 06 · Simulate

Everything here runs on a laptop CPU. From `sim/`:

```bash
uv run lazaro check-model                 # masses, COM, stability margin, torque budget
uv run lazaro eval getup --quantized      # 200 randomised episodes with the integer policy
uv run lazaro render getup                # docs/images/sim-getup.gif
uv run mjpython -m lazaro_sim.cli view getup   # interactive 3-D viewer (macOS needs mjpython)
```

## What is simulated (and why)
| Model | File | Why it matters |
|---|---|---|
| Rigid bodies from `params.toml` (boxes, masses, inertias) | `model.py` | the policy learns *this* robot |
| MG90S: internal P-controller, deadband, torque–speed curve, back-EMF | `servo.py` | hobby servos are not ideal position sources |
| Command latency 6–26 ms | `sim.py` | the PWM frame, the servo's own loop |
| MPU-6500: 41 Hz low-pass, noise, bias, quantisation, saturation, 100 Hz sampling, mount error | `sensors.py` | the policy sees raw-like counts, not ground truth |
| USB supply: cable resistance, port limit, capacitor hold-up, brown-out | `power.py` | the bench build is USB-powered |
| Domain randomisation of all of the above + friction + a cable tugging the base | `randomization.py` | so it transfers to a robot we only know approximately |

The observation is built **bit-for-bit** like the firmware builds it (`obs.py` ↔
`lazaro-policy/src/obs.rs`, pinned by `fixtures/obs.json`): accelerometer, gyro, last targets,
last action and three command inputs, for the last 3 ticks. No joint positions: the robot cannot
measure them.

## Firmware-in-the-loop (SITL)
```bash
uv run lazaro sitl getup --episodes 60
```
This runs **the Rust firmware core** (`firmware/lazaro-sitl` wraps `lazaro-core`, built
automatically) against MuJoCo: MuJoCo sends raw IMU counts, the core decides and returns servo
targets, exactly as on the chip. Each episode boots the robot (gyro calibration, staggered wake),
flicks it over, and checks that it detects the fall and gets up by itself — the supervisor, the
limiter and the integer policy together. Result on the shipped policy and the as-built geometry:
93 % of 44 knock-overs, median 0.68 s, no faults (95.5 % on the pre-CAD geometry).

## A simulated robot for the app
```bash
uv run lazaro sim-server            # ws://<this-mac>:8080/api/v1/ws
```
The same SITL core, in real time, behind the robot's WebSocket API. The app (or any WebSocket
client) cannot tell the difference — except it gets *Knock left / Knock right / Reset* buttons.
