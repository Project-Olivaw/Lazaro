# 03 · Watch it learn

Four ways to look at training, from numbers to robots.

## 1. TensorBoard — the numbers
```bash
uv run tensorboard --logdir runs/          # all skills; or runs/getup for one
```
Open http://localhost:6006 (the *Time series* tab; type `success|ep_rew_mean` in the filter and
set smoothing to ≈ 0.95):

![TensorBoard](../images/tensorboard-scalars.png)

Each run logs:

| Section | Curve | Read it as |
|---|---|---|
| `rollout/` | `ep_rew_mean`, `ep_len_mean` | the reward PPO maximises. Rising ≠ succeeding (see `skill/`) |
| `skill/` | `success_rate`, `time_to_stand_s`, `peak_current_a`, `peak_angvel_rad_s`, … | the skill's own metrics on **training** episodes (stochastic policy) |
| `eval/` | `success_rate`, `*_median` | **deterministic** policy on 20 fresh randomised robots every 250 k steps — what the robot would do |
| `eval/filmstrip` (Images tab) | 6 frames of one evaluation episode | see the behaviour change over time without leaving TensorBoard |
| `train/` | `approx_kl`, `clip_fraction`, `entropy_loss`, `explained_variance`, `std` | PPO health: KL ≲ 0.02, clip fraction 0.05–0.3, `std` slowly shrinking, explained variance → 1 |

![learning curves](../images/curves-getup.png)

*`lazaro curves` of the `getup` fine-tune on the as-built CAD geometry: the return dips when the
robot changes, then recovers; the deterministic eval (20 robots every 250 k steps) stays at 90–100 %.*

`lazaro curves getup --runs A B` draws the same panels for several runs into a PNG — handy for
comparing two reward versions.

## 2. The live viewer — the robot
```bash
uv run mjpython -m lazaro_sim.cli watch getup       # macOS (MuJoCo's viewer needs mjpython)
uv run lazaro watch getup                           # Linux
uv run mjpython -m lazaro_sim.cli watch getup --slowmo 3 --run runs/getup/<run>
```
It plays the newest checkpoint of the newest run on randomised robots, and **swaps to each new
checkpoint as training writes it** (every 500 k steps) — the MuJoCo equivalent of watching
the Isaac Sim / PyBullet GUI while it trains. Close the window to stop; training is unaffected.

## 3. Evaluation videos — every 250 k steps
`runs/<skill>/<run>/videos/step_000250000.mp4`, … one episode each (25 fps), and the same episode
as a filmstrip in TensorBoard's *Images* tab (`eval/filmstrip`):

![eval filmstrip](../images/eval-filmstrip-getup.png)

Stitch the videos for a "learning" montage (`ffmpeg -f concat …`) or drop them in any editor.

## 4. Grids — many robots at once
```bash
uv run lazaro grid getup                              # 4 × 6 randomised robots, final policy
uv run lazaro grid getup --progress --rows 4 --cols 5 # rows = checkpoints (early → late), same robots per column
uv run lazaro grid getup --out ../docs/images/x.gif   # GIF instead of MP4
```
Every cell is a different robot (masses, friction, servos, IMU, start pose). A green border at the
end = success, red = failure.

![progress grid](../images/progress-getup.gif)

*Rows: 0.5 M, 2.5 M, 4.5 M steps and final; columns: the same five robots. At 0.5 M it flails on
its side; by 2.5 M it stands.*

For YouTube: the MP4 versions (`docs/images/*.mp4`) are sharper; render bigger cells by editing
`CELL` in `sim/src/lazaro_sim/grid.py`.
