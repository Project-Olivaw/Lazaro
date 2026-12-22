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
| `renders/` | upright, side (XZ), back, and a push-up pose (J1 = 60°, J2 = −90°); `lazaro-mark-*.png`, the lettering |
| `stl/arm-plain.*`, `marks/` | the arm as Fusion exported it, and the CadQuery scripts that add the family mark to it |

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

## Family mark on the arm

Added on 2026-12-21 with CadQuery, as booleans on the exported arm ([`marks/`](marks/)): `marks/build.py` reads
`stl/arm-plain.step` and writes `stl/arm.step`, `stl/arm.stl`, the arm in `lazaro-assembly.step` and in
`3D-Print/model.3mf`; `marks/check.py` prints the checks below; `marks/render.py` draws the close-ups.
Base and bracket are unchanged. The same feature is written into [`FUSION_PROMPT.md`](FUSION_PROMPT.md) (Part 3,
step 4) and, since 2026-12-21, built by `fusion/build_lazaro.py` and in `lazaro.f3d`: see
[Family mark in Fusion](#family-mark-in-fusion). The print files `stl/arm.*` still come from `marks/`.

| Name, on the front face | Model plate, on the back face |
| :---: | :---: |
| ![LÁZARO](renders/lazaro-mark-name.png) | ![PROJECT OLIVAW, P12](renders/lazaro-mark-plate.png) |

![The arm as it lies on the bed](renders/lazaro-mark-print.png)

**Where, and why there.** The arm is the big flat part, the first thing you see, and the only printed part with
free flat faces: the base's top carries the boards and the perfboard, its −Y edge is 4 mm tall, the J1 wall and
the bracket are mostly window with a servo in it, and the base's underside and the arm's ±X faces and tip touch
the table. So the name goes on the arm's **front face** (+Y, the face on the cover) and the model plate on its
**back face** (−Y, the face you see from behind, above servo J2). Both run along the arm and read from the horn
end to the tip, so standing up they read bottom to top, like the spine of a book.

| | Name | Model plate |
|---|---|---|
| Text | `LÁZARO` | `PROJECT OLIVAW` and `P12`, split by a 0.9 mm slot |
| Font | Saira Expanded ExtraBold, size 7.8 mm | the same, 5.75 mm and 7.18 mm |
| Letters | caps 5.4 mm, the Á 7.1 mm; strokes 1.2 to 1.8 mm, the accent 1.0 mm | caps 4.0 mm and 5.0 mm; strokes 0.86 mm and up |
| Kind | sunk 0.6 mm into the face that lies on the bed | a raised 0.6 mm plate, 77.5 x 8.6 mm, two corners cut 2 mm, letters cut through it |
| Place | centred across the 8 mm flat, centre 64.25 mm from the horn end | 27 to 104.5 mm from the horn end, centred across the bar |
| Prints | crisp, no supports: the bed face, with 0.6 mm bridges over each stroke | last, on the face that looks up: change to white before layer 31 (above 6.0 mm) and the plate is white with orange letters |

**Below the brief's 6 mm letter height, on purpose.** The front face is flat for only 8 mm between its 1 mm edge
chamfers, and a 6 mm cap with Saira's acute accent needs 7.8 mm, so the name is as big as fits with 0.47 mm to
spare (caps 5.4 mm, the Á 7.1 mm). "PROJECT OLIVAW" at 6 mm caps is 83 mm long, longer than the 77.5 mm free on
the back face, so the plate's letters are 4.0 mm (P12 5.0 mm). Saira ExtraBold's strokes keep both printable:
1.0 mm and wider in the name (the accent; the letters 1.2 mm), 0.86 mm and wider on the plate (the brief's minimum is 0.8 mm). Bigger letters would
need a wider arm, which the simulator and the policies would have to follow.

**Checks** (`marks/check.py`, all passed):

- `arm.step` is one valid solid; `arm.stl` and `arm-plain.stl` are watertight with consistent winding. The print
  transform used for `arm.stl` reproduces `arm-plain.stl` from `arm-plain.step` exactly (0.000 mm).
- Print orientation unchanged: same bed footprint (x −4…4, y −55…54 mm); the part is 6.6 mm tall instead of 6.0.
  Seen from above in the slicer the plate reads normally; the name reads normally from below, through the bed,
  and therefore mirrored in the slicer's top view: that is correct.
- Wall under the name 5.4 mm (the arm is solid there). Nearest other feature to the name: the edge chamfer, 0.47 mm;
  the nearest hole is 23.2 mm away. Plate to the horn recess 3.2 mm (it starts 2.8 mm past it, so the horn
  screws stay reachable).
- The plate is the only added material. Over J1 and J2 from −90° to +90° in 15° steps it never comes closer than
  10.7 mm to the base, 11.1 mm to the bracket, 12.3 mm to servo J2 and 29.4 mm to J1's horn. Neither face ever meets
  the table: the arm swings in the XZ plane and touches the ground with its ±X faces and tip.
- `3D-Print/model.3mf` (Bambu Studio project): only the arm object's mesh is replaced (watertight, 6 294.3 mm³), in
  the same place on the plate. Its thumbnails and any saved slice are stale: open it and slice again. That project
  prints all three parts together in one filament; for the white plate, print the arm on its own plate.

| Solid PLA, 1.24 g/cm³ | Volume | Mass | COM (base frame, zero pose) |
|---|---|---|---|
| plain arm | 6 070.0 mm³ | 7.527 g | (0.00, 33.00, 117.55) mm |
| name cut out | −69.4 mm³ | −0.086 g | |
| plate added | +293.7 mm³ | +0.364 g | |
| marked arm | 6 294.3 mm³ | 7.805 g | (0.01, 32.82, 117.92) mm |

The lettering sits in solid skin layers, so the printed arm gains about the same **+0.28 g** (about 5.9 g instead of
5.6 g printed) and its centre of mass moves 0.4 mm towards the tip. That is under half a gram, inside what weighing
the real arm corrects anyway (`[beam] mass_g = 6.0` in `params.toml`, "weigh it"): no change to `params.toml`, the
simulator or the policies now. Weigh the printed arm with its horn as before.

## Family mark in Fusion

Added on 2026-12-21 to [`fusion/build_lazaro.py`](fusion/build_lazaro.py); `lazaro.f3d` and `lazaro-assembly.step`
were exported from that build. Not touched: `stl/arm.*`, `stl/arm-plain.*`, `3D-Print/model.3mf`.

- **Two features, suppressed one by one:** `Name mark` (a cut in `arm`) and `Model plate` (body `arm_plate`). With the
  name off, the arm is the plain 6 070.0 mm³ again; with the plate off, nothing of it is left.
- **`arm_plate` is a component of its own**, rigidly joined to the arm, because `docs/manual/tools` and `marks/`
  look for the occurrence `arm_plate:1`. The insides of its letters (P, R, O, O, A, P) are six loose islands, so the
  component holds `arm_plate` plus `arm_plate_island_1` to `_6`.

| Against the CadQuery arm (`stl/arm.step`) | Fusion | CadQuery | |
|---|---|---|---|
| arm + arm_plate | 6 294.29 mm³ | 6 294.35 mm³ | −0.001 % (limit 0.5 %) |
| bed footprint | x −4…4, z 62…171 mm, 728.76 mm² | the same, 728.77 mm² | |
| letter outlines | | | within 0.01 mm (name) and 0.02 mm (plate) |

- **Clearances:** plate to horn recess 3.18 mm; plate letters to the plate's edge 1.30 mm; name to the nearest hole
  more than 23 mm. **The name is 0.467 mm from the edge chamfer, not 0.5 mm:** that follows from the 7.8 mm font size
  in the prompt (the Á is 7.07 mm tall on an 8 mm flat) and is the same in the CadQuery part. It was left as specified.
- **Interference:** none over the 7 x 7 grid of J1 and J2 (−90…+90° in 30° steps), arm and plate against base, bracket and both
  servos.
- **Manual tools:** `docs/manual/tools/step2mesh.py` reads the new assembly with the same eight names and the same
  bounds. The manual's pictures were not drawn again.

Two things Fusion does with this font:

1. **Its text height is the cap height, not the font size.** Typing 7.8 mm gives a name 49.9 mm wide instead of
   34.4 mm. The script converts (font size x 0.688) and checks the width, which also catches a wrong weight.
2. **It fills the counter of the R**, whose outline crosses itself. The script draws Fusion's own glyph curves in the
   sketch and picks the regions by the font's non-zero winding rule. So the letters do not follow a parameter change
   live: after changing a mark parameter, or anything that moves the arm's faces, run the script again.

The font must be installed (here: `~/Library/Fonts/SairaExpanded-ExtraBold.ttf`, listed by Fusion as "Saira
Expanded"); without it the build stops with a message.
