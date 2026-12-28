"""OSM (ODbL, (c) OpenStreetMap contributors) -> metric site data for the Sculta build.
Local frame: origin = Shibuya scramble centre, x = east, z = south, metres."""
import json, math, sys
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box, MultiLineString
from shapely.ops import unary_union, split
from shapely.affinity import translate
from shapely.prepared import prep
from shapely.strtree import STRtree
import numpy as np

SRC = sys.argv[1]; OUT = sys.argv[2]
d = json.load(open(SRC))
lat0, lon0 = 35.65950, 139.70055
kx = 111320 * math.cos(math.radians(lat0)); ky = 110950
P = lambda p: ((p['lon'] - lon0) * kx, -(p['lat'] - lat0) * ky)
X0, X1, Z0, Z1 = -214, 128, -196, 176
domain = box(X0, Z0, X1, Z1)

ways = {e['id']: e for e in d['elements'] if e['type'] == 'way'}
def line(i): return LineString([P(p) for p in ways[i]['geometry']])

# ---------------------------------------------------------------- buildings
SKIP = {551944268, 904652318, 355250634, 548299162, 1391515611, 1419376020, 904734439, 904652357, 521569271,
        155538676, 1333409445, 155807211, 142438895, 142438894, 155807210, 155807209, 155807215, 155807205, 858994297, 1335178869,
        136587733, 617560918}
HERO = {136691386: 'qfront', 116806281: 'magnet', 60739635: 'ekimae', 55895868: 's109', 87250190: 'markcity'}
B = []
for i, e in ways.items():
    t = e.get('tags', {})
    if 'building' not in t or i in SKIP: continue
    pg = Polygon([P(p) for p in e['geometry']]).buffer(0)
    if pg.is_empty: continue
    if isinstance(pg, MultiPolygon): pg = max(pg.geoms, key=lambda g: g.area)
    c = pg.centroid
    if not (X0 - 6 < c.x < X1 + 30 and Z0 - 20 < c.y < Z1 + 30) or pg.area < 12: continue
    if t.get('building') in ('roof', 'train_station', 'bridge') and i not in HERO: 
        if pg.area > 900 or t.get('building') != 'roof': continue
    lv = t.get('building:levels', '')
    try: lv = float(lv)
    except: lv = None
    h = None
    try: h = float(t.get('height', ''))
    except: pass
    if h is None: h = lv * 3.5 + 1 if lv else 6 + (i % 7) * 1.7
    if lv is None: lv = max(1, round(h / 3.5))
    if h < 4.2 and lv <= 1 and pg.area < 40: continue
    pg = Polygon(pg.exterior.simplify(0.05 if i in HERO else 0.35)).buffer(0)
    if isinstance(pg, MultiPolygon): pg = max(pg.geoms, key=lambda g: g.area)
    B.append(dict(id=i, name=t.get('name', ''), poly=pg, h=h, lv=lv, hero=HERO.get(i)))

# split the long multi-tenant blocks along Center Gai / Dogenzaka into the narrow "pencil" buildings seen on site
SPLIT = {136690966: (5, (-0.707, -0.707)), 129061813: (3, (-0.94, -0.36)), 136691389: (2, (-0.7, -0.7)), 114755219: (2, (-0.995, -0.1)),
         136690946: (2, (-0.9, -0.42)), 136691366: (3, (-0.92, -0.4)), 60739633: (2, (-0.85, -0.5)), 116806280: (2, (0, 1)),
         155807221: (3, (0.95, -0.3)), 136691375: (2, (-0.9, -0.42)), 136690944: (2, (-0.4, 0.9)), 136730030: (2, (0, 1)), 605959622: (2, (0.2, 1)),
         136587834: (2, (0.45, 0.9)), 136692173: (2, (0.9, 0.3))}
def cut_poly(pg, n, dr):
    dx, dy = dr; L = math.hypot(dx, dy); dx /= L; dy /= L
    s = [x * dx + y * dy for x, y in pg.exterior.coords]; a, b = min(s), max(s); out = [pg]
    for k in range(1, n):
        v = a + (b - a) * (k / n + 0.07 * math.sin(k * 12.9898)); px, py = dx * v, dy * v
        ln = LineString([(px - dy * 200, py + dx * 200), (px + dy * 200, py - dx * 200)]); nx = []
        for g in out: nx += [q for q in split(g, ln).geoms if q.area > 6]
        out = nx
    return out
BB = []
for b in B:
    if b['id'] in SPLIT and not b['hero']:
        parts = cut_poly(b['poly'], *SPLIT[b['id']])
        for k, g in enumerate(sorted(parts, key=lambda g: -g.area)):
            f = [1, 0.86, 1.1, 0.78, 0.94][k % 5]
            BB.append(dict(b, id=b['id'] * 10 + k, poly=g, h=b['h'] * f, lv=max(2, round(b['h'] * f / 3.6)), name=b['name'] if k == 0 else ''))
    else: BB.append(b)
B = BB
B.append(dict(id=1, name='西武渋谷店 A館', poly=Polygon([(-29, -60.8), (0.0, -52.6), (10.3, -93.5), (5.3, -96.6), (-14, -100.3), (-47.3, -108.2), (-45.5, -80), (-41.4, -74.4), (-37.3, -65)]), h=35.0, lv=8, hero=None))
OSMP = lambda i: Polygon([P(p) for p in ways[i]['geometry']]).buffer(0)
EXTRA = dict(
    station=Polygon([(41.4, 18.4), (51, 17.4), (58.5, 16.7), (82, 14.3), (86.3, 28.9), (98.1, 71.7), (108, 97), (100, 118), (66, 126), (62.7, 111.8), (61.6, 103.5), (59, 76.8), (56.3, 64), (47, 65.1), (45.7, 56.8), (43.2, 33.8)]),
    square=OSMP(617560918), ginza=OSMP(355250634), marktower=OSMP(521569271), kiosk=OSMP(155538676),
    viaduct=Polygon([(51.5, -9.5), (80.5, -9.5), (83, -40), (88, -90), (94, -140), (100, -196), (63, -196), (59.5, -140), (56.5, -90), (52.5, -40)]))
ENTR = [OSMP(i) for i in (155807211, 142438895, 142438894, 155807210, 155807209, 155807215)]
solidx = unary_union([EXTRA['station'], EXTRA['square'], EXTRA['kiosk'], EXTRA['viaduct']] + ENTR + [Point(6.9, 48.9).buffer(1.5)])
allb = unary_union([b['poly'] for b in B] + [EXTRA['station'], EXTRA['square'], EXTRA['viaduct']])

# ---------------------------------------------------------------- roads
buf = lambda i, w: line(i).buffer(w / 2, cap_style=2, join_style=1)
inter = Polygon([(5.2, 21.2), (6.2, 17.5), (7.6, 15), (9.5, 13.7), (11.3, 13), (14.7, 12.2), (18.3, 12.5), (20.8, -3.6), (17.2, -7), (15.8, -11.8), (15.2, -16.4),
                 (0.4, -19.3), (-2, -15.5), (-7.6, -12.6), (-13, -10.9), (-19.2, -10.9), (-27.8, -11.2), (-31.2, 5.6), (-29, 9.5), (-26, 13), (-23.2, 15.2)])
road = [inter]
W = {}
def add(i, w):
    if i in ways: road.append(line(i).buffer(w / 2, cap_style=1, join_style=1)); W[i] = w
for i in (1134562281, 1382159336, 260252968): add(i, 13.6)
for i in (1134562282, 23334685): add(i, 15.6)
for i in (1134562280, 1071930092, 1071930093): add(i, 14.6)
for i in (1033129755, 31610468, 1109680532, 375676167): add(i, 10.4)
for i in (1156909226, 376162311, 1391289379, 1134562284, 1143863680, 215955234): add(i, 7.4)
add(1033129758, 5.0)
for i, e in ways.items():
    t = e.get('tags', {}); hw = t.get('highway'); nm = t.get('name', '')
    if i in W or t.get('tunnel') == 'yes' or t.get('layer', '0').startswith('-') or t.get('indoor') == 'yes': continue
    if hw in ('tertiary', 'secondary', 'primary', 'trunk'):
        w = 14 if '道玄坂' in nm or '大山' in nm or '宮益' in nm else 10.5 if '文化村' in nm or '井ノ頭' in nm else 10 if '神宮' in nm else 8
        add(i, w)
roadU = unary_union(road).buffer(-1.2).buffer(1.2).buffer(1.5).buffer(-1.5)
CG = [542478931]
shared = []
for i, e in ways.items():
    t = e.get('tags', {}); hw = t.get('highway')
    if t.get('tunnel') == 'yes' or t.get('layer', '0').startswith('-') or t.get('indoor') == 'yes': continue
    if hw in ('unclassified', 'residential', 'service', 'pedestrian') and i not in (87250185, 1380679907, 1330873764, 152975897, 116806275):
        shared.append(line(i).buffer((11 if i in CG else 6.4) / 2, cap_style=1))
cgl = line(542478931)
cg_zone = cgl.buffer(8.5, cap_style=2)
sharedU = unary_union(shared).union(cg_zone).difference(roadU.buffer(0.05))
sharedU = sharedU.difference(Polygon([(-19.2, -10.9), (0, -10.9), (0, -29), (-19.5, -29)]))
roadU = roadU.intersection(domain); sharedU = sharedU.intersection(domain)
plaza = Polygon([(5.2, 21), (6.2, 17.5), (7.6, 15), (9.5, 13.7), (11.3, 13), (14.7, 12.2), (18.3, 12.5), (42, 15.5), (44, 34), (47, 66), (2.5, 68), (1.6, 45)]).difference(roadU)
walk = domain.difference(roadU).difference(sharedU).difference(plaza)

def polys(g, amin=2.0, tol=0.06):
    gs = g.geoms if hasattr(g, 'geoms') else [g]; out = []
    for p in gs:
        if p.geom_type != 'Polygon' or p.area < amin: continue
        p = p.simplify(tol)
        if p.is_empty or p.geom_type != 'Polygon': continue
        out.append(dict(o=[[round(x, 3), round(y, 3)] for x, y in p.exterior.coords[:-1]], h=[[[round(x, 3), round(y, 3)] for x, y in r.coords[:-1]] for r in p.interiors if Polygon(r).area > 1.5]))
    return out

# ---------------------------------------------------------------- crosswalks (zebra: 0.45 m bars / 0.45 m gaps)
CW = [dict(id=0, a=(-23.3, 15.3), b=(5.1, 20.9), w=7.6, g='P'), dict(id=1, a=(-31.0, 5.4), b=(-28.0, -11.0), w=7.6, g='P'), dict(id=2, a=(0.4, -18.9), b=(15.0, -16.0), w=7.2, g='P'),
      dict(id=3, a=(18.5, 12.3), b=(20.6, -3.4), w=7.6, g='P'), dict(id=4, a=(9.4, 13.6), b=(-7.6, -12.8), w=9.4, g='P')]
have = [LineString([c['a'], c['b']]) for c in CW]
nid = 5
for i, e in ways.items():
    t = e.get('tags', {})
    if t.get('footway') == 'crossing' and t.get('crossing') in ('traffic_signals', 'marked') and t.get('crossing:markings') != 'no':
        l = line(i)
        if any(l.distance(h) < 2 for h in have) or not domain.contains(l): continue
        s = l.intersection(roadU.buffer(0.2))
        if s.is_empty or s.length < 5: continue
        if s.geom_type != 'LineString': s = max(s.geoms, key=lambda q: q.length)
        a, b = s.coords[0], s.coords[-1]
        CW.append(dict(id=nid, a=(round(a[0], 2), round(a[1], 2)), b=(round(b[0], 2), round(b[1], 2)), w=4.4, g='S')); have.append(l); nid += 1
bars = []
cwpoly = []
for c in CW:
    (ax, az), (bx, bz) = c['a'], c['b']; L = math.hypot(bx - ax, bz - az); ux, uz = (bx - ax) / L, (bz - az) / L
    poly = Polygon([(ax - uz * c['w'] / 2, az + ux * c['w'] / 2), (bx - uz * c['w'] / 2, bz + ux * c['w'] / 2), (bx + uz * c['w'] / 2, bz - ux * c['w'] / 2), (ax + uz * c['w'] / 2, az - ux * c['w'] / 2)])
    cwpoly.append(poly); n = int(L / 0.9); off = (L - n * 0.9) / 2
    for k in range(n):
        s = off + 0.45 + k * 0.9 - 0.225 + 0.225
        cx, cz = ax + ux * s, az + uz * s
        seg = LineString([(cx - uz * c['w'] / 2, cz + ux * c['w'] / 2), (cx + uz * c['w'] / 2, cz - ux * c['w'] / 2)]).intersection(roadU.buffer(-0.25))
        if seg.is_empty: continue
        for q in (seg.geoms if hasattr(seg, 'geoms') else [seg]):
            if q.length < 0.8: continue
            (x1, z1), (x2, z2) = q.coords[0], q.coords[-1]
            # drop bars overlapped by the diagonal crosswalk
            if c['id'] != 4 and Polygon(cwpoly[4] if len(cwpoly) > 4 else []).contains(Point((x1 + x2) / 2, (z1 + z2) / 2)): continue
            bars.append([round((x1 + x2) / 2, 3), round((z1 + z2) / 2, 3), round(q.length, 3), round(math.degrees(math.atan2(z2 - z1, x2 - x1)), 2)])

# ---------------------------------------------------------------- lane paint
marks = []  # [x,z,len,wid,deg,color]
def dash(l, off, seg, gap, w, col=0, a=0, b=None):
    g = l.parallel_offset(abs(off), 'left' if off > 0 else 'right') if abs(off) > 1e-3 else l
    if g.geom_type != 'LineString': return
    s = a; end = g.length if b is None else b
    while s + 0.5 < end:
        p, q = g.interpolate(s), g.interpolate(min(s + seg, end)); m = LineString([p, q])
        if roadU.contains(m) and not inter.buffer(1).intersects(m) and not any(c.buffer(2.4).intersects(m) for c in cwpoly):
            marks.append([round((p.x + q.x) / 2, 3), round((p.y + q.y) / 2, 3), round(m.length, 3), w, round(math.degrees(math.atan2(q.y - p.y, q.x - p.x)), 2), col])
        s += seg + gap
def merge(ids):
    pts = []
    for i in ids:
        c = [P(p) for p in ways[i]['geometry']]
        if pts and math.dist(pts[-1], c[0]) > math.dist(pts[-1], c[-1]): c = c[::-1]
        pts += c if not pts else c[1:]
    return LineString(pts)
north = merge([1134562281, 1382159336, 260252968]) if ways[1382159336]['geometry'][0]['lat'] else None
nl = LineString([(2.0, 2.0), (7.5, -17.6), (9.5, -25.6), (16.8, -57.7), (20.6, -74.1), (24.0, -91.1), (24.6, -103.8), (25, -140), (25.3, -196)])
wl = LineString([(2, 2), (-29.5, -2.8), (-42, -5.1), (-54, -6.5), (-68.3, -6.6), (-86, -4.4), (-103, 0.6), (-124.2, 8.9), (-165, 22), (-206.5, 35.9), (-214, 38.5)])
el = LineString([(2, 2), (23.4, 4), (48.7, 5.7), (80.5, 5.3), (128, 0.5)])
bl = LineString([(-108, -9), (-112.3, -14.6), (-133.9, -25), (-178.1, -44.9), (-214, -62)])
sl = LineString([(2, 2), (2.1, 20.3), (-1.2, 33.1), (-7.4, 51.1), (-12.3, 62.2), (-13.8, 70.7), (-11.8, 90.4), (-9, 120), (-5, 150), (-3, 176)])
for l in (nl, wl, el): dash(l, 0, 200 if False else 3, 0, 0.15, 1)
for l in (nl, wl, el): dash(l, 3.4, 5, 5, 0.15); dash(l, -3.4, 5, 5, 0.15)
dash(bl, 0, 3, 0, 0.15, 1); dash(sl, 1.75, 5, 5, 0.15); dash(sl, -1.75, 5, 5, 0.15)
# stop lines 2 m before each scramble crosswalk
def stop(cx, cz, L, deg): marks.append([cx, cz, L, 0.45, deg, 0])
stop(4.4, -23.9, 6.2, 11.5); stop(-34.3, 1.6, 7.0, 81); stop(24.6, 0.6, 6.6, 97); stop(-23.6, 21.0, 6.0, 15)

# ---------------------------------------------------------------- kerb stones along every carriageway edge
kerb = []
opn = unary_union([c.buffer(0.2) for c in cwpoly] + [sharedU.buffer(0.4)])
rb = roadU.simplify(0.05).boundary
for g in (rb.geoms if hasattr(rb, 'geoms') else [rb]):
    co = list(g.coords)
    for a, b in zip(co, co[1:]):
        L = math.dist(a, b); n = max(1, math.ceil(L / 4.0))
        for k in range(n):
            p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n]; m = Point((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if not domain.buffer(-0.5).contains(m) or allb.contains(m): continue
            kerb.append([round(p[0], 3), round(p[1], 3), round(q[0], 3), round(q[1], 3), 1 if opn.contains(m) else 0])
def big(g):
    if g.is_empty: return None
    return max(g.geoms, key=lambda q: q.area) if hasattr(g, 'geoms') else g
def inset(pg):
    q = big(pg.buffer(-0.35, join_style=2)); return [[round(x, 3), round(z, 3)] for x, z in list(q.exterior.coords)[:-1]] if q is not None and q.area > 6 else None
def interior(pg):
    r = 0.5; best = pg.representative_point()
    while True:
        q = big(pg.buffer(-(r + 0.5)))
        if q is None or q.area < 0.2: break
        r += 0.5; best = q.representative_point()
    return [round(best.x, 2), round(best.y, 2), round(r, 1)]

# ---------------------------------------------------------------- frontage analysis
tree = STRtree([b['poly'] for b in B])
walkable = unary_union([roadU, sharedU, plaza, walk]).difference(allb)
hub = unary_union([cgl.buffer(14), nl.buffer(16), wl.buffer(18), inter.buffer(22), plaza.buffer(12), bl.buffer(14), sl.buffer(16)])
out = []
for bi, b in enumerate(B):
    pg = b['poly']; co = list(pg.exterior.coords)[:-1]
    if Polygon(co).exterior.is_ccw: co = co[::-1]      # z-down: make outward normal = (dz,-dx) consistent
    n = len(co); edges = []
    for k in range(n):
        (x1, z1), (x2, z2) = co[k], co[(k + 1) % n]; L = math.hypot(x2 - x1, z2 - z1)
        if L < 0.05: edges.append([0, 0, 0]); continue
        nx, nz = (z2 - z1) / L, -(x2 - x1) / L
        mx, mz = (x1 + x2) / 2, (z1 + z2) / 2
        if pg.contains(Point(mx + nx * 0.15, mz + nz * 0.15)): nx, nz = -nx, -nz
        ray = LineString([(mx + nx * 0.2, mz + nz * 0.2), (mx + nx * 40, mz + nz * 40)]); gap = 40.0
        for j in tree.query(ray):
            if j == bi: continue
            q = B[j]['poly'].intersection(ray)
            if not q.is_empty: gap = min(gap, Point(mx, mz).distance(q))
        pt = Point(mx + nx * min(2.0, gap * 0.4), mz + nz * min(2.0, gap * 0.4))
        near = 2 if hub.contains(pt) else 1 if (sharedU.distance(pt) < 4 or roadU.distance(pt) < 8) else 0
        edges.append([round(gap, 1), near if gap > 2.6 else 0, 1])
    dist = pg.distance(unary_union([cgl, wl, nl, inter]))
    out.append(dict(id=b['id'], name=b['name'], hero=b['hero'], h=round(b['h'], 2), lv=int(b['lv']), p=[[round(x, 3), round(z, 3)] for x, z in co], e=edges, d=round(dist, 1), a=round(pg.area), i=inset(pg), c=interior(pg)))

# ---------------------------------------------------------------- kerb line samples (for lamps, guard pipes, bollards, trees)
curb = []
cwopen = unary_union([c.buffer(1.4) for c in cwpoly] + [sharedU.buffer(1.2)])
bd = roadU.buffer(0.55).boundary
for g in (bd.geoms if hasattr(bd, 'geoms') else [bd]):
    s = 0
    while s < g.length:
        p, q = g.interpolate(s), g.interpolate(min(g.length, s + 0.2))
        if domain.buffer(-3).contains(p) and not cwopen.contains(p) and not allb.buffer(0.3).contains(p) and not roadU.contains(p):
            a = math.atan2(q.y - p.y, q.x - p.x)
            nx, nz = -math.sin(a), math.cos(a)
            if roadU.contains(Point(p.x + nx * 0.9, p.y + nz * 0.9)): nx, nz = -nx, -nz     # points away from the road
            curb.append([round(p.x, 2), round(p.y, 2), round(math.degrees(a), 1), round(nx, 3), round(nz, 3), round(s, 1)])
        s += 2.0

# ---------------------------------------------------------------- walk grid 0.5 m : 0 solid 1 sidewalk 2 road 3 crosswalk 4 shared 5 plaza 6 scramble interior
RES = 0.5; GW = int((X1 - X0) / RES); GH = int((Z1 - Z0) / RES)
import shapely
xs = X0 + (np.arange(GW) + .5) * RES; zs = Z0 + (np.arange(GH) + .5) * RES
XX, ZZ = np.meshgrid(xs, zs); pts = shapely.points(XX.ravel(), ZZ.ravel())
def ras(g): shapely.prepare(g); return shapely.contains(g, pts).reshape(GH, GW)
grid = np.ones((GH, GW), np.uint8)
grid[ras(plaza)] = 5; grid[ras(sharedU)] = 4; grid[ras(roadU)] = 2
scr = inter.buffer(-0.2); grid[ras(scr) & (grid == 2)] = 6
cwm = unary_union([c for c, m in zip(cwpoly, CW) if m['g'] == 'P']); cws = unary_union([c for c, m in zip(cwpoly, CW) if m['g'] == 'S'])
grid[ras(cwm.buffer(0.3)) & ((grid == 2) | (grid == 6))] = 3; grid[ras(cws.buffer(0.3)) & (grid == 2)] = 7
grid[ras(allb)] = 0; grid[ras(solidx)] = 0
hm = np.zeros((GH, GW), np.float32)
for b in B: hm[ras(b['poly'])] = b['h']
for k, h in dict(station=15, square=229.7, viaduct=7.2, kiosk=3.8, marktower=99.6).items(): hm[ras(EXTRA[k])] = h
open(OUT.replace('.json', '.grid'), 'wb').write(grid.tobytes()); open(OUT.replace('.json', '.height'), 'wb').write(hm.astype(np.float16).tobytes())

trees = []
for e in d['elements']:
    if e['type'] == 'node' and e.get('tags', {}).get('natural') == 'tree':
        x, z = P(e)
        if X0 < x < X1 and Z0 < z < Z1: trees.append([round(x, 2), round(z, 2)])
rails = []
for e in d['elements']:
    t = e.get('tags', {})
    if e['type'] == 'way' and t.get('railway') in ('rail', 'subway', 'light_rail') and not t.get('layer', '0').startswith('-') and t.get('tunnel') != 'yes':
        rails.append(dict(name=t.get('name', ''), p=[[round(a, 2) for a in P(p)] for p in e['geometry']], b=t.get('bridge', ''), l=t.get('layer', '0')))
lines = dict(north=nl, west=wl, east=el, bunka=bl, south=sl, center=cgl)
alleys = [[ [round(a, 2) for a in P(p)] for p in ways[i]['geometry']] for i in ways if ways[i].get('tags', {}).get('highway') == 'residential' and line(i).intersects(domain) and line(i).distance(cgl) < 40]
json.dump(dict(bounds=[X0, X1, Z0, Z1], res=RES, gw=GW, gh=GH, buildings=out, road=polys(roadU), shared=polys(sharedU), plaza=polys(plaza), walk=polys(walk, 3.0), crosswalks=[dict(c, a=list(c['a']), b=list(c['b'])) for c in CW], bars=bars,
     marks=marks, curb=curb, kerb=kerb, extra={k: [[round(x, 3), round(z, 3)] for x, z in list(v.exterior.coords)[:-1]] for k, v in EXTRA.items()}, entr=[[[round(x, 3), round(z, 3)] for x, z in list(v.minimum_rotated_rectangle.exterior.coords)[:4]] for v in ENTR], trees=trees, rails=rails, alleys=alleys, lines={k: [[round(x, 2), round(y, 2)] for x, y in v.coords] for k, v in lines.items()}), open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('buildings', len(out), 'bars', len(bars), 'marks', len(marks), 'curb', len(curb), 'trees', len(trees), 'rails', len(rails), 'cw', len(CW), 'walk polys', len(polys(walk, 3.0)), 'shared', len(polys(sharedU)), 'road', len(polys(roadU)))
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    col = np.array([[60, 60, 75], [200, 200, 195], [90, 90, 95], [250, 250, 250], [190, 175, 150], [215, 205, 190], [115, 115, 125], [230, 230, 180]], np.uint8)
    im = Image.fromarray(col[grid]).resize((GW * 2, GH * 2), 0); g = ImageDraw.Draw(im)
    T = lambda x, z: ((x - X0) * 4, (z - Z0) * 4)
    for b in out:
        for k in range(len(b['p'])):
            a, c = b['p'][k], b['p'][(k + 1) % len(b['p'])]; e = b['e'][k]
            g.line([T(*a), T(*c)], fill=(255, 60, 60) if e[1] == 2 else (255, 170, 0) if e[1] == 1 else (120, 120, 150), width=3 if e[1] else 1)
    for q in bars: g.ellipse([T(q[0] - .3, q[1] - .3), T(q[0] + .3, q[1] + .3)], fill=(0, 120, 255))
    for q in marks: g.ellipse([T(q[0] - .3, q[1] - .3), T(q[0] + .3, q[1] + .3)], fill=(255, 220, 0) if q[5] else (255, 255, 255))
    for q in curb: g.ellipse([T(q[0] - .25, q[1] - .25), T(q[0] + .25, q[1] + .25)], fill=(0, 200, 90))
    for q in trees: g.ellipse([T(q[0] - 1.5, q[1] - 1.5), T(q[0] + 1.5, q[1] + 1.5)], fill=(20, 160, 60))
    im.save(sys.argv[3])
