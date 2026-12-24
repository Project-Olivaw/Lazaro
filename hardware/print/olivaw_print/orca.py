"""Olivaw makerkit file: change it in olivaw-makerkit/kit/print, then `kit apply`. OrcaSlicer projects (.3mf) and presets for an Ender-3 V3 KE.

    python3 orca.py install          adds the presets of presets.toml to your OrcaSlicer. Close the app first. Nothing of yours is changed.

`project` writes a .3mf with the settings inside; `slice_project` slices it with the OrcaSlicer on this computer and reads the settings back.
"""
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time
import tomllib
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
ORCA = os.environ.get("ORCA", "/Applications/OrcaSlicer.app/Contents/MacOS/OrcaSlicer")
USER = pathlib.Path(os.environ.get("ORCA_USER", pathlib.Path.home() / "Library/Application Support/OrcaSlicer/user/default"))
PARENT = "0.20mm Standard @Creality Ender3V3KE"
P = tomllib.loads((HERE / "presets.toml").read_text())
BASE = json.loads((HERE / "ender3-v3-ke.json").read_text())
NOT_SETTINGS = ("name", "parent")


def process(use):
    q = {**P["all"], **P["process"][use]}; name = q.pop("name"); return name, q


def filament(plastic):
    q = dict(P["filament"][plastic]); name, parent = q.pop("name"), q.pop("parent", ""); return name, parent, q


def like(old, v):
    return [v] * max(1, len(old)) if isinstance(old, list) else v


def settings(use, plastic, colour="#FFFFFF"):
    """The printer's full settings with one process preset and one filament."""
    d = json.loads(json.dumps(BASE)); pname, p = process(use); fname, parent, f = filament(plastic)
    for k, v in {**p, **f}.items():
        if k not in d:
            sys.exit("presets.toml: OrcaSlicer has no setting called %r (in %s, %s or all)" % (k, use, plastic))
        d[k] = like(d[k], v)
    d["print_settings_id"], d["filament_settings_id"], d["filament_colour"] = pname, [fname], [colour]
    d["filament_ids"] = [""]                                     # the base file's is one PETG's
    d["inherits_group"] = [PARENT, parent, d["inherits_group"][-1]]
    d["different_settings_to_system"] = [";".join(sorted(p)), ";".join(sorted(k for k in f if parent)), ""]
    return d


def esc(s):
    return str(s).replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")


def project(path, parts, conf, pause=None):
    """parts: (name, mesh placed on the bed, its own settings). pause: height in mm; the printer stops before the first layer whose middle is above it."""
    obj, item, cfg, inst, asm = [], [], [], [], []; one = "1 0 0 0 1 0 0 0 1"
    for i, (name, m, own) in enumerate(parts):
        a, b = 2 * i + 1, 2 * i + 2; c = m.bounds.mean(0); v = m.vertices - c; name = esc(name); at = "%.4f %.4f %.4f" % tuple(c)
        obj.append('<object id="%d" type="model"><mesh><vertices>%s</vertices><triangles>%s</triangles></mesh></object><object id="%d" type="model"><components><component objectid="%d" transform="%s 0 0 0"/></components></object>' % (
            a, "".join('<vertex x="%.4f" y="%.4f" z="%.4f"/>' % tuple(q) for q in v), "".join('<triangle v1="%d" v2="%d" v3="%d"/>' % tuple(t) for t in m.faces), b, a, one))
        item.append('<item objectid="%d" transform="%s %s" printable="1"/>' % (b, one, at))
        cfg.append('<object id="%d"><metadata key="name" value="%s"/><metadata key="extruder" value="1"/>%s<part id="%d" subtype="normal_part"><metadata key="name" value="%s"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/></part></object>' % (
            b, name, "".join('<metadata key="%s" value="%s"/>' % kv for kv in own.items()), a, name))
        inst.append('<model_instance><metadata key="object_id" value="%d"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="%d"/></model_instance>' % (b, 100 + i))
        asm.append('<assemble_item object_id="%d" instance_id="0" transform="%s %s" offset="0 0 0"/>' % (b, one, at))
    head = '<?xml version="1.0" encoding="UTF-8"?>\n'; types = "http://schemas.openxmlformats.org/package/2006/"
    files = {
        "[Content_Types].xml": head + '<Types xmlns="%scontent-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>' % types,
        "_rels/.rels": head + '<Relationships xmlns="%srelationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>' % types,
        "3D/3dmodel.model": head + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-02.08.01.55</metadata>'
        '<metadata name="OrcaSlicer">2.5.4</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><resources>%s</resources><build>%s</build></model>' % ("".join(obj), "".join(item)),
        "Metadata/project_settings.config": json.dumps(conf, indent=1),
        "Metadata/model_settings.config": head + '<config>%s<plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value=""/><metadata key="locked" value="false"/>%s</plate><assemble>%s</assemble></config>' % ("".join(cfg), "".join(inst), "".join(asm))}
    if pause:
        first, lh = float(conf["initial_layer_print_height"]), float(conf["layer_height"]); pause = first + lh * (int((pause - first) / lh + .5 + 1e-6) + 1)
        files["Metadata/custom_gcode_per_layer.xml"] = head + '<custom_gcodes_per_layer><plate><plate_info id="1"/><layer top_z="%.4f" type="1" extruder="1" color="" extra="" gcode="%s"/><mode value="SingleExtruder"/></plate></custom_gcodes_per_layer>' % (pause, conf["machine_pause_gcode"])
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n, t in files.items():
            z.writestr(zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)), t, zipfile.ZIP_DEFLATED)       # a fixed date: the same parts give the same file


def slice_project(path, use, plastic):
    """Slices the file exactly as saved: dict(ok, grams, hours, warnings, problem, pause). Stops if OrcaSlicer used other settings than the preset's."""
    out = pathlib.Path(tempfile.mkdtemp(prefix="olivaw-slice-")); (out / "data" / "system").mkdir(parents=True); r = None
    for _ in range(2):                                          # the command line hangs now and then: one more try
        try:
            r = subprocess.run([ORCA, "--debug", "5", "--datadir", str(out / "data"), "--slice", "0", "--outputdir", str(out), str(path)], cwd=out, capture_output=True, text=True, timeout=240); break
        except subprocess.TimeoutExpired:
            pass
    g = next(iter(out.glob("*.gcode")), None); said = (r.stdout + r.stderr if r else "timeout") + "".join(p.read_text(errors="ignore") for p in out.glob("*.log"))
    if r is None or r.returncode or g is None:
        shutil.rmtree(out, ignore_errors=True); return dict(ok=False, problem=" ".join(dict.fromkeys(re.findall(r"(?:conflicts found|slicing warnings:|nothing to be sliced|outside)[^\n]*", said)))[:300] or said[-300:])
    code = g.read_text(errors="ignore"); back = dict(re.findall(r"^; (\w+) = (.*)$", code, re.M)); wrong = {}
    for k, v in {**process(use)[1], **filament(plastic)[2]}.items():
        if k in back and set(back[k].strip('"').split(",")) != {v}:
            wrong[k] = (v, back[k])
    if wrong:
        sys.exit("OrcaSlicer did not use these settings of presets.toml, as (asked, used): %s" % wrong)
    t = re.search(r"estimated printing time \(normal mode\) *= *([^\n;]+)", code).group(1)
    res = dict(ok=True, grams=round(float(re.search(r"filament used \[g\] *= *([\d.]+)", code).group(1)), 1), hours=round(sum(float(v) * {"d": 24, "h": 1, "m": 1 / 60, "s": 1 / 3600}[u] for v, u in re.findall(r"(\d+)([dhms])", t)), 2),
               warnings=sorted(set(re.findall(r"found slicing warnings: *([^\n]*)", said))), pause=[float(re.findall(r"^;Z:([\d.]+)", code[:m.start()], re.M)[-1]) for m in re.finditer(r"^;PAUSE_PRINT$", code, re.M)])
    shutil.rmtree(out, ignore_errors=True); return res


def install():
    if subprocess.run(["pgrep", "-x", "OrcaSlicer"], capture_output=True).returncode == 0:
        sys.exit("OrcaSlicer is running. Close the app first (it writes its presets when it quits), or wait for the slicing job.")
    todo = [("process", *process(u), PARENT, "print_settings_id") for u in P["process"]] + [("filament", n, v, p, "filament_settings_id") for n, p, v in map(filament, P["filament"]) if p]
    for folder, name, v, parent, sid in todo:
        j = {"from": "User", "inherits": parent, "name": name, sid: [name] if folder == "filament" else name, "version": "2.3.2.60" if folder == "process" else "2.4.0.32", **{k: like(BASE[k], x) for k, x in v.items() if k not in ("filament_type", "filament_density")}}
        if folder == "process":
            j.update(print_extruder_id=["1"], print_extruder_variant=["Direct Drive Standard"])
        (USER / folder).mkdir(parents=True, exist_ok=True); (USER / folder / (name + ".json")).write_text(json.dumps(j, indent=4, sort_keys=True))
        (USER / folder / (name + ".info")).write_text("sync_info = \nuser_id = \nsetting_id = \nbase_id = \nupdated_time = %d\n" % int(time.time())); print(folder, name)


if __name__ == "__main__":
    install() if sys.argv[1:] == ["install"] else sys.exit(__doc__)
