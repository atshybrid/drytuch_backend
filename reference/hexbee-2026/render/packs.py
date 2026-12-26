"""HexBee packs: honey jars, ghee jars, oil bottles, the honey dipper and honeycomb.
Run: nice Blender -b -P packs.py -- <outdir> <job> <labels dir> [size] [samples]
Jobs: jar_empty | jar_full | frame_comb (the hero: honey runs from the comb into the jar) | honey500 | honey250 | ghee500 | ghee1000 | oil_<kind>
"""
import bpy, sys, math, os, random
from mathutils import Vector, noise
import bmesh

argv = sys.argv[sys.argv.index('--') + 1:]
OUT, JOB, LABELS = argv[:3]
SIZE = int(argv[3]) if len(argv) > 3 else 600
SAMPLES = int(argv[4]) if len(argv) > 4 else 64
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; col = scene.collection
R = math.radians
random.seed(3)


def node(m, t): return next(n for n in m.node_tree.nodes if n.type == t)


def principled(name, color, rough=.4, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = node(m, 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m


def absorb(m, color, density):
    nt = m.node_tree; v = nt.nodes.new('ShaderNodeVolumeAbsorption')
    v.inputs['Color'].default_value = (*color, 1); v.inputs['Density'].default_value = density
    nt.links.new(v.outputs[0], node(m, 'OUTPUT_MATERIAL').inputs['Volume'])
    return m


GLASS = principled('glass', (1, 1, 1), 0.0, Transmission_Weight=1, IOR=1.47)
HONEY = absorb(principled('honey', (1, .93, .78), 0.02, Transmission_Weight=1, IOR=1.49), (1.0, .60, .012), 1.6)
HONEY_THIN = absorb(principled('honey2', (1, .90, .62), 0.01, Transmission_Weight=1, IOR=1.49), (1.0, .50, .01), 6.0)
GHEE = principled('ghee', (.90, .52, .085), .34, Subsurface_Weight=.75, Subsurface_Scale=.10, Coat_Weight=.4)
OILS = {'groundnut': ((1.0, .74, .16), .55), 'sesame': ((1.0, .56, .08), .85), 'coconut': ((1.0, .96, .80), .22)}


def lathe(name, prof, mat, seg=128, smooth=True, sub=0):
    """Revolve a (radius, z) profile. Closed when the profile returns to the axis."""
    bm = bmesh.new(); rings = []
    for r, z in prof:
        if r < 1e-6: rings.append([bm.verts.new((0, 0, z))])
        else: rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); me.materials.append(mat); col.objects.link(o)
    return o


def rounded(pts, rad=.05, n=6):
    """Round the inner corners of a profile polyline."""
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        a, b, c = Vector(a), Vector(b), Vector(c)
        d1, d2 = (a - b), (c - b)
        k = min(rad, d1.length * .45, d2.length * .45)
        p, q = b + d1.normalized() * k, b + d2.normalized() * k
        for i in range(n + 1):
            t = i / n; out.append(tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q))
    out.append(pts[-1]); return out


def label_mat(png):
    m = principled('label', (1, 1, 1), .55, Coat_Weight=.12)
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(png)
    dim = m.node_tree.nodes.new('ShaderNodeHueSaturation'); dim.inputs['Value'].default_value = .74  # paper is not pure white
    m.node_tree.links.new(t.outputs['Color'], dim.inputs['Color'])
    m.node_tree.links.new(dim.outputs['Color'], node(m, 'BSDF_PRINCIPLED').inputs['Base Color'])
    return m


def label(radius, z0, z1, png, arc=150, facing=-90):
    """Paper label wrapped on the glass; image keeps its proportions through `arc`."""
    n = 80; vs, fs = [], []
    for i in range(n + 1):
        a = R(facing - arc / 2 + arc * i / n)
        for z in (z0, z1): vs.append((radius * math.cos(a), radius * math.sin(a), z))
    for i in range(n): fs.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    me = bpy.data.meshes.new('label'); me.from_pydata(vs, [], fs)
    uv = me.uv_layers.new()
    for p in me.polygons:
        p.use_smooth = True
        for li in p.loop_indices:
            v = me.loops[li].vertex_index; uv.data[li].uv = ((v // 2) / n, v % 2)
    me.materials.append(label_mat(png)); o = bpy.data.objects.new('label', me); col.objects.link(o)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .006; s.offset = 1
    return o


def wood_mat():
    m = principled('wood', (.45, .22, .08), .5)
    nt = m.node_tree; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (14, 14, 1.1)
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3; nz.inputs['Detail'].default_value = 8; nz.inputs['Distortion'].default_value = .6
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .32; cr.color_ramp.elements[0].color = (.20, .075, .02, 1)
    cr.color_ramp.elements[1].position = .68; cr.color_ramp.elements[1].color = (.58, .30, .11, 1)
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .25; bp.inputs['Distance'].default_value = .02
    L = nt.links.new; b = node(m, 'BSDF_PRINCIPLED')
    L(tc.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], nz.inputs['Vector']); L(nz.outputs['Fac'], cr.inputs[0]); L(cr.outputs[0], b.inputs['Base Color'])
    L(nz.outputs['Fac'], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    return m


WOOD = wood_mat()


def lid(r, z, h, mat):
    prof = rounded([(0, z + h), (r, z + h), (r, z), (r - .05, z), (r - .05, z + .03), (0, z + .03)], .045)
    o = lathe('lid', prof, mat, 160)
    return o


def jar(r=.80, h=1.62, label_png=None, fill=.86, content=HONEY, open_top=False, lidmat=None, lab=(.33, 1.22), arc=150):
    t = .055; neck = r * .84; nh = .20
    outer = rounded([(0, 0), (r, 0), (r, h), (neck, h + .16), (neck, h + .16 + nh)], .13, 8)
    lip = [(neck + .035, h + .17 + nh), (neck + .035, h + .215 + nh), (neck - .02, h + .235 + nh), (neck - t, h + .20 + nh)]
    inner = rounded([(neck - t, h + .20 + nh), (neck - t, h + .16), (r - t, h - .02), (r - t, t + .03), (0, t + .03)], .11, 8)
    lathe('glass', outer + lip + inner[1:], GLASS)
    e = .004  # honey slightly overlaps the glass wall so there is no air gap
    top = h * fill if not open_top else h * .93
    c = rounded([(0, t + .03 - e), (r - t + e, t + .03 - e), (r - t + e, top), ], .11, 8)
    c += [(r - t + e, top + .02), (r - t - .03, top), (0, top)]
    if content: lathe('fill', c, content)
    if label_png: label(r + .008, lab[0], lab[1], label_png, arc)
    if not open_top: lid(neck + .075, h + .13, .36, lidmat or WOOD)
    return h, neck


def bottle(kind, r=.50, h=1.75, png=None):
    c, d = OILS[kind]
    oil = absorb(principled('oil', (1, .98, .92), 0, Transmission_Weight=1, IOR=1.47), c, d)
    t = .045; n = .165
    outer = rounded([(0, 0), (r, 0), (r, h), (n + .03, h + .52), (n, h + .95)], .16, 10)
    lip = [(n + .045, h + .96), (n + .045, h + 1.03), (n - .02, h + 1.05), (n - t, h + 1.03)]
    inner = rounded([(n - t, h + 1.03), (n - t + .02, h + .50), (r - t, h - .01), (r - t, t + .04), (0, t + .04)], .13, 10)
    lathe('glass', outer + lip + inner[1:], GLASS)
    e = .004
    f = rounded([(0, t + .04 - e), (r - t + e, t + .04 - e), (r - t + e, h - .01), (n - t + .02 + e, h + .50), (n - t + .012, h + .62)], .13, 10) + [(0, h + .615)]
    lathe('fill', f, oil)
    label(r + .008, .30, 1.42, png, 176)
    cork = principled('cork', (.50, .29, .13), .85)
    lathe('cork', rounded([(0, h + 1.26), (n + .035, h + 1.26), (n + .035, h + 1.05), (n - t - .004, h + 1.05), (n - t - .02, h + .80), (0, h + .80)], .02), cork, 64)


def dipper(loc, tilt, drip=0.0):
    """Turned wooden dipper: grooved head, thin handle, coated with honey."""
    e = bpy.data.objects.new('dipper', None); col.objects.link(e)
    prof = [(0, -.40)]
    discs = 8
    for i in range(discs):
        u = (i + .5) / discs; rr = .115 + .185 * math.sin(math.pi * min(1, u * .92 + .10)) ** .7
        z = -.40 + .78 * i / discs
        prof += [(.085, z + .002), (rr * .93, z + .004), (rr, z + .022), (rr, z + .040), (rr * .93, z + .058), (.085, z + .060)]
    prof += [(.085, .38), (.10, .42), (.058, .52), (.050, 1.2), (.056, 2.3), (.072, 2.52), (.062, 2.64), (0, 2.66)]
    w = lathe('dip', prof, WOOD, 96); w.parent = e
    coat = [(0, -.47)]
    for i in range(41):
        u = i / 40; rr = .13 + .195 * math.sin(math.pi * min(1, u * .92 + .10)) ** .7
        coat.append((rr * (1 + .05 * math.cos(u * discs * 2 * math.pi)), -.44 + .84 * u))
    coat += [(.10, .46), (.0, .47)]
    h = lathe('dip_honey', coat, HONEY_THIN, 96); h.parent = e
    for v in h.data.vertices:
        k = 1 + .07 * noise.noise(v.co * 3.2); v.co.x *= k; v.co.y *= k
    e.location = loc; e.rotation_euler = tilt
    return e


def stream(p0, z1, r=.036):
    prof = [(r * 2.6, p0[2] + .05), (r * 1.7, p0[2] - .10), (r * 1.1, p0[2] - .28), (r, (p0[2] + z1) / 2), (r * .9, z1 + .10), (r * 1.6, z1 + .04), (r * 4.2, z1 + .015), (r * 6.5, z1 - .002)]
    prof = [(0, p0[2] + .05)] + rounded(prof, .1, 5) + [(0, z1 - .002)]
    o = lathe('stream', prof, HONEY_THIN, 48); o.location = (p0[0], p0[1], 0); return o


def comb(loc, rot, cols=7, rows=6, s=.155, depth=.34):
    """Honeycomb slab: hex wax walls, some cells filled with honey."""
    wax = principled('wax', (.80, .36, .035), .42, Subsurface_Weight=.6, Subsurface_Scale=.08)
    bm = bmesh.new(); hb = bmesh.new()
    for q in range(cols):
        for r_ in range(rows):
            x = s * 1.5 * q; y = s * math.sqrt(3) * (r_ + .5 * (q % 2))
            if random.random() < .16 and (q in (0, cols - 1) or r_ in (0, rows - 1)): continue
            def ring(rad, z): return [bm.verts.new((x + rad * math.cos(R(60 * i)), y + rad * math.sin(R(60 * i)), z)) for i in range(6)]
            zt = depth + random.uniform(-.02, .02)
            o0, o1, i1, i0 = ring(s * 1.001, 0), ring(s * 1.001, zt), ring(s * .86, zt), ring(s * .84, .05)
            for a, b in ((o0, o1), (o1, i1), (i1, i0)):
                for i in range(6): bm.faces.new((a[i], a[(i + 1) % 6], b[(i + 1) % 6], b[i]))
            bm.faces.new(i0)
            if random.random() < .8:
                lv = zt * random.uniform(.72, .97)
                b0 = [hb.verts.new((x + s * .87 * math.cos(R(60 * i)), y + s * .87 * math.sin(R(60 * i)), .06)) for i in range(6)]
                b1 = [hb.verts.new((x + s * .87 * math.cos(R(60 * i)), y + s * .87 * math.sin(R(60 * i)), lv)) for i in range(6)]
                m_ = hb.verts.new((x, y, lv + .012))
                for i in range(6):
                    hb.faces.new((b0[i], b0[(i + 1) % 6], b1[(i + 1) % 6], b1[i])); hb.faces.new((b1[i], b1[(i + 1) % 6], m_))
                hb.faces.new(b0[::-1])
    if JOB == 'comb': HONEY_THIN.node_tree.nodes['Volume Absorption'].inputs['Density'].default_value = 3.0
    for b in (bm, hb):  # bees do not build with a ruler
        for v in b.verts:
            n = noise.noise_vector(Vector((v.co.x * 1.7, v.co.y * 1.7, 4))); n2 = noise.noise_vector(Vector((v.co.x * 7, v.co.y * 7, 9)))
            v.co.x += n.x * .05 + n2.x * .012; v.co.y += n.y * .05 + n2.y * .012; v.co.z += n.z * .05 * (v.co.z > .1)
    e = bpy.data.objects.new('comb', None); col.objects.link(e); e.location = loc; e.rotation_euler = rot
    for b, m, n in ((bm, wax, 'wax'), (hb, HONEY_THIN, 'cells')):
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        me = bpy.data.meshes.new(n); b.to_mesh(me); b.free(); me.materials.append(m)
        o = bpy.data.objects.new(n, me); col.objects.link(o); o.parent = e
        bv = o.modifiers.new('b', 'BEVEL'); bv.width = .012; bv.segments = 3
        for p in me.polygons: p.use_smooth = n == 'cells'
    return e


def frame_comb(z_bar=3.90, half=1.36, deep=1.14, s=.106, depth=.26):
    """Natural comb hanging from a wooden hive bar, with honey running to its lowest point (x = 0)."""
    wax = principled('wax', (.86, .47, .075), .38, Subsurface_Weight=.6, Subsurface_Scale=.06)
    cap = principled('cap', (.74, .36, .085), .5, Subsurface_Weight=.6, Subsurface_Scale=.06)
    HONEY_THIN.node_tree.nodes['Volume Absorption'].inputs['Density'].default_value = .45
    syrup = principled('syrup', (.86, .25, .006), .05, Transmission_Weight=.35, IOR=1.49, Subsurface_Weight=.5, Subsurface_Scale=.12, Coat_Weight=1)
    wb, hb, cb = bmesh.new(), bmesh.new(), bmesh.new()
    y0 = depth / 2
    edge = lambda x: z_bar - deep * max(0, 1 - (abs(x) / half) ** 2.2) ** .5 + .16 * min(1, abs(x) * 3) * noise.noise(Vector((x * 2.1, 1, 5)))
    def ring(b, x, z, rad, y): return [b.verts.new((x + rad * math.cos(R(30 + 60 * i)), y, z + rad * math.sin(R(30 + 60 * i)))) for i in range(6)]
    def skin(b, *rs):
        for p, q in zip(rs, rs[1:]):
            for i in range(6): b.faces.new((p[i], p[(i + 1) % 6], q[(i + 1) % 6], q[i]))
    w = s * math.sqrt(3); n = int(half / w) + 2
    for row in range(int(deep / (s * 1.5)) + 2):
        for q in range(-n, n + 1):
            x = w * (q + .5 * (row % 2)); z = z_bar - s * .4 - row * s * 1.5
            if abs(x) > half or z - s * .5 < edge(x): continue
            f = -y0 + random.uniform(-.012, .012) + .05 * (abs(x) / half) ** 2
            u = (z_bar - z) / deep + .16 * noise.noise(Vector((x * 1.8, z * 1.8, 2)))
            i0 = ring(wb, x, z, s * .85, y0 - .06)
            skin(wb, ring(wb, x, z, s * 1.001, y0), ring(wb, x, z, s * 1.001, f), ring(wb, x, z, s * .87, f), i0); wb.faces.new(i0)
            if u < .30:   # sealed honey under the bar
                a, b_, c_ = ring(cb, x, z, s * .90, f + .01), ring(cb, x, z, s * .78, f - .016), ring(cb, x, z, s * .4, f - .026 + random.uniform(-.006, .006))
                skin(cb, a, b_, c_); cb.faces.new(c_)
            elif random.random() < .86:
                lv = f + (y0 - f) * random.uniform(.05, .30)
                back, front = ring(hb, x, z, s * .87, y0 - .07), ring(hb, x, z, s * .87, lv)
                skin(hb, back, front); m_ = hb.verts.new((x, lv - .012, z)); hb.faces.new(back)
                for i in range(6): hb.faces.new((front[i], front[(i + 1) % 6], m_))
    for b in (wb, hb, cb):
        for v in b.verts:
            p = Vector((v.co.x * 1.7, 4, v.co.z * 1.7)); n1 = noise.noise_vector(p); n2 = noise.noise_vector(p * 4.1)
            v.co += Vector((n1.x * .035 + n2.x * .008, n1.y * .05, n1.z * .035 + n2.z * .008)) * min(1, (z_bar + .1 - v.co.z) * 3)
    for b, m, nm in ((wb, wax, 'wax'), (hb, HONEY_THIN, 'cells'), (cb, cap, 'caps')):
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        me = bpy.data.meshes.new(nm); b.to_mesh(me); b.free(); me.materials.append(m)
        o = bpy.data.objects.new(nm, me); col.objects.link(o)
        bv = o.modifiers.new('b', 'BEVEL'); bv.width = .008; bv.segments = 2
        for p in me.polygons: p.use_smooth = nm != 'wax'
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, .02, z_bar + .085)); bar = bpy.context.object
    bar.rotation_euler = (0, R(90), 0); bar.scale = (.19, .40, 3.30); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bv = bar.modifiers.new('b', 'BEVEL'); bv.width = .028; bv.segments = 4; bar.data.materials.append(WOOD)
    # honey: threads down the face that meet in one heavy drop at the tip
    mb = bpy.data.metaballs.new('run'); mb.resolution = .02; mb.render_resolution = .014; mb.threshold = .35
    mo = bpy.data.objects.new('run', mb); col.objects.link(mo); mb.materials.append(syrup)
    def ball(x, y, z, r): e = mb.elements.new(); e.co = (x, y, z); e.radius = r
    tip = edge(0)
    # short runs hang from single cells; the middle one feeds the drop
    for x0, z0, z1, r in ((-.62, z_bar - .50, z_bar - .74, .026), (-.27, z_bar - .47, z_bar - .92, .030), (.33, z_bar - .60, z_bar - .90, .028), (.74, z_bar - .44, z_bar - .60, .024), (.03, z_bar - .52, tip - .02, .036)):
        n_ = max(8, int((z0 - z1) / .018))
        for k in range(n_):
            t = k / (n_ - 1); x = x0 * (1 - t if z1 == tip - .02 else 1) + .012 * math.sin(t * 5 + x0 * 9)
            ball(x, -y0 - .012 + (.10 * t ** 3 if z1 == tip - .02 else 0), z0 + (z1 - z0) * t, r * (1 + .9 * t ** 4 + .10 * math.sin(t * 11 + x0 * 5)) * (1 + 1.1 * max(0, 1 - t * 5)))
    for k in range(12):
        t = k / 11; ball(0, -y0 + .08 + .05 * t, tip + .07 - .22 * t, .10 * (1 - t) ** .7 + .034)
    print('TIP', tip)


# ---- studio ---------------------------------------------------------------
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value = (1.0, .86, .58, 1); bg.inputs[1].default_value = .55


def area(loc, sx, sy, power, color, target):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = color
    o = bpy.data.objects.new('a', l); col.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o


T = (0, 0, 1)
area((-4.2, -3.0, 4.2), 1.6, 3.4, 420, (1, .96, .88), T)   # window from the upper left
area((4.0, -1.6, 2.2), .7, 3.6, 120, (1, .93, .80), T)      # thin strip: edge line on the glass
area((1.2, 4.6, 3.4), 3.2, 2.6, 520, (1, .86, .55), T)      # sun from behind: honey glows

# Bright backdrop seen only through glass and honey, never by the camera itself
bd = bpy.data.materials.new('bd'); bd.use_nodes = True; nt = bd.node_tree; nt.nodes.clear()
em = nt.nodes.new('ShaderNodeEmission'); em.inputs[1].default_value = 1.0
# light in the middle, darker to the sides: gives the honey depth and dark glass edges
tc_ = nt.nodes.new('ShaderNodeTexCoord'); gr = nt.nodes.new('ShaderNodeTexGradient'); gr.gradient_type = 'SPHERICAL'
mp_ = nt.nodes.new('ShaderNodeMapping'); mp_.inputs['Location'].default_value = (.35, 0, -.62); mp_.inputs['Scale'].default_value = (.30, 0, .26)
cr_ = nt.nodes.new('ShaderNodeValToRGB'); cr_.color_ramp.elements[0].color = (.30, .13, .02, 1); cr_.color_ramp.elements[1].color = (1.5, 1.02, .42, 1); cr_.color_ramp.elements[1].position = .75
nt.links.new(tc_.outputs['Object'], mp_.inputs[0]); nt.links.new(mp_.outputs[0], gr.inputs[0]); nt.links.new(gr.outputs[0], cr_.inputs[0]); nt.links.new(cr_.outputs[0], em.inputs[0])
o_ = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], o_.inputs[0])
me = bpy.data.meshes.new('bd'); me.from_pydata([(-7, 5.4, -2), (7, 5.4, -2), (7, 5.4, 7), (-7, 5.4, 7)], [], [(0, 1, 2, 3)]); me.materials.append(bd)
b_ = bpy.data.objects.new('bd', me); col.objects.link(b_); b_.visible_camera = False; b_.visible_shadow = False

me = bpy.data.meshes.new('floor'); me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
floor = bpy.data.objects.new('floor', me); col.objects.link(floor); me.materials.append(principled('floor', (.93, .66, .22), .6)); floor.is_shadow_catcher = True

cam_d = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cam_d); col.objects.link(cam); scene.camera = cam
cam_d.lens = 90


def look(loc, target, w, h, shift=0):
    cam.location = loc; cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x = w; scene.render.resolution_y = h


scene.render.engine = 'CYCLES'; c = scene.cycles
c.device = 'CPU'; c.samples = SAMPLES; c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .025
c.max_bounces = 10 if JOB != 'comb' else 6; c.transmission_bounces = 9 if JOB != 'comb' else 5; c.transparent_max_bounces = 12; c.caustics_refractive = True; c.sample_clamp_indirect = 6; c.blur_glossy = .5
scene.render.film_transparent = True; c.film_transparent_glass = True; c.film_transparent_roughness = .1
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = -.05
scene.render.threads_mode = 'FIXED'; scene.render.threads = 8

HERO = ('hero', 'jar_empty', 'jar_full', 'frame_comb')
if JOB not in (*HERO, 'comb'):
    SIZE = max(SIZE, 680)
    cam_d.lens = 115 if 'oil' in JOB else 118
L_ = lambda n: os.path.join(LABELS, n + '.png')
if JOB == 'hero':
    h, neck = jar(label_png=L_('honey500'), open_top=True)
    # dipper lifted above the open jar, honey running back down
    dipper((.10, .02, 2.86), (R(8), R(38), 0))
    stream((-.13, .02, 2.60), h * .93)
    look((0, -11.2, 2.75), (.12, 0, 1.78), int(SIZE * .80), SIZE)
    cam_d.lens = 84
elif JOB in HERO:
    if JOB == 'frame_comb':
        floor.hide_render = True; b_.hide_render = True
        area((-2.2, -5, 6.2), 1.4, 1.4, 330, (1, .95, .85), (0, 0, 3.3)); frame_comb()
    else:  # a narrow label leaves glass on both sides, so the honey is seen rising
        jar(label_png=L_('honey500'), open_top=True, content=HONEY if JOB == 'jar_full' else None, lab=(.42, 1.085), arc=112)
    look((0, -11.2, 2.75), (0, 0, 1.78), int(SIZE * .80), SIZE)
    cam_d.lens = 84
elif JOB == 'comb':
    floor.hide_render = True; b_.hide_render = True
    comb((-1.2, 0, 0), (R(90), 0, 0), 9, 8, .19, .30)
    area((-2.5, -5, 5), 1.2, 1.2, 420, (1, .95, .85), (0, 0, 1.5))
    look((.35, -8.6, 3.1), (.0, 0, 1.55), SIZE, SIZE)
elif JOB == 'plain_honey':
    jar(label_png=L_(JOB)); look((0, -9.6, 2.35), (0, 0, 1.02), SIZE, SIZE)
elif JOB == 'plain_ghee':
    jar(r=.76, h=1.30, label_png=L_(JOB), content=GHEE, lab=(.24, 1.04), arc=146); look((0, -9.6, 2.35), (0, 0, 1.02), SIZE, SIZE)
elif JOB == 'plain_oil':
    bottle('groundnut', r=.52, png=L_(JOB)); look((0, -12.2, 2.75), (0, 0, 1.46), SIZE, SIZE)
elif JOB.startswith('honey'):
    if JOB == 'honey500': jar(label_png=L_(JOB))
    else: jar(r=.72, h=1.12, label_png=L_(JOB), lab=(.20, .90), arc=140)
    look((0, -9.6, 2.35), (0, 0, 1.02), SIZE, SIZE)
elif JOB.startswith('ghee'):
    m = principled('steel', (.80, .55, .20), .28, Metallic=1.0)
    if JOB == 'ghee500': jar(r=.76, h=1.30, label_png=L_(JOB), content=GHEE, lidmat=m, lab=(.24, 1.04), arc=146)
    else: jar(r=.86, h=1.66, label_png=L_(JOB), content=GHEE, lidmat=m, lab=(.34, 1.26), arc=146)
    look((0, -9.6, 2.35), (0, 0, 1.02), SIZE, SIZE)
else:
    k = JOB.split('_')[1]
    bottle(k, r=.60 if k == 'groundnut' else .52, png=L_(JOB))
    look((0, -12.2, 2.75), (0, 0, 1.46), SIZE, SIZE)

scene.render.filepath = os.path.join(OUT, JOB + '.png')
bpy.ops.render.render(write_still=True)
