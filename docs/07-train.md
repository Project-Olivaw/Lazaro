# 07 · Train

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

A lesson paid for during development: `lie_down` first used a Gaussian on the distance to 90°. At
0° that reward is flat, so the policy never discovered that tipping pays and stood still forever.
A linear progress term fixed it. **Look at your reward at the start state.**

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
