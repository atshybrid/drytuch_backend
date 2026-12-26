"""HexBee meadow: pink flower (own model) and blurred meadow background.
Run: nice Blender -b -P meadow.py -- <outdir> <bg|flower> <hdri.hdr> [height] [samples]
Sky/meadow photo: Poly Haven "meadow_2" (CC0).
"""
import bpy, sys, math, os, random
from mathutils import Vector, noise, Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
OUT, JOB, HDR = argv[:3]
H = int(argv[3]) if len(argv) > 3 else 500
SAMPLES = int(argv[4]) if len(argv) > 4 else 48
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; col = scene.collection; R = math.radians
random.seed(11)


def node(m, t): return next(n for n in m.node_tree.nodes if n.type == t)


def leafy(name, stops, rough=.5, trans=.45, attr=True):
    """Thin plant tissue: glossy front, light passes through from behind."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    b = node(m, 'BSDF_PRINCIPLED'); out = node(m, 'OUTPUT_MATERIAL'); L = nt.links.new
    b.inputs['Roughness'].default_value = rough; b.inputs['Sheen Weight'].default_value = .3
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
    t = nt.nodes.new('ShaderNodeBsdfTranslucent'); mix = nt.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = trans
    L(a.outputs[0], b.inputs['Base Color']); L(a.outputs[0], t.inputs[0])
    L(b.outputs[0], mix.inputs[1]); L(t.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
    return m


M_PETAL = leafy('petal', None, .55, .42); M_GREEN = leafy('green', None, .42, .4); M_DISC = leafy('disc', None, .75, .1)


def mesh(name, verts, faces, cols, mat):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(cols): ca.data[i].color = (*c, 1)
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat); return me


def petal_mesh(seed, tone):
    rnd = random.Random(seed); nu, nv = 60, 44; vs, cs, fs = [], [], []
    curl = rnd.uniform(-.05, .14); wav = rnd.uniform(0, 6); sk = rnd.uniform(-.06, .06)
    for i in range(nu + 1):
        u = i / nu
        w = .40 * (math.sin(math.pi * min(1, u * .62 + .02)) ** .85) * (1 if u < .82 else (1 - ((u - .82) / .18) ** 2 * .42))
        for j in range(nv + 1):
            v = j / nv * 2 - 1
            notch = .055 * (math.cos(v * math.pi * 2.5) * .5 + .5) + .10 * v * v  # toothed tip
            r = .16 + u * (1.02 - notch * u ** 6)
            y = v * w + sk * u * u
            groove = .010 * math.cos(v * 19) * (1 - .4 * u) * min(1, u * 5)
            z = .20 * math.sin(u * 1.7) - (.24 + curl) * u ** 2.6 - .10 * v * v * (1 - u * .3) + groove
            z += .028 * math.sin(u * 6 + wav + v * 2) * u + .012 * noise.noise(Vector((u * 5, v * 4, seed)))
            vs.append((r, y, z))
            vein = .86 + .14 * math.cos(v * 38 + noise.noise(Vector((u * 3, v * 3, seed))) * 2)
            deep = Vector((.42, .012, .13)); mid = Vector((.86, .10, .32)); tip = Vector((.95, .33, .54))
            c = deep.lerp(mid, min(1, u / .34)).lerp(tip, max(0, (u - .3) / .7) * .85) * vein * tone
            cs.append(tuple(min(1, x) for x in c))
    n = nv + 1
    for i in range(nu):
        for j in range(nv): fs.append((i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1))
    return mesh('petal', vs, fs, cs, M_PETAL)


def flower(name='flower', seed=1, detail=True):
    rnd = random.Random(seed); e = bpy.data.objects.new(name, None); col.objects.link(e)
    for k in range(8):
        o = bpy.data.objects.new('p', petal_mesh(seed * 50 + k, rnd.uniform(.88, 1.06))); col.objects.link(o); o.parent = e
        o.rotation_euler = (R(rnd.uniform(-7, 7)), R(rnd.uniform(-7, 5)), R(45 * k + rnd.uniform(-4, 4))); o.location.z = -.018 * (k % 2); o.scale = (rnd.uniform(.95, 1.04),) * 3
    # centre: florets on a golden-angle spiral
    vs, fs, cs = [], [], []
    N = 230 if detail else 60
    for i in range(N):
        f = math.sqrt((i + .5) / N); a = i * 2.39996; rr = .225 * f
        base = Vector((rr * math.cos(a), rr * math.sin(a), .06 + .075 * (1 - f * f)))
        d = Vector((math.cos(a) * f * .75, math.sin(a) * f * .75, 1)).normalized()
        ln = .045 + .055 * f * rnd.uniform(.7, 1.25); w = .0125
        x = d.orthogonal().normalized(); y = d.cross(x); s0 = len(vs)
        open_ = f > .52
        prof = [(0, .8), (.45, 1.0), (.8, 1.05), (.93, 1.5 if open_ else .8), (1.0, .55)]
        for t, k in prof:
            for q in range(6):
                an = q * math.pi / 3; p = base + d * ln * t + (x * math.cos(an) + y * math.sin(an)) * w * k; vs.append(tuple(p))
                c = Vector((.62, .24, .008)).lerp(Vector((1.0, .56, .03)), t)
                if open_ and t > .9: c = Vector((1.0, .66, .10))
                if not open_ and t > .9: c = Vector((.78, .36, .015))
                cs.append(tuple(c * rnd.uniform(.85, 1.1)))
        for t in range(4):
            for q in range(6): fs.append((s0 + t * 6 + q, s0 + t * 6 + (q + 1) % 6, s0 + (t + 1) * 6 + (q + 1) % 6, s0 + (t + 1) * 6 + q))
        fs.append(tuple(s0 + 24 + q for q in range(6)))
    o = bpy.data.objects.new('disc', mesh('disc', vs, fs, cs, M_DISC)); col.objects.link(o); o.parent = e
    # green cup under the petals
    vs, fs, cs = [], [], []
    for i, (r, z) in enumerate([(.03, -.20), (.10, -.15), (.17, -.05), (.21, .03), (.05, .07)]):
        for q in range(24):
            an = q / 24 * 2 * math.pi; vs.append((r * math.cos(an), r * math.sin(an), z)); cs.append((.10, .22, .03))
    for i in range(4):
        for q in range(24): fs.append((i * 24 + q, i * 24 + (q + 1) % 24, (i + 1) * 24 + (q + 1) % 24, (i + 1) * 24 + q))
    o = bpy.data.objects.new('cup', mesh('cup', vs, fs, cs, M_GREEN)); col.objects.link(o); o.parent = e
    return e


def tube(pts, r0, r1, c, parent=None, seg=10):
    vs, fs, cs = [], [], []; n = len(pts)
    for i, p in enumerate(pts):
        d = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized(); x = d.cross(Vector((0, 1, .01))).normalized(); y = d.cross(x)
        r = r0 + (r1 - r0) * i / (n - 1)
        for q in range(seg):
            a = q / seg * 2 * math.pi; vs.append(tuple(p + (x * math.cos(a) + y * math.sin(a)) * r)); cs.append(tuple(Vector(c) * (.9 + .2 * noise.noise(p * 3))))
    for i in range(n - 1):
        for q in range(seg): fs.append((i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + (q + 1) % seg, (i + 1) * seg + q))
    o = bpy.data.objects.new('t', mesh('t', vs, fs, cs, M_GREEN)); col.objects.link(o); o.parent = parent; return o


def stem(top, down, bend=.25):
    pts = [top + Vector((bend * (t / 14) ** 2, .1 * (t / 14), -down * t / 14)) for t in range(15)]
    tube(pts, .038, .055, (.13, .27, .045))
    for i, s in ((5, 1), (8, -1), (11, 1)):  # feathery leaves
        b = pts[i]; m = [b + Vector((s * .11 * k, -.03 * k, .10 * k - .012 * k * k)) for k in range(8)]
        tube(m, .014, .005, (.14, .32, .05), seg=6)
        for k in range(1, 8):
            for z in (-1, 1):
                q = m[k]; tube([q, q + Vector((s * .10, z * .07, .02 + .07 * z)), q + Vector((s * .20, z * .10, .01 + .12 * z))], .009, .002, (.16, .36, .055), seg=5)


world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; nt = world.node_tree
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(HDR)
tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], env.inputs[0]); nt.links.new(env.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 1.0
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 4.2; sun.angle = R(2.5); sun.color = (1, .84, .55)
so = bpy.data.objects.new('s', sun); col.objects.link(so)
cam_d = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cam_d); col.objects.link(cam); scene.camera = cam


def aim(o, loc, target): o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


scene.render.engine = 'CYCLES'; c = scene.cycles
c.device = 'CPU'; c.samples = SAMPLES; c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.max_bounces = 6; c.sample_clamp_indirect = 5
scene.render.image_settings.file_format = 'PNG'; scene.render.threads_mode = 'FIXED'; scene.render.threads = 8
scene.view_settings.view_transform = 'AgX'
try: scene.view_settings.look = 'AgX - Punchy'
except TypeError: pass

if JOB == 'flower':
    f = flower(seed=2); f.rotation_euler = (R(24), R(-5), R(12))
    stem(Vector((0, .06, -.14)), 2.6)
    aim(so, (-4, -2.2, 6), (0, 0, 0))
    fl = bpy.data.lights.new('b', 'AREA'); fl.size = 3; fl.energy = 160; fl.color = (1, .85, .6); fo = bpy.data.objects.new('b', fl); col.objects.link(fo); aim(fo, (2.5, 4, 2.2), (0, 0, 0))
    bg.inputs[1].default_value = .75
    aim(cam, (0, -9.0, 3.1), (0, 0, -.62)); cam_d.lens = 100
    scene.render.film_transparent = True; scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_x = H; scene.render.resolution_y = H
    scene.view_settings.exposure = .4
else:
    rz = float(argv[5]) if len(argv) > 5 else 60
    mp.inputs['Rotation'].default_value = (0, 0, R(rz))
    protos = [flower('f%d' % s, s, False) for s in (3, 4, 5)]
    pm = [[ch for ch in p.children] for p in protos]
    def put(k, loc, rot, sc):
        e = bpy.data.objects.new('i', None); col.objects.link(e); e.location = loc; e.rotation_euler = rot; e.scale = (sc,) * 3
        for ch in pm[k]:
            o = ch.copy(); col.objects.link(o); o.parent = e
    for p in protos: p.location = (0, 60, -40)
    # flowers at many depths, all out of focus
    for _ in range(95):
        y = random.uniform(3.5, 30); x = random.uniform(-.42, .42) * (y + 9); z = random.uniform(-2.5, -.55) - y * .035
        put(random.randrange(3), (x, y, z), (R(random.uniform(0, 40)), R(random.uniform(-25, 25)), random.random() * 6), random.uniform(.55, .9))
    # grass blades
    vs, fs, cs = [], [], []
    for _ in range(26000):
        y = random.uniform(1.5, 34); x = random.uniform(-.55, .55) * (y + 9); h = random.uniform(1.0, 2.3); w = random.uniform(.018, .045)
        b = Vector((x, y, -4.2)); lean = Vector((random.uniform(-.6, .6), random.uniform(-.5, .5), 0)); a = random.random() * math.pi
        sd = Vector((math.cos(a), math.sin(a), 0)) * w; s0 = len(vs)
        g = Vector((.10, .22, .025)).lerp(Vector((.34, .44, .06)), random.random() ** 1.5)
        for t in (0, .35, .7, 1):
            p = b + Vector((0, 0, (h + 1.0) * t)) + lean * t * t
            for q in (-1, 1): vs.append(tuple(p + sd * q * (1 - t * .92))); cs.append(tuple(g * (.55 + .65 * t)))
        for t in range(3): fs.append((s0 + t * 2, s0 + t * 2 + 1, s0 + t * 2 + 3, s0 + t * 2 + 2))
    o = bpy.data.objects.new('grass', mesh('grass', vs, fs, cs, M_GREEN)); col.objects.link(o)
    aim(so, (-5, 7, 6), (0, 0, 0))
    aim(cam, (0, -9, .35), (0, 6, -.25)); cam_d.lens = 38; cam_d.sensor_width = 36
    cam_d.dof.use_dof = True; cam_d.dof.focus_distance = 8.0; cam_d.dof.aperture_fstop = .10; cam_d.dof.aperture_blades = 0
    scene.render.resolution_x = int(H * 16 / 9); scene.render.resolution_y = H
    scene.view_settings.exposure = 1.0
scene.render.filepath = os.path.join(OUT, JOB + '.png'); bpy.ops.render.render(write_still=True)
