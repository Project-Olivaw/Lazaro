# 05 · Tune with Optuna

PPO has a dozen settings and every reward has weights. Instead of guessing, let
[Optuna](https://optuna.org) search them.

```bash
cd sim
uv run lazaro tune getup_gentle --trials 20 --timesteps 1500000    # hours on a laptop; leave it running
uv run optuna-dashboard sqlite:///runs/optuna.db                    # http://127.0.0.1:8080
uv run lazaro train getup_gentle --config configs/getup_gentle.tuned.toml   # train the winner for real
```

## What a trial is
1. Optuna's TPE sampler proposes a configuration (below).
2. A short PPO run trains with it (`--timesteps`, default 1.5 M) into
   `runs/<skill>/tune/trial-NNN/` — a normal run: TensorBoard, checkpoints, `best.zip`.
3. Every `--eval-freq` steps (250 k) the deterministic policy is evaluated on 20 fresh randomised
   robots and that **success rate is reported to Optuna**.
4. The **median pruner** stops the trial if it is worse than the median of earlier trials at the
   same step (after 3 warm-up trials) — the budget goes to promising settings.
5. The trial's value = its best eval success. Higher is better.

## The search space (`sim/src/lazaro_sim/tune.py`)
| Parameter | Range |
|---|---|
| learning rate | 5e-5 … 1e-3 (log) |
| `n_steps` / `batch_size` / `n_epochs` | {256, 512, 1024} / {1024, 2048, 4096} / 4 … 12 |
| γ / GAE λ / clip | {0.98, 0.99, 0.995} / 0.9 … 0.99 / 0.1 … 0.3 |
| entropy bonus / initial noise (`log_std_init`) | 1e-5 … 1e-2 (log) / −1.2 … 0 |
| **reward weights** — the skill's `TUNABLES` | e.g. get up: `energy_w` 0 … 0.3, `smooth_w` 0 … 0.2, `impact_w` 0 … 0.1, `stand_bonus` 0.5 … 2 |

Deliberately **not** searched: the network (the firmware runs 2 × 64), the observation and action
contract, and the success definition — the objective must measure the same thing whatever the
trial does, or Optuna will happily "improve" the metric instead of the robot.

To expose a new reward weight: make it a class attribute of the skill, use it in `reward()`, and
list it in `TUNABLES = {"name": (low, high)}`. Trials pass values as `overrides`; a normal run can
too (`overrides = { energy_w = 0.1 }` in a config).

## The dashboard
`optuna-dashboard` shows the optimisation history, each trial's intermediate values (the pruning
decisions), parameter importances and slice / contour plots — the "which knob mattered" picture.
The best trial is also written to `configs/<skill>.tuned.toml` with a header saying how good it
was and after how many steps.

## Worked example: `getup_gentle` on the as-built robot
```bash
uv run lazaro tune getup_gentle --trials 8 --timesteps 1000000 --init runs/getup_gentle/<run>/final.zip
```
| Trial | eval success (20 robots) | `energy_w` | `smooth_w` | notes |
|---|---|---|---|---|
| 0 | 0.90 | **0.022** | 0.054 | Optuna's "best" — but it switched the gentleness off |
| 1 | 0.85 | 0.225 | 0.134 | |
| 2 | 0.80 | 0.272 | 0.036 | |
| 3 | 0.90 | 0.284 | 0.170 | 200 robots: 86.5 % |
| 4 | 0.90 | 0.233 | 0.177 | 200 robots: 90.5 % |
| 5 | 0.90 | 0.228 | 0.001 | |
| 6 | 0.90 | 0.239 | 0.195 | **200 robots: 91.0 % → shipped** |
| 7 | pruned at 250 k | 0.108 | 0.013 | stopped early by the median pruner |

Two lessons:
1. **Optuna optimises what you measure.** `getup_gentle`'s success is the same as `getup`'s
   (standing still at the end); gentleness lives only in the reward weights. So the best-scoring
   trial simply lowered the energy penalty to plain get up's value. For a skill *defined* by its
   weights, either keep those weights out of the search or put the property into the success
   definition (e.g. "and peak current < 0.5 A").
2. **20 robots cannot rank trials that tie at 0.90.** Re-evaluate the top trials on 200 robots
   (`lazaro eval --model runs/<skill>/tune/trial-NNN/best.zip`) before choosing.

## Advice
- Tune on a **short** budget, then train the winner on the full one: rankings at 1–1.5 M steps
  predict the final ranking well for these skills.
- Trials are sequential and each uses `n_envs` cores; on the Linux PC run several studies or
  workers against the same SQLite file (`--study` names it).
- Re-run `lazaro eval` on the final policy: a trial's value is from 20 robots, the bar from 200.
