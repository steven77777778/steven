"""A commuter train for the viaduct beside the crossing: python -I train.py <Assets/Shibuya/Cars>
Four kinds of car (front, middle, middle with pantograph, tail) in two levels of detail, in the format of the cars (see people.py), and their picture. With the people beside it (Assets/Shibuya/People) passengers sit and stand in it.
Unity space: x to the right, y up from the top of the rails, z ahead. A steel body with doors that recede, real windows with a lit saloon behind them, bogies and roof gear."""
import json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1]; FONT = next(f for f in ('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf', 'C:/Windows/Fonts/YuGothB.ttc', 'C:/Windows/Fonts/msgothic.ttc') if os.path.exists(f))
# the table of Shaders/ShibuyaCar.hlsl; the last six are for the train
NAMES = 'paint pblack black rubber frit gap under liner chrome mirror alloy alloyd tyre disc caliper lampblk redin head clearfog drl indic tail brake reverse tailr white plate carpet dash seat seat2 navi gauge led tsign sign deco livery dest busname alu bus busred busfloor busseat yellow cablight steel green saloon moquette iron rider'.split()
VERTEX = np.dtype([('p', '<f4', 3), ('n', '<f2', 4), ('t', '<f2', 4), ('uv', '<f4', 2), ('pal', '<f2', 2)])
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
S = 1024 # picture; regions in pixels
RIDERS = (768, 160) # ten bodies of 128 pixels, two in a row; their heads of 64 pixels from (256, 640) on, eight in a row, the colour of the hair below
DOTS, FACE, SIDE, FRONT, AD = (0, 0, 256, 768), (256, 0, 768, 640), (0, 832, 512, 928), (512, 832, 1024, 928), (768, 0, 1024, 144)

class Body:
    def __init__(s): s.P, s.N, s.U, s.M, s.T = [], [], [], [], {'Car': [], 'Glass': []}; s.k = 0
    def add(s, p, n, tri, mat, ao=1., uv=None, slot='Car'):
        p = np.asarray(p, 'f8'); n = unit(np.broadcast_to(np.asarray(n, 'f8'), p.shape)); t = np.asarray(tri).reshape(-1, 3); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); q = np.linalg.norm(f, axis=1) > 1e-9; t, f = t[q], f[q]
        t = np.where(((f * n[t].sum(1)).sum(1) < 0)[:, None], t[:, ::-1], t); s.P.append(p); s.N.append(n); s.U.append(np.zeros((len(p), 2)) if uv is None else np.asarray(uv, 'f8')); s.M.append(np.c_[np.full(len(p), NAMES.index(mat)), np.broadcast_to(ao, len(p))]); s.T[slot].append(t + s.k); s.k += len(p)
    def quad(s, a, b, c, d, mat, ao=1., uv=None, n=None, slot='Car'): p = np.array([a, b, c, d], 'f8'); s.add(p, np.cross(p[1] - p[0], p[2] - p[0]) if n is None else n, [0, 1, 2, 0, 2, 3], mat, ao, uv, slot)
    def box(s, lo, hi, mat, ao=1., skip=''):
        lo, hi = np.array(lo, 'f8'), np.array(hi, 'f8')
        for a in range(3):
            for g, e in ((-1, lo), (1, hi)):
                if 'xyz'[a] + '-+'[g > 0] in skip: continue
                n = np.zeros(3); n[a] = g; b, c = (a + 1) % 3, (a + 2) % 3; q = np.tile(e, (4, 1)); q[:, b] = [lo[b], hi[b], hi[b], lo[b]]; q[:, c] = [lo[c], lo[c], hi[c], hi[c]]; s.add(q, n, [0, 1, 2, 0, 2, 3], mat, ao)
    def tube(s, path, r, mat, ao=1., k=8, cap=True):
        path = np.array(path, 'f8'); d = unit(np.gradient(path, axis=0)); u = unit(np.cross(d, np.where(np.abs(d[:, 1:2]) < .9, [[0., 1, 0]], [[1., 0, 0]]))); w = np.cross(d, u); a = np.arange(k) * 2 * np.pi / k; ring = np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None]; p = path[:, None] + ring * np.broadcast_to(r, len(path))[:, None, None]; m = len(path); t = []
        for i in range(m - 1):
            for j in range(k): x, y = i * k + j, i * k + (j + 1) % k; t += [x, y, y + k, x, y + k, x + k]
        s.add(p.reshape(-1, 3), ring.reshape(-1, 3), t, mat, ao)
        if cap:
            for e, g in ((0, -1), (m - 1, 1)): s.add(p[e], d[e] * g, [c for j in range(1, k - 1) for c in (0, j, j + 1)], mat, ao)
    def save(s, name):
        P, N, U, M = (np.concatenate(x) for x in (s.P, s.N, s.U, s.M)); parts = [(k, np.concatenate(t)) for k, t in s.T.items() if t]; I = np.concatenate([t for _, t in parts]).ravel(); v = np.zeros(len(P), VERTEX); v['p'] = P; v['n'][:, :3] = N; v['t'] = np.c_[unit(np.cross(np.where(np.abs(N[:, 1:2]) < .9, [[0., 1, 0]], [[1., 0, 0]]), N)), np.ones(len(N))]; v['uv'] = U; v['pal'] = M; wide = len(v) > 65535
        with open(os.path.join(OUT, name + '.smesh'), 'wb') as f:
            f.write(b'SMSH' + struct.pack('<5I6f', 1, len(v), len(I), int(wide), len(parts), *P.min(0), *P.max(0))); at = 0
            for k, t in parts: b = k.encode(); f.write(struct.pack('<3I', at, t.size, len(b)) + b); at += t.size
            f.write(v.tobytes()); f.write(I.astype('<u4' if wide else '<u2').tobytes())
        print(f'{name}: {len(I) // 3:,} triangles, {" ".join(k for k, _ in parts)}')

# ------------------------------------------------------------------ the shape
L, FLOOR, TOP = 9.72, 1.13, 3.0 # half length, floor, top of the doors
SEC = np.array([(1.36, .98), (1.445, 1.2), (1.475, 1.5), (1.475, 2.5), (1.455, 2.85), (1.42, 3.1), (1.35, 3.27), (1.2, 3.41), (.95, 3.51), (.55, 3.58), (0, 3.6)]) # half of the section, from the sill to the ridge
g = np.gradient(SEC, axis=0); NOR = unit(np.c_[g[:, 1], -g[:, 0]])
X = lambda y: np.interp(y, SEC[:8, 1], SEC[:8, 0]); NX = lambda y: np.interp(y, SEC[:8, 1], NOR[:8, 0]); NY = lambda y: np.interp(y, SEC[:8, 1], NOR[:8, 1])
DOORS = (-7.23, -2.41, 2.41, 7.23); HALF = .65
def cut(lo, hi, breaks): return [lo] + sorted(b for b in set(breaks) if lo + 1e-6 < b < hi - 1e-6) + [hi]
def rounded(z0, z1, y0, y1, r, k=5):
    out = []
    for cz, cy, a0 in ((z1 - r, y1 - r, 0), (z0 + r, y1 - r, 1), (z0 + r, y0 + r, 2), (z1 - r, y0 + r, 3)): out += [(cz + r * np.cos(a), cy + r * np.sin(a)) for a in np.linspace(a0 * np.pi / 2, (a0 + 1) * np.pi / 2, k)]
    return np.array(out)
def wall(b, side, z0, z1, y0, y1, holes, mat, deep=0., ao=1., inner=False, uvs=None, k=5):
    """a piece of the side, deep metres inside the outer skin, with rounded holes (z0, z1, y0, y1, r)"""
    f = -1 if inner else 1; at = lambda z, y: np.c_[side * (X(y) - deep), y, z]; no = lambda y: np.c_[f * side * NX(y), f * NY(y), np.zeros_like(y)]; uv = lambda z, y: None if uvs is None else uvs(z, y)
    def put(z, y, tri): z, y = np.array(z, 'f8'), np.array(y, 'f8'); b.add(at(z, y), no(y), tri, mat, ao, uv(z, y))
    zs = cut(z0, z1, [h[i] for h in holes for i in (0, 1)]); ys = cut(y0, y1, [h[i] for h in holes for i in (2, 3)] + list(SEC[:7, 1]))
    for a, c in zip(zs, zs[1:]):
        for d, e in zip(ys, ys[1:]):
            m, n = (a + c) / 2, (d + e) / 2
            if not any(h[0] < m < h[1] and h[2] < n < h[3] for h in holes): put([a, c, c, a], [d, d, e, e], [0, 1, 2, 0, 2, 3])
    for h in holes:
        if h[4] <= 0: continue
        q = rounded(*h, k)
        for c, (cz, cy) in enumerate(((h[1], h[3]), (h[0], h[3]), (h[0], h[2]), (h[1], h[2]))): r = q[c * k:c * k + k]; put([cz, *r[:, 0]], [cy, *r[:, 1]], [v for j in range(1, k) for v in (0, j, j + 1)])
def pane(b, side, h, deep, rim, mat='rubber', k=5, glass=True):
    """rim of a hole and the glass in it"""
    q = rounded(*h, k) if h[4] > 0 else np.array([(h[1], h[3]), (h[0], h[3]), (h[0], h[2]), (h[1], h[2])]); m = len(q); z, y = q.T; c = np.array([(h[0] + h[1]) / 2, (h[2] + h[3]) / 2]); a, e = np.c_[side * (X(y) - deep), y, z], np.c_[side * (X(y) - deep - rim), y, z]; n = np.c_[np.zeros(m), c[1] - y, c[0] - z]; n /= [1, h[3] - h[2], h[1] - h[0]]
    t = [v for i in range(m) for j in [(i + 1) % m] for v in (i, j, j + m, i, j + m, i + m)]; b.add(np.r_[a, e], np.r_[n, n], t, mat, .8)
    if glass: g = np.c_[side * (X(y) - deep - rim * .6), y, z]; b.add(g, [side, 0, 0], [v for i in range(1, m - 1) for v in (0, i, i + 1)], 'pblack', 1., None, 'Glass')
def region(r, u, v): return np.c_[(r[0] + (r[2] - r[0]) * np.asarray(u)) / S, (r[1] + (r[3] - r[1]) * np.asarray(v)) / S]

def car(kind, fine):
    b = Body(); end = kind in ('front', 'tail'); k = 5 if fine else 2; bays = []
    for side in (1, -1):
        for a, c in zip(DOORS, DOORS[1:]): m = (a + c) / 2; bays.append((side, m - 1.27, m + 1.27))
        bays.append((side, -9.25, -8.3))
        if not end: bays.append((side, 8.3, 9.25))
        win = [(a, c, 1.98, 2.86, .1) for s, a, c in bays if s == side]; doors = [(d - HALF, d + HALF, FLOOR, TOP, 0) for d in DOORS]; cab = [(8.42, 9.04, FLOOR, 2.95, .06)] if end else []
        far = 9.35 if end else L; wall(b, side, -L, far, SEC[0, 1], SEC[6, 1], win + doors + cab, 'steel', k=k)
        for h in win:
            pane(b, side, h, 0, .07, k=k)
            if h[1] - h[0] > 2: b.box((side * (X(2.4) - .055) - .012, 1.99, (h[0] + h[1]) / 2 - .02), (side * (X(2.4) - .055) + .012, 2.85, (h[0] + h[1]) / 2 + .02), 'rubber')
        for h in cab:
            pane(b, side, h, 0, .05, 'gap', k=k, glass=False); w = (8.52, 8.94, 1.95, 2.8, .05); wall(b, side, h[0], h[1], h[2], h[3], [w], 'steel', .05, k=k); pane(b, side, w, .05, .03, k=k)
        for h in doors:
            pane(b, side, h, 0, .06, 'gap', glass=False)
            for z0, z1 in ((h[0], (h[0] + h[1]) / 2 - .008), ((h[0] + h[1]) / 2 + .008, h[1])):
                w = (z0 + .11, z1 - .11, 1.95, 2.8, .05); wall(b, side, z0, z1, h[2], h[3], [w], 'steel', .045, k=k); pane(b, side, w, .045, .03, k=k); wall(b, side, z0, z1, h[2], h[3], [w], 'livery', .043, k=k, uvs=lambda z, y, h=h: region(DOTS, (z - h[0]) / (2 * HALF), 1 - (y - FLOOR) / (TOP - FLOOR)))
            wall(b, side, (h[0] + h[1]) / 2 - .02, (h[0] + h[1]) / 2 + .02, h[2], h[3], [], 'rubber', .05)
            if fine: b.box((side * X(3.05) - .02, 3.03, h[0] + .1), (side * X(3.05) + .025, 3.06, h[1] - .1), 'alu') # drip rail
        for z in (-4.82, 4.82): # where to
            wall(b, side, z - .56, z + .56, 2.93, 3.09, [], 'pblack', -.004); wall(b, side, z - .53, z + .53, 2.945, 3.075, [], 'led', -.007, uvs=lambda z_, y, z=z: region(SIDE, (z_ - z) / 1.06 * side + .5, 1 - (y - 2.945) / .13))
        for z in DOORS: b.box((side * (X(3.12) + .0) - .02, 3.1, z - .05), (side * X(3.12) + .03, 3.17, z + .05), 'redin') # lamp of open doors
        # roof
        r = SEC[6:]; n = NOR[6:]; m = len(r); z = np.array([-L, far]); p = np.array([[side * x, y, q] for q in z for x, y in r]); nn = np.array([[side * a, c, 0] for _ in z for a, c in n]); b.add(p, nn, [v for i in range(m - 1) for v in (i, i + 1, i + 1 + m, i, i + 1 + m, i + m)], 'alu')
        b.quad((side * SEC[0, 0], SEC[0, 1], -L), (side * SEC[0, 0], SEC[0, 1], far), (0, SEC[0, 1], far), (0, SEC[0, 1], -L), 'under', .3, n=(0, -1, 0))
        # equipment below the floor
        rng = np.random.default_rng(len(kind) + (side > 0)); q = -4.7
        while q < 4.4: w = rng.uniform(.7, 1.9); h = rng.uniform(.42, .62); b.box((min(side * .3, side * 1.3), .95 - h, q), (max(side * .3, side * 1.3), .98, min(q + w, 4.7)), 'iron', .55, 'y+'); q += w + rng.uniform(.08, .3)
        for c in (-6.9, 6.9): # bogies
            b.box((side * 1.0 - .07, .42, c - .95), (side * 1.0 + .07, .62, c + .95), 'iron', .5); b.box((side * 1.0 - .11, .3, c - .32), (side * 1.0 + .11, .72, c + .32), 'iron', .5)
            if fine: b.tube([(side * 1.0, .7, c), (side * 1.0, .96, c)], .25, 'rubber', .35, 14)
            for a in (-1.05, 1.05): b.box((side * .99 - .1, .28, c + a - .17), (side * .99 + .1, .56, c + a + .17), 'iron', .5); b.tube([(side * .6, .43, c + a), (side * .74, .43, c + a)], .43, 'disc', .4, 28 if fine else 14)
    for c in (-6.9, 6.9):
        for a in (-1.05, 1.05): b.tube([(-.6, .43, c + a), (.6, .43, c + a)], .08, 'iron', .3, 8)
    ring = np.r_[SEC * [1, 1], SEC[::-1][1:] * [-1, 1]]
    def lid(z, sign, mat, ao=1.): p = np.c_[ring[:, 0], ring[:, 1], np.full(len(ring), z)]; b.add(np.r_[p, [[0, 2.2, z]]], [0, 0, sign], [v for i in range(len(ring)) for v in (i, (i + 1) % len(ring), len(ring))], mat, ao)
    lid(-L, -1, 'steel', .7); b.box((-.62, 1.05, -10.02), (.62, 3.08, -L), 'rubber', .5, 'z+') # gangway
    if not end: lid(L, 1, 'steel', .7); b.box((-.62, 1.05, L), (.62, 3.08, 10.02), 'rubber', .5, 'z-')
    if end: # the face: a flat square with rounded edges, black glass in a frame of green dots
        n2 = np.r_[NOR, NOR[::-1][1:] * [-1, 1]]; mid = np.array([0, 2.25]); steps = [(9.35, 0, 0.), (9.5, .012, .25), (9.6, .04, .6), (9.66, .085, .92), (9.68, .13, 1.)] if fine else [(9.35, 0, 0.), (9.68, .1, .8)]; rows = []; m = len(ring)
        for z, inset, turn in steps: rows.append((np.c_[ring - n2 * inset, np.full(m, z)], unit(np.c_[n2 * (1 - turn), np.full(m, turn + 1e-3)])))
        b.add(np.concatenate([p for p, _ in rows]), np.concatenate([n for _, n in rows]), [v for r in range(len(rows) - 1) for i in range(m - 1) for v in (r * m + i, r * m + i + 1, (r + 1) * m + i + 1, r * m + i, (r + 1) * m + i + 1, (r + 1) * m + i)], 'steel')
        p = rows[-1][0]; tri = [v for i in range(m) for v in (i, (i + 1) % m, m)]; face = lambda x, y: region(FACE, x / 2.9 + .5, 1 - (y - .95) / 2.68); q = np.r_[p, [[0, 2.2, 9.68]]]; b.add(q, [0, 0, 1], tri, 'steel'); b.add(q + [0, 0, .002], [0, 0, 1], tri, 'livery', 1., face(-q[:, 0], q[:, 1]))
        def sheet(x0, x1, y0, y1, r, z, mat, uv=None, slot='Car', ao=1.): o = rounded(x0, x1, y0, y1, r, 7) if r else np.array([(x1, y1), (x0, y1), (x0, y0), (x1, y0)]); b.add(np.c_[o, np.full(len(o), z)], [0, 0, 1], [v for i in range(1, len(o) - 1) for v in (0, i, i + 1)], mat, ao, None if uv is None else region(uv, 1 - (o[:, 0] - x0) / (x1 - x0), 1 - (o[:, 1] - y0) / (y1 - y0)), slot)
        sheet(-1.2, 1.2, 1.62, 3.4, .16, 9.69, 'pblack'); sheet(-.95, .95, 2.98, 3.24, 0, 9.695, 'led', FRONT); lamp = 'head' if kind == 'front' else 'tail'
        for x in (-1, 1):
            for j in range(3): c = x * (.78 + j * .11); sheet(c - .043, c + .043, 2.74, 2.83, .03, 9.697, lamp)
            b.tube([(x * .1, 1.72, 9.71), (x * .52, 1.98, 9.72), (x * .56, 2.55, 9.715)], .012, 'black', 1., 6)
        b.box((-1.3, .28, 9.2), (1.3, .98, 9.55), 'alu', .8); b.box((-.17, .72, 9.5), (.17, 1.0, 10.0), 'iron', .6)
    # roof gear
    b.box((-.95, 3.5, -2.3), (.95, 3.86, 2.3), 'alu', 1., 'y-')
    if fine:
        for z in np.linspace(-1.9, 1.9, 4): b.tube([(0, 3.86, z), (0, 3.875, z)], .36, 'black', .8, 20)
        for z in (-8.6, -5.4, 5.4, 8.3): b.box((-.3, 3.56, z - .35), (.3, 3.68, z + .35), 'alu')
    if kind == 'power':
        for x in (-.5, .5): b.tube([(x, 3.62, 6.1), (x, 3.62, 7.7)], .03, 'iron')
        for x in (-.45, .45):
            b.tube([(x * .8, 3.7, 6.3), (x * .7, 4.3, 7.5)], .028, 'iron', 1., 6); b.tube([(x * .7, 4.3, 7.5), (x * .45, 4.98, 6.6)], .02, 'iron', 1., 6)
        b.box((-.95, 4.97, 6.45), (.95, 5.02, 6.75), 'iron')
        for x in (-.55, .55):
            for z in (6.15, 7.65): b.tube([(x, 3.55, z), (x, 3.68, z)], .05, 'white', 1., 8)
    # the saloon behind the windows
    e = 8.2 if end else 9.55; lo = -9.55; b.quad((-1.36, FLOOR, lo), (1.36, FLOOR, lo), (1.36, FLOOR, e), (-1.36, FLOOR, e), 'busfloor', .6, n=(0, 1, 0)); b.quad((-1.3, 3.33, lo), (1.3, 3.33, lo), (1.3, 3.33, e), (-1.3, 3.33, e), 'saloon', .8, n=(0, -1, 0))
    for z, s in ((lo, 1), (e, -1)): b.quad((-1.4, FLOOR, z), (1.4, FLOOR, z), (1.4, 3.34, z), (-1.4, 3.34, z), 'saloon', .7, n=(0, 0, s)); b.quad((-.45, FLOOR + .01, z + s * .01), (.45, FLOOR + .01, z + s * .01), (.45, 3.0, z + s * .01), (-.45, 3.0, z + s * .01), 'alu', .7, n=(0, 0, s))
    for x in (-.62, .62): b.box((x - .09, 3.3, lo + .2), (x + .09, 3.33, e - .2), 'cablight', 1., 'y+')
    for side in (1, -1):
        holes = [(a, c, 1.98, 2.86, .1) for s, a, c in bays if s == side] + [(d - HALF, d + HALF, FLOOR, TOP, 0) for d in DOORS if d < e]; wall(b, side, lo, e, FLOOR, 3.33, holes, 'saloon', .085, .75, True, k=2)
        for d in DOORS:
            for z0, z1 in ((d - HALF, d), (d, d + HALF)): wall(b, side, z0, z1, FLOOR, TOP, [(z0 + .11, z1 - .11, 1.95, 2.8, 0)], 'alu', .08, .7, True)
        if not fine: continue
        for s, z0, z1 in bays:
            if s != side or z0 > e: continue
            a, c = (z0 - .2, z1 + .2) if z1 - z0 > 2 else (max(lo, z0 - .25), min(e, z1 + .12)); p, q = side * .84, side * 1.36; lo_, hi_ = min(p, q), max(p, q); b.box((lo_, 1.4, a), (hi_, 1.58, c), 'moquette', .7); p2 = side * 1.24; b.box((min(p2, q), 1.55, a), (max(p2, q), 1.97, c), 'moquette', .7)
            for w in (a, c): b.box((min(side * .86, q), 1.5, w - .015), (max(side * .86, q), 2.35, w + .015), 'saloon', .8); b.tube([(side * .84, 1.45, w), (side * .84, 3.3, w)], .017, 'chrome', 1., 8, False)
            b.tube([(side * 1.05, 2.98, a), (side * 1.05, 2.98, c)], .014, 'chrome', 1., 6); b.tube([(side * 1.28, 2.95, a), (side * 1.28, 2.95, c)], .014, 'chrome', 1., 6); b.tube([(side * .72, 3.02, a), (side * .72, 3.02, c)], .013, 'chrome', 1., 6)
            for z in np.arange(a + .25, c - .1, .3): b.box((side * .72 - .012, 2.72, z - .004), (side * .72 + .012, 3.02, z + .004), 'black'); t = np.linspace(0, 2 * np.pi, 9); b.tube(np.c_[np.full(9, side * .72), 2.65 + .075 * np.cos(t), z + .075 * np.sin(t)], .011, 'green', 1., 5, False)
        for d in DOORS: b.quad(*[(side * 1.3, y, d + z) for z, y in ((-.42, 3.05), (.42, 3.05), (.42, 3.28), (-.42, 3.28))], 'navi', 1., region(AD, [0 if side > 0 else 1, 1 if side > 0 else 0, 1 if side > 0 else 0, 0 if side > 0 else 1], [1, 1, 0, 0]), (-side, 0, 0))
    riders(b, kind, fine, bays, e); b.save(f'train_{kind}{0 if fine else 1}')

FOLK = os.path.join(os.path.dirname(os.path.abspath(OUT)), 'People'); FACES = 'f01a f05a f08b m01a m04a m06b m09a f03b m03b f10a m07a f07a'.split()
class Rider:
    """one person in the lowest or the second lowest detail, bent by a captured pose"""
    cast = pose = None; known = {}
    def __init__(s, face, slot, level):
        b = open(os.path.join(FOLK, face + '.sman'), 'rb').read(); at = 12
        for l in range(level + 1): nv, x, y, z = struct.unpack('<4I', b[at:at + 16]); at += 16; here = at; at += nv * 40 + 4 * (x + y + z)
        take = lambda k, n, o: np.frombuffer(b, k, n, here + o * nv); s.p, s.n, s.uv = take('<f4', nv * 3, 0).reshape(-1, 3), take('<f4', nv * 3, 12).reshape(-1, 3), take('<f4', nv * 2, 24).reshape(-1, 2).astype('f8')
        s.b, s.w = take('u1', nv * 4, 32).reshape(-1, 4), take('u1', nv * 4, 36).reshape(-1, 4) / 255.; s.i = np.frombuffer(b, '<i4', x + y + z, here + 40 * nv); s.cut = (x, x + y); s.slot = slot; s.female = face[0] == 'f'
    def place(s, body, kind, share, root, yaw, seated=None):
        """seated: the hips come to this x, the height of the bench"""
        clips = [c for c in Rider.cast['clips'] if c['kind'] == kind and c['female'] == s.female] or [c for c in Rider.cast['clips'] if c['kind'] == 'idle' and c['female'] == s.female]; c = clips[int(share * 97) % len(clips)] if kind != 'sit' else clips[-1]
        k = Rider.pose[(c['start'] + int(share * (c['count'] - 1))) * 52:][:52].astype('f8'); q = unit(k[:, :4] / 32767.); m = k[:, 4:] * 3 / 32767.
        def turn(v): a, w = q[s.b][..., :3], q[s.b][..., 3:]; v = np.broadcast_to(v[:, None], a.shape); h = 2 * np.cross(a, v); return v + w * h + np.cross(a, h)
        p = ((turn(s.p) + m[s.b]) * s.w[..., None]).sum(1); n = (turn(s.n) * s.w[..., None]).sum(1); p[:, 1] -= p[:, 1].min(); hips = p[s.b[:, 0] == 0].mean(0) if (s.b[:, 0] == 0).any() else np.zeros(3); p[:, [0, 2]] -= hips[[0, 2]]
        a = np.radians(yaw); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); p, n = p @ R.T + root, n @ R.T
        j = s.slot; f = np.clip(s.uv, .01, .99); f[:, 1] = 1 - f[:, 1]; at = (0, *s.cut, len(s.i)) # some corners belong to the face and to the hair: every part gets its own
        for part, uv in enumerate(((np.array(RIDERS) + [j % 2 * 128, j // 2 * 128] + f * 128) / S, (np.array((256, 640)) + [j % 8 * 64, j // 8 * 64] + f * 64) / S, np.broadcast_to(np.array((280 + j * 40, 792)) / S, f.shape))):
            u, i = np.unique(s.i[at[part]:at[part + 1]], return_inverse=True)
            if len(u): body.add(p[u], n[u], i.reshape(-1, 3), 'rider', 1., uv[u])
def riders(b, kind, fine, bays, e):
    if not Rider.cast: return
    rng = np.random.default_rng({'front': 3, 'middle': 5, 'power': 8, 'tail': 13}[kind]); level = 3 if fine else 4; who = lambda: Rider.known.setdefault((i := int(rng.integers(10)), level), Rider(FACES[i], i, level))
    for s, z0, z1 in bays: # benches: every other seat or so, facing the aisle
        if z0 > e: continue
        a, c = (z0 - .1, z1 + .1) if z1 - z0 > 2 else (z0, min(e - .1, z1)); n = max(1, int((c - a) / .46))
        for j in range(n):
            if rng.random() < .62: who().place(b, 'sit', rng.random(), np.array([s * 1.02, FLOOR, a + (j + .5) * (c - a) / n]), -90 * s + rng.uniform(-6, 6))
    for d in DOORS: # beside the doors and in the aisle, some with a telephone
        if d > e - .5: continue
        for x in (-1, 1):
            if rng.random() < .6: who().place(b, 'text' if rng.random() < .6 else 'idle', rng.random(), np.array([x * rng.uniform(.75, .95), FLOOR, d + rng.uniform(-.5, .5)]), rng.choice([90, -90, 0, 180]) + rng.uniform(-20, 20))
        if rng.random() < .8: x = rng.choice([-1, 1]); who().place(b, 'text' if rng.random() < .5 else 'idle', rng.random(), np.array([x * .42, FLOOR, d + rng.uniform(.9, 2.6)]), 90 * x + rng.uniform(-15, 15))

def picture():
    im = Image.new('RGBA', (S, S), (118, 178, 72, 0)); d = ImageDraw.Draw(im); G = (118, 178, 72, 255); f = lambda s: ImageFont.truetype(FONT, s)
    def dots(r, size, grow):
        x0, y0, x1, y1 = r
        for j in range((y1 - y0) // size):
            for i in range((x1 - x0) // size):
                g = grow((i + .5) * size / (x1 - x0), (j + .5) * size / (y1 - y0)); w = size * min(1., g)
                if g > .12: cx, cy = x0 + (i + .5) * size, y0 + (j + .5) * size; d.rectangle((cx - w / 2, cy - w / 2, cx + w / 2 - 1, cy + w / 2 - 1), fill=G)
    dots(DOTS, 16, lambda u, v: .12 + 1.05 * v ** .8); dots(FACE, 16, lambda u, v: 1.15 - 1.25 * v + .5 * abs(u - .5)); d.rectangle((SIDE[0], SIDE[1], SIDE[2] - 1, SIDE[3] - 1), fill=(0, 0, 0, 255)); d.rectangle((FRONT[0], FRONT[1], FRONT[2] - 1, FRONT[3] - 1), fill=(0, 0, 0, 255))
    d.rectangle((SIDE[0] + 8, SIDE[1] + 14, SIDE[0] + 150, SIDE[3] - 14), fill=G); d.text((SIDE[0] + 79, SIDE[1] + 48), '山手線', font=f(42), fill=(255, 255, 255, 255), anchor='mm'); d.text((SIDE[0] + 330, SIDE[1] + 34), '渋谷・新宿方面', font=f(44), fill=(255, 196, 90, 255), anchor='mm'); d.text((SIDE[0] + 330, SIDE[1] + 74), 'for Shibuya and Shinjuku', font=f(22), fill=(255, 255, 255, 255), anchor='mm')
    d.text((FRONT[0] + 256, FRONT[1] + 48), '山 手 線', font=f(76), fill=(255, 255, 255, 255), anchor='mm'); x, y, w, h = *AD[:2], AD[2] - AD[0], AD[3] - AD[1]; d.rectangle((x, y, x + w - 1, y + h - 1), fill=(236, 240, 244, 255)); d.rectangle((x, y, x + w - 1, y + 34), fill=G); d.text((x + 128, y + 17), '次は 渋谷', font=f(26), fill=(255, 255, 255, 255), anchor='mm'); d.line((x + 20, y + 84, x + w - 20, y + 84), fill=G, width=10)
    for i in range(6): c = x + 30 + i * 39; d.ellipse((c - 9, y + 75, c + 9, y + 93), fill=(255, 255, 255, 255), outline=(60, 60, 60, 255), width=2)
    for j, face in enumerate(FACES[:10] if Rider.cast else []): # clothes and faces, small
        for file, at, n in ((face[:3] + '_B_BC', (RIDERS[0] + j % 2 * 128, RIDERS[1] + j // 2 * 128), 128), (face + '_H_BC', (256 + j % 8 * 64, 640 + j // 8 * 64), 64)): im.paste(Image.open(os.path.join(FOLK, 'Textures', file + '.png')).convert('RGB').resize((n, n), Image.BOX).convert('RGBA'), at)
        h = next(c['hair'] for c in Rider.cast['chars'] if c['id'] == face[:3]); d.rectangle((264 + j * 40, 776, 296 + j * 40, 808), fill=(*[int(255 * min(1, v * 2.2) ** (1 / 2.2)) for v in h[:3]], 255))
    a = np.asarray(im).copy(); a[S - 64:, :, :] = (118, 178, 72, 0); Image.fromarray(a).save(os.path.join(OUT, 'train.png'))
def track(step=1.):
    """the left track, from OpenStreetMap by way of the web version: centripetal Catmull-Rom through these points, x and z of Unity every metre"""
    T = np.array([(62, 120), (59.7, 60), (58.5, 41.9), (56.6, 20.2), (54.9, -11.2), (56, -37.7), (58.7, -71.1), (62, -110.8), (68.1, -196), (74, -290), (80, -420)], 'f8') * [1, -1]; q = np.r_[[2 * T[0] - T[1]], T, [2 * T[-1] - T[-2]]]; out = []
    for a, b, c, e in zip(q, q[1:], q[2:], q[3:]): t0, t1, t2 = (np.linalg.norm(y - x) ** .5 for x, y in ((a, b), (b, c), (c, e))); m1 = ((b - a) / t0 - (c - a) / (t0 + t1) + (c - b) / t1) * t1; m2 = ((c - b) / t1 - (e - b) / (t1 + t2) + (e - c) / t2) * t1; s = np.linspace(0, 1, 300, endpoint=False)[:, None]; out.append(b + m1 * s + (3 * (c - b) - 2 * m1 - m2) * s ** 2 + (2 * (b - c) + m1 + m2) * s ** 3)
    p = np.r_[np.concatenate(out), T[-1:]]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; s = np.arange(0, l[-1], step); return np.c_[np.interp(s, l, p[:, 0]), np.interp(s, l, p[:, 1])]
if os.path.exists(os.path.join(FOLK, 'motion.bytes')) and os.path.exists(os.path.join(FOLK, 'Textures', 'f01_B_BC.png')): Rider.cast = json.load(open(os.path.join(FOLK, 'cast.json'))); Rider.pose = np.fromfile(os.path.join(FOLK, 'motion.bytes'), '<i2').reshape(-1, 7)
os.makedirs(OUT, exist_ok=True); picture(); json.dump(dict(step=1., points=[round(float(v), 3) for v in track().ravel()]), open(os.path.join(OUT, 'train.json'), 'w'), separators=(',', ':'))
for kind in ('front', 'middle', 'power', 'tail'):
    for fine in (True, False): car(kind, fine)
