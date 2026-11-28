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

## Open problem: `lean` (tilt mode)
The physics allows holding any tilt from −85° to +105° with the arm as a kickstand
(`sim/` probe in [07](07-train.md)), but three reward designs left PPO standing flat. Ideas, in
the order I would try them:
1. **Curriculum on the start state**: start every episode already on the kickstand at the target
   (a pose search like the probe gives valid start configurations), then widen towards flat.
2. **Two phases**, like `lie_down` v4: a "get onto the kickstand" policy that ends on arrival, and a
   "hold and track" policy that only ever starts propped.
3. **More samples**: thousands of parallel envs on the GPU (MJX / Isaac Lab) and longer runs.
4. Reduce the range to ±20° first.
The firmware, protocol and app already support `lean` end to end: export a policy that clears its
bar and tilt mode appears in the app.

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
