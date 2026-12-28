/* Digs a room behind every storefront: the deepest rectangle that stays inside the building and clear of its neighbours. */
import { inside } from './city.mjs';
export const DEPTHS = [8, 5.2, 3.4, 1.3]; // the last one is a take-away counter
const rect = (s, d) => { const { w } = s, m = s.m ?? s.u0 + s.bw / 2, a = m - s.op / 2 - 0.02, b = m + s.op / 2 + 0.02, q = (u, o) => [w.ax + w.dx * u - w.nx * o, w.az + w.dz * u - w.nz * o]; return [q(a, 0.3), q(b, 0.3), q(b, d), q(a, d)]; };
const sat = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], nx = b[1] - a[1], nz = a[0] - b[0]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const q of A) { const v = q[0] * nx + q[1] * nz; a0 = Math.min(a0, v); a1 = Math.max(a1, v); } for (const q of B) { const v = q[0] * nx + q[1] * nz; b0 = Math.min(b0, v); b1 = Math.max(b1, v); } if (a1 <= b0 + 1e-3 || b1 <= a0 + 1e-3) return false; } return true; };
const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
const clear = (R, poly, want) => { for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4]; if (inside(poly, a[0], a[1]) !== want) return false; for (let j = 0; j < poly.length; j++) if (cross(a, b, poly[j], poly[(j + 1) % poly.length])) return false; } return true; };
export function dig(list) {
  const out = []; // wide bays on long walls choose first: they are the main streets
  const order = list.map((s, i) => [s, i]).filter(([s]) => s.poly && s.bw >= 3.15).sort((a, b) => b[0].w.len * (b[0].g > 4 ? 1.5 : 1) - a[0].w.len * (a[0].g > 4 ? 1.5 : 1) || a[1] - b[1]);
  const fit = (s, d) => { if (s.sign === 'H28' && d > 2) return false; const R = rect(s, d + 0.1); if (!clear(R, s.poly, true)) return false; if (out.some((o) => o !== s && Math.hypot(o.R[0][0] - R[0][0], o.R[0][1] - R[0][1]) < 30 && sat(o.R, R))) return false; if (!s.d) out.push(s); s.d = d; s.R = R; return true; };
  // everybody first gets a shallow room, then they grow: at a corner no shop may take the last metre of its neighbour
  for (const d of [1.3, 3.4, 5.2, 8]) for (const [s] of order) { if (d === 1.3) fit(s, d); else if (s.d) fit(s, d); }
  for (const d of DEPTHS) for (const [s] of order) if (!s.d) fit(s, d);
  // sharp corners: a narrower front, moved to the side that has room behind it
  for (const k of [0.86, 0.72, 0.6]) for (const [s] of order) if (!s.d) { const op = s.op, w = op * k; if (w < 2.75) continue; for (const q of [0, -1, 1, -0.5, 0.5]) { s.op = w; s.m = s.u0 + s.bw / 2 + (q * (op - w)) / 2; if (fit(s, 1.3)) break; s.op = op; s.m = undefined; } if (s.d) for (const d of [3.4, 5.2, 8]) fit(s, d); }
  return out;
}

/** cuts the storefront openings out of a wall: every triangle lying in the plane of a shop is clipped against its rectangle */
export function cutter(shops) {
  const L = shops.filter((s) => s.d).map((s) => { const m = s.m ?? s.u0 + s.bw / 2; return { ...s.w, a: m - s.op / 2, b: m + s.op / 2, top: s.h }; });
  const clip = (P, ax, v, keep) => { const o = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], a = (p[ax] - v) * keep, b = (q[ax] - v) * keep; if (a >= 0) o.push(p); if (a * b < -1e-12) { const t = a / (a - b); o.push(p.map((c, k) => c + (q[k] - c) * t)); } } return o.length > 2 ? o : null; };
  return (p) => { // returns a new part when something had to be cut
    let hit = false; const out = { pos: [], nor: [], idx: [] }; const push = (P, n) => { const b = out.pos.length / 3; for (const q of P) { out.pos.push(q[2], q[1], q[3]); out.nor.push(...n); } for (let i = 1; i + 1 < P.length; i++) out.idx.push(b, b + i, b + i + 1); };
    for (let t = 0; t < p.idx.length; t += 3) {
      const I = [p.idx[t], p.idx[t + 1], p.idx[t + 2]], n = [0, 1, 2].map((k) => p.nor[I[0] * 3 + k]); const V = I.map((i) => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]); let polys = null;
      if (Math.abs(n[1]) < 0.3) for (const s of L) { if (n[0] * s.nx + n[2] * s.nz < 0.999 || Math.abs((V[0][0] - s.ax) * s.nx + (V[0][2] - s.az) * s.nz) > 0.12) continue; const U = V.map((v) => (v[0] - s.ax) * s.dx + (v[2] - s.az) * s.dz); if (Math.max(...U) < s.a || Math.min(...U) > s.b || Math.min(...V.map((v) => v[1])) > s.top) continue;
        const src = polys ?? [V.map((v) => [0, v[1], v[0], v[2]])], res = []; for (const P of src) { for (const q of P) q[0] = (q[2] - s.ax) * s.dx + (q[3] - s.az) * s.dz; const lo = clip(P, 0, s.a, -1), hi = clip(P, 0, s.b, 1); let mid = clip(P, 0, s.a, 1); mid = mid && clip(mid, 0, s.b, -1); const up = mid && clip(mid, 1, s.top, 1); for (const q of [lo, hi, up]) if (q) res.push(q); } polys = res; hit = true; }
      if (polys) for (const P of polys) push(P, n); else push(V.map((v) => [0, v[1], v[0], v[2]]), n);
    }
    return hit ? { ...p, pos: Float32Array.from(out.pos), nor: Float32Array.from(out.nor), lnor: Float32Array.from(out.nor), idx: Uint32Array.from(out.idx) } : p;
  };
}
/** closed roller shutter for the bays that have no room behind them */
export function shutter(s) { const { w } = s, m = s.m ?? s.u0 + s.bw / 2, a = m - s.op / 2 - 0.02, b = m + s.op / 2 + 0.02, pos = [], nor = [], idx = []; const P = (u, y, o) => pos.push(w.ax + w.dx * u + w.nx * o, y, w.az + w.dz * u + w.nz * o); const n = 32, y0 = 0.13, st = (s.h + 0.05 - y0) / n; const quad = (y1, o1, y2, o2) => { const k = pos.length / 3, l = Math.hypot(y2 - y1, o2 - o1), ny = -(o2 - o1) / l, no = (y2 - y1) / l; P(a, y1, o1); P(b, y1, o1); P(b, y2, o2); P(a, y2, o2); for (let i = 0; i < 4; i++) nor.push(w.nx * no, ny, w.nz * no); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }; for (let i = 0; i < n; i++) { const y = y0 + i * st; quad(y, 0.05, y + st * 0.62, 0.072); quad(y + st * 0.62, 0.072, y + st, 0.05); } return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), lnor: Float32Array.from(nor), idx: Uint32Array.from(idx) }; }
