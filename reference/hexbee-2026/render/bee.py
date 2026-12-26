"""HexBee bee sprites. Everything is modelled here, no outside assets.
Run: nice Blender -b -P bee.py -- <outdir> <job> [size] [samples]
Jobs: test, fly (yaw x wing phases), land, walk (seen from above, for the bees on the comb)
"""
import bpy, sys, math, random, os
from mathutils import Vector, Matrix, noise

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; JOB = argv[1]
SIZE = int(argv[2]) if len(argv) > 2 else 480
SAMPLES = int(argv[3]) if len(argv) > 3 else 64
os.makedirs(OUT, exist_ok=True)
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection
R = math.radians


def node(mat, t):
    return next(n for n in mat.node_tree.nodes if n.type == t)


def mat_principled(name, color, rough=0.45, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = node(m, 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    for k, v in kw.items():
        b.inputs[k.replace('_', ' ')].default_value = v
    return m


def hair_mat(name, a, b, rough=0.35):
    """Two-tone hair: root colour a -> tip colour b, small random change per strand."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    h = nt.nodes.new('ShaderNodeBsdfHairPrincipled')
    info = nt.nodes.new('ShaderNodeHairInfo')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    hsv = nt.nodes.new('ShaderNodeHueSaturation')
    mr = nt.nodes.new('ShaderNodeMapRange')
    ramp.color_ramp.elements[0].color = (*a, 1)
    ramp.color_ramp.elements[1].color = (*b, 1)
    ramp.color_ramp.elements[1].position = 0.65
    mr.inputs['To Min'].default_value = 0.65
    mr.inputs['To Max'].default_value = 1.3
    L = nt.links.new
    L(info.outputs['Intercept'], ramp.inputs['Fac'])
    L(info.outputs['Random'], mr.inputs['Value'])
    L(mr.outputs['Result'], hsv.inputs['Value'])
    L(ramp.outputs['Color'], hsv.inputs['Color'])
    L(hsv.outputs['Color'], h.inputs['Color'])
    h.inputs['Roughness'].default_value = rough
    L(h.outputs['BSDF'], out.inputs['Surface'])
    return m


M_DARK = mat_principled('chitin', (0.022, 0.011, 0.006), 0.32, Coat_Weight=0.35)
M_LEG = mat_principled('leg', (0.045, 0.018, 0.008), 0.36, Coat_Weight=0.3)
M_EYE = mat_principled('eye', (0.012, 0.007, 0.005), 0.16, Coat_Weight=0.8)
nt = M_EYE.node_tree
vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 95
bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25; bump.inputs['Distance'].default_value = 0.004
nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
nt.links.new(bump.outputs['Normal'], node(M_EYE, 'BSDF_PRINCIPLED').inputs['Normal'])
M_POLLEN = mat_principled('pollen', (0.85, 0.42, 0.04), 0.85)

H_THORAX = hair_mat('h_thorax', (0.035, 0.015, 0.005), (0.47, 0.215, 0.042))
H_PALE = hair_mat('h_pale', (0.22, 0.11, 0.035), (0.72, 0.47, 0.20))
H_LEG = hair_mat('h_leg', (0.03, 0.012, 0.006), (0.22, 0.10, 0.03))


def add_obj(name, mesh, mats, parent=None):
    o = bpy.data.objects.new(name, mesh)
    for m in mats:
        o.data.materials.append(m)
    col.objects.link(o)
    if parent:
        o.parent = parent
    return o


def ellipsoid(name, loc, scale, mats, seg=64, rings=40, rot=(0, 0, 0), warp=None):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1)
    for v in bm.verts:
        if warp:
            v.co = warp(v.co.copy())
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = add_obj(name, me, mats)
    o.location = loc
    o.rotation_euler = rot
    return o


def fur(o, count, length, slot, child=12, comb=(0, 0, 0), radius=0.0032, rough=0.03, density=None, seed=1, clump=0.15):
    ps_mod = o.modifiers.new('fur', 'PARTICLE_SYSTEM')
    ps = ps_mod.particle_system
    s = ps.settings
    ps.seed = seed
    s.type = 'HAIR'
    s.use_advanced_hair = True
    s.count = count
    s.hair_step = 4
    s.emit_from = 'FACE'
    s.distribution = 'RAND'
    s.normal_factor = 0.02
    s.object_align_factor = comb
    s.factor_random = 0.006
    s.hair_length = length
    s.length_random = 0.45
    s.child_type = 'INTERPOLATED'
    s.rendered_child_count = child
    s.child_percent = 1
    s.clump_factor = clump
    s.roughness_1 = rough
    s.roughness_1_size = 0.4
    s.roughness_2 = rough
    s.roughness_endpoint = rough * 0.8
    s.root_radius = 1.0
    s.tip_radius = 0.12
    s.radius_scale = radius
    s.material = slot
    s.render_step = 4
    s.use_hair_bspline = False
    if density:
        ps.vertex_group_density = density
    return ps


root = bpy.data.objects.new('bee', None); col.objects.link(root)

# ---- thorax -------------------------------------------------------------
thorax = ellipsoid('thorax', (0.20, 0, 0.03), (0.29, 0.25, 0.25), [M_DARK, H_THORAX])
fur(thorax, 3600, 0.078, 2, child=14, comb=(-0.016, 0, 0.004), radius=0.0025, rough=0.022, clump=0.3)
# scutellum: small bald-ish shield at the back
sc = ellipsoid('scutellum', (-0.015, 0, 0.205), (0.075, 0.13, 0.055), [M_LEG, H_THORAX], rot=(0, R(-25), 0))
fur(sc, 260, 0.06, 2, child=10, comb=(-0.01, 0, 0))

# ---- head ---------------------------------------------------------------
def head_warp(c):
    # narrower toward the mouth, flatter face
    t = (c.z + 1) / 2
    c.y *= 0.55 + 0.45 * t ** 0.7
    if c.x > 0:
        c.x *= 0.82
    return c

head_e = bpy.data.objects.new('head_e', None); col.objects.link(head_e)
head_e.location = (0.575, 0, -0.035); head_e.rotation_euler = (0, R(14), 0)
head = ellipsoid('head', (0, 0, 0), (0.135, 0.205, 0.20), [M_DARK, H_THORAX, H_PALE], warp=head_warp)
fur(head, 800, 0.036, 2, child=9, comb=(0.002, 0, 0.003), radius=0.0026)
parts_head = [head]
for sy in (-1, 1):
    e = ellipsoid('eye', (0.018, sy * 0.148, 0.035), (0.082, 0.062, 0.142), [M_EYE], rot=(R(sy * 13), R(4), R(sy * 16)))
    parts_head.append(e)
for x, y, z in ((0.035, 0, 0.198), (0.012, 0.032, 0.196), (0.012, -0.032, 0.196)):
    parts_head.append(ellipsoid('ocellus', (x, y, z), (0.014,) * 3, [M_EYE], 16, 12))
# clypeus + mandibles
parts_head.append(ellipsoid('clypeus', (0.085, 0, -0.10), (0.045, 0.075, 0.075), [M_DARK], rot=(0, R(12), 0)))
for sy in (-1, 1):
    parts_head.append(ellipsoid('mandible', (0.055, sy * 0.045, -0.20), (0.028, 0.024, 0.062), [M_LEG], 24, 16, rot=(R(sy * 26), R(-6), 0)))


def tube(name, pts, radii, mat, parent=None, res=10, hair=None):
    """Smooth tapered tube through pts, returned as a mesh object."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    cu.resolution_u = res
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for bp, p, r in zip(sp.bezier_points, pts, radii):
        bp.co = p; bp.radius = r
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    tmp = bpy.data.objects.new(name + '_c', cu); col.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    for p in me.polygons:
        p.use_smooth = True
    me.materials.clear()
    o = add_obj(name, me, [mat] + ([hair] if hair else []), parent)
    return o


# antennae: scape + 11 flagellum beads
ant = []
for sy in (-1, 1):
    a0 = Vector((0.105, sy * 0.035, 0.03))
    a1 = a0 + Vector((0.075, sy * 0.055, 0.125))
    ant.append(tube('scape', [a0, a0.lerp(a1, .5) + Vector((.012, 0, 0)), a1], [0.013, 0.0145, 0.012], M_LEG, head_e))
    d = Vector((0.95, sy * 0.42, -0.30)).normalized()
    p = a1.copy(); pts = [p.copy()]; rad = [0.010]
    for i in range(11):
        d = (d + Vector((-0.005, sy * 0.012, -0.055))).normalized()
        p = p + d * 0.0215
        pts += [p.copy() - d * 0.006, p.copy()]; rad += [0.0148, 0.0118]
    ant.append(tube('flagellum', pts, rad, M_LEG, head_e, res=4))
for o in parts_head:
    o.parent = head_e

# ---- abdomen ------------------------------------------------------------
SEGS = 6
LEN = 1.16


def abdomen():
    nu, nv = 260, 96
    verts, faces, cols, dens = [], [], [], []
    bounds = [0.0, 0.17, 0.36, 0.55, 0.72, 0.87, 1.0]
    for i in range(nu + 1):
        u = i / nu
        prof = (math.sin(math.pi * min(1, u * 1.28 + 0.02) * 0.5) ** 0.62) * max(0.0, 1 - max(0, (u - 0.42) / 0.58) ** 2.3) ** 0.62
        prof = max(prof, 0.012)
        k = next(j for j in range(SEGS) if u <= bounds[j + 1] + 1e-9)
        s = (u - bounds[k]) / (bounds[k + 1] - bounds[k])
        lip = 0.030 * s ** 1.5 - 0.012 - (0.018 * max(0, (s - 0.965) / 0.035))
        r = 0.300 * prof + lip * min(1, prof * 1.6)
        x = -u * LEN
        droop = -0.17 * u ** 1.9
        for j in range(nv):
            a = 2 * math.pi * j / nv
            cy, cz = math.sin(a), math.cos(a)
            flat = 0.90 if cz < 0 else 0.97
            n = noise.noise(Vector((u * 9, cy * 2.2, cz * 2.2))) * 0.16 + noise.noise(Vector((u * 60, a * 7, 3))) * 0.05
            verts.append((x, r * cy * 1.03, r * cz * flat + droop))
            # colour: amber front, dark band behind, more black toward the tip
            band = 0.50 - 0.085 * k + n + 0.10 * (1 - abs(cz)) * (1 if cz < 0 else .3)
            t = max(0, min(1, (s - band) / 0.13))
            t = t * t * (3 - 2 * t)
            if k == SEGS - 1: t = max(t, 0.88)
            amber = Vector((0.42, 0.135, 0.012)).lerp(Vector((0.60, 0.25, 0.035)), max(0, 1 - s * 2.5))
            dark = Vector((0.026, 0.011, 0.005))
            c = amber.lerp(dark, t)
            cols.append((*c, 1))
            # pale hair bands sit at the front of every ring
            dens.append(max(0.0, 1 - s * 1.8) * (1.0 if k else 1.4) + 0.22)
    for i in range(nu):
        for j in range(nv):
            a = i * nv + j; b = i * nv + (j + 1) % nv
            faces.append((a, a + nv, b + nv, b))
    faces.append(tuple(range(nu * nv, (nu + 1) * nv)))
    me = bpy.data.meshes.new('abdomen')
    me.from_pydata(verts, [], faces)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(cols):
        ca.data[i].color = c
    for p in me.polygons:
        p.use_smooth = True
    m = mat_principled('abdomen', (1, 1, 1), 0.30, Coat_Weight=0.45, Coat_Roughness=0.12, Subsurface_Weight=0.12, Subsurface_Scale=0.03)
    nt = m.node_tree
    at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'
    nt.links.new(at.outputs['Color'], node(m, 'BSDF_PRINCIPLED').inputs['Base Color'])
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 90; nz.inputs['Detail'].default_value = 4
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.16; bp.inputs['Distance'].default_value = 0.01
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], node(m, 'BSDF_PRINCIPLED').inputs['Normal'])
    o = add_obj('abdomen', me, [m, H_PALE, H_THORAX])
    vg = o.vertex_groups.new(name='d')
    for i, d in enumerate(dens):
        vg.add([i], min(1, d), 'REPLACE')
    vf = o.vertex_groups.new(name='front')
    for i in range(len(verts)):
        u = (i // nv) / nu
        w = max(0, 1 - u / 0.16)
        if w > 0:
            vf.add([i], w, 'REPLACE')
    fur(o, 8000, 0.062, 2, child=9, comb=(-0.013, 0, 0), radius=0.0024, rough=0.014, density='d', seed=3, clump=0.05)
    fur(o, 900, 0.10, 3, child=12, comb=(-0.008, 0, 0.002), radius=0.0028, density='front', seed=5)
    return o


abd = abdomen()
abd.location = (-0.075, 0, 0.01)
petiole = ellipsoid('petiole', (-0.085, 0, -0.01), (0.07, 0.075, 0.075), [M_DARK])

# ---- legs ---------------------------------------------------------------
LEG_FLY = {  # hip, knee, ankle, toe (y for the left side)
    'front': [(0.36, 0.10, -0.17), (0.47, 0.20, -0.25), (0.50, 0.17, -0.40), (0.41, 0.13, -0.50)],
    'mid': [(0.22, 0.13, -0.20), (0.24, 0.31, -0.29), (0.14, 0.30, -0.49), (0.01, 0.24, -0.62)],
    'hind': [(0.06, 0.13, -0.19), (-0.07, 0.29, -0.27), (-0.31, 0.29, -0.47), (-0.52, 0.21, -0.60)],
}
LEG_LAND = {
    'front': [(0.36, 0.11, -0.17), (0.52, 0.29, -0.13), (0.62, 0.36, -0.36), (0.74, 0.38, -0.50)],
    'mid': [(0.22, 0.14, -0.20), (0.24, 0.42, -0.13), (0.19, 0.57, -0.37), (0.13, 0.66, -0.50)],
    'hind': [(0.06, 0.13, -0.19), (-0.17, 0.36, -0.08), (-0.39, 0.47, -0.36), (-0.59, 0.51, -0.50)],
}


def build_legs(pose):
    objs = []
    for name, pts in pose.items():
        for sy in (-1, 1):
            jit = 0.018 if pose is LEG_FLY else 0.03
            P = [Vector((x + random.uniform(-jit, jit), y * sy, z + (random.uniform(-jit, jit) if i in (1, 2) else 0)))
                 for i, (x, y, z) in enumerate(pts)]
            hip, knee, ank, toe = P
            objs.append(tube('coxa', [hip + Vector((0, -sy * .05, .06)), hip, hip.lerp(knee, .12)], [.04, .038, .026], M_LEG, hair=H_LEG))
            fem = tube('femur', [hip, hip.lerp(knee, .4), hip.lerp(knee, .8), knee], [.024, .033, .026, .019], M_LEG, hair=H_LEG)
            w = 0.040 if name == 'hind' else 0.026
            tib = tube('tibia', [knee, knee.lerp(ank, .35), knee.lerp(ank, .85), ank], [.017, .024, w, w * .8], M_LEG, hair=H_LEG)
            objs += [fem, tib]
            # tarsus: basitarsus + 4 small joints + claws
            d = toe - ank
            ts = [ank + d * f for f in (0, .08, .36, .44)]
            bw = 0.034 if name == 'hind' else 0.018
            bas = tube('basi', ts, [bw * .6, bw, bw * .9, .010], M_LEG, hair=H_LEG)
            objs.append(bas)
            pts2, rad2 = [], []
            for f in (.44, .50, .57, .60, .67, .71, .78, .82, .90, .95):
                sag = Vector((0, 0, -0.02 * math.sin((f - .44) * math.pi)))
                pts2.append(ank + d * f + sag); rad2.append(.0068 if len(pts2) % 2 else .0115)
            objs.append(tube('tarsus', pts2, rad2, M_LEG, res=4))
            end = pts2[-1]; dn = d.normalized()
            for c in (-1, 1):
                objs.append(tube('claw', [end, end + dn * .028 + Vector((0, c * .014, .004)), end + dn * .046 + Vector((0, c * .012, -.018))], [.0075, .005, .0015], M_LEG, res=6))
            for o, n in ((fem, 130), (tib, 200), (bas, 110)):
                fur(o, n, 0.030, 2, child=6, radius=0.0019, rough=0.008, seed=random.randint(1, 99))
            if name == 'hind':  # pollen basket
                c = knee.lerp(ank, .66) + Vector((0, sy * .032, .004))
                q = (ank - knee).to_track_quat('X', 'Z').to_euler()
                po = ellipsoid('pollen', c, (.098, .052, .062), [M_POLLEN], 48, 32, rot=q,
                               warp=lambda v: v * (1 + .10 * noise.noise(v * 2.4) + .05 * noise.noise(v * 9)))
                nt = M_POLLEN.node_tree
                objs.append(po)
    return objs


nt = M_POLLEN.node_tree
if not any(n.type == 'BUMP' for n in nt.nodes):
    v = nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 9
    tc = nt.nodes.new('ShaderNodeTexCoord')
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .9; b.inputs['Distance'].default_value = .02; b.invert = True
    nt.links.new(tc.outputs['Object'], v.inputs['Vector']); v.inputs['Scale'].default_value = 55
    nt.links.new(v.outputs['Distance'], b.inputs['Height'])
    nt.links.new(b.outputs['Normal'], node(M_POLLEN, 'BSDF_PRINCIPLED').inputs['Normal'])

# ---- wings --------------------------------------------------------------
def wing_mat():
    m = bpy.data.materials.new('wing'); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value = (0.97, 0.93, 0.86, 1)
    pr = nt.nodes.new('ShaderNodeBsdfPrincipled')
    pr.inputs['Base Color'].default_value = (0.92, 0.86, 0.76, 1)
    pr.inputs['Roughness'].default_value = 0.22
    pr.inputs['Thin Film Thickness'].default_value = 380
    pr.inputs['Thin Film IOR'].default_value = 1.4
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.26; mr.inputs['To Max'].default_value = 0.70
    mix = nt.nodes.new('ShaderNodeMixShader')
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 16
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .02
    L = nt.links.new
    L(nz.outputs['Fac'], bp.inputs['Height']); L(bp.outputs['Normal'], pr.inputs['Normal'])
    L(lw.outputs['Facing'], mr.inputs['Value']); L(mr.outputs['Result'], mix.inputs['Fac'])
    L(tr.outputs[0], mix.inputs[1]); L(pr.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs['Surface'])
    return m


M_WING = wing_mat()
M_VEIN = mat_principled('vein', (0.13, 0.055, 0.02), 0.4)

# wing plane: x = along the span (hinge at 0), y = toward the back edge
FORE = [(0, 0), (.12, -.035), (.35, -.055), (.62, -.05), (.86, -.005), (.985, .085), (1.0, .17), (.93, .265), (.78, .325), (.60, .335), (.42, .30), (.25, .215), (.10, .10), (.02, .04)]
FORE_V = [
    [(0, 0), (.12, -.033), (.35, -.052), (.62, -.047), (.80, -.018)],
    [(.01, .01), (.16, .000), (.38, -.012), (.60, -.012), (.66, -.045)],
    [(.02, .03), (.18, .075), (.36, .105), (.52, .115), (.70, .125), (.88, .175)],
    [(.03, .04), (.16, .125), (.32, .20), (.47, .25)],
    [(.38, -.012), (.40, .05), (.36, .105)],
    [(.60, -.012), (.70, .02), (.84, .03), (.93, .05)],
    [(.52, .02), (.50, .07), (.52, .115)],
    [(.60, -.012), (.62, .05), (.585, .118)],
    [(.70, .02), (.735, .07), (.70, .125)],
    [(.40, .045), (.52, .03), (.62, .045), (.73, .06)],
    [(.36, .105), (.37, .16), (.32, .20)],
    [(.52, .115), (.55, .18), (.62, .245), (.66, .325)],
    [(.55, .18), (.45, .21), (.42, .295)],
]
HIND = [(0, 0), (.15, -.02), (.40, -.035), (.62, -.015), (.72, .06), (.68, .15), (.52, .21), (.33, .205), (.16, .13), (.04, .05)]
HIND_V = [
    [(0, 0), (.15, -.018), (.40, -.032), (.60, -.014)],
    [(.02, .02), (.20, .045), (.40, .06), (.62, .10)],
    [(.03, .03), (.18, .10), (.32, .165), (.36, .205)],
    [(.40, -.032), (.42, .015), (.40, .06)],
    [(.30, .055), (.29, .10), (.25, .135)],
]


def smooth_loop(pts, n=10):
    out = []
    N = len(pts)
    for i in range(N):
        p0, p1, p2, p3 = (Vector((*pts[(i + k) % N], 0)) for k in (-1, 0, 1, 2))
        for s in range(n):
            t = s / n
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return out


def bend(p, k):
    # slight camber + ripples so light breaks across the membrane
    z = 0.035 * math.sin(p.x * 2.6) - 0.10 * p.y * p.y + 0.006 * math.sin(p.x * 23 + p.y * 9) + 0.004 * math.sin(p.y * 40)
    return Vector((p.x * k, p.y * k, z * k))


def wing(name, outline, veins, k, sy):
    import bmesh
    from mathutils.geometry import delaunay_2d_cdt
    loop = smooth_loop(outline)
    inner = [Vector((x / 60, y / 60)) for x in range(0, 61) for y in range(-5, 22)]
    vs = [p.to_2d() for p in loop]
    n = len(vs)
    res = delaunay_2d_cdt(vs + inner, [(i, (i + 1) % n) for i in range(n)], [list(range(n))], 1, 1e-5)
    me = bpy.data.meshes.new(name)
    me.from_pydata([bend(Vector((v.x, v.y, 0)), k) for v in res[0]], [], res[2])
    for p in me.polygons: p.use_smooth = True
    mem = add_obj(name, me, [M_WING])
    objs = [mem]
    for vv in veins:
        pts = [bend(Vector((x, y, 0)), k) for x, y in vv]
        r0 = 0.0062 if vv[0][0] < 0.05 else 0.0036
        objs.append(tube('vein', pts, [r0 * (1 - .55 * i / len(pts)) for i in range(len(pts))], M_VEIN, res=8))
    edge = [bend(p, k) for p in loop[::4]]
    objs.append(tube('rim', edge[:26], [0.0042] * len(edge[:26]), M_VEIN, res=3))
    hinge = bpy.data.objects.new(name + '_hinge', None); col.objects.link(hinge)
    flip = bpy.data.objects.new(name + '_flip', None); col.objects.link(flip)
    flip.parent = hinge
    # local x (span) -> outward (y); local y (chord) -> backward (-x)
    flip.matrix_local = Matrix(((0, -1, 0, 0), (sy, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    for o in objs:
        o.parent = flip
    return hinge


wings = {}
for sy in (-1, 1):
    f = wing('fore', FORE, FORE_V, 1.12, sy); f.location = (0.235, sy * 0.185, 0.17); f.rotation_mode = 'XYZ'
    h = wing('hind', HIND, HIND_V, 1.02, sy); h.location = (0.105, sy * 0.185, 0.145); h.rotation_mode = 'XYZ'
    wings[sy] = (f, h)

for o in list(col.objects):
    if o.parent is None and o is not root:
        o.parent = root


def pose_wings_folded():
    for sy, (f, h) in wings.items():
        # laid back over the abdomen, a small V when seen from above
        f.rotation_euler = (R(sy * 9), R(-9), R(sy * 66))
        h.rotation_euler = (R(sy * 5), R(-9), R(sy * 60))


def stroke(t):
    """Wing angle at phase t (0..1): up +72 deg, down -28 deg, sweep and twist."""
    a = 22 + 50 * math.cos(2 * math.pi * t)
    sweep = 14 * math.sin(2 * math.pi * t)
    twist = -26 * math.sin(2 * math.pi * t)
    return a, sweep, twist


def key_wings(phase, frame, span):
    """Keyframe across the shutter so Cycles draws a true motion blur."""
    for k in range(-4, 5):
        t = phase + span * k / 8
        a, sw, tw = stroke(t)
        for sy, (f, h) in wings.items():
            for o, lag in ((f, 0), (h, .02)):
                aa, sw, tw = stroke(t - lag)
                m = Matrix.Rotation(R(sy * (10 + sw)), 3, 'Z') @ Matrix.Rotation(R(sy * aa), 3, 'X') @ Matrix.Rotation(R(tw), 3, 'Y')
                o.rotation_mode = 'QUATERNION'
                q = m.to_quaternion()
                o.rotation_quaternion = q
                o.keyframe_insert('rotation_quaternion', frame=frame + k / 8)


# ---- light, camera, render ---------------------------------------------
world = bpy.data.worlds.new('w'); scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
wn = world.node_tree
tc = wn.nodes.new('ShaderNodeTexCoord'); sep = wn.nodes.new('ShaderNodeSeparateXYZ'); cr = wn.nodes.new('ShaderNodeValToRGB')
cr.color_ramp.elements[0].position = 0.30; cr.color_ramp.elements[0].color = (0.62, 0.42, 0.16, 1)
cr.color_ramp.elements[1].position = 0.75; cr.color_ramp.elements[1].color = (0.90, 0.95, 1.0, 1)
mr = wn.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1
wn.links.new(tc.outputs['Generated'], sep.inputs[0]); wn.links.new(sep.outputs['Z'], mr.inputs['Value'])
wn.links.new(mr.outputs[0], cr.inputs[0]); wn.links.new(cr.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 0.42


def area(loc, size, power, color, target=(0, 0, 0)):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = color
    o = bpy.data.objects.new('a', l); col.objects.link(o)
    o.location = Vector(loc) + Vector((0, 0, -7.2))  # camera space, centred on the bee
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


cam_d = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cam_d); col.objects.link(cam); scene.camera = cam
cam_d.lens = 85
rig = bpy.data.objects.new('rig', None); col.objects.link(rig)
# lights are fixed to the camera, so every sprite is lit from the same screen side (upper left)
for l in (area((-3.2, 3.0, 4.2), 1.3, 215, (1.0, .93, .80)), area((3.5, 2.0, 1.2), 2.6, 45, (1.0, .80, .45)), area((1.8, 2.6, -4.0), 1.6, 230, (1.0, .90, .70)), area((-1.0, -3.2, 2.5), 3.0, 22, (1.0, .82, .45))):
    l.parent = cam


def view(yaw, pitch, dist=6.6, target=(-0.02, 0, 0.02)):
    """yaw 0 = pure side view facing right; 90 = facing the camera."""
    a = R(-90 + yaw)
    d = Vector((math.cos(a) * math.cos(R(pitch)), math.sin(a) * math.cos(R(pitch)), math.sin(R(pitch))))
    cam.location = Vector(target) + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()


scene.render.engine = 'CYCLES'
c = scene.cycles
c.device = 'CPU'; c.samples = SAMPLES; c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.02
c.max_bounces = 8; c.transparent_max_bounces = 16; c.film_exposure = 1.0
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
try: scene.view_settings.look = 'AgX - Medium High Contrast'
except TypeError: pass
scene.view_settings.exposure = 0.15
scene.render.threads_mode = 'FIXED'; scene.render.threads = 8


def shoot(name):
    scene.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)


def fly(yaw, pitch, phase, name, span=0.30):
    key_wings(phase, 10, span)
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 1.0
    c.motion_blur_position = 'CENTER'
    for sy, ws in wings.items():
        for w in ws:
            for ch in [w] + list(w.children_recursive):
                ch.cycles.motion_steps = 4
                ch.cycles.use_motion_blur = True
    root.rotation_euler = (0, R(-14), 0)  # nose-up hover
    scene.frame_set(10)
    view(yaw, pitch, dist=6.9, target=(-0.10, 0, 0.10))
    shoot(name)


if JOB == 'test':
    build = build_legs(LEG_FLY)
    for o in build: o.parent = root
    fly(38, 12, 0.10, 'fly')
elif JOB == 'fly':
    for o in build_legs(LEG_FLY): o.parent = root
    yaws = [float(x) for x in argv[4].split(',')]
    n = int(argv[5])
    for y in yaws:
        for i in range(n):
            p = os.path.join(OUT, f'fly_{int(y)}_{i}.png')
            if os.path.exists(p): continue
            fly(y, 12, i / n, f'fly_{int(y)}_{i}')
elif JOB == 'land':
    for o in build_legs(LEG_LAND): o.parent = root
    pose_wings_folded()
    n = int(argv[4]) if len(argv) > 4 else 1
    for i in range(n):
        s = math.sin(2 * math.pi * i / n)
        abd.rotation_euler = (0, R(2.2 * s), 0)
        abd.scale = (1 + .018 * s, 1, 1)
        head_e.rotation_euler = (0, R(24 + 3 * math.cos(2 * math.pi * i / n)), R(4 * s))
        view(34, 17, dist=6.0, target=(-0.10, 0, -0.05))
        shoot(f'land_{i}')
elif JOB == 'walk':
    n = int(argv[4]) if len(argv) > 4 else 4
    pose_wings_folded()
    for i in range(n):
        random.seed(11)
        ph = 2 * math.pi * i / n
        pose = {}
        # two sets of three legs step in turn; build_legs mirrors, so each side is built on its own
        made = []
        for sy in (-1, 1):
            for k, (name, pts) in enumerate(LEG_LAND.items()):
                st = math.sin(ph + math.pi * ((k + (sy > 0)) % 2))
                up = max(0, math.cos(ph + math.pi * ((k + (sy > 0)) % 2)))
                pose = {name: [(x + .10 * st * w, y, z + .06 * up * w) for (x, y, z), w in zip(pts, (0, .45, .9, 1))]}
                new = build_legs(pose)
                for o in new:
                    b = [o.matrix_world @ Vector(c_) for c_ in o.bound_box]
                    if sum(v.y for v in b) * sy < 0: bpy.data.objects.remove(o)
                    else: o.parent = root; made.append(o)
        abd.rotation_euler = (0, 0, R(3 * math.sin(ph)))
        view(0, 80, dist=6.6, target=(-0.12, 0, 0))
        shoot(f'walk_{i}')
        for o in made: bpy.data.objects.remove(o)
