# CAD report: Lázaro v1

Built in Autodesk Fusion from [`FUSION_PROMPT.md`](FUSION_PROMPT.md) by [`fusion/build_lazaro.py`](fusion/build_lazaro.py).
The script is parametric: every dimension is a Fusion User Parameter, using the prompt's names plus the ones listed
below. Change a number and recompute, or edit the list at the top of the script and run it again.

![Upright](renders/lazaro-upright.png)

| File | What |
|---|---|
| `stl/base.stl`, `stl/bracket.stl`, `stl/arm.stl` | **print-oriented** meshes: base bottom-down, bracket horn-face down, arm flat with the horn pocket up |
| `stl/*.step` | each printed part in the **robot base frame**, at the zero pose |
| `lazaro-assembly.step` | everything, including the reference servos and horns |
| `lazaro.f3d` | Fusion archive: parameters, components, J1 and J2 joints |
| `renders/` | upright, side (XZ), back, and a push-up pose (J1 = 60°, J2 = −90°) |

## Checks

- **J1 shaft height:** 30.0 mm (`j1_z`). J2 sits at 70.0 mm at the zero pose.
- **Joint signs:** J1 and J2 are revolute about +Y with limits −90°…+90°. Positive angles tip the link and arm toward +X, as in the simulator.
- **Interference:** none over a 7 × 7 grid (J1, J2 ∈ −90…+90° in 30° steps) between every moving and fixed pair, including the prompt's poses (0,0), (±90,0), (0,±90) and (±90,±90). The arm only goes below Z = 0, which is the intended table contact.
- **Parametric response:** confirmed. `base_len_x`, `link_len`, `arm_len` and `servo_len` changed and recomputed, and every feature stayed healthy.

## Masses (PLA 1.24 g/cm³; printed = 3 walls, 25 % infill, estimated)

| Part | Volume | Solid | Printed (est.) | COM (base frame, zero pose) |
|---|---|---|---|---|
| base | 14 141 mm³ | 17.5 g | ~14.3 g | (0.2, 1.3, 3.6) mm |
| bracket | 2 874 mm³ | 3.6 g | ~3.6 g | (0, 16.1, 50.3) mm |
| arm | 6 070 mm³ | 7.5 g | ~5.6 g | (0, 33.0, 117.6) mm |

- **Whole robot (prompt basis):** printed parts + 2 × 13.4 g servos + 30 g electronics point at (0, −6, 8) + 2 horns comes to **80.9 g**.
- **Centre of mass:** at (0, 0) it sits at **(0.0, 3.1, 29.3) mm**, centred in X.

**Weigh the real parts.** The printed masses are estimates from volume and surface area.

## Suggested `params.toml` updates (after weighing)

These follow the as-built geometry. The current values describe a smaller, centred link-1 box and a lower servo 1.

```toml
[servo1_mount]
body_size_mm = [12.2, 26.5, 22.8]    # body 22.5 + output boss 4 along y
body_center_mm = [0.0, -0.25, 24.5]  # shaft at z = 30 with a 5.9 mm offset -> body z 13.1 ... 35.9

[link1]
mass_g = 17.8                        # bracket ~3.6 + servo 13.4 + horn ~0.3 + screws ~0.5 (weigh it)
size_mm = [14.0, 26.5, 60.0]         # J2's body sits mostly behind the bracket (y 0.5 ... 27 in the base frame)
box_center_mm = [0.0, 0.75, 22.0]
com_mm = [0.0, 0.7, 30.9]

[beam]
mass_g = 6.0                         # arm ~5.6 + horn ~0.3; COM (0, 5.8, 45.0) rel. J2 matches y_mm = 6
```

**`[base] mass_g`** should be the base print (~14.3 g) plus the S2 Mini, IMU, wiring and capacitors. Weigh the assembled base without servo 1.

`[j1]`, `[j2]`, `[beam] y_mm` and `root_overhang_mm` are unchanged by the CAD.

## Where the CAD differs from the prompt, and why

1. **J1 mounting.** With the shaft along +Y and the body standing on its end, the MG90S tabs lie in the XZ plane. So J1 hangs from a vertical **wall** (3 mm, with a body window and front gussets) instead of a U cradle with vertical screws:
   - The tabs rest on the wall's +Y face.
   - Two M2 self-tappers go in along −Y.
   - The cable end (bottom) is open.
2. **J2 sits behind the bracket.** An MG90S is ~26.5 mm deep along its shaft, and `[beam] y_mm = 6` puts the arm on +Y of J2's horn. So J2's body spans y 0.5…27 mm and passes through a window in a 5.6 mm-thick bracket, with its tabs on two seats and two M2 self-tappers.
   - It stays ≥ 22.8 mm from the J1 axis, so it clears J1 and the wall over the full range.
   - The bracket envelope is 17.6 (X) × 5.6 (Y) × 60.25 (Z) mm, 3.6 g. That is wider than the prompt's 14 mm because the tabs need side rails.
3. **S2 Mini under servo 1.** The board pocket (USB-C at the −Y edge) runs under J1's body, which hangs at z ≥ 13.1 mm.
   - **Solder the wires straight to the board** (or use right-angle headers). Upright Dupont headers would hit the servo.
   - The +Y half of the plate is free for the perfboard and the capacitors.
4. **No underside grid.** The plate stays solid, which keeps the low COM and the stiff pivot rim. Pocket it later if the base comes out too heavy.
5. **Cable strain relief** is a 2.5 mm tongue under the USB-C plug, with a zip-tie slot. It adds 6 mm at the −Y edge, which doesn't affect the fall plane.

## Parameters added by the build (measure the first group)

| Name | Default | Meaning |
|---|---|---|
| `servo_boss_h`, `servo_boss_d` | 4, 11.8 | servo body top → horn seat; boss Ø |
| `horn_h`, `horn_arm_thk`, `horn_hub_d`, `horn_root_w`, `horn_tip_w`, `horn_arm_len` | 4.5, 1.6, 7.6, 5.6, 4, 16 | single-arm horn |
| `horn_hole_r1`, `horn_hole_r2` | 10, 13.5 | horn arm holes |
| `horn_recess`, `horn_floor`, `pocket_clr`, `horn_pilot`, `horn_screw_access` | 1.5, 1.5, 0.2, 1.6, 4.6 | pockets and holes |
| `mount_thk`, `gusset_len`, `gusset_h`, `tab_margin` | 3, 5.5, 16, 1.5 | J1 wall |
| `br_thk_tab`, `br_hub_half`, `br_hub_r` | 3, 7, 8 | bracket |
| `mcu_*`, `imu_*`, `clip_*`, `pcb_pocket` | see script | board pockets and clips |
| `tongue_*`, `pad_*`, `tip_chamfer`, `base_fillet`, `pivot_chamfer` | see script | details |

The IMU hole positions (`imu_hole_dx`, `imu_hole_dy`) are placeholders. Measure your breakout.
