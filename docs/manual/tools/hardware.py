"""Boards and screws of Lázaro, placed from the numbers in hardware/cad/fusion/build_lazaro.py.
Robot frame: origin at the centre of the plate's bottom face, servo shafts along +Y, z up.
Screw colours in the pictures: red = servo mounting screw, green = M2 x 6, amber = small horn screw,
pink = horn centre screw."""
from kit_hardware import box, screw

Y = (0, 1, 0)


def _one(prefix, name, seat, out, length, dia, head):
    return {prefix + name: screw(seat, out, length, washer=False, dia=dia, head=head)["scr"]}


def all_parts():
    p = {}
    # Lolin S2 Mini in its pocket, USB-C at the -Y edge; IMU breakout beside it
    p["pcb_mcu"] = box(-23.8, 1.8, -35.0, -0.7, 3.0, 4.6)
    p["blk_usb"] = box(-15.5, -6.5, -36.5, -29.0, 4.6, 7.8)
    p["blk_mcu_can"] = box(-18.0, -4.0, -22.0, -8.0, 4.6, 6.8)
    p["pcb_imu"] = box(6.5, 21.5, -30.5, -5.5, 3.0, 4.6)
    p["blk_imu_chip"] = box(12.0, 16.0, -22.0, -18.0, 4.6, 5.5)
    for i, x in enumerate((9.0, 19.0), 1):
        p.update(_one("m2_imu_", str(i), (x, -8.0, 4.6), (0, 0, 1), 6, 2.0, 3.8))
    # servo mounting screws: through the tabs, along -Y
    for i, z in enumerate((10.6, 38.4), 1):
        p.update(_one("tap_j1_", str(i), (0, 4.9, z), Y, 8, 2.0, 4.0))
    for i, z in enumerate((50.6, 78.4), 1):
        p.update(_one("tap_j2_", str(i), (0, 18.9, z), Y, 8, 2.0, 4.0))
    # small horn screws: through the horn arm into the print, from the servo side
    for i, z in enumerate((40.0, 43.5), 1):
        p.update(_one("hs_j1_", str(i), (0, 15.9, z), (0, -1, 0), 4, 1.6, 2.8))
    for i, z in enumerate((80.0, 83.5), 1):
        p.update(_one("hs_j2_", str(i), (0, 29.9, z), (0, -1, 0), 4, 1.6, 2.8))
    # horn centre screws: through the access hole into the servo shaft
    p.update(_one("ctr_", "j1", (0, 17.5, 30.0), Y, 5, 2.0, 4.2))
    p.update(_one("ctr_", "j2", (0, 31.5, 70.0), Y, 5, 2.0, 4.2))
    return p
