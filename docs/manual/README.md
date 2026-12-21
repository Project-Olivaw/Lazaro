# Lázaro: assembly manual

**Juan Manuel Young Hoyos** · [@Youngermaster](https://github.com/Youngermaster) · Project Olivaw

[This robot](https://github.com/Project-Olivaw/Lazaro) · [Build guide](https://github.com/Project-Olivaw/Lazaro/tree/master/docs) · [Project Olivaw](https://github.com/Project-Olivaw)

PDF version: [lazaro-assembly-manual.pdf](lazaro-assembly-manual.pdf)

<p align="center"><img src="img/hero.png" width="640"></p>

Two MG90S micro servos, an IMU and an ESP32-S2 on three printed parts. 3 printed pieces, 2 servos, 2 boards, 12 small screws. About an hour, once the bench test passes.

## How this manual works

Three small builds, then they go together. Do them in this order.

<p align="center"><img src="img/map.png" width="50%"></p>

|  | Build | What you make |
| --- | --- | --- |
| **A** | Base | the plate with both boards and servo J1 |
| **B** | Link | the bracket with servo J2 and J1's horn |
| **C** | Arm | the arm with J2's horn |
| **D** | Together | link onto J1, arm onto J2 |

In every picture the **coloured** parts are the ones you add in that step. **Pale** parts are already there. A blue arrow shows the way a part goes on.

> Screws are colour-coded in the pictures (real ones are all metal): **red** servo mounting screw, **green** M2 x 6, **amber** small horn screw, **pink** horn centre screw. The red, amber and pink ones come in the bag with each servo.

## Parts

Printed parts, in PLA+: the base and the bracket in **white** (ELEGOO PLA+ white), the arm in **orange** (ELEGOO PLA+ orange). 0.2 mm layers, 3 walls, 25 % gyroid. Base bottom-down, bracket horn-face-down, arm flat. Files: [`hardware/cad/stl`](../../hardware/cad/stl).

> The arm carries Lázaro's name, sunk into the face on the bed, and a **PROJECT OLIVAW | P12** plate on the face that looks up. Print the arm on its own and change to **white** before layer 31 (the first above 6.0 mm): the plate comes out white. `arm-plain.stl` has no lettering.

| <img src="img/part-base.png" width="150"> | <img src="img/part-bracket.png" width="150"> | <img src="img/part-arm.png" width="150"> |
| :---: | :---: | :---: |
| **1 x** base | **1 x** bracket | **1 x** arm |


Bought parts. Full list with prices: [`hardware/bom.md`](../../hardware/bom.md).

| <img src="img/part-servo.png" width="150"> | <img src="img/part-horn.png" width="150"> | <img src="img/part-s2mini.png" width="150"> | <img src="img/part-imu.png" width="150"> |
| :---: | :---: | :---: | :---: |
| **2 x** MG90S servo | **2 x** single-arm horn | **1 x** S2 Mini | **1 x** IMU |

| <img src="img/part-tap.png" width="150"> | <img src="img/part-m2.png" width="150"> | <img src="img/part-hornscrew.png" width="150"> | <img src="img/part-centre.png" width="150"> |
| :---: | :---: | :---: | :---: |
| **4 x** servo mounting screw | **2 x** M2 x 6 screw | **4 x** small horn screw | **2 x** horn centre screw |


Tools: soldering iron (lead-free Sn99.3Cu0.7 solder melts at 227 C: run the tip at about 350 C), wire stripper, multimeter, small Phillips screwdriver, side cutters, one zip tie.

## Before you build

Lázaro is wired and tested **on the bench first**, loose on the table, and only then moved into the printed parts. It is much easier to find a bad solder joint that way.

| Do | Guide | You are ready when |
| --- | --- | --- |
| Wire the boards and servos | [03 Wiring on the bench](../03-wiring-bench.md) | it matches the picture below |
| Flash the firmware | [04 Flash the firmware](../04-flash-firmware.md) | the console shows `imu: MPU6500` |
| Send `wake` | [05 Calibrate](../05-calibrate.md) | both servos move to their centre and hold |

<p align="center"><img src="img/fig-wiring.png" width="98%"></p>

The bench build, all on the USB cable. VBUS and GND go to a rail on a piece of perfboard with the 1000 uF capacitor (stripe to GND) and a 100 nF one; both servos take power from the rail and their signal from pins `16` (J1) and `18` (J2); the IMU takes `3V3`, `GND`, `33` (SDA) and `35` (SCL), plus NCS to `3V3` and AD0 to `GND`. Pad positions in the picture are illustrative: follow the silkscreen. After `wake`, J1 moves to its centre first and J2 follows 400 ms later, so the two never start together.

> **Warning.** Solder the wires **straight to the S2 Mini**, or use right-angle headers. The board sits under servo J1: upright pins do not fit.

> Leave the servos at their centre (after `wake`) and unplug. The horns go on in that position, so the robot is straight when the servos are at zero.

## A  Base

### A1  S2 Mini into its pocket

**You need:** 1 x base, 1 x S2 Mini

<p align="center"><img src="img/a1.png" width="640"></p>

Lower the board into the long pocket and press until both clips snap over its edges. The USB-C socket points to the edge with the tongue.

### A2  IMU into its pocket

**You need:** 1 x IMU, 2 x M2 x 6 screw

<p align="center"><img src="img/a2.png" width="640"></p>

The IMU must sit flat and must not move: the robot feels which way is up with it. The **X arrow** printed on the board points to the long edge of the plate next to it, the **Y arrow** towards the servo wall. If the holes do not line up with your board, hold it with a thin piece of double-sided tape instead.

### A3  Servo J1 on the wall

**You need:** 1 x MG90S servo, 2 x servo mounting screw

<p align="center"><img src="img/a3.png" width="640"></p>

Push the servo body through the window from the side **without** boards, until its tabs rest on the wall. The shaft is near the top, the cable leaves at the bottom. Two screws, snug: the plastic strips easily.

> Plug the USB cable in and zip-tie it to the tongue. A cable that tugs on the socket is the usual reason for random resets.

## B  Link

### B1  Servo J2 into the bracket

**You need:** 1 x bracket, 1 x MG90S servo, 2 x servo mounting screw

<p align="center"><img src="img/b1.png" width="640"></p>

The servo goes through the window from the flat side, tabs on the two seats, shaft at the **bottom** (the end with the large hole).

### B2  J1's horn into the bracket

**You need:** 1 x single-arm horn, 2 x small horn screw

<p align="center"><img src="img/b2.png" width="640"></p>

Turn the bracket over. Press the horn into its recess, arm pointing up along the bracket, and fix it with two small screws through the horn's holes.

## C  Arm

### C1  J2's horn into the arm

**You need:** 1 x arm, 1 x single-arm horn, 2 x small horn screw

<p align="center"><img src="img/c1.png" width="640"></p>

Same again: horn into the recess at the thick end of the arm, arm of the horn pointing to the tip, two small screws.

## D  Together

> **Warning.** Both servos must be at their centre: plug in, send `wake`, unplug. Do not turn the shafts by hand afterwards.

### D1  Link onto servo J1

**You need:** 1 x horn centre screw

<p align="center"><img src="img/d1.png" width="640"></p>

Push the horn in the bracket onto J1's shaft with the bracket pointing **straight up**. The splines only allow steps of about 15 degrees: take the closest one. Then the centre screw through the large hole.

### D2  Arm onto servo J2

**You need:** 1 x horn centre screw

<p align="center"><img src="img/d2.png" width="640"></p>

The same for the arm on J2's shaft, pointing **straight up**. Centre screw through the hole in the arm.

> Move both joints gently by hand through their range (power off). Nothing should touch. Plug in and send `wake`: the robot stands straight, as on the cover.

## What it does

Knocked over, Lázaro pushes itself back up with its two servos, the arm levering it off the table. A trained policy decides how: here a simulated get-up, slowed down four times, from lying flat to standing in 0.64 seconds.

<p align="center"><img src="img/fig-getup.png" width="80%"></p>

<p align="center"><img src="img/fig-policy.png" width="80%"></p>

The policy is a small neural network that runs on the S2 Mini 50 times a second in whole numbers only. 39 numbers go in (the last three frames of IMU readings, joint targets and actions), two layers of 64 work on them, and out come the two servo targets: 6 720 multiply-adds per tick.

## After the build

| Do | Guide |
| --- | --- |
| Trim both servos so straight is really straight, level the IMU, `save` | [05 Calibrate](../05-calibrate.md) |
| Weigh the base, the link and the arm and write the numbers into `hardware/params.toml` | [10 Print and assemble](../10-print-and-assemble.md) |
| Make the simulator match your robot | [11 System identification](../11-sysid-and-tuning.md) |
| Knock it over | [08 Deploy a policy](../08-deploy-policy.md) |

| If | Fix |
| --- | --- |
| the board resets when a servo moves | thicker, shorter USB cable; check the 1000 uF capacitor ([12](../12-troubleshooting.md)) |
| the arm is a few degrees off at zero | servo trim in calibration; if more than 10 degrees, move the horn one spline |
| it falls and does not notice | the IMU is loose or its arrows point the wrong way |

## About this manual

The pictures are drawn from `hardware/cad/lazaro-assembly.step` by the scripts in [`tools/`](tools/); the text lives in `tools/content.py`. To rebuild everything after a CAD change, run `./build.sh` in this folder.
