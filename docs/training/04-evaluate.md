# 04 · Evaluate

"It looks like it works" is not a result. Three levels, each closer to the robot:

| Level | Command | What runs | Catches |
|---|---|---|---|
| 1. Float policy | `uv run lazaro eval <skill> --episodes 200 --write` | the PyTorch network in MuJoCo | does the skill work at all, across 200 randomised robots |
| 2. Integer policy | `uv run lazaro eval <skill> --quantized --write` | the Q12 integer network — exactly what the chip computes | quantisation damage (it has been ≤ 0.0012 per action here) |
| 3. Firmware-in-the-loop | `uv run lazaro sitl <skill>` | the **Rust firmware core** (supervisor, limiter, integer MLP) driving MuJoCo | integration: fall detection, auto get-up timing, mode logic |

Level 4 is hardware-in-the-loop (`lazaro hil`, [docs/08](../08-deploy-policy.md)), level 5 the robot.

## Reading the numbers
`eval` prints the success rate and the median / p90 of every numeric metric in the skill summary:
```json
"success_rate": 0.965, "time_to_stand_s_median": 0.72, "time_to_stand_s_p90": 1.5,
"peak_current_a_median": 0.27, "brownouts": 0
```
- **Success** uses the skill's fixed definition ([01](01-anatomy-of-a-skill.md)).
- Episodes use seeds 10000…10199: the same 200 robots every time, so two policies are comparable.
- `--randomize 0` evaluates on the nominal robot (should be ≈ 100 %); `--randomize 1.5` stresses it.
- `--write` stores `policies/metrics/<skill>[_quant].json`; `lazaro export --manifest-only` turns
  them into the catalogue flags in `policies/manifest.toml`.

## Every checkpoint
`uv run lazaro progress <skill>` evaluates each checkpoint of a run on the same robots and plots
success vs. steps (`docs/images/success-vs-steps-<skill>.png`, raw numbers in
`<run>/progress.json`). Use it to pick a checkpoint (`best.zip` is the best of the periodic evals)
and to see whether more training still helps.

## When it fails
`uv run lazaro diagnose <skill>` — next chapter but one ([06](06-reward-debugging.md)).

## The bars, and what happened against them
On the **as-built** robot (CAD v1 geometry, current `policies/manifest.toml`):

| Skill | Bar | Float | Integer | Firmware-in-the-loop | Catalogue |
|---|---|---|---|---|---|
| wave | 85 % | 97 % | 97 % | 20 / 20 | yes |
| getup | 95 % | 93 % | 93.5 % | 93 % auto get-up (44 knock-overs, 0.68 s) | experimental, shipped (drives auto get-up) |
| getup_gentle | 90 % | 91 % | 89.5 % | 30 / 30 | experimental, shipped |
| lie_down | 85 % | 46.5 % | 45 % | 16 / 20 on the right side | experimental, shipped |
| lean | 80 % | 8 % | — | — | not exported |

On the original geometry `getup` cleared its bar (96.5 % / 96 % / 95.5 %) — the CAD changed the
robot, and the honest numbers changed with it. [07](07-skill-recipes.md) has the history per skill.
