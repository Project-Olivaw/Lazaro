# lazaro-sim

MuJoCo simulation, RL training, policy export and the Mac-side robot tools for Lázaro.
Python 3.12 via [uv](https://docs.astral.sh/uv/). Everything is one CLI:

```bash
uv sync
uv run lazaro --help
```

| Command | What |
|---|---|
| `check-model` | masses, COM, stability margin, torque budget from `hardware/params.toml` |
| `codegen` | `params.toml` → `firmware/lazaro-params/src/lib.rs` |
| `fixtures` | golden files in `fixtures/` (limiter, observation, protocol, skills) |
| `train <skill> [--init zip] [--config toml]` | PPO → `runs/<skill>/<stamp>/` (TensorBoard, eval videos, `best.zip`, `run.toml`) |
| `watch <skill>` | live viewer following the newest checkpoint (macOS: `uv run mjpython -m lazaro_sim.cli watch getup`) |
| `grid <skill> [--progress]` | many randomised robots in one video; rows = checkpoints with `--progress` |
| `curves` · `progress` · `diagnose` | learning curves → PNG · success vs. steps · per-episode failure modes |
| `tune <skill> [--init zip]` | Optuna study (`runs/optuna.db`, `uv run optuna-dashboard sqlite:///runs/optuna.db`) |
| `eval <skill> [--quantized] [--write]` | success metrics over randomised episodes → `policies/metrics/` |
| `export [skills…] [--manifest-only]` | quantise → `policies/`, firmware module, fixture, manifest |
| `render <skill> [--quantized] [--model zip]` | GIF/MP4 into `docs/images/` |
| `view <skill>` | interactive viewer (macOS: `uv run mjpython -m lazaro_sim.cli view getup`) |
| `sitl <skill> [--auto]` | the Rust firmware core inside MuJoCo |
| `sim-server [--port 8080]` | a simulated robot on the real WebSocket API (for the app) |
| `hil <skill>` | policy on the Mac, real robot over USB |
| `twin [--port P \| --ws URL]` | live MuJoCo mirror of the real robot |
| `log --out f.npz [--step-test]` · `sysid f.npz` | record telemetry · fit servo latency/speed |

Layout: `params.py` (typed params) · `model.py` (MJCF) · `servo.py` `sensors.py` `power.py`
(actuator, IMU, USB models) · `randomization.py` · `sim.py` (the robot, no RL) · `obs.py`
`limits.py` `fixed.py` `quant.py` (the integer contract shared with Rust) · `envs/` (skills) ·
`train.py` `evaluate.py` `export.py` `codegen.py` `fixtures.py` · `proto.py` `link.py` `sitl.py`
`sim_server.py` `hil.py` `twin.py` `logger.py` `sysid.py` `render.py`.

Full guide: [`docs/training/`](../docs/training/README.md).

Gate: `uv run ruff check src tests && uv run pyright && uv run pytest`.
