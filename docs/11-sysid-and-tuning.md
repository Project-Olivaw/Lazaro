# 11 · System identification & tuning

The simulator is only as good as `params.toml`. Three cheap measurements close most of the gap:

## 1. Masses (a kitchen scale, 0.1 g)
Update `[base] mass_g` (plate + electronics + wires + capacitor, **without** servo 1), `[link1]
mass_g` (bracket + servo 2 + horn + screws), `[beam] mass_g` (arm + horn). Then:
```bash
cd sim && uv run lazaro check-model && uv run lazaro codegen
```

## 2. Servo latency and speed (the IMU on the arm)
Tape the IMU breakout to the **arm** (chip Y axis along J2's shaft), keep the wires slack, hold the
base down, then:
```bash
uv run lazaro log --step-test --out steps.npz   # J2 steps ±40°, logged at 50 Hz
uv run lazaro sysid steps.npz
```
It reports the command-to-motion latency and the arm's peak speed and compares them with the
simulator's ranges. Outside the range? Edit `[control] latency_ms` / `[servo] no_load_speed_dps`.
Put the IMU back and `level` again afterwards.

## 3. A real fall
`stream on` + `uv run lazaro log --seconds 10 --out fall.npz` while you knock it over by hand.
Compare the peak gyro and the settle time with `uv run lazaro render getup`'s episodes. (A small
plot script is a good first contribution.)

## Then re-train
```bash
../scripts/train-all.sh getup     # or all skills
```
If it works in simulation but not on the robot, widen the randomisation of what you could not
measure (`randomization.py`), re-train, and try HIL first ([08](08-deploy-policy.md)).
