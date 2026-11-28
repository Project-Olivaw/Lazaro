# Training guide

How every behaviour on Lázaro was made — and how to make, watch, evaluate, tune and ship your own.
Everything runs on a laptop CPU (Apple M3: ≈ 4–7 k simulation steps/s); a GPU is optional
([08](08-gpu-and-other-simulators.md)).

![24 randomised robots running the same get-up policy](../images/grid-getup.gif)

## The loop
```text
   define the skill ──► train ──► watch it learn ──► evaluate ──► diagnose ─┐
   (env, reward,        (PPO)     (TensorBoard,       (success,   (what it  │
    success bar)                   live viewer,        3 levels)   really    │
        ▲                          grids, videos)                  does)     │
        └──────────── fix the reward / tune with Optuna ◄─────────────────────┘
                                      │ clears the bar
                                      ▼
                    export (integer) ──► firmware-in-the-loop ──► HIL ──► robot
```

| | Chapter | You will |
|---|---|---|
| 01 | [Anatomy of a skill](01-anatomy-of-a-skill.md) | understand observation, action, reward, start states, success — the five decisions |
| 02 | [Train your first policy](02-train-your-first-policy.md) | train *get up* from scratch, step by step, with the numbers to expect |
| 03 | [Watch it learn](03-watch-it-learn.md) | TensorBoard, the live MuJoCo viewer, evaluation videos, grids and progress grids |
| 04 | [Evaluate](04-evaluate.md) | measure success honestly: float → integer → firmware-in-the-loop |
| 05 | [Tune with Optuna](05-tune-with-optuna.md) | search hyper-parameters and reward weights, with pruning and a dashboard |
| 06 | [Debug a reward](06-reward-debugging.md) | `diagnose`, and the five reward bugs this project hit (with fixes) |
| 07 | [Skill recipes](07-skill-recipes.md) | every skill's reward, settings, results and pitfalls |
| 08 | [GPU and other simulators](08-gpu-and-other-simulators.md) | the Linux PC, MJX / MuJoCo Playground, Isaac Lab, PyBullet |

## The tools, one screen
| Need | Command (from `sim/`) |
|---|---|
| Train | `uv run lazaro train getup` · `--init run/final.zip` (fine-tune) · `--config configs/getup.tuned.toml` |
| Watch numbers | `uv run tensorboard --logdir runs/` → http://localhost:6006 |
| Watch the robot, live | `uv run mjpython -m lazaro_sim.cli watch getup` (macOS) · `uv run lazaro watch getup` (Linux) |
| Many robots at once | `uv run lazaro grid getup` · `--progress` (rows = checkpoints) |
| Success vs. steps | `uv run lazaro progress getup` |
| Learning curves → PNG | `uv run lazaro curves getup --runs A B` |
| How does it fail? | `uv run lazaro diagnose getup` |
| Evaluate | `uv run lazaro eval getup [--quantized] [--write]` · `uv run lazaro sitl getup` |
| Tune | `uv run lazaro tune getup --trials 20` · `uv run optuna-dashboard sqlite:///runs/optuna.db` |
| Ship | `uv run lazaro export getup` → `../scripts/flash.sh` |
| Everything | `../scripts/train-all.sh [skills…]` |
