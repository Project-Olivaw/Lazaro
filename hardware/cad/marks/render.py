"""Close-ups of the arm's lettering, drawn with the assembly manual's renderer (brand colours).

    cd hardware/cad/marks && uv run --python 3.12 --with cadquery-ocp --with pyvista --with pillow \
        --with numpy --with trimesh python render.py

Writes ../renders/lazaro-mark-name.png (front face), lazaro-mark-plate.png (back face), both with
the arm turned level so the text reads left to right, and lazaro-mark-print.png: the arm as it
lies on the bed (from above: the plate; from below, through the bed: the name).
"""
import math
import sys
import tempfile
from pathlib import Path

import numpy as np
import pyvista as pv
import trimesh
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
CAD = HERE.parent
TOOLS = CAD.parents[1] / "docs/manual/tools"
sys.path.insert(0, str(TOOLS))
import scene
import step2mesh

OUT = CAD / "renders"


def turn_y(deg, centre):
    """4 x 4: rotate about +Y through `centre`."""
    a = math.radians(deg)
    r = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
    t = np.eye(4)
    t[:3, :3] = r
    t[:3, 3] = np.array(centre) - r @ np.array(centre)
    return t


def clip(parts, z0, z1):
    return {n: m.clip_box((-50, 50, -60, 60, z0, z1), invert=False) for n, m in parts.items()}


def main():
    with tempfile.TemporaryDirectory() as tmp:
        step2mesh.convert(str(CAD / "lazaro-assembly.step"), tmp)
        parts = scene.load(tmp)
    arm = {n: parts[n] for n in ("arm_1", "arm_plate_1")}
    mid = (0, 33, 117)
    # front: reading direction +Z goes to the viewer's right (-X) after -90 deg about Y
    scene.shot(clip(arm, 100, 153), str(OUT / "lazaro-mark-name.png"), old="*", pale=False,
               view=(0.0, 1.0, 0.35), turn=turn_y(-90, mid), size=(2600, 1000), zoom=2.2)
    scene.shot(clip(arm, 86, 172), str(OUT / "lazaro-mark-plate.png"), old="*", pale=False,
               view=(0.0, -1.0, 0.35), turn=turn_y(90, mid), size=(3000, 1000), zoom=2.4)
    # print orientation, from the STL itself
    m = trimesh.load(CAD / "stl/arm.stl")
    above = m.triangles_center[:, 2] > 6.0 + 1e-3          # printed after the change to white

    def sub(sel):
        f = m.faces[sel]
        return pv.PolyData(m.vertices, np.hstack([np.full((len(f), 1), 3), f]).ravel()).clean()
    p = {"arm_1": sub(~above), "arm_plate_1": sub(above)}
    top = scene.shot(p, str(OUT / "_top.png"), old="*", pale=False, view=(0, 0, 1), up=(-1, 0, 0), size=(2600, 600), zoom=2.6)
    bot = scene.shot(p, str(OUT / "_bottom.png"), old="*", pale=False, view=(0, 0, -1), up=(1, 0, 0), size=(2600, 600), zoom=2.6)
    a, b = Image.open(top).convert("RGB"), Image.open(bot).convert("RGB")
    font = ImageFont.truetype(scene.FONT, 30)
    cap = 50
    sheet = Image.new("RGB", (max(a.width, b.width), a.height + b.height + 2 * cap + 20), "white")
    d = ImageDraw.Draw(sheet)
    d.text((24, 8), "On the bed, from above (the slicer's view): the plate, printed last", font=font, fill=scene.INK)
    sheet.paste(a, (0, cap))
    y = cap + a.height + 20
    d.text((24, y + 8), "From below, through the bed: the name, sunk into the bed face", font=font, fill=scene.INK)
    sheet.paste(b, (0, y + cap))
    sheet.convert("P", palette=Image.ADAPTIVE, colors=128).save(OUT / "lazaro-mark-print.png", optimize=True)
    Path(top).unlink()
    Path(bot).unlink()


if __name__ == "__main__":
    main()
