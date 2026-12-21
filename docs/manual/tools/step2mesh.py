# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
"""Read the STEP assembly; write one mesh per occurrence in assembled position.

    step2mesh.py <assembly.step> <out dir>

Names are the occurrence path below the root, joined with "/": a plain part is `chassis_1`; a
bought part placed as a sub-assembly (kit/cad, olivaw_parts) gives `pcb_esp32_1/shield`,
`pcb_esp32_1/gold` ... CadQuery writes no name on a sub-assembly's occurrence, only on its
product, so an occurrence without a name (or with only the reader's number) takes its product's.
"""
import json, os, sys
import numpy as np
import pyvista as pv
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.TDF import TDF_Label
from OCP.collections import Sequence_TDF_Label as TDF_LabelSequence
from OCP.TDataStd import TDataStd_Name
from OCP.TopLoc import TopLoc_Location
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRep import BRep_Tool
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopoDS import TopoDS
from OCP.IFSelect import IFSelect_RetDone


def name(l):
    n = TDataStd_Name()
    return n.Get().ToExtString() if l.FindAttribute(TDataStd_Name.GetID_s(), n) else "?"


def _unnamed(s):
    return s in ("?", "") or s.isdigit()


def mesh(shape):
    BRepMesh_IncrementalMesh(shape, 0.05, False, 0.3, True)
    V, F, off = [], [], 0
    ex = TopExp_Explorer(shape, TopAbs_FACE)
    while ex.More():
        f = TopoDS.Face(ex.Current()); loc = TopLoc_Location()
        t = BRep_Tool.Triangulation_s(f, loc)
        if t is not None:
            tr = loc.Transformation()
            for i in range(1, t.NbNodes() + 1):
                p = t.Node(i).Transformed(tr); V.append((p.X(), p.Y(), p.Z()))
            rev = f.Orientation() == TopAbs_REVERSED
            for i in range(1, t.NbTriangles() + 1):
                a, b, c = t.Triangle(i).Get()
                F.append((3, off+a-1, off+c-1, off+b-1) if rev else (3, off+a-1, off+b-1, off+c-1))
            off += t.NbNodes()
        ex.Next()
    return pv.PolyData(np.array(V), np.array(F).ravel()).clean()


def convert(src, out):
    """Mesh every leaf occurrence of `src` into `out`; returns the index (also written as index.json)."""
    os.makedirs(out, exist_ok=True)
    doc = TDocStd_Document(TCollection_ExtendedString("x"))
    r = STEPCAFControl_Reader(); r.SetNameMode(True)
    assert r.ReadFile(src) == IFSelect_RetDone
    r.Transfer(doc)
    st = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    index = []

    def walk(label, loc, path):
        if st.IsReference_s(label):
            ref = TDF_Label(); st.GetReferredShape_s(label, ref)
            l2 = loc.Multiplied(st.GetLocation_s(label))
            nm = name(label)
            if _unnamed(nm) and not _unnamed(name(ref)):
                nm = name(ref)
            walk_def(ref, l2, path + [nm])
        else:
            walk_def(label, loc, path + [name(label)])

    def walk_def(label, loc, path):
        if st.IsAssembly_s(label):
            seq = TDF_LabelSequence(); st.GetComponents_s(label, seq)
            for i in range(1, seq.Length() + 1): walk(seq.Value(i), loc, path)
        else:
            shp = st.GetShape_s(label).Moved(loc)
            m = mesh(shp)
            nm = "/".join(path[1:]).replace(":", "_")
            fn = nm.replace("/", "__") + ".vtp"
            m.save(f"{out}/{fn}")
            index.append({"name": nm, "file": fn, "bounds": [round(b, 2) for b in m.bounds], "n": m.n_cells})

    roots = TDF_LabelSequence(); st.GetFreeShapes(roots)
    for i in range(1, roots.Length() + 1): walk(roots.Value(i), TopLoc_Location(), [])
    json.dump(index, open(f"{out}/index.json", "w"), indent=1)
    return index


if __name__ == "__main__":
    for e in convert(sys.argv[1], sys.argv[2]):
        print(e["name"], e["bounds"], e["n"])
