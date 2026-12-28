import * as THREE from 'three';
import worldUrl from '../assets/world.bin?url';
import signsUrl from '../assets/signs.webp?url';
import adsUrl from '../assets/ads.webp?url';
import roomsUrl from '../assets/rooms.webp?url';
import facesUrl from '../assets/faces.webp?url';
import foliageUrl from '../assets/foliage.webp?url';
const SURFACE = import.meta.glob('../assets/surface/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export interface PackMesh { c: string; k: string; geo: THREE.BufferGeometry }
export interface World {
  head: any; meshes: PackMesh[]; volA: THREE.Data3DTexture; volB: THREE.Data3DTexture; volC: THREE.Data3DTexture; grid: Uint8Array; height: Uint8Array;
}
export interface Textures { signs: THREE.Texture; ads: THREE.Texture; rooms: THREE.Texture; faces: THREE.Texture; foliage: THREE.Texture; gAlb: THREE.DataArrayTexture; gNor: THREE.DataArrayTexture; gOrm: THREE.DataArrayTexture; wAlb: THREE.DataArrayTexture; wNor: THREE.DataArrayTexture; wOrm: THREE.DataArrayTexture }

async function bytes(url: string): Promise<Uint8Array> {
  if (url.startsWith('data:')) { const s = atob(url.slice(url.indexOf(',') + 1)); const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}
async function gunzip(u: Uint8Array): Promise<Uint8Array> { return new Uint8Array(await new Response(new Blob([u as any]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }

/** Tactile paving is modelled flush with the sidewalk, so the two fight for the same depth. The real tiles stand proud by a few millimetres. */
function liftTactile(g: THREE.BufferGeometry) { const p = g.getAttribute('position'), k = g.getAttribute('aG'); for (let i = 0; i < p.count; i++) if (Math.floor(k.getX(i) / 16 + 0.5) === 6 && p.getY(i) > 0.12) p.setY(i, p.getY(i) + 0.006); }
/** The whole carriageway is two triangles several hundred metres long. Interpolating depth across them loses enough precision to
 * swallow the lane markings 2 cm above, so long edges are halved until none exceeds `max` metres in the city, more further out. The limit belongs to the edge, so neighbours
 * split at the same point and no cracks appear. */
function refine(g: THREE.BufferGeometry, max: number) {
  const names = Object.keys(g.attributes), src = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute), rows = src.map((a) => Array.from(a.array as ArrayLike<number>)), pi = names.indexOf('position'), P = rows[pi], mid = new Map<string, number>(), out: number[] = []; let n = src[0].count; const base = n;
  const len = (a: number, b: number) => { const x = Math.abs(P[a * 3] + P[b * 3]) / 2, z = Math.abs(P[a * 3 + 2] + P[b * 3 + 2]) / 2; return Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) / (max * (1 + Math.max(0, Math.max(x, z) - 200) / 60)); }; const half = (a: number, b: number) => { const k = a < b ? a + '_' + b : b + '_' + a; let m = mid.get(k); if (m === undefined) { m = n++; mid.set(k, m); rows.forEach((r, i) => { const c = src[i].itemSize, whole = i !== pi; for (let j = 0; j < c; j++) { const v = (r[a * c + j] + r[b * c + j]) / 2; r.push(whole ? Math.round(v) : v); } }); } return m; };
  const st: number[] = Array.from(g.index!.array); while (st.length) { const c = st.pop()!, b = st.pop()!, a = st.pop()!, ab = len(a, b), bc = len(b, c), ca = len(c, a), m = Math.max(ab, bc, ca); if (m <= 1) out.push(a, b, c); else if (m === ab) { const q = half(a, b); st.push(a, q, c, q, b, c); } else if (m === bc) { const q = half(b, c); st.push(a, b, q, a, q, c); } else { const q = half(c, a); st.push(a, b, q, q, b, c); } }
  if (n === base) return; names.forEach((name, i) => { const T = src[i].array.constructor as any; g.setAttribute(name, new THREE.BufferAttribute(new T(rows[i]), src[i].itemSize, src[i].normalized)); }); g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1));
}

const FM: Record<string, string> = { position: 'position', normal: 'normal', uv: 'uv' };
export async function loadWorld(): Promise<World> {
  const raw = await gunzip(await bytes(worldUrl)); const dv = new DataView(raw.buffer, raw.byteOffset); const hl = dv.getUint32(0, true); const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))); const base = 4 + hl; const sub = (r: number[]) => raw.subarray(base + r[0], base + r[0] + r[1]);
  const un16 = (u: Uint8Array, n: number, c: number) => { const o = new Uint16Array(n * c); for (let k = 0; k < n; k++) { const lo = k * 2 * c, hi = lo + c; let q = 0; for (let i = 0; i < c; i++) { const z = u[lo + i] | (u[hi + i] << 8); q = (q + (z & 1 ? ~(z >> 1) : z >> 1)) & 0xffff; o[i * n + k] = q; } } return o; };
  const un8 = (u: Uint8Array, n: number, c: number) => { const o = new Uint8Array(n * c); for (let k = 0; k < n; k++) { let q = 0; for (let i = 0; i < c; i++) { q = (q + u[k * c + i]) & 255; o[i * n + k] = q; } } return o; };
  const meshes: PackMesh[] = head.meshes.map((m: any) => {
    const g = new THREE.BufferGeometry(); const c = m.n;
    for (const [name, [t, n, off, len]] of Object.entries<any>(m.a)) {
      const u = sub([off, len]);
      if (t === 'p') { const q = un16(u, 3, c), f = new Float32Array(c * 3); for (let i = 0; i < f.length; i++) f[i] = q[i] * m.s + m.o[i % 3]; g.setAttribute('position', new THREE.BufferAttribute(f, 3)); }
      else if (t === 'n') g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(un8(u, 3, c).buffer), 3, true));
      else if (t === 'b') g.setAttribute(name, new THREE.BufferAttribute(un8(u, n, c), n, false));
      else if (t === 'm') { const q = un16(u, n, c), f = new Float32Array(q.length); for (let i = 0; i < f.length; i++) f[i] = (q[i] > 32767 && q[i] > 60000 ? q[i] - 65536 : q[i]) / 64; g.setAttribute(FM[name] ?? name, new THREE.BufferAttribute(f, n)); }
      else g.setAttribute(FM[name] ?? name, new THREE.BufferAttribute(un16(u, n, c), n, name === 'uv'));
    }
    const vi = sub(m.x), idx = c > 65535 ? new Uint32Array(m.i) : new Uint16Array(m.i); let p = 0, q = 0; for (let i = 0; i < m.i; i++) { let s = 0, v = 0, b = 0; do { b = vi[p++]; v |= (b & 127) << s; s += 7; } while (b & 128); q += v & 1 ? -((v + 1) >> 1) : v >> 1; idx[i] = q; }
    g.setIndex(new THREE.BufferAttribute(idx, 1)); if (m.c === 'ground') { liftTactile(g); refine(g, 20); } g.computeBoundingSphere(); return { c: m.c, k: m.k, geo: g };
  });
  const vol = (r: number[]) => { const [x, y, z] = head.vol.n; const t = new THREE.Data3DTexture(new Uint8Array(sub(r)), x, y, z); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  return { head, meshes, volA: vol(head.vol.a), volB: vol(head.vol.b), volC: vol(head.vol.c), grid: un8Id(sub(head.grid.d)), height: un8Id(sub(head.grid.z)) };
}
const un8Id = (u: Uint8Array) => new Uint8Array(u);

async function bitmap(url: string) { const b = await bytes(url); return createImageBitmap(new Blob([b as any], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
/** Packs the ground or wall layers into three texture arrays. Each data channel is a greyscale tile of its own (see tools/surfaces.py) and the files
 * are decoded one after another, so the peak stays at a single layer. `shift` halves the 2K ground / 1K wall scans that many times. */
async function surface(set: string, layers: number, full: number, shift: number, aniso: number, tick: () => void) {
  const s = full >> shift, n = s * s * 4, alb = new Uint8Array(n * layers), nor = new Uint8Array(n * layers), orm = new Uint8Array(n * layers);
  const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high';
  const tiles = async (kind: string, l: number, count: number) => { const bm = await bitmap(SURFACE[`../assets/surface/${set}_${l}_${kind}.webp`]), w = bm.width, out: Uint8ClampedArray[] = []; for (let i = 0; i < count; i++) { x.drawImage(bm, 0, i * w, w, w, 0, 0, s, s); out.push(x.getImageData(0, 0, s, s).data); } bm.close(); return out; };
  for (let l = 0; l < layers; l++) {
    const at = l * n; alb.set((await tiles('a', l, 1))[0], at);
    const [nx, ny] = await tiles('n', l, 2); for (let i = 0; i < n; i += 4) { const a = nx[i] / 127.5 - 1, b = ny[i] / 127.5 - 1; nor[at + i] = nx[i]; nor[at + i + 1] = ny[i]; nor[at + i + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - a * a - b * b)); nor[at + i + 3] = 255; }
    const [r, h, o] = await tiles('m', l, 3); for (let i = 0; i < n; i += 4) { orm[at + i] = r[i]; orm[at + i + 1] = h[i]; orm[at + i + 2] = o[i]; orm[at + i + 3] = 255; }
    tick();
  }
  return [alb, nor, orm].map((data, k) => {
    const t = new THREE.DataArrayTexture(data, s, s, layers); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (k === 0) t.colorSpace = THREE.SRGBColorSpace;
    t.onUpdate = () => { (t.image as any).data = null; t.onUpdate = null; }; t.needsUpdate = true; return t; // the GPU owns it now: hands back up to 288 MB of main memory
  });
}
/** `shift`: 0 = 2K scans for a discrete GPU, 1 = 1K, 2 = 512 px for phones */
export async function loadTextures(lo: boolean, shift: number, aniso: number, tick: () => void): Promise<Textures> {
  const tex = async (url: string, max: number, srgb = true) => {
    let bm: any = await bitmap(url); if (bm.width > max) { const h = Math.round((bm.height * max) / bm.width); const c = document.createElement('canvas'); c.width = max; c.height = h; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, max, h); bm.close(); bm = c; }
    const t = new THREE.Texture(bm); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; tick(); return t;
  };
  const [signs, ads, rooms, faces, foliage, [a, b, c], [d, e, f]] = await Promise.all([tex(signsUrl, lo ? 2048 : 4096), tex(adsUrl, lo ? 2048 : 4096), tex(roomsUrl, lo ? 1152 : 2304), tex(facesUrl, 768), tex(foliageUrl, lo ? 512 : 1024), surface('ground', 4, 2048, shift, aniso, tick), surface('wall', 8, 1024, shift, aniso, tick)]);
  return { signs, ads, rooms, faces, foliage, gAlb: a, gNor: b, gOrm: c, wAlb: d, wNor: e, wOrm: f };
}
