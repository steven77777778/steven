"""People and cars of the web version -> files for Unity.

    python -I people.py <shibuya-immersive/public/data> <world pack> <Unity project> [people] [textures] [nav] [cars]

Needs numpy, scipy, Pillow. Meshes go to Assets/Shibuya/People/*.sman (read by Editor/ShibuyaPeopleImport.cs), one file for each face, with five levels of detail.
Space: metres, Y up, left handed. Bodies are mirrored in X, so that they look along +Z like everything in Unity; positions in the city are mirrored in Z."""
import base64, gzip, io, json, os, re, struct, sys, zlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
DATA, WORLD, OUT = (os.path.abspath(a) for a in sys.argv[1:4]); WHAT = sys.argv[4:] or ['people', 'textures', 'nav', 'cars']; HOME = os.path.join(OUT, 'Assets', 'Shibuya', 'People')
T = dict(u8='u1', i8='i1', i16='<i2', u16='<u2', u32='<u4', i32='<i4', f32='<f4')
class Pak:
    def __init__(s, name):
        t = open(os.path.join(DATA, name + '.js'), encoding='utf-8').read(); q = max(re.findall(r'[A-Za-z0-9+/=]{1000,}', t), key=len); s.b = base64.b64decode(q); n = struct.unpack('<I', s.b[4:8])[0]; h = json.loads(s.b[8:8 + n]); s.meta, s.blobs, s.base = h['meta'], h['blobs'], 8 + n; assert s.b[:4] == b'SPK1'
    def raw(s, k): o, n, _, r = s.blobs[k]; d = s.b[s.base + o:s.base + o + n]; return zlib.decompress(d, -15) if r else d
    def arr(s, k): return np.frombuffer(s.raw(k), T[s.blobs[k][2]])
    def image(s, k): from PIL import Image; return np.asarray(Image.open(io.BytesIO(s.raw(k))).convert('RGB'))
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)

# ------------------------------------------------------------------ bodies
def rounder(P, N, U, S, W, K, I):
    """one round of curved subdivision: new points bulge towards the surface that the normals describe"""
    key = np.unique(np.round(P * 32767 / 2).astype('i8'), axis=0, return_inverse=True)[1].ravel(); sn = np.zeros((key.max() + 1, 3)); np.add.at(sn, key, N); sn = unit(sn)[key]
    E = np.sort(np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), axis=1); e, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.ravel(); a, b = e.T; d = P[b] - P[a]; bulge = (K[a] < 2)[:, None] / 8
    p = (P[a] + P[b]) / 2 - bulge * ((d * sn[a]).sum(1, keepdims=True) * sn[a] - (d * sn[b]).sum(1, keepdims=True) * sn[b]); M = np.zeros((len(e), 52)); r = np.arange(len(e))
    for q in range(4): np.add.at(M, (r, S[a, q]), W[a, q]); np.add.at(M, (r, S[b, q]), W[b, q])
    s = np.argsort(-M, axis=1)[:, :4]; w = np.take_along_axis(M, s, 1); w /= w.sum(1, keepdims=True); n = len(P); m = len(I); ab, bc, ca = (n + inv[k * m:(k + 1) * m] for k in range(3)); A, B, C = I.T
    return np.concatenate([P, p]), np.concatenate([N, unit(N[a] + N[b])]), np.concatenate([U, (U[a] + U[b]) / 2]), np.concatenate([S, s]), np.concatenate([W, w]), np.concatenate([K, K[a]]), np.concatenate([np.stack(t, 1) for t in ((A, ab, ca), (ab, B, bc), (ca, bc, C), (ab, bc, ca))])
def bodies():
    p = Pak('people'); os.makedirs(HOME, exist_ok=True); chars = []
    for c in p.meta['chars']:
        k = c['id']; U = p.arr(k + '.uv').reshape(-1, 2) / 65535.; U[:, 1] = 1 - U[:, 1]; S = p.arr(k + '.si').reshape(-1, 4).astype('i8'); W = p.arr(k + '.sw').reshape(-1, 4) / 255.; W /= W.sum(1, keepdims=True); ix = p.arr(k + '.ix').astype('i8')
        for v, (pk, nk) in enumerate((('.p', '.n'), ('.pb', '.nb'))):
            q = p.arr(k + pk).reshape(-1, 4) / 32767.; K = np.floor(q[:, 3] * 4 + .5).astype('i8'); P = q[:, :3] * 2 * (-1, 1, 1); N = unit(p.arr(k + nk).reshape(-1, 4)[:, :3] / 127. * (-1, 1, 1)); I0 = [ix[a:a + n].reshape(-1, 3)[:, ::-1] for a, n in c['lod']]; full = (P, N, U, S, W, K)
            levels = [rounder(*full, I0[0])] + [(*full, i) for i in I0]
            with open(os.path.join(HOME, f"{k}{'ab'[v]}.sman"), 'wb') as f:
                f.write(b'SMAN' + struct.pack('<2I', 1, len(levels)))
                for P_, N_, U_, S_, W_, K_, I_ in levels:
                    kind = K_[I_[:, 0]]; parts = [I_[kind == j] for j in range(3)]; I_ = np.concatenate(parts); used, i = np.unique(I_, return_inverse=True); w = np.round(W_[used] * 255).astype('i8'); w[:, 0] += 255 - w.sum(1)
                    f.write(struct.pack('<4I', len(used), *(len(t) * 3 for t in parts)) + P_[used].astype('<f4').tobytes() + N_[used].astype('<f4').tobytes() + U_[used].astype('<f4').tobytes() + S_[used].astype('u1').tobytes() + w.astype('u1').tobytes() + i.astype('<u4').tobytes())
        chars.append(dict(id=k, female=c['f'], top=c['top'], bottom=c['bot'], strands=c['op'], hair=[x for v in c['hair'] for r in v for x in r]))
    a = p.arr('anim').reshape(-1, 7).copy(); a[:, [1, 2, 4]] *= -1 # mirrored in X: quaternion y and z, offset x
    open(os.path.join(HOME, 'motion.bytes'), 'wb').write(a.astype('<i2').tobytes())
    dump = dict(rows=p.meta['rows'], bones=p.meta['bones'], chars=chars, clips=[dict(kind=c['k'], female=c['f'], name=c['n'], start=c['s'], count=c['c'], fps=c['fps'], speed=c['v'], swing=c['pp']) for c in p.meta['clips']], jointsF=[x for j in p.meta['joints']['f'] for x in (-j[0], j[1], j[2])], jointsM=[x for j in p.meta['joints']['m'] for x in (-j[0], j[1], j[2])])
    json.dump(dump, open(os.path.join(HOME, 'cast.json'), 'w'), separators=(',', ':')); print(f"{len(chars)} bodies with two faces each, {len(a) // 52} poses")
def pictures(k):
    from PIL import Image; name = f'people_t{k}'; p = Pak(name); d = os.path.join(HOME, 'Textures'); os.makedirs(d, exist_ok=True); save = lambda a, n: Image.fromarray(a).save(os.path.join(d, n + '.png'), compress_level=2)
    for key in p.blobs:
        who, kind = key.rsplit('_', 1); a = p.image(key)
        if kind in ('bc', 'hc'): save(a, f'{who}_{kind[0].upper()}_BC')
        elif kind in ('bn', 'hn'): w = a.shape[1] // 2; x, y = a[:, :w, 0], a[:, w:, 0]; n = np.stack([x, y], -1) / 127.5 - 1; z = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1)); save(np.stack([x, y, np.round(z * 127.5 + 127.5).astype('u1')], -1), f'{who}_{kind[0].upper()}_N') # +Y is up in the picture
        elif kind in ('bm', 'hm'): w = a.shape[1] // 3; save(np.stack([a[:, j * w:(j + 1) * w, 0] for j in range(3)], -1), f'{who}_{kind[0].upper()}_M')
        else: w = a.shape[1] // 2; t, c = a[:, :w, 0], a[:, w:, 0]; save(np.stack([t, c, np.zeros_like(t)], -1), f'{who}_Hair')
    return len(p.blobs)

# ------------------------------------------------------------------ where one can walk
def nav():
    from scipy import ndimage; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra
    raw = open(WORLD, 'rb').read(); raw = gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw; n = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + n]); o, l = H['grid']['d']; g = np.frombuffer(raw, 'u1', l, 4 + n + o).copy(); w, h = H['grid']['w'], H['grid']['h']; g = g.reshape(h, w); X0, _, Z0, _ = H['bounds']
    cx, cz = X0 + (np.arange(w) + .5) / 2, Z0 + (np.arange(h) + .5) / 2
    for x, z, r, *_ in H['solids']: r = max(r, .26); i, j = np.abs(cx - x) < r, np.abs(cz - z) < r; J, I = np.nonzero(np.outer(j, i) & (np.hypot(cx[None] - x, cz[:, None] - z) < r)); g[J, I] |= 128
    bad = (g == 0) | (g & 128 > 0); sdf = ndimage.distance_transform_edt(~bad) * .5; nw, nh = w // 2, h // 2; q = g.reshape(nh, 2, nw, 2).transpose(0, 2, 1, 3).reshape(nh, nw, 4); b = (q == 0) | (q & 128 > 0); t = np.where(b, 0, np.where(q == 2, .5, q)).max(-1); ng = np.where((b.sum(-1) > 1) | (t < 1), 0, t).astype('u1'); s = sdf[1::2, 1::2]; near = np.where(s < .7, 5, np.where(s < 1.3, 2, np.where(s < 2.1, 1, 0)))
    dests = [[37.5, 44], [11, 46], [-172, -98.5], [-118, -76], [-63, -58], [-124, -6], [-204, 27], [-205, -67.5], [13.5, -92], [32, -88], [116, 14], [112, -8], [-43, 58], [17.6, -24], [-26, -31], [-66, 11.5], [-101, -20], [-84, 9.5]]; cell = lambda x, z: (int(np.floor(z - Z0)), int(np.floor(x - X0)))
    def snap(x, z):
        for r in np.arange(0, 12, .5):
            for a in range(12):
                p = x + np.cos(a * .5236) * r, z + np.sin(a * .5236) * r; j, i = cell(*p)
                if 0 <= i < nw and 0 <= j < nh and ng[j, i] in (1, 2, 4, 5): return p
        return x, z
    dests = [snap(*d) for d in dests]; cost = 1 + near * .32 + np.where(ng == 6, .25, 0); idx = np.arange(nw * nh).reshape(nh, nw); A, B, C = [], [], []
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        y0, y1, x0, x1 = max(0, -dy), nh - max(0, dy), max(0, -dx), nw - max(0, dx); a, c = (slice(y0, y1), slice(x0, x1)), (slice(y0 + dy, y1 + dy), slice(x0 + dx, x1 + dx)); ok = (ng[a] > 0) & (ng[c] > 0)
        if dx and dy: ok &= (ng[y0:y1, x0 + dx:x1 + dx] > 0) & (ng[y0 + dy:y1 + dy, x0:x1] > 0)
        A.append(idx[a][ok]); B.append(idx[c][ok]); C.append(cost[c][ok] * (1.41421 if dx and dy else 1))
    F = dijkstra(coo_matrix((np.concatenate(C), (np.concatenate(A), np.concatenate(B))), (nw * nh,) * 2).tocsr(), indices=[idx[cell(*d)] for d in dests]); F = np.where(np.isfinite(F), np.minimum(np.round(F * 64), 65534), 65535).astype('<u2').reshape(-1, nh, nw)
    with open(os.path.join(HOME, 'ground.bytes'), 'wb') as f: # rows run along +Z of Unity
        f.write(struct.pack('<3I2f', w, h, len(dests), X0, -(Z0 + h / 2))); f.write(np.array([[x, -z] for x, z in dests], '<f4').tobytes()); f.write(g[::-1].tobytes()); f.write(np.minimum(np.round(sdf[::-1] * 20), 255).astype('u1').tobytes()); f.write(F[:, ::-1].tobytes())
    print(f'ground {w} x {h} half metres, {len(dests)} destinations, {(F < 65535).mean():.0%} of the area within reach; crossings {(g & 127 == 3).sum() // 4} m2')

def main():
    os.makedirs(HOME, exist_ok=True)
    if 'people' in WHAT: bodies()
    if 'nav' in WHAT: nav()
    if 'textures' in WHAT:
        with ProcessPoolExecutor(4) as ex: print(sum(ex.map(pictures, range(4))), 'textures')
if __name__ == '__main__': main()
