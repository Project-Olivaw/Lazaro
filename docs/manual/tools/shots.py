"""The manual's pictures: cover, map, parts, and one per step."""
import os

from scene import shot

FRONT = (-1.0, 1.25, 0.75)     # looking at the horn side (+Y): bracket and arm in front
BACK = (1.0, -1.25, 0.8)       # looking at the servo side (-Y): boards and servo bodies in front
BOARDS = "pcb_mcu blk_usb blk_mcu_can"
IMU = "pcb_imu blk_imu_chip"
LINK = "bracket_1 ref_servo_j2_1 tap_j2_* ref_horn_j1_1 hs_j1_*"
ARM = "arm_1 arm_plate_1 ref_horn_j2_1 hs_j2_*"
BASE = "base_1 ref_servo_j1_1 tap_j1_* m2_imu_* " + BOARDS + " " + IMU

THUMBS = {   # catalogue picture -> (parts, view)
    "base": ("base_1", BACK), "bracket": ("bracket_1", BACK), "arm": ("arm_1 arm_plate_1", (1, -1.3, 0.3)),
    "servo": ("ref_servo_j1_1", BACK), "horn": ("ref_horn_j1_1", FRONT),
    "s2mini": (BOARDS, BACK), "imu": (IMU, BACK),
    "tap": ("tap_j1_1", (1, 0.6, 0.5)), "m2": ("m2_imu_1", (1, 0.6, 0.5)),
    "hornscrew": ("hs_j1_1", (1, 0.6, 0.5)), "centre": ("ctr_j1", (1, 0.6, 0.5)),
}


def render(P, out, root):
    o = lambda n: os.path.join(out, n + ".png")
    shot(P, o("hero"), old="*", pale=False, view=FRONT, size=(1500, 1500))
    shot(P, o("hero-back"), old="*", pale=False, view=BACK, size=(1500, 1500))
    shot(P, o("map"), pale=False, view=FRONT, size=(1700, 1650), new=[
        (BASE, (0, 0, 0)), (LINK, (0, 34, 18), (0, 0, 0), "none"), (ARM, (0, 70, 40), (0, 0, 0), "none")],
        labels=[("A  base", (-25, 0, 6), (-170, 40)), ("B  link", (0, 50, 80), (-230, -20)),
                ("C  arm", (0, 104, 190), (-200, -10))], lsize=40)
    for name, (pat, view) in THUMBS.items():
        shot(P, o("part-" + name), old=pat, pale=False, view=view, size=(700, 600))
    big = dict(size=(1500, 1150))
    shot(P, o("a1"), old="base_1", new=[(BOARDS, (0, -6, 34))], view=BACK,
         labels=[("USB-C over the tongue", (-11, -41, 8), (-260, 90)), ("clip", (-25, -18, 6), (-190, -30))], **big)
    shot(P, o("a2"), old="base_1 " + BOARDS, new=[(IMU, (0, 0, 30)), ("m2_imu_*", (0, 0, 52))], view=BACK,
         labels=[("X arrow this way", (25, -18, 6), (190, 50))], **big)
    shot(P, o("a3"), old="base_1 m2_imu_* " + BOARDS + " " + IMU, new=[("ref_servo_j1_1", (0, 42, 0)), ("tap_j1_*", (0, 66, 0))],
         view=FRONT, labels=[("cable end down", (0, 30, 9), (-240, 80)), ("shaft at the top", (0, 55, 30), (-250, -60))], **big)
    shot(P, o("b1"), old="bracket_1", new=[("ref_servo_j2_1", (0, 44, 0), (0, 0, 0), "one"), ("tap_j2_*", (0, 70, 0))], view=FRONT,
         labels=[("shaft at the bottom", (0, 62, 70), (-270, 60))], **big)
    shot(P, o("b2"), old="bracket_1 ref_servo_j2_1 tap_j2_*", new=[("ref_horn_j1_1", (0, -30, 0)), ("hs_j1_*", (0, -50, 0))], view=BACK,
         labels=[("horn arm points up", (0, -17, 46), (230, -40))], **big)
    shot(P, o("c1"), old="arm_1 arm_plate_1", new=[("ref_horn_j2_1", (0, -30, 0)), ("hs_j2_*", (0, -50, 0))], view=BACK,
         labels=[("horn arm points to the tip", (0, 0, 86), (300, -30))], size=(1500, 1500))
    done_a = BASE
    shot(P, o("d1"), old=done_a, new=[(LINK, (0, 40, 0), (0, 0, 0), "one"), ("ctr_j1", (0, 78, 0))], view=FRONT,
         labels=[("bracket straight up", (0, 54, 82), (-280, -30))], size=(1500, 1400))
    shot(P, o("d2"), old=done_a + " ctr_j1 " + LINK, new=[(ARM, (0, 40, 0), (0, 0, 0), "one"), ("ctr_j2", (0, 80, 0))], view=FRONT,
         labels=[("arm straight up", (0, 73, 172), (-260, 10))], size=(1500, 1700))
    shot(P, o("done"), old="*", pale=False, view=FRONT, size=(1300, 1500))
