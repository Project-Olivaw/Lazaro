# 00 · Overview

Lázaro is a base plate (the "foot", with the electronics), servo **J1**, a bracket, servo **J2**
and a 110 mm **arm**. Both servo shafts are parallel, so it moves in one plane. It is stable on
its base; knock it over and it lies on the edge of the plate. To get up it plants the arm on the
table and levers itself back onto the base. Nobody programmed that motion — a policy learned it in
simulation.

```text
      arm (beam, 110 mm)
        ║
        ║ ← J2 (MG90S)
      ┌─╨─┐ bracket (link 1, 40 mm)
      └─╥─┘
        ║ ← J1 (MG90S), shaft 30 mm above the table
  ┌─────╨─────┐ base: S2 Mini + IMU + capacitor
  └───────────┘ 50 mm (falls this way) × 70 mm
```

## The order that saves you time
1. **Simulate first** (no parts needed): `./scripts/setup.sh && ./scripts/verify.sh`, then
   [06 · Simulate](06-simulate.md). You will see the policy work before you solder anything.
2. **Bench bring-up** with loose parts ([03](03-wiring-bench.md) → [04](04-flash-firmware.md) →
   [05](05-calibrate.md)): IMU first, then one servo, then the second. Everything from USB.
3. **CAD and print** ([10](10-print-and-assemble.md)) while you test on the bench.
4. **Weigh the printed parts → update `hardware/params.toml` → re-train** ([07](07-train.md),
   [11](11-sysid-and-tuning.md)). The simulator now describes *your* robot.
5. **Hardware-in-the-loop, then on-device** ([08](08-deploy-policy.md)): run the policy on the Mac
   first, then let the robot run it alone.
6. **The app** ([09](09-phone-app.md)) — you can build it any time against the simulator.

## Where the truth lives
| Question | File |
|---|---|
| Dimensions, masses, servo/IMU/power numbers, pins | `hardware/params.toml` |
| What the robot observes and how actions are limited | `sim/src/lazaro_sim/obs.py`, `limits.py` (mirrored in `firmware/lazaro-policy`) |
| What each skill is rewarded for | `sim/src/lazaro_sim/envs/skills.py` · [training guide](training/README.md) |
| What the robot decides (modes, fall detection, auto get-up, safety) | `firmware/lazaro-core/src/supervisor.rs` |
| The wire protocol | [`protocol.md`](protocol.md) |
| Which skills ship and how well they did | `policies/manifest.toml`, `policies/metrics/` |
