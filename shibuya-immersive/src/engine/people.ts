import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { patch, WEATHER, LIGHTS } from './shaders';
import { loadPak, dropPak } from './pak';
import { TexArray, trimEncoder } from './gputex';
/* Skinned people. Meshes, 2K scans and motion capture come from data packs (see tools/people). One GPU pass blends every pose into a palette
 * texture, the vertex stage then skins thousands of vertices per person from it and knows last frame's palette for exact motion vectors. */
export const SLOTS = 1340, BONES = 52, TEX = 16;
export const L_HAND = 9, R_HAND = 28, HEAD = 5, CHEST = 3;
export interface Clip { k: string; f: number; n: string; s: number; c: number; fps: number; v: number; pp: number }
export interface CharInfo { id: string; f: number; nv: number; lod: [number, number][]; top: number; bot: number; op: number; hair: number[][][] }
/** overlay masks understood by the pose pass */
export const M_RIGHT = 1, M_LEFT = 2, M_BOTH = 3, M_HEAD = 4;
const ROWS = 4096;
const POSE = /* glsl */ `precision highp float; precision highp int; uniform highp sampler2D uInst,uAnim; uniform vec3 uPiv[4]; layout(location=0) out highp vec4 o;
struct M{vec4 a,b,c;}; vec4 K(int f,int x){return texelFetch(uAnim,ivec2((f/${ROWS})*${BONES * 3}+x,f%${ROWS}),0);}
M pose(vec4 k,int b){int f=int(k.x+.5),g=int(k.y+.5),x=b*3;return M(mix(K(f,x),K(g,x),k.z),mix(K(f,x+1),K(g,x+1),k.z),mix(K(f,x+2),K(g,x+2),k.z));}
M mx(M p,M q,float t){return M(mix(p.a,q.a,t),mix(p.b,q.b,t),mix(p.c,q.c,t));}
vec4 mr(vec4 r,M q){return r.x*q.a+r.y*q.b+r.z*q.c+vec4(0.,0.,0.,r.w);} M mul(M p,M q){return M(mr(p.a,q),mr(p.b,q),mr(p.c,q));}
M inv(M m){vec3 t=vec3(m.a.w,m.b.w,m.c.w),x=vec3(m.a.x,m.b.x,m.c.x),y=vec3(m.a.y,m.b.y,m.c.y),z=vec3(m.a.z,m.b.z,m.c.z);return M(vec4(x,-dot(x,t)),vec4(y,-dot(y,t)),vec4(z,-dot(z,t)));}
M turn(vec3 p,float yaw,float pit){float c=cos(yaw),s=sin(yaw),d=cos(pit),e=sin(pit);mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c)*mat3(1.,0.,0.,0.,d,e,0.,-e,d);vec3 t=p-R*p;return M(vec4(R[0][0],R[1][0],R[2][0],t.x),vec4(R[0][1],R[1][1],R[2][1],t.y),vec4(R[0][2],R[1][2],R[2][2],t.z));}
void main(){ivec2 q=ivec2(gl_FragCoord.xy);int b=q.x/3,r=q.x%3;vec4 A=texelFetch(uInst,ivec2(8,q.y),0),B=texelFetch(uInst,ivec2(9,q.y),0),O=texelFetch(uInst,ivec2(10,q.y),0),H=texelFetch(uInst,ivec2(11,q.y),0);
 M m=pose(A,b); if(B.w>.002)m=mx(m,pose(B,b),B.w);
 if(O.w>.002){int k=int(H.x+.5);bool in_=((k&1)!=0&&b>=25&&b<44)||((k&2)!=0&&b>=6&&b<25)||((k&4)!=0&&(b==4||b==5));if(in_){M s=pose(A,3);if(B.w>.002)s=mx(s,pose(B,3),B.w);m=mx(m,mul(s,mul(inv(pose(O,3)),pose(O,b))),O.w);}}
 int sx=int(H.w+.5); if(b==5)m=mul(m,turn(uPiv[sx*2],H.y,H.z)); else if(b==4)m=mul(m,turn(uPiv[sx*2+1],H.y*.4,H.z*.4)); else if((b>=1&&b<=3)&&abs(H.y)>.01)m=m;
 o=r==0?m.a:r==1?m.b:m.c;}`;
/** palette lookup shared by bodies and by the things they carry */
export const SKIN = /* glsl */ `uniform highp sampler2D uInst,uPalN,uPalP; attribute float iSlot;
vec4 inst(int k){return texelFetch(uInst,ivec2(k,int(iSlot+.5)),0);}
mat3x4 bone(highp sampler2D P,int b){int y=int(iSlot+.5);return mat3x4(texelFetch(P,ivec2(b*3,y),0),texelFetch(P,ivec2(b*3+1,y),0),texelFetch(P,ivec2(b*3+2,y),0));}
vec3 toW(vec3 p,vec4 at,float s){float c=cos(at.w),n=sin(at.w);p*=s;return vec3(p.x*c+p.z*n,p.y,-p.x*n+p.z*c)+at.xyz;} vec3 dirW(vec3 v,float a){float c=cos(a),n=sin(a);return vec3(v.x*c+v.z*n,v.y,-v.x*n+v.z*c);}`;
const BODYV = SKIN + /* glsl */ `attribute vec4 aSi,aSw; attribute float aK; varying vec2 vUvP; flat varying float vK; flat varying vec4 vI2,vI3,vI4,vI5,vI6,vI7,vI12;
mat3x4 skin(highp sampler2D P){mat3x4 m=mat3x4(0.);for(int i=0;i<4;i++){if(aSw[i]<.003)continue;m+=aSw[i]*bone(P,int(aSi[i]+.5));}return m;}`;
const BODYM = 'vec4 i2=inst(2),at=inst(0); mat3x4 sk=skin(uPalN); vec3 gp=toW(vec4(position*2.,1.)*sk,at,i2.x); vUvP=uv; vK=floor(aK*4.+.5); ';

export class People {
  group = new THREE.Group(); meta!: { chars: CharInfo[]; clips: Clip[]; joints: Record<string, number[][]> }; data = new Float32Array(SLOTS * TEX * 4); clips: Record<string, Clip[]> = {}; loaded: boolean[] = []; ready = false; subdiv = true;
  private inst: THREE.DataTexture; private pal: THREE.WebGLRenderTarget[]; private flip = 0; private q: FullScreenQuad; private mat: THREE.Material; private dep: THREE.Material; private col!: TexArray; private nrm!: TexArray; private msk!: TexArray; private op!: TexArray; private geo: (THREE.InstancedBufferGeometry | null)[][] = []; private mesh: (THREE.Mesh | null)[][] = []; private raw: any[] = []; readonly uni = { uInst: { value: null as any }, uPalN: { value: null as any }, uPalP: { value: null as any }, uPC: { value: null as any }, uPN: { value: null as any }, uPM: { value: null as any }, uPO: { value: null as any } }; counts: Uint16Array[] = []; private slots: Float32Array[][] = []; private subQ: number[] = []; tris = 0; shadows = true;
  constructor(private r: THREE.WebGLRenderer) {
    this.inst = new THREE.DataTexture(this.data, TEX, SLOTS, THREE.RGBAFormat, THREE.FloatType); this.inst.needsUpdate = true; this.uni.uInst.value = this.inst; const rt = () => { const t = new THREE.WebGLRenderTarget(BONES * 3, SLOTS, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }); return t; }; this.pal = [rt(), rt()];
    this.q = new FullScreenQuad(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uInst: this.uni.uInst, uAnim: { value: null }, uPiv: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } }, vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: POSE, depthTest: false, depthWrite: false })); this.mat = this.material(); this.dep = this.depth();
  }
  /** geometry, motion capture and the first set of faces; the other sets follow in the background */
  async load(size: number, tick: (f: number) => void) {
    const p = await loadPak('people'); this.meta = p.meta; { const n = (window as any).__cast as number[] | undefined; if (n) this.meta.chars = n.map((i) => this.meta.chars[i]); /* close-up tests load a handful of people at full size */ } for (const c of this.meta.clips) (this.clips[c.k + c.f] ||= []).push(c); tick(0.3);
    const rows = p.meta.rows as number, q = await p.arr<Int16Array>('anim'), W = BONES * 3 * Math.ceil(rows / ROWS), H = Math.min(ROWS, rows), a = new Float32Array(W * H * 4); // quaternion + offset -> 3x4 rows
    for (let f = 0; f < rows; f++) for (let b = 0; b < BONES; b++) { const o = (f * BONES + b) * 7, x = q[o] / 32767, y = q[o + 1] / 32767, z = q[o + 2] / 32767, w = q[o + 3] / 32767, n = 2 / (x * x + y * y + z * z + w * w), t = ((f % ROWS) * W + Math.floor(f / ROWS) * BONES * 3 + b * 3) * 4; a[t] = 1 - n * (y * y + z * z); a[t + 1] = n * (x * y - z * w); a[t + 2] = n * (x * z + y * w); a[t + 3] = (q[o + 4] / 32767) * 3; a[t + 4] = n * (x * y + z * w); a[t + 5] = 1 - n * (x * x + z * z); a[t + 6] = n * (y * z - x * w); a[t + 7] = (q[o + 5] / 32767) * 3; a[t + 8] = n * (x * z - y * w); a[t + 9] = n * (y * z + x * w); a[t + 10] = 1 - n * (x * x + y * y); a[t + 11] = (q[o + 6] / 32767) * 3; }
    const at = new THREE.DataTexture(a, W, H, THREE.RGBAFormat, THREE.FloatType); at.needsUpdate = true; const pm = this.q.material as THREE.RawShaderMaterial; pm.uniforms.uAnim.value = at; const J = this.meta.joints; pm.uniforms.uPiv.value = [J.m[HEAD], J.m[4], J.f[HEAD], J.f[4]].map((v) => new THREE.Vector3(...(v as [number, number, number])));
    const C = this.meta.chars, nc = C.length, nop = C.reduce((s, c) => Math.max(s, c.op + 1), 0); this.col = new TexArray(this.r, size, nc * 3, 'color', false); this.nrm = new TexArray(this.r, Math.max(256, size >> 1), nc * 3, 'rg', false); this.msk = new TexArray(this.r, Math.min(512, size), nc * 3, 'rgb', false, 4); this.op = new TexArray(this.r, Math.max(512, size >> 1), nop, 'rg', false, 8); this.uni.uPC.value = this.col.tex; this.uni.uPN.value = this.nrm.tex; this.uni.uPM.value = this.msk.tex; this.uni.uPO.value = this.op.tex;
    for (let i = 0; i < nc * 2; i++) { this.geo.push([null, null, null, null, null]); this.mesh.push([null, null, null, null, null]); this.counts.push(new Uint16Array(5)); this.slots.push([]); this.loaded[i >> 1] = false; } tick(0.45);
    await Promise.all(C.map(async (c, i) => { const g = (k: string) => p.arr(c.id + '.' + k); const [P, N, Pb, Nb, uv, si, sw, ix] = await Promise.all(['p', 'n', 'pb', 'nb', 'uv', 'si', 'sw', 'ix'].map(g)); this.raw[i] = { P: [P, Pb], N: [N, Nb], uv, si, sw, ix }; })); dropPak('people'); tick(0.6);
    await this.textures(0, (f) => tick(0.6 + f * 0.4)); this.ready = true;
  }
  /** streams in the remaining faces and clothes without holding up the first frame */
  async rest(alive: () => boolean, idle: () => Promise<void>) { for (let i = 1; i < 4; i++) { if (!alive()) return; await this.textures(i, () => {}, idle); } trimEncoder(); }
  private async textures(set: number, tick: (f: number) => void, idle?: () => Promise<void>) {
    const name = 'people_t' + set, p = await loadPak(name), C = this.meta.chars, ids = p.meta.chars as string[]; let n = 0;
    for (const id of ids) { const i = C.findIndex((c) => c.id === id); if (i < 0) continue; const L: [string, TexArray, number][] = [[id + '_bc', this.col, i * 3], [id + '_bn', this.nrm, i * 3], [id + '_bm', this.msk, i * 3], [id + 'a_hc', this.col, i * 3 + 1], [id + 'a_hn', this.nrm, i * 3 + 1], [id + 'a_hm', this.msk, i * 3 + 1], [id + 'b_hc', this.col, i * 3 + 2], [id + 'b_hn', this.nrm, i * 3 + 2], [id + 'b_hm', this.msk, i * 3 + 2]]; if (C[i].op >= 0) L.push([id + '_o', this.op, C[i].op]); const bm = await Promise.all(L.map((l) => p.bitmap(l[0]))); for (let k = 0; k < L.length; k++) { if (idle) await idle(); L[k][1].set(L[k][2], bm[k]); bm[k].close(); } this.loaded[i] = true; tick(++n / ids.length); }
    dropPak(name);
  }
  private attrs(i: number, v: number) { const R = this.raw[i], g = new THREE.InstancedBufferGeometry(), pb = new THREE.InterleavedBuffer(R.P[v], 4), nb = new THREE.InterleavedBuffer(R.N[v], 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(pb, 3, 0, true)); g.setAttribute('aK', new THREE.InterleavedBufferAttribute(pb, 1, 3, true)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); R.auv ||= new THREE.BufferAttribute(R.uv, 2, true); R.asi ||= new THREE.BufferAttribute(R.si, 4, false); R.asw ||= new THREE.BufferAttribute(R.sw, 4, true); g.setAttribute('uv', R.auv); g.setAttribute('aSi', R.asi); g.setAttribute('aSw', R.asw); return g; }
  private make(cv: number, lod: number) {
    const i = cv >> 1, v = cv & 1, R = this.raw[i], c = this.meta.chars[i]; let g: THREE.InstancedBufferGeometry;
    if (lod === 0) g = this.smooth(R, v, c); else { R['g' + v] ||= this.attrs(i, v); const s: THREE.InstancedBufferGeometry = R['g' + v]; g = new THREE.InstancedBufferGeometry(); for (const k of Object.keys(s.attributes)) g.setAttribute(k, s.getAttribute(k)); const [a, n] = c.lod[lod - 1]; g.setIndex(new THREE.BufferAttribute((R.ix as Uint16Array).subarray(a, a + n), 1)); }
    const cap = lod === 0 ? 24 : 64, sl = new Float32Array(cap), at = new THREE.InstancedBufferAttribute(sl, 1); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iSlot', at); g.instanceCount = 0; this.slots[cv][lod] = sl; const m = new THREE.Mesh(g, this.mat); m.customDepthMaterial = this.dep; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = this.shadows; m.layers.enable(1); this.geo[cv][lod] = g; this.mesh[cv][lod] = m; this.group.add(m);
  }
  /** one round of curved (PN) subdivision: new vertices bulge towards the surface the normals describe, which rounds off silhouettes up close */
  private smooth(R: any, v: number, c: CharInfo) {
    const ix = R.ix as Uint16Array, [a, n] = c.lod[0], P = R.P[v] as Int16Array, N = R.N[v] as Int8Array, nv = P.length / 4, max = nv + n, p = new Int16Array(max * 4), nn = new Int8Array(max * 4), uv = new Uint16Array(max * 2), si = new Uint8Array(max * 4), sw = new Uint8Array(max * 4), out = new Uint32Array(n * 4); p.set(P); nn.set(N); uv.set(R.uv); si.set(R.si); sw.set(R.sw); let q = nv, o = 0;
    const wk = new Map<number, number>(), key = new Map<string, number>(), rep = new Uint32Array(nv); for (let i = 0; i < nv; i++) { const k = P[i * 4] + ',' + P[i * 4 + 1] + ',' + P[i * 4 + 2]; let r = key.get(k); if (r === undefined) { r = i; key.set(k, i); } rep[i] = r; } const sn = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) sn[rep[i] * 3 + k] += N[i * 4 + k]; for (let i = 0; i < nv; i++) { const l = Math.hypot(sn[i * 3], sn[i * 3 + 1], sn[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) sn[i * 3 + k] /= l; }
    const mid = (i: number, j: number) => { const lo = Math.min(i, j), hi = Math.max(i, j), k = lo * 65536 + hi; let m = wk.get(k); if (m !== undefined) return m; m = q++; wk.set(k, m); const ri = rep[lo] * 3, rj = rep[hi] * 3, card = P[lo * 4 + 3] > 12000 ? 0 : 1; let di = 0, dj = 0; for (let t = 0; t < 3; t++) { const e = P[hi * 4 + t] - P[lo * 4 + t]; di += e * sn[ri + t]; dj -= e * sn[rj + t]; } for (let t = 0; t < 3; t++) { p[m * 4 + t] = Math.round((P[lo * 4 + t] + P[hi * 4 + t]) / 2 - (card * (di * sn[ri + t] + dj * sn[rj + t])) / 8); } p[m * 4 + 3] = P[lo * 4 + 3]; let l = 0; const b = [0, 0, 0]; for (let t = 0; t < 3; t++) { b[t] = N[lo * 4 + t] + N[hi * 4 + t]; l += b[t] * b[t]; } l = 127 / (Math.sqrt(l) || 1); for (let t = 0; t < 3; t++) nn[m * 4 + t] = b[t] * l; for (let t = 0; t < 2; t++) uv[m * 2 + t] = (R.uv[lo * 2 + t] + R.uv[hi * 2 + t]) >> 1;
      const w: [number, number][] = []; for (const u of [lo, hi]) for (let t = 0; t < 4; t++) { const x = R.sw[u * 4 + t]; if (!x) continue; const bn = R.si[u * 4 + t], f = w.find((e) => e[0] === bn); f ? (f[1] += x) : w.push([bn, x]); } w.sort((x, y) => y[1] - x[1]); w.length = Math.min(4, w.length); let s = 0; for (const e of w) s += e[1]; let left = 255; w.forEach((e, t) => { const x = Math.round((e[1] * 255) / s); si[m! * 4 + t] = e[0]; sw[m! * 4 + t] = x; left -= x; }); sw[m * 4] += left; return m; };
    for (let t = a; t < a + n; t += 3) { const A = ix[t], B = ix[t + 1], C = ix[t + 2], ab = mid(A, B), bc = mid(B, C), ca = mid(C, A); out.set([A, ab, ca, ab, B, bc, ca, bc, C, ab, bc, ca], o); o += 12; }
    const g = new THREE.InstancedBufferGeometry(), pb = new THREE.InterleavedBuffer(p.slice(0, q * 4), 4), nb = new THREE.InterleavedBuffer(nn.slice(0, q * 4), 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(pb, 3, 0, true)); g.setAttribute('aK', new THREE.InterleavedBufferAttribute(pb, 1, 3, true)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv.slice(0, q * 2), 2, true)); g.setAttribute('aSi', new THREE.BufferAttribute(si.slice(0, q * 4), 4, false)); g.setAttribute('aSw', new THREE.BufferAttribute(sw.slice(0, q * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(q > 65535 ? out : new Uint16Array(out), 1)); return g;
  }
  /** skin matrix of one bone in one captured frame */
  skin(row: number, b: number) { const t = (this.q.material as THREE.RawShaderMaterial).uniforms.uAnim.value.image, o = ((row % ROWS) * t.width + Math.floor(row / ROWS) * BONES * 3 + b * 3) * 4, a = t.data as Float32Array; return new THREE.Matrix4().set(a[o], a[o + 1], a[o + 2], a[o + 3], a[o + 4], a[o + 5], a[o + 6], a[o + 7], a[o + 8], a[o + 9], a[o + 10], a[o + 11], 0, 0, 0, 1); }
  begin() { for (const c of this.counts) c.fill(0); this.tris = 0; }
  /** queue one person for drawing; distance picks the level of detail */
  draw(slot: number, cv: number, dist: number) {
    let l = dist < 5.5 ? 0 : dist < 14 ? 1 : dist < 30 ? 2 : dist < 62 ? 3 : 4; if (l === 0 && !this.subdiv) l = 1; const m = this.mesh[cv]; if (!m[l]) { if (l === 0) { if (!this.subQ.includes(cv)) this.subQ.push(cv); l = 1; if (!m[1]) this.make(cv, 1); } else this.make(cv, l); }
    const s = this.slots[cv][l], n = this.counts[cv]; if (n[l] < s.length) { s[n[l]++] = slot; this.tris += m[l] ? m[l]!.geometry.index!.count / 3 : 0; }
  }
  /** uploads this frame's instances and blends all poses */
  end(slots: number) {
    if (this.subQ.length) this.make(this.subQ.shift()!, 0); this.mesh.forEach((ms, cv) => ms.forEach((m, l) => { if (!m) return; const n = this.counts[cv][l]; m.visible = n > 0; const g = m.geometry as THREE.InstancedBufferGeometry; g.instanceCount = n; if (n) { const a = g.getAttribute('iSlot') as THREE.InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } }));
    this.inst.needsUpdate = true; this.flip ^= 1; const t = this.pal[this.flip], old = this.r.getRenderTarget(), au = this.r.autoClear, xs = this.r.shadowMap.needsUpdate; this.r.shadowMap.needsUpdate = false; this.r.autoClear = false; t.scissorTest = true; t.scissor.set(0, 0, BONES * 3, Math.max(1, slots)); this.r.setRenderTarget(t); this.q.render(this.r); this.r.setRenderTarget(old); this.r.autoClear = au; this.r.shadowMap.needsUpdate = xs; this.uni.uPalN.value = t.texture; this.uni.uPalP.value = this.pal[this.flip ^ 1].texture;
  }
  setShadows(on: boolean) { this.shadows = on; for (const ms of this.mesh) for (const m of ms) if (m) m.castShadow = on; }
  private depth() { const m = new THREE.MeshDepthMaterial({ side: THREE.FrontSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BODYV).replace('#include <begin_vertex>', BODYM + 'vI2=i2; vec3 transformed=gp;').replace('#include <project_vertex>', 'vec4 mvPosition=viewMatrix*vec4(transformed,1.); gl_Position=projectionMatrix*mvPosition;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvP; flat varying float vK; flat varying vec4 vI2; uniform highp sampler2DArray uPO;').replace('#include <map_fragment>', 'if(vK>1.5&&texture(uPO,vec3(vUvP,vI2.w)).g<.5)discard;'); }; m.customProgramCacheKey = () => 'peopleDepth'; return m; }
  private material() {
    const std = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, fog: false });
    return patch(std, {
      key: 'people', uniforms: this.uni as any, vPars: BODYV, reactive: '0.', vPrev: '{ vPP=toW(vec4(position*2.,1.)*skin(uPalP),inst(1),i2.x); }',
      vNormal: BODYM + 'objectNormal=normalize(dirW(vec4(normal,0.)*sk,at.w)); vI2=i2; vI3=inst(3); vI4=inst(4); vI5=inst(5); vI6=inst(6); vI7=inst(7); vI12=inst(12);', vMain: 'transformed=gp;',
      fPars: /* glsl */ `varying vec2 vUvP; flat varying float vK; flat varying vec4 vI2,vI3,vI4,vI5,vI6,vI7,vI12; uniform float uShK; uniform highp sampler2DArray uPC,uPN,uPM,uPO; ${WEATHER}
        vec3 bump(vec3 N,vec2 uv,vec2 n){vec3 p=dFdx(vWP),q=dFdy(vWP);vec2 s=dFdx(uv),t=dFdy(uv);vec3 a=cross(q,N),b=cross(N,p);vec3 T=a*s.x+b*t.x,B=a*s.y+b*t.y;float m=max(dot(T,T),dot(B,B));m=m>0.?inversesqrt(m):0.;return normalize(T*m*n.x-B*m*n.y+N*sqrt(max(.05,1.-dot(n,n))));}`,
      fColor: /* glsl */ `
        float gN=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uJit,vec2(.06711056,.00583715)))); if(vI2.y<.995&&gN>vI2.y)discard; float dC=length(cameraPosition-vWP); vec3 alb; float ro=.6; int k=int(vK+.5);
        if(k==2){ vec2 h=texture(uPO,vec3(vUvP,vI2.w),uLodB-.5).rg; float cut=h.g; float w=fwidth(cut); cut=(cut-.45)/max(w,.12)+.5; if(cut<mix(.5,gN,step(.5,uUltra+uHQ)))discard; alb=mix(vI5.rgb,vI6.rgb,h.r*1.12); ro=.4+.12*h.r; gHair=1.; aoK=.75; }
        else { vec3 q=vec3(vUvP,vI2.z+(k==1?1.+vI5.w:0.)); alb=texture(uPC,q,uLodB-.35).rgb; vec3 m=texture(uPM,q,uLodB).rgb; vec2 n=texture(uPN,q,uLodB-.25).rg*2.-1.; ro=m.r;
          if(k==0){ float l=dot(alb,vec3(.2126,.7152,.0722)); alb=mix(alb,vI3.rgb*l,vI3.w*m.g); alb=mix(alb,vI4.rgb*l,vI4.w*m.b); float cl=max(m.g,m.b); gSkin=(1.-cl)*smoothstep(.1,.25,alb.r-alb.b*.75); float near=1.-smoothstep(1.2,3.6,dC); if(near>.01){ vec2 w=vUvP*vec2(720.); vec2 e=fwidth(w); float f=(1.-smoothstep(.25,.6,max(e.x,e.y)))*near*cl; float tw=sin((w.x+w.y)*3.14159)*.5+sin((w.x-w.y)*3.14159)*.35; alb*=1.+tw*.10*f; n+=vec2(cos((w.x+w.y)*3.14159),cos((w.x-w.y)*3.14159))*.16*f; } gCloth=cl; }
          else { gHair=m.g; gSkin=m.b*step(.3,ro); alb*=mix(vec3(1.),vI7.rgb,m.b); /* hair, scalp and brows painted on the scan take the dye of the strands */ float hl=dot(alb,vec3(.25,.65,.1)); float hm=clamp(m.g*1.6,0.,1.); vec3 dye=mix(vI5.rgb,vI6.rgb,clamp(hl*3.2,0.,1.)); alb=mix(alb,min(alb,max(dye,alb*.12)),hm*.92); }
          Nw=bump(Nw,vUvP,n*(k==1?.9:1.)); if(gSkin>.5&&dC<4.){ vec4 dt=texture(uDetail,vUvP*(k==1?26.:30.),uLodB); float f=(1.-smoothstep(1.5,4.,dC)); ro=clamp(ro+(dt.w-.5)*.25*f,.2,.9); alb*=1.+(dt.z-.5)*.07*f; } }
        aoK*=.62+.38*smoothstep(0.,.75,vWP.y-vI7.w); weather(alb,ro,Nw,vWP,k==0?.35*(1.-gSkin):0.); diffuseColor.rgb=alb; roughnessFactor=ro; metalnessFactor=0.;`,
      fEnd: /* glsl */ `{ float rim=pow(1.-max(dot(Nw,Vw),0.),4.); outgoingLight+=diffuseColor.rgb*(gCloth*.9+gHair*.5+gSkin*.25)*rim*(shibLight(vWP,-Vw).rgb*uNight*.35+uSkyHor*.2); }`,
      /* inside a shop the lamps of the room take over from the street */
      fLights: `if(vI12.w>.5){ vec3 n=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz); vec3 l=vI12.rgb*uShK; float d=vI12.w-1.; irradiance+=PI*l*(1.12+.42*n.y)+d*PI*(uSkyHor*.55+uBounce*.6); radiance+=l*(.7+.9*smoothstep(.2,.9,reflect(-Vw,n).y)); } else {${LIGHTS}}`,
      /* skin lets light creep past the terminator, reddest where the ray travels furthest */
      fGlobal: 'float gSkin=0.,gHair=0.,gCloth=0.;', fSwap: [['vec3 irradiance = dotNL * directLight.color;', 'float nlR=dot(geometryNormal,directLight.direction); vec3 wr=vec3(.34,.13,.07)*gSkin; vec3 irradiance=mix(vec3(dotNL*smoothstep(-.02,.26,nlR)),max(vec3(0.),(nlR+wr)/(1.+wr)),gSkin)*directLight.color; /* hides the facets where the light grazes */']],
    });
  }
  dispose() { for (const t of this.pal) t.dispose(); for (const t of [this.col, this.nrm, this.msk, this.op]) t?.dispose(); this.inst.dispose(); this.q.dispose(); }
}
