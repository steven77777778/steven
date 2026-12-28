import * as THREE from 'three';
import { patch, WEATHER, G, MOTION, motionUniforms } from './shaders';
import { loadPak, dropPak, type Pak } from './pak';
/* Japanese-market vehicles. Bodies, glass, lamps, cabins and wheels are real geometry with baked ambient occlusion (see tools/cars);
 * one vertex stream per model, three index ranges for the levels of detail, drawn instanced. */
export interface CarSpec { L: number; W: number; H: number; wh: number[]; R: number; inset: number; tw: number; dual: number; len: number; lod: { o: number[][]; t: number[][] }; wlod: { o: number[][] } }
export interface Pose { type: string; x: number; y: number; z: number; a: number; dx: number; dz: number; da: number; tint: [number, number, number]; metal: number; brake: number; turn: number; plate: number; spin: number; steer: number }
const CAP = 20, WCAP = 80;
/* x of the B pillar (glass behind it is tinted) and the driver's seat: x, height of the cushion, z */
export const CABIN: Record<string, [number, number, number, number]> = { jpntaxi: [-0.05, 0.42, 0.6, 0.36], alphard: [0.05, 0.38, 0.66, 0.4], prius: [-0.27, 0.19, 0.44, 0.38], crown: [-0.19, 0.17, 0.48, 0.39], nbox: [-0.12, 0.33, 0.56, 0.31], hiace: [0.68, 1.13, 0.78, 0.45], gtr: [-0.63, -0.16, 0.4, 0.41], elf: [1.5, 1.85, 1.05, 0.46], bus: [9, 3.9, 0.98, 0.62] };
type RGB = [number, number, number];
/** colour (sRGB), roughness, metalness, mode */
const M: Record<string, [RGB, number, number, number]> = {
  paint: [[1, 1, 1], 0.3, 0, 1], pblack: [[0.03, 0.03, 0.033], 0.08, 0, 0], black: [[0.1, 0.1, 0.103], 0.55, 0, 2], rubber: [[0.06, 0.06, 0.062], 0.72, 0, 0], frit: [[0.015, 0.015, 0.016], 0.12, 0, 0], gap: [[0.02, 0.02, 0.021], 0.9, 0, 0], under: [[0.07, 0.07, 0.07], 0.92, 0, 0], liner: [[0.55, 0.53, 0.49], 0.9, 0, 2], chrome: [[0.86, 0.87, 0.88], 0.1, 1, 0], mirror: [[0.9, 0.92, 0.93], 0.02, 1, 0], alloy: [[0.68, 0.69, 0.71], 0.28, 0.9, 0], alloyd: [[0.12, 0.12, 0.13], 0.3, 0.7, 0], tyre: [[0.085, 0.085, 0.087], 0.86, 0, 3], disc: [[0.5, 0.49, 0.48], 0.35, 0.9, 0], caliper: [[0.3, 0.3, 0.31], 0.5, 0.5, 0], lampblk: [[0.09, 0.09, 0.1], 0.3, 0.2, 0], redin: [[0.3, 0.02, 0.02], 0.35, 0.2, 0],
  head: [[0.82, 0.84, 0.88], 0.06, 0.2, 5], clearfog: [[0.75, 0.77, 0.8], 0.08, 0.3, 0], drl: [[0.9, 0.92, 0.95], 0.2, 0, 6], indic: [[0.85, 0.42, 0.08], 0.25, 0, 7], tail: [[0.55, 0.03, 0.03], 0.25, 0, 8], brake: [[0.42, 0.02, 0.02], 0.25, 0, 9], reverse: [[0.85, 0.85, 0.87], 0.2, 0, 0], tailr: [[0.6, 0.02, 0.02], 0.25, 0, 8],
  white: [[0.86, 0.86, 0.85], 0.4, 0, 0], plate: [[1, 1, 1], 0.45, 0, 14], carpet: [[0.13, 0.13, 0.14], 1, 0, 2], dash: [[0.12, 0.12, 0.125], 0.7, 0, 2], seat: [[0.17, 0.17, 0.18], 0.85, 0, 2], seat2: [[0.24, 0.24, 0.25], 0.9, 0, 2], navi: [[1, 1, 1], 0.15, 0, 11], gauge: [[1, 1, 1], 0.15, 0, 11], led: [[1, 1, 1], 0.3, 0, 12], tsign: [[1, 1, 1], 0.35, 0, 13], sign: [[0.94, 0.93, 0.88], 0.35, 0, 15], deco: [[0.86, 0.87, 0.88], 0.14, 1, 4], livery: [[1, 1, 1], 0.4, 0, 10], dest: [[1, 1, 1], 0.3, 0, 12], busname: [[1, 1, 1], 0.35, 0, 10],
  alu: [[0.8, 0.81, 0.82], 0.42, 0.55, 0], bus: [[0.78, 0.79, 0.81], 0.3, 0.5, 0], busred: [[0.72, 0.05, 0.07], 0.25, 0, 0], busfloor: [[0.42, 0.44, 0.46], 0.6, 0, 2], busseat: [[0.1, 0.22, 0.42], 0.9, 0, 2], yellow: [[0.92, 0.68, 0.06], 0.3, 0, 0], cablight: [[0.95, 0.95, 0.92], 0.5, 0, 16], glass: [[0.02, 0.024, 0.025], 0.03, 0, 1], wglass: [[0.03, 0.036, 0.034], 0.03, 0, 2], clear: [[0.9, 0.92, 0.94], 0.03, 0, 3], red: [[0.36, 0.004, 0.006], 0.05, 0, 4], glassp: [[0.1, 0.11, 0.11], 0.04, 0, 2],
};
const RIDE = /* glsl */ `attribute vec4 iA,iPv,iTn,iSt; uniform float uWh; vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c);}
vec3 own(vec3 p){ if(uWh>.5){ float a=iSt.x,c=cos(a),s=sin(a); p.xy=vec2(p.x*c+p.y*s,-p.x*s+p.y*c); p.z*=iSt.y; p.x*=iSt.y; p=ry(p,iSt.z);} return p; }`;
const VERT = /* glsl */ `${RIDE} attribute vec4 aN; attribute float aM; uniform vec4 uMC[53],uMP[53]; varying vec2 vUvC; varying vec3 vL; varying float vAo; flat varying vec4 vMc,vMp,vTn,vSt;`;
const VN = `int mi=int(aM+.5); vMc=uMC[mi]; vMp=uMP[mi]; vTn=iTn; vSt=iSt; vL=position/6000.; vAo=clamp(aN.w/127.,0.,1.); vUvC=uv; vec3 gp=ry(own(vL),iA.w)+iA.xyz; objectNormal=normalize(ry(own(aN.xyz),iA.w));`;
const VP = '{ vec3 l0=vWP-iA.xyz; vPP=ry(l0,iPv.w)+iA.xyz+iPv.xyz; }';
interface Batch { o: THREE.Mesh; t?: THREE.Mesh; attrs: THREE.InstancedBufferAttribute[]; n: number }
export class Cars {
  group = new THREE.Group(); spec!: Record<string, CarSpec>; private b: Record<string, Batch[]> = {}; private w: Record<string, Batch[]> = {}; private tex!: THREE.Texture; private mc: THREE.Vector4[]; private mp: THREE.Vector4[]; private beams: THREE.InstancedMesh; private mats: string[] = [];
  constructor() {
    this.mc = Array.from({ length: 53 }, () => new THREE.Vector4()); this.mp = Array.from({ length: 53 }, () => new THREE.Vector4());
    /* pool of light the headlamps throw on the road */
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uLamp: G.uLamp, uWet: G.uWet, ...motionUniforms }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: MOTION + 'varying vec2 v;uniform float uLamp,uWet;void main(){gMotion=vec4(0.);float x=v.x;float s=0.;for(int i=-1;i<2;i+=2){float y=(v.y-.5-float(i)*.13)/(.07+.26*x);s+=exp(-y*y*2.2);}float a=s*smoothstep(0.,.06,x)*pow(1.-x,1.6)*uLamp*.19*(1.-.45*uWet);gl_FragColor=vec4(vec3(1.,.95,.86)*a,0.);}' }); this.beams = new THREE.InstancedMesh(g, m, 40); this.beams.frustumCulled = false; this.beams.renderOrder = 3; this.group.add(this.beams);
  }
  async load(aniso: number) {
    const p = await loadPak('cars'); this.spec = p.meta.cars; this.mats = p.meta.mats; const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); this.mats.forEach((n, i) => { const [c, r, me, mode] = M[n] ?? [[1, 0, 1], 0.5, 0, 0]; this.mc[i].set(lin(c[0]), lin(c[1]), lin(c[2]), r); this.mp[i].set(me, mode, 0, 0); });
    const t = new THREE.Texture(await p.bitmap('atlas')); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.needsUpdate = true; this.tex = t;
    const mo = [this.opaque(0), this.opaque(1)], mt = this.glass(), md = [this.depth(0), this.depth(1)]; await Promise.all(Object.keys(this.spec).map(async (k) => { this.b[k] = await this.model(p, k, this.spec[k].lod, CAP, mo[0], mt, md[0]); this.w[k] = await this.model(p, k + '_w', { o: this.spec[k].wlod.o, t: [] }, WCAP, mo[1], null, md[1]); })); dropPak('cars'); return this;
  }
  private async model(p: Pak, k: string, lod: { o: number[][]; t: number[][] }, cap: number, mo: THREE.Material, mt: THREE.Material | null, md: THREE.Material): Promise<Batch[]> {
    const [P, N, U, I] = await Promise.all([p.arr<Int16Array>(k + '.p'), p.arr<Int8Array>(k + '.n'), p.arr<Uint16Array>(k + '.uv'), p.arr<Uint32Array>(k + '.ix')]); const nv = P.length / 4, pb = new THREE.InterleavedBuffer(P, 4), nb = new THREE.BufferAttribute(N, 4, false), ub = new THREE.BufferAttribute(U, 2, true), pos = new THREE.InterleavedBufferAttribute(pb, 3, 0, false), am = new THREE.InterleavedBufferAttribute(pb, 1, 3, false), nn = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N.slice(), 4), 3, 0, true);
    return [0, 1, 2].map((l) => { const attrs = ['iA', 'iPv', 'iTn', 'iSt'].map(() => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }); const mk = (r: number[], m: THREE.Material) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nn); g.setAttribute('aN', nb); g.setAttribute('aM', am); g.setAttribute('uv', ub); ['iA', 'iPv', 'iTn', 'iSt'].forEach((n, i) => g.setAttribute(n, attrs[i])); const ix = I.subarray(r[0], r[0] + r[1]); g.setIndex(new THREE.BufferAttribute(nv > 65535 ? ix.slice() : new Uint16Array(ix), 1)); g.instanceCount = 0; const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.layers.enable(1); this.group.add(q); return q; }; const o = mk(lod.o[l], mo); o.castShadow = o.receiveShadow = true; o.customDepthMaterial = md; let t: THREE.Mesh | undefined; if (mt && lod.t.length) { t = mk(lod.t[l], mt); t.receiveShadow = true; t.renderOrder = 5; } return { o, t, attrs, n: 0 }; });
  }
  private push(b: Batch, a: number[], pv: number[], tn: number[], st: number[], cap: number) { if (b.n >= cap) return; const i = b.n++; b.attrs[0].setXYZW(i, a[0], a[1], a[2], a[3]); b.attrs[1].setXYZW(i, pv[0], pv[1], pv[2], pv[3]); b.attrs[2].setXYZW(i, tn[0], tn[1], tn[2], tn[3]); b.attrs[3].setXYZW(i, st[0], st[1], st[2], st[3]); }
  private m4 = new THREE.Matrix4(); private bn = 0; private q = new THREE.Quaternion(); private e = new THREE.Euler();
  begin() { for (const s of [this.b, this.w]) for (const k in s) for (const b of s[k]) b.n = 0; this.bn = 0; }
  draw(c: Pose, dist: number) {
    const s = this.spec[c.type], l = dist < 15 ? 0 : dist < 48 ? 1 : 2, cs = Math.cos(c.a), sn = Math.sin(c.a), mc = Math.cos(c.da), ms = Math.sin(c.da); this.push(this.b[c.type][l], [c.x, c.y, c.z, c.a], [c.dx, 0, c.dz, -c.da], [...c.tint, CABIN[c.type][0]], [c.brake, c.turn, c.plate, c.metal], CAP);
    s.wh.forEach((x, i) => { for (const f of [1, -1]) for (let d = 0; d <= (s.dual && i === s.wh.length - 1 ? 1 : 0); d++) { const lz = f * (s.W / 2 - s.inset - d * s.tw * 1.12 - (s.dual && s.len < 7 && i ? -0.06 : 0)), wx = cs * x - sn * lz, wz = sn * x + cs * lz; /* the wheel turns with the body about the body's centre */ this.push(this.w[c.type][l], [c.x + wx, c.y + s.R, c.z + wz, c.a], [c.dx + wx * mc + wz * ms - wx, 0, c.dz - wx * ms + wz * mc - wz, -c.da], [0, 0, 0, 9], [(c.spin / s.R) * f, f, i ? 0 : c.steer, 0], WCAP); } });
    if (dist < 70 && this.bn < 40) { this.q.setFromEuler(this.e.set(0, -c.a, 0)); const o = s.len / 2 + 4.7; this.m4.compose(new THREE.Vector3(c.x + cs * o, c.y + 0.03, c.z + sn * o), this.q, new THREE.Vector3(9.4, 1, 5.2)); this.beams.setMatrixAt(this.bn++, this.m4); }
  }
  end() { for (const s of [this.b, this.w]) for (const k in s) for (const b of s[k]) { for (const m of [b.o, b.t]) if (m) { m.visible = b.n > 0; (m.geometry as THREE.InstancedBufferGeometry).instanceCount = b.n; } if (b.n) for (const a of b.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * 4); a.needsUpdate = true; } } this.beams.count = this.bn; this.beams.visible = G.uLamp.value > 0.02 && this.bn > 0; this.beams.instanceMatrix.needsUpdate = true; }
  private uni(w: number) { return { uMC: { value: this.mc }, uMP: { value: this.mp }, uCar: { value: this.tex }, uWh: { value: w } }; }
  private depth(w: number) { const u = this.uni(w), m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + RIDE).replace('#include <begin_vertex>', 'vec3 transformed=ry(own(position/6000.),iA.w)+iA.xyz;').replace('#include <project_vertex>', 'vec4 mvPosition=viewMatrix*vec4(transformed,1.); gl_Position=projectionMatrix*mvPosition;'); }; m.customProgramCacheKey = () => 'carDepth'; return m; }
  private opaque(w: number) {
    return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, fog: false }), { key: 'carO', uniforms: this.uni(w) as any, vPars: VERT, vNormal: VN, vMain: 'transformed=gp;', vPrev: VP, reactive: '0.',
      fPars: `varying vec2 vUvC; varying vec3 vL; varying float vAo; flat varying vec4 vMc,vMp,vTn,vSt; uniform sampler2D uCar; uniform float uWh; ${WEATHER}`,
      fGlobal: 'float gCoat=0.;',
      fColor: /* glsl */ `vec3 alb=vMc.rgb; float ro=vMc.a,me=vMp.x; int md=int(vMp.y+.5); float dC=length(cameraPosition-vWP),near=1.-smoothstep(2.,7.,dC); aoK=vAo;
        if(md==1){ alb=vTn.rgb; me=vSt.w; ro=mix(.30,.36,me); gCoat=1.; float d=smoothstep(.62,.18,vL.y)*(.35+.65*vn(vL.xy*vec2(2.3,5.)+vL.z)); alb=mix(alb,vec3(.16,.15,.135),d*.28); ro+=d*.22; gCoat=1.-d*.55; if(me>.2&&near>.01){ float fl=h21(floor(vL.xz*900.+vL.y*700.)); alb*=1.+(fl-.5)*.22*near; } }
        else if(md==2){ vec3 q=vL*420.; float e=fwidth(q.x)+fwidth(q.y)+fwidth(q.z); alb*=1.+(vn(q.xy+q.z)-.5)*.35*(1.-smoothstep(.3,1.2,e)); }
        else if(md==3){ float a=atan(vL.y,vL.x),r=length(vL.xy); alb*=.85+.3*vn(vec2(a*9.,r*60.)); if(near>.01&&abs(vL.z)<.075){ float t=smoothstep(.35,.5,abs(fract(a*14.+sign(vL.z)*vL.z*14.)-.5)); aoK*=1.-.5*t*near; } alb=mix(alb,vec3(.13,.12,.11),.35*vn(vec2(a*3.,r*20.))); }
        else if(md==4){ if(texture(uCar,vUvC,uLodB-.5).a<.5)discard; }
        else if(md==10){ vec4 t=texture(uCar,vUvC,uLodB-.5); if(t.a<.5)discard; alb=t.rgb; }
        else if(md==14){ float c=vSt.z; vec4 t=texture(uCar,vUvC+vec2(mod(c,4.)*.25,floor(c*.25)*.125),uLodB-.5); alb=t.rgb*.92; emi=alb*uLamp*.10; }
        else if(md==5)emi=vec3(1.,.965,.9)*(.12+11.*uLamp)*(.35+.65*pow(max(0.,dot(Nw,Vw)),1.5));
        else if(md==6)emi=vec3(.93,.97,1.)*(1.5+3.2*uLamp);
        else if(md==7){ float b=step(.5,fract(uTime*1.35))*vSt.y; emi=vec3(1.,.36,.02)*b*6.; }
        else if(md==8)emi=vec3(1.,.018,.012)*(.05+2.1*uLamp+3.*vSt.x);
        else if(md==9)emi=vec3(1.,.02,.015)*(.03+.25*uLamp+7.*vSt.x);
        else if(md==11){ vec3 t=texture(uCar,vUvC,uLodB-.5).rgb; alb=t*.1; emi=t*(.55+.5*uLamp); }
        else if(md==12){ vec3 t=texture(uCar,vUvC,uLodB-.5).rgb; alb=vec3(.02); emi=t*(1.6+.9*uLamp); }
        else if(md==13){ alb=texture(uCar,vUvC,uLodB-.5).rgb; emi=alb*(.06+1.5*uLamp); }
        else if(md==15)emi=alb*(.05+1.3*uLamp);
        else if(md==16)emi=vec3(1.,.96,.88)*(.3+2.2*uLamp);
        if(uPass<.5){ if(uWet>.05&&near>.01&&(md==1||md==0)&&uWh<.5&&vMc.a<.5){ vec3 aw=abs(Nw); vec2 q=(aw.y>.6?vL.xz:aw.x>aw.z?vL.zy:vL.xy)*95.; vec2 i=floor(q),f=fract(q)-.5-(h22(i)-.5)*.5; float s=.13+.2*h21(i+7.),d=length(f); float k=step(d,s)*step(.38,h21(i))*uWet*near; Nw=normalize(Nw+vec3(f.x,0.,f.y)/s*.55*k); ro=mix(ro,.05,k); } weather(alb,ro,Nw,vWP,md==1||md==0?.55:.25); }
        diffuseColor.rgb=alb; roughnessFactor=ro; metalnessFactor=me;`,
      fEnd: /* glsl */ `if(gCoat>.01){ float F=.045+.955*pow(1.-max(dot(Nw,Vw),0.),5.); vec3 c=vec3(0.);
#ifdef USE_ENVMAP
 c=getIBLRadiance(geometryViewDir,geometryNormal,.03);
#endif
 float hor=smoothstep(-.35,.15,reflect(-Vw,Nw).y); c*=mix(.25,1.,hor); outgoingLight=mix(outgoingLight,c,clamp(F*gCoat*(.35+.65*vAo),0.,1.)); }` });
  }
  private glass() {
    const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }), { key: 'carT', uniforms: this.uni(0) as any, vPars: VERT, vNormal: VN, vMain: 'transformed=gp;', vPrev: VP, reactive: '.1', fPars: 'varying vec2 vUvC; varying vec3 vL; varying float vAo; flat varying vec4 vMc,vMp,vTn,vSt; uniform sampler2D uCar;', fGlobal: 'float gA=1.;',
      fColor: /* glsl */ `if(!gl_FrontFacing)Nw=-Nw; int md=int(vMp.y+.5); float bk=1.-smoothstep(vTn.w-.02,vTn.w+.02,vL.x); gA=md==1?mix(.30,.80,bk):md==2?.16:md==3?.05:.52; float near=1.-smoothstep(1.5,5.,length(cameraPosition-vWP));
        if(uRain>.05&&near>.01&&md<3&&gl_FrontFacing){ vec2 q=(abs(Nw.x)>abs(Nw.z)?vL.zy:vL.xy)*70.; vec2 i=floor(q),f=fract(q)-.5-(h22(i)-.5)*.5; float s=.14+.2*h21(i+3.),d=length(f),k=step(d,s)*step(.35,h21(i))*near; Nw=normalize(Nw+vec3(f.x,f.y,f.x)/s*.6*k); gA=min(1.,gA+.10*k); }
        diffuseColor=vec4(vMc.rgb,1.); roughnessFactor=vMc.a; metalnessFactor=0.;`,
      fEnd: /* glsl */ `{ float F=.04+.96*pow(1.-max(dot(Nw,Vw),0.),5.); vec3 c=vec3(0.);
#ifdef USE_ENVMAP
 c=getIBLRadiance(geometryViewDir,geometryNormal,.02)*mix(.3,1.,smoothstep(-.3,.15,reflect(-Vw,Nw).y));
#endif
 vec3 body=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse; if(!gl_FrontFacing)c*=.15; gA=mix(gA,1.,F*.9); outgoingLight=body*gA+c*F*1.15+reflectedLight.directSpecular; diffuseColor.a=gA; }` });
    m.forceSinglePass = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation; return m;
  }
}
