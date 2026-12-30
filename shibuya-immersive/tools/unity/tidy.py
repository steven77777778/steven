"""Puts small things right in the exported kit: python -I tidy.py <Assets/Shibuya>. May be run again and again.
Paint lies on the road instead of 2 cm above it, posts stand on the pavement and not beside it, things stand on their ground,
single pieces of railing get their second post, and large windows show rooms with depth instead of one repeated photograph."""
import json, os, struct, sys
import numpy as np
HOME = sys.argv[1]; D = np.dtype([('p', '<f4', 3), ('n', '<f2', 4), ('t', '<f2', 4), ('uv', '<f4', 2), ('pal', '<f2', 2)])
def load(f):
    b = open(f, 'rb').read(); _, nv, ni, wide, k = struct.unpack('<5I', b[4:24]); o = 48; parts = []
    for _ in range(k): a, n, l = struct.unpack('<3I', b[o:o + 12]); parts.append((b[o + 12:o + 12 + l].decode(), a, n)); o += 12 + l
    return np.frombuffer(b, D, nv, o).copy(), np.frombuffer(b, '<u4' if wide else '<u2', ni, o + nv * D.itemsize).astype('i8'), parts
def save(f, v, ix, parts):
    wide = len(v) > 65535
    with open(f, 'wb') as w:
        w.write(b'SMSH' + struct.pack('<5I6f', 1, len(v), len(ix), int(wide), len(parts), *v['p'].min(0), *v['p'].max(0)))
        for s, a, n in parts: b = s.encode(); w.write(struct.pack('<3I', a, n, len(b)) + b)
        w.write(v.tobytes()); w.write(ix.astype('<u4' if wide else '<u2').tobytes())
city, props, plans = (os.path.join(HOME, *p) for p in (('Models', 'City'), ('Models', 'Props'), ('Layouts~',)))

f = os.path.join(city, 'SM_City_ground.smesh'); v, ix, parts = load(f); road = min(v['p'][ix[a:a + n], 1].max() for s, a, n in parts if s == 'Ground_Asphalt')
for s, a, n in parts:
    if s.startswith('Ground_Paint'): v['p'][np.unique(ix[a:a + n]), 1] = road + .005
save(f, v, ix, parts)

T = np.concatenate([v['p'][ix[a:a + n]].reshape(-1, 3, 3).astype('f8') for _, a, n in parts]); K = np.concatenate([np.full(n // 3, k) for k, (_, a, n) in enumerate(parts)]); e, g = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; det = e[:, 0] * g[:, 2] - e[:, 2] * g[:, 0]; q = np.abs(det) > 1e-7; T, K, e, g, det = T[q], K[q], e[q], g[q], det[q]; lo, hi = T.min(1), T.max(1)
def ground(x, z):
    """height and material of what lies on top here"""
    k = np.nonzero((lo[:, 0] <= x) & (hi[:, 0] >= x) & (lo[:, 2] <= z) & (hi[:, 2] >= z))[0]; a, b = x - T[k, 0, 0], z - T[k, 0, 2]; u, w = (a * g[k, 2] - b * g[k, 0]) / det[k], (e[k, 0] * b - e[k, 2] * a) / det[k]; m = (u > -1e-6) & (w > -1e-6) & (u + w < 1 + 1e-6)
    if not m.any(): return None, ''
    y = T[k[m], 0, 1] + u[m] * e[k[m], 1] + w[m] * g[k[m], 1]; i = y.argmax(); return float(y[i]), parts[K[k[m][i]]][0]
RING = [(np.cos(t), np.sin(t)) for t in np.arange(8) * np.pi / 4]
def paved(x, z, r): return all((ground(x + a * r, z + b * r)[1] or '').startswith(('Ground_Rect', 'Ground_Granite', 'Ground_Tact')) for a, b in [(0, 0)] + RING)
def pavement(x, z, r, taken):
    for far in np.arange(0, 4, .1):
        for t in np.arange(0, 2 * np.pi, .5 if far < .5 else .2):
            p = x + np.cos(t) * far, z + np.sin(t) * far
            if paved(*p, r) and all(np.hypot(p[0] - a, p[1] - b) > .9 for a, b in taken): return p
            if far == 0: break
STAND = ('SM_bollard', 'SM_planter', 'SM_bin', 'SM_mailbox', 'SM_bike', 'SM_vend', 'SM_aboard', 'SM_pole', 'SM_lamp', 'SM_plamp', 'SM_cglamp', 'SM_ub', 'SM_guard', 'SM_cone')
for name in ('center', 'all'):
    f = os.path.join(plans, name + '.json'); d = json.load(open(f)); moved = lifted = gone = 0
    for s in d['street']:
        if not s['mesh'].startswith(STAND): continue
        t, keep, taken = s['trs'], [], []
        for i in range(s['count']):
            p = t[i * 10:i * 10 + 10]
            if s['mesh'] == 'SM_bollard':
                q = (p[0], p[2]) if paved(p[0], p[2], .2) else pavement(p[0], p[2], .22, taken)
                if q is None: gone += 1; continue
                moved += abs(q[0] - p[0]) + abs(q[1] - p[2]) > .01; p[0], p[2] = round(q[0], 3), round(q[1], 3); taken.append(q)
            y, on = ground(p[0], p[2])
            if y is not None and abs(y - p[1]) < .25 and abs(y - p[1]) > .004: p[1] = round(y, 4); lifted += 1
            keep += [(p, s['article'][i])]
        s['trs'] = [c for p, _ in keep for c in p]; s['article'] = [a for _, a in keep]; s['count'] = len(keep)
    pulled = 0
    for s in d['shops']: # backs of chairs that stick in the wall
        into = np.array([s['into'][0], 0, s['into'][2]]); into /= np.linalg.norm(into); side = np.array([into[2], 0, -into[0]]); at = np.array(s['at'])
        for good in s['goods']:
            if good['mesh'] not in ('SM_item_dchair', 'SM_item_wchair'): continue
            body = load(os.path.join(HOME, 'Models', 'Shops', good['mesh'] + '.smesh'))[0]['p'].astype('f8')
            for i in range(good['count']):
                r = np.array(good['trs'][i * 10:i * 10 + 10]); u, p = r[3:6], body * r[7:]; p = p + 2 * np.cross(u, np.cross(u, p) + r[6] * p) + r[:3] - at; x = p @ side; out = max(x.max(), -x.min()) - s['width'] / 2 + .02
                if out <= .001 or out > .3: continue
                move = side * (-out if x.max() > -x.min() else out); pulled += 1
                for post in s['staff']:
                    if np.hypot(post['at'][0] - r[0], post['at'][2] - r[2]) < .3: post['at'] = [round(float(c), 3) for c in np.array(post['at']) + move]
                for j in (0, 2): good['trs'][i * 10 + j] = round(float(r[j] + move[j]), 3)
    if pulled: print(f'{name}: {pulled} chairs pulled out of walls')
    json.dump(d, open(f, 'w'), separators=(',', ':')); print(f'{name}: {moved} posts moved to the pavement, {gone} left out, {lifted} things set on the ground')

f = os.path.join(props, 'SM_guard.smesh'); v, ix, parts = load(f); tri = v['p'][ix].reshape(-1, 3, 3)
if tri[..., 0].max() < 1.01 and len(parts) == 1:
    post = tri[..., 0].max(1) < -.93; more = np.unique(ix.reshape(-1, 3)[post]); w = v[more].copy(); w['p'][:, 0] += 2; at = np.zeros(len(v), 'i8'); at[more] = np.arange(len(more)) + len(v)
    if post.sum(): ix = np.concatenate([ix, at[ix.reshape(-1, 3)[post].ravel()]]); v = np.concatenate([v, w]); save(f, v, ix, [(parts[0][0], 0, len(ix))]); print(f'railing: second post, {post.sum()} triangles')

n = 0
for file in sorted(x for x in os.listdir(city) if x.endswith('.smesh')):
    f = os.path.join(city, file); v, ix, parts = load(f)
    for s, a, c in parts:
        if s != 'Window_ShopPhoto': continue
        t = ix[a:a + c].reshape(-1, 3)
        if np.ptp(v['uv'][t], axis=1).max() > .3: continue # done before
        own = np.unique(t); group = {i: i for i in own}
        def root(i):
            while group[i] != i: i = group[i]
            return i
        for x in t: group[root(x[1])] = root(x[0]); group[root(x[2])] = root(x[0])
        for r in sorted({root(i) for i in own}):
            k = np.array([i for i in own if root(i) == r]); u, w = v['uv'][k].T; p = v['p'][k]; wide = np.linalg.norm(p[u.argmax(), [0, 2]] - p[u.argmin(), [0, 2]]); high = np.ptp(p[:, 1]); bays, floors = max(1, round(wide / 2.4)), max(1, round(high / 3.45)); n += 1
            # V points down, as on all other windows
            v['uv'][k, 0] = (u - u.min()) / max(np.ptp(u), 1e-6) * bays + n * 5; v['uv'][k, 1] = (p[:, 1] - p[:, 1].min()) / max(high, 1e-6) * -floors - n % 7
    if any(s == 'Window_ShopPhoto' for s, *_ in parts): save(f, v, ix, parts)
print(n, 'large windows with rooms')
f = os.path.join(plans, 'materials.json'); m = json.load(open(f)); w = next(x for x in m['materials'] if x['slot'] == 'Window')
for x in m['materials']:
    if x['slot'] == 'Window_ShopPhoto': slot = x['slot']; x.clear(); x.update({**w, 'slot': slot})
json.dump(m, open(f, 'w'), separators=(',', ':'))

# recycling bins as they stand beside vending machines: three rounded cases with coloured mouths, labels, doors and a sloping lid
f = os.path.join(props, 'SM_bin.smesh'); v, ix, parts = load(f)
if len(ix) < 4000:
    LOOK = dict(light=(.2310, .0005), dark=(.0474, .0005), black=(.0591, .0005), blue=(.2231, .0044), green=(.9341, .0005), red=(.4146, .0044), white=(.52, .0044)); V, I, base = [], [], 0
    def put(p, n, t, look):
        global base
        p, n, t = np.array(p, 'f8'), np.broadcast_to(np.array(n, 'f8'), np.shape(p)), np.array(t).reshape(-1, 3); w = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); t = np.where(((w * n[t].sum(1)).sum(1) < 0)[:, None], t[:, ::-1], t)
        q = np.zeros(len(p), D); n = n / np.linalg.norm(n, axis=1, keepdims=True); s = np.cross(np.where(np.abs(n[:, 1:2]) < .9, [[0., 1, 0]], [[1., 0, 0]]), n); q['p'] = p; q['n'][:, :3] = n; q['t'] = np.c_[s / np.linalg.norm(s, axis=1, keepdims=True), np.ones(len(n))]; q['pal'] = LOOK[look]; V.append(q); I.append(t.ravel() + base); base += len(p)
    def loop(hw, hd, r, k=6): return np.array([(sx * (hw - r) + r * np.cos(a), sz * (hd - r) + r * np.sin(a)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in np.linspace(a0 * np.pi / 2, (a0 + 1) * np.pi / 2, k)])
    def case(cx, hw, hd, r, rows, look, top=None):
        """rounded upright case; rows: height, inset, and how much the front leans back"""
        m = 24; P, N = [], []
        for y, inset, lean in rows: o = loop(hw - inset, hd - inset, max(r - inset, .004)); c = loop(1, 1, .999); P.append(np.c_[o[:, 0] + cx, np.full(m, y) - lean * o[:, 1], o[:, 1]]); N.append(np.c_[c[:, 0], np.full(m, .9 if inset > .004 else 0), c[:, 1]])
        put(np.concatenate(P), np.concatenate(N), [w for j in range(len(rows) - 1) for i in range(m) for e in [(i + 1) % m] for w in (j * m + i, j * m + e, j * m + m + e, j * m + i, j * m + m + e, j * m + m + i)], look); put(np.r_[P[-1], [P[-1].mean(0)]], [0, 1, .15], [w for i in range(m) for w in (i, (i + 1) % m, m)], top or look)
    def disc(cx, cy, z, r0, r1, look, dz=0., k=28):
        a = np.arange(k) * 2 * np.pi / k; o = np.c_[cx + r1 * np.cos(a), cy + r1 * np.sin(a), np.full(k, z)]
        if r0 <= 0: put(np.r_[o, [[cx, cy, z]]], [0, 0, 1], [w for i in range(k) for w in (i, (i + 1) % k, k)], look); return
        i_ = np.c_[cx + r0 * np.cos(a), cy + r0 * np.sin(a), np.full(k, z + dz)]; put(np.r_[o, i_], [0, 0, 1], [w for i in range(k) for e in [(i + 1) % k] for w in (i, e, e + k, i, e + k, i + k)], look)
    def plate(x0, x1, y0, y1, z, look): put([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [0, 0, 1], [0, 1, 2, 0, 2, 3], look)
    case(0, .525, .195, .02, [(0, 0, 0), (.06, 0, 0)], 'black')
    for c, tone in zip((-.355, 0, .355), ('blue', 'green', 'red')):
        case(c, .172, .21, .03, [(.055, .012, 0), (.067, 0, 0), (.86, 0, 0)], 'light'); case(c, .175, .215, .032, [(.862, 0, .04), (.93, 0, .10), (.955, .008, .12), (.965, .03, .12)], 'dark')
        disc(c, .70, .2115, .078, .108, tone); disc(c, .70, .2108, 0, .080, 'black'); disc(c, .70, .2125, .074, .080, 'dark', -.012); plate(c - .11, c + .11, .50, .565, .2113, 'white'); plate(c - .11, c + .11, .489, .5, .2114, tone); plate(c - .075, c + .035, .527, .54, .2118, 'dark'); plate(c - .075, c + .075, .512, .518, .2118, 'dark') # label with two lines
        for a in ((c - .14, c + .14, .455, .459), (c - .14, c + .14, .095, .099), (c - .14, c - .136, .095, .459), (c + .136, c + .14, .095, .459)): plate(*a, .2112, 'black')
        disc(c + .11, .29, .2116, 0, .012, 'dark', k=10)
    V, I = np.concatenate(V), np.concatenate(I)
    for k in 'pnt': V[k][:, [0, 2]] *= -1 # the fronts look along -Z like those of the old model
    save(f, V, I, [('City_Solid', 0, len(I))]); print('recycling bins:', len(I) // 3, 'triangles')

# food of the convenience stores and the backs of free shelves, with the pictures of fresh.py
shops = os.path.join(HOME, 'Models', 'Shops')
if os.path.exists(os.path.join(HOME, 'Textures', 'T_ShopFresh_BC.jpg')):
    f = os.path.join(HOME, 'Layouts~', 'materials.json'); m = json.load(open(f)); m['materials'] = [x for x in m['materials'] if not x['slot'].startswith('Shop_Fresh_')]
    for slot, pic, rough, sheet in (('Onigiri', 'T_ShopFresh_BC', .24, (0, 0, .25, .1875, 4, 12)), ('Sand', 'T_ShopFresh_BC', .3, (0, .5625, .25, .15625, 4, 8)), ('Bento', 'T_ShopFresh_BC', .4, (0, .875, .125, .0625, 8, 16)), ('Poster', 'T_ShopPoster_BC', .42, (0, 0, 1 / 3, .5, 3, 6)), ('Header', 'T_ShopHeader_BC', .38, (0, 0, 1, .125, 1, 8))):
        m['materials'].append(dict(slot='Shop_Fresh_' + slot, master='Variant', bc=pic, normal='', orm='', tint=[1., 1., 1.], opacity=1, rough=[rough, 0.], bump=1, dye=0, sheet=list(sheet), glow=0, glowKind=''))
    json.dump(m, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
    class Piece:
        def __init__(s): s.V, s.I, s.n = [], [], 0
        def add(s, p, n, t, uv, pal=(.002, .5)):
            p, t = np.array(p, 'f8'), np.array(t).reshape(-1, 3); n = np.array(np.broadcast_to(np.array(n, 'f8'), p.shape)); n /= np.linalg.norm(n, axis=1, keepdims=True); w = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); t = np.where(((w * n[t].sum(1)).sum(1) < 0)[:, None], t[:, ::-1], t)
            q = np.zeros(len(p), D); a = np.cross(np.where(np.abs(n[:, 1:2]) < .9, [[0., 1, 0]], [[1., 0, 0]]), n); q['p'] = p; q['n'][:, :3] = n; q['t'] = np.c_[a / np.linalg.norm(a, axis=1, keepdims=True), np.ones(len(p))]; q['uv'] = uv; q['pal'] = pal; s.V.append(q); s.I.append(t.ravel() + s.n); s.n += len(p)
        def done(s): return np.concatenate(s.V), np.concatenate(s.I)
    # a rice ball in its foil: rounded triangle with soft edges, the printed side to the front
    half = [(.0325, 0), (.0375, .0018), (.0398, .0065), (.0392, .0125), (.0135, .0545), (.0095, .0588), (.004, .0608)]; o = np.array(half + [(-x, y) for x, y in half[::-1]]); k = len(o); c = o.mean(0); g = np.roll(o, -1, 0) - np.roll(o, 1, 0); out = np.c_[g[:, 1], -g[:, 0]]; out /= np.linalg.norm(out, axis=1, keepdims=True); b = Piece()
    if (out * (o - c)).sum() < 0: out = -out
    inner = o - out * .003; flat = lambda p: np.c_[(p[:, 0] + .04) / .08, 1 - p[:, 1] / .061]; z0, z1 = -.0145, .0138; b.add(np.c_[inner, np.full(k, z0)], [0, 0, -1], [v for i in range(1, k - 1) for v in (0, i, i + 1)], flat(inner))
    ring = lambda i, w: [v for a in range(k) for e in [(a + 1) % k] for v in (a, e, e + k, a, e + k, a + k)]; b.add(np.r_[np.c_[inner, np.full(k, z0)], np.c_[o, np.full(k, z0 + .003)]], np.r_[np.c_[out * .35, np.full(k, -1.)], np.c_[out, np.full(k, -.35)]], ring(0, 0), np.r_[flat(inner), np.clip(flat(o), 0, 1)])
    run = np.arange(k) % 2; b.add(np.r_[np.c_[o, np.full(k, z0 + .003)], np.c_[o, np.full(k, z1)]], np.r_[np.c_[out, np.full(k, -.2)], np.c_[out, np.zeros(k)]], ring(0, 0), np.r_[np.c_[np.full(k, .02), .03 + run * .16], np.c_[np.full(k, .18), .03 + run * .16]]); b.add(np.c_[o, np.full(k, z1)], [0, 0, 1], [v for i in range(1, k - 1) for v in (0, i, i + 1)], np.c_[.02 + .05 * run, .03 + .1 * run]); v, ix = b.done(); save(os.path.join(shops, 'SM_item_onigiri.smesh'), v, ix, [('Shop_Fresh_Onigiri', 0, len(ix))])
    # a sandwich: the cut side with its layers to the front, behind it the slope of the bread
    def wedge(x, y0, grow):
        a, e, h, r = -.0215 - grow, .0215 + grow, .0735 + grow, .0045 + grow; b = Piece(); L = [(a, y0), (a + .011, h), (a + .015, h + .001), (e, y0)]
        for i, (n, uv) in enumerate((((0, .15, -1), (0, 0, 1, 1)), ((0, 1, -.2), (.1, .02, .9, .05)), ((0, .45, 1), (.05, .02, .95, .10)))): (za, ya), (zb, yb) = L[i], L[i + 1]; b.add([(-x, ya, za), (x, ya, za), (x, yb, zb), (-x, yb, zb)], n, [0, 1, 2, 0, 2, 3], [(uv[0], uv[3]), (uv[2], uv[3]), (uv[2], uv[1]), (uv[0], uv[1])] if i == 0 else [(uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3])])
        for s in (-1, 1): b.add([(s * x, y, z) for z, y in L], [s, 0, 0], [0, 1, 2, 0, 2, 3], [(.1, .10), (.13, .02), (.16, .02), (.3, .10)])
        return b.done()
    v, ix = wedge(.054, 0, 0); save(os.path.join(shops, 'SM_item_sand.smesh'), v, ix, [('Shop_Fresh_Sand', 0, len(ix))]); v, ix = wedge(.0565, -.0005, .0012); v['uv'] = 0; save(os.path.join(shops, 'SM_item_sand__glass.smesh'), v, ix, [('Shop_Glass_103', 0, len(ix))])
    f = os.path.join(shops, 'SM_item_bento.smesh'); v, ix, parts = load(f)
    if parts[1][0] == 'Shop_Label_105': u = np.unique(ix[parts[1][1]:parts[1][1] + parts[1][2]]); v['uv'][u, 0] /= .62; parts[1] = ('Shop_Fresh_Bento', *parts[1][1:]); save(f, v, ix, parts)
    f = os.path.join(shops, 'SM_item_gondola.smesh'); v, ix, parts = load(f); n0, n1 = 288, sum(n for s, a, n in parts if not s.startswith('Shop_Fresh_')); v, ix, parts = v[:n0], ix[:n1], [x for x in parts if not x[0].startswith('Shop_Fresh_')]
    for slot, x, y0, y1, z in (('Shop_Fresh_Poster', -.43, .16, 1.44, .4185), ('Shop_Fresh_Header', .43, 1.328, 1.436, .3975)): # a poster behind, a sign above the top shelf in front
        b = Piece(); b.add([(-x, y0, z), (x, y0, z), (x, y1, z), (-x, y1, z)], [0, 0, 1 if x < 0 else -1], [0, 1, 2, 0, 2, 3], [(0, 1), (1, 1), (1, 0), (0, 0)]); w, i = b.done(); parts.append((slot, len(ix), len(i))); v, ix = np.concatenate([v, w]), np.r_[ix, i + len(v)]
    save(f, v, ix, parts)
    for name in ('center', 'all'): # every free shelf shows another poster
        f = os.path.join(HOME, 'Layouts~', name + '.json')
        if not os.path.exists(f): continue
        m = json.load(open(f))
        for s in m['shops']:
            for g in s['goods']:
                if g['mesh'] == 'SM_item_gondola': g['article'] = [(s['index'] * 5 + i * 7) % 24 for i in range(g['count'])]
        json.dump(m, open(f, 'w'), separators=(',', ':'))
    print('food: rice balls, sandwiches and lunch boxes with their own pictures')

# the list of the models says what the files hold now
f = os.path.join(plans, 'models.json'); m = json.load(open(f)); files = {n[:-6]: os.path.join(r, n) for r, _, l in os.walk(os.path.join(HOME, 'Models')) for n in l if n.endswith('.smesh')}; new = 0
for x in m['models']:
    if x['name'] not in files: continue
    with open(files[x['name']], 'rb') as h: _, _, ni, _, k = struct.unpack('<5I', h.read(24)[4:]); box = struct.unpack('<6f', h.read(24)); slots = [h.read(struct.unpack('<3I', h.read(12))[2]).decode() for _ in range(k)]
    if slots != x['slots'] or ni // 3 != x['triangles']: new += 1; x.update(slots=slots, triangles=ni // 3, min=[round(v, 4) for v in box[:3]], max=[round(v, 4) for v in box[3:]])
json.dump(m, open(f, 'w'), separators=(',', ':')); print(f'{new} models changed in the list')
