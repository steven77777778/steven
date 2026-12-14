// Procedural open-wheel race car model. Local frame: +z forward, +x left, +y up, origin on the ground under the CG.
import * as THREE from 'three';
import * as TX from './textures.js';
import { lit } from './registry.js';

export const CAR_DIM = { a: 1.98, b: 1.62, tf: 1.6, tr: 1.56, r: 0.36 };

const TEAL = [0.02, 0.36, 0.36];
const DARK = [0.035, 0.035, 0.04];
const ACCENT = [1.0, 0.33, 0.08];
const WHITE = [0.92, 0.93, 0.94];

// sections: {z, w, ht, hb, y, n, x}
function loft(sections, colorFn, ringN = 28) {
  const rows = sections.length;
  const pos = [], col = [], uv = [], idx = [];
  for (let r = 0; r < rows; r++) {
    const s = sections[r];
    const n = s.n || 2.6, xc = s.x || 0;
    for (let k = 0; k <= ringN; k++) {
      const t = (k / ringN) * Math.PI * 2;
      const c = Math.cos(t), si = Math.sin(t);
      const x = xc + s.w * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const hy = si >= 0 ? s.ht : s.hb;
      const y = s.y + hy * Math.sign(si) * Math.pow(Math.abs(si), 2 / n);
      pos.push(x, y, s.z);
      const cc = colorFn(s.z, y, s, si, c);
      col.push(cc[0], cc[1], cc[2]);
      uv.push(k / ringN, s.z);
    }
  }
  const rn = ringN + 1;
  for (let r = 0; r < rows - 1; r++) for (let k = 0; k < ringN; k++) {
    const a = r * rn + k, b = a + 1, c = a + rn, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // caps
  for (const r of [0, rows - 1]) {
    const s = sections[r];
    const ci = pos.length / 3;
    pos.push(s.x || 0, s.y, s.z);
    const cc = colorFn(s.z, s.y, s, 0, 0, true);
    col.push(cc[0], cc[1], cc[2]); uv.push(0.5, s.z);
    for (let k = 0; k < ringN; k++) {
      const a = r * rn + k, b = a + 1;
      if (r === 0) idx.push(ci, a, b); else idx.push(ci, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function airfoil(chord, thick, camber = 0.04) {
  const sh = new THREE.Shape();
  const n = 14, top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos(i / n * Math.PI)) / 2;
    const t = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    const yc = -camber * 4 * x * (1 - x); // inverted camber (downforce)
    top.push([x * chord, (yc + t) * chord]); bot.push([x * chord, (yc - t) * chord]);
  }
  sh.moveTo(top[0][0], top[0][1]);
  for (let i = 1; i <= n; i++) sh.lineTo(top[i][0], top[i][1]);
  for (let i = n; i >= 0; i--) sh.lineTo(bot[i][0], bot[i][1]);
  return sh;
}
// wing element along x (span), leading edge at z=lead, trailing towards -z
function wing(chord, span, y, lead, aoa, mat, thick = 0.1) {
  const g = new THREE.ExtrudeGeometry(airfoil(chord, thick), { depth: span, bevelEnabled: false, curveSegments: 2 });
  g.rotateY(Math.PI / 2);
  g.translate(-span / 2, 0, 0);
  g.rotateX(aoa);
  g.translate(0, y, lead);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function rod(p1, p2, r, mat) {
  const a = new THREE.Vector3(...p1), b = new THREE.Vector3(...p2);
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, 6);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true;
  return m;
}

function rimTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, '#3a3d42'); grd.addColorStop(0.7, '#1b1d20'); grd.addColorStop(1, '#0d0e10');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#5b6068'; g.lineWidth = 3;
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30); g.lineTo(128 + Math.cos(a + 0.25) * 118, 128 + Math.sin(a + 0.25) * 118); g.stroke(); }
  g.fillStyle = '#ff5414'; g.beginPath(); g.arc(128, 128, 22, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#16181b'; g.beginPath(); g.arc(128, 128, 12, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ff5414'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeWheel(width, front, mats) {
  const R = CAR_DIM.r, rr = 0.235;
  const w = width / 2;
  const prof = [
    [rr, -w * 0.92], [0.27, -w], [0.292, -w], [0.302, -w], [0.33, -w * 0.98], [0.35, -w * 0.9], [R, -w * 0.72],
    [R, w * 0.72], [0.35, w * 0.9], [0.33, w * 0.98], [0.302, w], [0.292, w], [0.27, w], [rr, w * 0.92]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(prof, 40);
  const cols = [];
  const per = prof.length;
  const band = front ? [0.85, 0.08, 0.06] : [0.85, 0.08, 0.06];
  for (let i = 0; i < g.attributes.position.count; i++) {
    const pi = i % per;
    const isBand = pi === 3 || pi === 10;
    const c = isBand ? band : [0.07, 0.07, 0.075];
    cols.push(c[0], c[1], c[2]);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.rotateZ(Math.PI / 2);
  const tyre = new THREE.Mesh(g, mats.rubber);
  tyre.castShadow = true; tyre.receiveShadow = true;
  const spin = new THREE.Group();
  spin.add(tyre);
  for (const sx of [-1, 1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(rr + 0.002, 32), mats.rim);
    disc.position.x = sx * w * 0.9;
    disc.rotation.y = sx * Math.PI / 2;
    spin.add(disc);
  }
  const pivot = new THREE.Group();
  pivot.add(spin);
  return { pivot, spin };
}

export class CarModel {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const carbon = TX.carbonTextures();
    carbon.map.repeat.set(4, 4); carbon.normalMap.repeat.set(4, 4); carbon.roughnessMap.repeat.set(4, 4);
    const paint = lit(new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.08, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.04 }));
    const carbonMat = lit(new THREE.MeshPhysicalMaterial({ map: carbon.map, normalMap: carbon.normalMap, roughnessMap: carbon.roughnessMap, metalness: 0.15, roughness: 1, clearcoat: 0.7, clearcoatRoughness: 0.12 }));
    const accentMat = lit(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...ACCENT), metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }));
    const tealMat = lit(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...TEAL), metalness: 0.08, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05 }));
    const blackMat = lit(new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.6 }));
    const titanium = lit(new THREE.MeshStandardMaterial({ color: 0x1a1c1f, metalness: 0.7, roughness: 0.35 }));
    const chrome = lit(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05 }));
    const rubber = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }));
    const rim = lit(new THREE.MeshStandardMaterial({ map: rimTexture(), metalness: 0.7, roughness: 0.35 }));
    this.mats = { paint, carbonMat, rubber, rim };
    const B = this.body;
    const add = (m) => { m.castShadow = true; m.receiveShadow = true; B.add(m); return m; };

    // ------------- main body: nose → cockpit → engine cover
    const main = [
      { z: 3.06, w: 0.05, ht: 0.035, hb: 0.03, y: 0.2 },
      { z: 2.96, w: 0.1, ht: 0.065, hb: 0.055, y: 0.215 },
      { z: 2.62, w: 0.15, ht: 0.095, hb: 0.08, y: 0.26 },
      { z: 2.2, w: 0.19, ht: 0.125, hb: 0.1, y: 0.32 },
      { z: 1.8, w: 0.23, ht: 0.15, hb: 0.13, y: 0.37 },
      { z: 1.4, w: 0.28, ht: 0.17, hb: 0.17, y: 0.42 },
      { z: 1.0, w: 0.32, ht: 0.18, hb: 0.22, y: 0.45 },
      { z: 0.6, w: 0.37, ht: 0.17, hb: 0.26, y: 0.47 },
      { z: 0.22, w: 0.39, ht: 0.2, hb: 0.3, y: 0.48 },
      { z: 0.05, w: 0.3, ht: 0.48, hb: 0.28, y: 0.53, n: 2.2 },
      { z: -0.25, w: 0.31, ht: 0.38, hb: 0.28, y: 0.52 },
      { z: -0.8, w: 0.27, ht: 0.27, hb: 0.27, y: 0.48 },
      { z: -1.3, w: 0.19, ht: 0.19, hb: 0.23, y: 0.44 },
      { z: -1.75, w: 0.11, ht: 0.11, hb: 0.15, y: 0.41 },
      { z: -1.98, w: 0.05, ht: 0.05, hb: 0.07, y: 0.41 }
    ];
    add(new THREE.Mesh(loft(main, (z, y, s, si, c, cap) => {
      if (cap) return DARK;
      if (si < -0.35) return DARK;
      if (z > 2.75) return ACCENT;
      if (z < 0.1 && z > -1.6 && si > 0.15 && Math.abs(c) < 0.18) return WHITE; // spine stripe
      if (si > -0.05 && si < 0.12 && z < 1.7 && z > -1.7) return ACCENT;     // side pin-stripe
      return TEAL;
    }, 36), paint));

    // ------------- sidepods
    for (const sx of [-1, 1]) {
      const sp = [
        { z: 0.78, w: 0.15, ht: 0.15, hb: 0.1, y: 0.37, x: 0.56, n: 3.2 },
        { z: 0.5, w: 0.21, ht: 0.19, hb: 0.13, y: 0.37, x: 0.59, n: 3 },
        { z: 0.0, w: 0.22, ht: 0.18, hb: 0.13, y: 0.36, x: 0.56 },
        { z: -0.55, w: 0.18, ht: 0.14, hb: 0.11, y: 0.33, x: 0.46 },
        { z: -1.05, w: 0.12, ht: 0.1, hb: 0.09, y: 0.3, x: 0.34 },
        { z: -1.4, w: 0.05, ht: 0.05, hb: 0.05, y: 0.28, x: 0.25 }
      ].map(s => ({ ...s, x: s.x * sx }));
      const g = loft(sp, (z, y, s, si, c, cap) => cap ? [0.01, 0.01, 0.012] : (si < -0.3 ? DARK : (z < -0.2 && si > 0.6 ? WHITE : TEAL)), 24);
      add(new THREE.Mesh(g, paint));
      // mirror
      add(rod([0.33 * sx, 0.58, 0.72], [0.52 * sx, 0.66, 0.74], 0.012, carbonMat));
      const mh = add(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.07, 0.06), tealMat)); mh.position.set(0.56 * sx, 0.67, 0.74);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.055), chrome); glass.position.set(0.56 * sx, 0.67, 0.709); glass.rotation.y = Math.PI; B.add(glass);
    }

    // ------------- cockpit opening, driver
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 28), blackMat);
    hole.scale.set(0.23, 0.3, 1); hole.rotation.x = -Math.PI / 2 - 0.03; hole.position.set(0, 0.66, 0.5); B.add(hole);
    const helmetMat = lit(new THREE.MeshPhysicalMaterial({ color: 0xffd400, metalness: 0.2, roughness: 0.3, clearcoat: 1 }));
    const visorMat = lit(new THREE.MeshPhysicalMaterial({ color: 0x080808, metalness: 0.9, roughness: 0.05 }));
    this.helmet = new THREE.Group();
    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 16), helmetMat); hm.scale.set(1, 1, 1.12); hm.castShadow = true;
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.137, 24, 8, Math.PI / 2 - 0.9, 1.8, 1.15, 0.5), visorMat);
    visor.rotation.y = 0; this.helmet.add(hm, visor);
    this.helmet.position.set(0, 0.79, 0.4);
    B.add(this.helmet);

    // ------------- halo
    const haloPts = [[0.34, 0.6, 0.06], [0.33, 0.8, 0.3], [0.24, 0.88, 0.66], [0, 0.9, 0.82], [-0.24, 0.88, 0.66], [-0.33, 0.8, 0.3], [-0.34, 0.6, 0.06]].map(p => new THREE.Vector3(...p));
    add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(haloPts), 40, 0.027, 8), titanium));
    add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.9, 0.82], [0, 0.78, 1.0], [0, 0.64, 1.08]].map(p => new THREE.Vector3(...p))), 12, 0.025, 8), titanium));

    // ------------- floor + diffuser
    const fl = new THREE.Shape();
    [[0.42, 1.55], [0.78, 1.05], [0.8, -1.3], [0.62, -1.72], [-0.62, -1.72], [-0.8, -1.3], [-0.78, 1.05], [-0.42, 1.55]].forEach(([x, z], i) => i ? fl.lineTo(x, z) : fl.moveTo(x, z));
    const flg = new THREE.ExtrudeGeometry(fl, { depth: 0.03, bevelEnabled: false }); flg.rotateX(Math.PI / 2); flg.translate(0, 0.075, 0);
    add(new THREE.Mesh(flg, carbonMat));
    const dif = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.62), carbonMat); dif.position.set(0, 0.18, -1.98); dif.rotation.x = Math.PI / 2 - 0.45; dif.material.side = THREE.DoubleSide; add(dif);
    for (const x of [-0.55, -0.2, 0.2, 0.55]) { const st = add(new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.25, 0.55), carbonMat)); st.position.set(x, 0.17, -1.95); }

    // ------------- front wing
    const fws = 1.68;
    add(wing(0.34, fws, 0.085, 3.18, 0.07, carbonMat, 0.09));
    add(wing(0.22, fws - 0.25, 0.125, 2.89, 0.38, carbonMat, 0.1));
    add(wing(0.17, fws - 0.32, 0.185, 2.74, 0.62, tealMat, 0.1));
    add(wing(0.13, fws - 0.38, 0.245, 2.62, 0.88, accentMat, 0.1));
    for (const sx of [-1, 1]) {
      const ep = new THREE.Shape(); [[3.2, 0.06], [3.22, 0.22], [2.9, 0.34], [2.45, 0.33], [2.45, 0.06]].forEach(([z, y], i) => i ? ep.lineTo(z, y) : ep.moveTo(z, y));
      const eg = new THREE.ExtrudeGeometry(ep, { depth: 0.018, bevelEnabled: false }); eg.rotateY(-Math.PI / 2); eg.translate(sx * 0.85 + 0.009, 0, 0);
      add(new THREE.Mesh(eg, tealMat));
    }
    // nose pylons
    for (const sx of [-1, 1]) { const p = add(new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.14, 0.25), carbonMat)); p.position.set(0.08 * sx, 0.14, 2.92); }

    // ------------- rear wing
    const rws = 0.98;
    add(wing(0.3, rws, 0.79, -1.98, 0.16, carbonMat, 0.12));
    this.flap = new THREE.Group();
    this.flap.position.set(0, 0.88, -2.24);
    const flapMesh = wing(0.21, rws, 0, 0, 0, tealMat, 0.1);
    this.flap.add(flapMesh);
    this.flap.rotation.x = 0.62;
    B.add(this.flap);
    add(wing(0.18, 0.78, 0.4, -1.92, 0.25, carbonMat, 0.12));
    const epTex = TX.labelTexture('EIFEL', { w: 256, h: 128, bg: '#0a5c5c', fg: '#ffffff', size: 70, italic: true, stripe: '#ff5414' });
    const epMat = lit(new THREE.MeshPhysicalMaterial({ map: epTex, roughness: 0.3, clearcoat: 1 }));
    for (const sx of [-1, 1]) {
      const ep = add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.66, 0.6), tealMat)); ep.position.set(sx * 0.5, 0.71, -2.2);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), epMat); lab.position.set(sx * 0.512, 0.8, -2.2); lab.rotation.y = sx * Math.PI / 2; B.add(lab);
    }
    add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.22), carbonMat)).position.set(0, 0.62, -1.9);
    // shark fin
    const fin = new THREE.Shape(); [[0.05, 1.0], [-1.6, 0.62], [-1.6, 0.5], [0.0, 0.6]].forEach(([z, y], i) => i ? fin.lineTo(z, y) : fin.moveTo(z, y));
    const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.008, bevelEnabled: false }); fg.rotateY(-Math.PI / 2); fg.translate(0.004, 0, 0);
    add(new THREE.Mesh(fg, tealMat));
    // airbox intake
    const intake = new THREE.Mesh(new THREE.CircleGeometry(1, 20), blackMat); intake.scale.set(0.1, 0.12, 1); intake.position.set(0, 0.88, 0.12); B.add(intake);
    // rain light + exhaust
    this.rainLight = new THREE.MeshBasicMaterial({ color: 0x330000 });
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.03), this.rainLight); rl.position.set(0, 0.36, -2.1); B.add(rl);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.15, 12), titanium)).position.set(0, 0.47, -2.02);
    B.children[B.children.length - 1].rotation.x = Math.PI / 2;

    // ------------- wheels & suspension
    const D = CAR_DIM;
    this.wheels = [];
    const spots = [[D.tf / 2, D.a, 0.305, true], [-D.tf / 2, D.a, 0.305, true], [D.tr / 2, -D.b, 0.405, false], [-D.tr / 2, -D.b, 0.405, false]];
    for (const [x, z, w, front] of spots) {
      const wh = makeWheel(w, front, { rubber, rim });
      wh.pivot.position.set(x, D.r, z);
      this.root.add(wh.pivot);
      this.wheels.push(wh);
      const sx = Math.sign(x);
      const inner = sx * (Math.abs(x) - w / 2 - 0.03);
      const cy = front ? 0.38 : 0.36;
      add(rod([sx * 0.22, cy + 0.07, z + 0.2], [inner, D.r + 0.12, z], 0.016, carbonMat));
      add(rod([sx * 0.22, cy + 0.07, z - 0.25], [inner, D.r + 0.12, z], 0.016, carbonMat));
      add(rod([sx * 0.2, cy - 0.12, z + 0.25], [inner, D.r - 0.1, z], 0.016, carbonMat));
      add(rod([sx * 0.2, cy - 0.12, z - 0.25], [inner, D.r - 0.1, z], 0.016, carbonMat));
      add(rod([sx * 0.2, cy - 0.05, z - 0.02], [inner, D.r, z + 0.05], 0.014, carbonMat));
    }

    // ------------- steering wheel with live display & shift lights
    this.wheelGroup = new THREE.Group();
    this.wheelGroup.position.set(0, 0.585, 0.74);
    this.wheelGroup.rotation.x = -0.35;
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.13, 0.04), carbonMat); this.wheelGroup.add(sw);
    for (const sx of [-1, 1]) { const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 10), blackMat); grip.position.set(sx * 0.15, -0.01, 0); this.wheelGroup.add(grip); }
    this.dash = document.createElement('canvas'); this.dash.width = 128; this.dash.height = 64;
    this.dashTex = new THREE.CanvasTexture(this.dash); this.dashTex.colorSpace = THREE.SRGBColorSpace;
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.055), new THREE.MeshBasicMaterial({ map: this.dashTex }));
    disp.position.set(0, -0.005, -0.021); disp.rotation.y = Math.PI; this.wheelGroup.add(disp);
    this.leds = [];
    for (let k = 0; k < 15; k++) {
      const m = new THREE.MeshBasicMaterial({ color: 0x111111 });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.004), m);
      led.position.set(-(k - 7) * 0.0125, 0.055, -0.022); this.wheelGroup.add(led);
      this.leds.push(m);
    }
    B.add(this.wheelGroup);
    this.dashT = 0;

    // ------------- contact shadow
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 6.2), new THREE.MeshBasicMaterial({ map: TX.blobShadowTexture(), transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    blob.rotation.x = -Math.PI / 2; blob.position.set(0, 0.03, 0.1); blob.renderOrder = 1;
    this.root.add(blob);
  }

  setCockpitView(on) { this.helmet.visible = !on; }

  update(dt, s) {
    // wheels
    const D = CAR_DIM;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      if (i < 2) w.pivot.rotation.y = s.steerAngle;
      w.spin.rotation.x += s.wheelOmega[i] * dt;
      w.pivot.position.y = D.r + s.wheelLift[i];
    }
    this.body.rotation.set(s.bodyPitch, 0, s.bodyRoll);
    this.body.position.y = s.bodyHeave;
    this.wheelGroup.rotation.z = -s.steerInput * 1.4;
    this.flap.rotation.x = s.drs ? 0.12 : 0.62;
    // shift lights
    const f = (s.rpm - 9500) / (12100 - 9500);
    for (let k = 0; k < 15; k++) {
      const on = f * 15 > k;
      const c = s.rpm > 12050 ? (Math.floor(performance.now() / 70) % 2 ? 0x2266ff : 0x000000) : (k < 5 ? 0x22ff44 : k < 10 ? 0xff2020 : 0x6a4dff);
      this.leds[k].color.setHex(on ? c : 0x101010);
    }
    this.rainLight.color.setHex(Math.floor(performance.now() / 160) % 2 && s.harvest ? 0xff1010 : 0x3a0000);
    this.dashT -= dt;
    if (this.dashT <= 0) {
      this.dashT = 0.08;
      const g = this.dash.getContext('2d');
      g.fillStyle = '#05070a'; g.fillRect(0, 0, 128, 64);
      g.fillStyle = '#ffffff'; g.font = 'bold 40px monospace'; g.textAlign = 'center';
      g.fillText(s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : String(s.gear), 64, 42);
      g.font = 'bold 15px monospace'; g.textAlign = 'left'; g.fillStyle = '#36f5c4';
      g.fillText(String(Math.round(s.speed * 3.6)), 4, 18);
      g.textAlign = 'right'; g.fillStyle = s.drs ? '#36f57a' : '#555';
      g.fillText('DRS', 124, 18);
      g.fillStyle = '#ffb020'; g.fillText(s.lapStr || '', 124, 60);
      this.dashTex.needsUpdate = true;
    }
  }
}
