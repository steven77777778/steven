"""Builds the Shibuya level in Unreal Engine 5 from the files in <project>/SourceAssets.

Output Log, switch "Cmd" to "Python", then:

    import shibuya_import as s
    s.run()                 # textures, materials, models, level; can be started again, it goes on where it stopped
    s.check()               # compares every model with meshes.json
    s.time_of_day('night')  # or 'day'
    s.quality('play')       # light settings for walking around; 'photo': best picture, slow
    s.shot('gate')          # picture into Saved/Screenshots with 'photo' settings; views: gate, street, shop

Everything it places carries the actor tag ShibuyaKit; build_level() replaces only those actors. The log is also written to Saved/shibuya_import.log.
Written against the Python API of 5.6 and checked outside the editor only: see CLAUDE.md, "first run".
"""
import unreal, importlib, json, math, os, time, traceback
import shibuya_layout as L, shibuya_shaders as H
importlib.reload(L); importlib.reload(H)

ROOT = '/Game/Shibuya'; TAG = 'ShibuyaKit'; MAP = ROOT + '/Maps/CenterGai'
PROJECT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()); SRC = os.path.join(PROJECT, 'SourceAssets'); LOG = os.path.join(PROJECT, 'Saved', 'shibuya_import.log')
LIB, MEL = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary
WARN = []
def say(text, bad=False):
    (unreal.log_warning if bad else unreal.log)('[Shibuya] ' + text); bad and WARN.append(text)
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(LOG, 'a', encoding='utf-8') as f: f.write(time.strftime('%H:%M:%S ') + ('WARNING ' if bad else '') + text + '\n')
def props(o, **k):
    """sets editor properties; a property this version of the engine does not have is reported and skipped"""
    for n, v in k.items():
        try: o.set_editor_property(n, v)
        except Exception as e: say(f'{type(o).__name__}.{n}: {str(e)[:160]}', True)
    return o
def subsystem(c): return unreal.get_editor_subsystem(c)
class steps:
    """progress bar with a cancel button"""
    def __init__(s, n, text): s.t = unreal.ScopedSlowTask(max(n, 1), text)
    def __enter__(s): s.t.__enter__(); s.t.make_dialog(True); return s
    def __exit__(s, *a): return s.t.__exit__(*a)
    def next(s, n=1, text=''):
        if s.t.should_cancel(): raise KeyboardInterrupt('stopped by the user; run() goes on from here')
        s.t.enter_progress_frame(n, text)
def batches(l, n): return [l[i:i + n] for i in range(0, len(l), n)]
def task(file, folder, name, options=None):
    t = unreal.AssetImportTask(); props(t, filename=file, destination_path=folder, destination_name=name, automated=True, replace_existing=True, save=False)
    if options: t.set_editor_property('options', options)
    return t
def settle(t, folder, name, cls):
    """the imported asset under the expected name, wherever the importer put it"""
    want = f'{folder}/{name}'; found = [o for o in t.get_objects() if isinstance(o, cls)]
    if not found and LIB.does_asset_exist(want): found = [LIB.load_asset(want)]
    if not found: say(f'not imported: {name}', True); return None
    have = found[0].get_path_name().split('.')[0]
    if have != want: LIB.rename_asset(have, want); return LIB.load_asset(want)
    return found[0]

# ------------------------------------------------------------------ textures
TEX = ROOT + '/Textures'
def texture(name): return LIB.load_asset(f'{TEX}/{name}')
def import_textures():
    C, F = unreal.TextureCompressionSettings, unreal.TextureFilter; files = sorted(f for f in os.listdir(SRC + '/Textures') if not f.endswith('_H.jpg')); todo = [f for f in files if not LIB.does_asset_exist(f'{TEX}/{f[:-4]}')]; say(f'textures: {len(todo)} of {len(files)} to import'); tools = unreal.AssetToolsHelpers.get_asset_tools()
    with steps(len(todo), 'Shibuya: textures') as bar:
        for part in batches(todo, 12):
            bar.next(len(part), part[0]); tasks = [task(f'{SRC}/Textures/{f}', TEX, f[:-4]) for f in part]; tools.import_asset_tasks(tasks)
            for f, t in zip(part, tasks):
                n = f[:-4]; x = settle(t, TEX, n, unreal.Texture2D)
                if not x: continue
                if n in ('T_Palette_BCE', 'T_Palette_ORM', 'T_ShopDyes'): props(x, mip_gen_settings=unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS, filter=F.TF_NEAREST, compression_settings=C.TC_EDITOR_ICON, srgb=n != 'T_Palette_ORM', address_x=unreal.TextureAddress.TA_CLAMP, address_y=unreal.TextureAddress.TA_CLAMP)
                elif n.endswith(('_N', 'FlatNormal')): props(x, compression_settings=C.TC_NORMALMAP, srgb=False, flip_green_channel=False, lod_group=unreal.TextureGroup.TEXTUREGROUP_WORLD_NORMAL_MAP)
                elif n.endswith('ORM'): props(x, compression_settings=C.TC_MASKS, srgb=False)
                else: props(x, compression_settings=C.TC_BC7, srgb=True)
            LIB.save_directory(TEX); unreal.SystemLibrary.collect_garbage()

# ------------------------------------------------------------------ materials
MAT = ROOT + '/Materials'
class Graph:
    """builds a material node by node; a wire that cannot be connected stops the script and says which one"""
    def __init__(s, name, **k):
        path = f'{MAT}/{name}'; s.m = LIB.load_asset(path) if LIB.does_asset_exist(path) else unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, MAT, unreal.Material, unreal.MaterialFactoryNew()); MEL.delete_all_material_expressions(s.m); s.name, s.n = name, 0; props(s.m, used_with_nanite=True, used_with_instanced_static_meshes=True, **k)
    def add(s, cls, **k): s.n += 1; return props(MEL.create_material_expression(s.m, cls, -1600 + s.n % 6 * 220, s.n // 6 * 260), **k)
    def wire(s, a, b, pins):
        a, out = a if isinstance(a, tuple) else (a, '')
        for pin in (pins,) if isinstance(pins, str) else pins:
            if MEL.connect_material_expressions(a, out, b, pin): return b
        raise RuntimeError(f'{s.name}: cannot connect {type(a).__name__}.{out or "result"} to {type(b).__name__}.{pins}')
    def out(s, a, prop):
        a, o = a if isinstance(a, tuple) else (a, '')
        if not MEL.connect_material_property(a, o, getattr(unreal.MaterialProperty, prop)): raise RuntimeError(f'{s.name}: cannot connect to {prop}')
    def scalar(s, name, v): return s.add(unreal.MaterialExpressionScalarParameter, parameter_name=name, default_value=v)
    def vector(s, name, *v): return s.add(unreal.MaterialExpressionVectorParameter, parameter_name=name, default_value=unreal.LinearColor(*v))
    def uv(s, i): return s.add(unreal.MaterialExpressionTextureCoordinate, coordinate_index=i)
    def mul(s, a, b): n = s.add(unreal.MaterialExpressionMultiply); s.wire(a, n, 'A'); return s.wire(b, n, 'B')
    def plus(s, a, b): n = s.add(unreal.MaterialExpressionAdd); s.wire(a, n, 'A'); return s.wire(b, n, 'B')
    def mix(s, a, b, t): n = s.add(unreal.MaterialExpressionLinearInterpolate); s.wire(a, n, 'A'); s.wire(b, n, 'B'); return s.wire(t, n, 'Alpha')
    def tex(s, name, uv, kind='COLOR', param=None):
        k = dict(texture=texture(name), sampler_type=getattr(unreal.MaterialSamplerType, 'SAMPLERTYPE_' + kind))
        n = s.add(unreal.MaterialExpressionTextureSampleParameter2D, parameter_name=param, **k) if param else s.add(unreal.MaterialExpressionTextureSample, **k)
        return s.wire(uv, n, ('UVs', 'Coordinates', 'UV'))
    def code(s, node, **wires):
        ins, size, text = H.NODES[node]; T = unreal.CustomMaterialOutputType; l = []
        for n, _ in ins: q = unreal.CustomInput(); q.set_editor_property('input_name', n); l.append(q)
        c = s.add(unreal.MaterialExpressionCustom, description=node, output_type=getattr(T, f'CMOT_FLOAT{size}'), inputs=l, code=text)
        for n, _ in ins: s.wire(wires[n], c, n)
        return c
    def done(s): MEL.recompile_material(s.m); LIB.save_loaded_asset(s.m); return s.m
def masters():
    M = {}; B, S = unreal.BlendMode, unreal.MaterialShadingModel
    def palette(g): uv = g.uv(1); return g.tex('T_Palette_BCE', uv), g.tex('T_Palette_ORM', uv, 'LINEAR_COLOR')
    # colour, roughness and metal from the palette; alpha of the palette = glow, Glow = cd/m2 at full alpha
    g = Graph('M_Solid'); p, o = palette(g); g.out(g.mul((p, ''), g.vector('Tint', 1, 1, 1, 1)), 'MP_BASE_COLOR'); g.out((o, 'G'), 'MP_ROUGHNESS'); g.out((o, 'B'), 'MP_METALLIC'); g.out(g.mul(g.mul((p, ''), (p, 'A')), g.scalar('Glow', 0)), 'MP_EMISSIVE_COLOR'); M['Solid'] = g.done()
    # palette x scanned surface
    g = Graph('M_Surface'); p, o = palette(g); uv = g.uv(0); c = g.tex('T_White', uv, param='BaseColor'); r = g.tex('T_FlatORM', uv, 'MASKS', 'ORM'); n = g.tex('T_FlatNormal', uv, 'NORMAL', 'Normal'); base = g.mul(g.mul((p, ''), (c, '')), g.vector('Tint', 1, 1, 1, 1)); g.out(base, 'MP_BASE_COLOR'); g.out(g.mul((o, 'G'), g.plus(g.scalar('RoughnessBase', 0), g.mul((r, 'G'), g.scalar('RoughnessMap', 1)))), 'MP_ROUGHNESS'); g.out(g.plus((o, 'B'), (r, 'B')), 'MP_METALLIC'); g.out((r, 'R'), 'MP_AMBIENT_OCCLUSION')
    g.out(g.code('NormalStrength', N=(n, ''), Strength=g.scalar('NormalStrength', 1)), 'MP_NORMAL'); g.out(g.mul((c, ''), g.scalar('Glow', 0)), 'MP_EMISSIVE_COLOR'); M['Surface'] = g.done()
    # articles: colour strip and label sheets, chosen per instance
    g = Graph('M_Variant'); u0, u1 = g.uv(0), g.uv(1); a = g.add(unreal.MaterialExpressionPerInstanceCustomData, data_index=0, const_default_value=0.); d = g.tex('T_ShopDyes', g.code('ArticleDye', UV1=u1, Article=a)); one = g.vector('White', 1, 1, 1, 1); uv = g.code('ArticleLabel', UV0=u0, UV1=u1, Article=a, Sheet=four(g, 'Sheet'), Columns=g.scalar('Columns', 1), Count=g.scalar('Count', 0)); t = g.tex('T_White', uv, param='BaseColor'); n = g.tex('T_FlatNormal', uv, 'NORMAL', 'Normal')
    g.out(g.mul((t, ''), g.mix(one, (d, ''), g.scalar('Dye', 0))), 'MP_BASE_COLOR'); g.out(g.scalar('Roughness', .8), 'MP_ROUGHNESS'); g.out((n, ''), 'MP_NORMAL'); g.out(g.mul((t, ''), g.scalar('Glow', 0)), 'MP_EMISSIVE_COLOR'); M['Variant'] = g.done()
    # lit signs, posters and screens
    g = Graph('M_Sign'); t = g.tex('T_White', g.uv(0), param='BaseColor'); g.out(g.mul((t, ''), g.scalar('Print', .45)), 'MP_BASE_COLOR'); g.out(g.scalar('Roughness', .35), 'MP_ROUGHNESS'); g.out(g.mul((t, ''), g.scalar('Glow', 0)), 'MP_EMISSIVE_COLOR'); M['Sign'] = g.done()
    # windows with a room behind them
    g = Graph('M_Window'); v = g.add(unreal.MaterialExpressionTransform, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_TANGENT); g.wire(g.add(unreal.MaterialExpressionCameraVectorWS), v, ('', 'Input', 'VectorInput')); far = g.add(unreal.MaterialExpressionDistance); g.wire(g.add(unreal.MaterialExpressionWorldPosition), far, 'A'); g.wire(g.add(unreal.MaterialExpressionCameraPositionWS), far, 'B')
    room = g.code('WindowRoom', UV=g.uv(0), View=v, Distance=far, Rooms=g.add(unreal.MaterialExpressionTextureObjectParameter, parameter_name='Rooms', texture=texture('T_Rooms'), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)); rgb = channels(g, room, 'rgb'); lit = channels(g, room, 'a'); g.out(g.mul(rgb, g.scalar('Print', .12)), 'MP_BASE_COLOR'); g.out(g.scalar('Roughness', .04), 'MP_ROUGHNESS'); g.out(g.scalar('Specular', .9), 'MP_SPECULAR'); g.out(g.mul(g.mul(rgb, lit), g.scalar('Glow', 0)), 'MP_EMISSIVE_COLOR'); M['Window'] = g.done()
    g = Graph('M_Glass', blend_mode=B.BLEND_TRANSLUCENT, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING, two_sided=True); g.out(g.vector('Tint', .8, .9, .88, 1), 'MP_BASE_COLOR'); g.out(g.scalar('Roughness', .03), 'MP_ROUGHNESS'); g.out(g.scalar('Opacity', .12), 'MP_OPACITY'); M['Glass'] = g.done()
    g = Graph('M_Leaf', shading_model=S.MSM_TWO_SIDED_FOLIAGE, two_sided=True); p, o = palette(g); c = g.code('LeafVein', UV=g.uv(0), Color=(p, '')); g.out(c, 'MP_BASE_COLOR'); g.out(g.mul(c, g.vector('Through', 1.3, 1.5, .5, 1)), 'MP_SUBSURFACE_COLOR'); g.out((o, 'G'), 'MP_ROUGHNESS'); M['Leaf'] = g.done()
    return M
def channels(g, a, which): return g.wire(a, g.add(unreal.MaterialExpressionComponentMask, r='r' in which, g='g' in which, b='b' in which, a='a' in which), ('', 'Input'))
def four(g, name):
    """all four numbers of a vector parameter"""
    v = g.vector(name, 0, 0, 1, 1); n = g.add(unreal.MaterialExpressionAppendVector); g.wire((v, ''), n, 'A'); return g.wire((v, 'A'), n, 'B')

GLOW = dict(day=dict(night=60, always=420, signal=2600, sign=260, screen=900, window=90), night=dict(night=900, always=420, signal=1500, sign=170, screen=130, window=130)) # cd/m2 per unit
def glow(slot, q, when):
    G = GLOW[when]; m = q['master']
    if m == 'Window': return G['window']
    if m == 'Sign': return q['glow'] * G['screen' if slot.startswith('Screen_') else 'window' if slot == 'Window_ShopPhoto' else 'sign']
    if isinstance(q.get('glow'), str): return 12 * G[q['glow']] * (.25 if q['glow'] == 'signal' else 1)
    return float(q.get('glow') or 0) * 120
def instance(slot): return f'{MAT}/Instances/MI_{slot}'
def import_materials(data):
    say('materials'); M = masters(); tools = unreal.AssetToolsHelpers.get_asset_tools()
    for slot, q in data['materials'].items():
        path = instance(slot); mi = LIB.load_asset(path) if LIB.does_asset_exist(path) else tools.create_asset('MI_' + slot, MAT + '/Instances', unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew()); ms = q['master']; maps = {n.rsplit('_', 1)[-1]: n for n in q.get('maps', [])}
        MEL.set_material_instance_parent(mi, M['Solid' if ms == 'Surface' and not maps else ms]); num = lambda n, v: MEL.set_material_instance_scalar_parameter_value(mi, n, float(v)); vec = lambda n, *v: MEL.set_material_instance_vector_parameter_value(mi, n, unreal.LinearColor(*v)); tex = lambda n, v: MEL.set_material_instance_texture_parameter_value(mi, n, texture(v))
        if ms == 'Surface':
            vec('Tint', *[v * q.get('gain', 1.) for v in q.get('tint', (1, 1, 1))], 1)
            if maps:
                for k, n in (('BC', 'BaseColor'), ('N', 'Normal'), ('ORM', 'ORM')): k in maps and tex(n, maps[k])
                lo, k = q.get('rough', (0, 1)); num('RoughnessBase', lo); num('RoughnessMap', k); num('NormalStrength', q.get('normal', 1))
        elif ms == 'Variant':
            num('Dye', q.get('dye', 0)); num('Roughness', q.get('rough', .8)); 'BC' in maps and tex('BaseColor', maps['BC']); 'N' in maps and tex('Normal', maps['N'])
            if q.get('sheet'): x, y, w, h, cols, n = q['sheet']; vec('Sheet', x, y, w, h); num('Columns', cols); num('Count', n)
        elif ms == 'Sign': tex('BaseColor', q['maps'][0])
        elif ms == 'Glass': vec('Tint', *q['color'], 1); num('Opacity', q['opacity'])
        if ms not in ('Glass', 'Leaf'): num('Glow', glow(slot, q, 'day'))
        MEL.update_material_instance(mi)
    LIB.save_directory(MAT)

# ------------------------------------------------------------------ models
def path_of(name, files): return f"{ROOT}/{files[name]['file'].split('/')[0] if '/' in files[name]['file'] else 'Test'}/{name}"
def pipeline(nanite, cards):
    p = unreal.InterchangeGenericAssetsPipeline(); props(p, scene_name_sub_folder=False, asset_type_sub_folders=False)
    props(p.get_editor_property('common_meshes_properties'), force_all_mesh_as_type=unreal.InterchangeForceMeshType.IFMT_STATIC_MESH, recompute_normals=False, recompute_tangents=True, use_mikk_t_space=True, use_full_precision_u_vs=True, remove_degenerates=True, bake_meshes=True)
    props(p.get_editor_property('mesh_pipeline'), import_static_meshes=True, combine_static_meshes=False, build_nanite=nanite, generate_lightmap_u_vs=False, collision=False, max_lumen_mesh_cards=cards)
    m = p.get_editor_property('material_pipeline'); props(m, import_materials=False); props(m.get_editor_property('texture_pipeline'), import_textures=False)
    o = unreal.InterchangePipelineStackOverride(); o.add_pipeline(p); return o
def kind(name, q):
    """nanite, Lumen cards, collision"""
    clear = name.endswith('__glass'); walk = name.startswith(('SM_City_', 'SM_room_')); size = [b - a for a, b in zip(q['min'], q['max'])]
    solid = walk or (not name.startswith('SM_item_leaf_') and not clear and size[1] > .35 and max(size[0], size[2]) > .4 and not name.startswith(('SM_bush', 'SM_item_lantern', 'SM_item_panel')))
    return dict(nanite=not clear and name not in ('SM_City_ground', 'SM_City_screen', 'SM_Calibration'), cards=48 if name.startswith('SM_City_') else 24 if name.startswith('SM_room_') else 12, collide=solid)
def dress(mesh, name, q):
    """materials by slot name, nanite details, collision"""
    slots = [str(m.get_editor_property('material_slot_name')) for m in mesh.get_editor_property('static_materials')]; k = kind(name, q); strange = [s for s in slots if s not in q['slots']]
    if strange and len(slots) == len(q['slots']): say(f'{name}: slot names {strange[:3]} unknown, using the order in the file', True); slots = q['slots']
    for i, s in enumerate(slots):
        m = LIB.load_asset(instance(s)) if s in q['slots'] else None
        if m: mesh.set_material(i, m)
        else: say(f'{name}: no material for slot {i} "{s}"', True)
    ed = subsystem(unreal.StaticMeshEditorSubsystem); n = ed.get_nanite_settings(mesh); props(n, enabled=k['nanite'], fallback_target=unreal.NaniteFallbackTarget.RELATIVE_ERROR, fallback_relative_error=0. if k['collide'] else 1., preserve_area='Tree_Leaf' in q['slots']); ed.set_nanite_settings(mesh, n, True)
    b = mesh.get_editor_property('body_setup')
    if b: props(b, collision_trace_flag=unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE if k['collide'] else unreal.CollisionTraceFlag.CTF_USE_DEFAULT)
def import_models(names, files):
    todo = [n for n in names if not LIB.does_asset_exist(path_of(n, files))]; say(f'models: {len(todo)} of {len(names)} to import'); tools = unreal.AssetToolsHelpers.get_asset_tools(); groups = {}
    for n in todo: k = kind(n, files[n]); groups.setdefault((k['nanite'], k['cards']), []).append(n)
    with steps(len(todo), 'Shibuya: models') as bar:
        for (nanite, cards), l in groups.items():
            for part in batches(l, 10):
                bar.next(len(part), part[0]); tasks = [task(f"{SRC}/{files[n]['file']}", path_of(n, files).rsplit('/', 1)[0], n, pipeline(nanite, cards)) for n in part]; tools.import_asset_tasks(tasks)
                for n, t in zip(part, tasks):
                    m = settle(t, path_of(n, files).rsplit('/', 1)[0], n, unreal.StaticMesh)
                    if m: dress(m, n, files[n]); LIB.save_loaded_asset(m, False)
                unreal.SystemLibrary.collect_garbage()

# ------------------------------------------------------------------ from metres, Y up, right handed to Unreal
AXES = [(0, 1.), (2, 1.), (1, 1.)] # Unreal x, y, z = which axis of the file, and its sign
def calibrate(files):
    """measures how the importer turned a box of 1 x 2 x 3 m"""
    global AXES
    n = 'SM_Calibration'; import_models([n], files); m = LIB.load_asset(path_of(n, files))
    if not m: raise RuntimeError('The test box was not imported: see the messages above.')
    b = m.get_bounding_box(); lo, hi = ([getattr(v, a) for a in 'xyz'] for v in (b.min, b.max)); size = [h - l for l, h in zip(lo, hi)]
    if sorted(round(s / 100) for s in size) != [1, 2, 3]: raise RuntimeError(f'The test box should measure 1 x 2 x 3 m, but is {[round(s, 1) for s in size]} cm: wrong scale on import.')
    AXES = [(round(s / 100) - 1, 1. if abs(l) < 1 else -1.) for s, l in zip(size, lo)]; say(f'axes: {AXES}'); return AXES
def turn(v): return [s * v[a] for a, s in AXES]
def vec(v, k=100.): return unreal.Vector(*[k * c for c in turn(v)])
def rotator(x, y, z):
    """Unreal's own formula (FMatrix::Rotator) for three perpendicular unit vectors; returns roll, pitch, yaw in degrees"""
    pitch = math.atan2(x[2], math.hypot(x[0], x[1])); yaw = math.atan2(x[1], x[0]); s = (-math.sin(yaw), math.cos(yaw), 0.); d = lambda a, b: sum(i * j for i, j in zip(a, b)); return math.degrees(math.atan2(d(z, s), d(y, s))), math.degrees(pitch), math.degrees(yaw)
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def unit(a): n = math.sqrt(sum(c * c for c in a)) or 1.; return [c / n for c in a]
def frame(axes):
    """axes of a placement -> (roll, pitch, yaw), scale in Unreal's order"""
    U = [[s * c for c in turn(axes[a])] for a, s in AXES]; scale = [math.sqrt(sum(c * c for c in u)) for u in U]; x = unit(U[0]); z = cross(x, unit(U[1])); z = unit(z); y = cross(z, x)
    if sum(a * b for a, b in zip(z, U[2])) < 0: z = [-c for c in z]; y = [-c for c in y]; scale[1] = -scale[1]
    return rotator(x, y, z), scale
def rot(r): return unreal.Rotator(roll=r[0], pitch=r[1], yaw=r[2])
def transform(p): r, s = frame(p[1:]); return unreal.Transform(vec(p[0]), rot(r), unreal.Vector(*s))
def looking(d):
    """rotation whose forward axis points along d (file axes)"""
    x = unit(turn(d)); y = unit(cross([0, 0, 1], x)) if abs(x[2]) < .999 else [0, 1, 0]; return rot(rotator(x, y, cross(x, y)))

# ------------------------------------------------------------------ level
def spawn(cls, label, folder, at=(0, 0, 0), turned=None):
    a = subsystem(unreal.EditorActorSubsystem).spawn_actor_from_class(cls, vec(at), turned or unreal.Rotator()); a.set_actor_label(label); a.set_folder_path('Shibuya/' + folder); a.set_editor_property('tags', [TAG]); return a
def part(a, cls=None): return a.get_component_by_class(cls or unreal.SceneComponent)
def model(name, files, label, folder, p):
    m = LIB.load_asset(path_of(name, files))
    if not m: return None
    a = spawn(unreal.StaticMeshActor, label, folder); c = a.static_mesh_component; c.set_static_mesh(m); a.set_actor_transform(transform(p), False, False); kind(name, files[name])['collide'] or c.set_collision_enabled(unreal.CollisionEnabled.NO_COLLISION); return a
def crowd(label, folder, parts, files, data, cull=0):
    """one actor that holds many copies: {mesh: [(placement, article)]}"""
    S = subsystem_engine(unreal.SubobjectDataSubsystem); F = unreal.SubobjectDataBlueprintFunctionLibrary; a = spawn(unreal.Actor, label, folder); root = S.k2_gather_subobject_data_for_instance(a)[0]; n = 0
    for name, l in sorted(parts.items()):
        m = LIB.load_asset(path_of(name, files))
        if not m: continue
        h, why = S.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.InstancedStaticMeshComponent, blueprint_context=None)); c = F.get_object(F.get_data(h))
        if not c: raise RuntimeError(f'cannot add instances to {label}: {why}')
        c.set_static_mesh(m); variant = any(data['materials'][s]['master'] == 'Variant' for s in files[name]['slots']); c.set_num_custom_data_floats(1 if variant else 0); c.add_instances([transform(p) for p, _ in l], False, True, False); n += len(l)
        if variant: [c.set_custom_data_value(i, 0, float(k), i == len(l) - 1) for i, (_, k) in enumerate(l)]
        kind(name, files[name])['collide'] or c.set_collision_enabled(unreal.CollisionEnabled.NO_COLLISION); cull and c.set_cull_distances(int(cull * .85), cull)
    return n
def subsystem_engine(c): return unreal.get_engine_subsystem(c)
def lamp(cls, label, folder, at, lumens, color, radius, turned=None, far=0, shadows=True, **k):
    a = spawn(cls, label, folder, at, turned); c = part(a, unreal.LightComponent); c.set_mobility(unreal.ComponentMobility.MOVABLE); c.set_intensity_units(unreal.LightUnits.LUMENS); c.set_intensity(lumens); c.set_light_color(unreal.LinearColor(*color, 1.), True); c.set_attenuation_radius(radius); c.set_cast_shadows(shadows); props(c, max_draw_distance=far, max_distance_fade_range=far * .2, **k); return a
def sky():
    sun = spawn(unreal.DirectionalLight, 'Sun', 'Light', (0, 60, 0), looking(L.SUN)); c = part(sun, unreal.DirectionalLightComponent); c.set_mobility(unreal.ComponentMobility.MOVABLE); props(c, atmosphere_sun_light=True, light_source_angle=.53); c.set_intensity(75000.)
    spawn(unreal.SkyAtmosphere, 'SkyAtmosphere', 'Light'); spawn(unreal.VolumetricCloud, 'Clouds', 'Light'); s = part(spawn(unreal.SkyLight, 'SkyLight', 'Light', (0, 60, 0)), unreal.SkyLightComponent); s.set_mobility(unreal.ComponentMobility.MOVABLE); props(s, real_time_capture=True)
    f = part(spawn(unreal.ExponentialHeightFog, 'Haze', 'Light'), unreal.ExponentialHeightFogComponent); props(f, fog_density=.006, enable_volumetric_fog=True)
    v = spawn(unreal.PostProcessVolume, 'Camera', 'Light'); q = v.get_editor_property('settings'); look = dict(auto_exposure_method=unreal.AutoExposureMethod.AEM_HISTOGRAM, auto_exposure_min_brightness=4., auto_exposure_max_brightness=14.5, auto_exposure_bias=.3, local_exposure_highlight_contrast_scale=.75, local_exposure_shadow_contrast_scale=.75, lumen_scene_detail=1., lumen_final_gather_quality=1., bloom_intensity=.35, motion_blur_amount=.25)
    for k, x in look.items(): props(q, **{'override_' + k: True, k: x})
    props(v, unbound=True, settings=q)
def lights_street(P, path, radius, lamps=True):
    """street lamps stay off by day; time_of_day() switches them"""
    n = 0
    for x, y, z, _, _, _, _, r, g, b, k in P['lights']:
        if k == 3 and L.dist(path, x, z) < radius: a = lamp(unreal.PointLight, f'StreetLamp_{n:02d}', 'Light/Street', (x, y - .3, z), 6500., (1., .9, .76), 1800., far=9000., source_radius=12.); a.set_editor_property('tags', [TAG, 'NightLamp']); part(a, unreal.LightComponent).set_visibility(False); n += 1
    return n
def plan(metres=100., radius=45., shop_radius=20., city_radius=140.):
    P, R, M, F = L.load(SRC); path = L.center_gai(P, metres); street = L.furniture(P, path, radius); shops = list(L.rooms(P, R, path, shop_radius)); city = {n: o for n, o in P['city'].items() if n in ('SM_City_ground', 'SM_City_screen') or L.dist(path, o[0], o[2]) < city_radius}
    return dict(P=P, M=M, F=F, path=path, street=street, shops=shops, city=city, names=sorted(set(city) | set(street) | {m for s in shops for m in s['meshes']}))
def build_level(p):
    ed = subsystem(unreal.LevelEditorSubsystem); F, M = p['F'], p['M']; ident = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
    if LIB.does_asset_exist(MAP): ed.load_level(MAP); act = subsystem(unreal.EditorActorSubsystem); old = [a for a in act.get_all_level_actors() if TAG in [str(t) for t in a.get_editor_property('tags')]]; old and act.destroy_actors(old); say(f'level: {len(old)} actors of the kit replaced')
    else: ed.new_level(MAP)
    with steps(len(p['city']) + len(p['shops']) * 2 + 20, 'Shibuya: level') as bar:
        for n, o in p['city'].items(): bar.next(1, n); model(n, F, n[3:], 'City', (tuple(o), *ident))
        bar.next(10, 'street'); n = crowd('StreetFurniture', 'Street', {k: [(q, 0) for q in l] for k, l in p['street'].items()}, F, M); say(f'street: {n} pieces'); cells = {}
        for s in p['shops']:
            bar.next(1, s['name']); f = f"Shops/{s['index']:03d}_{s['name']}"
            for m, l in s['meshes'].items():
                if m.startswith('SM_room_'): model(m, F, m[3:], f, l[0][0])
                elif m.startswith('SM_item_leaf_'): [model(m, F, f"Door_{s['index']:03d}_{'LR'[i % 2]}{'_glass' if m.endswith('__glass') else ''}", f, q) for i, (q, _) in enumerate(l)]
                else: cells.setdefault((math.floor(s['at'][0] / 40), math.floor(s['at'][2] / 40)), {}).setdefault(m, []).extend(l)
            for i, q in enumerate(s['lights']): x = [-c for c in turn((0, 1, 0))]; y = turn(q['x']); lamp(unreal.RectLight, f'Ceiling_{i}', f, q['at'], q['lumens'], q['color'], 100. * (s['depth'] + 3), rot(rotator(x, y, cross(x, y))), far=3500., source_width=100. * q['size'][0], source_height=100. * q['size'][1], barn_door_angle=88.)
        n = 0
        for c, l in cells.items(): bar.next(len(p['shops']) / max(len(cells), 1), 'articles'); n += crowd(f'Articles_{c[0]}_{c[1]}', 'Shops', l, F, M, 7000)
        say(f"shops: {len(p['shops'])}, articles: {n}"); bar.next(10, 'light'); sky(); say(f"street lamps: {lights_street(p['P'], p['path'], 60.)}"); a, b = p['path'][0], p['path'][2]; d = (b[0] - a[0], 0, b[1] - a[1]); spawn(unreal.PlayerStart, 'PlayerStart', 'Game', (a[0], 1.2, a[1]), looking(d))
    time_of_day('day', p['M']); ed.save_current_level(); say('level saved: ' + MAP)
def time_of_day(when='day', data=None):
    """changes sun, lamps and every glowing material"""
    data = data or L.load(SRC)[2]; act = subsystem(unreal.EditorActorSubsystem).get_all_level_actors(); night = when == 'night'
    for a in act:
        t = [str(x) for x in a.get_editor_property('tags')]
        if 'NightLamp' in t: part(a, unreal.LightComponent).set_visibility(night)
        if TAG in t and isinstance(a, unreal.DirectionalLight): part(a, unreal.DirectionalLightComponent).set_intensity(.3 if night else 75000.); a.set_actor_rotation(looking((-.35, -.75, .55) if night else L.SUN), False); props(part(a, unreal.DirectionalLightComponent), atmosphere_sun_light=not night)
    for slot, q in data['materials'].items():
        if q['master'] in ('Glass', 'Leaf') or not q.get('glow') and q['master'] != 'Window': continue
        mi = LIB.load_asset(instance(slot))
        if mi: MEL.set_material_instance_scalar_parameter_value(mi, 'Glow', float(glow(slot, q, when))); MEL.update_material_instance(mi)
    say('time of day: ' + when)
def check(names=None):
    """size, triangles and materials of every imported model against meshes.json"""
    F = L.load(SRC)[3]; bad = 0; seen = 0
    for n, q in F.items():
        if names and n not in names or not LIB.does_asset_exist(path_of(n, F)): continue
        m = LIB.load_asset(path_of(n, F)); b = m.get_bounding_box(); seen += 1; lo, hi = [100 * c for c in turn(q['min'])], [100 * c for c in turn(q['max'])]; off = max(abs(min(l, h) - getattr(b.min, a)) + abs(max(l, h) - getattr(b.max, a)) for l, h, a in zip(lo, hi, 'xyz')); empty = [i for i in range(len(m.get_editor_property('static_materials'))) if not (m.get_material(i) and m.get_material(i).get_name().startswith('MI_'))]
        if off > 3 or empty: bad += 1; say(f'{n}: size differs by {off:.1f} cm, slots without material: {empty}', True)
    say(f'check: {seen} models, {bad} with a problem'); return bad
VIEWS = dict(gate=((-20.5, 1.7, -14.5), (-40, 3.4, -38)), street=((-38.8, 1.65, -38.6), (-68.2, 2.6, -62.4)))
# play: GI and reflections on Medium are "Lumen Lite" of 5.8, made for weaker graphics cards. photo: Epic settings, full resolution
QUALITY = dict(play=dict(sg=dict(GlobalIllumination=1, Reflection=1, Shadow=1, Texture=2, Effects=1, PostProcess=2, ViewDistance=2, Foliage=2, Shading=2, AntiAliasing=3), screen=60, pool=1800, lamps=1800., gather=1., detail=1., clouds=False),
    photo=dict(sg=dict(GlobalIllumination=3, Reflection=3, Shadow=3, Texture=3, Effects=3, PostProcess=3, ViewDistance=3, Foliage=3, Shading=3, AntiAliasing=3), screen=100, pool=2500, lamps=5000., gather=1.5, detail=1.5, clouds=True))
def quality(name='play'):
    q = QUALITY[name]; world = subsystem(unreal.UnrealEditorSubsystem).get_editor_world(); cmd = [f'sg.{k}Quality {v}' for k, v in q['sg'].items()] + [f"r.ScreenPercentage {q['screen']}", f"r.Streaming.PoolSize {q['pool']}"]
    for c in cmd: unreal.SystemLibrary.execute_console_command(world, c)
    for a in subsystem(unreal.EditorActorSubsystem).get_all_level_actors():
        if TAG not in [str(t) for t in a.get_editor_property('tags')]: continue
        if isinstance(a, unreal.RectLight): props(part(a, unreal.LightComponent), max_draw_distance=q['lamps'], max_distance_fade_range=q['lamps'] * .2)
        elif isinstance(a, unreal.VolumetricCloud): part(a, unreal.VolumetricCloudComponent).set_visibility(q['clouds'])
        elif isinstance(a, unreal.ExponentialHeightFog): props(part(a, unreal.ExponentialHeightFogComponent), enable_volumetric_fog=q['clouds'])
        elif isinstance(a, unreal.PostProcessVolume): s = a.get_editor_property('settings'); props(s, lumen_final_gather_quality=q['gather'], lumen_scene_detail=q['detail']); props(a, settings=s)
    say('quality: ' + name)
def shot(view='gate', width=1920, height=1080):
    """the picture is taken a few seconds later, when the light has settled; call quality('play') after that"""
    quality('photo')
    if view == 'shop': s = next(q for q in plan()['shops'] if q['name'] == 'konbini' and q['depth'] > 4); i, a = s['into'], s['at']; eye = [a[k] + i[k] * .5 + (1.55 if k == 1 else 0) for k in range(3)]; to = [a[k] + i[k] * 6 + (1.1 if k == 1 else 0) for k in range(3)]
    else: eye, to = VIEWS[view]
    subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(vec(eye), looking([b - a for a, b in zip(eye, to)])); unreal.AutomationLibrary.finish_loading_before_screenshot(); unreal.AutomationLibrary.take_high_res_screenshot(width, height, f'shibuya_{view}.png', delay=6.); say(f'picture shibuya_{view}.png ordered')
def run(**area):
    """metres: length of the street; radius: width of the strip with street furniture; shop_radius; city_radius"""
    del WARN[:]; t = time.time(); say('engine ' + unreal.SystemLibrary.get_engine_version())
    try: p = plan(**area); say(f"area: {len(p['city'])} pieces of city, {len(p['shops'])} shops, {len(p['names'])} models"); import_textures(); import_materials(p['M']); calibrate(p['F']); import_models(p['names'], p['F']); check(p['names']); build_level(p); quality('play')
    except KeyboardInterrupt as e: say(str(e), True)
    except Exception: say(traceback.format_exc(), True); raise
    finally: say(f'{len(WARN)} warnings, {time.time() - t:.0f} s')
