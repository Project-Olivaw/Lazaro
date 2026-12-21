"""Text as clean CadQuery solids.

CadQuery's own text() builds each glyph straight from the font's contours. Saira Expanded's "R" is
drawn as two overlapping contours, which gives an invalid solid that breaks the boolean (the arm
came out with a negative volume). Here the contours are read with fontTools, flattened to
polylines, merged with shapely (non-zero fill, so overlaps join), and only then extruded.
"""
import math
from functools import cache

import cadquery as cq
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from shapely.geometry import Polygon
from shapely.ops import unary_union

STEPS = 10      # segments per curve while merging; a 6 mm letter's curves are under 4 mm long
CORNER = 25     # degrees: a sharper turn ends a spline
LONG = 0.5      # mm: a longer segment is a straight line, never part of a spline
SIMPLIFY = 0.01  # mm: points closer than this to the outline are dropped before the splines


class _Flatten(BasePen):
    def __init__(self, glyphset):
        super().__init__(glyphset)
        self.contours, self.cur = [], []

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        for i in range(1, STEPS + 1):
            t = i / STEPS
            a, b, c = (1 - t) ** 2, 2 * (1 - t) * t, t * t
            self.cur.append((a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]))

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for i in range(1, STEPS + 1):
            t = i / STEPS
            a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
            self.cur.append(tuple(a * p0[k] + b * p1[k] + c * p2[k] + d * p3[k] for k in (0, 1)))

    def _closePath(self):
        if len(self.cur) > 2:
            self.contours.append(self.cur)
        self.cur = []

    _endPath = _closePath


@cache
def _font(path):
    return TTFont(path)


def outline(text, size, path):
    """The text as a shapely (Multi)Polygon in mm, baseline at y = 0, starting at x = 0.
    Advance widths from the font, no kerning (none of these letter pairs needs it)."""
    f = _font(path)
    gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f["hmtx"]
    k = size / f["head"].unitsPerEm
    shapes, x = [], 0.0
    for ch in text:
        g = cmap[ord(ch)]
        pen = _Flatten(gs)
        gs[g].draw(pen)
        polys = [Polygon([(x + px * k, py * k) for px, py in c]) for c in pen.contours]
        # TrueType: filled contours run clockwise, counters anticlockwise
        solid = [p for p in polys if p.exterior.is_ccw is False]
        holes = [p for p in polys if p.exterior.is_ccw is True]
        glyph = unary_union([p.buffer(0) for p in solid])
        if holes:
            glyph = glyph.difference(unary_union([p.buffer(0) for p in holes]))
        if not glyph.is_empty:
            shapes.append(glyph)
        x += hmtx[g][0] * k
    return unary_union(shapes)


def _edges(pts):
    """Edges of one closed ring: a line for each straight run, a spline through each curved run
    (split at corners sharper than CORNER degrees and at straight segments), so the STEP keeps one face per stroke side."""
    n = len(pts)

    def turn(i):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]
        u, v = (b[0] - a[0], b[1] - a[1]), (c[0] - b[0], c[1] - b[1])
        return abs(math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])))
    def seg(i):
        a, b = pts[i], pts[(i + 1) % n]
        return math.hypot(b[0] - a[0], b[1] - a[1])
    # a sharp turn, or either end of a long straight segment, ends a spline (no waves on straights)
    corners = [i for i in range(n) if turn(i) > CORNER or seg(i) > LONG or seg(i - 1) > LONG]
    vec = [cq.Vector(x, y, 0) for x, y in pts]
    if not corners:
        return [cq.Edge.makeSpline(vec, periodic=True)]
    out = []
    for k, i in enumerate(corners):
        j = corners[(k + 1) % len(corners)]
        run = [vec[(i + m) % n] for m in range(((j - i) % n or n) + 1)]
        out.append(cq.Edge.makeLine(run[0], run[1]) if len(run) == 2 else cq.Edge.makeSpline(run))
    return out


def _wire(coords, x0, y0):
    pts = [(px - x0, py - y0) for px, py in list(coords)[:-1]]
    return cq.Wire.assembleEdges(_edges(pts))


def solid(text, size, path, z0, z1):
    """Extruded text, z in [z0, z1], centred on its bounding box in x and y.
    Returns (shape, width, height)."""
    geom = outline(text, size, path)
    minx, miny, maxx, maxy = geom.bounds
    cx, cy = (minx + maxx) / 2, (miny + maxy) / 2
    polys = list(geom.geoms) if hasattr(geom, "geoms") else [geom]
    out = []
    for p in polys:
        p = p.simplify(SIMPLIFY, preserve_topology=True)
        face = cq.Face.makeFromWires(_wire(p.exterior.coords, cx, cy),
                                     [_wire(i.coords, cx, cy) for i in p.interiors])
        out.append(cq.Solid.extrudeLinear(face, cq.Vector(0, 0, z1 - z0)).moved(cq.Location(cq.Vector(0, 0, z0))))
    return cq.Compound.makeCompound(out), maxx - minx, maxy - miny
