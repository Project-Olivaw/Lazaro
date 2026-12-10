# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
"""Loads the meshes and draws one manual picture: placed parts pale, new parts in colour, lifted
off along the way they go on, with arrows and labels drawn on top."""
import fnmatch, json, os
import numpy as np
import pyvista as pv
from PIL import Image, ImageDraw, ImageFont
import project

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "..", "latex", "fonts", "SourceSansPro-Bold.otf")
SS = 2                                   # render at twice the size, then scale down
BLUE, INK = (31, 95, 191), (30, 40, 48)

# Colour by name prefix; first match wins. A project's own list (project.COLORS) is searched first.
# Screw colours code the length (the legend page of the manual explains it).
COLORS = list(getattr(project, "COLORS", [])) + [
    ("scr6_", "#d84f9f"), ("scr8_", "#2f7de1"), ("scr10_", "#7a52c7"), ("scr12_", "#2e9e4f"), ("scr16_", "#f0a500"),
    ("scr20_", "#d7263d"), ("wsh", "#e9edf1"), ("ins_", "#d9a514"), ("nut_", "#aab3bb"), ("brg_", "#cfd6dc"),
]


def color_of(name):
    for pre, c in COLORS:
        if name.startswith(pre):
            return c
    return "#999999"


def load(meshdir):
    """name -> mesh for every part of the STEP file, plus whatever project.extra_parts() adds
    (screws, boards and other bought parts the STEP file does not carry)."""
    parts = {}
    for e in json.load(open(os.path.join(meshdir, "index.json"))):
        parts[e["name"]] = pv.read(os.path.join(meshdir, e["file"]))
    extra = getattr(project, "extra_parts", None)
    if extra:
        parts.update(extra(parts))
    return parts


def pick(parts, patterns):
    """Names matching any of the space-separated glob patterns, in dictionary order."""
    pats = patterns.split() if isinstance(patterns, str) else list(patterns)
    return [n for n in parts if any(fnmatch.fnmatchcase(n, p) for p in pats)]


def _pale(hexc, k=0.62):
    c = np.array(pv.Color(hexc).float_rgb)
    return tuple(c + (1 - c) * k)


def _add(pl, mesh, color, edges=True):
    pl.add_mesh(mesh, color=color, smooth_shading=True, split_sharp_edges=True, feature_angle=35,
                ambient=0.38, diffuse=0.72, specular=0.12,
                silhouette=dict(color="#1e2830", line_width=2.2 * SS, feature_angle=None))
    if edges:
        e = mesh.extract_feature_edges(feature_angle=38, boundary_edges=False, manifold_edges=False)
        if e.n_cells:
            pl.add_mesh(e, color="#1e2830", line_width=0.9 * SS)


def _arrow(d, a, b, color=BLUE, w=7):
    a, b = np.array(a, float), np.array(b, float)
    v = b - a
    n = np.linalg.norm(v)
    if n < 24:
        return
    u = v / n
    p = np.array([-u[1], u[0]])
    head = min(26.0, n * 0.45)
    base = b - u * head
    for col, ww, hh in (((255, 255, 255), w + 6, 5), (color, w, 0)):
        d.line([tuple(a), tuple(base)], fill=col, width=ww)
        r = ww / 2
        d.ellipse([a[0] - r, a[1] - r, a[0] + r, a[1] + r], fill=col)
        d.polygon([tuple(b + u * hh), tuple(base + p * (head * 0.55 + hh) - u * hh),
                   tuple(base - p * (head * 0.55 + hh) - u * hh)], fill=col)


def _label(d, xy, text, anchor=None, size=30):
    """A pill with text. With `anchor` a leader line runs from the pill to that point."""
    f = ImageFont.truetype(FONT, size)
    x0, y0, x1, y1 = d.textbbox((0, 0), text, font=f)
    w, h = x1 - x0 + 26, size + 18
    bx = (xy[0] - w / 2, xy[1] - h / 2, xy[0] + w / 2, xy[1] + h / 2)
    if anchor is not None:
        d.line([tuple(xy), tuple(anchor)], fill=INK, width=3)
        d.ellipse([anchor[0] - 6, anchor[1] - 6, anchor[0] + 6, anchor[1] + 6], fill=INK)
    d.rounded_rectangle(bx, radius=h / 2, fill=(255, 255, 255), outline=INK, width=3)
    d.text((xy[0], xy[1] - 1), text, font=f, fill=INK, anchor="mm")


def shot(parts, out, new=(), old="", view=(1, -1.2, 0.8), up=(0, 0, 1), size=(1500, 1050),
         labels=(), arrows=(), turn=None, zoom=1.0, pale=True, ghost="", lsize=None):
    """new: [(patterns, lift, shift)] parts drawn in colour at their place plus `shift` (optional),
    lifted by `lift`, with an arrow back to their place. A fourth element sets the arrows:
    "one" for the group (default), "each" for one per part, "none".
    old: patterns already in place. turn: 4x4 matrix applied to everything (leg on the bench).
    labels: [(text, world point, (dx, dy) pixels)]. arrows: [(world from, world to)]."""
    T = np.eye(4) if turn is None else np.array(turn, float)
    lsize = lsize or max(26, int(size[0] * 0.025))

    def tf(m, off=(0, 0, 0)):
        m = m.transform(T, inplace=False)
        return m.translate(off, inplace=False)

    def pt(p):
        return (T @ np.array([p[0], p[1], p[2], 1.0]))[:3]
    pl = pv.Plotter(off_screen=True, window_size=(size[0] * SS, size[1] * SS))
    pl.set_background("white")
    pl.enable_parallel_projection()
    newnames, auto = set(), []
    for item in new:
        pats, off = item[0], np.array(item[1], float)
        shift = np.array(item[2], float) if len(item) > 2 else np.zeros(3)
        names = pick(parts, pats)
        newnames.update(names)
        group = [tf(parts[n], shift) for n in names]
        for n, m in zip(names, group):
            _add(pl, m.translate(off, inplace=False), color_of(n))
        mode = item[3] if len(item) > 3 else "one"
        dist = np.linalg.norm(off)
        if dist > 0 and group and mode != "none":
            u = off / dist
            for g in ([group] if mode == "one" else [[m] for m in group]):
                pts = np.vstack([m.points for m in g])
                t = pts @ u
                c = pts.mean(axis=0)
                c = c - u * (c @ u)
                auto.append((c + u * (t.min() + dist - 1.0), c + u * (t.max() + 1.0)))
    for n in pick(parts, old):
        if n not in newnames:
            _add(pl, tf(parts[n]), _pale(color_of(n)) if pale else color_of(n))
    for n in pick(parts, ghost):
        pl.add_mesh(tf(parts[n]), color="#c9d3dc", opacity=0.25)
    pl.remove_all_lights()
    for pos, inten in (((1, -1.5, 2.2), 0.95), ((-1.5, -0.4, 0.8), 0.45), ((0.3, 1.5, 0.6), 0.3)):
        light = pv.Light(position=pos, focal_point=(0, 0, 0), intensity=inten, light_type="camera light")
        light.positional = False
        pl.add_light(light)
    b = np.array(pl.bounds)
    c = np.array([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2])
    pl.camera.focal_point = c
    pl.camera.position = c + np.array(view, float) / np.linalg.norm(view) * 2000
    pl.camera.up = up
    pl.reset_camera()
    pl.camera.zoom(zoom)
    raw = Image.fromarray(pl.screenshot(return_img=True))
    ren, H, M = pl.renderer, size[1] * SS, 320 * SS          # M: white margin so labels can sit outside
    img = Image.new("RGB", (raw.width + 2 * M, raw.height + 2 * M), "white")
    img.paste(raw, (M, M))

    def px(p):
        ren.SetWorldPoint(float(p[0]), float(p[1]), float(p[2]), 1.0)
        ren.WorldToDisplay()
        x, y, _ = ren.GetDisplayPoint()
        return np.array([x + M, H - y + M])
    d = ImageDraw.Draw(img)
    for a, b2 in auto:
        _arrow(d, px(a), px(b2), w=7 * SS // 2 * 2)
    for a, b2 in arrows:
        _arrow(d, px(pt(a)), px(pt(b2)), w=7 * SS // 2 * 2)
    for text, p, (dx, dy) in labels:
        a = px(pt(p))
        xy = a + np.array([dx, dy]) * SS
        _label(d, xy, text, anchor=a if (dx or dy) else None, size=lsize * SS)
    pl.close()
    arr = np.asarray(img)
    ys, xs = np.where(arr.min(axis=2) < 250)
    pad = 24 * SS
    box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad, arr.shape[1]), min(ys.max() + pad, arr.shape[0]))
    img = img.crop(box)
    img = img.resize((img.width // SS, img.height // SS), Image.LANCZOS)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.convert("P", palette=Image.ADAPTIVE, colors=128).save(out, optimize=True)
    return out
