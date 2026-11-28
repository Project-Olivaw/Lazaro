# 07 · Train

> **The full, step-by-step [training guide](training/README.md)** covers training, watching
> (TensorBoard, live viewer, grids), evaluating, tuning with Optuna and debugging rewards. This
> page is the summary.

```bash
cd sim
uv run lazaro train getup                 # PPO, settings in configs/getup.toml
uv run tensorboard --logdir runs/getup    # watch it learn
uv run lazaro eval getup --write          # success rate over 200 randomised episodes
../scripts/train-all.sh                   # every skill: train → export → eval → manifest
```

On an Apple M3 with 8 parallel environments PPO runs at ≈ 4–7 k steps/s; *get up* reaches ≈ 90 %
success after 1.5 M steps (≈ 5 min) and 96 % after 6 M.

## The algorithm
**PPO** (Stable-Baselines3) with a small **tanh MLP, 2 × 64** for the policy (what the robot runs)
and a bigger value network (only used while training). Actions are absolute joint targets in
[−1, 1] (±90°) that go through the **same integer limiter as the firmware**: at most 10° per joint
and 14° for both joints together per 20 ms tick.

## The skills and their rewards (`envs/skills.py`)
| Skill | Starts | Rewarded for | Success |
|---|---|---|---|
| `getup` | 70 % lying on a side, 18 % mid-fall, 12 % standing; random joints | uprightness; standing still (+1); arm tidy while standing; − current above the budget, − brown-out, − jerky actions | flat & still for the last 1 s |
| `getup_gentle` | same | same + strong energy and impact penalties | same |
| `lie_down` | standing; command = side ±1 | progress towards lying on that side, resting there; − fast impacts | lying still, peak spin < 6 rad/s |
| `wave` | standing; command = (sin φ, cos φ, amplitude) | arm J2 tracking the wave; staying up; J1 calm | no fall, RMS error < 12° |
| `lean` | standing; command = target tilt (× 30°), changing every 1.5–3 s | tilt tracking (linear + precise term); − spin; − fall | no fall, RMS error < 8° |

### Reward lessons paid for while building this
1. **Check the reward at the start state.** `lie_down` v1 used a Gaussian on the distance to 90°:
   flat at 0°, so the policy never discovered that tipping pays and stood still for 1.5 M steps.
2. **A clipped progress term can pay for the wrong thing.** v2's progress was clipped at 1.1 —
   flipping upside down (≈ 170°) earned as much as lying on the side, and propping itself on the
   arm at 48° was a comfortable local optimum. The fix peaks exactly at the goal.
3. **Reward the end state continuously.** v2 reached the side but kept flailing; the discrete
   "lying *and* still" bonus was never found. v3 pays stillness smoothly near the goal.
4. **Termination + positive per-step reward = survival bias.** `lean` v1/v2 ended the episode on a
   fall while every step earned a positive reward, so a fall cost the whole rest of the episode
   and "stay flat" was the only safe policy — it never leaned, at any target. The physics allowed
   it (a probe found propped poses at every angle from −85° to +105°). v3 never terminates and its
   tracking term is ≤ 0 — and **still stayed flat** (8 %). Getting from flat onto the "kickstand"
   (arm pressed on the table, base on its edge) is a precise manoeuvre that random exploration
   around a flat robot does not stumble into. `lean` therefore ships **unexported**: the firmware
   answers `unavailable` and the app hides tilt mode. See [13 · Next steps](13-next-steps.md).
5. **Split what one reward cannot teach.** `lie_down` v1–v3 had to learn "tip over *and* then lie
   still" from one reward and never stopped twitching. v4 lets the policy own only the tip (the
   episode ends on arrival, potential-based shaping, a small time cost) and the firmware's
   supervisor holds the servos once it is down.

## Domain randomisation (`randomization.py`)
Masses ±15 %, COM ±3 mm, friction 0.5–1.1, servo stall torque ±25 %, gain ±35 %, deadband ±60 %,
speed ±20 %, damping ±25 %, latency 6–26 ms, IMU noise ×0.7–1.6, accel bias ±40 mg, residual gyro
bias, IMU mount error ±3°, USB port limit 0.95–1.5 A, cable resistance 0.25–0.5 Ω, a constant
cable force up to 30 mN, random pushes. `Randomizer(scale=…)` shrinks all of them together if you
want a curriculum.

## Adding a skill
1. A `Skill` subclass in `envs/skills.py` (start poses, command inputs, reward, `summary()` with
   `success`), registered in `envs/__init__.py` — **append** it (ids are positions).
2. `configs/<skill>.toml`, a success bar in `export.py`.
3. The firmware: add the name/title to `lazaro-policy/src/catalog.rs` (the
   `skill_table_matches_the_simulator` test tells you), its command inputs in `command.rs`, and its
   start/stop rules in `lazaro-core` (`commands.rs`, `supervisor.rs`).
4. `./scripts/train-all.sh <skill>`.
