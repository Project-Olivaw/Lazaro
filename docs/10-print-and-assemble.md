# 10 · Print and assemble

## CAD
The parts are designed from a single prompt for **Claude Desktop + the Autodesk Fusion MCP**:
[`hardware/cad/FUSION_PROMPT.md`](../hardware/cad/FUSION_PROMPT.md). It builds a parametric model
(Fusion user parameters with the same numbers as `params.toml`), checks interferences over the
joint range, reports part masses and exports STEP + STL into `hardware/cad/stl/`. Measure your
servos with calipers first and put your numbers into the parameters.

Three parts: **base** (plate + J1 cradle + board/IMU pads + cable clip), **bracket** (holds J2,
screws onto J1's horn) and **arm** (110 mm lever). Horns are the ones that came with the servos —
no printed splines.

## Print
PLA, 0.2 mm, 3 walls, 25 % gyroid; base bottom-down, bracket horn-face-down, arm flat.

## Assemble
1. J1 into the base cradle (shaft along +Y, toward the horn side), two tab screws. Route its cable
   down and back.
2. S2 Mini on its pads, USB-C facing the back edge; IMU flat in its pocket, X arrow → +X
   (towards the side the arm swings to at positive angles), Y arrow → +Y (towards the horns).
3. Servo rail + capacitors on the base; wire as in [03](03-wiring-bench.md). Clip the USB cable into
   the strain relief.
4. `wake` → both joints go to 0. Fit J1's horn into the bracket with the bracket vertical; screw it
   on. Fit J2 in the bracket; fit the arm on J2's horn with the arm vertical.
5. Trims and level ([05](05-calibrate.md)), `save`.
6. **Weigh** the base (without J1), the bracket with J2, and the arm, and put the numbers into
   `hardware/params.toml`. Then [11](11-sysid-and-tuning.md).
