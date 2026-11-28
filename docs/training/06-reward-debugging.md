# 06 · Debug a reward

PPO always finds the highest reward you wrote — not the behaviour you meant. Every skill in this
repo needed at least one fix, found with the same tool:

```bash
uv run lazaro diagnose lie_down --episodes 20
```
```text
#00 start   +1°  tilt@(0.5, 1.0, 2.0)s [-49, -49, -48]  end  -48°  peak |ω| 8.5 rad/s  peak I 0.11 A  joints [89, 89]  steps 200  → failed
#01 start   -2°  tilt@(0.5, 1.0, 2.0)s [66, 166, 178]  end +178°  peak |ω| 10.6 rad/s …                               → failed
failure modes: {'failed': 20}
```
One line per episode: where it started, its tilt after 0.5 / 1 / 2 s, how it ended, the peaks, the
final joints, and every flag of the skill summary. Read 20 of these before touching the reward.

## The bugs, in the order they happened
| # | Symptom (from `diagnose`) | Cause | Fix |
|---|---|---|---|
| 1 | `lie_down` v1: tilt stays 0° in every episode | reward = Gaussian of the distance to 90°: **flat at the start state**, no gradient towards tipping | a linear progress term |
| 2 | v2: ends propped on the arm at 48°, or **upside down at 178°** | progress clipped at 1.1 paid as much for flipping over as for lying on the side | reward peaked exactly at the goal |
| 3 | v3: reaches the side, never still (|ω| 3–9 rad/s at the end) | one reward asked for two behaviours (tip, then hold); the "lying *and* still" bonus was never found | **split the job**: the policy tips (episode ends on arrival), the firmware supervisor holds |
| 4 | `lean` v1/v2: 0° tilt for **every** target | episode ended on a fall while every step paid > 0: a fall lost the rest of the episode, so "stay flat" was the only safe policy | never terminate as a penalty; tracking reward ≤ 0 |
| 6 | Optuna's best `getup_gentle` scored 0.90 | it lowered `energy_w` from 0.25 to 0.02 — the success metric did not measure gentleness | rejected; picked the best trial that kept the weights ([05](05-tune-with-optuna.md)) |
| 5 | `lean` v3: still 0° | getting onto the "kickstand" from flat is a precise manoeuvre exploration does not find | open — curriculum / two-phase ideas in [docs/13](../13-next-steps.md) |

Before blaming PPO for #4/#5 we checked the **physics**: a probe holding fixed joint poses from
tipped starts found stable propped poses at every angle from −85° to +105°. If the physics can't
do it, no reward will.

## A checklist before you train
1. Evaluate your reward at the **start state** and one step towards the goal: is there a gradient?
2. Is the reward **maximal exactly at the goal** (not beyond, not on a shortcut)?
3. Does **termination** make the episode shorter while steps pay positively? Then the policy will
   avoid terminating — make step rewards ≤ 0 or don't terminate.
4. Are you asking for **two behaviours** in one reward? Split them (episode boundary, or the
   supervisor).
5. Does the success metric measure what you want, independently of the reward?
6. After training: `diagnose`, `grid`, and a video — numbers and pictures.
