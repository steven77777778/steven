// Skid marks and tyre smoke.
import * as THREE from 'three';
import * as TX from './textures.js';
import { CAR_DIM } from './car.js';
import { SURF } from './track.js';

const MAXQ = 3000;
export class Effects {
  constructor(scene) {
    this.pos = new Float32Array(MAXQ * 4 * 3);
    this.col = new Float32Array(MAXQ * 4 * 4);
    const idx = new Uint32Array(MAXQ * 6);
    for (let q = 0; q < MAXQ; q++) { const v = q * 4; idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], q * 6); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = g;
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, color: 0x0b0b0b, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 2;
    scene.add(m);
    this.q = 0;
    this.last = [null, null, null, null];
    // smoke
    this.smoke = [];
    const tex = TX.tireSmokeTexture();
    for (let i = 0; i < 70; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0xdddddd }));
      s.visible = false; scene.add(s);
      this.smoke.push({ s, life: 0, vel: new THREE.Vector3() });
    }
    this.si = 0;
  }

  update(dt, veh, light) {
    const D = CAR_DIM;
    const wx = [D.a, D.a, -D.b, -D.b], wy = [D.tf / 2, -D.tf / 2, D.tr / 2, -D.tr / 2], ww = [0.3, 0.3, 0.4, 0.4];
    const ch = Math.cos(veh.hdg), sh = Math.sin(veh.hdg);
    let dirty = false;
    for (let k = 0; k < 4; k++) {
      const s = veh.slip[k];
      const onRoad = veh.surf[k] === SURF.ROAD || veh.surf[k] === SURF.KERB || veh.surf[k] === SURF.RUNOFF;
      const x = veh.x + sh * wx[k] + ch * wy[k], z = veh.z + ch * wx[k] - sh * wy[k];
      const y = (veh.wq[k].y ?? veh.y) + 0.012;
      if (s > 0.2 && onRoad && veh.speed > 3) {
        const l = this.last[k];
        if (l && (x - l.x) ** 2 + (z - l.z) ** 2 > 0.16) {
          // quad from last to current, width perpendicular to travel
          const dx = x - l.x, dz = z - l.z, len = Math.hypot(dx, dz);
          const px = -dz / len * ww[k] / 2, pz = dx / len * ww[k] / 2;
          const q = this.q % MAXQ, o = q * 12;
          this.pos.set([l.x - px, l.y, l.z - pz, l.x + px, l.y, l.z + pz, x - px, y, z - pz, x + px, y, z + pz], o);
          const a0 = l.a, a1 = Math.min(0.75, s * 0.8);
          this.col.set([1, 1, 1, a0, 1, 1, 1, a0, 1, 1, 1, a1, 1, 1, 1, a1], q * 16);
          this.q++; dirty = true;
          this.last[k] = { x, y, z, a: a1 };
          if (len > 3) this.last[k] = null;
        } else if (!l) this.last[k] = { x, y, z, a: 0 };
        if (Math.random() < dt * 40 * Math.min(1, s)) this.puff(x, y, z, veh, light);
      } else this.last[k] = null;
    }
    if (dirty) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
    }
    for (const p of this.smoke) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.s.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.exp(-dt * 1.5)); p.vel.y += dt * 0.6;
      const t = 1 - p.life / p.max;
      p.s.scale.setScalar(1 + t * 5);
      p.s.material.opacity = Math.sin(Math.PI * Math.min(1, t * 1.2)) * 0.32;
      if (p.life <= 0) p.s.visible = false;
    }
  }

  puff(x, y, z, veh, light) {
    const p = this.smoke[this.si++ % this.smoke.length];
    p.s.position.set(x, y + 0.3, z);
    p.s.visible = true; p.max = p.life = 1.6 + Math.random();
    const ch = Math.cos(veh.hdg), sh = Math.sin(veh.hdg);
    p.vel.set((sh * veh.vx + ch * veh.vy) * 0.25 + (Math.random() - 0.5) * 2, 0.4, (ch * veh.vx - sh * veh.vy) * 0.25 + (Math.random() - 0.5) * 2);
    p.s.material.color.setScalar(0.55 + light * 0.35);
  }

  clear() { this.col.fill(0); this.geo.attributes.color.needsUpdate = true; this.last = [null, null, null, null]; }
}
