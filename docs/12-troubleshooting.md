# 12 · Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| No USB port appears (the LED may still glow) | charge-only cable; a hub; firmware without USB | a data cable straight into the Mac; boot dance (hold 0, tap RST, release 0); `./scripts/check.sh` |
| `Timeout while running MemData command` | espflash's stub over the S2's ROM USB | use `./scripts/flash.sh` (it flashes with `--no-stub`) |
| `Failed to connect` but the port is listed | the ROM answers one command per reset | one fresh boot dance; `flash.sh` retries once by itself |
| `FlashEnd … Other (0x1)` at the end of flashing | ROM quirk with `--no-stub`; the image was written | nothing — `flash.sh` reboots the chip with a watchdog reset |
| `imu: not found` | SDA/SCL swapped; NCS floating; no 3V3 | SDA → 33, SCL → 35; **NCS → 3V3**; AD0 → GND |
| `imu: not found (UnknownChip(0x58))` | you wired the GY-91's BMP280 address… or a different chip | the firmware accepts WHO_AM_I 0x70 / 0x71 / 0x73 / 0x68 |
| Robot resets when the servos move; `reset: brownout` | USB port/cable cannot supply the peak | capacitor polarity & size; shorter, thicker cable; another port (USB-C ports give more); a powered hub |
| Servo jitters at rest | noisy 5 V; trims at a deadband edge | 100 nF + 1000 µF at the plugs; trim by ±5 µs |
| `wake` → a servo slams to one end | wrong pulse range or a 270° servo | MG90S expect 500–2500 µs over 180°; check `[servo_pwm]` |
| A joint moves the wrong way | servo mounted mirrored | flip `j1_direction`/`j2_direction` in params.toml, `uv run lazaro codegen`, re-flash |
| Robot "thinks" it is tilted when flat | IMU mounted crooked or rotated | `level` + `save`; rotated mounts need `mount_rotation` |
| Gets stuck half-way up | real servo weaker/slower than modelled; wrong masses | [11](11-sysid-and-tuning.md), re-train |
| `getup_failed` fault after three tries | it really cannot get up from that pose | `limp`, stand it up, check the arm and horns; HIL to compare |
| App cannot find the robot | different Wi-Fi; mDNS blocked | connect by IP (the console prints it), or use the robot's AP |
| `ack … "err":"busy"` | servos limp | `wake` first |
