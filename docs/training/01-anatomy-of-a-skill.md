# 01 · Anatomy of a skill

A skill is five decisions. Get one wrong and PPO will optimise exactly the wrong thing, fast.
All of them live in [`sim/src/lazaro_sim/envs/skills.py`](../../sim/src/lazaro_sim/envs/skills.py)
(one class per skill) and the shared env [`envs/base.py`](../../sim/src/lazaro_sim/envs/base.py).

## 1. What the robot observes (fixed for every skill)
The robot can only measure its IMU and remember what it commanded — MG90S servos report nothing.
So one observation **frame** (13 numbers, Q12) is:

| | values | why |
|---|---|---|
| accelerometer, base frame | 3 | gravity direction = how it is lying; impacts |
| gyro, base frame | 3 | how fast it is tipping |
| last joint targets | 2 | its only idea of where its joints are |
| last action | 2 | what it just asked for |
| command inputs | 3 | the skill's parameters (wave phase, lean target, lie side) |

The policy sees the **last 3 frames** (39 numbers): enough to infer velocities and the servo lag.
This is built bit-for-bit like the firmware builds it (`obs.py` ↔ `lazaro-policy/src/obs.rs`), from
raw sensor counts that went through the IMU model (noise, bias, low-pass, mount error).
**Never add simulator truth to the observation** (joint angles, true tilt): the robot cannot see it.

## 2. What it can do (fixed)
Two numbers in [−1, 1] = absolute joint targets (±90°), passed through the **same integer limiter as
the firmware**: ≤ 10° per joint and ≤ 14° for both together per 20 ms tick. The limiter is why the
policies never brown out the USB port: they were trained inside it.

## 3. Where episodes start (`begin`)
The distribution of start states *is* the curriculum. *Get up* starts 70 % lying on a side, 18 %
mid-fall, 12 % standing (so it also learns to *stay* up). `lean` v2 added starts already tipped,
because a policy that only ever starts flat never visits the states it needs.

## 4. The reward (`reward`)
Uses **simulator truth** (tilt, joint angles, current) — allowed, because only training sees it.
Good rewards here share a pattern:
- a **dense progress term** that has a gradient *from the start state* ([06](06-reward-debugging.md) bug 1);
- a **bonus at the goal**, peaked exactly there (bug 2);
- costs for what breaks hardware: current above the USB budget, brown-out, jerky actions, impacts.

## 5. Success (`summary`)
A boolean per episode, defined *before* training, never tuned: *get up* = flat on its base and still
for the last 1 s. Each skill has a bar (`export.py`: getup 95 %, getup_gentle 90 %, wave 85 %,
lie_down 85 %, lean 80 %). A skill ships in the default catalogue only if the float **and** the
integer policy clear it in randomised simulation.

## And the robot changes every episode
Domain randomisation (`randomization.py`) gives every episode a different robot: masses ±15 %,
friction 0.5–1.1, servo strength ±25 %, latency 6–26 ms, IMU noise/bias/mount error, USB port
limit, a cable tugging the base. The policy has to work on all of them — that is what makes it
transfer to the one real robot you build.
