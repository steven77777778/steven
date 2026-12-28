"""Runs the import script of the Unreal kit without Unreal: a stand-in for the `unreal` module knows every class, method, argument and property from an index of the real API and refuses anything else.
Afterwards it recomputes where the pieces ended up.

    python tools/ue/test_kit.py <source assets> <Content/Python> <api.json>
"""
import sys, os, json, re, types, struct, math, tempfile, time, random
SRC, PY, API = sys.argv[1:4]; A = json.load(open(API)); C = {}; ASSETS = {}; CALLS = {}; ACTORS = []; ERR = []; WIRES = {}
def mro(c):
    while c in A: yield c; c = (A[c]['bases'] or [''])[0]
def prop(c, n): return next((A[k]['props'][n] for k in mro(c) if n in A[k]['props']), None)
def method(c, n): return next((A[k]['methods'][n] for k in mro(c) if n in A[k]['methods']), None)
class Enum:
    def __init__(s, c, n): s.c, s.n = c, n
    def __repr__(s): return f'{s.c}.{s.n}'
def fits(v, t):
    """is the value acceptable for the documented type?"""
    t = t.strip(); o = re.match(r'(?:Optional|Union)\[(.*)\]$', t)
    if o: return v is None or any(fits(v, x) for x in o[1].split(','))
    if t in ('', 'Any', 'object') or t.startswith(('Tuple', 'Mapping', 'Type', 'Map', 'Set')): return True
    if t.startswith('Array'): return isinstance(v, (list, tuple)) and all(fits(x, t[6:-1]) for x in list(v)[:50])
    if t in ('float', 'double'): return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
    if t in ('int', 'int32', 'uint32', 'int64', 'uint8'): return isinstance(v, int) and not isinstance(v, bool)
    if t == 'bool': return isinstance(v, bool)
    if t in ('str', 'Name', 'Text'): return isinstance(v, str)
    if t.startswith(('Class', 'type')): return isinstance(v, type)
    if isinstance(v, Enum): return v.c == t
    if t in A and A[t]['enum'] and 'EnumBase' in ' '.join(mro(t)) + ' '.join(A[t]['bases']): return False
    return v is None or (t in A and isinstance(v, cls(t)))
def blank(t):
    t = t.strip(); o = re.match(r'Optional\[(.*)\]$', t); t = o[1] if o else t
    return {'float': 0., 'double': 0., 'int': 0, 'int32': 0, 'uint32': 0, 'bool': True, 'str': '', 'Name': '', 'Text': '', 'None': None, '': None}.get(t, [] if t.startswith(('Array', 'Set')) else cls(t)() if t in A else None)
def bind(where, m, a, k):
    names = [x[0] for x in m['args']]; got = {}
    if names[:1] == ['*args']: return
    if len(a) > len(names): raise TypeError(f'{where}: {len(a)} arguments, {len(names)} known')
    for n, v in [*zip(names, a), *k.items()]:
        if n not in names: raise TypeError(f'{where}: unknown argument {n}')
        t = next(x[2] for x in m['args'] if x[0] == n)
        if not fits(v, t): raise TypeError(f'{where}: {n} should be {t}, got {type(v).__name__} {v!r}'[:300])
        got[n] = v
    miss = [x[0] for x in m['args'] if not x[1] and x[0] not in got]
    if miss: raise TypeError(f'{where}: missing {miss}')
    return got
class Base:
    _n = 'Object'
    def __init__(s, *a, **k):
        s.__dict__['v'] = {}; m = A[s._n]['methods'].get('__init__')
        if m and (a or k): got = bind(s._n, m, a, k); got and s.v.update(got)
    @classmethod
    def static_class(c): return c
    def get_path_name(s): return s.v['_path'] + '.' + s.v['_path'].rsplit('/', 1)[-1]
    def get_name(s): return s.v['_path'].rsplit('/', 1)[-1]
    def set_editor_property(s, n, v):
        t = prop(s._n, n)
        if t is None: raise Exception(f'{s._n} has no property {n}')
        if not fits(v, t): raise TypeError(f'{s._n}.{n} should be {t}, got {v!r}')
        s.v[n] = v
    def get_editor_property(s, n):
        t = prop(s._n, n)
        if t is None: raise Exception(f'{s._n} has no property {n}')
        return s.v.setdefault(n, blank(t))
    def __getattr__(s, n):
        if n.startswith('__'): raise AttributeError(n)
        if n in s.__dict__['v']: return s.v[n]
        if prop(s._n, n) is not None: return s.get_editor_property(n)
        m = method(s._n, n)
        if not m: raise AttributeError(f'{s._n} has no {n}')
        return lambda *a, **k: call(s, s._n, n, m, a, k)
class Meta(type):
    def __getattr__(c, n):
        if n.startswith('__'): raise AttributeError(n)
        if n in A[c._n]['enum']: return Enum(c._n, n)
        m = method(c._n, n)
        if not m: raise AttributeError(f'{c._n} has no {n}')
        return lambda *a, **k: call(None, c._n, n, m, a, k)
def cls(n):
    if n not in C: b = (A[n]['bases'] or [''])[0]; C[n] = Meta(n, (cls(b) if b in A and b != n else Base,), {'_n': n})
    return C[n]
def new(n, **v): o = cls(n)(); o.v.update(v); return o
def call(o, c, n, m, a, k):
    got = bind(f'{c}.{n}', m, a, k) or {}; CALLS[f'{c}.{n}'] = CALLS.get(f'{c}.{n}', 0) + 1; h = HOOK.get(n); return h(o, *a, **k) if h else blank(m['ret'])
# --- behaviour that the script relies on
def imported(o, tasks):
    for t in tasks:
        f, p = t.v['filename'], f"{t.v['destination_path']}/{t.v['destination_name']}"; assert os.path.isfile(f), f; assert '\\' not in p
        if f.endswith('.glb'):
            b = open(f, 'rb').read(); J = json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]]); assert 'options' in t.v; q = [J['accessors'][x['attributes']['POSITION']] for x in J['meshes'][0]['primitives']]; lo, hi = [min(x['min'][i] for x in q) * 100 for i in range(3)], [max(x['max'][i] for x in q) * 100 for i in range(3)]; V = cls('Vector')
            x = new('StaticMesh', _path=p, static_materials=[new('StaticMaterial', material_slot_name=J['materials'][x['material']]['name']) for x in J['meshes'][0]['primitives']], _box=new('Box', min=V(lo[0], lo[2], lo[1]), max=V(hi[0], hi[2], hi[1])), _m={})
        else: x = new('Texture2D', _path=p)
        ASSETS[p] = x; t.v['result'] = [x]
def spawned(o, c, at, r=None, transient=False): a = c(); a.v.update(_at=at, _rot=r, _c=[]); ACTORS.append(a); return a
LIGHT = dict(DirectionalLight='DirectionalLightComponent', RectLight='RectLightComponent', PointLight='PointLightComponent', SkyLight='SkyLightComponent', ExponentialHeightFog='ExponentialHeightFogComponent', VolumetricCloud='VolumetricCloudComponent')
def component(a, c):
    n = LIGHT[a._n]; assert issubclass(cls(n), c), (a._n, c); return a.v.setdefault('_light', cls(n)())
PINS = dict(MaterialExpressionTextureSample=['UVs'], MaterialExpressionTextureSampleParameter2D=['UVs'], MaterialExpressionLinearInterpolate=['A', 'B', 'Alpha'], MaterialExpressionTransform=[''], MaterialExpressionComponentMask=[''])
def wired(o, a, out, b, pin):
    ok = [x.v['input_name'] for x in b.v['inputs']] if b._n == 'MaterialExpressionCustom' else PINS.get(b._n, ['A', 'B']); outs = ['', 'R', 'G', 'B', 'A'] if 'Texture' in a._n or 'VectorParameter' in a._n else ['']
    if pin in ok and out in outs: b.v.setdefault('_in', {})[pin] = a; return True
    return False
def created(o, name, path, c, factory, ctx='None'): x = c(); x.v['_path'] = f'{path}/{name}'; x.v['_p'] = {}; ASSETS[x.v['_path']] = x; return x
def param(o, mi, n, v, *a): mi.v['_p'][n] = v; assert v is not None, (mi.v['_path'], n); return True
TMP = tempfile.mkdtemp(); os.symlink(os.path.abspath(SRC), TMP + '/SourceAssets')
def subobject(o, p): x = p.v['new_class'](); x.v.update(_t=[], _d={}); ACTORS[-1].v['_c'].append(x); return new('SubobjectDataHandle', _o=x), ''
def instances(o, l, idx, world=False, nav=True): assert world; o.v['_t'] += l; return []
def custom(o, i, j, v, dirty=False): assert j < o.v['num_custom_data_floats'] and i < len(o.v['_t']); o.v['_d'][i] = v; return True
HOOK = dict(project_dir=lambda o: TMP + '/', convert_relative_path_to_full=lambda o, p, b='': os.path.abspath(p), get_asset_tools=lambda o: cls('AssetTools')(), import_asset_tasks=imported, get_objects=lambda o: o.v.get('result', []), does_asset_exist=lambda o, p: p in ASSETS, load_asset=lambda o, p: ASSETS.get(p), create_asset=created, rename_asset=lambda o, a, b: ASSETS.__setitem__(b, ASSETS.pop(a)) or True,
    create_material_expression=lambda o, m, c, x=0, y=0: m.v.setdefault('_e', []).append(c()) or m.v['_e'][-1], delete_all_material_expressions=lambda o, m: m.v.__setitem__('_e', []), connect_material_expressions=wired, connect_material_property=lambda o, a, out, p: WIRES.setdefault(len(WIRES), (a, p)) is not None, set_material_instance_scalar_parameter_value=param, set_material_instance_vector_parameter_value=param, set_material_instance_texture_parameter_value=param, set_material_instance_parent=lambda o, mi, p: mi.v.__setitem__('_parent', p),
    set_material=lambda o, i, m: o.v['_m'].__setitem__(i, m), get_material=lambda o, i: o.v['_m'].get(i), get_bounding_box=lambda o: o.v['_box'], spawn_actor_from_class=spawned, get_all_level_actors=lambda o: list(ACTORS), destroy_actors=lambda o, l: [ACTORS.remove(a) for a in l] and True, new_level=lambda o, p, w=False: ASSETS.__setitem__(p, new('World', _path=p)) or True, get_component_by_class=component, set_static_mesh=lambda o, m: o.v.__setitem__('static_mesh', m) or True, set_actor_transform=lambda o, t, a, b: o.v.__setitem__('_t', t), k2_gather_subobject_data_for_instance=lambda o, a: [new('SubobjectDataHandle')], add_new_subobject=subobject, get_data=lambda o, h: h, get_object=lambda o, h, e=False: h.v['_o'], add_instances=instances, set_custom_data_value=custom, set_num_custom_data_floats=lambda o, n: o.v.__setitem__('num_custom_data_floats', n), should_cancel=lambda o: False, set_intensity=lambda o, v: o.v.__setitem__('intensity', v), set_actor_label=lambda o, s, d=True: o.v.__setitem__('_label', s), get_engine_version=lambda o: 'stand-in', get_unreal_editor_property=None)
U = types.ModuleType('unreal'); one = {}
def sub(c): assert isinstance(c, type) and any('Subsystem' in x for x in mro(c._n)), c; return one.setdefault(c._n, c())
U.log = lambda s: None; U.log_warning = lambda s: ERR.append(s); U.log_error = lambda s: ERR.append(s); U.get_editor_subsystem = sub; U.get_engine_subsystem = sub
class Slow:
    def __init__(s, work, desc='', enabled=True): assert work > 0; s.left = work
    def __enter__(s): return s
    def __exit__(s, *a): pass
    def make_dialog(s, can_cancel=False, allow_in_pie=False): pass
    def should_cancel(s): return False
    def enter_progress_frame(s, work=1., desc=''): s.left -= work; assert s.left > -1.01, ('more progress than announced', s.left)
U.ScopedSlowTask = Slow
def missing(n):
    if n in A: return cls(n)
    raise AttributeError(f'unreal has no {n}')
U.__getattr__ = missing; sys.modules['unreal'] = U; sys.path.insert(0, PY); sys.dont_write_bytecode = True
# the kit takes the two calls below from the fake engine as anything else; get_data / get_object are typed by name, so relax them
for n in ('get_data', 'get_object'):
    for a in A['SubobjectDataBlueprintFunctionLibrary']['methods'][n]['args']: a[2] = 'Any'
t = time.time(); import shibuya_import as K, shibuya_layout as L; K.run(); first = dict(CALLS); print(f'first run {time.time() - t:.1f} s:', len(ASSETS), 'assets,', len(ACTORS), 'actors'); n = len(ACTORS); K.run(); assert len(ACTORS) == n, 'the second run should replace the actors'; assert CALLS['AssetTools.import_asset_tasks'] == first['AssetTools.import_asset_tasks'], 'nothing should be imported twice'; K.time_of_day('night'); K.time_of_day('day'); [K.shot(v) for v in ('gate', 'street', 'shop')]; far = lambda: {a.v['_light'].v['max_draw_distance'] for a in ACTORS if a._n == 'RectLight'}; assert far() == {5000.}; K.quality('play'); assert far() == {1800.}; print('console commands', CALLS['SystemLibrary.execute_console_command'])
# --- do pieces stand where the layout wants them? Unreal's rotation matrix, written out again
def matrix(r): sp, cp = math.sin(math.radians(r.pitch)), math.cos(math.radians(r.pitch)); sy, cy = math.sin(math.radians(r.yaw)), math.cos(math.radians(r.yaw)); sr, cr = math.sin(math.radians(r.roll)), math.cos(math.radians(r.roll)); return ((cp * cy, cp * sy, sp), (sr * sp * cy - cr * sy, sr * sp * sy + cr * cy, -sr * cp), (-(cr * sp * cy + sr * sy), cy * sr - cr * sp * sy, cr * cp))
def world(t, p): m = matrix(t.rotation); q = [p[i] * getattr(t.scale, a) if isinstance(t.scale, Base) else p[i] for i, a in enumerate('xyz')]; return [sum(q[i] * m[i][j] for i in range(3)) + getattr(t.location, 'xyz'[j]) for j in range(3)]
p = K.plan(); F = p['F']; random.seed(1); worst = 0; tested = 0; pieces = [q for s in p['shops'] for l in s['meshes'].values() for q, _ in l] + [q for l in p['street'].values() for q in l]
for q in random.sample(pieces, 4000):
    t = K.transform(q); sk = abs(sum(a * b for a, b in zip(q[1], q[3])))
    for c in ((1, 0, 0), (0, 1, 0), (0, 0, 1), (.3, -.2, .5)):
        want = [q[0][i] + sum(c[j] * q[1 + j][i] for j in range(3)) for i in range(3)]; have = world(t, [c[0] * 100, c[2] * 100, c[1] * 100]); d = math.dist(have, [want[0] * 100, want[2] * 100, want[1] * 100]); worst = max(worst, d if sk < 1e-6 else 0); tested += 1
print(f'placement: {tested} points, largest error {worst:.4f} cm'); assert worst < .01
ism = [c for a in ACTORS for c in a.v['_c']]; print('instanced components', len(ism), 'copies', sum(len(c.v['_t']) for c in ism), 'with article number', sum(len(c.v['_d']) for c in ism)); mi = [a for a in ASSETS.values() if a._n == 'MaterialInstanceConstant']; print('materials', len([a for a in ASSETS.values() if a._n == 'Material']), 'instances', len(mi)); lum = [a.v['_light'].v['intensity'] for a in ACTORS if a._n == 'RectLight']; print('ceiling lights', len(lum), 'lumens', round(min(lum)), '-', round(max(lum)))
ext = L.load(SRC)[2]['materials']; print('warnings', len(ERR), *ERR[:12], sep='\n  '); print('OK' if not ERR else 'LOOK AT THE WARNINGS')
