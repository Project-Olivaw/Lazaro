# 02 · Tools setup

Tested on macOS (Apple Silicon) and Linux. One script does it all:

```bash
./scripts/setup.sh
```

It installs, if missing:

| Tool | What for |
|---|---|
| `espup` + the `esp` Rust toolchain (`. ~/export-esp.sh`) | building firmware for the Xtensa ESP32-S2 |
| `espflash` | flashing over USB, the serial monitor |
| `uv` + Python 3.12 (in `sim/.venv`) | MuJoCo, Gymnasium, Stable-Baselines3, PyTorch |
| `pnpm` (you install it) | the phone app |

Then prove everything works without hardware:

```bash
./scripts/verify.sh          # ~3–5 min: sim tests, Rust tests + clippy, xtensa build, app checks
FAST=1 ./scripts/verify.sh   # skip the xtensa build and the SITL test
```

Rust host tests use stable Rust; only `firmware/lazaro-fw` and `lazaro-board` need the `esp`
toolchain (they carry their own `rust-toolchain.toml`).

**Linux:** add yourself to the `dialout` group for USB serial access
(`sudo usermod -aG dialout $USER`, log out and in). The robot shows up as `/dev/ttyACM0`.
