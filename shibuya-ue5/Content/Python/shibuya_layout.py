"""Where everything stands. Plain Python, no Unreal needed: tools/ue/check.py uses the same code in Blender.

Space: metres, Y up, right handed, as in the glTF files. A placement is (origin, x axis, y axis, z axis); the axes carry the scale."""
import json, math, os

SUN = (-.353, -.788, -.504)  # direction of the light
LUX = dict(konbini=1000, drug=1100, hyaku=900, mobile=900, books=750, glasses=900, game=600, sushi=500, burger=450, donut=450, cafe=280, sneaker=600, ladies=600, vintage=380, records=350, karaoke=180, izakaya=170, yakitori=170, yakiniku=200, ramen=300, gyudon=450, udon=350, curry=300, tempura=280, gyoza=300, crepe=450, lottery=600)

def load(src): return [json.load(open(os.path.join(src, f + '.json'), encoding='utf-8')) for f in ('placements', 'rooms', 'materials', 'meshes')]

def yaw(a):
    """columns of a turn by `a` radians around Y"""
    c, s = math.cos(a), math.sin(a); return (c, 0., -s), (0., 1., 0.), (s, 0., c)
def scaled(axes, s): return tuple(tuple(v * k for v in a) for a, k in zip(axes, s))
def dist(path, x, z):
    """distance to a line of points"""
    best = 1e9
    for (ax, az), (bx, bz) in zip(path, path[1:]):
        dx, dz = bx - ax, bz - az; t = max(0., min(1., ((x - ax) * dx + (z - az) * dz) / max(dx * dx + dz * dz, 1e-9))); best = min(best, math.hypot(ax + dx * t - x, az + dz * t - z))
    return best
def center_gai(P, metres=100.):
    """the first stretch of Center-gai, from the gate inwards: lamps stand left and right, the middle between two is on the street"""
    L = P['street']; mid = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(L, L[1:])]; out = [tuple(L[0])]; n = 0.
    for q in mid:
        n += math.hypot(q[0] - out[-1][0], q[1] - out[-1][1]); out.append(q)
        if n > metres: break
    return out

def ceiling(found, room, w, to, x, z):
    """at most two area lights per room (front and back), as bright as such a shop really is"""
    out = []; D = room['depth']; n = 2 if D > 3 else 1; total = LUX.get(room['name'], 450) * 5 * w * D / .55; warm = (1., .8, .58) if LUX.get(room['name'], 450) < 500 else (1., .95, .88)
    for i in range(n): out.append(dict(at=to(0, 2.6, -(i + .5) / n * D), x=x, z=z, size=(5 * w * .6, D / n * .5), color=warm, lumens=total / n))
    return out
def furniture(P, path=None, radius=1e9):
    """{mesh: [placement]} for street furniture, trees and planting"""
    out = {}
    for mesh, rows in P['instances'].items():
        for x, y, z, a, s in rows:
            if path is None or dist(path, x, z) < radius: out.setdefault(mesh, []).append(((x, y, z), *scaled(yaw(-math.radians(a)), (s, s, s))))
    return out

def rooms(P, R, path=None, radius=1e9, doors=1.):
    """one entry per shop: rooms and articles as {mesh: [(placement, article number)]}, ceiling lights and staff. doors: 0 shut, 1 slid open"""
    for i, (sx, sz, dx, dz, w, r) in enumerate(R['shops']):
        if path is not None and dist(path, sx, sz) >= radius: continue
        room = R['rooms'][r]; fl = R['floor']; to = lambda x, y, z: (sx + x * w * dx - z * dz, fl + y, sz + x * w * dz + z * dx); turn = lambda v: (v[0] * dx - v[2] * dz, v[1], v[0] * dz + v[2] * dx); out = {}; lights = []
        base = (to(0, 0, 0), (w * dx, 0., w * dz), (0., 1., 0.), (-dz, 0., dx))
        for m in room['mesh']: out.setdefault(m, []).append((base, 0))
        items = list(room['items']); names = [p['name'] for p in R['protos']]
        if room['door']:
            c, half, _, frame = room['door']; leaf = names.index('leaf_' + frame) if 'leaf_' + frame in names else names.index('leaf_black')
            items += [[leaf, (c + s * half * (.5 + .92 * doors)) / w, 0., -.135, 0., 0., 1 / w, 1., 1., 0] for s in (-1, 1)]
        for p, x, y, z, ry, rx, ax, ay, az, sku in items:
            a, b = math.radians(ry), math.radians(rx); ca, sa, cb, sb = math.cos(a), math.sin(a), math.cos(b), math.sin(b); col = ((ca, 0., -sa), (sa * sb, cb, ca * sb), (sa * cb, -sb, ca * cb))
            k = [math.sqrt((w * c[0]) ** 2 + c[1] ** 2 + c[2] ** 2) for c in col]; ax_ = scaled([turn(c) for c in col], (ax * k[0], ay * k[1], az * k[2])); q = (to(x, y, z), *ax_)
            for m in R['protos'][p]['mesh']: out.setdefault(m, []).append((q, sku))
            for gx, gy, gz, gw, gd, cr, cg, cb_, e in R['protos'][p]['glow']:
                c = tuple(q[0][j] + gx * ax_[0][j] + gy * ax_[1][j] + gz * ax_[2][j] for j in range(3)); down = ax_[1][1]
                if c[1] > 1.9 and down > 0: lights.append(dict(at=c, x=ax_[0], z=ax_[2], size=(gw * math.hypot(*ax_[0]), gd * math.hypot(*ax_[2])), color=(cr, cg, cb_), strength=e))
        yield dict(index=i, name=room['name'], at=(sx, fl, sz), into=(dz, 0., -dx), depth=room['depth'], meshes=out, lights=ceiling(lights, room, w, to, (dx, 0., dz), (-dz, 0., dx)), staff=[dict(role=q[0], at=to(q[1], q[2], q[3]), yaw=q[4]) for q in room['staff']])
