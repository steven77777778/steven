import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { G, uLeaf, uLeaf2, uWind, MOTION, motionUniforms } from './shaders';

export type Season = 'sunny' | 'sakura' | 'rain' | 'maple' | 'snow';
/* every key is interpolated, so switching season is always a continuous change of the world state */
const P = {
  sunny: { cloud: 0.16, turb: 1.6, sun: 1, wet: 0.12, puddle: 0.1, rain: 0, snow: 0, snowfall: 0, petals: 0, leaves: 0, wind: 0.35, decl: 19, fog: 0.0011, lr: 0.075, lg: 0.17, lb: 0.03, ld: 1, l2r: 0.13, l2g: 0.24, l2b: 0.04, bloom: 0, warm: 0 },
  sakura: { cloud: 0.3, turb: 2.4, sun: 0.9, wet: 0.1, puddle: 0.06, rain: 0, snow: 0, snowfall: 0, petals: 1, leaves: 0, wind: 0.75, decl: 6, fog: 0.0017, lr: 0.16, lg: 0.27, lb: 0.06, ld: 1, l2r: 0.2, l2g: 0.31, l2b: 0.08, bloom: 1, warm: 0.15 },
  rain: { cloud: 0.98, turb: 3, sun: 0.06, wet: 1, puddle: 1, rain: 1, snow: 0, snowfall: 0, petals: 0, leaves: 0, wind: 0.5, decl: 23, fog: 0.0031, lr: 0.05, lg: 0.13, lb: 0.025, ld: 1, l2r: 0.08, l2g: 0.18, l2b: 0.03, bloom: 0, warm: 0 },
  maple: { cloud: 0.24, turb: 2.2, sun: 0.95, wet: 0.14, puddle: 0.12, rain: 0, snow: 0, snowfall: 0, petals: 0, leaves: 1, wind: 0.55, decl: -15, fog: 0.0014, lr: 0.5, lg: 0.11, lb: 0.02, ld: 0.82, l2r: 0.62, l2g: 0.31, l2b: 0.03, bloom: 0, warm: 0.45 },
  snow: { cloud: 0.86, turb: 2.4, sun: 0.22, wet: 0.62, puddle: 0.35, rain: 0, snow: 0.72, snowfall: 1, petals: 0, leaves: 0, wind: 0.4, decl: -22, fog: 0.0046, lr: 0.2, lg: 0.15, lb: 0.08, ld: 0.1, l2r: 0.25, l2g: 0.18, l2b: 0.09, bloom: 0, warm: 0 },
};
type Key = keyof typeof P.sunny; const KEYS = Object.keys(P.sunny) as Key[];

/* ------------------------------------------------ atmosphere: Rayleigh + Mie + ozone single scattering, GPU LUT and CPU probe share constants */
const ATM = /* glsl */ `
const float Rg=6371e3,Rt=6471e3; const vec3 bR=vec3(5.802,13.558,33.1)*1e-6; const float bM=3.996e-6,bMa=.44e-6; const vec3 bO=vec3(.650,1.881,.085)*1e-6; uniform float uTurb; uniform vec3 uSun;
vec2 rs(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(-1.);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dn(float h){return vec3(exp(-h/8000.),exp(-h/1200.)*uTurb,max(0.,1.-abs(h-25000.)/15000.));}
vec3 tr(vec3 p,vec3 s){vec2 g=rs(p,s,Rg-3000.);if(g.x>0.)return vec3(0.);float t=rs(p,s,Rt).y,dt=t/10.;vec3 o=vec3(0.);for(int i=0;i<10;i++){vec3 q=p+s*(float(i)+.5)*dt;o+=dn(max(0.,length(q)-Rg))*dt;}return exp(-(bR*o.x+(bM+bMa)*o.y+bO*o.z));}
vec3 sc(vec3 d){vec3 o=vec3(0.,Rg+150.,0.);vec2 g=rs(o,d,Rg);float t=rs(o,d,Rt).y;if(g.x>0.)t=g.x;float mu=dot(d,uSun);vec3 R=vec3(0.),M=vec3(0.),S=vec3(0.),od=vec3(0.);float pv=0.;for(int i=0;i<28;i++){float f=(float(i)+1.)/28.;float nx=t*f*f;float dt=nx-pv;vec3 q=o+d*(pv+dt*.5);pv=nx;vec3 k=dn(max(0.,length(q)-Rg));od+=k*dt;vec3 Tv=exp(-(bR*od.x+(bM+bMa)*od.y+bO*od.z));vec3 Tl=tr(q,uSun);R+=k.x*Tv*Tl*dt;M+=k.y*Tv*Tl*dt;S+=(bR*k.x+bM*k.y)*Tv*dt;}
 float pR=.0597*(1.+mu*mu);float gg=.78;float pM=.1194*(1.-gg*gg)*(1.+mu*mu)/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*mu,1.5));vec3 ms=S*vec3(.055,.075,.115)*smoothstep(-.2,.32,uSun.y);return 21.*(R*bR*pR+M*bM*pM+ms);}`;
class Atmos { // CPU twin used for ambient probes and direct-sun colour
  bR = [5.802e-6, 13.558e-6, 33.1e-6]; bO = [0.65e-6, 1.881e-6, 0.085e-6]; turb = 1; sun = [0, 1, 0];
  rs(o: number[], d: number[], r: number) { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - r * r; let h = b * b - c; if (h < 0) return [-1, -1]; h = Math.sqrt(h); return [-b - h, -b + h]; }
  dn(h: number) { return [Math.exp(-h / 8000), Math.exp(-h / 1200) * this.turb, Math.max(0, 1 - Math.abs(h - 25000) / 15000)]; }
  T(od: number[]) { return this.bR.map((b, i) => Math.exp(-(b * od[0] + 4.436e-6 * od[1] + this.bO[i] * od[2]))); }
  tr(p: number[], s: number[]) { if (this.rs(p, s, 6368e3)[0] > 0) return [0, 0, 0]; const t = this.rs(p, s, 6471e3)[1], dt = t / 8, o = [0, 0, 0]; for (let i = 0; i < 8; i++) { const k = (i + 0.5) * dt, q = [p[0] + s[0] * k, p[1] + s[1] * k, p[2] + s[2] * k], n = this.dn(Math.max(0, Math.hypot(q[0], q[1], q[2]) - 6371e3)); for (let j = 0; j < 3; j++) o[j] += n[j] * dt; } return this.T(o); }
  sc(d: number[]) { const o = [0, 6371150, 0], t = this.rs(o, d, 6471e3)[1], mu = d[0] * this.sun[0] + d[1] * this.sun[1] + d[2] * this.sun[2], od = [0, 0, 0], L = [0, 0, 0]; const pR = 0.0597 * (1 + mu * mu), g = 0.78, pM = (0.1194 * (1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5)); const ss = THREE.MathUtils.smoothstep(this.sun[1], -0.2, 0.32), mc = [0.055, 0.075, 0.115]; let pv = 0; for (let i = 0; i < 14; i++) { const nx = t * ((i + 1) / 14) ** 2, dt = nx - pv, m = pv + dt / 2, q = [o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m]; pv = nx; const k = this.dn(Math.max(0, Math.hypot(q[0], q[1], q[2]) - 6371e3)); for (let j = 0; j < 3; j++) od[j] += k[j] * dt; const Tv = this.T(od), Tl = this.tr(q, this.sun); for (let j = 0; j < 3; j++) L[j] += 21 * Tv[j] * dt * (Tl[j] * (k[0] * this.bR[j] * pR + k[1] * 3.996e-6 * pM) + (this.bR[j] * k[0] + 3.996e-6 * k[1]) * mc[j] * ss); } return L; }
}

export class Environment {
  sunLight: any; dome: THREE.Mesh; lut: THREE.WebGLRenderTarget; private q: FullScreenQuad; private at = new Atmos(); w: Record<Key, number> = { ...P.rain }; season: Season = 'rain'; hour = 19; exposure = 1; private lastKey = ''; dirty = 0; night = 0; private skyU: any; sunY = 0; envStamp = 0; /** 1 = neutral white balance for skylight in the shade (ultra), 0 = raw sky colour */ balance = 0;
  constructor(scene: THREE.Scene, hq: boolean) {
    this.sunLight = new (SunLight as any)(0xffffff, 1); this.sunLight.castShadow = true; const s = this.sunLight.shadow; s.mapSize.set(hq ? 2048 : 1024, hq ? 2048 : 1024); s.camera.far = hq ? 150 : 90; s.camera.near = 1; s.bias = -0.0004; s.normalBias = 0.06; s.radius = 2.2; scene.add(this.sunLight);
    this.lut = new THREE.WebGLRenderTarget(128, 128, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { uTurb: { value: 1 }, uSun: { value: new THREE.Vector3() } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 vUv;${ATM} void main(){float e=vUv.y*vUv.y*1.5708,a=vUv.x*3.14159;vec2 sh=normalize(uSun.xz+vec2(1e-5));vec2 pz=vec2(-sh.y,sh.x);vec2 h=sh*cos(a)+pz*sin(a);gl_FragColor=vec4(sc(normalize(vec3(h.x*cos(e),sin(e)+.0005,h.y*cos(e)))),1.);}`, depthTest: false, depthWrite: false }));
    this.skyU = { uLut: { value: this.lut.texture }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() }, uCloud: { value: 0 }, uOver: { value: new THREE.Vector3() }, uTime: G.uTime, uCity: { value: new THREE.Vector3() }, uStar: { value: 0 }, uFogCol: G.uFogCol, uPass: G.uPass, ...motionUniforms };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: MOTION + /* glsl */ `
      varying vec3 vD; uniform sampler2D uLut; uniform vec3 uSun,uSunC,uOver,uCity,uFogCol; uniform float uCloud,uTime,uStar,uPass;
      float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);} float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*vn(p);p=m*p+3.1;a*=.5;}return s;}
      void main(){ vec3 d=normalize(vD); float e=asin(clamp(d.y,0.,1.)); vec2 hd=normalize(d.xz+1e-5),hs=normalize(uSun.xz+1e-5); float a=acos(clamp(dot(hd,hs),-1.,1.)); vec3 c=texture2D(uLut,vec2(a/3.14159,sqrt(e/1.5708))).rgb; float mu=dot(d,uSun);
        c+=uSunC*(smoothstep(.99992,.99997,mu)*60.+pow(max(mu,0.),900.)*1.4)*(1.-uCloud); if(uStar>.01){vec2 sp=d.xz/(d.y+.4)*190.;vec2 i=floor(sp);float s=h21(i);c+=step(.9972,s)*smoothstep(.45,.05,length(fract(sp)-.5))*uStar*.12*smoothstep(.12,.5,d.y);}
        if(d.y>.01){ vec2 p=d.xz/(d.y+.09)*1.15+uTime*vec2(.0035,.0016); float n=fbm(p*.9); float n2=fbm(p*2.3+4.); float cv=mix(.66,.18,uCloud); float dn=smoothstep(cv,cv+.30,n+.18*(n2-.5)); float lit=clamp(fbm(p*.9+uSun.xz*.22)*1.2-n+.62,0.,1.); vec3 cc=uOver*(.62+.6*lit)+uSunC*(.12*lit+.5*pow(max(mu,0.),7.)*(1.-dn))*(1.-uCloud*.7)*.55; cc+=uCity*(.65+.5*n2); c=mix(c,cc,dn*smoothstep(.01,.16,d.y)*mix(.86,1.,uCloud)); }
        c+=uCity*(.28+1.5*exp(-max(d.y,0.)*6.5)); c=mix(c,uFogCol,exp(-max(d.y,0.)*13.)*.62); gl_FragColor=vec4(c,1.); gMotion=vec4(motionOf(vec4(d,0.),vec4(d,0.)),0.,1.); }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
  }
  set(season: Season, hour: number, snap = false) { this.season = season; this.hour = hour; if (snap) this.w = { ...P[season] }; }
  update(dt: number, renderer: THREE.WebGLRenderer) {
    const t = P[this.season]; for (const k of KEYS) { const tau = k === 'snow' || k === 'wet' || k === 'puddle' ? 3.2 : k === 'ld' || k === 'bloom' ? 2.4 : 1.7; this.w[k] += (t[k] - this.w[k]) * (1 - Math.exp(-dt / tau)); } const w = this.w;
    const lat = 0.6224, dec = (w.decl * Math.PI) / 180, H = ((this.hour - 11.69) * Math.PI) / 12; const sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H), sx = -Math.cos(dec) * Math.sin(H), sn = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(H) * Math.sin(lat); const S = new THREE.Vector3(sx, sy, -sn).normalize(); this.sunY = S.y; const A = this.at; A.turb = w.turb; A.sun = [S.x, S.y, S.z]; const cl = w.cloud;
    const key = [S.x, S.y, w.turb].map((v) => v.toFixed(3)).join(); if (key !== this.lastKey) { this.lastKey = key; const m = this.q.material as THREE.ShaderMaterial; m.uniforms.uTurb.value = w.turb; m.uniforms.uSun.value.copy(S); const rt = renderer.getRenderTarget(); renderer.setRenderTarget(this.lut); this.q.render(renderer); renderer.setRenderTarget(rt); }
    // ambient probes
    const up = A.sc([0, 1, 0]), h1 = A.sc([S.x > 0 ? 0.95 : -0.95, 0.3, 0.1]), h2 = A.sc([S.x > 0 ? -0.95 : 0.95, 0.3, -0.1]); const hz = up.map((_, i) => (h1[i] + h2[i]) / 2); const day = THREE.MathUtils.smoothstep(S.y, -0.12, 0.2); const ov = Math.max(0.0, THREE.MathUtils.smoothstep(S.y, -0.14, 0.55)); const grey = [0.82, 0.88, 0.98].map((c) => c * (0.03 * day + 0.95 * ov)); const oc = cl * cl;
    const su = up.map((v, i) => v * 1.12 * (1 - oc) + grey[i] * 0.95 * oc + 0.012 * [0.5, 0.7, 1.2][i]), sh = hz.map((v, i) => v * 0.95 * (1 - oc) + grey[i] * 0.72 * oc + 0.012 * [0.7, 0.75, 1][i]);
    if (this.balance > 0) for (const v of [su, sh]) { const l = v[0] * 0.3 + v[1] * 0.55 + v[2] * 0.15, k = this.balance * 0.5 * day * (1 - oc); for (let i = 0; i < 3; i++) v[i] += (l * [1.03, 1, 0.97][i] - v[i]) * k; }
    const nk = 1 - THREE.MathUtils.smoothstep(S.y, -0.105, 0.075); const nd = Math.max(nk, cl > 0.8 ? 0.35 * (cl - 0.8) * 5 * (1 - ov * 0.55) : 0); this.night = nk; G.uSkyUp.value.fromArray(su); G.uSkyHor.value.fromArray(sh);
    const Ts = A.tr([0, 6371150, 0], [S.x, Math.max(S.y, -0.02), S.z]); const si = 5.2 * w.sun * THREE.MathUtils.smoothstep(S.y, -0.02, 0.05) * (1 - cl * 0.93); const mc = this.sunLight.color as THREE.Color; const mx = Math.max(...Ts, 1e-4); mc.setRGB(Ts[0] / mx, Ts[1] / mx, Ts[2] / mx); this.sunLight.intensity = si * mx; this.sunLight.position.copy(S.y > -0.03 ? S : new THREE.Vector3(0.3, 0.8, 0.4)); this.sunLight.updateMatrixWorld();
    G.uSunDir.value.copy(S); const bn = Math.max(0, S.y) * si * mx * 0.075; G.uBounce.value.set(bn * 1.05 + sh[0] * 0.13, bn * 0.95 + sh[1] * 0.13, bn * 0.82 + sh[2] * 0.13);
    // artificial light
    G.uLamp.value = THREE.MathUtils.smoothstep(nd, 0.12, 0.6); const late = this.hour > 1.5 && this.hour < 5 ? 0.55 : 1; G.uNight.value = 4.6 * nd * late; G.uGlow.value.set(0.014, 0.013, 0.021).multiplyScalar(nd * (1 + cl * 0.6)); const occ = this.hour < 6 ? 0.14 : this.hour < 9 ? 0.45 : this.hour < 19 ? 0.82 : this.hour < 22 ? 0.7 : 0.7 - (this.hour - 22) * 0.2; G.uLit.value = occ; G.uHour.value = this.hour;
    // exposure: slow eye adaptation from open sky to neon canyon
    const lum = (su[0] + su[1] + su[2]) * 0.33 + si * mx * 0.22 * Math.max(0.1, S.y); const ex = THREE.MathUtils.clamp(0.86 / Math.pow(lum + 0.12, 0.62), 0.55, 1.42); this.exposure += (ex - this.exposure) * (dt > 5 ? 1 : 1 - Math.exp(-dt / 0.5)); const inv = 1 / this.exposure; G.uSign.value = THREE.MathUtils.lerp(0.34, 1.0, nd) * inv * 0.92; G.uScreen.value = THREE.MathUtils.lerp(1.12, 1.02, nd) * inv; G.uWin.value = THREE.MathUtils.lerp(0.5, 1.12, nd) * inv * (nd > 0.5 ? 1 : 0.8);
    // surface state
    G.uWet.value = w.wet; G.uPuddle.value = w.puddle; G.uRain.value = w.rain; G.uSnow.value = w.snow; uWind.value = w.wind; uLeaf.value.set(w.lr, w.lg, w.lb, w.ld); uLeaf2.value.set(w.l2r, w.l2g, w.l2b, w.bloom);
    const city = 0.0135 * nd * (0.6 + cl * 0.9); const fg = [0, 1, 2].map((i) => sh[i] * (0.86 - 0.12 * oc) + city * [0.95, 0.86, 1.12][i]); G.uFogCol.value.fromArray(fg); G.uFogSun.value.set(Ts[0], Ts[1], Ts[2]).multiplyScalar(0.34 * si * (1 - cl)); G.uFogDen.value = w.fog * (1 + nd * 0.25);
    const u = this.skyU; u.uSun.value.copy(S); u.uSunC.value.set(Ts[0], Ts[1], Ts[2]).multiplyScalar(Math.min(1, si * 0.45)); u.uCloud.value = cl; u.uOver.value.set(su[0] * 0.9 + sh[0] * 0.35, su[1] * 0.9 + sh[1] * 0.35, su[2] * 0.86 + sh[2] * 0.35).multiplyScalar(cl > 0.6 ? 0.92 : 1.05); u.uCity.value.set(0.96, 0.82, 1.02).multiplyScalar(city * 0.85); u.uStar.value = nk * (1 - cl);
    this.dirty = si > 0.02 ? 1 : 0; this.envStamp = Math.round(S.y * 40) + Math.round(cl * 8) * 100 + Math.round(nd * 12) * 1000 + Math.round(w.snow * 4) * 50000;
  }
}
