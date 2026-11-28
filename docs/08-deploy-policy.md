# 08 · Deploy a policy

```bash
cd sim
uv run lazaro export getup                    # quantise → policies/getup.json + firmware module + fixture
uv run lazaro eval getup --quantized --write  # the integer version in simulation
uv run lazaro export --manifest-only          # catalogue flags from the metrics
cd .. && ./scripts/flash.sh                   # the policy is compiled into the firmware
```

## Why integers
The ESP32-S2 has no FPU. Soft-float would work, but integers are faster, deterministic and —
crucially — **testable bit-for-bit**. The exporter (`quant.py`) stores each layer's weights as
`i16` with a power-of-two scale, biases as `i32`, activations in Q12 (4096 = 1.0), accumulates in
`i64` and uses a 257-entry `tanh` table with linear interpolation. The Rust engine
(`lazaro-policy/src/mlp.rs`) must reproduce the Python reference **exactly**
(`fixtures/policy_<skill>.json`, test `exported_policies_match_python_bit_exact`). The quantised
*get up* differs from the float network by at most 0.0009 and succeeds 93.5 % vs. 93 % (as-built). One
tick (observation + network + limiter) is ≈ 5 k multiply-adds: well under a millisecond.

## First contact: hardware-in-the-loop
Before the robot runs a policy alone, run it **on the Mac**, with the robot only sensing and moving:

```bash
uv run lazaro hil getup --seconds 20            # float policy
uv run lazaro hil getup --quantized --seconds 20
```
The robot streams its observation frame at 50 Hz, the Mac answers with actions, the robot applies
them through its own limiter. Ctrl-C stops; 250 ms without an action and the robot holds its pose
(deadman). If HIL works and the on-device run does not, the problem is in the export; if HIL does
not work, it is the sim-to-real gap ([11](11-sysid-and-tuning.md)).

## On the robot
```text
wake            → idle
getup           → mode getting_up … event stood_up (a = ms)
auto on         → knock it over: fell → (0.8 s still) → getting_up → stood_up
```
Safety built into the core (tests in `lazaro-core/tests/safety.rs` — never weaken them): boots
limp; staggered wake; per-tick motion limit; a get-up attempt times out after 6 s and three failed
attempts in a row go limp with fault `getup_failed` (stalled MG90S overheat); a lost IMU goes limp;
`limp` always works.
