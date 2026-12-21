# 10 · Print and assemble

## CAD
The parts are designed from a single prompt for **Claude Desktop + the Autodesk Fusion MCP**:
[`hardware/cad/FUSION_PROMPT.md`](../hardware/cad/FUSION_PROMPT.md). It builds a parametric model
(Fusion user parameters with the same numbers as `params.toml`), checks interferences over the
joint range, reports part masses and exports STEP + STL into `hardware/cad/stl/`. Measure your
servos with calipers first and put your numbers into the parameters.

Three parts: **base** (plate + the wall J1 hangs from + board/IMU pockets + cable tongue), **bracket**
(holds J2, screws onto J1's horn) and **arm** (110 mm lever). Horns are the ones that came with the
servos — no printed splines.

**v1 is in the repo** ([`hardware/cad/`](../hardware/cad)): `stl/` (print-oriented meshes, checked
watertight and manifold), `stl/*.step` (each part in the robot frame), `lazaro-assembly.step`,
`lazaro.f3d` (parametric Fusion archive), `renders/` and [`CAD_REPORT.md`](../hardware/cad/CAD_REPORT.md)
(interference check over the full joint range, masses, deviations from the prompt).

![CAD v1](../hardware/cad/renders/lazaro-upright.png)

## Print
PLA, 0.2 mm, 3 walls, 25 % gyroid; base bottom-down, bracket horn-face-down, arm flat.

The arm carries the family mark: "LÁZARO" sunk into its front face (the face on the bed) and a
"PROJECT OLIVAW | P12" plate raised on its back face. Print it in orange on its own plate and
change to white filament before layer 31 (the first layer above 6.0 mm): the plate comes out
white. `stl/arm-plain.stl` is the same arm without lettering. Details and checks:
[`hardware/cad/stl/README.md`](../hardware/cad/stl/README.md) and the
[CAD report](../hardware/cad/CAD_REPORT.md#family-mark-on-the-arm).

| Name (front face) | Model plate (back face) |
| :---: | :---: |
| ![LÁZARO on the arm](../hardware/cad/renders/lazaro-mark-name.png) | ![PROJECT OLIVAW, P12](../hardware/cad/renders/lazaro-mark-plate.png) |

## Assemble
**With pictures:** the [assembly manual](manual/README.md) ([PDF](manual/lazaro-assembly-manual.pdf)) shows every
step below, one picture each. It puts the S2 Mini in before servo J1, which is easier: the board sits under the servo.

1. **J1 on its wall.** The MG90S hangs from the vertical wall on the plate, shaft along +Y, its
   tabs on the wall's +Y face; two M2 self-tappers go in along −Y. The cable leaves at the bottom.
2. **Electronics.** The S2 Mini pocket runs *under* J1's body (which starts 13 mm above the plate):
   **solder the wires straight to the board or use right-angle headers** — upright Dupont headers
   hit the servo. USB-C faces the −Y edge; the IMU sits flat in its pocket, X arrow → +X (the side
   the arm swings to at positive angles), Y arrow → +Y (towards the horns). The IMU hole positions
   in the CAD are placeholders: measure your breakout and adjust `imu_hole_dx/dy` if they miss.
   The +Y half of the plate takes the perfboard rail and the capacitors.
3. **Wire** as in [03](03-wiring-bench.md). Zip-tie the USB cable to the tongue at the −Y edge.
4. `wake` → both joints go to 0. Screw J1's horn into the bracket's horn pocket with the bracket
   vertical. **J2 sits behind the bracket**: its body passes through the bracket's window, tabs on
   the two seats, two M2 self-tappers. Screw the arm onto J2's horn with the arm vertical.
5. Trims and level ([05](05-calibrate.md)), `save`.
6. **Weigh** the base with electronics (without J1), the bracket with J2 + horn + screws, and the
   arm with its horn, and put the numbers into `hardware/params.toml` (`[base]`, `[link1]`,
   `[beam]` `mass_g` — today they hold the CAD estimates). Then [11](11-sysid-and-tuning.md).
