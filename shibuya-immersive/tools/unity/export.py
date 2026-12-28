"""Turns the files of tools/ue/export.py into a Unity project folder.

    python -I export.py <SourceAssets of the Unreal kit> <folder of shibuya_layout.py> <Unity project>

Models become .smesh files (read by Editor/ShibuyaMesh.cs), every placement is computed here and written to Layouts~/*.json (Unity ignores folders ending in ~).
Space in the output: metres, Y up, left handed (Z of the glTF files is mirrored). Texture V still points down; the shader turns it."""
import json, math, os, shutil, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
SRC, LAY, OUT = (os.path.abspath(a) for a in sys.argv[1:4]); sys.path.insert(0, LAY); sys.dont_write_bytecode = True
import shibuya_layout as L
VERTEX = np.dtype([('p', '<f4', 3), ('n', '<f2', 4), ('t', '<f2', 4), ('uv', '<f4', 2), ('pal', '<f2', 2)]); assert VERTEX.itemsize == 40

def glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); d = b[28 + n:]; T = {5126: '<f4', 5125: '<u4', 5123: '<u2'}; W = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
    def arr(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = W[a['type']]; return np.frombuffer(d, T[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    for p in j['meshes'][0]['primitives']: yield j['materials'][p['material']]['name'], *(arr(p['attributes'][k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1')), arr(p['indices']).reshape(-1, 3)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)
def tangents(P, N, U, I):
    """tangent along +U; w chosen so that cross(N, T) * w points along +V (down in the picture), as the green channel of the maps expects"""
    e1, e2 = P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]; d1, d2 = U[I[:, 1]] - U[I[:, 0]], U[I[:, 2]] - U[I[:, 0]]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; s = np.where(np.abs(det) > 1e-14, 1 / np.where(det == 0, 1, det), 0)[:, None]
    tu, tv = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * s, (e2 * d1[:, :1] - e1 * d2[:, :1]) * s; area = np.linalg.norm(np.cross(e1, e2), axis=1, keepdims=True); tu, tv = unit(tu) * area, unit(tv) * area; T, B = np.zeros_like(P), np.zeros_like(P)
    for k in range(3): np.add.at(T, I[:, k], tu); np.add.at(B, I[:, k], tv)
    T -= N * (T * N).sum(1, keepdims=True); bad = np.linalg.norm(T, axis=1) < 1e-9; side = np.cross(np.where(np.abs(N[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]), N); T[bad] = side[bad]; T = unit(T); w = np.where((np.cross(N, T) * B).sum(1) < 0, -1., 1.); return np.concatenate([T, w[:, None]], 1)
def convert(job):
    name, src, dst = job; V, X, S = [], [], []; base = first = 0; F = np.array([1, 1, -1])
    for slot, p, n, u, pal, i in glb(src):
        p, n, i = p.astype('f8') * F, unit(n.astype('f8') * F), i[:, ::-1].astype('i8'); d = (np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]]) * n[i].sum(1)).sum(1)
        if (d < 0).mean() > .9: i = i[:, ::-1] # leaves come with their faces turned against the normals
        v = np.zeros(len(p), VERTEX); v['p'] = p; v['n'][:, :3] = n; v['t'] = tangents(p, n, u.astype('f8'), i); v['uv'] = u; v['pal'] = pal; V.append(v); X.append((i + base).ravel()); S.append((slot, first, i.size)); base += len(p); first += i.size
    V, X = np.concatenate(V), np.concatenate(X); lo, hi = V['p'].min(0), V['p'].max(0); wide = len(V) > 65535; os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, 'wb') as f:
        f.write(b'SMSH' + struct.pack('<5I6f', 1, len(V), len(X), int(wide), len(S), *lo, *hi))
        for slot, a, c in S: s = slot.encode(); f.write(struct.pack('<3I', a, c, len(s)) + s)
        f.write(V.tobytes()); f.write(X.astype('<u4' if wide else '<u2').tobytes())
    return name, len(V), len(X) // 3

# ------------------------------------------------------------------ placements
R4 = lambda l: [round(float(v), 5) for v in l]
def flip(v): return [v[0], v[1], -v[2]]
def trs(p):
    """(origin, x, y, z axis) of the files -> position 3, quaternion 4 (x y z w), scale 3 of Unity"""
    A = np.array([flip(p[1]), flip(p[2]), [-c for c in flip(p[3])]], 'f8').T; s = np.linalg.norm(A, axis=0); M = A / np.maximum(s, 1e-12)
    if np.linalg.det(M) < 0: s[0] = -s[0]; M[:, 0] = -M[:, 0]
    K = np.array([[M[0, 0] - M[1, 1] - M[2, 2], 0, 0, 0], [M[0, 1] + M[1, 0], M[1, 1] - M[0, 0] - M[2, 2], 0, 0], [M[0, 2] + M[2, 0], M[1, 2] + M[2, 1], M[2, 2] - M[0, 0] - M[1, 1], 0], [M[2, 1] - M[1, 2], M[0, 2] - M[2, 0], M[1, 0] - M[0, 1], M.trace()]]) / 3; q = np.linalg.eigh(K)[1][:, -1]; q = q if q[3] >= 0 else -q
    return R4([*flip(p[0]), *q, *s])
def groups(d):
    """{mesh: [(placement, article)]} -> flat lists"""
    G = [dict(mesh=m, count=len(l), trs=[v for p, _ in l for v in trs(p)], article=[int(k) for _, k in l]) for m, l in sorted(d.items())]; return G
def layout(P, R, M, F, metres, radius, shop_radius, city_radius):
    path = L.center_gai(P, metres) if metres else None; near = lambda x, z, r: path is None or L.dist(path, x, z) < r; ident = ((1, 0, 0), (0, 1, 0), (0, 0, 1)); shops = []
    for s in L.rooms(P, R, path, shop_radius, doors=0.):
        w = R['shops'][s['index']][4]; room, goods, doors = {}, {}, []
        for m, l in s['meshes'].items():
            if m.startswith('SM_room_'): room[m] = l
            elif m.startswith('SM_item_leaf_'): doors.append(dict(mesh=m, trs=[v for p, _ in l for v in trs(p)]))
            else: goods[m] = l
        # sliding doors: closed position above; each leaf moves outwards by 0.92 of the half opening
        d = R['rooms'][R['shops'][s['index']][5]]['door']; dx, dz = R['shops'][s['index']][2:4]
        shops.append(dict(index=s['index'], name=s['name'], at=R4(flip(s['at'])), into=R4(flip(s['into'])), width=round(5 * w, 3), depth=s['depth'], room=groups(room), goods=groups(goods), doors=doors, slide=R4([dx * d[1] * .92, 0, -dz * d[1] * .92]) if d else [], entry=R4(flip((s['at'][0] + d[0] * dx, s['at'][1], s['at'][2] + d[0] * dz))) if d else [], lights=[dict(at=R4(flip(q['at'])), along=R4(flip(q['x'])), size=R4(q['size']), color=R4(q['color']), lumens=round(q['lumens'])) for q in s['lights']], staff=[dict(role=str(q['role']), at=R4(flip(q['at'])), yaw=round(-q['yaw'] % 360, 2)) for q in s['staff']]))
    street = L.furniture(P, path, radius); lamps = [R4([x, y - .3, -z]) for x, y, z, *_, k in P['lights'] if k == 3 and near(x, z, 60 if path else 0)]
    route = path or L.center_gai(P); a, b = route[0], route[2]
    return dict(city=[dict(mesh=n, at=R4(flip(o))) for n, o in P['city'].items() if n in ('SM_City_ground', 'SM_City_screen') or near(o[0], o[2], city_radius)], street=groups({k: [(q, 0) for q in l] for k, l in street.items()}), shops=shops, lamps=[v for l in lamps for v in l], path=[v for x, z in route for v in R4([x, 0, -z])], sun=R4(flip(L.SUN)), start=R4([a[0], 1.2, -a[1]]), facing=R4([b[0] - a[0], 0, a[1] - b[1]]))
def materials(M):
    out = []
    for slot, q in M['materials'].items():
        maps = {n.rsplit('_', 1)[-1] if n.rsplit('_', 1)[-1] in ('BC', 'N', 'ORM') else 'BC': n for n in q.get('maps', [])}; m = q['master']; g = q.get('glow') or 0; r = q.get('rough', .8 if m == 'Variant' else [0, 1]); t = [v * q.get('gain', 1.) for v in q.get('tint', (1, 1, 1))]
        out.append(dict(slot=slot, master=m, bc=maps.get('BC', ''), normal=maps.get('N', ''), orm=maps.get('ORM', ''), tint=R4(q.get('color') or t), opacity=q.get('opacity', 1), rough=R4(r if isinstance(r, list) else [r, 0]), bump=q.get('normal', 1), dye=q.get('dye', 0), sheet=R4(q['sheet'] if isinstance(q.get('sheet'), list) else [0, 0, 1, 1, 1, 0]), glow=0 if isinstance(g, str) else g, glowKind=g if isinstance(g, str) else ('screen' if slot.startswith('Screen_') else 'photo' if slot == 'Window_ShopPhoto' else 'sign') if m == 'Sign' else 'window' if m == 'Window' else ''))
    return out
def main():
    P, R, M, F = L.load(SRC); A = os.path.join(OUT, 'Assets', 'Shibuya'); jobs = [(n, os.path.join(SRC, q['file']), os.path.join(A, 'Models', os.path.dirname(q['file']) or 'Test', n + '.smesh')) for n, q in F.items()]
    with ProcessPoolExecutor(4) as ex: done = list(ex.map(convert, jobs, chunksize=8))
    print(f'{len(done)} models, {sum(d[1] for d in done):,} vertices, {sum(d[2] for d in done):,} triangles'); assert all(F[n]['triangles'] == t for n, _, t in done)
    os.makedirs(os.path.join(A, 'Textures'), exist_ok=True)
    for f in os.listdir(os.path.join(SRC, 'Textures')): shutil.copyfile(os.path.join(SRC, 'Textures', f), os.path.join(A, 'Textures', f))
    os.makedirs(os.path.join(A, 'Layouts~'), exist_ok=True); dump = lambda n, d: json.dump(d, open(os.path.join(A, 'Layouts~', n + '.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    dump('materials', dict(materials=materials(M))); dump('models', dict(models=[dict(name=n, min=R4([*q['min'][:2], -q['max'][2]]), max=R4([*q['max'][:2], -q['min'][2]]), triangles=q['triangles'], slots=q['slots']) for n, q in F.items()]))
    for name, area in dict(center=(100., 45., 20., 140.), all=(None, 1e9, 1e9, 1e9)).items():
        l = layout(P, R, M, F, *area); dump(name, l); print(f"{name}: {len(l['city'])} pieces of city, {len(l['shops'])} shops, {sum(g['count'] for s in l['shops'] for g in s['goods']):,} articles, {len(l['lamps']) // 3} street lamps, {os.path.getsize(os.path.join(A, 'Layouts~', name + '.json')) / 1e6:.1f} MB")
if __name__ == '__main__': main()
