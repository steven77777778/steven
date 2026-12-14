// Sky, sun (time of day), clouds, image-based lighting, terrain and forest.
import * as THREE from 'three';
import * as TX from './textures.js';
import { lit } from './registry.js';
import { grassColor } from './track.js';

const LAT = 50.33 * Math.PI / 180;           // Eifel latitude
const DECL = 23.2 * Math.PI / 180;           // early summer
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function sunDirection(hours, out = new THREE.Vector3()) {
  const H = (hours - 13.6) * 15 * Math.PI / 180;
  const sinAlt = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H);
  const alt = Math.asin(sinAlt);
  let cosAz = (Math.sin(DECL) - sinAlt * Math.sin(LAT)) / (Math.cos(alt) * Math.cos(LAT));
  cosAz = Math.min(1, Math.max(-1, cosAz));
  let az = Math.acos(cosAz);
  if (H > 0) az = 2 * Math.PI - az;
  // north = -z, east = +x
  out.set(Math.cos(alt) * Math.sin(az), Math.sin(alt), -Math.cos(alt) * Math.cos(az));
  return out;
}

const SKY_VS = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = (modelMatrix * vec4(position,1.0)).xyz - cameraPosition;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
  gl_Position = p; gl_Position.z = gl_Position.w;
}`;
const SKY_FS = /* glsl */`
varying vec3 vDir;
uniform float uTime; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uCover;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5;} return s; }
void main(){
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  float mu = dot(d, uSun);
  float sunAlt = uSun.y;
  vec3 sky = mix(uHorizon, uZenith, pow(up, 0.42));
  // horizon haze band
  sky = mix(sky, uHorizon * 1.08, exp(-up * 14.0) * 0.6);
  // warm scattering toward the sun when it is low
  float low = 1.0 - smoothstep(0.02, 0.5, sunAlt);
  sky += vec3(1.0, 0.42, 0.12) * low * pow(max(mu, 0.0), 5.0) * exp(-up * 3.0) * 1.4;
  // mie glow + disc
  sky += uSunCol * (pow(max(mu, 0.0), 300.0) * 3.0 + pow(max(mu, 0.0), 24.0) * 0.45 + pow(max(mu, 0.0), 4.0) * 0.08);
  sky += uSunCol * smoothstep(0.99965, 0.99985, mu) * 60.0;
  // below the horizon
  if (d.y < 0.0) sky = mix(uHorizon * 0.9, uGround, smoothstep(0.0, -0.12, d.y));
  // clouds on a virtual plane
  if (d.y > 0.01) {
    vec2 uv = d.xz / (d.y + 0.08) * 0.5 + vec2(uTime * 0.004, uTime * 0.0016);
    float c = fbm(uv * 1.2);
    float c2 = fbm(uv * 1.2 + uSun.xz * 0.05);
    float dens = smoothstep(uCover, uCover + 0.26, c) * smoothstep(0.01, 0.2, d.y);
    float shade = clamp(1.0 - (c - c2) * 5.0, 0.35, 1.25);
    vec3 cc = uHorizon * 0.85 + uSunCol * (0.5 * shade + 1.2 * pow(max(mu, 0.0), 10.0));
    cc = mix(cc, uZenith * 0.6 + uHorizon * 0.4, smoothstep(0.62, 0.95, c) * 0.35);
    sky = mix(sky, cc, dens * 0.95);
  }
  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Environment {
  constructor(renderer, scene, quality) {
    this.renderer = renderer;
    this.scene = scene;
    this.quality = quality;
    this.hours = 15.5;
    this.sunDir = new THREE.Vector3();
    this.sunColor = new THREE.Color();
    this.ambColor = new THREE.Color();
    this.fogColor = new THREE.Color();

    // sky dome with clouds (follows the camera)
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uCover: { value: 0.56 },
        uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }
      }
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), this.skyMat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    scene.add(this.sky);
    this.cloudMat = this.skyMat;
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(this.sky.geometry, this.skyMat));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;
    this.lastEnvSun = new THREE.Vector3(0, -1, 0);

    scene.fog = new THREE.FogExp2(0xb8c6d4, 0.00028);
  }

  setTime(hours) {
    this.hours = hours;
    sunDirection(hours, this.sunDir);
    const alt = this.sunDir.y;
    const day = smoothstep(-0.05, 0.25, alt);
    const warm = 1 - smoothstep(0.02, 0.45, alt);
    this.sunColor.setRGB(1.0, 0.93 - warm * 0.35, 0.84 - warm * 0.55);
    this.sunIntensity = 4.6 * smoothstep(-0.03, 0.12, alt);
    this.ambColor.setRGB(0.55 + warm * 0.25, 0.62 + warm * 0.05, 0.75 - warm * 0.2).multiplyScalar(0.25 + day * 0.85);
    const u = this.skyMat.uniforms;
    u.uSun.value.copy(this.sunDir);
    u.uSunCol.value.copy(this.sunColor).multiplyScalar(0.3 + day * 1.1);
    const dusk = smoothstep(-0.12, 0.3, alt);
    u.uZenith.value.setRGB(0.035 + dusk * 0.05, 0.07 + dusk * 0.22, 0.16 + dusk * 0.62);
    u.uHorizon.value.setRGB(0.42 + warm * 0.45, 0.55 + warm * 0.12, 0.72 - warm * 0.25).multiplyScalar(0.15 + dusk * 1.05);
    u.uGround.value.setRGB(0.1, 0.12, 0.08).multiplyScalar(0.2 + day);
    this.fogColor.copy(u.uHorizon.value).multiplyScalar(0.92);
    this.scene.fog.color.copy(this.fogColor);
    this.scene.environmentIntensity = 0.3 + day * 0.32;
    if (this.csm) {
      this.csm.lightDirection.copy(this.sunDir).negate();
      for (const l of this.csm.lights) { l.color.copy(this.sunColor); l.intensity = this.sunIntensity; }
    }
    if (this.hemi) {
      this.hemi.color.copy(this.ambColor); this.hemi.intensity = 0.25 + day * 0.35;
    }
    if (this.sunDir.angleTo(this.lastEnvSun) > 0.01) this.updateEnv();
  }

  updateEnv() {
    this.lastEnvSun.copy(this.sunDir);
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 10000);
    this.scene.environment = this.envRT.texture;
    if (old) old.dispose();
  }

  update(dt, camera) {
    this.skyMat.uniforms.uTime.value += dt;
    if (this.windTime) this.windTime.value += dt;
    this.sky.position.copy(camera.position);
  }

  // ------------------------------------------------------------- terrain
  buildTerrain(track) {
    const N = track.N;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < N; i++) { minX = Math.min(minX, track.px[i]); maxX = Math.max(maxX, track.px[i]); minZ = Math.min(minZ, track.pz[i]); maxZ = Math.max(maxZ, track.pz[i]); }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const size = 6400, seg = this.quality.terrainSeg;
    const step = size / seg;
    const vx = seg + 1;
    const count = vx * vx;
    const H = new Float32Array(count), D = new Float32Array(count), NI = new Int32Array(count), OUT = new Float32Array(count);
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    const tmp = [0, 0, 0];
    for (let gz = 0; gz < vx; gz++) {
      for (let gx = 0; gx < vx; gx++) {
        const o = gz * vx + gx;
        const x = cx - size / 2 + gx * step, z = cz - size / 2 + gz * step;
        // nearest sample (coarse then refine)
        let best = 0, bd = Infinity;
        for (let i = 0; i < N; i += 6) { const d = (track.px[i] - x) ** 2 + (track.pz[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
        for (let j = -6; j <= 6; j++) { const i = track.W(best + j); const d = (track.px[i] - x) ** 2 + (track.pz[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
        const d = Math.sqrt(bd);
        const lat = (x - track.px[best]) * track.nx[best] + (z - track.pz[best]) * track.nz[best];
        const side = lat < 0 ? 0 : 1;
        const rib = track.ribbon[side][best];
        const out = d - rib;
        const baseY = track.py[best];
        // natural hills
        const f1 = TX.fbm2(x * 0.0022 + 11, z * 0.0022 + 7, 4, 51);
        const f2 = TX.fbm2(x * 0.0007 + 3, z * 0.0007 + 19, 3, 52);
        const amp = smoothstep(10, 420, out);
        const far = smoothstep(500, 2600, d);
        let nat = baseY + amp * ((f1 - 0.42) * 48) + far * (f2 * 220 - 40);
        const near = baseY + track.shoulderH(side, best, Math.min(d, rib)) - 1.8;
        const blend = smoothstep(4, 80, out);
        let h = out < 4 ? near : near + (nat - near) * blend;
        if (out < 4) h = Math.min(h, near);
        H[o] = h; D[o] = d; NI[o] = best; OUT[o] = out;
        pos[o * 3] = x; pos[o * 3 + 1] = h; pos[o * 3 + 2] = z;
        uv[o * 2] = x / 7; uv[o * 2 + 1] = z / 7;
        grassColor(x, z, tmp);
        const forest = this.forestMask(x, z, out);
        const fk = 1 - forest * 0.55;
        const rock = smoothstep(0.75, 0.95, far * f2);
        col[o * 3] = tmp[0] * (fk + forest * 0.38) * (1 - rock) + rock * 0.9;
        col[o * 3 + 1] = tmp[1] * fk * (1 - rock) + rock * 0.85;
        col[o * 3 + 2] = tmp[2] * (fk + forest * 0.1) * (1 - rock) + rock * 0.8;
      }
    }
    const idx = [];
    for (let gz = 0; gz < seg; gz++) for (let gx = 0; gx < seg; gx++) {
      const a = gz * vx + gx, b = a + 1, c = a + vx, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const grass = TX.grassTextures(512);
    const mat = lit(new THREE.MeshStandardMaterial({ map: grass.map, normalMap: grass.normalMap, vertexColors: true, roughness: 0.96, normalScale: new THREE.Vector2(0.5, 0.5) }));
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.terrain = { cx, cz, size, step, vx, H, D, NI, OUT };
  }

  forestMask(x, z, out) {
    const f = TX.fbm2(x * 0.0016 + 40, z * 0.0016 + 90, 3, 61);
    return smoothstep(0.38, 0.52, f) * smoothstep(6, 30, out);
  }

  heightAt(x, z) {
    const T = this.terrain;
    const fx = (x - (T.cx - T.size / 2)) / T.step, fz = (z - (T.cz - T.size / 2)) / T.step;
    const ix = Math.max(0, Math.min(T.vx - 2, Math.floor(fx))), iz = Math.max(0, Math.min(T.vx - 2, Math.floor(fz)));
    const tx = fx - ix, tz = fz - iz;
    const o = iz * T.vx + ix;
    const h00 = T.H[o], h10 = T.H[o + 1], h01 = T.H[o + T.vx], h11 = T.H[o + T.vx + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }
  outAt(x, z) {
    const T = this.terrain;
    const ix = Math.round((x - (T.cx - T.size / 2)) / T.step), iz = Math.round((z - (T.cz - T.size / 2)) / T.step);
    if (ix < 0 || iz < 0 || ix >= T.vx || iz >= T.vx) return { out: 1e9, d: 1e9 };
    const o = iz * T.vx + ix;
    return { out: T.OUT[o], d: T.D[o] };
  }

  // ------------------------------------------------------------- forest
  buildForest(track, exclusions) {
    const T = this.terrain;
    const conifer = coniferGeometry();
    const decid = deciduousGeometry();
    const conTrunk = trunkGeometry(0.9, 0.03, 0.012, []);
    const decTrunk = trunkGeometry(0.62, 0.045, 0.025, [[0.4, 0, 0.25], [0.45, 2.1, 0.22], [0.5, 4.2, 0.2]]);
    const windU = this.windTime = { value: 0 };
    const mat = lit(new THREE.MeshStandardMaterial({ map: foliageAtlas(), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82, metalness: 0 }), (sh) => {
      sh.uniforms.uWind = windU;
      sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05;
        #else
        float ph = 0.0;
        #endif
        float sway = sin(uWind * 1.4 + ph) * 0.012 + sin(uWind * 3.1 + ph * 2.0) * 0.004;
        transformed.x += sway * position.y * position.y;
        transformed.z += sway * 0.6 * position.y * position.y;`);
      sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
    });
    const bark = lit(new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.95 }));
    const target = this.quality.trees;
    const chunk = 800;
    const buckets = new Map();
    let placed = 0, tries = 0;
    let seed = 12345;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const half = T.size / 2 - 50;
    while (placed < target && tries < target * 12) {
      tries++;
      // bias placement toward the circuit so the near field is dense
      const ring = rnd();
      let x, z;
      if (ring < 0.72) {
        const i = Math.floor(rnd() * track.N);
        const side = rnd() < 0.5 ? -1 : 1;
        const d = track.ribbon[side < 0 ? 0 : 1][i] + 6 + Math.pow(rnd(), 1.6) * 520;
        x = track.px[i] + track.nx[i] * side * d + (rnd() - 0.5) * 20;
        z = track.pz[i] + track.nz[i] * side * d + (rnd() - 0.5) * 20;
      } else {
        x = T.cx + (rnd() * 2 - 1) * half; z = T.cz + (rnd() * 2 - 1) * half;
      }
      const o = this.outAt(x, z);
      if (o.out < 7) continue;
      const fm = this.forestMask(x, z, o.out);
      const near = o.out < 60 ? 0.35 : 0;
      if (rnd() > Math.max(fm, near * 0.5) + 0.04) continue;
      let blocked = false;
      for (const e of exclusions) if ((x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r) { blocked = true; break; }
      if (blocked) continue;
      const y = this.heightAt(x, z) - 0.3;
      const isCon = rnd() < 0.78;
      const hgt = isCon ? 14 + rnd() * 18 : 9 + rnd() * 10;
      const wid = isCon ? hgt * (0.28 + rnd() * 0.1) : hgt * (0.55 + rnd() * 0.25);
      const key = `${Math.floor(x / chunk)},${Math.floor(z / chunk)},${isCon ? 1 : 0}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push([x, y, z, wid, hgt, rnd() * Math.PI * 2, 0.75 + rnd() * 0.4, rnd()]);
      placed++;
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    for (const [key, list] of buckets) {
      const isCon = key.endsWith(',1');
      const mesh = new THREE.InstancedMesh(isCon ? conifer : decid, mat, list.length);
      const trunk = new THREE.InstancedMesh(isCon ? conTrunk : decTrunk, bark, list.length);
      list.forEach(([x, y, z, w, h, r, b, hue], n) => {
        p.set(x, y, z); q.setFromAxisAngle(up, r); s.set(w, h, w);
        m4.compose(p, q, s); mesh.setMatrixAt(n, m4); trunk.setMatrixAt(n, m4);
        if (isCon) c.setRGB(b * (0.92 + hue * 0.12), b * (1.0 + hue * 0.05), b * (0.95 + hue * 0.1));
        else c.setRGB(b * (0.95 + hue * 0.25), b * (1.0 + hue * 0.1), b * 0.9);
        mesh.setColorAt(n, c);
      });
      for (const m of [mesh, trunk]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); this.scene.add(m); }
    }
    this.treeCount = placed;
  }
}

// --------------------------------------------------------- tree geometry
// Foliage is built from alpha-tested branch cards (needle sprays / leaf clusters) with
// volumetric (spherical) normals, plus a solid inner core so trees never look hollow.
function foliageAtlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const greens = ['#16301b', '#1d3a21', '#24442a', '#2d5232', '#1a3520', '#3a6038'];
  // spruce spray: stem along +u, twigs fanning forward
  g.save(); g.beginPath(); g.rect(0, 0, 256, 256); g.clip();
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 26; k++) {
      const u = 8 + k * 9.4;
      const env = Math.sin(Math.PI * Math.min(1, u / 250)) * 110 + 10;
      for (const side of [-1, 1]) {
        const len = env * (0.6 + r() * 0.45);
        const ang = side * (0.6 + r() * 0.35);
        const ex = u + Math.cos(ang) * len * 0.55, ey = 128 + Math.sin(ang) * len;
        g.strokeStyle = greens[(k + pass * 3) % greens.length]; g.lineWidth = 2;
        g.beginPath(); g.moveTo(u, 128); g.lineTo(ex, ey); g.stroke();
        // needles
        for (let n = 0; n < 14; n++) {
          const t = n / 14, px = u + (ex - u) * t, py = 128 + (ey - 128) * t;
          g.strokeStyle = greens[Math.floor(r() * greens.length)]; g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(px, py); g.lineTo(px + 7 + r() * 5, py + (r() - 0.5) * 12); g.stroke();
          g.beginPath(); g.moveTo(px, py); g.lineTo(px - 3 + r() * 4, py + side * (5 + r() * 6)); g.stroke();
        }
      }
    }
  }
  g.strokeStyle = '#2a1d14'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 128); g.lineTo(250, 128); g.stroke();
  g.restore();
  // leaf cluster
  g.save(); g.translate(256, 0);
  const lg = ['#2f4f1f', '#3b5f25', '#466d2b', '#2a461c', '#527a30', '#5d8536'];
  for (let k = 0; k < 900; k++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 118;
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.9;
    g.fillStyle = lg[Math.floor(r() * lg.length)];
    g.beginPath(); g.ellipse(x, y, 7 + r() * 5, 3.5 + r() * 2.5, r() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // solid patch for cores (top-left corner of the leaf half is unused → put it at the very corner)
  g.fillStyle = '#1b3320'; g.fillRect(500, 244, 12, 12);
  g.fillStyle = '#2c4a20'; g.fillRect(500, 0, 12, 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, u, v, shade) {
    const l = Math.hypot(nx, ny, nz) || 1;
    this.p.push(x, y, z); this.n.push(nx / l, ny / l, nz / l); this.uv.push(u, v); this.c.push(shade, shade, shade);
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}

function coniferGeometry() {
  const B = new GeoBuilder();
  let seed = 3; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tiers = 11;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 0.14 + f * 0.8;
    const len = 0.06 + 0.46 * Math.pow(1 - f, 0.95);
    const cards = 6;
    for (let k = 0; k < cards; k++) {
      const a = (k / cards) * Math.PI * 2 + t * 0.9 + r() * 0.4;
      const ca = Math.cos(a), sa = Math.sin(a);
      const droop = len * (0.28 + r() * 0.15);
      const w = len * 0.42;
      const roll = (r() - 0.5) * 0.9;
      // card axis: from trunk to tip; width perpendicular (tangential), tilted by roll
      const tx = -sa * Math.cos(roll), ty = Math.sin(roll), tz = ca * Math.cos(roll);
      const bx = 0, bz = 0, by = y;
      const ex = ca * len, ez = sa * len, ey = y - droop;
      const nUp = 0.55;
      const shadeIn = 0.55 + f * 0.2, shadeOut = 1.0;
      const v0 = B.vert(bx - tx * w * 0.3, by - ty * w * 0.3, bz - tz * w * 0.3, -tx * 0.2, nUp, -tz * 0.2, 0, 0, shadeIn);
      const v1 = B.vert(bx + tx * w * 0.3, by + ty * w * 0.3, bz + tz * w * 0.3, tx * 0.2, nUp, tz * 0.2, 0, 1, shadeIn);
      const v2 = B.vert(ex + tx * w, ey + ty * w, ez + tz * w, ca + tx * 0.4, nUp, sa + tz * 0.4, 0.49, 1, shadeOut);
      const v3 = B.vert(ex - tx * w, ey - ty * w, ez - tz * w, ca - tx * 0.4, nUp, sa - tz * 0.4, 0.49, 0, shadeOut);
      B.quad(v0, v3, v2, v1);
    }
  }
  // crown spike: two crossed vertical cards
  for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const w = 0.06;
    const a = B.vert(-dx * w, 0.86, -dz * w, -dx, 0.3, -dz, 0, 0, 0.9), b = B.vert(dx * w, 0.86, dz * w, dx, 0.3, dz, 0, 1, 0.9);
    const c = B.vert(dx * 0.01, 1.02, dz * 0.01, dx, 1, dz, 0.49, 1, 1), d = B.vert(-dx * 0.01, 1.02, -dz * 0.01, -dx, 1, -dz, 0.49, 0, 1);
    B.quad(a, b, c, d);
  }
  // inner core cone (solid uv)
  const seg = 8;
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const R = 0.2;
    const p0 = B.vert(Math.cos(a0) * R, 0.16, Math.sin(a0) * R, Math.cos(a0), 0.3, Math.sin(a0), 0.985, 0.03, 0.45);
    const p1 = B.vert(Math.cos(a1) * R, 0.16, Math.sin(a1) * R, Math.cos(a1), 0.3, Math.sin(a1), 0.985, 0.03, 0.45);
    const top = B.vert(0, 0.9, 0, 0, 1, 0, 0.985, 0.03, 0.6);
    B.i.push(p0, top, p1);
  }
  return B.build();
}

function deciduousGeometry() {
  const B = new GeoBuilder();
  let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const blobs = [[0, 0.64, 0, 0.3], [0.16, 0.55, 0.08, 0.24], [-0.15, 0.57, -0.08, 0.25], [0.04, 0.8, -0.04, 0.22], [-0.05, 0.5, 0.16, 0.2]];
  const C = new THREE.Vector3(0, 0.62, 0);
  for (const [bx, by, bz, br] of blobs) {
    for (let k = 0; k < 7; k++) {
      // random point on blob surface, card facing outward-ish with random spin
      const th = r() * Math.PI * 2, ph = Math.acos(r() * 2 - 1);
      const nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
      const cx = bx + nx * br * 0.75, cy = by + ny * br * 0.75, cz = bz + nz * br * 0.75;
      const n = new THREE.Vector3(nx, ny, nz);
      const t1 = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize();
      const t2 = n.clone().cross(t1).normalize();
      const s = br * 0.85;
      const shade = 0.75 + Math.max(0, ny) * 0.25;
      const vn = new THREE.Vector3(cx, cy, cz).sub(C).normalize();
      const q = [[-1, -1, 0.5, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0.5, 1]].map(([a, b, u, v]) =>
        B.vert(cx + (t1.x * a + t2.x * b) * s, cy + (t1.y * a + t2.y * b) * s, cz + (t1.z * a + t2.z * b) * s, vn.x, vn.y + 0.2, vn.z, u * 0.97 + (u === 0.5 ? 0.02 : 0), v, shade));
      B.quad(q[0], q[1], q[2], q[3]);
    }
    // solid core blob (low-poly octahedron)
    const o = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const faces = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
    const base = o.map(([x, y, z]) => B.vert(bx + x * br * 0.6, by + y * br * 0.6, bz + z * br * 0.6, x, y + 0.2, z, 0.985, 0.97, 0.5));
    for (const [a, b, c] of faces) B.i.push(base[a], base[c], base[b]);
  }
  return B.build();
}

function trunkGeometry(h, r0, r1, branches) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 6); g.translate(0, h / 2, 0);
  const parts = [g];
  for (const [y, a, l] of branches) {
    const b = new THREE.CylinderGeometry(r1 * 0.5, r1 * 0.8, l, 5);
    b.translate(0, l / 2, 0); b.rotateZ(-0.9); b.rotateY(a); b.translate(0, y, 0);
    parts.push(b);
  }
  return mergeSimple(parts);
}
function mergeSimple(list) {
  const pos = [], nor = [], idx = []; let vo = 0;
  for (const g of list) {
    const gi = g.index ? g.index.array : null;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    if (gi) for (const i of gi) idx.push(i + vo);
    vo += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
