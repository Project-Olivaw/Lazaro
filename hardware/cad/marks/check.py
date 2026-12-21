"""Checks the marked arm against the plain one; prints a report (pasted into ../CAD_REPORT.md).

    cd hardware/cad/marks && uv run --python 3.12 --with cadquery --with fonttools --with shapely --with trimesh --with rtree python check.py

1. the print transform in marks.py reproduces ../stl/arm-plain.stl from ../stl/arm-plain.step;
2. solids valid, STLs watertight and consistently wound, same bed footprint;
3. volume, solid PLA mass and centre of mass, plain vs marked;
4. clearances: the name cut to every other feature of the arm, wall left under it, the plate to the
   horn pocket and the bar's edges;
5. the plate (the only added material) against every other part over J1, J2 in -90..90 deg, 15 deg steps.
"""
import math

import cadquery as cq
import numpy as np
import trimesh
from OCP.BRepExtrema import BRepExtrema_DistShapeShape

import marks
from build import ASM, STL

PLA = 1.24e-3          # g / mm^3 (solid; the lettering sits in solid skin layers)
J1 = cq.Vector(0, 0, 30)
J2 = cq.Vector(0, 0, 70)


def dist(a, b):
    d = BRepExtrema_DistShapeShape(a.wrapped, b.wrapped)
    d.Perform()
    return d.Value()


def rot(shape, centre, deg):
    """Rotate about the axis +Y through `centre` (positive tips +Z towards +X, as in the sim)."""
    return shape.rotate(centre, centre + cq.Vector(0, 1, 0), deg)


def check_print_transform(plain):
    ref = trimesh.load(STL / "arm-plain.stl")
    pts = np.array([v.toTuple() for v in marks.to_print(plain).Vertices()])
    _, d, _ = trimesh.proximity.closest_point(ref, pts)
    print(f"1. print transform: {len(pts)} STEP vertices -> arm-plain.stl, max distance {d.max():.4f} mm")
    assert d.max() < 0.01


def check_meshes(fused):
    print(f"2. arm.step solid valid: {fused.isValid()}, solids: {len(fused.Solids())}")
    for n in ("arm-plain.stl", "arm.stl"):
        m = trimesh.load(STL / n)
        bed = m.vertices[:, 2] < 1e-3
        fp = m.vertices[bed][:, :2]
        print(f"   {n}: watertight {m.is_watertight}, winding consistent {m.is_winding_consistent}, "
              f"volume {m.volume:.1f} mm3, {len(m.faces)} triangles, bounds {np.round(m.bounds, 2).tolist()}, "
              f"bed footprint x {fp[:, 0].min():.2f}..{fp[:, 0].max():.2f} y {fp[:, 1].min():.2f}..{fp[:, 1].max():.2f}")
        assert m.is_watertight and m.is_winding_consistent


def check_mass(plain, body, plate, fused):
    print("3. mass (solid PLA 1.24 g/cm3):")
    for n, s in (("plain arm", plain), ("name cut", body), ("plate", plate), ("marked arm", fused)):
        c = cq.Shape.centerOfMass(s)
        print(f"   {n:13s} {s.Volume():8.1f} mm3 {s.Volume() * PLA:6.3f} g  COM ({c.x:.2f}, {c.y:.2f}, {c.z:.2f})")
    for n, dv in (("name", body.Volume() - plain.Volume()), ("total", fused.Volume() - plain.Volume())):
        print(f"   change, {n}: {dv:+.1f} mm3 = {dv * PLA:+.3f} g")


def check_clearances(plain, body, plate):
    cut, _, _ = marks.name_cut()
    front = [f for f in plain.Faces() if f.geomType() == "PLANE" and abs(f.Center().y - marks.FRONT_Y) < 1e-6
             and f.normalAt().y > 0.99]
    others = [f for f in plain.Faces() if f not in front]
    near = min(others, key=lambda f: dist(cut, f))
    print(f"4. name: nearest other feature of the arm {dist(cut, near):.2f} mm away ({near.geomType()} at "
          f"{tuple(round(v, 1) for v in near.Center().toTuple())}); wall under the deboss "
          f"{marks.FRONT_Y - marks.DEPTH - 30.0:.1f} mm")
    holes = [f for f in plain.Faces() if f.geomType() == "CYLINDER"]
    print(f"   name to the nearest hole or round: {min(dist(cut, f) for f in holes):.2f} mm")
    pocket = [f for f in plain.Faces() if f.geomType() == "PLANE" and abs(f.Center().y - 31.5) < 1e-6]
    bb = plate.BoundingBox()
    print(f"   plate: z {bb.zmin:.2f}..{bb.zmax:.2f}, x {bb.xmin:.2f}..{bb.xmax:.2f}, y {bb.ymin:.2f}..{bb.ymax:.2f}; "
          f"to the horn pocket floor {dist(plate, pocket[0]):.2f} mm")


def check_sweep(plate):
    asm = cq.Assembly.importStep(str(ASM))
    parts = {c.name: c.obj.moved(c.loc) for c in asm.children}
    fixed = {k: parts[k] for k in ("base:1", "ref_servo_j1:1")}
    link = {k: parts[k] for k in ("bracket:1", "ref_horn_j1:1", "ref_servo_j2:1")}
    worst = {}
    for a1 in range(-90, 91, 15):
        for a2 in range(-90, 91, 15):
            p = rot(rot(plate, J2, a2), J1, a1)
            targets = dict(fixed)
            targets.update({k: rot(v, J1, a1) for k, v in link.items()})
            for k, v in targets.items():
                d = dist(p, v)
                if d < worst.get(k, (math.inf,))[0]:
                    worst[k] = (d, a1, a2)
    print("5. plate clearance over J1, J2 = -90..90 deg (15 deg steps), smallest per part:")
    for k, (d, a1, a2) in sorted(worst.items(), key=lambda kv: kv[1][0]):
        print(f"   {k:16s} {d:6.2f} mm at J1 {a1:+d}, J2 {a2:+d}")
    assert min(d for d, _, _ in worst.values()) > 0.5


def main():
    plain = cq.importers.importStep(str(STL / "arm-plain.step")).val()
    body, plate, fused, info = marks.build(STL / "arm-plain.step")
    print("layout:", {k: round(v, 2) for k, v in info.items()})
    check_print_transform(plain)
    check_meshes(fused)
    check_mass(plain, body, plate, fused)
    check_clearances(plain, body, plate)
    check_sweep(plate)


if __name__ == "__main__":
    main()
