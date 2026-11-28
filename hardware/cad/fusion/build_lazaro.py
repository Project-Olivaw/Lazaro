"""
Lazaro: parametric CAD build for Autodesk Fusion (run as a Fusion script, or through the Fusion MCP).

Creates a new design with User Parameters (names match hardware/cad/FUSION_PROMPT.md and
hardware/params.toml), one component per part (base, bracket, arm) plus non-printed reference
components (two MG90S, two horns), as-built joints J1 and J2 (revolute about +Y, +-90 deg) and
rigid joints for the references. Every sketch point is dimensioned with an expression, so changing
a User Parameter and recomputing updates the parts.

Frame: origin at the centre of the base plate's bottom face, +Z up, +X plane of motion,
+Y towards the servo horns. Zero pose: link and arm straight up.

Stack along +Y at each joint (measure your servos; update servo_boss_h / horn_* if they differ):
  servo body top -> output boss (servo_boss_h) -> horn seat plane (j1_y / j2_seat_y) -> horn (horn_h).
  Printed parts over a horn have a horn-shaped pocket horn_recess deep, so the arm's horn-side face
  sits at seat + horn_h - horn_recess = seat + 3 mm and the arm's centre plane 6 mm in front of the
  J2 seat: exactly [beam] y_mm = 6 in params.toml.
"""
import adsk.core, adsk.fusion, math

PARAMS = [
    ('base_len_x', '50 mm', 'plate length along X (plane of motion)'),
    ('base_wid_y', '70 mm', 'plate width along Y'),
    ('base_thk', '4 mm', 'plate thickness'),
    ('servo_len', '22.8 mm', 'MG90S body length (measure)'),
    ('servo_wid', '12.2 mm', 'MG90S body width (measure)'),
    ('servo_hgt', '22.5 mm', 'MG90S body height without the shaft boss (measure)'),
    ('servo_tab_span', '32.5 mm', 'overall length across the mounting tabs'),
    ('servo_tab_hole_pitch', '27.8 mm', 'tab hole spacing'),
    ('servo_tab_thk', '2.5 mm', 'tab thickness'),
    ('servo_tab_z', '15.9 mm', 'tab underside above the body bottom'),
    ('servo_shaft_offset', '5.9 mm', 'shaft centre from the near end of the body'),
    ('clearance', '0.3 mm', 'added to every servo pocket dimension'),
    ('j1_z', '30 mm', 'J1 shaft height above the plate bottom'),
    ('j1_y', '13 mm', 'J1 horn seat plane (Y)'),
    ('link_len', '40 mm', 'J1 -> J2 centre distance'),
    ('j2_y_offset', '14 mm', 'J2 horn seat offset along +Y relative to J1'),
    ('arm_len', '110 mm', 'arm length'),
    ('arm_wid', '10 mm', 'arm width'),
    ('arm_thk', '6 mm', 'arm thickness'),
    ('arm_overhang', '8 mm', 'arm length behind the J2 axis'),
    ('wall', '2.4 mm', 'general wall'),
    ('m2_hole', '2.2 mm', 'M2 clearance hole'),
    ('m2_pilot', '1.6 mm', 'pilot for M2 self-tapping screws'),
    ('servo_boss_h', '4 mm', 'servo body top -> horn seat (output boss + spline), measure'),
    ('servo_boss_d', '11.8 mm', 'output boss diameter'),
    ('horn_h', '4.5 mm', 'horn: seat -> top face, measure'),
    ('horn_arm_thk', '1.6 mm', 'horn arm thickness'),
    ('horn_recess', '1.5 mm', 'pocket depth for the horn in bracket and arm'),
    ('horn_floor', '1.5 mm', 'material over the horn pocket'),
    ('horn_hub_d', '7.6 mm', 'horn hub diameter'),
    ('horn_root_w', '5.6 mm', 'horn arm width at the hub'),
    ('horn_tip_w', '4 mm', 'horn arm width at the tip'),
    ('horn_arm_len', '16 mm', 'horn centre -> tip'),
    ('horn_hole_r1', '10 mm', 'first horn arm hole radius'),
    ('horn_hole_r2', '13.5 mm', 'second horn arm hole radius'),
    ('horn_pilot', '1.6 mm', 'pilot for the small horn screws'),
    ('horn_screw_access', '4.6 mm', 'hole over the horn centre screw'),
    ('pocket_clr', '0.2 mm', 'clearance around the horn outline'),
    ('mount_thk', '3 mm', 'J1 mounting wall thickness (tab screws bite here)'),
    ('tab_margin', '1.5 mm', 'material beyond the tabs'),
    ('gusset_len', '5.5 mm', 'J1 wall gusset depth (+Y)'),
    ('gusset_h', '16 mm', 'J1 wall gusset height'),
    ('base_fillet', '3 mm', 'plate vertical edge fillet'),
    ('pivot_chamfer', '0.6 mm', 'chamfer on the two bottom pivot edges'),
    ('mcu_len', '34.3 mm', 'Lolin S2 Mini PCB length (along Y)'),
    ('mcu_wid', '25.6 mm', 'Lolin S2 Mini PCB width (along X)'),
    ('mcu_x', '-11 mm', 'S2 Mini centre X'),
    ('pcb_pocket', '1 mm', 'pocket depth for the boards'),
    ('clip_t', '1.2 mm', 'board clip thickness'),
    ('clip_h', '2.5 mm', 'board clip height'),
    ('clip_lip', '0.5 mm', 'board clip lip overhang'),
    ('clip_len', '6 mm', 'board clip length'),
    ('imu_len', '25 mm', 'IMU breakout length (along Y)'),
    ('imu_wid', '15 mm', 'IMU breakout width (along X)'),
    ('imu_x', '14 mm', 'IMU centre X'),
    ('imu_y', '-18 mm', 'IMU centre Y'),
    ('imu_hole_dx', '10 mm', 'IMU hole spacing (along X)'),
    ('imu_hole_dy', '10 mm', 'IMU holes: offset from the IMU centre along +Y'),
    ('tongue_len', '6 mm', 'cable tongue length beyond the -Y edge'),
    ('tongue_wid', '10 mm', 'cable tongue width'),
    ('tongue_thk', '2.5 mm', 'cable tongue thickness (clears the USB-C plug)'),
    ('br_thk_tab', '3 mm', 'bracket thickness under the J2 tabs'),
    ('br_hub_half', '7 mm', 'bracket hub half width'),
    ('br_hub_r', '8 mm', 'bracket extent below J1'),
    ('pad_len', '15 mm', 'grip-pad pocket length at the arm tip'),
    ('pad_depth', '0.8 mm', 'grip-pad pocket depth'),
    ('tip_chamfer', '1 mm', 'chamfer on the arm tip'),
    ('j1_body_top_z', 'j1_z + servo_shaft_offset', 'derived'),
    ('j1_body_bot_z', 'j1_body_top_z - servo_len', 'derived'),
    ('j1_body_mid_z', 'j1_body_top_z - servo_len / 2', 'derived'),
    ('j1_body_top_y', 'j1_y - servo_boss_h', 'derived'),
    ('j1_body_bot_y', 'j1_body_top_y - servo_hgt', 'derived'),
    ('j1_tab_y', 'j1_body_bot_y + servo_tab_z', 'derived: J1 tab underside = wall front face'),
    ('mount_half_x', 'servo_wid / 2 + clearance + wall', 'derived'),
    ('mount_top_z', 'j1_body_mid_z + servo_tab_span / 2 + tab_margin', 'derived'),
    ('j2_z', 'j1_z + link_len', 'derived: J2 shaft height at the zero pose'),
    ('j2_seat_y', 'j1_y + j2_y_offset', 'derived'),
    ('j2_body_top_z', 'j2_z + servo_shaft_offset', 'derived'),
    ('j2_body_bot_z', 'j2_body_top_z - servo_len', 'derived'),
    ('j2_body_mid_z', 'j2_body_top_z - servo_len / 2', 'derived'),
    ('j2_body_top_y', 'j2_seat_y - servo_boss_h', 'derived'),
    ('j2_body_bot_y', 'j2_body_top_y - servo_hgt', 'derived'),
    ('j2_tab_y', 'j2_body_bot_y + servo_tab_z', 'derived: J2 tab underside = bracket tab seat'),
    ('br_y0', 'j2_tab_y - br_thk_tab', 'derived: bracket back face'),
    ('br_y1', 'j1_y + horn_h + horn_floor', 'derived: bracket front face'),
    ('br_top_z', 'j2_body_mid_z + servo_tab_span / 2 + tab_margin', 'derived'),
    ('arm_y0', 'j2_seat_y + horn_h - horn_recess', 'derived: arm horn-side face'),
    ('arm_tip_z', 'j2_z - arm_overhang + arm_len', 'derived'),
]

AX = {'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}
PLANES = {'XY': ('X', 'Y', 'Z'), 'XZ': ('X', 'Z', 'Y'), 'YZ': ('Y', 'Z', 'X')}
VI = adsk.core.ValueInput.createByString


class B:
    """Small helper: sketches whose every point is dimensioned with an expression."""

    def __init__(self, design):
        self.d = design
        self.um = design.unitsManager
        self.meta = {}
        self.skipped = 0

    def mm(self, expr):
        return self.um.evaluateExpression(expr, 'mm') * 10.0

    def plane(self, comp, base, off=None):
        bp = {'XY': comp.xYConstructionPlane, 'XZ': comp.xZConstructionPlane, 'YZ': comp.yZConstructionPlane}[base]
        if off is None:
            return bp
        n = bp.geometry.normal; a = AX[PLANES[base][2]]
        s = n.x * a[0] + n.y * a[1] + n.z * a[2]
        inp = comp.constructionPlanes.createInput()
        inp.setByOffset(bp, VI(off if s > 0 else '-(%s)' % off))
        pl = comp.constructionPlanes.add(inp); pl.isLightBulbOn = False
        return pl

    def sketch(self, comp, base, off=None, name=None):
        pl = self.plane(comp, base, off)
        sk = comp.sketches.add(pl)
        if name: sk.name = name
        self.meta[sk.entityToken] = (pl, base, off or '0 mm')
        return sk

    def _m(self, sk):
        return self.meta[sk.entityToken]

    def _wp(self, sk, a, b):
        pl, base, off = self._m(sk)
        A, Bx, N = PLANES[base]
        v = {A: self.mm(a), Bx: self.mm(b), N: self.mm(off)}
        return adsk.core.Point3D.create(v['X'] / 10, v['Y'] / 10, v['Z'] / 10)

    def _axis_expr(self, sk, a, b):
        pl, base, off = self._m(sk)
        xd = sk.xDirection; ua = AX[PLANES[base][0]]
        return (a, b) if abs(xd.x * ua[0] + xd.y * ua[1] + xd.z * ua[2]) > 0.5 else (b, a)

    def _dim_point(self, sk, sp, a, b, do_x=True, do_y=True):
        ex, ey = self._axis_expr(sk, a, b)
        g = sp.geometry; dims = sk.sketchDimensions; o = sk.originPoint
        H = adsk.fusion.DimensionOrientations.HorizontalDimensionOrientation
        V = adsk.fusion.DimensionOrientations.VerticalDimensionOrientation
        for do, val, ori, expr, tp in ((do_x, g.x, H, ex, adsk.core.Point3D.create(g.x / 2, g.y + 0.3, 0)),
                                       (do_y, g.y, V, ey, adsk.core.Point3D.create(g.x + 0.3, g.y / 2, 0))):
            if not do or abs(val) < 1e-5:
                continue
            try:
                d = dims.addDistanceDimension(o, sp, ori, tp)
            except RuntimeError:
                self.skipped += 1   # already fixed by an implicit alignment Fusion keeps
                continue
            d.parameter.expression = 'abs(%s)' % expr

    def poly(self, sk, pts):
        """Closed polygon. Axis-aligned edges carry Fusion's implicit horizontal/vertical constraints,
        so each group of points sharing an x (or y) through such edges gets one dimension."""
        lines = sk.sketchCurves.sketchLines
        sps = [sk.modelToSketchSpace(self._wp(sk, a, b)) for a, b in pts]
        n = len(sps); made = []; first = None; prev = None
        for i in range(n):
            p0 = prev if prev is not None else sps[i]
            p1 = first if i == n - 1 else sps[i + 1]
            ln = lines.addByTwoPoints(p0, p1)
            if first is None: first = ln.startSketchPoint
            prev = ln.endSketchPoint
            made.append(ln)
        gx = list(range(n)); gy = list(range(n))
        def find(g, i):
            while g[i] != i: i = g[i]
            return i
        for i, ln in enumerate(made):
            j = (i + 1) % n
            s0, s1 = ln.startSketchPoint.geometry, ln.endSketchPoint.geometry
            if abs(s0.y - s1.y) < 1e-7: gy[find(gy, j)] = find(gy, i)
            if abs(s0.x - s1.x) < 1e-7: gx[find(gx, j)] = find(gx, i)
        donex, doney = set(), set()
        for i, (ln, (a, b)) in enumerate(zip(made, pts)):
            rx, ry = find(gx, i), find(gy, i)
            self._dim_point(sk, ln.startSketchPoint, a, b, do_x=rx not in donex, do_y=ry not in doney)
            donex.add(rx); doney.add(ry)
        return made

    def rect(self, sk, a0, a1, b0, b1):
        return self.poly(sk, [(a0, b0), (a1, b0), (a1, b1), (a0, b1)])

    def circle(self, sk, a, b, dia):
        c = sk.sketchCurves.sketchCircles.addByCenterRadius(sk.modelToSketchSpace(self._wp(sk, a, b)), self.mm(dia) / 20)
        self._dim_point(sk, c.centerSketchPoint, a, b)
        g = c.centerSketchPoint.geometry
        sk.sketchDimensions.addDiameterDimension(c, adsk.core.Point3D.create(g.x + 0.5, g.y + 0.5, 0)).parameter.expression = dia
        return c

    def extrude(self, comp, sk, dist, world_sign, op, body=None, name=None):
        coll = adsk.core.ObjectCollection.create()
        for i in range(sk.profiles.count): coll.add(sk.profiles.item(i))
        pl, base, off = self._m(sk)
        n = pl.geometry.normal; a = AX[PLANES[base][2]]
        s = (n.x * a[0] + n.y * a[1] + n.z * a[2]) * world_sign
        ops = {'new': adsk.fusion.FeatureOperations.NewBodyFeatureOperation,
               'join': adsk.fusion.FeatureOperations.JoinFeatureOperation,
               'cut': adsk.fusion.FeatureOperations.CutFeatureOperation}
        inp = comp.features.extrudeFeatures.createInput(coll, ops[op])
        inp.setOneSideExtent(adsk.fusion.DistanceExtentDefinition.create(VI(dist)),
                             adsk.fusion.ExtentDirections.PositiveExtentDirection if s > 0 else adsk.fusion.ExtentDirections.NegativeExtentDirection)
        if body is not None and op != 'new': inp.participantBodies = [body]
        f = comp.features.extrudeFeatures.add(inp)
        if name: f.name = name
        return f

    def horn_outline(self, sk, cz, clr='pocket_clr'):
        """Horn hub + tapered arm along +Z, centre at (0, cz) in X/Z."""
        self.circle(sk, '0 mm', cz, 'horn_hub_d + 2 * %s' % clr)
        r = '(horn_root_w / 2 + %s)' % clr; t = '(horn_tip_w / 2 + %s)' % clr
        tz = '%s + horn_arm_len - horn_tip_w / 2' % cz
        self.poly(sk, [('-' + r, cz), (r, cz), (t, tz), ('-' + t, tz)])
        self.circle(sk, '0 mm', tz, 'horn_tip_w + 2 * %s' % clr)


def edges_where(body, pred):
    c = adsk.core.ObjectCollection.create()
    for e in body.edges:
        if isinstance(e.geometry, adsk.core.Line3D):
            s, t = e.startVertex.geometry, e.endVertex.geometry
            if pred((s.x * 10, s.y * 10, s.z * 10), (t.x * 10, t.y * 10, t.z * 10)): c.add(e)
    return c


def build_base(b, c, L, W):
    sk = b.sketch(c, 'XY', None, 'Plate'); b.rect(sk, '-base_len_x / 2', 'base_len_x / 2', '-base_wid_y / 2', 'base_wid_y / 2')
    base = b.extrude(c, sk, 'base_thk', +1, 'new', name='Plate').bodies.item(0); base.name = 'base'
    fi = c.features.filletFeatures.createInput()
    vert = edges_where(base, lambda s, t: abs(s[0] - t[0]) < 1e-3 and abs(s[1] - t[1]) < 1e-3
                       and abs(abs(s[0]) - L / 2) < 1e-3 and abs(abs(s[1]) - W / 2) < 1e-3)
    fi.edgeSetInputs.addConstantRadiusEdgeSet(vert, VI('base_fillet'), True)
    c.features.filletFeatures.add(fi).name = 'Corner fillets'
    piv = edges_where(base, lambda s, t: abs(s[2]) < 1e-3 and abs(t[2]) < 1e-3
                      and abs(abs(s[0]) - L / 2) < 1e-3 and abs(s[0] - t[0]) < 1e-3)
    ci = c.features.chamferFeatures.createInput2()
    ci.chamferEdgeSets.addEqualDistanceChamferEdgeSet(piv, VI('pivot_chamfer'), True)
    c.features.chamferFeatures.add(ci).name = 'Pivot edge chamfers'
    # boards
    sk = b.sketch(c, 'XY', 'base_thk', 'S2 Mini pocket')
    b.rect(sk, 'mcu_x - mcu_wid / 2', 'mcu_x + mcu_wid / 2', '-base_wid_y / 2 - 1 mm', '-base_wid_y / 2 + mcu_len')
    b.extrude(c, sk, 'pcb_pocket', -1, 'cut', base, 'S2 Mini pocket')
    sk = b.sketch(c, 'XY', 'base_thk', 'IMU pocket')
    b.rect(sk, 'imu_x - imu_wid / 2', 'imu_x + imu_wid / 2', 'imu_y - imu_len / 2', 'imu_y + imu_len / 2')
    b.extrude(c, sk, 'pcb_pocket', -1, 'cut', base, 'IMU pocket')
    sk = b.sketch(c, 'XY', 'base_thk', 'IMU holes')
    b.circle(sk, 'imu_x - imu_hole_dx / 2', 'imu_y + imu_hole_dy', 'm2_hole')
    b.circle(sk, 'imu_x + imu_hole_dx / 2', 'imu_y + imu_hole_dy', 'm2_hole')
    b.extrude(c, sk, 'base_thk + 1 mm', -1, 'cut', base, 'IMU holes')
    yc = '(-base_wid_y / 2 + mcu_len / 2)'
    for side, (a0, a1, l0, l1) in (('L', ('mcu_x - mcu_wid / 2 - clip_t', 'mcu_x - mcu_wid / 2', 'mcu_x - mcu_wid / 2', 'mcu_x - mcu_wid / 2 + clip_lip')),
                                   ('R', ('mcu_x + mcu_wid / 2', 'mcu_x + mcu_wid / 2 + clip_t', 'mcu_x + mcu_wid / 2 - clip_lip', 'mcu_x + mcu_wid / 2'))):
        sk = b.sketch(c, 'XY', 'base_thk', 'Clip post ' + side); b.rect(sk, a0, a1, yc + ' - clip_len / 2', yc + ' + clip_len / 2')
        b.extrude(c, sk, 'clip_h', +1, 'join', base, 'Clip post ' + side)
        sk = b.sketch(c, 'XY', 'base_thk + 0.05 mm', 'Clip lip ' + side); b.rect(sk, l0, l1, yc + ' - clip_len / 2', yc + ' + clip_len / 2')
        b.extrude(c, sk, '0.6 mm', +1, 'join', base, 'Clip lip ' + side)
    # cable strain relief: a thin tongue under the USB-C plug with a zip-tie slot
    sk = b.sketch(c, 'XY', None, 'Cable tongue')
    b.rect(sk, 'mcu_x - tongue_wid / 2', 'mcu_x + tongue_wid / 2', '-base_wid_y / 2 - tongue_len', '-base_wid_y / 2')
    b.extrude(c, sk, 'tongue_thk', +1, 'join', base, 'Cable tongue')
    sk = b.sketch(c, 'XY', None, 'Zip-tie slot')
    b.rect(sk, 'mcu_x - 2.6 mm', 'mcu_x + 2.6 mm', '-base_wid_y / 2 - tongue_len / 2 - 0.8 mm', '-base_wid_y / 2 - tongue_len / 2 + 0.8 mm')
    b.extrude(c, sk, 'tongue_thk + 1 mm', +1, 'cut', base, 'Zip-tie slot')
    # J1 mounting wall: the tabs rest on its +Y face; M2 self-tappers go in along -Y
    sk = b.sketch(c, 'XZ', 'j1_tab_y', 'J1 wall'); b.rect(sk, '-mount_half_x', 'mount_half_x', 'base_thk', 'mount_top_z')
    b.extrude(c, sk, 'mount_thk', -1, 'join', base, 'J1 wall')
    sk = b.sketch(c, 'XZ', 'j1_tab_y', 'J1 window')
    b.rect(sk, '-(servo_wid / 2 + clearance)', 'servo_wid / 2 + clearance', 'j1_body_bot_z - clearance', 'j1_body_top_z + clearance')
    b.extrude(c, sk, 'mount_thk', -1, 'cut', base, 'J1 window')
    sk = b.sketch(c, 'XZ', 'j1_tab_y', 'J1 tab pilots')
    b.circle(sk, '0 mm', 'j1_body_mid_z - servo_tab_hole_pitch / 2', 'm2_pilot')
    b.circle(sk, '0 mm', 'j1_body_mid_z + servo_tab_hole_pitch / 2', 'm2_pilot')
    b.extrude(c, sk, 'mount_thk', -1, 'cut', base, 'J1 tab pilots')
    for sgn, nm in ((1, 'R'), (-1, 'L')):
        sk = b.sketch(c, 'YZ', ('' if sgn > 0 else '-') + '(servo_wid / 2 + clearance)', 'Gusset ' + nm)
        b.poly(sk, [('j1_tab_y', 'base_thk'), ('j1_tab_y + gusset_len', 'base_thk'), ('j1_tab_y', 'base_thk + gusset_h')])
        b.extrude(c, sk, 'wall', sgn, 'join', base, 'Gusset ' + nm)
    return base


def build_bracket(b, c):
    sk = b.sketch(c, 'XZ', 'br_y0', 'Bracket outline')
    b.poly(sk, [('-br_hub_half', 'j1_z - 3 mm'), ('-br_hub_half / 2', 'j1_z - br_hub_r'), ('br_hub_half / 2', 'j1_z - br_hub_r'),
                ('br_hub_half', 'j1_z - 3 mm'), ('br_hub_half', 'j1_z + 14 mm'), ('mount_half_x', 'j1_z + 17 mm'),
                ('mount_half_x', 'br_top_z'), ('-mount_half_x', 'br_top_z'), ('-mount_half_x', 'j1_z + 17 mm'), ('-br_hub_half', 'j1_z + 14 mm')])
    br = b.extrude(c, sk, 'br_y1 - br_y0', +1, 'new', name='Bracket').bodies.item(0); br.name = 'bracket'
    sk = b.sketch(c, 'XZ', 'br_y0', 'J2 window')
    b.rect(sk, '-(servo_wid / 2 + clearance)', 'servo_wid / 2 + clearance', 'j2_body_bot_z - clearance', 'j2_body_top_z + clearance')
    b.extrude(c, sk, 'br_y1 - br_y0', +1, 'cut', br, 'J2 window')
    sk = b.sketch(c, 'XZ', 'j2_tab_y', 'J2 tab seat low')
    b.rect(sk, '-(servo_wid / 2 + clearance)', 'servo_wid / 2 + clearance', 'j2_body_mid_z - servo_tab_span / 2 - clearance', 'j2_body_bot_z')
    b.extrude(c, sk, 'br_y1 - j2_tab_y', +1, 'cut', br, 'J2 tab seat low')
    sk = b.sketch(c, 'XZ', 'j2_tab_y', 'J2 tab seat high')
    b.rect(sk, '-(servo_wid / 2 + clearance)', 'servo_wid / 2 + clearance', 'j2_body_top_z', 'j2_body_mid_z + servo_tab_span / 2 + clearance')
    b.extrude(c, sk, 'br_y1 - j2_tab_y', +1, 'cut', br, 'J2 tab seat high')
    sk = b.sketch(c, 'XZ', 'br_y0', 'J2 tab pilots')
    b.circle(sk, '0 mm', 'j2_body_mid_z - servo_tab_hole_pitch / 2', 'm2_pilot')
    b.circle(sk, '0 mm', 'j2_body_mid_z + servo_tab_hole_pitch / 2', 'm2_pilot')
    b.extrude(c, sk, 'j2_tab_y - br_y0', +1, 'cut', br, 'J2 tab pilots')
    sk = b.sketch(c, 'XZ', 'br_y0', 'J1 horn pocket'); b.horn_outline(sk, 'j1_z')
    b.extrude(c, sk, 'j1_y + horn_h - br_y0', +1, 'cut', br, 'J1 horn pocket')
    sk = b.sketch(c, 'XZ', 'br_y0', 'J1 horn screws')
    b.circle(sk, '0 mm', 'j1_z', 'horn_screw_access')
    b.circle(sk, '0 mm', 'j1_z + horn_hole_r1', 'horn_pilot'); b.circle(sk, '0 mm', 'j1_z + horn_hole_r2', 'horn_pilot')
    b.extrude(c, sk, 'br_y1 - br_y0', +1, 'cut', br, 'J1 horn screws')
    return br


def build_arm(b, c):
    sk = b.sketch(c, 'XZ', 'arm_y0', 'Arm outline')
    b.rect(sk, '-arm_wid / 2', 'arm_wid / 2', 'j2_z - arm_overhang', 'arm_tip_z - arm_wid / 2')
    b.circle(sk, '0 mm', 'arm_tip_z - arm_wid / 2', 'arm_wid')
    arm = b.extrude(c, sk, 'arm_thk', +1, 'new', name='Arm').bodies.item(0); arm.name = 'arm'
    sk = b.sketch(c, 'XZ', 'arm_y0', 'J2 horn pocket'); b.horn_outline(sk, 'j2_z')
    b.extrude(c, sk, 'horn_recess', +1, 'cut', arm, 'J2 horn pocket')
    sk = b.sketch(c, 'XZ', 'arm_y0', 'J2 horn screws')
    b.circle(sk, '0 mm', 'j2_z', 'horn_screw_access')
    b.circle(sk, '0 mm', 'j2_z + horn_hole_r1', 'horn_pilot'); b.circle(sk, '0 mm', 'j2_z + horn_hole_r2', 'horn_pilot')
    b.extrude(c, sk, 'arm_thk', +1, 'cut', arm, 'J2 horn screws')
    for sgn, nm in ((1, 'R'), (-1, 'L')):
        sk = b.sketch(c, 'YZ', ('' if sgn > 0 else '-') + '(arm_wid / 2)', 'Grip pad ' + nm)
        b.rect(sk, 'arm_y0 + 1 mm', 'arm_y0 + arm_thk - 1 mm', 'arm_tip_z - arm_wid / 2 - pad_len', 'arm_tip_z - arm_wid / 2')
        b.extrude(c, sk, 'pad_depth', -sgn, 'cut', arm, 'Grip pad ' + nm)
    # 1 mm chamfer round the tip on the face that prints on the bed (+Y face)
    tipz = b.mm('arm_tip_z'); y1 = b.mm('arm_y0 + arm_thk'); half = b.mm('arm_wid') / 2
    ce = adsk.core.ObjectCollection.create()
    for e in arm.edges:
        if isinstance(e.geometry, (adsk.core.Arc3D, adsk.core.Circle3D)):
            bb = e.boundingBox
            if abs(bb.minPoint.y * 10 - y1) < 1e-3 and abs(bb.maxPoint.y * 10 - y1) < 1e-3 and bb.minPoint.z * 10 > tipz - half - 0.1:
                ce.add(e)
    if ce.count:
        ci = c.features.chamferFeatures.createInput2()
        ci.chamferEdgeSets.addEqualDistanceChamferEdgeSet(ce, VI('tip_chamfer'), True)
        c.features.chamferFeatures.add(ci).name = 'Tip chamfer'
    return arm


def build_servo(b, c, name, j):
    """MG90S reference: body box, tabs, output boss. j = 'j1' or 'j2'."""
    shaft_z = 'j1_z' if j == 'j1' else 'j2_z'
    sk = b.sketch(c, 'XZ', j + '_body_bot_y', 'Body')
    b.rect(sk, '-servo_wid / 2', 'servo_wid / 2', j + '_body_bot_z', j + '_body_top_z')
    bd = b.extrude(c, sk, 'servo_hgt', +1, 'new', name='Body').bodies.item(0); bd.name = name
    sk = b.sketch(c, 'XZ', j + '_tab_y', 'Tabs')
    b.rect(sk, '-servo_wid / 2', 'servo_wid / 2', j + '_body_mid_z - servo_tab_span / 2', j + '_body_mid_z + servo_tab_span / 2')
    b.extrude(c, sk, 'servo_tab_thk', +1, 'join', bd, 'Tabs')
    sk = b.sketch(c, 'XZ', j + '_body_top_y', 'Output boss'); b.circle(sk, '0 mm', shaft_z, 'servo_boss_d')
    b.extrude(c, sk, 'servo_boss_h', +1, 'join', bd, 'Output boss')
    return bd


def build_horn(b, c, name, seat_y, cz):
    sk = b.sketch(c, 'XZ', seat_y, 'Hub'); b.circle(sk, '0 mm', cz, 'horn_hub_d')
    hb = b.extrude(c, sk, 'horn_h', +1, 'new', name='Hub').bodies.item(0); hb.name = name
    sk = b.sketch(c, 'XZ', '%s + horn_h - horn_arm_thk' % seat_y, 'Arm')
    b.horn_outline(sk, cz, clr='0 mm')
    b.extrude(c, sk, 'horn_arm_thk', +1, 'join', hb, 'Arm')
    return hb


def build(design):
    b = B(design)
    up = design.userParameters
    for n, e, cm in PARAMS:
        p = up.itemByName(n)
        if p: p.expression = e
        else: up.add(n, VI(e), 'mm', cm)
    root = design.rootComponent
    occ = {}
    for name in ('base', 'bracket', 'arm', 'ref_servo_j1', 'ref_horn_j1', 'ref_servo_j2', 'ref_horn_j2'):
        o = root.occurrences.addNewComponent(adsk.core.Matrix3D.create()); o.component.name = name; occ[name] = o
    build_base(b, occ['base'].component, b.mm('base_len_x'), b.mm('base_wid_y'))
    build_bracket(b, occ['bracket'].component)
    build_arm(b, occ['arm'].component)
    build_servo(b, occ['ref_servo_j1'].component, 'ref_servo_j1', 'j1')
    build_servo(b, occ['ref_servo_j2'].component, 'ref_servo_j2', 'j2')
    build_horn(b, occ['ref_horn_j1'].component, 'ref_horn_j1', 'j1_y', 'j1_z')
    build_horn(b, occ['ref_horn_j2'].component, 'ref_horn_j2', 'j2_seat_y', 'j2_z')

    def joint_point(cname, y, z):
        c = occ[cname].component
        sk = b.sketch(c, 'XZ', y, 'Joint origin')
        sp = sk.sketchPoints.add(sk.modelToSketchSpace(b._wp(sk, '0 mm', z)))
        b._dim_point(sk, sp, '0 mm', z)
        return sp.createForAssemblyContext(occ[cname])

    occ['base'].isGrounded = True

    def revolute(name, o1, o2, pt):
        ji = root.asBuiltJoints.createInput(occ[o1], occ[o2], adsk.fusion.JointGeometry.createByPoint(pt))
        # a sketch point carries its sketch's axes; pin the rotation to the true +Y axis instead
        ji.setAsRevoluteJointMotion(adsk.fusion.JointDirections.CustomJointDirection, root.yConstructionAxis)
        j = root.asBuiltJoints.add(ji); j.name = name
        lim = j.jointMotion.rotationLimits
        lim.isMinimumValueEnabled = True; lim.minimumValue = -math.pi / 2
        lim.isMaximumValueEnabled = True; lim.maximumValue = math.pi / 2
        lim.isRestValueEnabled = True; lim.restValue = 0.0
        return j

    j1 = revolute('J1', 'bracket', 'base', joint_point('bracket', 'j1_y', 'j1_z'))
    j2 = revolute('J2', 'arm', 'bracket', joint_point('arm', 'j2_seat_y', 'j2_z'))
    for o1, o2 in (('ref_servo_j1', 'base'), ('ref_horn_j1', 'bracket'), ('ref_servo_j2', 'bracket'), ('ref_horn_j2', 'arm')):
        ji = root.asBuiltJoints.createInput(occ[o1], occ[o2], None); ji.setAsRigidJointMotion()
        root.asBuiltJoints.add(ji).name = 'Rigid ' + o1
    print('dimensions implied by alignment (skipped):', b.skipped)
    return occ, j1, j2


def run(_context: str):
    app = adsk.core.Application.get()
    for i in range(app.documents.count - 1, -1, -1):
        d = app.documents.item(i)
        p = adsk.fusion.Design.cast(d.products.itemByProductType('DesignProductType'))
        if p and p.userParameters.itemByName('j2_y_offset') and p.userParameters.itemByName('br_y0'):
            d.close(False)
    app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    design = adsk.fusion.Design.cast(app.activeProduct)
    design.designType = adsk.fusion.DesignTypes.ParametricDesignType
    design.fusionUnitsManager.distanceDisplayUnits = adsk.fusion.DistanceUnits.MillimeterDistanceUnits
    occ, j1, j2 = build(design)
    for n, o in occ.items():
        for bd in o.bRepBodies:
            bb = bd.boundingBox
            print(n, 'vol mm3', round(bd.volume * 1000, 1), 'bbox', [round(v * 10, 2) for v in bb.minPoint.asArray()], [round(v * 10, 2) for v in bb.maxPoint.asArray()])
    print('joints', [j.name for j in design.rootComponent.asBuiltJoints])
    app.activeViewport.fit()
