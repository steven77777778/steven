"""Draws the converted files as Unity will place them, in Blender, with back faces left out like in a game: python -I look.py <kit> <glTF source> <UE kit's Python folder> <view> <out.png>"""
import sys, os, json; HERE = os.path.dirname(os.path.abspath(__file__)); KIT, SRC, PY, VIEW, OUT = sys.argv[-5:]; sys.path.insert(0, HERE)
text = open(HERE + '/../ue/check.py', encoding='utf-8').read().split('\nMESH = {}')[0]; sys.argv = ['', SRC, PY, VIEW, OUT]; exec(text); from check_kit import read
B = KIT + '/Assets/Shibuya/'; D = json.load(open(B + 'Layouts~/center.json')); FILE = {f[:-6]: os.path.join(r, f) for r, _, fs in os.walk(B + 'Models') for f in fs if f.endswith('.smesh')}; DATA = {}; from mathutils import Quaternion
u = lambda v: Vector((v[0], v[2], v[1])) # Unity -> Blender: one mirror, so the faces are read the other way round
def mesh(name):
    if name not in DATA:
        v, i, parts, _ = read(FILE[name]); m = bpy.data.meshes.new(name); T = i.reshape(-1, 3)[:, ::-1]; m.vertices.add(len(v)); m.vertices.foreach_set('co', v['p'][:, [0, 2, 1]].ravel()); m.loops.add(T.size); m.loops.foreach_set('vertex_index', T.ravel().astype('i4')); m.polygons.add(len(T)); m.polygons.foreach_set('loop_start', np.arange(0, T.size, 3, 'i4'))
        k = np.zeros(len(T), 'i4'); [k.__setitem__(slice(a // 3, (a + c) // 3), j) for j, (a, c, _) in enumerate(parts)]; m.polygons.foreach_set('material_index', k)
        for n, d in (('UVMap', v['uv']), ('UVMap.001', v['pal'].astype('f4'))): l = m.uv_layers.new(name=n); w = d[T.ravel()].copy(); w[:, 1] = 1 - w[:, 1]; l.data.foreach_set('uv', w.ravel())
        m.update(); m.validate(); m.normals_split_custom_set_from_vertices([tuple(q) for q in v['n'][:, [0, 2, 1]].astype(float)]); [m.materials.append(None) for _ in parts]; DATA[name] = (m, [p[2] for p in parts])
    return DATA[name]
CUT = set()
def culled(slot, no):
    m = material(slot, no)
    if m.name not in CUT and M['materials'][slot]['master'] not in ('Leaf', 'Glass'):
        t = m.node_tree; o = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); s = o.inputs[0].links[0].from_socket; x = t.nodes.new('ShaderNodeMixShader'); t.links.new(t.nodes.new('ShaderNodeNewGeometry').outputs['Backfacing'], x.inputs[0]); t.links.new(s, x.inputs[1]); t.links.new(t.nodes.new('ShaderNodeBsdfTransparent').outputs[0], x.inputs[2]); t.links.new(x.outputs[0], o.inputs[0])
    CUT.add(m.name); return m
DONE = {}
def put(name, trs, no=0):
    m, slots = mesh(name); key = (name, no if any(M['materials'][s]['master'] == 'Variant' for s in slots) else 0)
    if key not in DONE: c = DONE[key] = m.copy(); [c.materials.__setitem__(j, culled(s, key[1])) for j, s in enumerate(slots)]
    o = bpy.data.objects.new('o', DONE[key]); col.objects.link(o); q = trs[3:7]; o.matrix_world = Matrix.LocRotScale(u(trs[:3]), Quaternion((q[3], -q[0], -q[2], -q[1])), Vector((trs[7], trs[9], trs[8])))
near = lambda p, r: math.hypot(p[0] - eye[0], p[2] - eye[2]) < r; inside = VIEW.startswith('shop:'); shops = D['shops']
if inside: s = max((s for s in shops if s['name'] == VIEW[5:]), key=lambda s: s['depth'] * s['width']); shops = [s]; eye, at = ([s['at'][k] + s['into'][k] * d + (h if k == 1 else 0) for k in range(3)] for d, h in ((.5, 1.55), (6, 1.1)))
else: eye, at = dict(gate=((-20.5, 1.7, 14.5), (-40, 3.4, 38)), street=((-38.8, 1.65, 38.6), (-68.2, 2.6, 62.4)), plaza=((-3, 1.65, -6), (-24, 6, 20)))[VIEW]
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); col.objects.link(cam); sc.camera = cam; cam.location = u(eye); cam.rotation_euler = (u(at) - u(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(58)
one = [0, 0, 0, 1, 1, 1, 1]
if not inside:
    [put(p['mesh'], p['at'] + one) for p in D['city'] if p['mesh'] in ('SM_City_ground', 'SM_City_screen') or near(p['at'], 85)]; [put(g['mesh'], g['trs'][j * 10:j * 10 + 10]) for g in D['street'] for j in range(g['count']) if near(g['trs'][j * 10:], 60)]; shops = [s for s in shops if near(s['at'], 24)]
for s in shops:
    for g in s['room'] + s['goods']: [put(g['mesh'], g['trs'][j * 10:j * 10 + 10], g['article'][j]) for j in range(g['count'])]
    for g in s['doors']: [put(g['mesh'], g['trs'][j:j + 10]) for j in range(0, len(g['trs']), 10)]
    for l in s['lights']: d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = l['size']; d.energy = l['lumens'] / 130; d.color = l['color']; o = bpy.data.objects.new('l', d); x = u(l['along']).normalized(); z = Vector((0, 0, 1)); o.matrix_world = Matrix((x, z.cross(x), z)).transposed().to_4x4(); o.location = u(l['at']); col.objects.link(o)
w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.45, .62, .9, 1); bg.inputs[1].default_value = .3 if inside else .9
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 4.2; sun.angle = .009; so = bpy.data.objects.new('sun', sun); so.rotation_euler = (-u(D['sun'])).to_track_quat('Z', 'Y').to_euler(); col.objects.link(so)
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = 10; c.use_denoising = True; c.max_bounces = 4; c.transparent_max_bounces = 24; sc.render.resolution_x, sc.render.resolution_y = 800, 450; sc.view_settings.view_transform = 'AgX'; sc.render.filepath = OUT; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
print(VIEW, len(sc.objects), 'objects', round(time.time() - T0), 's to load'); bpy.ops.render.render(write_still=True); print(VIEW, 'done', round(time.time() - T0), 's')
