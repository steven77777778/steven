/* Digs a room behind every storefront: the deepest rectangle that stays inside the building and clear of its neighbours. */
import { inside } from './city.mjs';
export const DEPTHS = [8, 5.2, 3.4, 1.3]; // the last one is a take-away counter
const rect = (s, d) => { const { w } = s, m = s.m ?? s.u0 + s.bw / 2, a = m - s.op / 2 - 0.02, b = m + s.op / 2 + 0.02, q = (u, o) => [w.ax + w.dx * u - w.nx * o, w.az + w.dz * u - w.nz * o]; return [q(a, 0.3), q(b, 0.3), q(b, d), q(a, d)]; };
const sat = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], nx = b[1] - a[1], nz = a[0] - b[0]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const q of A) { const v = q[0] * nx + q[1] * nz; a0 = Math.min(a0, v); a1 = Math.max(a1, v); } for (const q of B) { const v = q[0] * nx + q[1] * nz; b0 = Math.min(b0, v); b1 = Math.max(b1, v); } if (a1 <= b0 + 1e-3 || b1 <= a0 + 1e-3) return false; } return true; };
const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
const clear = (R, poly, want) => { for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4]; if (inside(poly, a[0], a[1]) !== want) return false; for (let j = 0; j < poly.length; j++) if (cross(a, b, poly[j], poly[(j + 1) % poly.length])) return false; } return true; };
export function dig(list) {
  const out = []; // wide bays on long walls choose first: they are the main streets
  const order = list.map((s, i) => [s, i]).filter(([s]) => s.poly && s.bw >= 2.65).sort((a, b) => b[0].w.len * (b[0].g > 4 ? 1.5 : 1) - a[0].w.len * (a[0].g > 4 ? 1.5 : 1) || a[1] - b[1]);
  const fit = (s, d) => { if (s.sign === 'H28' && d > 2) return false; const R = rect(s, d + 0.1); if (!clear(R, s.poly, true)) return false; if (out.some((o) => o !== s && Math.hypot(o.R[0][0] - R[0][0], o.R[0][1] - R[0][1]) < 30 && sat(o.R, R))) return false; if (!s.d) out.push(s); s.d = d; s.R = R; return true; };
  // everybody first gets a shallow room, then they grow: at a corner no shop may take the last metre of its neighbour
  for (const d of [1.3, 3.4, 5.2, 8]) for (const [s] of order) { if (d === 1.3) { if (s.bw >= 3.15) fit(s, d); } else if (s.d) fit(s, d); }
  for (const d of DEPTHS) for (const [s] of order) if (!s.d && s.bw >= 3.15) fit(s, d);
  // sharp corners: a narrower front, moved to the side that has room behind it
  for (const k of [0.86, 0.72, 0.6]) for (const [s] of order) if (!s.d) { const op = s.op, w = op * k; if (w < 2.75) continue; for (const q of [0, -1, 1, -0.5, 0.5]) { s.op = w; s.m = s.u0 + s.bw / 2 + (q * (op - w)) / 2; if (fit(s, 1.3)) break; s.op = op; s.m = undefined; } if (s.d) for (const d of [3.4, 5.2, 8]) fit(s, d); }
  settle(order.map((o) => o[0]), out);
  return out;
}

/* Shops that share a corner compete for the same floor. For every one that ended up shut or as a mere counter, all sensible fronts and depths of it and its rivals are tried together and the best set wins. */
const WORTH = { 0: 0, 1.3: 3, 3.4: 6, 5.2: 7.2, 8: 8.4 }, worth = (o) => (o.d ? WORTH[o.d] + 1.8 * Math.min(1, o.op / 4.4) : 0);
function settle(all, out) {
  const NONE = { d: 0, op: 0 }, hit = (a, b) => !!a.R && !!b.R && Math.hypot(a.R[0][0] - b.R[0][0], a.R[0][1] - b.R[0][1]) < 30 && sat(a.R, b.R), near = (a, b) => a !== b && a.poly === b.poly;
  const options = (s) => { if (s.opts) return s.opts; const L = [], full = Math.min(s.bw - 0.3, 5.8), mid = s.u0 + s.bw / 2; for (const k of [1, 0.88, 0.76, 0.66, 0.56, 0.48]) for (const q of k === 1 ? [0] : [0, -1, 1]) for (const d of DEPTHS) { const op = full * k; if (op < (d > 4 ? 3 : d > 2 ? 2.7 : 2.35) || (s.sign === 'H28' && d > 2)) continue; const o = { op, d, m: k === 1 ? undefined : mid + (q * (full - op)) / 2 }; if (!clear(rect({ ...s, op, m: o.m }, d + 0.1), s.poly, true)) continue; o.R = rect({ ...s, op, m: o.m }, d + 0.1); L.push(o); } L.sort((a, b) => worth(b) - worth(a)); s.opts = [...L, NONE]; return s.opts; };
  const cur = (s) => (s.d ? { op: s.op, d: s.d, m: s.m, R: s.R } : NONE), set = (s, o) => { if (o.d) { s.op = o.op; s.m = o.m; if (!s.d) out.push(s); s.d = o.d; s.R = o.R; } else if (s.d) { s.d = undefined; s.R = undefined; out.splice(out.indexOf(s), 1); } };
  for (let pass = 0; pass < 4; pass++) { let better = 0;
    for (const s of all) { if ((s.d || 0) > 2) continue; const wish = options(s).filter((o) => o.d); if (!wish.length) continue;
      const rivals = all.filter((o) => near(o, s) && o.d && wish.some((w) => hit(w, o))).sort((a, b) => wish.filter((w) => hit(w, b)).length - wish.filter((w) => hit(w, a)).length).slice(0, 2), G = [s, ...rivals], rest = all.filter((o) => near(o, s) && o.d && !G.includes(o));
      const L = G.map((g) => options(g).filter((o) => !rest.some((r) => hit(o, r)))); let best = G.reduce((a, g) => a + worth(cur(g)), 0) + 0.05, pick = null; const top = L.map((l) => worth(l[0]));
      const go = (i, sum, P) => { if (i === G.length) { if (sum > best) { best = sum; pick = [...P]; } return; } let left = 0; for (let k = i + 1; k < G.length; k++) left += top[k]; for (const o of L[i]) { if (sum + worth(o) + left <= best) break; if (P.some((p) => hit(p, o))) continue; P.push(o); go(i + 1, sum + worth(o), P); P.pop(); } };
      go(0, 0, []); if (pick) { G.forEach((g) => set(g, NONE)); G.forEach((g, k) => set(g, pick[k])); better++; } }
    if (!better) break; }
  for (const s of all) delete s.opts;
}

/** cuts the storefront openings out of a wall: every triangle lying in the plane of a shop is clipped against its rectangle */
export function cutter(shops) {
  const L = shops.filter((s) => s.d).map((s) => { const m = s.m ?? s.u0 + s.bw / 2; return { ...s.w, a: m - s.op / 2, b: m + s.op / 2, top: s.h }; });
  const clip = (P, ax, v, keep) => { const o = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], a = (p[ax] - v) * keep, b = (q[ax] - v) * keep; if (a >= 0) o.push(p); if (a * b < -1e-12) { const t = a / (a - b); o.push(p.map((c, k) => c + (q[k] - c) * t)); } } return o.length > 2 ? o : null; };
  return (p) => { // returns a new part when something had to be cut
    let hit = false; const out = { pos: [], nor: [], idx: [] }; const push = (P, n) => { const b = out.pos.length / 3; for (const q of P) { out.pos.push(q[2], q[1], q[3]); out.nor.push(...n); } for (let i = 1; i + 1 < P.length; i++) out.idx.push(b, b + i, b + i + 1); };
    for (let t = 0; t < p.idx.length; t += 3) {
      const I = [p.idx[t], p.idx[t + 1], p.idx[t + 2]], n = [0, 1, 2].map((k) => p.nor[I[0] * 3 + k]); const V = I.map((i) => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]); let polys = null, flat = n;
      if (Math.abs(n[1]) < 0.3) for (const s of L) { if (n[0] * s.nx + n[2] * s.nz < 0.5 || V.some((v) => Math.abs((v[0] - s.ax) * s.nx + (v[2] - s.az) * s.nz) > 0.12)) continue; /* the corners of the triangle decide, vertex normals are smoothed on slightly bent walls */ flat = [s.nx, 0, s.nz]; const U = V.map((v) => (v[0] - s.ax) * s.dx + (v[2] - s.az) * s.dz); if (Math.max(...U) < s.a || Math.min(...U) > s.b || Math.min(...V.map((v) => v[1])) > s.top) continue;
        const src = polys ?? [V.map((v) => [0, v[1], v[0], v[2]])], res = []; for (const P of src) { for (const q of P) q[0] = (q[2] - s.ax) * s.dx + (q[3] - s.az) * s.dz; const lo = clip(P, 0, s.a, -1), hi = clip(P, 0, s.b, 1); let mid = clip(P, 0, s.a, 1); mid = mid && clip(mid, 0, s.b, -1); const up = mid && clip(mid, 1, s.top, 1); for (const q of [lo, hi, up]) if (q) res.push(q); } polys = res; hit = true; }
      if (polys) for (const P of polys) push(P, flat); else push(V.map((v) => [0, v[1], v[0], v[2]]), n);
    }
    return hit ? { ...p, pos: Float32Array.from(out.pos), nor: Float32Array.from(out.nor), lnor: Float32Array.from(out.nor), idx: Uint32Array.from(out.idx) } : p;
  };
}
/** closed roller shutter for the bays that have no room behind them */
export function shutter(s) { const { w } = s, m = s.m ?? s.u0 + s.bw / 2, a = m - s.op / 2 - 0.02, b = m + s.op / 2 + 0.02, pos = [], nor = [], idx = []; const P = (u, y, o) => pos.push(w.ax + w.dx * u + w.nx * o, y, w.az + w.dz * u + w.nz * o); const n = 32, y0 = 0.13, st = (s.h + 0.05 - y0) / n; const quad = (y1, o1, y2, o2) => { const k = pos.length / 3, l = Math.hypot(y2 - y1, o2 - o1), ny = -(o2 - o1) / l, no = (y2 - y1) / l; P(a, y1, o1); P(b, y1, o1); P(b, y2, o2); P(a, y2, o2); for (let i = 0; i < 4; i++) nor.push(w.nx * no, ny, w.nz * no); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }; for (let i = 0; i < n; i++) { const y = y0 + i * st; quad(y, 0.05, y + st * 0.62, 0.072); quad(y + st * 0.62, 0.072, y + st, 0.05); } return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), lnor: Float32Array.from(nor), idx: Uint32Array.from(idx) }; }
/** framed posters on the piece of wall that is left beside a front that had to be narrowed */
export function posters(s) {
  if (!s.d) return []; const { w } = s, full = Math.min(s.bw - 0.3, 5.8), ps = (s.bw - full) / 2 + 0.02, m = s.m ?? s.u0 + s.bw / 2, L = []; let c = Math.abs(s.seed | 0);
  for (const [a, b] of [[s.u0 + ps, m - s.op / 2 - 0.03], [m + s.op / 2 + 0.03, s.u0 + s.bw - ps]]) {
    const f = b - a; if (f < 0.75) continue; const n = Math.max(1, Math.floor((f - 0.1) / 1.25)), h = Math.min(1.45, (f / n - 0.24) / 0.74), W = h * 0.74;
    for (let i = 0; i < n; i++) {
      const u = a + (f * (i + 0.5)) / n, y = 1.62, pos = [], nor = [], lnor = [], local = [], idx = []; // u, y, distance from the wall
      const quad = (P, N, ln) => { const k = pos.length / 3; for (const q of P) { pos.push(w.ax + w.dx * q[0] + w.nx * q[2], q[1], w.az + w.dz * q[0] + w.nz * q[2]); nor.push(w.dx * N[0] + w.nx * N[2], N[1], w.dz * N[0] + w.nz * N[2]); lnor.push(0, 0, ln); local.push((q[0] - u) / W, (q[1] - y) / h, 0); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      const x0 = u - W / 2, x1 = u + W / 2, y0 = y - h / 2, y1 = y + h / 2, e = 0.045, o = 0.06, q = 0.045; quad([[x0, y0, q], [x1, y0, q], [x1, y1, q], [x0, y1, q]], [0, 0, 1], 1);
      for (const [p0, p1, p2, p3] of [[x0 - e, y0 - e, x1 + e, y0], [x0 - e, y1, x1 + e, y1 + e], [x0 - e, y0, x0, y1], [x1, y0, x1 + e, y1]]) quad([[p0, p1, o], [p2, p1, o], [p2, p3, o], [p0, p3, o]], [0, 0, 1], 0);
      quad([[x0 - e, y1 + e, o], [x1 + e, y1 + e, o], [x1 + e, y1 + e, 0], [x0 - e, y1 + e, 0]], [0, 1, 0], 0); quad([[x0 - e, y0 - e, 0], [x1 + e, y0 - e, 0], [x1 + e, y0 - e, o], [x0 - e, y0 - e, o]], [0, -1, 0], 0);
      quad([[x0 - e, y0 - e, 0], [x0 - e, y0 - e, o], [x0 - e, y1 + e, o], [x0 - e, y1 + e, 0]], [-1, 0, 0], 0); quad([[x1 + e, y0 - e, o], [x1 + e, y0 - e, 0], [x1 + e, y1 + e, 0], [x1 + e, y1 + e, o]], [1, 0, 0], 0);
      L.push({ mat: { name: 's:P' + ((c += 3) % 10) }, pos: Float32Array.from(pos), nor: Float32Array.from(nor), lnor: Float32Array.from(lnor), local: Float32Array.from(local), idx: Uint32Array.from(idx) });
    } }
  return L;
}
