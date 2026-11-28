# 08 · GPU and other simulators

Everything in this guide runs on a laptop CPU because the robot is tiny: 2 joints, 3 bodies,
≈ 4–7 k steps/s with 8 processes. A GPU pays off when you sweep many seeds, rewards or Optuna
trials, or when the robot grows.

## The Linux PC (RTX 5060 Ti) — same code, more of it
```bash
git clone git@github.com:Project-Olivaw/Lazaro.git && cd Lazaro
./scripts/setup.sh                 # installs uv, syncs sim/ (CUDA PyTorch wheels come from PyPI)
cd sim && uv run lazaro train getup
```
The MuJoCo physics is CPU-bound and the network is tiny, so PPO stays on the CPU (`device="cpu"`
in `train.py` — on purpose). What the Ryzen gives you is **more parallel environments**: set
`n_envs = 16` in the config (one per core) and run several studies at once:
```bash
uv run lazaro tune getup --study getup-a &    # each worker uses n_envs cores
uv run lazaro tune getup --study getup-b &
```
Watching works the same (`uv run lazaro watch getup` opens a GLFW window on Linux; on a headless
box use `grid`/videos, or `MUJOCO_GL=egl`).

## Massive parallelism: MJX / MuJoCo Playground (JAX, GPU)
[MJX](https://mujoco.readthedocs.io/en/stable/mjx.html) runs thousands of MuJoCo copies on the GPU;
[MuJoCo Playground](https://playground.mujoco.org) has PPO (Brax) training loops built on it —
minutes instead of hours. The port, honestly scoped:
1. The model: `lazaro_sim.model.build_mjcf()` is plain MJCF → `mjx.put_model`.
2. Re-implement in JAX: the servo model (`servo.py`), the IMU model (`sensors.py`), power, and the
   **integer** observation and limiter — check them against `fixtures/obs.json` and
   `fixtures/limiter.json`, exactly like the Rust port is checked.
3. Train with Brax PPO, export the actor's weights into the same `QuantPolicy` format
   (`quant.py`), and evaluate here (`eval --quantized`, `sitl`). The robot runs *this* contract.

## Isaac Lab (Isaac Sim) — the industrial pipeline
[Isaac Lab](https://isaac-sim.github.io/IsaacLab/) gives GPU-parallel PhysX, a photoreal viewer and
RSL-RL. Import the robot from the MJCF (Isaac Lab has an MJCF importer) or the CAD STEP files
(`hardware/cad/`), write a `DirectRLEnv` with the same observation/action/limiter (again validated
against the fixtures), train, export to the integer format, and evaluate in this repo's MuJoCo +
SITL before the robot. Worth it for: big domain-randomisation sweeps, contact-rich skills, and the
video quality of its viewer.

## PyBullet — the classic
PyBullet (used in many hobby gait-optimisation videos with Optuna + TensorBoard, like the reel that
inspired this) is easy to start with but unmaintained and less accurate for contacts and servo
dynamics than MuJoCo. The tools here cover what those videos use it for:

| In those videos | Here |
|---|---|
| PyBullet GUI while training | `lazaro watch` (MuJoCo viewer, live checkpoints) |
| TensorBoard of rewards / stability | `tensorboard --logdir runs/` with `skill/` and `eval/` metrics |
| Optuna search of parameters | `lazaro tune` (+ `optuna-dashboard`) |
| Grid of robots | `lazaro grid` / `--progress` |

If you want to try it anyway: build the same three bodies with `p.createMultiBody` from
`params.toml` (or export URDF), port the servo/IMU models, and validate against the fixtures.

## Rule for every simulator
Whatever trains the policy, the robot runs the **integer observation → MLP → limiter** contract
pinned by `fixtures/`. Port the contract, test it against the fixtures, export to `policies/`,
and the rest of this repo (export, SITL, firmware, app) does not change.
