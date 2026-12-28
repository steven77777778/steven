import * as THREE from 'three';
/** Tileable micro-surface map (rg: normal, b: albedo grain, a: roughness grain). It fills in the grit between the
 * texels of the scans when the camera is within a few metres of a surface. Built once on the CPU, no download. */
export function detailTexture(size = 512, aniso = 16): THREE.DataTexture {
  const n = size * size, h = new Float32Array(n), g = new Float32Array(n); let seed = 1337; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const octave = (cells: number, amp: number, out: Float32Array, ridge = false) => {
    const L = new Float32Array(cells * cells); for (let i = 0; i < L.length; i++) L[i] = rnd(); const k = cells / size;
    for (let y = 0; y < size; y++) { const fy = y * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = (y0 % cells) * cells, b = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < size; x++) { const fx = x * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c = x0 % cells, d = (x0 + 1) % cells; const v = (L[a + c] * (1 - sx) + L[a + d] * sx) * (1 - sy) + (L[b + c] * (1 - sx) + L[b + d] * sx) * sy; out[y * size + x] += amp * (ridge ? 1 - Math.abs(v * 2 - 1) : v); } }
  };
  for (const [c, a] of [[16, 0.22], [37, 0.3], [83, 0.34], [171, 0.3], [256, 0.22]]) octave(c, a, h); octave(23, 0.18, h, true);
  for (const [c, a] of [[9, 0.3], [41, 0.35], [128, 0.35]]) octave(c, a, g);
  // sparse pits and grains: aggregate in asphalt, pores in concrete
  for (let i = 0; i < size * 9; i++) { const cx = rnd() * size, cy = rnd() * size, r = 1.2 + rnd() * rnd() * 5, s = rnd() < 0.62 ? -0.34 : 0.26; for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const d = Math.hypot(x - cx, y - cy) / r; if (d < 1) { const q = ((y + size) % size) * size + ((x + size) % size); h[q] += s * (1 - d * d); g[q] += s * 0.5 * (1 - d * d); } } }
  const stat = (a: Float32Array) => { let m = 0, v = 0; for (const x of a) m += x; m /= n; for (const x of a) v += (x - m) ** 2; return [m, Math.sqrt(v / n)]; }; const [gm, gs] = stat(g), [hm, hs] = stat(h);
  const out = new Uint8Array(n * 4), at = (x: number, y: number) => (h[((y + size) % size) * size + ((x + size) % size)] - hm) / hs; const q8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, dx = (at(x - 1, y) - at(x + 1, y)) * 0.55, dy = (at(x, y - 1) - at(x, y + 1)) * 0.55, l = Math.hypot(dx, dy, 1); out[i * 4] = q8(0.5 + (dx / l) * 0.5); out[i * 4 + 1] = q8(0.5 + (dy / l) * 0.5); out[i * 4 + 2] = q8(0.5 + ((g[i] - gm) / gs) * 0.13 + at(x, y) * 0.05); out[i * 4 + 3] = q8(0.5 - at(x, y) * 0.14); }
  const t = new THREE.DataTexture(out, size, size, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
