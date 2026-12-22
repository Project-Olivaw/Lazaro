# CAD prompt — Claude Desktop + Autodesk Fusion MCP

Copy everything inside the box below into Claude Desktop with the Fusion MCP connected. It is
written to produce a **parametric** design (User Parameters), so you can tweak a number and
re-export instead of redrawing. The numbers come from [`../params.toml`](../params.toml) — the same
file the simulator uses. If you change a dimension in Fusion, change it there too, and re-train.

Before you start: **measure your two MG90S with calipers** (body length × width × height, tab hole
spacing, shaft offset). Clones differ by up to a millimetre; put your numbers in the parameters.

---

```text
You are helping me design the 3D-printed parts of "Lázaro", a tiny robot that learns (by
reinforcement learning in simulation) to stand back up after it falls over. Please build it in
Autodesk Fusion as a parametric design. Use Fusion User Parameters for every dimension listed
below (exact names given), create one component per part, add assembly joints so I can move the
two servo axes, then export each printed part as STEP and STL.

## What the robot is (side view, planar)
A flat base plate ("foot") lies on the table. A micro servo (J1) stands on the plate with its
output shaft horizontal. Its horn drives a bracket ("link 1") that carries a second micro servo
(J2), whose horn drives a long flat bar ("arm"). Both shafts are parallel, so everything moves in
one vertical plane: the robot can fall onto the left or right edge of the plate, and it uses the
arm as a lever against the table to push itself back up.

Coordinate frame (matches the simulator): origin at the centre of the base plate's BOTTOM face.
+Z up through the plate. +X along the plane of motion (the long direction of the arm's swing).
+Y = Z × X, out of the plane of motion, towards the servo horns. Joint angle 0 = link pointing
straight up (+Z); positive rotation is right-handed about +Y (tips the link towards +X).

## User parameters (mm unless noted)
- base_len_x = 50        (plate length along X — short, so it can fall over)
- base_wid_y = 70        (plate width along Y — wide, so it never falls sideways)
- base_thk = 4
- servo_len = 22.8       (MG90S body, measure yours)
- servo_wid = 12.2
- servo_hgt = 22.5       (body height without the shaft boss)
- servo_tab_span = 32.5  (overall length across the mounting tabs)
- servo_tab_hole_pitch = 27.8
- servo_tab_thk = 2.5
- servo_tab_z = 15.9     (height of the tab underside above the body bottom)
- servo_shaft_offset = 5.9  (shaft centre from the near end of the body)
- clearance = 0.3        (added to every servo pocket dimension)
- j1_z = 30              (J1 shaft centre height above the plate bottom)
- j1_y = 13              (J1 horn face plane, Y)
- link_len = 40          (J1 → J2 centre distance)
- j2_y_offset = 14       (J2 horn face plane offset along +Y relative to J1's)
- arm_len = 110
- arm_wid = 10
- arm_thk = 6
- arm_overhang = 8       (arm length behind the J2 axis)
- wall = 2.4
- m2_hole = 2.2

## Part 1 — base (component "base")
1. Plate base_len_x × base_wid_y × base_thk centred on the origin, bottom face at Z = 0. Fillet
   the vertical edges 3 mm. Chamfer the two long bottom edges parallel to Y by 0.6 mm (they are
   what the robot pivots on when it falls and gets up — keep them straight and sharp-ish, no big
   rounds).
2. Servo J1 cradle on top of the plate, centred in X: the MG90S lies with its OUTPUT SHAFT along
   +Y and its long body axis along +Z (standing on its end), so the shaft centre lands at
   X = 0, Z = j1_z, and the horn face plane is at Y = j1_y. Build a U-shaped cradle
   (wall thickness = wall) that holds the body with `clearance`, with the two mounting tabs
   resting on top of the cradle walls and two vertical M2 screw holes at servo_tab_hole_pitch for
   self-tapping screws. Leave the cable exit side (the end away from the shaft, at the bottom)
   open. The cradle must not extend beyond the plate in X.
3. Electronics pads on the plate's top face, on the −Y half (behind the servo):
   - Lolin S2 Mini (34.3 × 25.6 mm PCB): four 2 mm-high standoffs at the board's corner holes, or
     a 1 mm-deep pocket with two side clips if your board has no holes. Long side along Y, USB-C
     facing the −Y edge so the cable leaves from the back of the robot.
   - IMU breakout (GY-6500: 15 × 25 mm, holes Ø3 at the short-side corners; GY-91: 20.5 × 14.3 mm):
     a flat 1 mm pocket + two M2 holes. The IMU must sit FLAT and RIGID, its X axis silkscreen
     arrow pointing +X and Y arrow pointing +Y. Centre it at X = +14, Y = −18.
4. Cable strain relief: a small hook/clip on the −Y edge of the plate for the USB-C cable, so the
   cable tugs the robot as little as possible and always from the same place.
5. Weight-saving: you may pocket the plate underside (1.5 mm deep grid) but keep a 6 mm solid rim
   around the perimeter — the rim is what touches the table.

## Part 2 — bracket / link 1 (component "bracket")
1. A rigid bracket that screws onto servo J1's single-arm horn (use the horn that comes with the
   servo: model a horn-shaped recess 1.5 mm deep with the horn's centre screw hole and two Ø1.6
   pilot holes along the horn arm, for the small horn screws). Do NOT print splines.
2. It holds servo J2 so that J2's shaft is link_len away from J1's shaft along the bracket's own
   +Z direction (at joint angle 0 that is straight up), parallel to J1's shaft, with J2's horn
   face at j1_y + j2_y_offset.
3. Hold J2's body in a pocket with `clearance` and its tabs screwed (two M2 self-tappers at
   servo_tab_hole_pitch). Route-able opening for J2's cable down towards J1.
4. Keep it compact: total envelope about 14 (X) × 12 (Y) × 52 (Z) mm around the servo; minimise
   mass (target ≤ 7 g printed, so the whole link with servo is ≈ 21 g).
5. It must clear the base plate and the J1 cradle across J1 = −90°…+90°.

## Part 3 — arm (component "arm")
1. A flat bar arm_len × arm_wid × arm_thk. One end has a horn recess (same as the bracket) whose
   centre is arm_overhang from that end, so the bar sticks out arm_len − arm_overhang beyond the
   J2 axis.
2. Round the far end (radius = arm_wid / 2) and add a 1 mm chamfer on the far end's bottom edge —
   that tip is the "hand" that pushes against the table. Optional: a 0.8 mm-deep pocket for a
   rubber pad (bicycle inner tube) on both faces of the last 15 mm for grip.
3. Target mass ≈ 7 g (lighten with slots if needed, but keep it stiff).
4. Family mark (do it last, after every other feature, as two separate features so either can be
   suppressed). Font: Saira Expanded ExtraBold (OFL; the file is in the repository at
   docs/manual/latex/fonts/SairaExpanded-ExtraBold.ttf; install it first). Both texts run along
   the arm and read from the horn end towards the tip.
   a. Name: "LÁZARO" (capitals, with the acute accent), font size 7.8 mm (caps 5.4 mm, the Á
      7.1 mm; Fusion's text height is the cap height, so enter font size x 0.688 = 5.366 mm),
      centred across the arm's +Y face (the face away from the horn recess) and centred at 64.25 mm from the horn end of the bar, so 56.25 mm
      from the J2 axis; cut 0.6 mm deep. Letter tops point to +X at the zero pose. It must stay
      on the flat between the 1 mm edge chamfers and clear of the horn screw holes.
   b. Model plate on the -Y face (the face with the horn recess): a 0.6 mm raised plate 77.5 x 8.6 mm
      centred across the arm, from 27 mm to 104.5 mm from the horn end (so it starts 2.8 mm past the
      horn recess and ends 0.5 mm before the round tip), with two opposite corners cut at 2 x 2 mm.
      Cut through it (0.6 mm, down to the arm's face): "PROJECT OLIVAW" at font size 5.75 mm,
      then a 0.9 x 6 mm slot, then "P12" at font size 7.18 mm, 2.4 mm gaps on both sides of the
      slot, the group centred on the plate. Letter tops point to -X.
   The raised plate is printed last (the arm lies with the -Y face up) so a filament change at
   arm_thk turns it white. Check: no lettering within 0.5 mm of a hole, the horn recess or an edge
   chamfer, and the plate clears servo J2 over the whole J2 range.

## Assembly and checks
- Insert two MG90S bodies (simple boxes with the tab geometry are fine) and two horns as
  non-printed reference components.
- Add a revolute joint at J1 (axis +Y through X=0, Z=j1_z) and at J2 (axis +Y through J2's shaft
  centre), limits −90°…+90°, 0° = link and arm pointing straight up.
- Check for interference at J1/J2 = (0,0), (±90,0), (0,±90), (±90,±90). The arm may touch the
  table at large angles — that is intended — but it must not hit the bracket or the plate's top.
- Report: each printed part's volume and mass in PLA at 1.24 g/cm³ with 25 % infill and 3 walls
  (Fusion's physical properties with a PLA material is fine), the overall centre of mass of the
  assembly at (0,0) including two 13.4 g servos and a 30 g "electronics" point mass at
  (0, −6, 8) mm, and the J1 shaft height (should equal j1_z).

## Exports
Export each printed part as STEP and STL (mm, high refinement) named:
base.step / base.stl, bracket.step / bracket.stl, arm.step / arm.stl
(and servo_clamp.* if you added one), and the arm once more with the two mark features
suppressed as arm-plain.step / arm-plain.stl. Orientation for printing: base bottom-down, bracket with the
horn face down, arm flat. Save them into the repository folder `hardware/cad/stl/`.
```

---

> **The mark is in `lazaro.f3d`** and in `fusion/build_lazaro.py` since 2026-12-21 (`CAD_REPORT.md`, "Family mark in
> Fusion"). The print files `stl/arm.*` still come from CadQuery: [`marks/`](marks/) writes them from
> `stl/arm-plain.step`, so re-run `marks/build.py` after every new Fusion export of the plain arm. Fusion fills the
> hole of this font's R; the script works around it, a hand-made text extrude does not.

## After Fusion
1. Put the exports in [`stl/`](stl/).
2. Copy the reported part masses into `hardware/params.toml` (`[base] mass_g` = plate + pads +
   your electronics weight without servo 1; `[link1] mass_g` = bracket + servo 2 + horn + screws;
   `[beam] mass_g` = arm + horn). If Fusion's J1 height or link length changed, update `[j1]`,
   `[link1] length_mm`, `[j2]`, `[beam]` as well.
3. `cd sim && uv run lazaro check-model && uv run lazaro codegen` and re-train the policies
   (`docs/07-train.md`): the robot you built is now the robot in the simulator.
