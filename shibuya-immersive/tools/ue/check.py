"""Opens the exported files in Blender and renders them: an independent look at sizes, directions, materials and placement.

    python tools/ue/check.py <source assets> <Content/Python> <view> <out.png>      (needs the bpy module)
"""
import sys, os, math, time; import bpy, numpy as np; from mathutils import Matrix, Vector
SRC, PY, VIEW, OUT = sys.argv[-4:]; REACH = 90; sys.path.insert(0, PY); import shibuya_layout as L
P, R, M, FILES = L.load(SRC); T0 = time.time(); path = L.center_gai(P); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; col = sc.collection
b = lambda v: Vector((v[0], -v[2], v[1]))                          # glTF -> Blender
def matrix(o, x, y, z): X, Y, Z = b(x), -b(z), b(y); m = Matrix((X, Y, Z)).transposed().to_4x4(); m.translation = b(o); return m # Blender y axis = glTF -z
IMG = {}; MATS = {}
def img(n, data):
    k = (n, data)
    if k not in IMG:
        f = next(f'{SRC}/Textures/{n}{e}' for e in ('.jpg', '.png') if os.path.exists(f'{SRC}/Textures/{n}{e}')); IMG[k] = bpy.data.images.load(f); IMG[k].colorspace_settings.name = 'Non-Color' if data else 'sRGB'; IMG[k].alpha_mode = 'CHANNEL_PACKED'
    return IMG[k]
def material(slot, sku=0):
    q = M['materials'][slot]; var = q['master'] == 'Variant'; key = (slot, sku if var else 0)
    if key in MATS: return MATS[key]
    m = MATS[key] = bpy.data.materials.new(f'{slot}_{sku}'); m.use_nodes = True; t = m.node_tree; N = t.nodes; bs = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); link = t.links.new
    def node(k, **a): n = N.new('ShaderNode' + k); [setattr(n, i, v) for i, v in a.items()]; return n
    def math_(op, a, c): n = node('Math', operation=op); [link(v, n.inputs[i]) if hasattr(v, 'links') or hasattr(v, 'is_linked') else setattr(n.inputs[i], 'default_value', v) for i, v in enumerate((a, c))]; return n.outputs[0]
    def mul(a, c): n = node('Mix', data_type='RGBA', blend_type='MULTIPLY'); n.inputs[0].default_value = 1; [link(v, n.inputs[i]) if hasattr(v, 'is_linked') else setattr(n.inputs[i], 'default_value', (*v, 1)) for i, v in ((6, a), (7, c))]; return n.outputs[2]
    uv0, uv1 = node('UVMap', uv_map='UVMap').outputs[0], node('UVMap', uv_map='UVMap.001').outputs[0]
    def tex(n, uv, data=False, near=False): i = node('TexImage', image=img(n, data), interpolation='Closest' if near else 'Linear'); link(uv, i.inputs[0]); return i
    maps = {n.rsplit('_', 1)[-1]: n for n in q.get('maps', [])}; g = q.get('gain', 1.); tint = [g * v for v in q.get('tint', (1, 1, 1))]; ms = q['master']
    if ms == 'Glass': link(node('BsdfTransparent').outputs[0], next(n for n in N if n.type == 'OUTPUT_MATERIAL').inputs[0]); return m
    if ms == 'Window': bs.inputs['Base Color'].default_value = (.02, .025, .03, 1); bs.inputs['Roughness'].default_value = .05; return m
    if ms == 'Sign': c = tex(q['maps'][0], uv0).outputs[0]; link(c, bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = q['glow'] * .35; link(mul(c, (.42,) * 3), bs.inputs['Base Color']); return m
    if var: # colour strip and sheets depend on the article number, as the per-instance value does in Unreal
        k = node('SeparateXYZ'); link(uv1, k.inputs[0]); no = math_('MODULO', math_('ADD', math_('FLOOR', math_('MULTIPLY', k.outputs[0], 256.), 0), float(sku)), 256.); c = None
        if q.get('dye'): u = node('CombineXYZ'); link(math_('DIVIDE', math_('ADD', no, .5), 256.), u.inputs[0]); u.inputs[1].default_value = .5; c = tex('T_ShopDyes', u.outputs[0], near=True).outputs[0]
        if q.get('sheet'):
            x, y, w, h, cols, n = q['sheet']; i = math_('MODULO', no, float(n)); l = node('SeparateXYZ'); link(uv0, l.inputs[0]); u = node('CombineXYZ'); link(math_('ADD', math_('MULTIPLY', math_('ADD', math_('MODULO', i, float(cols)), l.outputs[0]), w), x), u.inputs[0]); r = math_('ADD', math_('MULTIPLY', math_('ADD', math_('FLOOR', math_('DIVIDE', i, float(cols)), 0), math_('SUBTRACT', 1., l.outputs[1])), h), y); link(math_('SUBTRACT', 1., r), u.inputs[1]); c = tex(maps['BC'], u.outputs[0]).outputs[0]
        elif 'BC' in maps: c = mul(c, tex(maps['BC'], uv0).outputs[0])
        link(c, bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = q.get('rough', .8); return m
    pal = tex('T_Palette_BCE', uv1, near=True); orm = node('SeparateColor'); link(tex('T_Palette_ORM', uv1, True, True).outputs[0], orm.inputs[0]); c = mul(pal.outputs[0], tint)
    if 'BC' in maps: c = mul(c, tex(maps['BC'], uv0).outputs[0])
    link(c, bs.inputs['Base Color']); link(orm.outputs[2], bs.inputs['Metallic']); lo, k = q.get('rough', (1., 0.)); ro = orm.outputs[1]
    if 'ORM' in maps: s = node('SeparateColor'); link(tex(maps['ORM'], uv0, True).outputs[0], s.inputs[0]); ro = math_('MULTIPLY', ro, math_('ADD', math_('MULTIPLY', s.outputs[1], k if q.get('rough') else 1.), lo if q.get('rough') else 0.))
    link(ro, bs.inputs['Roughness'])
    if 'N' in maps: s = node('SeparateColor'); link(tex(maps['N'], uv0, True).outputs[0], s.inputs[0]); j = node('CombineColor'); link(s.outputs[0], j.inputs[0]); link(math_('SUBTRACT', 1., s.outputs[1]), j.inputs[1]); link(s.outputs[2], j.inputs[2]); n = node('NormalMap', uv_map='UVMap'); link(j.outputs[0], n.inputs[1]); link(n.outputs[0], bs.inputs['Normal'])
    if q.get('glow') and ms == 'Surface': link(pal.outputs[0], bs.inputs['Emission Color']); link(math_('MULTIPLY', pal.outputs[1], 12. * (.15 if q['glow'] == 'night' else .6)), bs.inputs['Emission Strength'])
    return m
MESH = {}
def get(name):
    if name not in MESH:
        bpy.ops.import_scene.gltf(filepath=f"{SRC}/{FILES[name]['file']}", merge_vertices=False)
        for o in list(bpy.context.selected_objects): MESH[o.name.split('.')[0]] = o.data; assert (o.matrix_world - Matrix()).to_3x3().median_scale < 2; bpy.data.objects.remove(o)
    return MESH[name]
COPY = {}; PUT = []
def put(name, pl, sku=0):
    d = get(name); var = any(M['materials'][s.name.split('.')[0]]['master'] == 'Variant' for s in d.materials if s.name.split('.')[0] in M['materials']) if name not in COPY else COPY[name]; COPY[name] = var; key = (name, sku if var else 0)
    if key not in COPY: c = COPY[key] = d.copy(); [c.materials.__setitem__(i, material(s.name.split('.')[0], sku)) for i, s in enumerate(d.materials)]
    o = bpy.data.objects.new(f'p{len(PUT)}', COPY[key]); PUT.append(0); o.matrix_world = matrix(*pl); col.objects.link(o)
ONE = ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1)); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); col.objects.link(cam); sc.camera = cam
shops = list(L.rooms(P, R, path, 26)); inside = VIEW in ('konbini', 'sneaker', 'books')
if VIEW == 'gate': eye, at, near = (-20.5, 1.7, -14.5), (-40, 3.4, -38), 60
elif VIEW == 'street': eye, at, near = (path[3][0], 1.65, path[3][1]), (path[5][0], 2.6, path[5][1]), 45
elif VIEW == 'plan': eye, at, near = (-60, 95, -40), (-61, 0, -46), 70
else: s = next(q for q in shops if q['name'].startswith(VIEW[:4]) and q['depth'] > 4); i = s['into']; eye = tuple(s['at'][k] + i[k] * .5 + (1.55 if k == 1 else 0) for k in range(3)); at = tuple(s['at'][k] + i[k] * 6 + (1.1 if k == 1 else 0) for k in range(3)); near = 0; shops = [s]
cam.location = b(eye); cam.rotation_euler = (b(at) - b(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 20 if inside else 24
if not inside:
    for n, o in P['city'].items():
        if n in ('SM_City_ground', 'SM_City_screen') or math.hypot(o[0] - eye[0], o[2] - eye[2]) < REACH: put(n, (tuple(o), *ONE[1:]))
    for n, l in L.furniture(P, [eye[::2], eye[::2]], near).items(): [put(n, p) for p in l]
    shops = [q for q in shops if math.hypot(q['at'][0] - eye[0], q['at'][2] - eye[2]) < (34 if VIEW != 'plan' else 0)]
for s in shops:
    for n, l in s['meshes'].items(): [put(n, p, k) for p, k in l]
    for q in s['lights'] if inside or len(shops) < 40 else (): d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = (max(.05, v) for v in q['size']); d.energy = q['lumens'] / 130; d.color = q['color']; o = bpy.data.objects.new('l', d); o.location = b(q['at']) - Vector((0, 0, .02)); col.objects.link(o)
w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.45, .62, .9, 1); bg.inputs[1].default_value = .9 if not inside else .3
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 4.2; sun.angle = .009; so = bpy.data.objects.new('sun', sun); so.rotation_euler = (math.radians(38), 0, math.radians(35)); col.objects.link(so)
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = 12; c.use_denoising = True; c.max_bounces = 4; c.transparent_max_bounces = 16; sc.render.resolution_x, sc.render.resolution_y = 800, 450; sc.view_settings.view_transform = 'AgX'; sc.render.filepath = OUT; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
print(VIEW, len(sc.objects), 'objects', round(time.time() - T0), 's to load'); bpy.ops.render.render(write_still=True); print(VIEW, 'done', round(time.time() - T0), 's')
