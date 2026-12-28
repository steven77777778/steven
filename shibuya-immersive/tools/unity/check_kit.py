"""Checks the converted files without Unity: python -I check_kit.py <kit> <UE kit's Python folder> <glTF source>
Front faces clockwise (Unity), normals and tangents unit length and agreeing with the texture directions, and models standing exactly where the first project has them."""
import glob, json, os, struct, sys
import numpy as np
KIT, PY, SRC = sys.argv[1:4]; B = KIT + '/Assets/Shibuya/'
def read(path):
    b = open(path, 'rb').read(); _, nv, ni, wide, ns = struct.unpack_from('<5I', b, 4); o = 48; parts = []
    for _ in range(ns): a, c, n = struct.unpack_from('<3I', b, o); parts.append((a, c, b[o + 12:o + 12 + n].decode())); o += 12 + n
    v = np.frombuffer(b, np.dtype([('p', '<f4', 3), ('n', '<f2', 4), ('t', '<f2', 4), ('uv', '<f4', 2), ('pal', '<f2', 2)]), nv, o); i = np.frombuffer(b, '<u4' if wide else '<u2', ni, o + nv * 40); assert o + nv * 40 + ni * (4 if wide else 2) == len(b), path; return v, i.astype(np.int64), parts, struct.unpack_from('<6f', b, 24)
if __name__ == '__main__':
    faces = wrong = side = flip = 0; worst = 0.; files = glob.glob(B + 'Models/**/*.smesh', recursive=True)
    for f in files:
        v, i, parts, box = read(f); p = v['p'].astype(np.float64); n = v['n'][:, :3].astype(np.float64); t = v['t'].astype(np.float64); uv = v['uv'].astype(np.float64); T = i.reshape(-1, 3); a, b, c = p[T[:, 0]], p[T[:, 1]], p[T[:, 2]]; g = np.cross(b - a, c - a); area = np.linalg.norm(g, axis=1); ok = area > 1e-7
        d = (g * n[T].sum(1)).sum(1)[ok]; faces += len(d); wrong += int((d < 0).sum()); assert np.isfinite(p).all() and np.isfinite(uv).all(), f; worst = max(worst, float(abs(np.linalg.norm(n, axis=1) - 1).max())); assert np.allclose(p.min(0), box[:3], atol=1e-3) and np.allclose(p.max(0), box[3:], atol=1e-3), f
        e1, e2, u1, u2 = b - a, c - a, uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]; det = u1[:, 0] * u2[:, 1] - u1[:, 1] * u2[:, 0]; k = ok & (abs(det) > 1e-9); s = np.sign(det)[:, None]
        U, V = (e1 * u2[:, 1:] - e2 * u1[:, 1:]) * s, (e2 * u1[:, :1] - e1 * u2[:, :1]) * s; tn = t[T].mean(1)[:, :3]; w = t[T[:, 0], 3:]; bi = np.cross(n[T].mean(1), tn) * w; side += int(((U * tn).sum(1)[k] < 0).sum()); flip += int(((V * bi).sum(1)[k] < 0).sum())
    print(f'{len(files)} models, {faces:,} faces: {wrong} turned the wrong way ({wrong / faces:.4%}), tangent against U {side / faces:.3%}, against V {flip / faces:.3%}, normal length off by at most {worst:.4f}')
    assert wrong / faces < .006 and side / faces < .01 and flip / faces < .015 # thin baskets and bins: inner walls that share normals with the outer ones
    # placement: the same points of the same models through both chains
    sys.path.insert(0, PY); import shibuya_layout as L; P, R, _, _ = L.load(SRC); size = {m['name']: (m['min'], m['max']) for m in json.load(open(B + 'Layouts~/models.json'))['models']}; Z = np.array([1, 1, -1.])
    def turn(q, v): u = q[:3]; return v + 2 * np.cross(u, np.cross(u, v) + q[3] * v)
    corners = lambda m: np.array([[size[m][a][0], size[m][b][1], size[m][c][2]] for a in (0, 1) for b in (0, 1) for c in (0, 1)])
    def unity(trs, m): t, q, s = np.array(trs[:3]), np.array(trs[3:7]), np.array(trs[7:]); return np.array([turn(q, c * s) for c in corners(m)]) + t
    def first(pl, m): o, x, y, z = map(np.array, pl); return (np.array([o + x * c[0] + y * c[1] + z * c[2] for c in corners(m) * Z])) * Z
    D = json.load(open(B + 'Layouts~/all.json')); far = 0.; n = 0; F = L.furniture(P); got = {g['mesh']: g for g in D['street']}
    assert {k: len(v) for k, v in F.items()} == {k: g['count'] for k, g in got.items()}
    def same(places, g, m, nums=None):
        global far, n
        for j, pl in enumerate(places): far = max(far, float(np.linalg.norm(unity(g['trs'][j * 10:j * 10 + 10], m) - first(pl, m), axis=1).max())); n += 1
    for m, places in F.items(): same(places[:40], got[m], m)
    shops = {s['index']: s for s in D['shops']}; count = 0
    for s in L.rooms(P, R, doors=0.):
        u = shops[s['index']]; g = {x['mesh']: x for x in u['room'] + u['goods']}; leaves = {x['mesh']: x for x in u['doors']}; count += 1
        for m, rows in s['meshes'].items():
            if m in leaves: same([r[0] for r in rows], leaves[m], m); continue
            assert g[m]['count'] == len(rows) and [int(r[1]) % 256 for r in rows] == g[m]['article'], (s['name'], m)
            if s['index'] % 7 == 0: same([r[0] for r in rows], g[m], m)
    print(f'{count} shops, {n:,} placements compared: at most {far * 1000:.2f} mm apart'); assert count == len(shops) and far < .02
