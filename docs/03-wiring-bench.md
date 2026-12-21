# 03 · Wiring on the bench (before printing anything)

Build it in three steps and test after each. Everything is powered by the **USB cable** from your
computer. Pins are named by the **silkscreen labels** on the S2 Mini (`16`, `18`, `33`, `35`,
`3V3`, `VBUS`, `GND`) — find them on your board; clones may arrange the header differently.

| From (S2 Mini) | To | Wire |
|---|---|---|
| `3V3` | IMU `VCC` (GY-91: `3V3`) **and** IMU `NCS` | purple |
| `GND` | IMU `GND`, IMU `AD0`/`SDO`, servo rail − | black |
| `33` | IMU `SDA` | yellow/orange |
| `35` | IMU `SCL` | teal |
| `VBUS` | servo rail + (both red servo wires), capacitor + | red |
| `16` | servo **J1** signal (orange) | orange |
| `18` | servo **J2** signal (orange) | orange |

Schematic: [`hardware/schematics/schematic.svg`](../hardware/schematics/schematic.svg).

![the bench build: S2 Mini, IMU, perfboard rail with the capacitors, two servos](manual/img/fig-wiring.png)

The whole bench build in one picture (pad positions and wire colours are illustrative; the table
and the silkscreen are what count). Its animated version, with the staggered `wake`, is built by
[`docs/figures/`](figures/).

## Step 0 — the board alone
Plug the S2 Mini in (data cable, directly into the computer), `./scripts/flash.sh`
([04](04-flash-firmware.md): the very first time it asks for one boot dance), then
`./scripts/check.sh`. The LED blinks fast (8 Hz, "no IMU" fault) and the robot answers the ping.
Type `wake` in `./scripts/monitor.sh`: the LED drops to 1 Hz — the link works both ways.

## Step 1 — the IMU
![step 1](../hardware/schematics/01-imu.png)

- Solder headers to the S2 Mini and the IMU. For the printed robot the S2 Mini sits *under*
  servo 1, so use **right-angle headers or solder the wires directly** to the board
  ([10](10-print-and-assemble.md)); upright headers are fine for the bench.
- **NCS → 3V3** selects I2C on the MPU-6500/9250 (floating NCS = flaky or missing IMU).
  **AD0/SDO → GND** sets address `0x68`. On a GY-91 also tie `CSB` → `3V3` (the BMP280's I2C mode).
- Flash the firmware ([04](04-flash-firmware.md)), open `./scripts/monitor.sh`. The boot log
  must say `imu: MPU6500 at 0x68` (or MPU9250 / MPU6050). Lay the IMU flat and type `status`:
  `"acc":[≈0,≈0,≈4096]`. Tilt it: the numbers follow. The LED blinks once every 2 s (limp).

## Step 2 — the servo rail and J1
![step 2](../hardware/schematics/02-servo-j1.png)

- Make a small rail (perfboard or a header strip) for **VBUS (+5 V)** and **GND**.
- Solder the **1000 µF** capacitor across it (**stripe = −** to GND) and the 100 nF next to it, as
  close to the servo plugs as you can. On USB power this capacitor is not optional: it absorbs the
  current spikes when a servo starts.
- Plug J1 (brown → GND, red → +5 V, orange → `16`). **The servo will not move by itself**: the
  firmware boots limp.
- Console: `wake` (J1 goes to its centre), then `pose 3000 0` (J1 to +30°), `pose -3000 0`,
  `pose 0 0`, `limp`.

## Step 3 — J2
![step 3](../hardware/schematics/03-complete.png)

- Plug J2 (signal → `18`). `wake` now powers J1, then J2 400 ms later (the stagger halves the inrush).
- `pose 0 4500`, `pose 0 -4500`, `pose 0 0`.

Next: [05 · Calibrate](05-calibrate.md) — then you can run the policies with the parts loose on the
table (they will flail, but you will see the IMU and the servos respond correctly), or wait for the
printed parts ([10](10-print-and-assemble.md)).

## Power: why USB is (just) enough
Two MG90S at stall draw ≈ 1.4 A; a USB port gives 0.5–1.5 A. The design copes three ways:
1. The **capacitor** bridges short peaks (≈ 40 ms at the limit).
2. The **firmware's limiter** caps how far both joints may move per 20 ms tick, combined — so they
   never slam together.
3. The **simulator models the port** (current limit, cable resistance, brown-out) and the
   policies are penalised for exceeding the budget, so they learn to move within it.

If the robot ever resets with `reset: brownout` in the status, see
[12 · Troubleshooting](12-troubleshooting.md): a shorter cable, a different port, or a powered hub.
