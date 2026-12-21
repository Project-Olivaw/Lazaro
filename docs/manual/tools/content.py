"""The manual's text, as a list of blocks. See build_docs.py for the block types."""
# key -> (label, picture name)
CATALOG = {
    "base": ("base", "part-base"), "bracket": ("bracket", "part-bracket"), "arm": ("arm", "part-arm"),
    "servo": ("MG90S servo", "part-servo"), "horn": ("single-arm horn", "part-horn"),
    "s2mini": ("S2 Mini", "part-s2mini"), "imu": ("IMU", "part-imu"),
    "tap": ("servo mounting screw", "part-tap"), "m2": ("M2 x 6 screw", "part-m2"),
    "hornscrew": ("small horn screw", "part-hornscrew"), "centre": ("horn centre screw", "part-centre"),
}

BLOCKS = [
    ("h", "How this manual works"),
    ("p", "Three small builds, then they go together. Do them in this order."),
    ("img", "map", 0.5),
    ("table", ["", "Build", "What you make"], [
        ["**A**", "Base", "the plate with both boards and servo J1"],
        ["**B**", "Link", "the bracket with servo J2 and J1's horn"],
        ["**C**", "Arm", "the arm with J2's horn"],
        ["**D**", "Together", "link onto J1, arm onto J2"]]),
    ("p", "In every picture the **coloured** parts are the ones you add in that step. **Pale** parts are already "
          "there. A blue arrow shows the way a part goes on."),
    ("note", "Screws are colour-coded in the pictures (real ones are all metal): **red** servo mounting screw, "
             "**green** M2 x 6, **amber** small horn screw, **pink** horn centre screw. The red, amber and pink "
             "ones come in the bag with each servo."),

    ("h", "Parts"),
    ("p", "Printed parts, in PLA+: the base and the bracket in **white** (ELEGOO PLA+ white), the arm in **orange** "
          "(ELEGOO PLA+ orange). 0.2 mm layers, 3 walls, 25 % gyroid. Base bottom-down, bracket horn-face-down, "
          "arm flat. Files: [`hardware/cad/stl`](../../hardware/cad/stl)."),
    ("note", "The arm carries Lázaro's name, sunk into the face on the bed, and a **PROJECT OLIVAW | P12** "
             "plate on the face that looks up. Print the arm on its own and change to **white** before layer 31 "
             "(the first above 6.0 mm): the plate comes out white. `arm-plain.stl` has no lettering."),
    ("parts", [(1, "base"), (1, "bracket"), (1, "arm")]),
    ("p", "Bought parts. Full list with prices: [`hardware/bom.md`](../../hardware/bom.md)."),
    ("parts", [(2, "servo"), (2, "horn"), (1, "s2mini"), (1, "imu"), (4, "tap"), (2, "m2"), (4, "hornscrew"), (2, "centre")]),
    ("p", "Tools: soldering iron (lead-free Sn99.3Cu0.7 solder melts at 227 C: run the tip at about 350 C), "
          "wire stripper, multimeter, small Phillips screwdriver, side cutters, one zip tie."),

    ("h", "Before you build"),
    ("p", "Lázaro is wired and tested **on the bench first**, loose on the table, and only then moved into the "
          "printed parts. It is much easier to find a bad solder joint that way."),
    ("table", ["Do", "Guide", "You are ready when"], [
        ["Wire the boards and servos", "[03 Wiring on the bench](../03-wiring-bench.md)", "it matches the picture below"],
        ["Flash the firmware", "[04 Flash the firmware](../04-flash-firmware.md)", "the console shows `imu: MPU6500`"],
        ["Send `wake`", "[05 Calibrate](../05-calibrate.md)", "both servos move to their centre and hold"]]),
    ("img", "fig-wiring", 0.98),
    ("p", "The bench build, all on the USB cable. VBUS and GND go to a rail on a piece of perfboard with the 1000 uF "
          "capacitor (stripe to GND) and a 100 nF one; both servos take power from the rail and their signal from "
          "pins `16` (J1) and `18` (J2); the IMU takes `3V3`, `GND`, `33` (SDA) and `35` (SCL), plus NCS to `3V3` "
          "and AD0 to `GND`. Pad positions in the picture are illustrative: follow the silkscreen. After `wake`, "
          "J1 moves to its centre first and J2 follows 400 ms later, so the two never start together."),
    ("warn", "Solder the wires **straight to the S2 Mini**, or use right-angle headers. The board sits under "
             "servo J1: upright pins do not fit."),
    ("good", "Leave the servos at their centre (after `wake`) and unplug. The horns go on in that position, so "
             "the robot is straight when the servos are at zero."),

    ("h", "A  Base"),
    ("step", "A1", "S2 Mini into its pocket", "", [(1, "base"), (1, "s2mini")], "a1",
     "Lower the board into the long pocket and press until both clips snap over its edges. "
     "The USB-C socket points to the edge with the tongue.", 7.0),
    ("step", "A2", "IMU into its pocket", "", [(1, "imu"), (2, "m2")], "a2",
     "The IMU must sit flat and must not move: the robot feels which way is up with it. "
     "The **X arrow** printed on the board points to the long edge of the plate next to it, the **Y arrow** towards the servo wall. "
     "If the holes do not line up with your board, hold it with a thin piece of double-sided tape instead.", 7.0),
    ("step", "A3", "Servo J1 on the wall", "", [(1, "servo"), (2, "tap")], "a3",
     "Push the servo body through the window from the side **without** boards, until its tabs rest on the wall. "
     "The shaft is near the top, the cable leaves at the bottom. Two screws, snug: the plastic strips easily.", 7.0),
    ("note", "Plug the USB cable in and zip-tie it to the tongue. A cable that tugs on the socket is the usual "
             "reason for random resets."),

    ("h", "B  Link"),
    ("step", "B1", "Servo J2 into the bracket", "", [(1, "bracket"), (1, "servo"), (2, "tap")], "b1",
     "The servo goes through the window from the flat side, tabs on the two seats, shaft at the **bottom** "
     "(the end with the large hole).", 7.5),
    ("step", "B2", "J1's horn into the bracket", "", [(1, "horn"), (2, "hornscrew")], "b2",
     "Turn the bracket over. Press the horn into its recess, arm pointing up along the bracket, and fix it with "
     "two small screws through the horn's holes.", 7.5),

    ("h", "C  Arm"),
    ("step", "C1", "J2's horn into the arm", "", [(1, "arm"), (1, "horn"), (2, "hornscrew")], "c1",
     "Same again: horn into the recess at the thick end of the arm, arm of the horn pointing to the tip, two small screws.", 8.5),

    ("h", "D  Together"),
    ("warn", "Both servos must be at their centre: plug in, send `wake`, unplug. Do not turn the shafts by hand afterwards."),
    ("step", "D1", "Link onto servo J1", "", [(1, "centre")], "d1",
     "Push the horn in the bracket onto J1's shaft with the bracket pointing **straight up**. The splines only "
     "allow steps of about 15 degrees: take the closest one. Then the centre screw through the large hole.", 7.0),
    ("step", "D2", "Arm onto servo J2", "", [(1, "centre")], "d2",
     "The same for the arm on J2's shaft, pointing **straight up**. Centre screw through the hole in the arm.", 8.2),
    ("good", "Move both joints gently by hand through their range (power off). Nothing should touch. "
             "Plug in and send `wake`: the robot stands straight, as on the cover."),

    ("h", "What it does"),
    ("p", "Knocked over, Lázaro pushes itself back up with its two servos, the arm levering it off the table. A trained policy "
          "decides how: here a simulated get-up, slowed down four times, from lying flat to standing in 0.64 seconds."),
    ("img", "fig-getup", 0.8),
    ("img", "fig-policy", 0.8),
    ("p", "The policy is a small neural network that runs on the S2 Mini 50 times a second in whole numbers only. "
          "39 numbers go in (the last three frames of IMU readings, joint targets and actions), two layers of 64 "
          "work on them, and out come the "
          "two servo targets: 6 720 multiply-adds per tick."),

    ("h", "After the build"),
    ("table", ["Do", "Guide"], [
        ["Trim both servos so straight is really straight, level the IMU, `save`", "[05 Calibrate](../05-calibrate.md)"],
        ["Weigh the base, the link and the arm and write the numbers into `hardware/params.toml`", "[10 Print and assemble](../10-print-and-assemble.md)"],
        ["Make the simulator match your robot", "[11 System identification](../11-sysid-and-tuning.md)"],
        ["Knock it over", "[08 Deploy a policy](../08-deploy-policy.md)"]]),
    ("table", ["If", "Fix"], [
        ["the board resets when a servo moves", "thicker, shorter USB cable; check the 1000 uF capacitor ([12](../12-troubleshooting.md))"],
        ["the arm is a few degrees off at zero", "servo trim in calibration; if more than 10 degrees, move the horn one spline"],
        ["it falls and does not notice", "the IMU is loose or its arrows point the wrong way"]]),
]
