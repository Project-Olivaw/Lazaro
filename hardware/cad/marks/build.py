"""Writes the marked arm: ../stl/arm.step (robot frame), ../stl/arm.stl (print orientation), the
arm in ../lazaro-assembly.step (body and plate as two occurrences, so the manual draws the plate in
its print colour) and the arm object in ../3D-Print/model.3mf.

    cd hardware/cad/marks && uv run --python 3.12 --with cadquery --with fonttools --with shapely --with trimesh python build.py

Reads only ../stl/arm-plain.step (the Fusion export, unchanged), so it can be run again at will.
"""
import json
import re
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

import cadquery as cq
import numpy as np
import trimesh

import marks

CAD = Path(__file__).resolve().parents[1]
STL = CAD / "stl"
ASM = CAD / "lazaro-assembly.step"
MF = CAD / "3D-Print/model.3mf"
sys.path.insert(0, str(marks.REPO / "docs/manual/tools"))
import kit_colors

TOL, ANG = 0.02, 0.2   # STL chord and angle tolerance (mm, rad): well under a 0.4 mm nozzle


def color(name):
    return cq.Color(kit_colors.resolve(name))


def write_parts(fused):
    fused.exportStep(str(STL / "arm.step"), write_pcurves=False)   # pcurves would make it 3 MB
    cq.exporters.export(cq.Workplane().add(marks.to_print(fused)), str(STL / "arm.stl"),
                        tolerance=TOL, angularTolerance=ANG)


def write_assembly(body, plate):
    """Same occurrences and places as the Fusion assembly; arm:1 becomes the marked body and the
    plate is added as arm_plate:1. Printed parts take their spool's brand colour."""
    old = cq.Assembly.importStep(str(ASM))
    new = cq.Assembly(name="lazaro")
    spool = {"base": "print_white", "bracket": "print_white", "arm": "print_orange"}
    for c in old.children:
        if c.name.startswith("arm_plate"):
            continue
        obj = body if c.name == "arm:1" else c.obj
        loc = cq.Location() if c.name == "arm:1" else c.loc
        key = c.name.split(":")[0]
        col = color(spool[key]) if key in spool else c.color
        new.add(obj, name=c.name, loc=loc, color=col)
    new.add(plate, name="arm_plate:1", color=color("print_white"))
    new.export(str(ASM), write_pcurves=False)


def update_3mf(stl_path):
    """Replace the arm object's mesh in the Bambu Studio project. The project stores each object
    centred on its source offset (model_settings.config); the arm keeps its offset and place on
    the plate, so it only grows 0.6 mm upwards. Thumbnails are not redrawn."""
    m = trimesh.load(stl_path)
    with zipfile.ZipFile(MF) as z:
        files = {n: z.read(n) for n in z.namelist()}
    cfg = files["Metadata/model_settings.config"].decode()
    blk = cfg[cfg.index('value="arm.stl"'):]
    off = np.array([float(re.search(rf'key="source_offset_{a}" value="([^"]+)"', blk).group(1)) for a in "xyz"])
    # the old mesh sat with its bed face at local z = -offset_z; keep that, so the item transform still fits
    v = m.vertices - off
    verts = "\n".join(f'     <vertex x="{x:.6g}" y="{y:.6g}" z="{zz:.6g}"/>' for x, y, zz in v)
    tris = "\n".join(f'     <triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in m.faces)
    name = "3D/Objects/arm.stl_1.model"
    doc = files[name].decode()
    head, tail = doc[:doc.index("<mesh>")], doc[doc.index("</mesh>") + len("</mesh>"):]
    files[name] = (head + "<mesh>\n    <vertices>\n" + verts + "\n    </vertices>\n    <triangles>\n" + tris
                   + "\n    </triangles>\n   </mesh>" + tail).encode()
    tmp = Path(tempfile.mkstemp(suffix=".3mf")[1])
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        for n, data in files.items():
            z.writestr(n, data)
    tmp.chmod(MF.stat().st_mode & 0o777)
    shutil.move(tmp, MF)


def main():
    body, plate, fused, info = marks.build(STL / "arm-plain.step")
    write_parts(fused)
    write_assembly(body, plate)
    update_3mf(STL / "arm.stl")
    print(json.dumps({k: round(v, 2) for k, v in info.items()}, indent=1))


if __name__ == "__main__":
    main()
