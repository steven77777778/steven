// Sculta build kernel: every solid in the world goes through sculta-3d (WASM) and comes back as GLB.
// This file evaluates Sculta-Pipe source, decodes the GLB and hands plain triangle soups to the packer.
import { loadSculta } from 'sculta-3d';
import fs from 'node:fs';

const engine = await loadSculta();
export const stats = { scripts: 0, parts: 0, tris: 0, ms: 0, bytes: 0 };
const LOG = process.env.SCULTA_DUMP;
if (LOG) fs.rmSync(LOG, { recursive: true, force: true }), fs.mkdirSync(LOG, { recursive: true });

export const f = (n) => { const s = (+n).toFixed(3); return s.includes('.') ? s.replace(/\.?0+$/, '') || '0' : s; };
/** world [x,z] list -> Sculta 2-D polygon (x, north) */
export const poly = (p) => '[' + p.map(([x, z]) => `(${f(x)},${f(-z)})`).join(',') + ']';

const M4 = {
  mul(a, b) { const o = new Float64Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; },
  trs(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
    const [x, y, z, w] = q, x2 = x + x, y2 = y + y, z2 = z + z; const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    return new Float64Array([(1 - yy - zz) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0, (xy - wz) * s[1], (1 - xx - zz) * s[1], (yz + wx) * s[1], 0, (xz + wy) * s[2], (yz - wx) * s[2], (1 - xx - yy) * s[2], 0, t[0], t[1], t[2], 1]);
  },
  id: () => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
};
export { M4 };

/** evaluate Sculta source -> [{name, mat:{name,color,metal,rough,emit}, pos, nor, idx}] in world space (Y-up) */
export function build(src, tag = 'part') {
  const s = engine.createSession(); const t0 = performance.now();
  try {
    s.eval(src, { strict: false });
    const glb = s.exportSceneBytes('glb'); stats.scripts++; stats.ms += performance.now() - t0; stats.bytes += glb.length;
    if (LOG) fs.writeFileSync(`${LOG}/${tag}.sculta`, src);
    return decode(glb);
  } catch (e) { const msg = String(e.message || e); fs.writeFileSync('/tmp/sculta_fail.sculta', src); throw new Error(`[sculta:${tag}] ${msg.slice(0, 600)}`); }
  finally { s.free(); }
}

function decode(glb) {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength); const jl = dv.getUint32(12, true); const js = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jl))); const bin = 20 + jl + 8;
  const acc = (i) => { const a = js.accessors[i], bv = js.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], off = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), len = a.count * n; const C = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType]; const o = new C(len), sz = C.BYTES_PER_ELEMENT; for (let k = 0; k < len; k++) o[k] = sz === 4 ? (C === Float32Array ? dv.getFloat32(off + k * 4, true) : dv.getUint32(off + k * 4, true)) : sz === 2 ? dv.getUint16(off + k * 2, true) : dv.getUint8(off + k); return o; };
  const cache = {}; const mats = (js.materials || []).map((m) => { const p = m.pbrMetallicRoughness || {}; const es = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1; return { name: m.name || 'default', color: (p.baseColorFactor || [1, 1, 1, 1]).slice(0, 3), alpha: (p.baseColorFactor || [1, 1, 1, 1])[3], metal: p.metallicFactor ?? 0, rough: p.roughnessFactor ?? 0.5, emit: (m.emissiveFactor || [0, 0, 0]).map((v) => v * es) }; });
  const out = [];
  const walk = (ni, pm) => {
    const n = js.nodes[ni]; const m = M4.mul(pm, n.matrix ? Float64Array.from(n.matrix) : M4.trs(n.translation, n.rotation, n.scale));
    if (n.mesh !== undefined) {
      const mesh = (cache[n.mesh] ||= js.meshes[n.mesh].primitives.map((p) => ({ pos: acc(p.attributes.POSITION), nor: acc(p.attributes.NORMAL), idx: p.indices !== undefined ? acc(p.indices) : null, mat: mats[p.material] || { name: 'default', color: [0.6, 0.6, 0.6], metal: 0, rough: 0.6, emit: [0, 0, 0] } })));
      for (const p of mesh) {
        const c = p.pos.length / 3, P = new Float32Array(c * 3), N = new Float32Array(c * 3); const [a, b, cc, , d, e, g, , h, i, j, , tx, ty, tz] = m;
        const det = a * (e * j - i * g) - d * (b * j - i * cc) + h * (b * g - e * cc); // cofactor normal matrix
        const n0 = (e * j - i * g), n1 = (h * g - d * j), n2 = (d * i - h * e), n3 = (i * cc - b * j), n4 = (a * j - h * cc), n5 = (h * b - a * i), n6 = (b * g - e * cc), n7 = (d * cc - a * g), n8 = (a * e - d * b), sg = det < 0 ? -1 : 1;
        for (let k = 0; k < c; k++) { const x = p.pos[k * 3], y = p.pos[k * 3 + 1], z = p.pos[k * 3 + 2]; P[k * 3] = a * x + d * y + h * z + tx; P[k * 3 + 1] = b * x + e * y + i * z + ty; P[k * 3 + 2] = cc * x + g * y + j * z + tz; const nx = p.nor[k * 3], ny = p.nor[k * 3 + 1], nz = p.nor[k * 3 + 2]; let X = (n0 * nx + n3 * ny + n6 * nz) * sg, Y = (n1 * nx + n4 * ny + n7 * nz) * sg, Z = (n2 * nx + n5 * ny + n8 * nz) * sg; const l = Math.hypot(X, Y, Z) || 1; N[k * 3] = X / l; N[k * 3 + 1] = Y / l; N[k * 3 + 2] = Z / l; }
        let I = p.idx ? Uint32Array.from(p.idx) : Uint32Array.from({ length: c }, (_, q) => q); if (det < 0) for (let k = 0; k < I.length; k += 3) { const t = I[k]; I[k] = I[k + 1]; I[k + 1] = t; }
        out.push({ name: n.name || '', mat: p.mat, pos: P, nor: N, idx: I, local: p.pos, lnor: p.nor }); stats.parts++; stats.tris += I.length / 3;
      }
    }
    for (const c of n.children || []) walk(c, m);
  };
  for (const r of js.scenes[js.scene || 0].nodes) walk(r, M4.id());
  return out;
}

/** Collects axis-turned box / cylinder instances per material and emits compact Sculta `inst` statements. */
export class Kit {
  constructor(tag) { this.tag = tag; this.head = []; this.b = new Map(); this.mats = new Map(); this.n = 0; }
  raw(line) { this.head.push(line); return this; }
  /** register a material: name -> Sculta mat() call */
  mat(name, color, metallic = 0, roughness = 0.6, emissive = null, strength = 1) { if (!this.mats.has(name)) this.mats.set(name, `mat("${name}", color=(${color.map((v) => f(v)).join(',')}), metallic=${f(metallic)}, roughness=${f(roughness)}${emissive ? `, emissive=(${emissive.map((v) => f(v)).join(',')}), emissive_strength=${f(strength)}` : ''})`); return name; }
  /** box centred at (x,y,z) world, size (sx along yaw axis, sy up, sz depth), yaw degrees in x/z plane (z south) */
  box(m, x, y, z, sx, sy, sz, yaw = 0, pitch = 0, proto = 'box') { const k = m + '|' + proto; if (!this.b.has(k)) this.b.set(k, { m, proto, l: [] }); this.b.get(k).l.push([x, -z, y, sx, sz, sy, -yaw, pitch]); this.n++; return this; }
  cyl(m, x, y, z, r, h, yaw = 0, pitch = 0, segs = 12) { return this.box(m, x, y, z, r * 2, h, r * 2, yaw, pitch, 'cyl' + segs); }
  source() {
    const L = [...this.head]; const protos = new Set([...this.b.values()].map((v) => v.proto));
    for (const p of protos) L.push(p === 'box' ? '_box = box(1,1,1)' : p === 'bev' ? '_bev = box(1,1,1) | bevel(all, 0.06)' : p.startsWith('cyl') ? `_${p} = cyl(0.5, 1, segs=${p.slice(3)})` : p === 'cone' ? '_cone = cone(0.5, 0.28, 1, segs=10)' : p === 'sph' ? '_sph = sphere(0.5, segs=14, rings=9)' : p === 'wedge' ? '_wedge = extrude2d([(-0.5,-0.5),(0.5,-0.5),(-0.5,0.5)], -0.5, 0.5) | rot(90,0,90)' : '');
    let g = 0;
    for (const { m, proto, l } of this.b.values()) for (let i = 0; i < l.length; i += 160) {
      const c = l.slice(i, i + 160); const T = (fn) => '[' + c.map(fn).join(',') + ']'; const id = `g${g++}_`;
      L.push(`${id} = inst(_${proto} | ${this.mats.get(m) || `mat("${m}")`}, at=${T((q) => `(${f(q[0])},${f(q[1])},${f(q[2])})`)}, scale=${T((q) => `(${f(q[3])},${f(q[4])},${f(q[5])})`)}, rot=${T((q) => `(${f(q[7])},0,${f(q[6])})`)}, name="${id}")`);
    }
    return L.join('\n');
  }
  build() { return build(this.source(), this.tag); }
}

export const rng = (seed) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
export const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
