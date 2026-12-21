# Printed parts (STL / STEP)

This folder receives the exports of the CAD built from [`../FUSION_PROMPT.md`](../FUSION_PROMPT.md)
(Claude Desktop + the Autodesk Fusion MCP, or by hand in any CAD).

Expected files:

| File | Part | Print orientation | Notes |
|---|---|---|---|
| `base.stl` / `.step` | base plate + servo-1 cradle + board/IMU pads + cable clip | flat, bottom down | the foot: 50 × 70 × 4 mm plate |
| `bracket.stl` / `.step` | link 1: holds servo 2, screws onto servo 1's horn | horn face down | the elbow |
| `arm.stl` / `.step` | the 110 mm beam on servo 2's horn, **with the family mark** | flat, front face (the one with the name) on the bed | the lever it stands up with; orange, the plate white (below) |
| `arm-plain.stl` / `.step` | the same arm without lettering, as Fusion exported it | flat | print this one if you do not want the mark |
| `servo_clamp.stl` *(if your design needs it)* | strap over a servo body | flat | |

**Status:** `base`, `bracket` and `arm` are exported (see [`../CAD_REPORT.md`](../CAD_REPORT.md)). The STLs are already in
print orientation; the STEPs are in the robot base frame at the zero pose. No `servo_clamp` was needed.

**The mark on the arm** ([`../marks/`](../marks/), details in [`../CAD_REPORT.md`](../CAD_REPORT.md#family-mark-on-the-arm)):
"LÁZARO" is sunk 0.6 mm into the face that lies on the bed, so it prints crisp with no supports
and reads the right way round on the finished part (mirrored in the slicer's top view: that is
correct). The model plate "PROJECT OLIVAW | P12" is the last 0.6 mm of the print, on the face
that looks up. Print the arm on its own plate in **orange** and add a **filament change before
layer 31**, the first layer above 6.0 mm with 0.2 mm layers (Creality Print: the "+" on that
layer of the preview slider; Cura: "Pause at height"). In the preview, the layer before the
change must be the arm's flat top and the layer after it only the plate. Load **white**: the plate
comes out white with orange letters. Without the change it
is all orange and still reads. To make the sunk name stand out, fill it with a white paint marker
and wipe the face.

Print settings (PLA): 0.2 mm layers, 3 walls, 25 % gyroid infill, no supports if the prompt's
orientation is followed. **Weigh every part after printing** and write the masses into
`hardware/params.toml` (`[base] mass_g`, `[link1] mass_g`, `[beam] mass_g`) — then
`cd sim && uv run lazaro check-model` and re-train (`docs/11-sysid-and-tuning.md`).

Until the parts are printed you can do every bench step (`docs/03-wiring-bench.md`) with the
servos loose on the table.
