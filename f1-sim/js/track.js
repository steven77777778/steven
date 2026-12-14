// Circuit generation: spline sampling, track-side features, meshes and spatial queries.
import * as THREE from 'three';
import { CONTROL, LAYOUT_SCALE } from './layout.js';
import * as TX from './textures.js';
import { lit } from './registry.js';

export const HALF_W = 7;
export const KERB_W = 1.5;
export const SURF = { ROAD: 0, KERB: 1, GRASS: 2, GRAVEL: 3, RUNOFF: 4 };
const LEFT = 0, RIGHT = 1;
const SIGN = [-1, 1];

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function grassColor(x, z, out) {
  const n = TX.fbm2(x * 0.004, z * 0.004, 3, 5);
  const m = TX.fbm2(x * 0.03, z * 0.03, 2, 6);
  const dry = smoothstep(0.55, 0.75, n);
  out[0] = 0.78 + m * 0.18 + dry * 0.25;
  out[1] = 0.86 + m * 0.16 + dry * 0.05;
  out[2] = 0.62 + m * 0.1;
  return out;
}

export class Track {
  constructor() {
    this.group = new THREE.Group();
    this.sample();
    this.analyse();
    this.sides();
  }

  // ---------------------------------------------------------------- sampling
  sample() {
    const S = LAYOUT_SCALE;
    const pts = CONTROL.map(([x, z, y]) => new THREE.Vector3(x * S, y, z * S));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    const L0 = curve.getLength();
    let N = Math.round(L0 / 2);
    let P = curve.getSpacedPoints(N).slice(0, N);
    // rotate so that index 0 is the start/finish line (on the main straight)
    let best = 0, bd = 1e9;
    P.forEach((p, i) => { const d = (p.x - 60) ** 2 + p.z ** 2; if (d < bd) { bd = d; best = i; } });
    P = P.slice(best).concat(P.slice(0, best));
    this.N = N;
    // horizontal arc length
    let L = 0;
    for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N]; L += Math.hypot(b.x - a.x, b.z - a.z); }
    this.length = L;
    this.ds = L / N;
    const f = () => new Float32Array(N);
    this.px = f(); this.py = f(); this.pz = f();
    this.tx = f(); this.tz = f(); this.nx = f(); this.nz = f();
    this.k = f(); this.grade = f(); this.vcurv = f(); this.speed = f();
    for (let i = 0; i < N; i++) { this.px[i] = P[i].x; this.py[i] = P[i].y; this.pz[i] = P[i].z; }
    // smooth elevation
    for (let pass = 0; pass < 3; pass++) this.py = this.blur(this.py, 6);
    const W = (i) => (i % N + N) % N;
    const theta = f();
    for (let i = 0; i < N; i++) {
      const a = W(i - 1), b = W(i + 1);
      let dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a];
      const l = Math.hypot(dx, dz); dx /= l; dz /= l;
      this.tx[i] = dx; this.tz[i] = dz; this.nx[i] = -dz; this.nz[i] = dx;
      theta[i] = Math.atan2(dz, dx);
      this.grade[i] = (this.py[b] - this.py[a]) / (2 * this.ds);
      this.vcurv[i] = (this.py[b] - 2 * this.py[i] + this.py[a]) / (this.ds * this.ds);
    }
    for (let i = 0; i < N; i++) {
      let d = theta[W(i + 1)] - theta[W(i - 1)];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      this.k[i] = d / (2 * this.ds);
    }
    this.k = this.blur(this.blur(this.k, 3), 3);
    this.vcurv = this.blur(this.vcurv, 8);
  }

  blur(arr, r) {
    const N = arr.length, out = new Float32Array(N);
    let acc = 0;
    for (let j = -r; j <= r; j++) acc += arr[(j + N) % N];
    for (let i = 0; i < N; i++) {
      out[i] = acc / (2 * r + 1);
      acc += arr[(i + r + 1) % N] - arr[(i - r + N) % N];
    }
    return out;
  }
  W(i) { const N = this.N; return ((i % N) + N) % N; }

  // ------------------------------------------------------- speed & corners
  analyse() {
    const N = this.N, ds = this.ds;
    const mu = 1.55, g = 9.81, c = 0.5 * 1.225 * 4.2 / 860;
    const v = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const R = 1 / Math.max(1e-5, Math.abs(this.k[i]));
      const den = 1 - mu * c * R;
      v[i] = den > 0.05 ? Math.min(95, Math.sqrt(mu * g * R / den)) : 95;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 2 * N; i >= 0; i--) { const a = i % N, b = (i + 1) % N; v[a] = Math.min(v[a], Math.sqrt(v[b] ** 2 + 2 * 32 * ds)); }
      for (let i = 0; i <= 2 * N; i++) { const a = (i + 1) % N, b = i % N; v[a] = Math.min(v[a], Math.sqrt(v[b] ** 2 + 2 * 9 * ds)); }
    }
    this.speed = v;
    // corners: runs of significant curvature
    const th = 1 / 170;
    const corners = [];
    let i0 = 0;
    while (Math.abs(this.k[i0]) > th) i0++;
    let inRun = false, start = 0;
    for (let n = 1; n <= N; n++) {
      const i = (i0 + n) % N;
      const on = Math.abs(this.k[i]) > th;
      if (on && !inRun) { inRun = true; start = i0 + n; }
      if (!on && inRun) {
        inRun = false;
        const a = start, b = i0 + n - 1;
        let sum = 0, minV = 999, kmax = 0, apex = a;
        for (let j = a; j <= b; j++) { const w = j % N; sum += this.k[w]; if (v[w] < minV) minV = v[w]; if (Math.abs(this.k[w]) > kmax) { kmax = Math.abs(this.k[w]); apex = w; } }
        corners.push({ a: a % N, b: b % N, len: b - a + 1, dir: Math.sign(sum), minV, kmax, apex });
      }
    }
    corners.sort((p, q) => p.a - q.a);
    this.corners = corners;
    // merged list for labelling (neighbouring runs in the same direction form one turn)
    const named = [];
    for (const c of corners) {
      const prev = named[named.length - 1];
      if (prev && prev.dir === c.dir && c.a - prev.b < 30 / ds) { prev.b = c.b; if (c.kmax > prev.kmax) { prev.kmax = c.kmax; prev.apex = c.apex; } }
      else if (c.kmax > 1 / 135) named.push({ ...c });
    }
    this.turns = named;
  }

  // ---------------------------------------- per-side walls, kerbs and surfaces
  sides() {
    const N = this.N, ds = this.ds;
    const wall = [new Float32Array(N).fill(16), new Float32Array(N).fill(16)];
    const kerb = [new Uint8Array(N), new Uint8Array(N)];
    const surf = [new Uint8Array(N).fill(SURF.GRASS), new Uint8Array(N).fill(SURF.GRASS)];
    const W = (i) => this.W(i);
    const S = (m) => Math.round(m / ds);
    for (const c of this.corners) {
      const outside = c.dir > 0 ? LEFT : RIGHT, inside = 1 - outside;
      const tight = c.kmax > 1 / 50;
      const runoff = HALF_W + Math.min(48, 16 + (95 - c.minV) * 0.15 + (c.kmax > 1 / 120 ? 14 : 4));
      for (let j = c.a - S(30); j <= c.b + S(90); j++) {
        const w = W(j);
        wall[outside][w] = Math.max(wall[outside][w], runoff);
        if (j >= c.a - S(10) && j <= c.b + S(60)) surf[outside][w] = tight ? SURF.RUNOFF : SURF.GRAVEL;
      }
      for (let j = c.a - S(6); j <= c.b + S(6); j++) kerb[inside][W(j)] = 1;
      const exitStart = c.a + Math.floor(c.len * 0.45);
      for (let j = exitStart; j <= c.b + S(18); j++) kerb[outside][W(j)] = 1;
      if (c.kmax > 1 / 90) for (let j = c.a - S(14); j <= c.a + S(4); j++) kerb[outside][W(j)] = 1; // entry kerb
    }
    // pit straight: pit wall left, pit lane asphalt behind
    this.pit = { a: -S(170), b: S(130) };
    for (let j = this.pit.a; j <= this.pit.b; j++) { const w = W(j); wall[LEFT][w] = 12; surf[LEFT][w] = SURF.RUNOFF; }
    for (const s of [LEFT, RIGHT]) for (let p = 0; p < 3; p++) wall[s] = this.blur(wall[s], 12);
    for (let j = this.pit.a + 6; j <= this.pit.b - 6; j++) wall[LEFT][W(j)] = 12;

    // proximity of other parts of the circuit
    const near = new Float32Array(N).fill(1e9);
    const skip = S(260);
    for (let i = 0; i < N; i += 1) {
      for (let j = 0; j < N; j += 2) {
        let di = Math.abs(i - j); di = Math.min(di, N - di);
        if (di < skip) continue;
        const d = (this.px[i] - this.px[j]) ** 2 + (this.pz[i] - this.pz[j]) ** 2;
        if (d < near[i]) near[i] = d;
      }
      near[i] = Math.sqrt(near[i]);
    }
    const ribbon = [new Float32Array(N), new Float32Array(N)];
    for (const s of [LEFT, RIGHT]) {
      for (let i = 0; i < N; i++) {
        let lim = near[i] * 0.5 - 3;
        // inner side of a curve: avoid folding of the ribbon
        const k = this.k[i];
        const innerSide = k > 0 ? RIGHT : LEFT;
        if (s === innerSide && Math.abs(k) > 1e-4) lim = Math.min(lim, 0.8 / Math.abs(k));
        let r = Math.min(wall[s][i] + 14, lim);
        if (s === LEFT && i >= 0 && (i <= this.pit.b || i >= N + this.pit.a)) r = Math.min(lim, 30);
        ribbon[s][i] = Math.max(HALF_W + 4, r);
      }
      // ribbon must vary smoothly; take a running min then blur
      const rm = new Float32Array(N);
      for (let i = 0; i < N; i++) { let m = 1e9; for (let j = -8; j <= 8; j++) m = Math.min(m, ribbon[s][W(i + j)]); rm[i] = m; }
      ribbon[s] = this.blur(this.blur(rm, 6), 6);
      for (let i = 0; i < N; i++) wall[s][i] = Math.max(HALF_W + 2.5, Math.min(wall[s][i], ribbon[s][i] - 2));
    }
    this.wall = wall; this.kerb = kerb; this.surf = surf; this.ribbon = ribbon; this.near = near;
  }

  // lateral height profile relative to centreline elevation (d >= 0 per side)
  heightAt(side, i, d) {
    if (d <= HALF_W) return 0.05 * (1 - (d / HALF_W) ** 2);
    if (this.kerb[side][i] && d <= HALF_W + KERB_W) return kerbH(d);
    return this.shoulderH(side, i, d);
  }
  shoulderH(side, i, d) {
    const e = Math.max(0, d - HALF_W);
    switch (this.surf[side][i]) {
      case SURF.GRAVEL: return -0.06 - 0.012 * e;
      case SURF.RUNOFF: return -0.008 - 0.006 * e;
      default: return -0.03 - 0.016 * e;
    }
  }
  surfaceAt(side, i, d) {
    if (d <= HALF_W) return SURF.ROAD;
    if (this.kerb[side][i] && d <= HALF_W + KERB_W) return SURF.KERB;
    return this.surf[side][i];
  }

  // ------------------------------------------------------------- queries
  // Locate (x,z): nearest segment, lateral offset (+ right), surface & height.
  query(x, z, hint = -1, out = {}) {
    const N = this.N, px = this.px, pz = this.pz;
    let best = -1, bd = Infinity;
    if (hint >= 0) {
      for (let j = -40; j <= 40; j++) {
        const i = (hint + j + N) % N;
        const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    if (best < 0 || bd > 70 * 70) {
      for (let i = 0; i < N; i++) {
        const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    // choose segment [i, i+1]
    let i = best;
    const nx1 = (i + 1) % N;
    const ax = x - px[i], az = z - pz[i];
    if (ax * this.tx[i] + az * this.tz[i] < 0) i = (i - 1 + N) % N;
    const j = (i + 1) % N;
    const sx = px[j] - px[i], sz = pz[j] - pz[i];
    const sl = sx * sx + sz * sz;
    let t = ((x - px[i]) * sx + (z - pz[i]) * sz) / sl;
    t = Math.min(1, Math.max(0, t));
    const cx = px[i] + sx * t, cz = pz[i] + sz * t;
    const nxv = this.nx[i] + (this.nx[j] - this.nx[i]) * t;
    const nzv = this.nz[i] + (this.nz[j] - this.nz[i]) * t;
    const lat = (x - cx) * nxv + (z - cz) * nzv;
    const side = lat < 0 ? LEFT : RIGHT;
    const d = Math.abs(lat);
    const k = t < 0.5 ? i : j;
    const y0 = this.py[i] + (this.py[j] - this.py[i]) * t;
    out.i = i; out.t = t; out.k = k; out.lat = lat; out.side = side; out.d = d;
    out.y = y0 + this.heightAt(side, k, d);
    out.surface = this.surfaceAt(side, k, d);
    out.wallL = this.wall[LEFT][k]; out.wallR = this.wall[RIGHT][k];
    out.nx = nxv; out.nz = nzv;
    out.tx = this.tx[k]; out.tz = this.tz[k];
    out.grade = this.grade[k]; out.vcurv = this.vcurv[k];
    out.s = (i + t) * this.ds;
    void nx1;
    return out;
  }

  // ---------------------------------------------------------------- meshes
  strip(idx, profile, opts = {}) {
    const rows = idx.length, cols = profile(idx[0], 0).length;
    const pos = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2);
    const col = opts.color ? new Float32Array(rows * cols * 3) : null;
    const tmp = [1, 1, 1];
    let v = 0;
    for (let r = 0; r < rows; r++) {
      const i = idx[r];
      if (r > 0) v += this.ds;
      const prof = profile(i, r);
      for (let c = 0; c < cols; c++) {
        const [lat, h, u] = prof[c];
        const x = this.px[i] + this.nx[i] * lat, z = this.pz[i] + this.nz[i] * lat, y = this.py[i] + h;
        const o = r * cols + c;
        pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z;
        if (opts.worldUV) { uv[o * 2] = x / opts.worldUV; uv[o * 2 + 1] = z / opts.worldUV; }
        else { uv[o * 2] = u; uv[o * 2 + 1] = v / (opts.vScale || 1); }
        if (col) { opts.color(i, c, x, z, tmp); col[o * 3] = tmp[0]; col[o * 3 + 1] = tmp[1]; col[o * 3 + 2] = tmp[2]; }
      }
    }
    const index = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, c2 = a + cols, d = c2 + 1;
      index.push(a, b, c2, b, d, c2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }

  // contiguous runs where pred(i) holds, as index lists (including one extra sample to close gaps)
  runs(pred) {
    const N = this.N, out = [];
    let s0 = 0;
    while (pred(s0) && s0 < N) s0++;
    if (s0 === N) { const all = []; for (let i = 0; i <= N; i++) all.push(i % N); return [all]; }
    let cur = null;
    for (let n = 1; n <= N; n++) {
      const i = (s0 + n) % N;
      if (pred(i)) { if (!cur) cur = []; cur.push(i); }
      else if (cur) { cur.push(i); out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    return out;
  }

  buildMeshes(quality) {
    const G = this.group, N = this.N;
    const loop = []; for (let i = 0; i <= N; i++) loop.push(i % N);

    // --- road
    const asp = TX.asphaltTextures(quality.tex);
    const roadMat = lit(new THREE.MeshStandardMaterial({
      map: asp.map, roughnessMap: asp.roughnessMap, normalMap: asp.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, roughness: 1, metalness: 0
    }));
    const lats = [-7, -5.4, -3.6, -1.8, 0, 1.8, 3.6, 5.4, 7];
    const road = new THREE.Mesh(this.strip(loop, () => lats.map(l => [l, this.heightAt(1, 0, Math.abs(l)), (l + 7) / 7]), {
      vScale: 7,
      color: (i, c, x, z, o) => {
        const l = Math.abs(lats[c]);
        const patch = TX.fbm2(i * 0.02, c * 0.3, 2, 3);
        const rub = 1 - 0.16 * Math.exp(-(((l - 1.2) / 2.2) ** 2));
        const b = rub * (0.9 + patch * 0.2);
        o[0] = b; o[1] = b; o[2] = b;
      }
    }), roadMat);
    road.receiveShadow = true;
    G.add(road);

    // --- white edge lines
    const lineMat = lit(new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    for (const sg of [-1, 1]) {
      const ls = [sg * 6.7, sg * 6.95].sort((a, b) => a - b);
      const m = new THREE.Mesh(this.strip(loop, () => ls.map(l => [l, this.heightAt(1, 0, Math.abs(l)) + 0.004, 0])), lineMat);
      m.receiveShadow = true; G.add(m);
    }
    // start/finish line, chequered
    {
      const c = document.createElement('canvas'); c.width = 256; c.height = 32;
      const g = c.getContext('2d');
      for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#eee'; g.fillRect(x * 16, y * 16, 16, 16); }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = lit(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      const geo = new THREE.PlaneGeometry(14, 1.6);
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(this.tz[0], this.tx[0]) + Math.PI / 2;
      m.position.set(this.px[0], this.py[0] + 0.055, this.pz[0]);
      m.receiveShadow = true; G.add(m);
      // grid slots
      const slotMat = lineMat;
      for (let n = 0; n < 10; n++) {
        const i = this.W(-Math.round((14 + n * 8) / this.ds));
        const sg = n % 2 ? 1 : -1;
        const slot = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.22), slotMat);
        slot.rotation.x = -Math.PI / 2; slot.rotation.z = -Math.atan2(this.tz[i], this.tx[i]) + Math.PI / 2;
        slot.position.set(this.px[i] + this.nx[i] * sg * 3.2, this.py[i] + 0.06, this.pz[i] + this.nz[i] * sg * 3.2);
        G.add(slot);
      }
    }

    // --- kerbs
    const kerbMat = lit(new THREE.MeshStandardMaterial({ map: TX.kerbTexture(), roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    for (const s of [LEFT, RIGHT]) {
      const sg = SIGN[s];
      for (const run of this.runs(i => this.kerb[s][i])) {
        const ds = [HALF_W - 0.05, 7.2, 7.5, 7.9, 8.2, 8.5, 8.55];
        const g = this.strip(run, (i) => ds.map((d, c) => {
          const h = c === ds.length - 1 ? this.shoulderH(s, i, d) - 0.02 : (d <= HALF_W ? 0.0 : kerbH(Math.min(d, HALF_W + KERB_W)));
          return [sg * d, h + 0.006, c / (ds.length - 1)];
        }), { vScale: 3 });
        if (s === LEFT) flipIndex(g);
        const m = new THREE.Mesh(g, kerbMat); m.receiveShadow = true; m.castShadow = false;
        G.add(m);
      }
    }

    // --- shoulders: grass / gravel / run-off asphalt (planar world UVs)
    const grass = TX.grassTextures(quality.tex >> 1);
    const gravel = TX.gravelTextures(quality.tex >> 1);
    const grassMat = lit(new THREE.MeshStandardMaterial({ map: grass.map, normalMap: grass.normalMap, roughness: 0.95, vertexColors: true, normalScale: new THREE.Vector2(0.6, 0.6) }));
    const gravelMat = lit(new THREE.MeshStandardMaterial({ map: gravel.map, normalMap: gravel.normalMap, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) }));
    const runoffMat = lit(new THREE.MeshStandardMaterial({ map: asp.map, normalMap: asp.normalMap, roughnessMap: asp.roughnessMap, color: 0xb6b4ae, roughness: 1 }));
    this.grassMat = grassMat;
    const mats = { [SURF.GRASS]: grassMat, [SURF.GRAVEL]: gravelMat, [SURF.RUNOFF]: runoffMat };
    for (const s of [LEFT, RIGHT]) {
      const sg = SIGN[s];
      for (const type of [SURF.GRASS, SURF.GRAVEL, SURF.RUNOFF]) {
        for (const run of this.runs(i => this.surf[s][i] === type)) {
          const ts = [0, 0.15, 0.35, 0.6, 1];
          const g = this.strip(run, (i) => {
            const end = this.ribbon[s][i];
            const cols = ts.map(t => { const d = HALF_W - 0.05 + (end - HALF_W) * t; return [sg * d, this.shoulderH(s, i, d), 0]; });
            cols.push([sg * (end + 0.4), this.shoulderH(s, i, end) - 3.5, 0]);
            return cols;
          }, {
            worldUV: type === SURF.GRAVEL ? 5 : 7,
            color: type === SURF.GRASS ? (i, c, x, z, o) => { grassColor(x, z, o); o[0] *= 1.04; o[1] *= 1.06; } : null
          });
          if (s === LEFT) flipIndex(g);
          const m = new THREE.Mesh(g, mats[type]); m.receiveShadow = true;
          G.add(m);
        }
      }
    }

    this.buildRails(quality);
    this.buildBoards();
    this.buildStartGantry();
    this.buildTyreWalls();
  }

  railPoint(s, i, d, out) {
    out.set(this.px[i] + this.nx[i] * SIGN[s] * d, this.py[i] + this.shoulderH(s, i, d), this.pz[i] + this.nz[i] * SIGN[s] * d);
    return out;
  }

  buildRails() {
    const G = this.group, N = this.N;
    const loop = []; for (let i = 0; i <= N; i++) loop.push(i % N);
    const railMat = lit(new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.85, roughness: 0.32, side: THREE.DoubleSide }));
    const prof = [[0.07, 0.30], [0.0, 0.40], [0.07, 0.50], [0.0, 0.60], [0.07, 0.70], [0.0, 0.80], [0.07, 0.90], [0.07, 0.96], [0.16, 0.96], [0.16, 0.30], [0.07, 0.30]];
    for (const s of [LEFT, RIGHT]) {
      const sg = SIGN[s];
      // pit wall (concrete) on pit straight instead of armco handled visually by rail too
      const g = this.strip(loop, (i) => {
        const w = this.wall[s][i];
        const base = this.shoulderH(s, i, w);
        return prof.map(([o, h]) => [sg * (w + o), base + h, h]);
      }, { vScale: 4 });
      const m = new THREE.Mesh(g, railMat); m.castShadow = true; m.receiveShadow = true;
      G.add(m);
    }
    // posts
    const postGeo = new THREE.BoxGeometry(0.1, 1.05, 0.1); postGeo.translate(0, 0.45, 0);
    const postMat = lit(new THREE.MeshStandardMaterial({ color: 0x8c9196, metalness: 0.7, roughness: 0.5 }));
    const step = 2;
    const count = Math.ceil(N / step) * 2;
    const posts = new THREE.InstancedMesh(postGeo, postMat, count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (const s of [LEFT, RIGHT]) for (let i = 0; i < N; i += step) {
      this.railPoint(s, i, this.wall[s][i] + 0.2, p);
      q.setFromAxisAngle(up, Math.atan2(this.tx[i], this.tz[i]));
      m4.compose(p, q, sc); posts.setMatrixAt(n++, m4);
    }
    posts.count = n; posts.castShadow = true; posts.receiveShadow = true;
    G.add(posts);

    // catch fences in spectator areas
    const fenceTex = TX.wireFenceTexture();
    const fenceMat = lit(new THREE.MeshStandardMaterial({ map: fenceTex, alphaTest: 0.45, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5, transparent: false }));
    this.fenceZones = [];
    const addFence = (s, a, b) => {
      const idx = []; for (let j = a; j <= b; j++) idx.push(this.W(j));
      const g = this.strip(idx, (i) => {
        const w = this.wall[s][i] + 0.55; const base = this.shoulderH(s, i, w);
        return [[SIGN[s] * w, base + 0.9, 0.9 / 1.6], [SIGN[s] * w, base + 4.2, 4.2 / 1.6]];
      }, { vScale: 1.6 });
      G.add(new THREE.Mesh(g, fenceMat));
      this.fenceZones.push({ s, a, b });
      // poles
      const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 4.3, 6); poleGeo.translate(0, 2.15, 0);
      const cnt = Math.ceil((b - a) / 3) + 1;
      const poles = new THREE.InstancedMesh(poleGeo, postMat, cnt);
      let c = 0;
      for (let j = a; j <= b; j += 3) { const i = this.W(j); this.railPoint(s, i, this.wall[s][i] + 0.6, p); m4.makeTranslation(p.x, p.y, p.z); poles.setMatrixAt(c++, m4); }
      poles.count = c; poles.castShadow = true; G.add(poles);
    };
    const S = (m) => Math.round(m / this.ds);
    addFence(RIGHT, -S(260), S(240));
    for (const c of this.corners) {
      if (c.kmax > 1 / 60) addFence(c.dir > 0 ? LEFT : RIGHT, c.a - S(40), c.b + S(40));
    }
  }

  buildTyreWalls() {
    const tyreGeo = new THREE.TorusGeometry(0.29, 0.13, 4, 10); tyreGeo.rotateX(Math.PI / 2);
    const tyreMat = lit(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }));
    const list = [];
    for (const c of this.corners) {
      if (c.kmax < 1 / 46) continue;
      const s = c.dir > 0 ? LEFT : RIGHT;
      for (let j = c.a - 4; j <= c.b + 16; j++) {
        const i = this.W(j);
        for (let sub = 0; sub < 3; sub++) {
          const t = sub / 3;
          const w = this.wall[s][i] - 0.38;
          const i2 = this.W(i + 1);
          for (let row = 0; row < 2; row++) for (let h = 0; h < 2; h++) {
            const d = w - row * 0.6;
            const x = this.px[i] + (this.px[i2] - this.px[i]) * t + this.nx[i] * SIGN[s] * d;
            const z = this.pz[i] + (this.pz[i2] - this.pz[i]) * t + this.nz[i] * SIGN[s] * d;
            const y = this.py[i] + this.shoulderH(s, i, d) + 0.13 + h * 0.26;
            list.push([x, y, z, (j + sub + h) % 7 === 0]);
          }
        }
      }
    }
    const mesh = new THREE.InstancedMesh(tyreGeo, tyreMat, list.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    list.forEach(([x, y, z, mark], n) => {
      m4.makeTranslation(x, y, z); mesh.setMatrixAt(n, m4);
      mesh.setColorAt(n, mark ? col.set(0xd8d8d8) : col.set(0x2a2a2a));
    });
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  buildBoards() {
    const tex = {}; [100, 200, 300].forEach(n => { tex[n] = TX.labelTexture(String(n), { w: 256, h: 192, size: 120, border: '#111', fg: '#111' }); });
    const mats = {}; for (const n in tex) mats[n] = lit(new THREE.MeshStandardMaterial({ map: tex[n], roughness: 0.6 }));
    const backMat = lit(new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.7, metalness: 0.4 }));
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.6, 6); postGeo.translate(0, 0.8, 0);
    this.boards = [];
    let lastBoard = -1e9;
    for (const c of this.corners) {
      const approach = this.speed[this.W(c.a - Math.round(150 / this.ds))];
      if (approach - c.minV < 22 || c.a - lastBoard < 200 / this.ds) continue;
      lastBoard = c.a;
      const s = c.dir > 0 ? LEFT : RIGHT;
      for (const dist of [100, 200, 300]) {
        const i = this.W(c.a - Math.round(dist / this.ds));
        const d = Math.min(HALF_W + 3.2, this.wall[s][i] - 0.9);
        const g = new THREE.Group();
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), mats[dist]);
        panel.position.set(0, 1.15, 0.03); panel.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.16, 0.05), backMat);
        back.position.set(0, 1.15, 0); back.castShadow = true;
        const p1 = new THREE.Mesh(postGeo, backMat); p1.position.x = -0.55;
        const p2 = new THREE.Mesh(postGeo, backMat); p2.position.x = 0.55;
        g.add(panel, back, p1, p2);
        g.position.set(this.px[i] + this.nx[i] * SIGN[s] * d, this.py[i] + this.shoulderH(s, i, d), this.pz[i] + this.nz[i] * SIGN[s] * d);
        g.rotation.y = Math.atan2(-this.tx[i], -this.tz[i]);
        this.group.add(g);
        this.boards.push(g);
      }
    }
  }

  buildStartGantry() {
    const i = this.W(Math.round(12 / this.ds));
    const wl = this.wall[LEFT][i] + 1.2, wr = this.wall[RIGHT][i] + 1.2;
    const g = new THREE.Group();
    const steel = lit(new THREE.MeshStandardMaterial({ color: 0x2d3138, metalness: 0.6, roughness: 0.45 }));
    const h = 7.2;
    const pillar = new THREE.BoxGeometry(0.6, h + 1.2, 0.6); pillar.translate(0, (h + 1.2) / 2, 0);
    const pl = new THREE.Mesh(pillar, steel); pl.position.x = -wl;
    const pr = new THREE.Mesh(pillar, steel); pr.position.x = wr;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(wl + wr + 0.6, 2.2, 0.8), steel);
    beam.position.set((wr - wl) / 2, h + 0.7, 0);
    [pl, pr, beam].forEach(m => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
    this.startLights = [];
    for (let n = 0; n < 5; n++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.05, 0.3), steel);
      box.position.set((n - 2) * 0.9, h + 1.15, 0.55);
      g.add(box);
      const mat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff0000, emissiveIntensity: 0, roughness: 0.3 });
      lit(mat);
      for (const yy of [-0.22, 0.22]) {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), mat);
        l.position.set((n - 2) * 0.9, h + 1.15 + yy, 0.71);
        g.add(l);
      }
      this.startLights.push(mat);
    }
    // banner on beam
    const ban = new THREE.Mesh(new THREE.PlaneGeometry((wl + wr) * 0.8, 0.9), lit(new THREE.MeshStandardMaterial({ map: TX.labelTexture('EIFELRING  GRAND PRIX', { w: 1024, h: 96, bg: '#0d1b2a', fg: '#ffffff', size: 64, italic: true }), roughness: 0.6 })));
    ban.position.set((wr - wl) / 2, h + 0.1, 0.41);
    g.add(ban);
    g.position.set(this.px[i], this.py[i], this.pz[i]);
    // local +x must be the track's right side
    g.rotation.y = Math.atan2(this.nx[i], this.nz[i]) - Math.PI / 2;
    this.group.add(g);
    this.gantryIndex = i;
  }
}

function kerbH(d) {
  const t = (d - HALF_W) / KERB_W;
  return 0.012 + 0.045 * Math.sin(Math.PI * Math.min(1, t * 1.15));
}

function flipIndex(g) {
  const idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  g.computeVertexNormals();
}
