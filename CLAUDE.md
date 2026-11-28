# CLAUDE.md — lazaro

> A 2-servo robot (Lolin S2 Mini / ESP32-S2, 2× MG90S, MPU-6500-family IMU) that learns to stand up
> by RL in MuJoCo. Public repo; guide in `docs/`. House standards: `../P-Olivaw-Second-Brain/Home.md`.

## The contract (read before changing anything that crosses a language boundary)
- `hardware/params.toml` is the single source of truth. Firmware constants are **generated**
  (`cd sim && uv run lazaro codegen` → `firmware/lazaro-params/src/lib.rs`); never hand-edit them.
- Observation, action limiter and the integer MLP exist twice — Python reference
  (`sim/src/lazaro_sim/{obs,limits,quant}.py`) and Rust (`firmware/lazaro-policy`) — and must stay
  **bit-exact**. Change both, then `uv run lazaro fixtures` (and `export` for policies); the golden
  files in `fixtures/` are asserted by Python, Rust and the app.
- The wire protocol (`docs/protocol.md`) is pinned by `fixtures/proto_*.json`: `lazaro_sim/proto.py`
  writes them, `lazaro-proto` and `app/` test against them.
- Skill ids = order of `SKILLS` in `sim/src/lazaro_sim/envs/__init__.py` = `catalog::SKILL_NAMES`.
  Append only.
- `policies/` and `firmware/lazaro-policy/src/generated/` are written by `uv run lazaro export`;
  a skill is `catalog = true` only if float and quantised evals clear its bar.

## Rules
- Firmware: logic in host-tested `no_std` crates (`lazaro-{policy,proto,imu,net,core}`);
  `lazaro-board`/`lazaro-fw` only own hardware and call `lazaro_core::Core`. No floats in the
  control path (calibration and telemetry pitch may use `libm`). No unwrap/expect/panic outside
  tests. Units in names. Files ≲ 300 lines. esp-* crates pinned as one set (same as sesame-fw).
- Safety contract `firmware/lazaro-core/tests/safety.rs`: boots limp, staggered wake, `limp`
  always works, IMU loss → limp, HIL deadman. Never weaken it.
- Sim: uv, Python 3.12, ruff + pyright + pytest. Rewards use simulator truth; observations only
  what the robot can measure.
- App: pnpm, Expo SDK 58, strict TS, `pnpm verify`; no ads/IAP; never edit `ios/`/`android/`.
- `./scripts/verify.sh` green before anything is called done. Never gate on hardware.
- Commits as `Youngermaster <juanmanuel12.13jmyh81@gmail.com>`, branch `master`, no AI trailers.

## Commands
```sh
./scripts/verify.sh                                   # everything
cd sim && uv run lazaro --help                        # train / eval / export / sitl / sim-server / hil / twin / log / sysid
cd firmware && cargo test && cargo clippy --all-targets -- -D warnings
cd firmware/lazaro-fw && . ~/export-esp.sh && cargo build --release
./scripts/flash.sh && ./scripts/monitor.sh
```
