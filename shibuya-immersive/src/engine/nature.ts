import * as THREE from 'three';
import { patch, WEATHER, uLeaf, uLeaf2, uWind, uTimeV } from './shaders';
import { loadPak, dropPak } from './pak';
/* Street trees and planting. Trunks and limbs come from scanned trees; every leaf is its own small curved surface with a position, a
 * direction and the light it receives through the crown (tools/nature). Records are shuffled, so any first part of the list is an even
 * thinning: distance simply draws fewer, larger leaves without a visible switch. */
interface Tree { o: THREE.Object3D; leaf: THREE.InstancedBufferGeometry; par: THREE.InstancedBufferAttribute; wood: THREE.Mesh; geo: THREE.BufferGeometry[]; n: number; c: THREE.Vector3; s: number }
interface Bed { g: THREE.InstancedBufferGeometry; par: THREE.InstancedBufferAttribute; n: number; c: THREE.Vector3; r: number }
/* iT: leaf size factor, seed of the plant, blossoms possible, evergreen */
const LV = /* glsl */ `attribute vec3 iP,iN,iX; attribute vec4 iS; attribute vec4 iT; varying vec4 vLf; varying vec3 vLu; uniform vec4 uLeaf; uniform float uWind,uTimeV; float lh(float n){return fract(sin(n*12.9898)*43758.5453);}`;
const LN = /* glsl */ `float sd=fract(iS.w/255.+iT.y); vec3 lN=normalize(iN),lX=normalize(iX-lN*dot(iX,lN)),lB=cross(lN,lX); float ty=position.y; vec2 lsz=iS.xy/400.*iT.x*(.8+.4*lh(sd+3.)); float bend=(.25+.5*lh(sd+7.)); objectNormal=normalize(lN+lX*(ty-.45)*bend*1.6+lB*sign(position.x)*.28*step(.01,abs(position.x)));`;
const LM = /* glsl */ `transformed=iP/2500.+lX*(ty-.5)*lsz.x+lB*position.x*lsz.y-lN*(ty-.4)*(ty-.4)*lsz.x*bend; { vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz; float gust=.6+.4*sin(uTimeV*.6+wp.x*.13+wp.z*.09), h=clamp(wp.y*.12,.1,1.); transformed+=uWind*gust*h*(vec3(sin(uTimeV*1.5+wp.x*.6+wp.z*.4),.3*sin(uTimeV*2.1+wp.z),cos(uTimeV*1.2+wp.z*.5))*.05+lN*sin(uTimeV*(5.+4.*sd)+sd*60.)*.014); transformed=mix(iP/2500.,transformed,step(fract(sd*7.31),max(uLeaf.w,iT.w))); } vLf=vec4(sd,iS.z/255.,iT.z,iT.w); vLu=vec3(position.x*2.,ty,iT.y);`;
/** half-angle leaf outline: five points per side would be invisible, three are enough for a pointed oval */
function leafShape() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.42, 0.3, 0, 0, 0.36, 0, 0.42, 0.3, 0, -0.36, 0.66, 0, 0.36, 0.66, 0, 0, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 5, 2, 6, 4, 2, 5, 6]); return g; }
export class Nature {
  group = new THREE.Group(); tris = 0; private trees: Tree[] = []; private beds: Bed[] = []; private shape = leafShape(); private leafMat!: THREE.Material; private leafDepth!: THREE.Material; private tex: THREE.Texture[] = [];
  /** trees: x, y, z, yaw in degrees, scale, kind. beds: x, y, z, yaw, half length, half depth (0 = round), height */
  async load(trees: number[][], beds: number[][], aniso: number) {
    const p = await loadPak('nature'), T = p.meta.trees as { n: number; h: number }[]; this.leafMat = this.leaves(); this.leafDepth = this.depth();
    for (let k = 0; k < T.length; k++) {
      const [lp, ln, la, ls] = await Promise.all(['p', 'n', 'a', 's'].map((q) => p.arr(`l${k}.${q}`))); const at = { iP: new THREE.InstancedBufferAttribute(lp, 3), iN: new THREE.InstancedBufferAttribute(ln, 3, true), iX: new THREE.InstancedBufferAttribute(la, 3, true), iS: new THREE.InstancedBufferAttribute(ls, 4) };
      const wood: THREE.BufferGeometry[] = []; for (let l = 0; l < 2; l++) { const [wp, wn, wo, wi] = await Promise.all(['p', 'n', 'o', 'i'].map((q) => p.arr(`w${k}${l}.${q}`))); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(wp, 3)); g.setAttribute('normal', new THREE.BufferAttribute(wn, 4, true)); g.setAttribute('aO', new THREE.BufferAttribute(wo, 1, true)); g.setIndex(new THREE.BufferAttribute(wi, 1)); g.computeBoundingSphere(); wood.push(g); }
      const mk = async (key: string, srgb: boolean) => { const t = new THREE.Texture(await p.bitmap(key)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; this.tex.push(t); return t; }; const wm = this.bark(await mk('bc' + k, true), await mk('bn' + k, false), k);
      trees.forEach((q, i) => { if ((q[5] | 0) !== k) return; const o = new THREE.Group(); o.position.set(q[0], q[1], q[2]); o.rotation.y = (-q[3] * Math.PI) / 180; o.scale.setScalar(q[4]); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.shape.attributes.position); g.setIndex(this.shape.index); for (const [n, a] of Object.entries(at)) g.setAttribute(n, a); const par = new THREE.InstancedBufferAttribute(new Float32Array([1, (i * 0.618) % 1, k ? 0 : 1, 0]), 4, false, 1 << 20); par.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', par); g.instanceCount = T[k].n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, T[k].h * 0.6, 0), T[k].h * 0.75);
        const l = new THREE.Mesh(g, this.leafMat); l.customDepthMaterial = this.leafDepth; const w = new THREE.Mesh(wood[0], wm); w.scale.setScalar(1 / 2500); for (const m of [l, w]) { m.castShadow = m.receiveShadow = true; m.layers.enable(1); o.add(m); } this.group.add(o); o.updateMatrixWorld(true); this.trees.push({ o, leaf: g, par, wood: w, geo: wood, n: T[k].n, c: new THREE.Vector3(q[0], q[1] + T[k].h * 0.55 * q[4], q[2]), s: q[4] }); });
    }
    dropPak('nature'); this.plant(beds); return this;
  }
  /** clipped evergreen planting for planters, merged per block of streets */
  private plant(beds: number[][]) {
    const cells = new Map<string, number[][]>(); for (const b of beds) { const k = Math.floor(b[0] / 36) + '_' + Math.floor(b[2] / 36); (cells.get(k) ?? cells.set(k, []).get(k)!).push(b); } let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const L of cells.values()) { const P: number[] = [], N: number[] = [], X: number[] = [], Z: number[] = []; const c = L.reduce((a, b) => a.add(new THREE.Vector3(b[0], b[1], b[2])), new THREE.Vector3()).divideScalar(L.length); let R = 0;
      for (const [x, y, z, yaw, hx, hz, h] of L) { const area = hz ? hx * hz * 4 + (hx + hz) * 4 * h : Math.PI * hx * hx + 2 * Math.PI * hx * h, n = Math.round(area * 620), a = (-yaw * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), sd = r() * 9; R = Math.max(R, Math.hypot(x - c.x, z - c.z) + hx + 0.5);
        for (let i = 0; i < n; i++) { let u: number, w: number, v = r(), nx = 0, ny = 1, nz = 0; if (hz) { u = (r() * 2 - 1) * hx; w = (r() * 2 - 1) * hz; const ex = Math.abs(u) / hx, ez = Math.abs(w) / hz; if (r() < 0.45) { if (r() < hx / (hx + hz)) { w = Math.sign(w) * hz * (0.94 + 0.1 * r()); nz = Math.sign(w); } else { u = Math.sign(u) * hx * (0.94 + 0.1 * r()); nx = Math.sign(u); } ny = 0.35; } else v = 1 - 0.18 * r() - 0.16 * Math.max(ex ** 4, ez ** 4); } else { const q = Math.sqrt(r()), t = r() * 6.283; u = Math.cos(t) * q * hx; w = Math.sin(t) * q * hx; v = (1 - 0.55 * q * q) * (1 - 0.2 * r()); nx = Math.cos(t) * q; nz = Math.sin(t) * q; }
          const bump = 1 + 0.16 * Math.sin(u * 7 + sd) * Math.sin(w * 8 + sd * 2) + 0.08 * Math.sin(u * 17 + w * 13); const lx = u * ca + w * sa, lz = -u * sa + w * ca; const jx = nx + (r() - 0.5) * 1.3, jy = ny + (r() - 0.5) * 0.9, jz = nz + (r() - 0.5) * 1.3, jl = Math.hypot(jx, jy, jz) || 1; const t = r() * 6.283; P.push(x + lx - c.x, y + v * h * bump - c.y, z + lz - c.z); N.push((jx * ca + jz * sa) / jl, jy / jl, (-jx * sa + jz * ca) / jl); X.push(Math.cos(t), 0.5 * r(), Math.sin(t)); Z.push((0.045 + 0.03 * r()) * 400, (0.024 + 0.012 * r()) * 400, 255 * Math.min(1, 0.25 + 0.75 * v), r() * 255); } }
      const n = P.length / 3, ord = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [ord[i], ord[j]] = [ord[j], ord[i]]; } const pick = (a: number[], w: number, T: any, k = 1) => { const o = new T(n * w); ord.forEach((q, i) => { for (let e = 0; e < w; e++) o[i * w + e] = a[q * w + e] * k; }); return o; };
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.shape.attributes.position); g.setIndex(this.shape.index); g.setAttribute('iP', new THREE.InstancedBufferAttribute(pick(P, 3, Float32Array, 2500), 3)); g.setAttribute('iN', new THREE.InstancedBufferAttribute(pick(N, 3, Int8Array, 127), 3, true)); g.setAttribute('iX', new THREE.InstancedBufferAttribute(pick(X, 3, Int8Array, 127), 3, true)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(pick(Z, 4, Uint8Array), 4)); const par = new THREE.InstancedBufferAttribute(new Float32Array([1, r(), 0, 1]), 4, false, 1 << 20); g.setAttribute('iT', par); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R + 0.8);
      const m = new THREE.Mesh(g, this.leafMat); m.customDepthMaterial = this.leafDepth; m.castShadow = m.receiveShadow = true; m.layers.enable(1); m.position.copy(c); m.updateMatrixWorld(true); this.group.add(m); this.beds.push({ g, par, n, c, r: R }); }
  }
  update(cam: THREE.PerspectiveCamera, full: number) {
    const z = Math.tan((cam.fov * Math.PI) / 360) / 0.6; this.tris = 0; const set = (g: THREE.InstancedBufferGeometry, par: THREE.InstancedBufferAttribute, n: number, d: number, near: number) => { const f = Math.min(1, Math.max(0.045, Math.pow(near / Math.max(d, 1), 1.35))), k = Math.max(1, Math.round(n * f)); g.instanceCount = k; const s = Math.pow(n / k, 0.46); if (Math.abs(par.array[0] - s) > 0.004) { par.array[0] = s; par.needsUpdate = true; } this.tris += k * 6; };
    for (const t of this.trees) { const d = (t.c.distanceTo(cam.position) * z) / t.s; set(t.leaf, t.par, t.n, d - 4, 15 * full); t.wood.geometry = t.geo[d < 26 * full ? 0 : 1]; }
    for (const b of this.beds) set(b.g, b.par, b.n, Math.max(0, b.c.distanceTo(cam.position) - b.r) * z, 9 * full);
  }
  private leaves() {
    return patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, metalness: 0 }), {
      key: 'leaves', reactive: '.12', uniforms: { uLeaf, uLeaf2, uWind, uTimeV }, vPars: LV, vNormal: LN, vMain: LM, fPars: 'varying vec4 vLf; varying vec3 vLu; uniform vec4 uLeaf,uLeaf2;',
      fColor: /* glsl */ `if(!gl_FrontFacing)Nw=-Nw; float sd=vLf.x,mid=abs(vLu.x),bl=step(h11(sd*13.7),uLeaf2.w*vLf.z);
        vec3 g=mix(uLeaf.rgb,uLeaf2.rgb,smoothstep(.3,.95,h11(sd*5.1)*.75+h11(vLu.z*7.7)*.25))*(.62+.6*h11(sd*31.)); if(vLf.w>.5)g=vec3(.045,.105,.028)*(.6+.9*h11(sd*31.));
        g*=1.+.35*smoothstep(.12,.0,mid)-.12*smoothstep(.2,.9,mid); vec3 pk=mix(vec3(.86,.62,.68),vec3(.93,.8,.82),h11(sd*3.3))*(.8+.25*vLu.y); diffuseColor=vec4(mix(g,pk,bl),1.);
        roughnessFactor=mix(gl_FrontFacing?.42:.7,.75,bl); roughnessFactor=mix(roughnessFactor,.22,uWet*.7*step(0.,Nw.y));
        /* light that enters the far side leaves this one tinted: turn the surface to the sun and filter it */
        if(dot(Nw,uSunDir)<0.){ Nw=normalize(Nw-2.*dot(Nw,uSunDir)*uSunDir); diffuseColor.rgb*=mix(vec3(1.5,1.35,.5),vec3(1.,.9,.95),bl)*.62; roughnessFactor=.8; }
        float up=clamp(Nw.y*.5+.5,0.,1.); aoK=mix(.16,1.,vLf.y)*(.7+.3*up); if(uSnow>.05)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.88,.93),uSnow*.75*smoothstep(.3,.8,up)*vLf.y);`,
    });
  }
  private depth() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uLeaf, uWind, uTimeV }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + LV).replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 objectNormal=vec3(0.,0.,1.);\n${LN}\n${LM}`); }; m.customProgramCacheKey = () => 'leavesDepth'; return m; }
  private bark(c: THREE.Texture, n: THREE.Texture, k: number) {
    return patch(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }), {
      key: 'bark', uniforms: { uBc: { value: c }, uBn: { value: n }, uBk: { value: k ? 1.25 : 0.62 } }, vPars: 'attribute float aO; varying vec3 vOp; varying float vOc;', vMain: 'vOp=position/2500.; vOc=aO;', fPars: 'varying vec3 vOp; varying float vOc; uniform sampler2D uBc,uBn; uniform float uBk;',
      fColor: /* glsl */ `vec3 on=normalize(cross(dFdx(vOp),dFdy(vOp))+1e-9); vec2 w=abs(on.xz)+.02; w=w*w*w; w/=w.x+w.y; float sc=1.35; vec2 ua=vec2(vOp.z,-vOp.y)*sc,ub=vec2(vOp.x,-vOp.y)*sc; vec3 c=texture(uBc,ua,uLodB).rgb*w.x+texture(uBc,ub,uLodB).rgb*w.y, t=texture(uBn,ua,uLodB).rgb*w.x+texture(uBn,ub,uLodB).rgb*w.y;
        vec3 T=normalize(cross(vec3(0.,1.,0.),Nw)+1e-5),B=cross(Nw,T); vec2 q=(t.xy*2.-1.)*1.1; Nw=normalize(Nw+T*q.x+B*q.y); float moss=smoothstep(.45,.8,vn(vWP.xz*2.+vWP.y*.7))*smoothstep(3.,.4,vOp.y)*.35; diffuseColor=vec4(mix(c*uBk,vec3(.07,.09,.035),moss),1.); roughnessFactor=t.b; aoK=mix(.25,1.,vOc); weather(diffuseColor.rgb,roughnessFactor,Nw,vWP,.8);`,
      fGlobal: WEATHER,
    });
  }
  dispose() { for (const t of this.tex) t.dispose(); this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
}
