// Camera rig: T-cam, cockpit, chase, far chase and trackside TV cameras, with dynamic FOV and shake.
import * as THREE from 'three';

export const CAM_MODES = [
  { id: 'tcam', name: 'T-Cam', fov: 64, near: 0.05 },
  { id: 'cockpit', name: '駕駛艙（第一人稱）', fov: 72, near: 0.03 },
  { id: 'chase', name: '追尾（第三人稱）', fov: 60, near: 0.1 },
  { id: 'far', name: '遠距追尾', fov: 56, near: 0.1 },
  { id: 'tv', name: '轉播鏡頭', fov: 30, near: 0.3 }
];

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

export class CameraRig {
  constructor(camera, track) {
    this.cam = camera; this.track = track;
    this.mode = 1 - 1; // start with T-cam
    this.chasePos = new THREE.Vector3();
    this.chaseYaw = 0;
    this.fov = 64;
    this.t = 0;
    this.shake = { amp: 0, kick: 0, kickV: 0 };
    this.lean = new THREE.Vector2();
    this.tvPoints = [];
    for (let s = 0; s < track.length; s += 230) {
      const i = Math.round(s / track.ds) % track.N;
      const side = track.k[track.W(i + 40)] > 0 ? 0 : 1; // outside of the upcoming bend
      const sg = side ? 1 : -1;
      const d = track.wall[side][i] + 9;
      this.tvPoints.push({ i, pos: new THREE.Vector3(track.px[i] + track.nx[i] * sg * d, track.py[i] + 6.5, track.pz[i] + track.nz[i] * sg * d) });
    }
    this.initialized = false;
    this.changed = true;
  }

  get current() { return CAM_MODES[this.mode]; }
  next() { this.mode = (this.mode + 1) % CAM_MODES.length; this.changed = true; this.initialized = false; return this.current; }
  set(i) { this.mode = i; this.changed = true; this.initialized = false; return this.current; }

  // root: car model root (world transform). veh: vehicle state. fx: settings
  update(dt, root, veh, fx) {
    this.t += dt;
    const cam = this.cam, mode = this.current.id;
    const speed = veh.speed;
    root.updateMatrixWorld();
    const fwd = _v2.set(Math.sin(veh.hdg), 0, Math.cos(veh.hdg));
    let baseFov = this.current.fov;
    // shake energy
    const s01 = Math.min(1, speed / 90);
    const target = (fx.shake ? 1 : 0) * (s01 * s01 * 0.6 + veh.kerbHit * 0.35 * s01 + veh.offTrack * 0.35 * Math.min(1, speed / 30));
    this.shake.amp += (target - this.shake.amp) * Math.min(1, dt * 8);
    if (veh.impact > 1) { this.shake.kick += Math.min(3, veh.impact * 0.25); veh.impact = 0; }
    this.shake.kick *= Math.exp(-dt * 6);
    if (veh.shiftEvent) { this.shake.kickV += veh.shiftEvent > 0 ? 0.004 : -0.002; veh.shiftEvent = 0; }
    this.shake.kickV *= Math.exp(-dt * 14);

    if (mode === 'tcam' || mode === 'cockpit') {
      const local = mode === 'tcam' ? _v.set(0, 1.14, -0.1) : _v.set(0, 0.8, 0.36);
      if (mode === 'cockpit') {
        // head lean from g-forces
        this.lean.x += (THREE.MathUtils.clamp(-veh.ay * 0.0016, -0.05, 0.05) - this.lean.x) * Math.min(1, dt * 6);
        this.lean.y += (THREE.MathUtils.clamp(-veh.ax * 0.0012, -0.04, 0.04) - this.lean.y) * Math.min(1, dt * 6);
        local.x += this.lean.x; local.z += this.lean.y;
      }
      cam.position.copy(local).applyMatrix4(root.matrixWorld);
      root.getWorldQuaternion(_q);
      cam.quaternion.copy(_q);
      // three cameras look down -z; car forward is +z
      cam.rotateY(Math.PI);
      cam.rotateX(mode === 'tcam' ? -0.055 : -0.06);
      if (mode === 'cockpit') { cam.rotateZ(-veh.bodyRoll * 0.6); }
    } else if (mode === 'chase' || mode === 'far') {
      const dist = mode === 'chase' ? 6.4 : 11, hgt = mode === 'chase' ? 1.75 : 3.1;
      let dy = veh.hdg - this.chaseYaw;
      while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      if (!this.initialized) { this.chaseYaw = veh.hdg; dy = 0; }
      this.chaseYaw += dy * Math.min(1, dt * (mode === 'chase' ? 5.5 : 4));
      const back = _v.set(Math.sin(this.chaseYaw), 0, Math.cos(this.chaseYaw));
      const want = new THREE.Vector3(veh.x, veh.y + hgt, veh.z).addScaledVector(back, -dist);
      // keep camera above the ground
      if (!this.initialized) this.chasePos.copy(want);
      this.chasePos.lerp(want, Math.min(1, dt * 14));
      cam.position.copy(this.chasePos);
      const look = new THREE.Vector3(veh.x, veh.y + 0.75, veh.z).addScaledVector(fwd, 2.4);
      cam.lookAt(look);
    } else if (mode === 'tv') {
      // pick the camera covering the car's position
      const s = veh.q.i;
      let best = this.tvPoints[0], bd = 1e9;
      for (const p of this.tvPoints) {
        let d = s - p.i; if (d < -this.track.N / 2) d += this.track.N; if (d > this.track.N / 2) d -= this.track.N;
        const score = d < -45 ? 1e9 : Math.abs(d + 20);
        if (score < bd) { bd = score; best = p; }
      }
      cam.position.copy(best.pos);
      const look = new THREE.Vector3(veh.x, veh.y + 0.6, veh.z);
      cam.lookAt(look);
      const dist = cam.position.distanceTo(look);
      baseFov = THREE.MathUtils.clamp(2 * Math.atan(9 / dist) * 180 / Math.PI, 6, 55);
    }
    this.initialized = true;

    // dynamic FOV
    let fov = baseFov;
    if (fx.dynFov && mode !== 'tv') fov += (mode === 'cockpit' ? 9 : 12) * Math.pow(s01, 1.6);
    this.fov += (fov - this.fov) * Math.min(1, dt * (mode === 'tv' ? 20 : 3));
    if (this.changed) this.fov = fov;

    // shake (procedural, layered sines)
    const t = this.t;
    const mul = mode === 'tcam' ? 1 : mode === 'cockpit' ? 1.25 : mode === 'tv' ? 0.25 : 0.55;
    const a = this.shake.amp * 0.0035 * mul;
    const k = this.shake.kick * 0.01 * mul;
    const n1 = Math.sin(t * 37.1) * 0.6 + Math.sin(t * 61.7 + 1.3) * 0.4 + Math.sin(t * 13.3 + 2.1) * 0.5;
    const n2 = Math.sin(t * 43.9 + 0.7) * 0.6 + Math.sin(t * 71.3 + 2.4) * 0.4 + Math.sin(t * 17.9) * 0.4;
    const n3 = Math.sin(t * 29.3 + 1.1) * 0.5 + Math.sin(t * 53.3) * 0.5;
    const kp = Math.sin(t * 27) * k, ky = Math.sin(t * 23 + 1) * k;
    cam.rotateX(n1 * a + kp + this.shake.kickV);
    cam.rotateY(n2 * a * 0.6 + ky);
    cam.rotateZ(n3 * a * 0.5);
    if (mode === 'chase' || mode === 'far') cam.position.y += n1 * a * 0.5;

    const nearChanged = Math.abs(cam.near - this.current.near) > 1e-6;
    cam.near = this.current.near;
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const out = this.changed || nearChanged;
    this.changed = false;
    return out;
  }
}
