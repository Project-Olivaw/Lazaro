"""Olivaw makerkit file: change it in olivaw-makerkit/kit/print, then `kit apply`. Ready OrcaSlicer files from a list of parts.

    cd hardware/print && ./print.sh            reads print.toml, writes <spool>/<number>-<step>.3mf and PRINT.md, and slices every bed

    python3 olivaw_print/make.py one part.stl --spool "black PETG" --use strong       one STL, no project: writes the .3mf in this folder

Open a file, slice, upload, print: the settings are inside. Numbers are the order to print in. A bed longer than max_hours is split.
print.toml: see the starter's comments. Files this script wrote before are replaced; nothing else is touched.
"""
import argparse
import json
import math
import os
import pathlib
import re
import sys
import tempfile
import tomllib

sys.dont_write_bytecode = True                                  # no __pycache__ in the project
import orca

try:
    import numpy as np
    import trimesh
except ImportError:                                             # print.sh and `one` bring them, through uv
    np = None

HERE = pathlib.Path(__file__).resolve().parent; PRINT = HERE.parent; HARDWARE = PRINT.parent
C = {}                                                          # print.toml, or the same made from the options of `one`
BED, MARGIN, GAP, MAX_H = 220.0, 7.0, 8.0, 235.0                # mm: the KE's bed, air at its edge, air between parts, height
COLOUR = {"black": "#111827", "white": "#FFFFFF", "orange": "#FF5A00", "red": "#DC2626", "yellow": "#FFCC00", "ice blue": "#9AD8EC", "brown": "#6B432A"}
PLASTICS = sorted(orca.P["filament"], key=len, reverse=True)
KNOWN = {"stl", "qty", "spool", "use", "step", "optional", "swap_mm", "swap_to", "infill", "walls", "supports", "brim", "turn", "note", "set"}
NEEDED = ("stl", "spool", "use", "step")


def spool(s):
    """'black PETG' -> (black, PETG)."""
    p = next(p for p in PLASTICS if s.endswith(" " + p)); return s[:-len(p) - 1], p


def check():
    """Every mistake in print.toml at once, before anything is written."""
    bad = ["unknown key %r at the top; it has max_hours, status, steps and part" % k for k in C if k not in ("max_hours", "status", "steps", "part")]
    if not C.get("part"):
        bad.append("there is no [[part]]")
    for i, p in enumerate(C.get("part", []), 1):
        at = "part %d (%s): " % (i, p.get("stl", "no stl"))
        bad += [at + "unknown key %r; the keys are %s" % (k, ", ".join(sorted(KNOWN))) for k in p if k not in KNOWN] + [at + "%s is missing" % k for k in NEEDED if k not in p]
        if "stl" in p and not (HARDWARE / p["stl"]).is_file():
            bad.append(at + "no such file" + ("" if os.path.isabs(p["stl"]) else "; the path starts at the folder %s/" % HARDWARE.name))
        if "use" in p and p["use"] not in orca.P["process"]:
            bad.append(at + "unknown use %r; presets.toml has %s" % (p["use"], ", ".join(orca.P["process"])))
        if "spool" in p and not any(p["spool"].endswith(" " + q) for q in PLASTICS):
            bad.append(at + "unknown spool %r; write a colour, a space, then one of %s" % (p["spool"], ", ".join(PLASTICS)))
        if ("swap_mm" in p) != ("swap_to" in p):
            bad.append(at + "swap_mm and swap_to go together")
        bad += [at + "OrcaSlicer has no setting called %s" % k for k in p.get("set", {}) if k not in orca.BASE]
        if not isinstance(p.get("qty", 1), int) or p.get("qty", 1) < 1:
            bad.append(at + "qty is a whole number, 1 or more")
    if not pathlib.Path(orca.ORCA).is_file():
        bad.append("OrcaSlicer is not at %s; install it, or set ORCA to its program file" % orca.ORCA)
    if bad:
        sys.exit("Nothing was changed. Fix this first:\n" + "\n".join("- " + b for b in bad))
    for s in set(C.get("steps", {})) - {p["step"] for p in C["part"]}:
        print("note: [steps] has %r, but no part uses that step" % s)


def order(key):
    """Step 10 comes after step 2."""
    n = re.match(r"\d+", key[0]); return (int(n[0]) if n else 10 ** 6, key)


def slug(s):
    return re.sub(r"[^a-z0-9.-]+", "-", s.lower().replace("+", "").replace(" ", "-")).strip("-")


def lies(p, m):
    """Says when a part barely touches the bed, looks upside down or has an open mesh: the slicer often accepts all three."""
    n, z, a = m.face_normals[:, 2], m.triangles_center[:, 2], m.area_faces; h = m.extents[2]
    foot, air = a[(n < -.99) & (z < .05)].sum(), a[(n < -.75) & (z > .3)].sum(); foot2, air2 = a[(n > .99) & (z > h - .05)].sum(), a[(n > .75) & (z < h - .3)].sum()
    why = ["open mesh"] * (not m.is_watertight) + ["only %.1f mm2 on the bed" % foot] * bool(foot < 4)
    if not p.get("supports"):
        why += ["%.0f mm2 over air and %.0f on the bed" % (air, foot)] * bool(air > 200 and air > 10 * foot) + ["upside down? Turned over: %.0f mm2 over air, not %.0f" % (air2, air)] * bool(air > 200 and air2 < air / 4 and foot2 > foot)
    if why:
        print("look at %s: %s" % (p["stl"], "; ".join(why)))


def load(p):
    m = trimesh.load(HARDWARE / p["stl"], force="mesh")
    for a, axis in zip(p.get("turn", (0, 0, 0)), np.eye(3)):
        if a:
            m.apply_transform(trimesh.transformations.rotation_matrix(math.radians(a), axis))
    m.apply_translation(-m.bounds[0]); use = BED - 2 * MARGIN; w, d, h = m.extents
    if d > w and d <= use:                                      # long side along X packs better in rows
        m.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, (0, 0, 1))); m.apply_translation(-m.bounds[0])
    if max(m.extents[:2]) > use or h > MAX_H:
        sys.exit("Nothing was changed. %s is %.1f x %.1f x %.1f mm as it lies; the most is %.0f x %.0f x %.0f. Turn it (turn = [90, 0, 0]) or cut it in the CAD." % (p["stl"], *m.extents, use, use, MAX_H))
    lies(p, m); return m


def pack(items, gap):
    """Rows, deepest first: beds of (name, mesh, own settings), centred on the plate."""
    use = BED - 2 * MARGIN; beds, x, y, row = [[]], 0.0, 0.0, 0.0
    for n, m, own in sorted(items, key=lambda i: (-i[1].extents[1], -i[1].extents[0], i[0])):
        w, d = m.extents[:2]
        if x + w > use:
            x, y, row = 0.0, y + row + gap, 0.0
        if y + d > use:
            beds.append([]); x = y = row = 0.0
        m = m.copy(); m.apply_translation((x, y, 0)); beds[-1].append((n, m, own)); x += w + gap; row = max(row, d)
    for b in beds:
        mid = (BED - np.max([m.bounds[1][:2] for _, m, _ in b], axis=0)) / 2
        for _, m, _ in b:
            m.apply_translation((*mid, 0))
    return beds


def halves(items, n):
    g = [[] for _ in range(n)]
    for q in sorted(items, key=lambda q: -abs(q[1].volume)):
        min(g, key=lambda b: sum(abs(m.volume) for _, m, _ in b)).append(q)
    return [b for b in g if b]


def group(key, items, tmp):
    """All beds of one step, spool and use: [(parts, slicer's result)]. More air when supports meet, more beds when one takes too long."""
    hours = float(C.get("max_hours", 7))
    step, sp, use, swap, to = key; colour, plastic = spool(sp); gap, n = GAP, 1; conf = orca.settings(use, plastic, COLOUR.get(colour, "#888888"))
    for _ in range(8):
        beds = [b for h in (halves(items, n) if n > 1 else [items]) for b in pack(h, gap)]; res = []
        for b in beds:
            orca.project(tmp, b, conf, swap or None); res.append(orca.slice_project(tmp, use, plastic))
        if any("conflict" in r.get("problem", "") for r in res):
            gap += 6
        elif any(r["ok"] and r["hours"] > hours and len(b) > 1 for r, b in zip(res, beds)):
            n = max(n + 1, math.ceil(sum(r.get("hours", 0) for r in res) / max(hours - .7, hours / 2)))
        else:
            break
    for r, b in zip(res, beds):
        if r["ok"] and r["hours"] > hours:
            print("note: %s takes %s, over max_hours; %s" % (b[0][0], clock(r["hours"]), "one part cannot be split" if len(b) == 1 else "gave up splitting"))
    return list(zip(beds, res))


def paused(r, swap, use):
    """The slicer's result, not ok when the colour pause is not where it was asked for."""
    lh = float(orca.process(use)[1]["layer_height"])
    if swap and r["ok"] and (len(r["pause"]) != 1 or not swap - .01 < r["pause"][0] - lh / 2 < swap + lh + .01):
        return dict(ok=False, problem="the pause for %s mm is at %s (is the part taller than that?)" % (swap, r["pause"] or "no layer"))
    return r


def clock(h):
    return "%dh %02dm" % divmod(round(h * 60), 60)


def grouped():
    """The parts of print.toml by step, spool, use and colour change: what may share a bed."""
    groups = {}
    for p in C["part"]:
        own = {k: v for k, v in (("sparse_infill_density", p.get("infill")), ("wall_loops", p.get("walls")), ("brim_type", p.get("brim"))) if v}
        own["enable_support"] = "1" if p.get("supports") else "0"; own.update({k: str(v) for k, v in p.get("set", {}).items()}); m = load(p); name = pathlib.Path(p["stl"]).stem + (" (optional)" if p.get("optional") else "")
        k = (p["step"], p["spool"], p["use"], p.get("swap_mm", 0), p.get("swap_to", "")); q = p.get("qty", 1)
        groups.setdefault(k, []).extend((name + (" %d" % (i + 1) if q > 1 else ""), m, own) for i in range(q))
    for _, sp, use, _, _ in groups:
        orca.settings(use, spool(sp)[1])                        # stops here when presets.toml has a wrong key
    return groups


def main():
    global C
    if not (PRINT / "print.toml").is_file():
        sys.exit("No print.toml in %s. In a project: bin/kit new <project> print. For one STL: make.py one part.stl --spool ... --use ..." % PRINT.name)
    try:
        C = tomllib.loads((PRINT / "print.toml").read_text())
    except tomllib.TOMLDecodeError as e:
        sys.exit("Nothing was changed. print.toml: %s" % e)
    check(); groups = grouped(); memo = PRINT / "beds.json"; old = json.loads(memo.read_text()) if memo.exists() else []
    for b in old:
        (PRINT / b["file"]).unlink(missing_ok=True)
    rows, bad = [], []; tmp = pathlib.Path(tempfile.mkdtemp(prefix="olivaw-bed-")) / "bed.3mf"
    for key in sorted(groups, key=order):
        step, sp, use, swap, to = key; found = group(key, groups[key], tmp)
        for i, (b, r) in enumerate(found, 1):
            f = "%s/%02d-%s%s%s.3mf" % (slug(sp), len(rows) + 1, slug(step.split(" ", 1)[-1]), "-%d" % i if len(found) > 1 else "", "-pause-for-" + slug(to) if swap else "")
            (PRINT / f).parent.mkdir(exist_ok=True); orca.project(PRINT / f, b, orca.settings(use, spool(sp)[1], COLOUR.get(spool(sp)[0], "#888888")), swap or None)
            r = paused(r, swap, use)
            rows.append(dict(file=f, step=step, spool=sp, use=use, swap_mm=swap, swap_to=to, parts=[n for n, _, _ in b], **r)); print(f, r, flush=True); memo.write_text(json.dumps(rows, indent=1) + "\n")   # after every bed: a stopped run still knows its files
            if not r["ok"] or r["warnings"]:
                bad.append((f, r))
    tmp.unlink(missing_ok=True); tmp.parent.rmdir(); report(rows)
    for d in {pathlib.Path(b["file"]).parent for b in old}:
        if (PRINT / d).is_dir() and not any((PRINT / d).iterdir()):
            (PRINT / d).rmdir()
    if bad:
        sys.exit("Look at these beds before printing:\n" + "\n".join("- %s: %s" % (f, r.get("problem") or "; ".join(r["warnings"])) for f, r in bad))


def report(rows):
    """PRINT.md: what to print, in which order."""
    steps, need = [], {}
    for r in rows:
        if r["step"] not in steps:
            steps.append(r["step"])
        need[r["spool"]] = need.get(r["spool"], 0) + r.get("grams", 0)
    out = ["# Print it", "", C.get("status", "**Sliced, not printed yet.**"), "", "Open a file in [OrcaSlicer](https://github.com/SoftFever/OrcaSlicer), slice, upload, print. The settings are inside, for a Creality Ender-3 V3 KE with a 0.4 mm nozzle; with another printer, pick yours after opening. "
           "Print in the order of the numbers, and never scale a part. Grams and times are the slicer's, supports included.", "", "| Spool | Grams | Beds |", "| --- | --- | --- |"]
    out += ["| %s | %.0f | %d |" % (s, g, sum(r["spool"] == s for r in rows)) for s, g in sorted(need.items())]; out += ["| **All** | **%.0f** | **%d, %s** |" % (sum(need.values()), len(rows), clock(sum(r.get("hours", 0) for r in rows)))]
    for s in steps:
        out += ["", "## " + s, ""] + ([C["steps"][s], ""] if s in C.get("steps", {}) else []) + ["| File | Parts | Preset | Plastic | Time |", "| --- | --- | --- | --- | --- |"]
        for r in (r for r in rows if r["step"] == s):
            count = {}
            for n in r["parts"]:
                b = n.rsplit(" ", 1)[0] if n.rsplit(" ", 1)[-1].isdigit() else n; count[b] = count.get(b, 0) + 1
            extra = " **The printer pauses at %s mm: change to %s, then resume.**" % (r["swap_mm"], r["swap_to"]) if r["swap_mm"] else ""
            extra += "" if r["ok"] else " **Do not print: %s**" % r["problem"].replace("|", "/")
            out.append("| [%s](%s) | %s%s | %s | %s, %.0f g | %s |" % (r["file"], r["file"], ", ".join(n if c == 1 else "%d x %s" % (c, n) for n, c in count.items()), extra, orca.process(r["use"])[0], r["spool"], r.get("grams", 0), clock(r.get("hours", 0))))
    notes = [p for p in C["part"] if p.get("note")]
    out += ["", "## Notes", ""] + ["- `%s`: %s" % (pathlib.Path(p["stl"]).stem, p["note"]) for p in notes] if notes else []
    out += ["", "Made by `olivaw_print/make.py` from [print.toml](print.toml): edit that, then run `./print.sh`. To have the presets in your own OrcaSlicer: close it, then `python3 olivaw_print/orca.py install` (Python 3.11 or newer)."]
    (PRINT / "PRINT.md").write_text("\n".join(out) + "\n")


def options(argv):
    a = argparse.ArgumentParser(prog="make.py one", description="One STL into a ready .3mf, written in this folder. The STL lies as it prints.")
    a.add_argument("stl"); a.add_argument("--spool", required=True, help='colour and plastic: "black PETG"'); a.add_argument("--use", required=True, help=", ".join(orca.P["process"]))
    a.add_argument("--qty", type=int); a.add_argument("--supports", action="store_true", default=None); a.add_argument("--infill", help="60%%"); a.add_argument("--walls"); a.add_argument("--brim", help="outer_only")
    a.add_argument("--turn", type=float, nargs=3, metavar=("X", "Y", "Z"), help="degrees"); a.add_argument("--swap-mm", type=float); a.add_argument("--swap-to")
    p = {k: v for k, v in vars(a.parse_args(argv)).items() if v is not None}; p["stl"] = str(pathlib.Path(p["stl"]).resolve()); return dict(part=[dict(p, step="one")])


def one():
    (key, items), = grouped().items(); tmp = pathlib.Path(tempfile.mkdtemp(prefix="olivaw-bed-")) / "bed.3mf"; found = group(key, items, tmp); p = C["part"][0]; bad = False
    for i, (b, r) in enumerate(found, 1):
        f = "%s-%s-%s%s.3mf" % (pathlib.Path(p["stl"]).stem, slug(p["spool"]), p["use"], "-%d" % i if len(found) > 1 else "")
        r = paused(r, key[3], p["use"]); orca.project(f, b, orca.settings(p["use"], spool(p["spool"])[1], COLOUR.get(spool(p["spool"])[0], "#888888")), key[3] or None); print(f, r); bad = bad or not r["ok"] or r["warnings"]
    tmp.unlink(missing_ok=True); tmp.parent.rmdir(); sys.exit("Look at this before printing." if bad else 0)


if __name__ == "__main__":
    ONE = sys.argv[1:2] == ["one"]
    if ONE:
        C = options(sys.argv[2:]); check()
        if "OLIVAW_GUARD" not in os.environ:                    # start again under the memory cap, with the libraries
            sys.stdout.flush(); os.execv(sys.executable, [sys.executable, str(HERE / "guard.py"), "5", "900", "uv", "run", "-q", "--python", "3.12", "--with", "trimesh,numpy,scipy,networkx", "python", __file__, *sys.argv[1:]])
    if np is None:
        sys.exit("Run ./print.sh in the folder with print.toml: it brings the libraries and the memory cap.")
    one() if ONE else main()
