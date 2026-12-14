// Procedural PBR textures generated on canvases (albedo / roughness / normal).
import * as THREE from 'three';

let maxAniso = 8;
export function setAnisotropy(a) { maxAniso = a; }

// ---------- noise ----------
function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
// tileable value noise with period p
function vnoise(x, y, p, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p;
  const x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, p, oct, s) {
  let f = 0, amp = 0.5, tot = 0;
  for (let i = 0; i < oct; i++) {
    f += amp * vnoise(x, y, p, s + i * 17);
    tot += amp; x *= 2; y *= 2; p *= 2; amp *= 0.5;
  }
  return f / tot;
}
export const noise2 = (x, y, s = 0) => vnoise(x, y, 1 << 20, s);
export const fbm2 = (x, y, oct = 4, s = 0) => fbm(x, y, 1 << 20, oct, s);

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTexture(canvas, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

// Build albedo, roughness and normal maps from a per-pixel callback.
// fn(u, v) -> [r, g, b, height, rough]
function pbrSet(size, fn, normalStrength = 2) {
  const n = size * size;
  const col = new Uint8ClampedArray(n * 4);
  const rgh = new Uint8ClampedArray(n * 4);
  const hgt = new Float32Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const o = fn(x / size, y / size, x, y);
      col[i * 4] = o[0]; col[i * 4 + 1] = o[1]; col[i * 4 + 2] = o[2]; col[i * 4 + 3] = 255;
      hgt[i] = o[3];
      const r = o[4] * 255;
      rgh[i * 4] = r; rgh[i * 4 + 1] = r; rgh[i * 4 + 2] = r; rgh[i * 4 + 3] = 255;
    }
  }
  const nrm = new Uint8ClampedArray(n * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xl = (x - 1 + size) % size, xr = (x + 1) % size;
      const yu = (y - 1 + size) % size, yd = (y + 1) % size;
      const dx = (hgt[y * size + xr] - hgt[y * size + xl]) * normalStrength;
      const dy = (hgt[yd * size + x] - hgt[yu * size + x]) * normalStrength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      nrm[i] = (-dx / l * 0.5 + 0.5) * 255;
      nrm[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      nrm[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      nrm[i + 3] = 255;
    }
  }
  const mk = (data, srgb) => {
    const c = makeCanvas(size, size);
    c.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
    return toTexture(c, srgb);
  };
  return { map: mk(col, true), roughnessMap: mk(rgh, false), normalMap: mk(nrm, false) };
}

export function asphaltTextures(size = 1024) {
  const P = 16;
  return pbrSet(size, (u, v, x, y) => {
    const big = fbm(u * 4, v * 4, 4, 3, 1);
    const mid = fbm(u * P * 2, v * P * 2, P * 2, 3, 2);
    const g = hash(x, y, 7);
    const stone = hash(x >> 1, y >> 1, 9);
    let b = 46 + big * 18 + mid * 14 + (g - 0.5) * 30;
    let hgtv = mid * 0.6 + g * 0.4;
    let rough = 0.78 + mid * 0.12 + (g - 0.5) * 0.1;
    if (stone > 0.965) { b += 38 + g * 30; hgtv += 0.8; rough -= 0.2; }
    else if (stone < 0.03) { b -= 18; hgtv -= 0.6; }
    // fine cracks / seams
    const crack = Math.abs(fbm(u * 3, v * 3, 3, 5, 5) - 0.5);
    if (crack < 0.0035) { b *= 0.8; hgtv -= 0.4; rough -= 0.05; }
    const r = b * 0.98, gg = b * 0.99, bb = b * 1.03;
    return [r, gg, bb, hgtv, Math.min(1, Math.max(0.4, rough))];
  }, 1.6);
}

export function grassTextures(size = 512) {
  return pbrSet(size, (u, v, x, y) => {
    const patch = fbm(u * 3, v * 3, 3, 3, 21);
    const blades = fbm(u * 64, v * 16, 64, 2, 22);
    const g = hash(x, y, 23);
    const t = patch * 0.6 + blades * 0.25 + g * 0.15;
    const r = 40 + t * 38 + (patch > 0.62 ? 18 : 0);
    const gg = 76 + t * 56;
    const b = 34 + t * 22;
    return [r, gg, b, blades * 0.7 + g * 0.3, 0.92 - g * 0.08];
  }, 3);
}

export function gravelTextures(size = 512) {
  return pbrSet(size, (u, v, x, y) => {
    const cell = 48;
    const cx = Math.floor(u * cell), cy = Math.floor(v * cell);
    let best = 9, best2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const wx = ((gx % cell) + cell) % cell, wy = ((gy % cell) + cell) % cell;
      const px = gx + hash(wx, wy, 31), py = gy + hash(wx, wy, 32);
      const d = Math.hypot(u * cell - px, v * cell - py);
      if (d < best) { best2 = best; best = d; id = hash(wx, wy, 33); }
      else if (d < best2) best2 = d;
    }
    const edge = best2 - best;
    const h = Math.min(1, edge * 2.5);
    const shade = 150 + id * 70 - (1 - h) * 60;
    return [shade * 1.02, shade * 0.92, shade * 0.78, h, 0.95];
  }, 4);
}

export function concreteTextures(size = 256) {
  return pbrSet(size, (u, v, x, y) => {
    const n = fbm(u * 8, v * 8, 8, 4, 41);
    const g = hash(x, y, 42);
    const b = 150 + n * 50 + (g - 0.5) * 20;
    return [b, b * 0.99, b * 0.96, n, 0.85];
  }, 1);
}

// Red/white kerb stripes: u across kerb, v along (2 stripes per tile)
export function kerbTexture() {
  const c = makeCanvas(64, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#c8141c'; g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#efefe9'; g.fillRect(0, 128, 64, 128);
  // grime
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = `rgba(40,30,25,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 64, Math.random() * 256, 2, 2);
  }
  g.fillStyle = 'rgba(30,30,30,0.35)'; g.fillRect(0, 0, 4, 256); g.fillRect(60, 0, 4, 256);
  return toTexture(c, true);
}

export function carbonTextures() {
  return pbrSet(128, (u, v, x, y) => {
    const tx = Math.floor(u * 16), ty = Math.floor(v * 16);
    const fx = (u * 16) % 1, fy = (v * 16) % 1;
    const dir = ((tx + ty) >> 1) % 2 === 0;
    const w = dir ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
    const b = 18 + w * 22;
    return [b, b, b * 1.05, w, 0.35 + (1 - w) * 0.2];
  }, 2);
}

export function wireFenceTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(170,175,180,1)';
  g.lineWidth = 2.2;
  for (let i = -128; i < 256; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
    g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke();
  }
  return toTexture(c, true);
}

export function labelTexture(text, opts = {}) {
  const w = opts.w || 512, h = opts.h || 256;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.fillStyle = opts.bg || '#fff';
  g.fillRect(0, 0, w, h);
  if (opts.border) {
    g.strokeStyle = opts.border; g.lineWidth = h * 0.08;
    g.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08);
  }
  if (opts.stripe) { g.fillStyle = opts.stripe; g.fillRect(0, h * 0.78, w, h * 0.22); }
  g.fillStyle = opts.fg || '#111';
  g.font = `${opts.weight || 800} ${opts.size || h * 0.62}px ${opts.font || '"Arial Black", Arial, sans-serif'}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (opts.italic) g.setTransform(1, 0, -0.18, 1, h * 0.09, 0);
  g.fillText(text, w / 2, h * (opts.stripe ? 0.42 : 0.53));
  return toTexture(c, true, false);
}

export function tireSmokeTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return toTexture(c, true, false);
}

export function blobShadowTexture() {
  const c = makeCanvas(128, 256);
  const g = c.getContext('2d');
  const img = g.createImageData(128, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
    const dx = (x - 63.5) / 64, dy = (y - 127.5) / 128;
    const d = Math.max(Math.abs(dx) ** 3 + Math.abs(dy) ** 3, 0) ** (1 / 3);
    const a = Math.max(0, 1 - d) ** 1.6;
    const i = (y * 128 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
    img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  return toTexture(c, false, false);
}

export function seatsTexture() {
  const c = makeCanvas(256, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#2a2d33'; g.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 8) {
    g.fillStyle = Math.random() < 0.5 ? '#1667b5' : '#1c5a9a';
    g.fillRect(x + 1, 10, 6, 30);
  }
  return toTexture(c, true);
}

export function windowTexture() {
  const c = makeCanvas(256, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#d9dde2'; g.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 32) for (let y = 0; y < 128; y += 64) {
    const grd = g.createLinearGradient(0, y, 0, y + 44);
    grd.addColorStop(0, '#5e7894'); grd.addColorStop(1, '#22303f');
    g.fillStyle = grd; g.fillRect(x + 3, y + 10, 26, 44);
  }
  return toTexture(c, true);
}
