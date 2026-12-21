"""Lázaro's family mark, cut into and added onto the arm exported from Fusion.

    LÁZARO          debossed 0.6 mm into the arm's front face (+Y, the face you see on the cover)
    PROJECT OLIVAW | P12
                    a raised 0.6 mm model plate on the arm's back face (-Y), letters cut through it

The arm prints flat with the front face on the bed (see ../stl/README.md), so the name is a
bed-face deboss (crisp, no supports) and the plate is the last 0.6 mm of the print: change to white
filament at 6.0 mm and the plate comes out white with orange letters.

Everything here is in the robot base frame at the zero pose, the frame of ../stl/arm.step:
x along the swing, y out of the plane of motion (towards the horns), z up. The arm spans
x -5..5, y 30..36, z 62..172; its front face (y = 36) is flat only for |x| <= 4 (1 mm chamfers).
"""
from pathlib import Path

import cadquery as cq
from OCP.gp import gp_Trsf

import glyphs

REPO = Path(__file__).resolve().parents[3]
FONT = str(REPO / "docs/manual/latex/fonts/SairaExpanded-ExtraBold.ttf")   # brand display face (OFL)

DEPTH = 0.6            # deboss depth and plate height: three 0.2 mm layers
CAP_PER_EM = 0.696     # Saira Expanded: cap height / font size (measured)

# --- name on the front face -------------------------------------------------------------------
NAME = "LÁZARO"
NAME_EM = 7.8          # font size; cap height 5.43 mm, the Á 7.07 mm tall (fits the 8 mm flat)
NAME_Z = 126.25        # centre of the free front face: above the horn screw holes (z <= 84.3), below the round tip (z 167)
FRONT_Y = 36.0

# --- model plate on the back face -------------------------------------------------------------
PLATE_TEXT, PLATE_ID = "PROJECT OLIVAW", "P12"
PLATE_EM, ID_EM = 5.75, 7.18   # caps 4.0 mm and 5.0 mm
PLATE_Z0, PLATE_Z1 = 89.0, 166.5   # horn pocket ends at z 86.2, the round tip starts at z 167
PLATE_W = 8.6          # across the 10 mm bar: 0.7 mm of bare orange on each side
PLATE_CUT = 2.0        # the two cut corners (front-top and back-bottom), a sci-fi label
PAD, GAP, SLOT_W, SLOT_H = 1.6, 2.4, 0.9, 6.0
BACK_Y = 30.0


def _text(txt, em, z0, z1):
    """Glyph solids, local frame: x along the reading direction, y up the letters, z in [z0, z1];
    centred on their bounding box in x and y. Returns (solid, width, height)."""
    return glyphs.solid(txt, em, FONT, z0, z1)


def _trsf(rows):
    """A rigid transform from a 3 x 4 row-major matrix [R | t]."""
    t = gp_Trsf()
    t.SetValues(*rows[0], *rows[1], *rows[2])
    return t


def _place(shape, ex, ey, ez, origin):
    """Map the local frame (x reading, y letter-up, z out of the face) onto the robot frame."""
    rows = [(ex[i], ey[i], ez[i], origin[i]) for i in range(3)]
    return shape.moved(cq.Location(_trsf(rows)))


# Seen from the front (+Y) the name reads bottom to top, letter tops towards +X
# (the viewer's left); seen from the back (-Y) the plate reads bottom to top, tops towards -X.
FRONT_FRAME = ((0, 0, 1), (1, 0, 0), (0, 1, 0))
BACK_FRAME = ((0, 0, 1), (-1, 0, 0), (0, -1, 0))


def name_cut():
    """The name's glyphs as a solid to subtract: DEPTH into the front face, 0.2 mm proud of it."""
    g, w, h = _text(NAME, NAME_EM, -DEPTH, 0.2)
    return _place(g, *FRONT_FRAME, (0, FRONT_Y, NAME_Z)), w, h


def _plate_outline(length):
    hl, hw, c = length / 2, PLATE_W / 2, PLATE_CUT
    pts = [(-hl + c, -hw), (hl, -hw), (hl, hw - c), (hl - c, hw), (-hl, hw), (-hl, -hw + c)]
    return cq.Workplane("XY").polyline(pts).close()


def plate():
    """The raised model plate (local z 0..DEPTH out of the back face, 0.01 mm into the arm so the
    union is clean), letters and the divider slot cut through it. Returns (solid, layout)."""
    length = PLATE_Z1 - PLATE_Z0
    body = _plate_outline(length).extrude(DEPTH + 0.01).translate((0, 0, -0.01)).val()
    t, tw, th = _text(PLATE_TEXT, PLATE_EM, -0.1, DEPTH + 0.1)
    p, pw, ph = _text(PLATE_ID, ID_EM, -0.1, DEPTH + 0.1)
    inner = length - 2 * PAD
    used = tw + 2 * GAP + SLOT_W + pw
    if used > inner + 1e-6:
        raise SystemExit(f"plate text needs {used:.2f} mm, the plate has {inner:.2f}")
    spare = (inner - used) / 2                     # split evenly before and after the text
    x0 = -length / 2 + PAD + spare
    t = t.moved(cq.Location(cq.Vector(x0 + tw / 2, 0, 0)))
    xs = x0 + tw + GAP + SLOT_W / 2
    slot = cq.Workplane("XY").box(SLOT_W, SLOT_H, DEPTH + 0.2, centered=(True, True, False)) \
        .translate((xs, 0, -0.1)).val()
    p = p.moved(cq.Location(cq.Vector(xs + SLOT_W / 2 + GAP + pw / 2, 0, 0)))
    body = body.cut(t).cut(slot).cut(p)
    zc = (PLATE_Z0 + PLATE_Z1) / 2
    placed = _place(body, *BACK_FRAME, (0, BACK_Y, zc))
    layout = {"length": length, "text_w": tw, "text_h": th, "id_w": pw, "id_h": ph, "spare": spare}
    return placed, layout


def build(plain_step):
    """Returns (arm body with the name cut, the plate, the printable arm = both fused, info)."""
    arm = cq.importers.importStep(str(plain_step)).val()
    cut, nw, nh = name_cut()
    body = arm.cut(cut).clean()
    pl, layout = plate()
    fused = body.fuse(pl).clean()
    info = dict(name_w=nw, name_h=nh, name_cap=NAME_EM * CAP_PER_EM,
                plate_cap=PLATE_EM * CAP_PER_EM, id_cap=ID_EM * CAP_PER_EM, **layout)
    return body, pl, fused, info


# Print orientation of the arm (matches ../stl/arm-plain.stl): front face on the bed, round tip
# towards +Y. (x, y, z) -> (x, z - 117, 36 - y).
PRINT = ((1, 0, 0, 0), (0, 0, 1, -117.0), (0, -1, 0, FRONT_Y))


def to_print(shape):
    return shape.moved(cq.Location(_trsf(PRINT)))
