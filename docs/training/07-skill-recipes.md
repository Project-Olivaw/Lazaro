# 07 · Skill recipes

Every skill as it was actually trained: settings, reward, results, and what went wrong on the way.
"Original" = the geometry in `params.toml` before the CAD; "as-built" = after CAD v1 (2026-11-28,
servo 1 on a wall, J2 behind the bracket, lighter link and arm). Numbers: 200 randomised robots,
seeds 10000–10199, unless noted.

## get up (`getup`) — in the firmware, drives auto get-up
| | |
|---|---|
| Config | `configs/getup.toml` (6 M steps from scratch) → as-built: `--init` fine-tunes, last with `configs/getup.cad-finetune.toml` (30 % "deep" starts) |
| Starts | 70 % lying on a side (75–105°), 18 % mid-fall, 12 % standing; random joints |
| Reward | uprightness (0…1) + 1 when flat & still + ½ for the arm tidy while standing − current above 0.9 A − 5 on brown-out − jerk |
| Success | flat (< 12°) and still (< 1 rad/s) for the last 1 s of 5 s |
| Bar | 95 % |

| Geometry | Float | Integer | Firmware-in-the-loop (auto get-up) |
|---|---|---|---|
| original | 96.5 % · 0.72 s | 96.0 % | 95.5 % of 44 knock-overs · 0.72 s |
| as-built, original policy | 90 % | — | — |
| as-built, fine-tuned (shipped) | 93.0 % · 0.74 s | 93.5 % | 93.2 % of 44 knock-overs · 0.68 s |

**Status:** shipped (it is the best policy for the robot you print), flagged below its bar.
**What `diagnose` shows:** the as-built robot can come to rest rolled past 110° onto its servo
stack; half of the remaining failures start there, the rest stand up but too late for the 5 s
window. Three fine-tunes (plain, plain, with a deep-start curriculum) plateaued at 93 %.
**Next:** train from scratch on the as-built geometry, longer episodes for the deep starts, or
widen the base by a few millimetres in CAD so it cannot roll that far (cheaper than any reward).

## gentle get up (`getup_gentle`)
| | |
|---|---|
| Config | `configs/getup_gentle.toml` (8 M) → as-built: fine-tune, then Optuna ([05](05-tune-with-optuna.md)) |
| Reward | as get up, + energy weight 0.25 (vs 0.02), smoothness 0.15, impact penalty above 4 rad/s |
| Bar | 90 % |

| Geometry | Float | Integer | Firmware-in-the-loop |
|---|---|---|---|
| original | 98.5 % · 0.74 s | 97.5 % | 30 / 30 commanded |
| as-built, original policy | 88.5 % | — | — |
| as-built, fine-tuned | 88 % | — | — |
| as-built, Optuna trial 6 (shipped) | 91.0 % · 0.8 s | 89.5 % | 30 / 30 commanded |

**Status:** shipped; the integer version is half a point under its bar, so the manifest marks it
experimental. Found by `lazaro tune getup_gentle --init …` (8 trials × 1 M steps, [05](05-tune-with-optuna.md));
the winner by Optuna's own score was **rejected** because it had turned the gentle weights off.

Surprise worth knowing: with the energy and jerk penalties it was **more** reliable than plain get up
on the original geometry — smooth motions are easier for the servo model to follow.

## wave (`wave`)
| | |
|---|---|
| Config | `configs/wave.toml` (4 M from scratch) |
| Starts | standing, joints within ±20° |
| Command | (sin φ, cos φ, amplitude); frequency 0.5–1.5 Hz |
| Reward | J2 tracking `amplitude · 60° · sin φ` + ½ standing − J1 away from 0 − current − jerk; −10 and end on a fall |
| Success | no fall, RMS tracking error < 12° · bar 85 % |

| Geometry | Float | Integer | Firmware-in-the-loop |
|---|---|---|---|
| original | 96.5 % · 5.2° RMS | 94.0 % | 30 / 30 |
| as-built, same policy | 97 % · 5.8° RMS | — | — |

**Status:** in the default catalogue. Easy for RL because standing is stable here — the fall
termination did not cause the survival bias that broke `lean` (the safe behaviour *is* the goal).

## lie down (`lie_down`) — experimental
| | |
|---|---|
| Config | `configs/lie_down.toml` (4 M from scratch, v4 design) |
| Command | side ±1 |
| Reward (v4) | potential-based progress towards 70° on the commanded side − 0.05 per step − impacts above 4 rad/s; +5 on arrival (episode ends), −5 on the wrong side |
| Success | arrived on the commanded side with peak spin < 9 rad/s · bar 85 % |

| Version | Result | What happened |
|---|---|---|
| v1 | 0 % | Gaussian reward flat at the start: never tipped |
| v2 | 0 % | propped on the arm at 48°, or flipped over to 178° (clipped progress paid for it) |
| v3 | 0 % | reached the side, never stopped twitching |
| v4 | 41.5 % float, 42 % integer, 16 / 20 in SITL | **always lands on the right side (100 %)**, but 61 % of landings spin faster than 9 rad/s |

**Status:** exported as *experimental* (the app labels it). Next: penalise spin near the end of the
tip more strongly, or let the supervisor freeze the joints earlier (60° → 45°).

## lean / tilt mode (`lean`) — not shipped
| Version | Result | What happened |
|---|---|---|
| v1 | 14 % | stayed flat for every target: a fall ended the episode while every step paid > 0 |
| v2 | 8 % | + starts already tipped, lower fall penalty, more exploration: still flat |
| v3 | 8 % | no termination, tracking reward ≤ 0: still flat |

The physics allows it (propped poses exist from −85° to +105°). The manoeuvre from flat onto the
"kickstand" is what exploration does not find. Ideas in [docs/13](../13-next-steps.md). Everything
else (protocol, firmware, app tilt mode) is ready for the first `lean` policy that clears 80 %.
