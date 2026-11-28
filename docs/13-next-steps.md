# 13 · Next steps

## Untethered: 2S LiPo + buck
The original reel used a 2S LiPo with a 5 V step-down. Feed the buck's 5 V into **VBUS**
(disconnect USB power, or use a diode-OR) and the servo rail; budget ≥ 3 A. Raise
`[power] port_limit_a` in `params.toml` (and the randomised range) and re-train — the gentler
current penalty lets the policies be quicker. Add a battery divider to an ADC pin to report the
pack voltage.

## Training on a GPU (the Linux PC)
- **MJX / MuJoCo Playground** (JAX): the same MJCF (`lazaro_sim.model.build_mjcf()`), thousands of
  parallel environments on the GPU; port the servo/IMU/power models to JAX. Training drops from
  minutes to seconds — useful for big sweeps over rewards and randomisation.
- **Isaac Lab** (Isaac Sim): import the MJCF (or export URDF), re-implement the observation and the
  integer limiter exactly (the fixtures tell you when you got it right), and train with RSL-RL.
  Keep evaluating in this repo's MuJoCo + SITL: the robot runs *this* contract.

## Learning, properly
- Write PPO from scratch (CleanRL style) and compare with SB3 on `getup` — same seeds, several runs.
- Asymmetric actor-critic: give the value network privileged state (joint angles, true tilt) and
  keep the actor on what the robot measures.
- One multi-skill policy with the skill as an input, instead of five networks.
- Fine-tune in the real world from logged episodes.

## More robots
The firmware core is robot-agnostic where it matters (protocol, supervisor, integer MLP,
limiter). A 3-servo version, or a balancing biped, is mostly a new `params.toml`, a new MJCF and
new skills.
