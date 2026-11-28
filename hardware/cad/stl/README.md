# Printed parts (STL / STEP)

This folder receives the exports of the CAD built from [`../FUSION_PROMPT.md`](../FUSION_PROMPT.md)
(Claude Desktop + the Autodesk Fusion MCP, or by hand in any CAD).

Expected files:

| File | Part | Print orientation | Notes |
|---|---|---|---|
| `base.stl` / `.step` | base plate + servo-1 cradle + board/IMU pads + cable clip | flat, bottom down | the foot: 50 × 70 × 4 mm plate |
| `bracket.stl` / `.step` | link 1: holds servo 2, screws onto servo 1's horn | horn face down | the elbow |
| `arm.stl` / `.step` | the 110 mm beam on servo 2's horn | flat | the lever it stands up with |
| `servo_clamp.stl` *(if your design needs it)* | strap over a servo body | flat | |

**Status:** `base`, `bracket` and `arm` are exported (see [`../CAD_REPORT.md`](../CAD_REPORT.md)). The STLs are already in
print orientation; the STEPs are in the robot base frame at the zero pose. No `servo_clamp` was needed.

Print settings (PLA): 0.2 mm layers, 3 walls, 25 % gyroid infill, no supports if the prompt's
orientation is followed. **Weigh every part after printing** and write the masses into
`hardware/params.toml` (`[base] mass_g`, `[link1] mass_g`, `[beam] mass_g`) — then
`cd sim && uv run lazaro check-model` and re-train (`docs/11-sysid-and-tuning.md`).

Until the parts are printed you can do every bench step (`docs/03-wiring-bench.md`) with the
servos loose on the table.
