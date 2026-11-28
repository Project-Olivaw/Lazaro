# 02 · Train your first policy: *get up*

Time: ≈ 15–30 min on a laptop for a good policy. From the repo root:

```bash
cd sim
uv sync                                   # once
uv run lazaro check-model                 # sanity: masses, COM, torque budget from params.toml
```

## 1. Look at the robot before training
```bash
uv run mjpython -m lazaro_sim.cli view getup   # macOS (Linux: uv run lazaro view getup)
```
Without a trained policy this errors — fine; skip ahead. With one, a viewer opens and plays it on
freshly randomised robots. (Double-click a body and Ctrl+drag to push it.)

## 2. The config
[`sim/configs/getup.toml`](../../sim/configs/getup.toml):
```toml
skill = "getup"
total_timesteps = 6_000_000   # 1.5 M already gives ~85 %; 6 M ≈ 96 %
n_envs = 8                    # parallel robots (one CPU core each)
n_steps = 512                 # steps per robot per update → 4096 samples per PPO update
batch_size = 2048
n_epochs = 8
learning_rate = 3e-4
gamma = 0.99                  # horizon ≈ 100 steps = 2 s
gae_lambda = 0.95
clip_range = 0.2
ent_coef = 0.0
log_std_init = -0.7           # initial exploration noise (σ ≈ 0.5 of the action range)
net_arch = [64, 64]           # do not change: the firmware runs 2 × 64 tanh
randomize = 1.0               # full domain randomisation
seed = 1
eval_freq = 250_000           # optional: evaluate + video every N steps (default 250 k)
eval_episodes = 20
```

## 3. Train
```bash
uv run lazaro train getup
```
It prints a table every update (`rollout/ep_rew_mean` should climb from ≈ 150 to > 400). The run
directory is `sim/runs/getup/<date-time>/` (see [03](03-watch-it-learn.md) for what is inside).

## 4. Watch it (second and third terminal)
```bash
uv run tensorboard --logdir runs/getup                 # numbers
uv run mjpython -m lazaro_sim.cli watch getup          # the robot, swapping to each new checkpoint
```

## 5. Evaluate when it is done
```bash
uv run lazaro eval getup --episodes 200 --write        # float policy → policies/metrics/getup.json
uv run lazaro progress getup                           # every checkpoint → success-vs-steps plot
uv run lazaro diagnose getup                           # the failures, one by one
```
What this repo got (original geometry, seed 1): ![success vs steps](../images/success-vs-steps-getup.png)

| steps | 0.5 M | 1 M | 1.5 M | 3 M | 6 M (final) |
|---|---|---|---|---|---|
| success (40 robots) | 28 % | 65 % | 88 % | 78 % | 90 % |

(Measured on the as-built CAD geometry; on the geometry it was trained for, the final policy reaches
96.5 % over 200 robots. Note the dip at 3 M: success is noisy between checkpoints — evaluate more
than one, and keep `best.zip`.)

## 6. Ship it
```bash
uv run lazaro export getup                 # integer policy + firmware module + golden fixture
uv run lazaro eval getup --quantized --write
uv run lazaro sitl getup                   # the firmware's own code in MuJoCo
uv run lazaro export --manifest-only       # catalogue flag from the metrics
cd .. && ./scripts/flash.sh
```

## Fine-tuning instead of starting over
When `params.toml` changes (new CAD, weighed parts), start from the old weights:
```bash
uv run lazaro train getup --init runs/getup/<old-run>/final.zip --timesteps 2500000
```
This took the as-built robot from 90 % to 93.5 % in 2.5 M steps — and showed that the new geometry
settles past 110° when it falls, where the old policy had never been ([06](06-reward-debugging.md)).
