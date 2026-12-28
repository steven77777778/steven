"""Exports the city, the street furniture and the walk-in shops as glTF for Unreal Engine 5.

    node tools/ue/lights.mjs <tmp>/lights.json
    python tools/ue/export.py <project dir> <tmp>/lights.json <out dir>

Conventions (see CLAUDE.md of the Unreal project):
  * metres, Y up, right handed (glTF). Unreal turns (x, y, z) into (x, z, y) * 100.
  * UV0 = surface texture, UV1 = one texel of the palette (colour + glow in alpha, roughness, metal). Material slot names are listed in materials.json.
  * one mesh per file; meshes.json lists size and slots of each, so that an import can be checked.
  * translucent parts are separate meshes ending in __glass, because Nanite does not draw them.
  * the city is cut into squares of 24 m around Center-gai and 72 m farther out; placements.json says where each one goes.
  * repeated things exist once; placements.json and rooms.json say where they stand.
"""
import sys, os, json, gzip, zlib, struct, base64, io, math, collections
import numpy as np
from PIL import Image

PROJ, LIGHTS, OUT = sys.argv[1:4]
for d in ('City', 'Props', 'Shops', 'Textures'): os.makedirs(f'{OUT}/{d}', exist_ok=True)

# ------------------------------------------------------------------ readers
raw = gzip.decompress(open(f'{PROJ}/src/assets/world.bin', 'rb').read()); hl = struct.unpack('<I', raw[:4])[0]
HEAD = json.loads(raw[4:4 + hl]); BASE = 4 + hl
def sub(r): return np.frombuffer(raw, 'u1', r[1], BASE + r[0])
def un16(u, n, c):
    o = np.empty((c, n), 'i4')
    for k in range(n):
        z = u[2 * k * c:(2 * k + 1) * c].astype('i4') | u[(2 * k + 1) * c:(2 * k + 2) * c].astype('i4') << 8
        o[:, k] = np.cumsum(np.where(z & 1, ~(z >> 1), z >> 1), dtype='i8') & 0xffff
    return o
def un8(u, n, c): return np.stack([np.cumsum(u[k * c:(k + 1) * c], dtype='i8') & 255 for k in range(n)], 1).astype('u1')
def varint(u, n):
    end = u < 128; start = np.r_[0, np.flatnonzero(end)[:-1] + 1]; ln = np.arange(len(u)) - np.repeat(start, np.diff(np.r_[start, len(u)]))
    v = np.add.reduceat((u & 127).astype('i8') << (7 * ln), start); assert len(v) == n
    return np.cumsum(np.where(v & 1, -((v + 1) >> 1), v >> 1))
def world():
    for m in HEAD['meshes']:
        a = {}; c = m['n']
        for name, (t, n, off, ln) in m['a'].items():
            u = sub((off, ln))
            if t == 'p': a[name] = un16(u, 3, c) * m['s'] + np.array(m['o'])
            elif t == 'n': a[name] = un8(u, 3, c).view('i1') / 127.
            elif t == 'b': a[name] = un8(u, n, c)
            elif t == 'm': q = un16(u, n, c); a[name] = np.where(q > 60000, q - 65536, q) / 64.
            else: a[name] = un16(u, n, c)
        yield m['c'], m['k'], a, varint(sub(m['x']), m['i']).reshape(-1, 3)
class Pak:
    T = dict(u8='u1', i8='i1', i16='i2', u16='u2', u32='u4', i32='i4', f32='f4')
    def __init__(s, name):
        t = open(f'{PROJ}/public/data/{name}.js').read(); s.b = base64.b64decode(t[t.index(']="') + 3:t.rindex('"')]); n = struct.unpack('<I', s.b[4:8])[0]
        h = json.loads(s.b[8:8 + n]); s.meta, s.i, s.base = h['meta'], h['blobs'], 8 + n
    def bytes(s, k): b = s.i[k]; d = s.b[s.base + b[0]:s.base + b[0] + b[1]]; return zlib.decompress(d, -15) if b[3] else d
    def arr(s, k): return np.frombuffer(s.bytes(k) if s.i[k][3] else b'', Pak.T[s.i[k][2]]) # no raw size: empty
    def un(s, k, n): a = s.arr(k); return np.cumsum(a.reshape(n, -1), 1, dtype=a.dtype).T
    def img(s, k): return Image.open(io.BytesIO(s.bytes(k)))

# ------------------------------------------------------------------ palette: one block of 4 x 4 pixels per colour
class Palette:
    N, B = 256, 4
    def __init__(s): s.d = {}
    def uv(s, rgb, glow, ro, me):
        """srgb colour 0..255, glow 0..255 (of 12), roughness, metal 0..255 -> uv of the texel"""
        q = np.round(np.c_[rgb, glow, ro, me]).clip(0, 255).astype('i8'); key = ((((q[:, 0] << 8 | q[:, 1]) << 8 | q[:, 2]) << 8 | q[:, 3]) << 8 | q[:, 4]) << 8 | q[:, 5]
        k, inv = np.unique(key, return_inverse=True); i = np.array([s.d.setdefault(int(v), len(s.d)) for v in k])[inv.ravel()]
        return np.c_[(i % s.N + .5) / s.N, (i // s.N + .5) / s.N]
    def save(s):
        assert len(s.d) <= s.N * s.N, len(s.d); k = np.array(list(s.d), 'i8'); c = np.stack([k >> 8 * i & 255 for i in (5, 4, 3, 2, 1, 0)], 1).astype('u1'); a = np.zeros((s.N * s.N, 4), 'u1'); b = np.zeros((s.N * s.N, 3), 'u1'); a[:len(c)] = c[:, :4]; b[:len(c)] = np.c_[np.full(len(c), 255), c[:, 4], c[:, 5]]
        for n, q in (('T_Palette_BCE', a), ('T_Palette_ORM', b)): Image.fromarray(q.reshape(s.N, s.N, -1).repeat(s.B, 0).repeat(s.B, 1)).save(f'{OUT}/Textures/{n}.png', optimize=True)
        print('palette', len(c), 'colours')
PAL = Palette()
def flat(n, rgb, ro=.6, me=0., glow=0.): return PAL.uv(np.tile(np.asarray(rgb, 'f8'), (n, 1)), np.full(n, glow * 255 / 12), np.full(n, ro * 255), np.full(n, me * 255))
lin2s = lambda c: np.clip(np.asarray(c, 'f8'), 0, 1) ** (1 / 2.2) * 255

# ------------------------------------------------------------------ glTF
class Mesh:
    def __init__(s): s.s = collections.OrderedDict()
    def add(s, slot, P, N, U, V, I):
        if len(I): s.s.setdefault(slot, []).append((P, N, U, V, I))
    def split(s):
        """opaque and translucent halves"""
        a, b = Mesh(), Mesh()
        for k, v in s.s.items(): (b if '_Glass' in k else a).s[k] = v
        return a, b
SLOTS = collections.Counter(); MESHES = {}; TILED = ('City_', 'Wall_', 'Ground_')
def glb(path, m):
    """one mesh, one primitive per material slot; returns the number of triangles"""
    name = os.path.basename(path)[:-4]; J = dict(asset=dict(version='2.0', generator='shibuya tools/ue/export.py'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name=name, mesh=0)], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}]); blob = []; off = 0; tris = 0; prim = []; lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    def put(a, target, typ, comp, mm=False):
        nonlocal off; d = np.ascontiguousarray(a).tobytes(); J['bufferViews'].append(dict(buffer=0, byteOffset=off, byteLength=len(d), target=target)); d += bytes(-len(d) % 4); blob.append(d); off += len(d); q = dict(bufferView=len(J['bufferViews']) - 1, componentType=comp, count=len(a), type=typ)
        if mm: q |= dict(min=a.min(0).tolist(), max=a.max(0).tolist())
        J['accessors'].append(q); return len(J['accessors']) - 1
    for slot, parts in m.s.items():
        n = 0; ii = []
        for p in parts: ii.append(p[4] + n); n += len(p[0])
        P, N, U, V = (np.concatenate([p[k] for p in parts]) for k in range(4)); I = np.concatenate(ii)
        P = np.round(P, 4).astype('f4'); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6); N = np.round(N, 3); N[np.abs(N).sum(1) < .5] = (0, 1, 0); N = (N / np.linalg.norm(N, axis=1, keepdims=True)).astype('f4')
        t = P[I]; I = I[np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-9]
        if not len(I): continue
        use = np.unique(I); mp = np.zeros(len(P), 'i8'); mp[use] = np.arange(len(use)); I = mp[I].astype('u4'); P, N, U, V = P[use], N[use], U[use], V[use]
        if slot.startswith(TILED): U = U - np.floor(U.mean(0)) # small numbers keep their precision
        U = np.round(U, 5).astype('f4'); V = V.astype('f4'); J['materials'].append(dict(name=slot, pbrMetallicRoughness=dict(roughnessFactor=.6, metallicFactor=0))); tris += len(I); SLOTS[slot] += len(I); lo, hi = np.minimum(lo, P.min(0)), np.maximum(hi, P.max(0))
        prim.append(dict(attributes=dict(POSITION=put(P, 34962, 'VEC3', 5126, True), NORMAL=put(N, 34962, 'VEC3', 5126), TEXCOORD_0=put(U, 34962, 'VEC2', 5126), TEXCOORD_1=put(V, 34962, 'VEC2', 5126)), indices=put(I.reshape(-1).astype('u2' if len(P) < 65535 else 'u4'), 34963, 'SCALAR', 5123 if len(P) < 65535 else 5125), material=len(prim), mode=4))
    if not prim: return 0
    J['meshes'].append(dict(name=name, primitives=prim)); J['buffers'][0]['byteLength'] = off; j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); b = b''.join(blob)
    with open(f'{OUT}/{path}', 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b))); f.write(struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
    MESHES[name] = dict(file=path, slots=[q['name'] for q in J['materials']], min=np.round(lo, 4).tolist(), max=np.round(hi, 4).tolist(), triangles=tris); return tris
def halves(folder, name, m):
    """writes the opaque and the translucent part; returns their names and the triangles"""
    a, b = m.split(); n = [(q, glb(f'{folder}/{q}.glb', k)) for q, k in ((name, a), (name + '__glass', b)) if k.s]; return [q for q, t in n if t], sum(t for _, t in n)

# ------------------------------------------------------------------ city classes -> slots
SA = np.array([(4, 0, 1, 1), (2.9, .66, .95, .5), (6, 1, .95, .42), (3, 1, .18, .12), (3.6, .84, .62, .4), (1.8, 0, 0, 0), (3.2, .5, .3, .3), (3.6, .36, 1.05, .75), (3, 1, .5, .1), (4.4, .9, 1, .5), (1.35, 1, 0, 0), (5, .86, .9, .7), (5, 0, 1, 1), (4.2, .95, .35, .45)])
SB = np.array([(0, 3.6), (1, 2.2), (0, 3.8), (0, 3), (2, 2.4), (0, 3), (3, 1.6), (6, 4), (0, 3), (7, 1.9), (0, 3), (0, 3.4), (4, 1.8), (0, 3.2)])      # wall layer, metres per tile
SC = np.array([3.45, 3.45, 3.45, 3.6, 3.45, 3.7, 3.45, 3.3, 4.2, 3.45, 9, 4.6, 3.45, 3.9])                                                            # floor height
WALL = ['PaintedConcrete', 'FacadeTiles', 'LongWhiteTiles', 'ConcreteTiles', 'BoxProfileMetal', 'Bark', 'ConcreteWall', 'SquareTiles']
GROUND = ['Asphalt', 'RectangularPaving', 'GraniteTile', 'ConcretePavers']
GSLOT = ['Ground_Asphalt', 'Ground_RectangularPaving', 'Ground_GraniteTile', 'Ground_ConcretePavers', 'Ground_PaintWhite', 'Ground_PaintYellow', 'Ground_Tactile', 'Ground_Kerb']

def pick(P, N, U, V, I, tri):
    I = I[tri]; u, inv = np.unique(I, return_inverse=True); return P[u], N[u], U[u], V[u], inv.reshape(-1, 3)
def boxuv(P, N, I, scale):
    """planar mapping in metres along the main axis of every triangle; vertices are split where the axis changes"""
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); ax = np.abs(fn).argmax(1); key = I * 3 + ax[:, None]; k, inv = np.unique(key, return_inverse=True); v, a = k // 3, k % 3; p = P[v]
    uv = np.where((a == 1)[:, None], p[:, [0, 2]], np.where((a == 0)[:, None], np.c_[p[:, 2], -p[:, 1]], np.c_[p[:, 0], -p[:, 1]])) / scale; return v, uv, inv.reshape(-1, 3)
def trim(M, a, I, wx=None):
    P, N, C, Q = a['position'], a['normal'], a['aCol'], a['aPbr']; mode = Q[:, 3].astype(int)[I[:, 0]]; lay = C[:, 3].astype(int)[I[:, 0]]; col = C[:, :3].astype('f8'); m1 = Q[:, 3]
    col[m1 == 20] = 150; pal = PAL.uv(col, np.where((m1 > 0) & (m1 < 20), Q[:, 2], 0), Q[:, 0], np.where(m1 < 20, Q[:, 1], 50)); Z = np.zeros((len(P), 2))
    for md in np.unique(mode):
        s = mode == md
        if 0 < md < 20: M.add({1: 'City_Lamp', 2: 'City_Glow'}.get(md, f'City_Signal_{md}'), *pick(P, N, Z, pal, I, s)); continue
        for l in np.unique(lay[s]):
            t = s & (lay == l)
            if l >= 250: M.add('City_Solid', *pick(P, N, Z, pal, I, t)); continue
            v, uv, J = boxuv(P, N, I[t], 1.1 if l == 5 else 2.6 if l in (1, 2) else 3.4); M.add(f'City_{WALL[min(l, 7)]}', P[v], N[v], uv, pal[v], J)
def facade(M, a, I):
    P, N, uv, W, C = a['position'], a['normal'], a['uv'], a['aW'].astype('f8'), a['aC']; sm = np.round(W[:, 2]).astype(int); st = sm % 32; skin = (sm // 32) % 2 == 1; real = sm >= 64; L, H = W[:, 0] / 256, W[:, 1] / 256; n = len(P)
    pal = PAL.uv(C[:, :3], np.zeros(n), np.full(n, 255), np.where(st == 5, 219, 0)); T = lambda f: f[I[:, 0]]
    shop = st == 10; glass = real & (SA[st % 14][:, 1] > 0) & ~shop; wall = ~shop & ~glass
    for s in np.unique(st[wall]) if wall.any() else ():
        t = T(wall & (st == s)); lay, sc = SB[s]; w = np.c_[uv[:, 0] / sc, -uv[:, 1] / sc]
        if s == 5: M.add('Wall_MetalPanel', *pick(P, N, np.c_[uv[:, 0] / 1.84, -uv[:, 1] / .92], pal, I, t))
        else: M.add(f'Wall_{WALL[int(lay)]}', *pick(P, N, w, pal, I, t))
    if glass.any(): # one unit of UV0 = one window bay and one floor
        A, fh = SA[st % 14], SC[st % 14]; g = C[:, 3] / 20.; bw = L / np.maximum(1, np.floor(L / A[:, 0] + .5)); fl = np.maximum(1, np.floor((H - g - .3) / fh + .5)); f = np.maximum((H - g) / fl, .1); M.add('Window', *pick(P, N, np.c_[uv[:, 0] / bw, -(uv[:, 1] - g) / f], pal, I, T(glass)))
    if shop.any(): r = np.round(C[:, 0] / 20.); M.add('Window_ShopPhoto', *pick(P, N, np.c_[(r % 4 + (uv[:, 0] / np.maximum(L, .1)).clip(.01, .99)) / 4, (r // 4 + 1 - (uv[:, 1] / np.maximum(H, .1)).clip(.01, .99)) / 4], pal, I, T(shop)))
def sign(M, a, I, rect=None):
    P, N, uv, Q = a['position'], a['normal'], a['uv'] / 65535., a['aS']
    if rect is not None: r = np.array(rect, 'f8'); r = np.r_[r[:2] + 2, r[:2] + r[2:] - 2] / 4096; uv = np.where(Q[:, 3:] > 128, r[:2] + (r[2:] - r[:2]) * uv, uv)
    kind = np.round(Q[:, 1] / 60.).astype(int); nm = np.where(Q[:, 0] > 127, 3, kind); one = flat(len(P), (255, 255, 255), .35)
    for k in np.unique(nm): M.add(('Sign_Box', 'Sign_Poster', 'Sign_Street', 'Sign_Neon')[k], *pick(P, N, uv, one, I, nm[I[:, 0]] == k))
def screen(M, a, I):
    P, N, uv, Q = a['position'], a['normal'], a['uv'] / 65535., a['aS']; one = flat(len(P), (255, 255, 255), .45)
    for i in np.unique(Q[:, 0]):
        s = HEAD['screens'][i]; asp = s['asp']; land = asp > 1.05; r = HEAD['ads'][s['prog'] % 8 if land else 8 + s['prog'] % 5]; ta = 1.7778 if land else .75; k = np.array((1, ta / asp) if asp > ta else (asp / ta, 1)) * .985; q = (uv - .5) * k + .5
        M.add(f'Screen_{i:02d}', *pick(P, N, np.c_[(r[0] + q[:, 0] * r[2]) / 4096, (r[1] + (1 - q[:, 1]) * r[3]) / 2240], one, I, Q[I[:, 0], 0] == i))
def ground(M, a, I):
    P, N, code = a['position'].copy(), a['normal'], np.round(a['aG'][:, 0] / 16.).astype(int); P[(code == 6) & (P[:, 1] > .12), 1] += .006; one = flat(len(P), (255, 255, 255), 1)
    R = lambda c, s: np.array([[c, s], [-s, c]])
    for c in np.unique(code):
        up = N[:, 1] > .5; w = np.where(up[:, None], P[:, [0, 2]], np.c_[P[:, 0] + P[:, 2], -P[:, 1]]); sc = {1: 1.9, 2: 2.4, 3: 1.7, 6: .15}.get(c, 2.7); q = w / sc
        if c == 1: q = np.where(up[:, None], np.c_[.98 * w[:, 0] - .17 * w[:, 1], .17 * w[:, 0] + .98 * w[:, 1]] / sc, q)
        if c == 3: q = np.where(up[:, None], np.c_[.766 * w[:, 0] - .643 * w[:, 1], .643 * w[:, 0] + .766 * w[:, 1]] / sc, q)
        M.add(GSLOT[c], *pick(P, N, q, one, I, code[I[:, 0]] == c))
KIND = dict(trim=trim, facade=facade, sign=sign, screen=screen, ground=ground)

# ------------------------------------------------------------------ city + street furniture
CELL = 24; tiles = collections.defaultdict(Mesh); protos = {}; city = {}
def cells(P, I):
    """squares of 24 m around Center-gai, of 72 m elsewhere"""
    p = P[I].mean(1)[:, [0, 2]]; big = np.floor(p / CELL / 3).astype(int); far = np.hypot(*((big + .5) * CELL * 3 - (-65, -50)).T) > 170; c = np.where(far[:, None], big * 3 + 1, np.floor(p / CELL).astype(int)); k, inv = np.unique(np.c_[c, far], axis=0, return_inverse=True)
    for j, (x, z, _) in enumerate(k): yield (int(x), int(z)), inv.ravel() == j
for c, k, a, I in world():
    if k[0] == '@': protos.setdefault(k[1:], []).append((c, a, I))
    elif c in ('ground', 'screen'): KIND[c](tiles[c], a, I); city['SM_City_' + c] = [0, 0, 0]
    else:
        for (x, z), t in cells(a['position'], I):
            u, inv = np.unique(I[t], return_inverse=True); q = {n: v[u] for n, v in a.items()}; o = [(x + .5) * CELL, 0, (z + .5) * CELL]; q['position'] = q['position'] - o; n = f'x{x:+03d}_z{z:+03d}'.replace('+', 'p').replace('-', 'm'); KIND[c](tiles[n], q, inv.reshape(-1, 3)); city['SM_City_' + n] = o
total = sum(glb(f'City/SM_City_{k}.glb', m) for k, m in sorted(tiles.items())); city = {k: v for k, v in city.items() if k in MESHES}
print('city', len(tiles), 'files', total, 'triangles')
props = []; rects = HEAD['signRects']
def proto(name, key, rect=None):
    m = Mesh()
    for c, a, I in protos[key]: (sign(m, a, I, rect) if c == 'sign' else KIND[c](m, a, I))
    props.append((name, m))
place = collections.defaultdict(list); inst = HEAD['inst']
for key in protos:
    if key not in ('aboard', 'cglamp', 'train'): proto('SM_' + key, key)
for v in range(26): proto(f'SM_aboard_{v:02d}', 'aboard', rects['S'][26 + v])
for v in range(10): proto(f'SM_cglamp_{v}', 'cglamp', rects['P'][v])
for key, rows in inst.items():
    for x, y, z, yaw, s, v in rows:
        n = {'vend': f'SM_vend{int(v)}', 'aboard': f'SM_aboard_{int(v) % 26:02d}', 'cglamp': f'SM_cglamp_{int(v) % 10}', 'tree': f'SM_tree_{int(v)}'}.get(key, 'SM_' + key); place[n].append([x, y, z, yaw, s])

# ------------------------------------------------------------------ scanned trees and street furniture
NAT = Pak('nature'); rng = np.random.RandomState(3)
SHAPE = np.array([(0, 0), (-.42, .3), (0, .36), (.42, .3), (-.36, .66), (.36, .66), (0, 1)], 'f8'); TRI = np.array([(0, 2, 1), (0, 3, 2), (1, 2, 4), (2, 3, 5), (2, 6, 4), (2, 5, 6)])
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); lh = lambda n: np.modf(np.abs(np.sin(n * 12.9898) * 43758.5453))[0]
GREEN = lin2s(np.array([(.055, .115, .022), (.07, .135, .028), (.085, .15, .03), (.05, .1, .025), (.1, .16, .035), (.065, .12, .02), (.075, .14, .035), (.12, .17, .04)]))
def leaves(P, N, X, size, sd, shade=None):
    """every leaf as a small curved surface, the same shape as in the web version"""
    N = unit(N); X = unit(X - N * (X * N).sum(1, keepdims=True)); B = np.cross(N, X); sz = size * (.8 + .4 * lh(sd + 3))[:, None]; bend = .25 + .5 * lh(sd + 7); ty, px = SHAPE[:, 1], SHAPE[:, 0]
    p = P[:, None] + X[:, None] * ((ty - .5) * sz[:, :1])[..., None] + B[:, None] * (px * sz[:, 1:])[..., None] - N[:, None] * ((ty - .4) ** 2 * (sz[:, 0] * bend)[:, None])[..., None]
    n = unit(N[:, None] + X[:, None] * ((ty - .45) * bend[:, None] * 1.6)[..., None] + B[:, None] * (np.sign(px) * .28)[None, :, None]); c = GREEN[(sd * 97).astype(int) % len(GREEN)]; k = len(P)
    uv = np.tile(np.c_[px + .5, 1 - ty], (k, 1)); return p.reshape(-1, 3), n.reshape(-1, 3), uv, PAL.uv(c.repeat(7, 0), np.zeros(k * 7), np.full(k * 7, 140), np.zeros(k * 7)), (TRI[None] + np.arange(k)[:, None, None] * 7).reshape(-1, 3)
for k, t in enumerate(NAT.meta['trees']):
    g = lambda q, n: NAT.arr(f'l{k}.{q}').reshape(-1, n); m = Mesh(); s = g('s', 4); m.add('Tree_Leaf', *leaves(g('p', 3) / 2500., g('n', 3) / 127., g('a', 3) / 127., s[:, :2] / 400., s[:, 3] / 255.))
    P = NAT.arr(f'w{k}0.p').reshape(-1, 3) / 2500.; N = NAT.arr(f'w{k}0.n').reshape(-1, 4)[:, :3] / 127.; I = NAT.arr(f'w{k}0.i').astype('i8').reshape(-1, 3); v, uv, J = boxuv(P, N, I, 1 / 1.35); m.add(f'Tree_Bark_{k}', P[v], N[v], uv, flat(len(v), (255, 255, 255), 1), J); props.append((f'SM_tree_{k}', m))
for k in ('mh', 'ub1', 'ub2', 'pb', 'cam'):
    g = lambda q, n: NAT.arr(f'x{k}.{q}').reshape(-1, n); P = g('p', 3) / 8000.; m = Mesh(); m.add(f'Scan_{k}', P, g('n', 3)[:, :3] / 127., g('u', 2) / 65535., flat(len(P), (255, 255, 255), 1), g('i', 3).astype('i8')); props.append((f'SM_{k}', m))
def bush(i, b):
    x, y, z, yaw, hx, hz, h = b; n = int(math.pi * hx * hx * 620 + 2 * math.pi * hx * h * 620) if not hz else int((hx * hz * 4 + (hx + hz) * 4 * h) * 620); t, q = rng.rand(n) * 6.283, np.sqrt(rng.rand(n))
    if hz: u, w = (rng.rand(2, n) * 2 - 1) * np.array([[hx], [hz]]); v = 1 - .3 * rng.rand(n) * np.maximum(np.abs(u) / hx, np.abs(w) / hz); nn = np.c_[u / hx * .6, np.ones(n), w / hz * .6]
    else: u, w = np.cos(t) * q * hx, np.sin(t) * q * hx; v = (1 - .55 * q * q) * (1 - .2 * rng.rand(n)); nn = np.c_[np.cos(t) * q, np.ones(n), np.sin(t) * q]
    v = v * (1 + .16 * np.sin(u * 7 + i) * np.sin(w * 8 + i * 2)); a = rng.rand(n) * 6.283; m = Mesh(); m.add('Tree_Leaf', *leaves(np.c_[u, v * h, w], nn + (rng.rand(n, 3) - .5) * (1.3, .9, 1.3), np.c_[np.cos(a), .5 * rng.rand(n), np.sin(a)], np.c_[.045 + .03 * rng.rand(n), .024 + .012 * rng.rand(n)], rng.rand(n))); return m
seen = {}
for b in HEAD['beds'] + [[r[0], r[1] + .5 * r[4], r[2], 0, .2 * r[4], .2 * r[4], .28 * r[4]] for r in []]:
    k = tuple(round(v, 1) for v in b[4:7])
    if k not in seen: seen[k] = f'SM_bush_{len(seen)}'; props.append((seen[k], bush(len(seen), [0, 0, 0, 0, *b[4:7]])))
    place[seen[k]].append([*b[:3], b[3], 1])
n = sum(glb(f'Props/{name}.glb', m) for name, m in props); print('props', len(props), n, 'triangles', sum(map(len, place.values())), 'placed'); missing = set(place) - {p[0] for p in props}; assert not missing, missing

# ------------------------------------------------------------------ shops
SP = Pak('shops'); ME = SP.meta; MAT = np.array(ME['mat']); SET = ME['set']; mode = MAT[:, 5].astype(int); TILE = Pak('shops_m0').meta['tiles']; clean = lambda s: ''.join(w[:1].upper() + w[1:] for w in s.replace('-', '_').split('_')); MATERIALS = {}
def slot(i, shell):
    """name of the slot, and what the material needs to know"""
    t = MAT[i]; md = mode[i]; lay = int(t[6])
    if md == 0: return 'Shop_Solid'
    if md == 1: n = f'Shop_{clean(TILE[lay])}'; MATERIALS[n] = dict(master='Surface', base=f'T_Shop_{clean(TILE[lay])}'); return n
    if md == 2: MATERIALS['Shop_Dye'] = dict(master='Variant', dye=1); return 'Shop_Dye'
    if md == 3: n = f'Shop_Dye_{clean(TILE[lay])}'; MATERIALS[n] = dict(master='Variant', dye=1, base=f'T_Shop_{clean(TILE[lay])}'); return n
    if md == 6: return 'Shop_Glow'
    if md == 7: n = f'Shop_Glass_{i}'; MATERIALS[n] = dict(master='Glass', color=t[:3].tolist(), opacity=float(t[7])); return n
    if md == 8: n = f'Shop_Scan_{lay:02d}'; MATERIALS[n] = dict(master='Surface', base=f'T_ShopSheet_{lay:02d}', sheet=1); return n
    lit = '_Lit' if md == 5 else ''; r = SET[i]
    if r and len(r) == 6 and not shell: n = f'Shop_Label_{i}{lit}'; MATERIALS[n] = dict(master='Variant', base=f'T_ShopSheet_{lay:02d}', sheet=r, rough=float(t[3]), glow=float(t[7]) if lit else 0); return n
    n = f'Shop_Print_{lay:02d}{lit}'; MATERIALS[n] = dict(master='Surface', base=f'T_ShopSheet_{lay:02d}', sheet=1, glow=float(t[7]) if lit else 0); return n
def shopmesh(P, N, U, M, K, I, shell):
    """U: 0..1 as packed; M: material per vertex; K: dye / article number"""
    o = Mesh(); mi = M[I[:, 0]]; md = mode[M]; uv = np.where(np.isin(md, (1, 3))[:, None], (U - .5) * 32, U); g = np.where(md == 6, MAT[M, 7], 0); pal = PAL.uv(lin2s(MAT[M, :3]), g * 255 / 12, MAT[M, 3] * 255, MAT[M, 4] * 255); strip = np.c_[(K + .5) / 256., np.full(len(K), .5)]
    for i in np.unique(mi): s = slot(i, shell); o.add(s, *pick(P, N, uv, strip if MATERIALS.get(s, {}).get('master') == 'Variant' else pal, I, mi == i))
    return o
GLOWS = {}
def lamps(P, N, M, I):
    """glowing quads that look down, joined when they touch: x, y, z, width, depth, colour, strength"""
    t = I[(mode[M[I[:, 0]]] == 6) & (N[I[:, 0], 1] < -.5)]; out = []
    for q in t:
        lo, hi = P[q].min(0), P[q].max(0); c = MAT[M[q[0]]]
        for o in out:
            if (lo <= o[1] + .03).all() and (hi >= o[0] - .03).all() and (o[2] == c[:3]).all(): o[0], o[1] = np.minimum(lo, o[0]), np.maximum(hi, o[1]); break
        else: out.append([lo, hi, c[:3], c[7]])
    return [[*np.round((a + b) / 2, 3).tolist(), *np.round(b - a, 3)[[0, 2]].tolist(), *c.tolist(), float(e)] for a, b, c, e in out if (b - a)[[0, 2]].min() > .02]
qp, qn, qu, qm, qk = SP.un('pp', 3) / 8000., SP.un('pn', 3) / 127., SP.un('pu', 2) / 65535., SP.un('pm', 1)[:, 0].astype(int), SP.arr('pk').astype(int); qi = SP.arr('pi').astype('i8'); PN = ME['protos']; parts = {}; tr = 0
for i, n in enumerate(PN):
    v, nv, s, no, nt = ME['info'][i][0]; e = slice(v, v + nv); parts[n], k = halves('Shops', f'SM_item_{n}', shopmesh(qp[e], qn[e], qu[e], qm[e], qk[e], qi[s:s + no + nt].reshape(-1, 3), False)); tr += k; GLOWS[n] = lamps(qp[e], qn[e], qm[e], qi[s:s + no + nt].reshape(-1, 3));
print('articles', len(PN), tr, 'triangles')
rooms = []; tr = 0
for r, R in enumerate(ME['rooms']):
    sp = SP.un(f't{r}.sp', 4); sn = SP.un(f't{r}.sn', 4); P = sp[:, :3] / 4000.; M = sp[:, 3].astype(int); N = sn[:, :3] / 127.; K = sn[:, 3].astype('i4') & 255; I = SP.arr(f't{r}.si').astype('i8').reshape(-1, 3); name = f"SM_room_{r:03d}_{R['name']}"
    L, k = halves('Shops', name, shopmesh(P, N, SP.un(f't{r}.su', 2) / 65535., M, K, I, True)); tr += k; it = np.concatenate([SP.un(f't{r}.fi', 10), SP.un(f't{r}.ai', 10)]).astype('f8')
    items = [[int(q[0]), *np.round(q[1:4] / 4000., 4).tolist(), round(q[4] / 32768 * 180, 2), round(q[6] / 80., 2), *np.round(q[7:10] / 8000., 3).tolist(), int(q[5]) & 255] for q in it]
    rooms.append(dict(name=R['name'], type=R['t'], depth=R['D'], mesh=L, items=items, door=R['door'], staff=R['npc']))
print('rooms', len(rooms), tr, 'triangles')
shops = []
for i, (x, z, dx, dz, w, t, D, seed) in enumerate(HEAD['shops']):
    c = [(D - r['depth'] if r['depth'] <= D + .01 else 99 + r['depth'], j) for j, r in enumerate(rooms) if r['type'] == t]
    if c: shops.append([x, z, dx, dz, round(w / 5, 4), min(c)[1]])
json.dump(dict(floor=.15, protos=[dict(name=n, mesh=parts[n], glow=GLOWS[n]) for n in PN], rooms=rooms, shops=shops), open(f'{OUT}/rooms.json', 'w'), separators=(',', ':'), ensure_ascii=False)
json.dump(dict(city=city, instances={k: v for k, v in sorted(place.items())}, lights=json.load(open(LIGHTS)), crosswalks=HEAD['crosswalks'], lines=HEAD['lines'], track=HEAD['track'], screens=HEAD['screens'], bounds=HEAD['bounds'], street=[[r[0], r[2]] for r in inst['cglamp']]), open(f'{OUT}/placements.json', 'w'), separators=(',', ':'), ensure_ascii=False)

# ------------------------------------------------------------------ textures: normal maps in the DirectX convention (green down), data maps as occlusion / roughness / metal
from concurrent.futures import ThreadPoolExecutor
POOL = ThreadPoolExecutor(4); JOBS = []
def save(name, a, q=90): im = Image.fromarray(np.asarray(a).clip(0, 255).astype('u1')); JOBS.append(POOL.submit(im.save, f'{OUT}/Textures/{name}.jpg', quality=q, subsampling=0)); TEX.append(name)
TEX = []; grey = lambda im: np.asarray(im.convert('L')).astype('f4')
def normal(x, y): a, b = x / 127.5 - 1, y / 127.5 - 1; return np.dstack([x, 255 - y, 127.5 + 127.5 * np.sqrt(np.maximum(0, 1 - a * a - b * b))])
for s, names in (('ground', GROUND), ('wall', WALL)):
    for l, n in enumerate(names):
        o = lambda k: Image.open(f'{PROJ}/src/assets/surface/{s}_{l}_{k}.webp'); save(f'T_{s.capitalize()}_{n}_BC', np.asarray(o('a').convert('RGB'))); q = grey(o('n')); w = q.shape[1]; save(f'T_{s.capitalize()}_{n}_N', normal(q[:w], q[w:2 * w])); q = grey(o('m')); save(f'T_{s.capitalize()}_{n}_ORM', np.dstack([q[2 * w:3 * w], q[:w], np.zeros((w, w))])); save(f'T_{s.capitalize()}_{n}_H', q[w:2 * w])
for i, n in enumerate(TILE):
    p = Pak('shops_m0' if i < len(TILE) // 2 else 'shops_m1') if i in (0, len(TILE) // 2) else p; c = np.asarray(p.img(f'c{i}').convert('RGBA')).astype('f4'); save(f'T_Shop_{clean(n)}_BC', c[:, :, :3]); q = np.asarray(p.img(f'n{i}').convert('RGB')).astype('f4'); w = q.shape[0]; save(f'T_Shop_{clean(n)}_N', normal(q[:, :w, 0], q[:, w:, 0])); save(f'T_Shop_{clean(n)}_ORM', np.dstack([np.full((w, w), 255), c[:, :, 3], np.zeros((w, w))]))
for f in ('shops_s0', 'shops_s1'):
    p = Pak(f)
    for k in p.i: l = int(k[1:]); im = p.img(k); c = np.asarray(im.convert('RGBA')).astype('f4'); save(f'T_ShopSheet_{l:02d}_BC', c[:, :, :3], 90); (im.mode == 'RGBA') and save(f'T_ShopSheet_{l:02d}_ORM', np.dstack([np.full(c.shape[:2], 255), c[:, :, 3], np.zeros(c.shape[:2])]), 90)
for k in (0, 1): save(f'T_Bark_{k}_BC', np.asarray(NAT.img(f'bc{k}').convert('RGB'))); q = np.asarray(NAT.img(f'bn{k}').convert('RGB')).astype('f4'); save(f'T_Bark_{k}_N', normal(q[:, :, 0], q[:, :, 1])); save(f'T_Bark_{k}_ORM', np.dstack([np.full(q.shape[:2], 255), q[:, :, 2], np.zeros(q.shape[:2])]))
for k in ('mh', 'ub1', 'ub2', 'pb', 'cam'): save(f'T_Scan_{k}_BC', np.asarray(NAT.img(f'x{k}.c').convert('RGB'))); q = np.asarray(NAT.img(f'x{k}.t').convert('RGB')).astype('f4'); save(f'T_Scan_{k}_N', np.dstack([q[:, :, 0], 255 - q[:, :, 1], q[:, :, 2]])); save(f'T_Scan_{k}_ORM', np.asarray(NAT.img(f'x{k}.o').convert('RGB')))
for n in ('signs', 'ads', 'rooms'): im = Image.open(f'{PROJ}/src/assets/{n}.webp').convert('RGB'); w, h = (2 ** round(math.log2(v)) for v in im.size); save(f'T_{n.capitalize()}', np.asarray(im.resize((w, h), Image.LANCZOS)), 92) # powers of two: Unreal makes mip maps only for these
d = (np.array(ME['pal']).clip(0, 1) ** (1 / 2.2) * 255).round().astype('u1'); Image.fromarray(d[None].repeat(4, 0)).save(f'{OUT}/Textures/T_ShopDyes.png'); PAL.save(); Image.fromarray(np.full((8, 8, 3), 255, 'u1')).save(f'{OUT}/Textures/T_White.png'); Image.fromarray(np.full((8, 8, 3), (128, 128, 255), 'u1')).save(f'{OUT}/Textures/T_FlatNormal.png'); Image.fromarray(np.full((8, 8, 3), (255, 255, 0), 'u1')).save(f'{OUT}/Textures/T_FlatORM.png')

for j in JOBS: j.result()
# ------------------------------------------------------------------ materials
def surf(base, gain=1., tint=(1, 1, 1), ro=(0., 1.), n=1., **k): return dict(master='Surface', base=base, gain=gain, tint=list(tint), rough=list(ro), normal=n, **k)
X = {}
for n in WALL: X[f'City_{n}'] = surf(f'T_Wall_{n}', 2.4, ro=(.55, .75), n=.8); X[f'Wall_{n}'] = surf(f'T_Wall_{n}', 2.4, ro=(.25, .75), n=.9)
X |= dict(City_Solid=dict(master='Surface'), City_Lamp=dict(master='Surface', glow='night'), City_Glow=dict(master='Surface', glow='always'), Wall_MetalPanel=dict(master='Surface', tint=[1, 1, 1], rough=[.34, 0]), Window=dict(master='Window'), Window_ShopPhoto=dict(master='Sign', base='T_Rooms', glow=.8))
tint = [(.078, .08, .085), (.3, .29, .275), (.25, .245, .24), (.27, .25, .225)]
for i, n in enumerate(GROUND): X[GSLOT[i]] = surf(f'T_Ground_{n}', 2.5, tint[i], (.55, .45))
X |= dict(Ground_PaintWhite=surf('T_Ground_Asphalt', 2.5, (.55, .55, .535), (.4, .4)), Ground_PaintYellow=surf('T_Ground_Asphalt', 2.5, (.6, .36, .05), (.4, .4)), Ground_Tactile=surf(None, 1, (.62, .41, .045), (.6, 0)), Ground_Kerb=surf('T_Ground_Asphalt', 2.5, (.36, .355, .345), (.55, .45)))
X |= dict(Sign_Box=dict(master='Sign', base='T_Signs', glow=2.), Sign_Poster=dict(master='Sign', base='T_Signs', glow=.8), Sign_Street=dict(master='Sign', base='T_Signs', glow=.6), Sign_Neon=dict(master='Sign', base='T_Signs', glow=5.), Tree_Leaf=dict(master='Leaf'), Tree_Bark_0=surf('T_Bark_0', .62), Tree_Bark_1=surf('T_Bark_1', 1.25), Shop_Solid=dict(master='Surface'), Shop_Glow=dict(master='Surface', glow='always'))
for s in SLOTS:
    if s.startswith('Screen_'): X[s] = dict(master='Sign', base='T_Ads', glow=4.)
    if s.startswith('City_Signal_'): X[s] = dict(master='Surface', glow='signal')
    if s.startswith('Scan_'): X[s] = surf('T_' + s)
X |= MATERIALS
for k, v in X.items():
    if v.get('base') and not v['base'].startswith(('T_Signs', 'T_Ads', 'T_Rooms')): v['maps'] = [f"{v['base']}_{m}" for m in ('BC', 'N', 'ORM') if f"{v['base']}_{m}" in TEX]
    elif v.get('base'): v['maps'] = [v['base']]
no = [s for s in SLOTS if s not in X]; assert not no, no
json.dump(dict(materials={k: X[k] for k in sorted(SLOTS)}, triangles=dict(sorted(SLOTS.items()))), open(f'{OUT}/materials.json', 'w'), indent=1); b = Mesh(); q = np.array([(x, y, z) for x in (0, 1) for y in (0, 2) for z in (0, 3)], 'f8'); I = np.array([(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]); b.add('City_Solid', q, q - (.5, 1, 1.5), q[:, :2], flat(8, (200, 200, 200)), I); glb('SM_Calibration.glb', b) # 1 x 2 x 3 m from the origin: shows how Unreal turned the axes
json.dump(MESHES, open(f'{OUT}/meshes.json', 'w'), separators=(',', ':'))
print(len(SLOTS), 'slots,', sum(SLOTS.values()), 'triangles,', len(TEX), 'textures,', round(sum(os.path.getsize(os.path.join(d, f)) for d, _, q in os.walk(OUT) for f in q) / 1e6), 'MB')
