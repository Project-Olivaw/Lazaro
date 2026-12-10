# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
"""Simple shapes for bought parts that a STEP file does not carry: screws, washers, inserts, boxes.
A project places them in its own hardware.py."""
import numpy as np
import pyvista as pv


def cyl(p0, p1, dia, n=28):
    p0, p1 = np.array(p0, float), np.array(p1, float)
    return pv.Cylinder(center=(p0 + p1) / 2, direction=p1 - p0, radius=dia / 2,
                       height=float(np.linalg.norm(p1 - p0)), resolution=n).triangulate()


def screw(seat, out, length, washer=True, dia=3.0, head=5.7):
    """Button-head screw (M3 by default). `seat` is the point under the washer (or under the head
    when there is none), `out` the unit vector towards the head."""
    seat, out = np.array(seat, float), np.array(out, float)
    under = seat + out * (0.5 if washer else 0.0)
    parts = {"scr": cyl(under, under + out * head * 0.29, head) + cyl(under - out * length, under, dia)}
    if washer:
        parts["wsh"] = cyl(seat, under, dia + 4.0)
    return parts


def insert(mouth, into, length=5.7):
    """Brass insert whose open end is at `mouth`, pressed along `into`."""
    mouth, into = np.array(mouth, float), np.array(into, float)
    return cyl(mouth, mouth + into * length, 4.6, 20)


def box(x0, x1, y0, y1, z0, z1):
    return pv.Box(bounds=(x0, x1, y0, y1, z0, z1)).triangulate()
