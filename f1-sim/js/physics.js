// Vehicle dynamics: 4-wheel model with Pacejka lateral tyre curves, load sensitivity, aero
// downforce/drag, weight transfer, friction ellipse (combined slip), gearbox and assists.
// Car frame: x forward, y left; yaw rate r > 0 turns left. World: forward = (sin h, cos h) on (x, z).
import { CAR_DIM } from './car.js';
import { SURF } from './track.js';

const G = 9.81, RHO = 1.225;
const P = {
  m: 860, Iz: 1150, h: 0.29,
  ClA: 4.8, CdA: 1.08, aeroFront: 0.43,
  mu0: 1.72, Fz0: 2600, loadSens: 0.075,
  B: [12.5, 12.5, 13.5, 13.5], C: [1.62, 1.62, 1.36, 1.36], E: 0.2, muR: 1.045,
  rollFront: 0.56,
  brakeMax: 56000, brakeBias: 0.57,
  eff: 0.93,
  ratios: [], idle: 4200, limiter: 12300
};
// gear ratios from target top speeds (km/h) at 12 000 rpm
const tops = [96, 134, 168, 202, 236, 270, 304, 338];
P.ratios = tops.map(v => (12000 * Math.PI / 30) / (v / 3.6 / CAR_DIM.r));
const TORQUE = [[3000, 330], [5000, 450], [7000, 545], [9000, 600], [10500, 625], [11500, 612], [12300, 560], [13000, 300]];
function torqueAt(rpm) {
  if (rpm <= TORQUE[0][0]) return TORQUE[0][1];
  for (let i = 1; i < TORQUE.length; i++) if (rpm < TORQUE[i][0]) {
    const [r0, t0] = TORQUE[i - 1], [r1, t1] = TORQUE[i];
    return t0 + (t1 - t0) * (rpm - r0) / (r1 - r0);
  }
  return TORQUE[TORQUE.length - 1][1];
}
const SURF_MU = { [SURF.ROAD]: 1, [SURF.KERB]: 0.92, [SURF.GRASS]: 0.56, [SURF.GRAVEL]: 0.5, [SURF.RUNOFF]: 0.96 };
const SURF_DRAG = { [SURF.ROAD]: 0.012, [SURF.KERB]: 0.02, [SURF.GRASS]: 0.09, [SURF.GRAVEL]: 0.42, [SURF.RUNOFF]: 0.014 };

function pac(alpha, B, C) {
  const x = B * alpha;
  return Math.sin(C * Math.atan(x - P.E * (x - Math.atan(x))));
}

export class Vehicle {
  constructor(track) {
    this.track = track;
    this.assist = { tc: true, abs: true, steer: true, autoGear: true };
    this.q = {}; this.wq = [{}, {}, {}, {}];
    this.reset(0, -40);
  }

  reset(index = null, back = 0) {
    const T = this.track;
    let i = index === null ? this.q.i ?? 0 : index;
    i = T.W(i + Math.round(back / T.ds));
    this.x = T.px[i] + T.nx[i] * (back ? 3.2 : 0);
    this.z = T.pz[i] + T.nz[i] * (back ? 3.2 : 0);
    this.hdg = Math.atan2(T.tx[i], T.tz[i]);
    this.vx = 0; this.vy = 0; this.r = 0;
    this.ax = 0; this.ay = 0;
    this.gear = 1; this.rpm = P.idle; this.shiftT = 0; this.shiftEvent = 0;
    this.steer = 0; this.steerAngle = 0; this.throttle = 0; this.brake = 0;
    this.drs = false; this.harvest = false;
    this.hint = -1;
    this.y = T.py[i]; this.pitch = 0; this.roll = 0;
    this.wheelOmega = [0, 0, 0, 0]; this.wheelLift = [0, 0, 0, 0];
    this.usage = [0, 0, 0, 0]; this.slip = [0, 0, 0, 0]; this.Fz = [0, 0, 0, 0]; this.surf = [0, 0, 0, 0];
    this.alphaF = 0; this.alphaR = 0;
    this.impact = 0; this.kerbHit = 0; this.offTrack = 0;
    this.bodyPitch = 0; this.bodyRoll = 0; this.bodyHeave = 0;
    this.held = false;
    this.locate();
  }

  locate() {
    this.track.query(this.x, this.z, this.hint, this.q);
    this.hint = this.q.i;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  shiftUp() { if (this.gear < 8 && this.shiftT <= 0) { this.gear = this.gear < 1 ? 1 : this.gear + 1; this.shiftT = 0.045; this.shiftEvent = 1; } }
  shiftDown() {
    if (this.gear > 1 && this.shiftT <= 0) {
      const w = Math.abs(this.vx) / CAR_DIM.r;
      const rpm = w * P.ratios[this.gear - 2] * 30 / Math.PI;
      if (rpm < 12800) { this.gear--; this.shiftT = 0.04; this.shiftEvent = -1; }
    } else if (this.gear === 1 && Math.abs(this.vx) < 1.5) this.gear = -1;
  }

  // input: {throttle 0..1, brake 0..1, steer -1..1 (left +), drs}
  step(dt, inp) {
    const D = CAR_DIM, T = this.track;
    const v = this.vx;
    const sp = Math.abs(v);
    // ---- steering (rate limited, speed sensitive)
    const tgt = inp.steer;
    const rate = Math.sign(tgt - this.steer) === Math.sign(this.steer) || tgt === 0 ? 5.5 : 3.6;
    const ds = tgt - this.steer;
    this.steer += Math.sign(ds) * Math.min(Math.abs(ds), rate * dt * (inp.analog ? 3 : 1));
    const lim = this.assist.steer ? 0.33 / (1 + sp / 17) : 0.33 / (1 + sp / 55);
    let delta = this.steer * Math.max(lim, 0.04);
    if (this.assist.steer && sp > 8) {
      // gentle counter-steer help: align front wheels with the direction of travel when sliding
      const beta = Math.atan2(this.vy, sp);
      delta += beta * 0.35;
    }
    this.steerAngle = delta;

    // ---- gearbox / engine
    if (this.shiftT > 0) this.shiftT -= dt;
    const reverse = this.gear < 0;
    let throttle = inp.throttle, brake = inp.brake;
    if (this.assist.autoGear) {
      if (reverse) {
        if (inp.throttle > 0.1 && sp < 1) this.gear = 1;
        throttle = inp.brake; brake = inp.throttle;
      } else if (this.gear === 1 && sp < 0.6 && inp.brake > 0.5 && inp.throttle < 0.05) {
        this.revT = (this.revT || 0) + dt;
        if (this.revT > 0.5) { this.gear = -1; this.revT = 0; }
      } else this.revT = 0;
    }
    const ratio = reverse ? -P.ratios[0] : P.ratios[this.gear - 1];
    const wheelW = v / D.r;
    let rpmWheel = Math.abs(wheelW * ratio) * 30 / Math.PI;
    let rpm = rpmWheel;
    const launch = P.idle + throttle * 6200;
    if ((this.gear === 1 || reverse) && rpm < launch) rpm = rpm + (launch - rpm) * 0.85; // clutch slip
    rpm = Math.max(P.idle, rpm);
    if (this.held) rpm = Math.max(P.idle, launch);
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * 30);
    let engT = torqueAt(this.rpm) * throttle;
    if (this.rpm > P.limiter) engT = 0;
    if (this.shiftT > 0) engT *= 0.15;
    if (throttle < 0.05) engT = -40 - 0.006 * this.rpm; // engine braking
    if (this.held) engT = 0;
    let drive = engT * ratio * P.eff / D.r; // total at rear axle (+ forward)
    if (!reverse && v < 0 && drive < 0) drive = 0;
    if (throttle < 0.05 && Math.abs(v) < 1) drive = 0;
    if (this.assist.autoGear && !reverse && !this.held) {
      if (this.rpm > 12050 && this.gear < 8 && this.shiftT <= 0) this.shiftUp();
      else if (this.gear > 1 && this.shiftT <= 0) {
        const down = Math.abs(wheelW * P.ratios[this.gear - 2]) * 30 / Math.PI;
        if (down < 10800 && (this.rpm < 7200 || (brake > 0.2 && down < 11300))) this.shiftDown();
      }
    }
    this.harvest = brake > 0.3 && sp > 20;
    // DRS
    if (inp.drs && sp > 25 && brake < 0.05) this.drs = true;
    if (brake > 0.05 || !inp.drs) this.drs = false;

    // ---- aero & loads
    const q = 0.5 * RHO * v * v;
    const cl = P.ClA * (this.drs ? 0.86 : 1), cd = P.CdA * (this.drs ? 0.8 : 1);
    const down = q * cl;
    const drag = 0.5 * RHO * cd * v * Math.abs(v);
    const grade = this.q.grade || 0;
    const along = grade * (Math.sin(this.hdg) * this.q.tx + Math.cos(this.hdg) * this.q.tz);
    const pitchSlope = Math.atan(along);
    const vertical = Math.max(0.15, Math.cos(pitchSlope) + v * v * (this.q.vcurv || 0) / G);
    const Wt = P.m * G * vertical;
    const L = D.a + D.b;
    const fzF = Wt * D.b / L + down * P.aeroFront - P.m * this.ax * P.h / L;
    const fzR = Wt * D.a / L + down * (1 - P.aeroFront) + P.m * this.ax * P.h / L;
    const latF = P.m * this.ay * P.h * P.rollFront / D.tf;
    const latR = P.m * this.ay * P.h * (1 - P.rollFront) / D.tr;
    // ay > 0 (turning left): load shifts to the right wheels (index 1, 3)
    const Fz = this.Fz;
    Fz[0] = Math.max(0, fzF / 2 - latF); Fz[1] = Math.max(0, fzF / 2 + latF);
    Fz[2] = Math.max(0, fzR / 2 - latR); Fz[3] = Math.max(0, fzR / 2 + latR);

    // ---- tyre forces
    const wx = [D.a, D.a, -D.b, -D.b], wy = [D.tf / 2, -D.tf / 2, D.tr / 2, -D.tr / 2];
    let Fx = 0, Fy = 0, Mz = 0;
    const brakeF = brake * P.brakeMax;
    let aF = 0, aR = 0;
    const ch = Math.cos(this.hdg), sh = Math.sin(this.hdg);
    for (let k = 0; k < 4; k++) {
      // wheel world position & surface
      const lx = wx[k], ly = wy[k];
      const px = this.x + sh * lx + ch * ly, pz = this.z + ch * lx - sh * ly;
      const wq = T.query(px, pz, this.hint, this.wq[k]);
      this.surf[k] = wq.surface;
      const sMu = SURF_MU[wq.surface];
      const fz = Fz[k];
      const mu = P.mu0 * sMu * (k >= 2 ? P.muR : 1) * Math.max(0.65, 1 - P.loadSens * (fz / P.Fz0 - 1));
      const Fmax = mu * fz;
      // contact patch velocity
      const vxw = this.vx - this.r * ly, vyw = this.vy + this.r * lx;
      const d = k < 2 ? delta : 0;
      const cd_ = Math.cos(d), sd = Math.sin(d);
      const vxl = vxw * cd_ + vyw * sd, vyl = -vxw * sd + vyw * cd_;
      const alpha = Math.atan2(vyl, Math.abs(vxl) + 1.2);
      if (k < 2) aF += Math.abs(alpha) / 2; else aR += Math.abs(alpha) / 2;
      let fy0 = -Fmax * pac(alpha, P.B[k], P.C[k]);
      // low-speed damping of lateral creep
      if (Math.abs(vxl) < 2) fy0 = Math.max(-Fmax, Math.min(Fmax, fy0 * Math.abs(vxl) / 2 - vyl * fz * 0.6));
      // longitudinal request
      let fxr = 0;
      if (k >= 2) fxr += drive / 2;
      const bshare = (k < 2 ? P.brakeBias : 1 - P.brakeBias) / 2;
      const vdir = Math.sign(vxl) || 0;
      if (brakeF > 0 && Math.abs(vxl) > 0.05) fxr -= vdir * brakeF * bshare;
      fxr -= vdir * fz * SURF_DRAG[wq.surface];
      const uy = Math.min(1, Math.abs(fy0) / Math.max(1, Fmax));
      let ux = fxr / Math.max(1, Fmax);
      const room = Math.sqrt(Math.max(0, 1 - uy * uy * 0.9));
      if ((this.assist.tc && fxr > 0 && k >= 2) || (this.assist.abs && brakeF > 0 && fxr * vdir < 0)) {
        let cap = Math.max(0.3, room * 0.98);
        if (this.assist.tc && fxr > 0 && k >= 2) {
          // yaw-stability: back off when the rear runs a bigger slip angle than the front
          const ar = Math.abs(alpha), excess = Math.max(ar - 0.1, ar - aF - 0.015, 0);
          cap = Math.max(0.12, Math.min(cap, room * 0.9) * Math.max(0.15, 1 - excess * 14));
        }
        if (Math.abs(ux) > cap) ux = Math.sign(ux) * cap;
      }
      let fx, latK, slip = 0;
      if (Math.abs(ux) <= 1) { fx = ux * Fmax; latK = Math.sqrt(Math.max(0.04, 1 - ux * ux * 0.92)); }
      else { fx = Math.sign(ux) * Fmax * 0.82; latK = 0.22; slip = Math.min(1, Math.abs(ux) - 1); }
      const fy = fy0 * latK;
      this.usage[k] = Math.hypot(fx, fy) / Math.max(1, Fmax);
      const pk = 0.13;
      this.slip[k] = Math.max(slip, Math.max(0, Math.abs(alpha) - pk) * 4);
      // back to car frame
      const fxc = fx * cd_ - fy * sd, fyc = fx * sd + fy * cd_;
      Fx += fxc; Fy += fyc;
      Mz += lx * fyc - ly * fxc;
      // wheel spin (visual)
      const spin = slip > 0 && fxr > 0 ? 1 + slip * 2.5 : slip > 0 && fxr < 0 ? 0.1 : 1;
      this.wheelOmega[k] = vxl / D.r * spin;
      this.wheelLift[k] = wq.surface === SURF.KERB ? 0.035 : 0;
    }
    this.alphaF = aF; this.alphaR = aR;
    Fx -= drag;
    Fx -= P.m * G * Math.sin(pitchSlope);
    // ---- integrate
    const axb = Fx / P.m, ayb = Fy / P.m;
    const prevVx = this.vx;
    this.vx += (axb + this.vy * this.r) * dt;
    this.vy += (ayb - this.vx * this.r) * dt;
    this.r += (Mz / P.Iz) * dt;
    if (brake > 0.05 && prevVx * this.vx < 0) { this.vx = 0; }
    if (sp < 0.3 && throttle < 0.05) { this.vy *= 0.9; this.r *= 0.9; }
    this.ax += (axb - this.ax) * Math.min(1, dt * 12);
    this.ay += (ayb - this.ay) * Math.min(1, dt * 12);
    if (this.held) { this.vx = 0; this.vy = 0; this.r = 0; }
    this.hdg += this.r * dt;
    const ch2 = Math.cos(this.hdg), sh2 = Math.sin(this.hdg);
    this.x += (sh2 * this.vx + ch2 * this.vy) * dt;
    this.z += (ch2 * this.vx - sh2 * this.vy) * dt;
    this.locate();
    this.collide();
    // ---- pose
    const q2 = this.q;
    this.y = q2.y;
    this.pitch = -pitchSlope;
    let kerb = 0; for (let k = 0; k < 4; k++) if (this.surf[k] === SURF.KERB) kerb++;
    this.kerbHit = kerb;
    this.offTrack = this.surf.filter(s => s === SURF.GRASS || s === SURF.GRAVEL).length;
    const tp = Math.max(-0.035, Math.min(0.035, -this.ax * 0.0011));
    const tr = Math.max(-0.03, Math.min(0.03, this.ay * 0.0007));
    this.bodyPitch += (tp - this.bodyPitch) * Math.min(1, dt * 10);
    this.bodyRoll += (tr - this.bodyRoll) * Math.min(1, dt * 10);
    this.bodyHeave = -Math.min(0.025, down / 900000);
    this.balance = this.alphaR - this.alphaF;
  }

  collide() {
    const q = this.q;
    // relative heading to track
    const phi = Math.atan2(Math.sin(this.hdg), Math.cos(this.hdg)) - Math.atan2(q.tx, q.tz);
    const ext = 1.0 * Math.abs(Math.cos(phi)) + 2.5 * Math.abs(Math.sin(phi));
    let pen = 0, nx = 0, nz = 0;
    if (q.lat + ext > q.wallR) { pen = q.lat + ext - q.wallR; nx = -q.nx; nz = -q.nz; }
    else if (q.lat - ext < -q.wallL) { pen = -q.wallL - (q.lat - ext); nx = q.nx; nz = q.nz; }
    if (pen <= 0) return;
    this.x += nx * pen; this.z += nz * pen;
    const ch = Math.cos(this.hdg), sh = Math.sin(this.hdg);
    let vwx = sh * this.vx + ch * this.vy, vwz = ch * this.vx - sh * this.vy;
    const vn = vwx * nx + vwz * nz;
    if (vn < 0) {
      const e = 0.25;
      vwx -= (1 + e) * vn * nx; vwz -= (1 + e) * vn * nz;
      const fr = Math.max(0.55, 1 - Math.abs(vn) * 0.03);
      vwx *= fr; vwz *= fr;
      this.impact = Math.max(this.impact, Math.abs(vn));
      this.r *= 0.5;
      // yaw the car toward the wall direction
      const tdx = q.tx, tdz = q.tz;
      const fwdDot = sh * tdx + ch * tdz;
      const target = Math.atan2(tdx * Math.sign(fwdDot || 1), tdz * Math.sign(fwdDot || 1));
      let dh = target - this.hdg; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      this.hdg += dh * Math.min(0.5, Math.abs(vn) * 0.02);
    }
    const ch2 = Math.cos(this.hdg), sh2 = Math.sin(this.hdg);
    this.vx = sh2 * vwx + ch2 * vwz;
    this.vy = ch2 * vwx - sh2 * vwz;
    this.locate();
  }
}
export { P as CAR_PARAMS };
