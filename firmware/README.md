# Lázaro firmware

Rust, `no_std`, esp-hal + Embassy, for the Lolin S2 Mini (ESP32-S2).

| Crate | Kind | What |
|---|---|---|
| `lazaro-params` | host, generated | constants + lookup tables from `hardware/params.toml` (`uv run lazaro codegen`) |
| `lazaro-policy` | host | Q12 observation frames, integer MLP + tanh LUT, limiter, skill command inputs, the exported catalogue (`src/generated/`) |
| `lazaro-proto` | host | protocol v1 JSON lines: parse (serde-json-core) and encode (`core::fmt`) |
| `lazaro-imu` | host | MPU-6500/9250/6050 driver over `embedded-hal-async` I2C, calibration, integer tilt tests |
| `lazaro-net` | host | HTTP request-head parser, WebSocket handshake/framing (from sesame-core) |
| `lazaro-core` | host | **the brain**: supervisor (modes, fall detection, auto get-up, safety), commands, settings, stats, telemetry |
| `lazaro-sitl` | host bin | `lazaro-core` over stdin/stdout for MuJoCo |
| `lazaro-board` | ESP32-S2 | pins, 2-channel LEDC servos, I2C, USB, flash storage, LED, resets |
| `lazaro-fw` | ESP32-S2 bin | one Embassy task per concern: control (50 Hz), usb, wifi, dhcp, dns, mdns, http/ws, effects, led |

```bash
cargo test && cargo clippy --all-targets -- -D warnings      # host crates (stable Rust)
cargo build -p lazaro-core --target thumbv7em-none-eabihf     # proves no_std
cd lazaro-fw && . ~/export-esp.sh && cargo build --release    # 714 KB image, 17 % of the 4 MB flash
../scripts/flash.sh                                           # from the repo root
```

Tests that matter most: `lazaro-policy/tests/{policy,obs,limiter}.rs` (bit-exact with Python),
`lazaro-proto/tests/fixtures.rs` (byte-exact protocol), `lazaro-core/tests/safety.rs` (never weaken),
`lazaro-core/tests/getup.rs` (auto get-up with the real exported policy).

Known item to measure on hardware: the core runs under a critical-section lock (interrupts off)
for one tick, policy included. `state.infer_us` reports it; if it exceeds ≈ 2 ms, move the MLP
forward pass outside the lock.
