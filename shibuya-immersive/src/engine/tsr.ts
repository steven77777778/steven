import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Temporal super resolution.
 *
 * Same inputs and same goal as DLSS / FSR 2: the scene is rendered below output resolution with a sub-pixel camera
 * jitter, and the samples of many frames are reprojected with motion vectors into an output-resolution image.
 * The reconstruction here is analytic and runs in WebGL 2. It is NOT NVIDIA DLSS: that needs the NGX runtime and a
 * native D3D / Vulkan device, neither of which a web page can reach. */
export type Upscale = 'off' | 'native' | 'quality' | 'balanced' | 'performance';
export const SCALE: Record<Upscale, number> = { off: 1, native: 1, quality: 0.667, balanced: 0.58, performance: 0.5 };

/** GLSL: resolved image -> exposed linear HDR */
export const RESOLVED = 'vec3 resolved(vec3 c){c=clamp(c,0.,.9985);return c/(1.-max(c.r,max(c.g,c.b)));}';
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class TemporalResolve {
  jitter = new THREE.Vector2(); frame = 0; reset = true; /** last frame's depth is unusable (render scale just changed) */ fresh = true; private q = new FullScreenQuad();
  /** closest-surface motion, linear depth and reactive mask, at input resolution. Two copies: this frame and the last one. */
  dil: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; hist: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; private saved = new THREE.Matrix4(); private savedInv = new THREE.Matrix4(); private jittered = false; /** photo export: more distinct sub-pixel positions */ dense = false;
  private mDil = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS, uniforms: { tD: { value: null }, tM: { value: null }, uNF: { value: new THREE.Vector2() } }, fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform highp sampler2D tD,tM; uniform vec2 uNF;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy),mx=textureSize(tD,0)-1,b=p; float z=2.,re=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=clamp(p+ivec2(x,y),ivec2(0),mx); float d=texelFetch(tD,q,0).r; if(d<z){z=d;b=q;} re=max(re,texelFetch(tM,q,0).z*(x==0&&y==0?1.:.7)); }
      float lz=2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x)); gl_FragColor=vec4(texelFetch(tM,b,0).xy,lz,clamp(re,0.,1.)); }` });
  mRes = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS, defines: { DIS0: '.35', DIS1: '1.1', G_MOV: '1.15', G_CALM: '1.8', TOL0: '.015', TOL1: '.5', TOL2: '.5', TMAX: '.85', N_CALM: '16.', N_MOV: '5.', N_CLIP: '2.' }, uniforms: { tC: { value: null }, tM: { value: null }, tPM: { value: null }, tH: { value: null }, uIn: { value: new THREE.Vector2() }, uOut: { value: new THREE.Vector2() }, uJ: { value: new THREE.Vector2() }, uExp: { value: 1 }, uReset: { value: 1 }, uP: { value: new THREE.Vector2() }, uPrev: { value: new THREE.Matrix4() }, uStill: { value: 0 }, uFresh: { value: 0 } }, fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform highp sampler2D tC,tM,tPM,tH; uniform vec2 uIn,uOut,uJ,uP; uniform float uExp,uReset,uStill,uFresh; uniform mat4 uPrev;
    // Reversible tone curve: keeps neon and LED highlights from dominating the average. The history stays in this space, so
    // resampling it does not let bright windows bleed outwards; read it back with RESOLVED.
    vec3 tm(vec3 c){c=clamp(c,0.,400.)*uExp;return c/(1.+max(c.r,max(c.g,c.b)));}
    vec3 enc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));} vec3 dec(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
    vec4 bicubic(vec2 u){ vec2 p=u*uOut,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f); vec2 w12=w1+w2,o=w2/w12; vec2 a=(c-1.)/uOut,b=(c+o)/uOut,d=(c+2.)/uOut;
      vec4 s=texture(tH,vec2(b.x,a.y))*w12.x*w0.y+texture(tH,vec2(a.x,b.y))*w0.x*w12.y+texture(tH,b)*w12.x*w12.y+texture(tH,vec2(d.x,b.y))*w3.x*w12.y+texture(tH,vec2(b.x,d.y))*w12.x*w3.y; float k=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return max(s/k,0.); }
    void main(){
      vec2 pIn=vUv*uIn,ct=round(pIn-.5-uJ); ivec2 mx=ivec2(uIn)-1; vec4 M=texelFetch(tM,clamp(ivec2(ct),ivec2(0),mx),0); M.w*=1.-uStill;
      vec2 hu=vUv-M.xy; float n=uReset<.5&&all(greaterThan(hu,vec2(0.)))&&all(lessThan(hu,vec2(1.)))?texture(tH,hu).a:0.,dm=0.;
      // Where was this surface one frame ago, and did something stand in front of it then? Only counts if that occluder has
      // really moved off this pixel: a cable thinner than a pixel is missed by some jitter offsets without going anywhere.
      if(n>0.&&uFresh<.5&&M.z<400.){ vec3 vp=vec3((vUv*2.-1.)*uP*M.z,-M.z); float was=dot(vec4(uPrev[0][3],uPrev[1][3],uPrev[2][3],uPrev[3][3]),vec4(vp,1.)); vec4 P=texelFetch(tPM,clamp(ivec2(hu*uIn),ivec2(0),mx),0); dm=length((P.xy-M.xy)*uIn); n*=1.-step(P.z,was*.95-.12)*smoothstep(DIS0,DIS1,dm); }
      vec2 ks=n<.75?vec2(1.):min(uOut/uIn,1.99);
      vec3 sum=vec3(0.),m1=vec3(0.),m2=vec3(0.),mn=vec3(9.),mxc=vec3(-9.),mid=vec3(0.); float sw=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 t=ct+vec2(x,y); vec3 c=enc(tm(texelFetch(tC,clamp(ivec2(t),ivec2(0),mx),0).rgb)); vec2 d=(pIn-(t+.5+uJ))*ks; float r=min(dot(d,d),4.); float a=1.-r*.25; float w=(1.-r)*a*a*a; sum+=c*w; sw+=w; m1+=c; m2+=c*c; mn=min(mn,c); mxc=max(mxc,c); if(x==0&&y==0)mid=c; }
      if(n<.05){gl_FragColor=vec4(dec(sw>.05?clamp(sum/sw,mn,mxc):mid),clamp(sw,.3,1.));return;}
      vec3 h=enc(min(bicubic(hu).rgb,.9985)); float px=length(M.xy*uOut),mv=clamp(px/24.,0.,1.),calm=(1.-smoothstep(.05,1.5,px))*(1.-M.w);
      vec3 mu=m1/9.,sg=sqrt(max(m2/9.-mu*mu,0.)); float g=mix(mix(G_MOV,.85,mv),G_CALM,calm); vec3 lo=max(mu-sg*g,mn-sg*(.1+.5*calm)),hi=min(mu+sg*g,mxc+sg*(.1+.5*calm));
      vec3 cen=(lo+hi)*.5,ext=max((hi-lo)*.5,1e-4),v=h-cen; float k=max(abs(v.x)/ext.x,max(abs(v.y)/ext.y,abs(v.z)/ext.z)); vec3 hc=k>1.?cen+v/k:h;
      // The 3x3 box cannot represent anything thinner than a pixel (cables, railings, lettering). On surfaces that hold still,
      // clip only when the local average really changed, i.e. a light switched, a screen cut or a reflection went by.
      float trust=uStill; if(uStill<.5&&calm>.01){ vec2 e=vec2(1.,-1.)/uIn; vec3 a=texture(tH,hu+e.xx).rgb,b=texture(tH,hu+e.xy).rgb,c=texture(tH,hu+e.yx).rgb,d=texture(tH,hu+e.yy).rgb; vec3 ha=enc(a),hb=enc(b),hcc=enc(c),hd=enc(d),hm=(ha+hb+hcc+hd)*.17+h*.32,hx=max(max(ha,hb),max(max(hcc,hd),h)),hn=min(min(ha,hb),min(min(hcc,hd),h));
        vec3 q=abs(mu-hm)/(TOL0+TOL1*(hx-hn)+TOL2*sg); trust=TMAX*calm*(1.-smoothstep(.08,.5,dm))*(1.-smoothstep(.6,1.2,max(q.x,max(q.y,q.z)*.8))); }
      hc=mix(hc,h,trust);
      float lim=uStill>.5?96.:mix(mix(N_CALM,N_MOV,smoothstep(0.,.12,mv)),1.1,M.w); n=min(n,lim); if(k>1.&&uStill<.5)n=mix(n,min(n,N_CLIP),clamp((k-1.)*.4,0.,1.)*(1.-trust));
      // linear accumulation: a pixel that no sample hit this frame simply keeps its history
      vec3 o=(hc*n+sum)/max(n+sw,.25); o=clamp(o,min(mn,hc),max(mxc,hc)); gl_FragColor=vec4(clamp(dec(o),0.,.9985),n+max(sw,0.)); }` });
  constructor(private r: THREE.WebGLRenderer) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; const near = { ...o, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, lin = { ...o, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.dil = [new THREE.WebGLRenderTarget(2, 2, near), new THREE.WebGLRenderTarget(2, 2, near)]; this.hist = [new THREE.WebGLRenderTarget(2, 2, lin), new THREE.WebGLRenderTarget(2, 2, lin)];
  }
  get motion() { return this.dil[0].texture; } get lastMotion() { return this.dil[1].texture; }
  /** the accumulated image survives a change of render scale, only an output resize clears it */
  size(iw: number, ih: number, ow: number, oh: number) { if (this.hist[0].width !== ow || this.hist[0].height !== oh) { this.hist.forEach((t) => t.setSize(ow, oh)); this.reset = true; } if (this.dil[0].width !== iw || this.dil[0].height !== ih) { this.dil.forEach((t) => t.setSize(iw, ih)); this.fresh = true; } }
  apply(cam: THREE.PerspectiveCamera, iw: number, ih: number) {
    const ph = this.dense ? 32 : Math.min(64, Math.round(8 * (this.hist[0].width / iw) ** 2)), i = (this.frame % ph) + 1; this.jitter.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5); this.saved.copy(cam.projectionMatrix); this.savedInv.copy(cam.projectionMatrixInverse);
    cam.projectionMatrix.elements[8] += (2 * this.jitter.x) / iw; cam.projectionMatrix.elements[9] += (2 * this.jitter.y) / ih; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); this.jittered = true;
  }
  restore(cam: THREE.PerspectiveCamera) { if (!this.jittered) return; cam.projectionMatrix.copy(this.saved); cam.projectionMatrixInverse.copy(this.savedInv); this.jittered = false; }
  /** run `fn` with the un-jittered projection (cascade fitting must not wobble with the sub-pixel offset) */
  steady<T>(cam: THREE.PerspectiveCamera, fn: () => T): T { if (!this.jittered) return fn(); const a = cam.projectionMatrixInverse.clone(); cam.projectionMatrixInverse.copy(this.savedInv); try { return fn(); } finally { cam.projectionMatrixInverse.copy(a); } }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) { this.q.material = m; this.r.setRenderTarget(t); this.q.render(this.r); }
  dilate(cam: THREE.PerspectiveCamera, depth: THREE.Texture, motion: THREE.Texture) { this.dil.reverse(); const u = this.mDil.uniforms; u.tD.value = depth; u.tM.value = motion; u.uNF.value.set(cam.near, cam.far); this.pass(this.mDil, this.dil[0]); }
  /** still: the world is paused (photo export), so nothing may be rejected and every jittered frame is averaged */
  resolve(cam: THREE.PerspectiveCamera, color: THREE.Texture, exposure: number, prevFromView: THREE.Matrix4, still: boolean): THREE.WebGLRenderTarget {
    this.hist.reverse(); const u = this.mRes.uniforms, a = this.dil[0], b = this.hist[0]; u.tC.value = color; u.tM.value = a.texture; u.tPM.value = this.dil[1].texture; u.tH.value = this.hist[1].texture; u.uIn.value.set(a.width, a.height); u.uOut.value.set(b.width, b.height); u.uJ.value.copy(this.jitter); u.uExp.value = exposure; u.uReset.value = this.reset ? 1 : 0; const e = cam.projectionMatrix.elements; u.uP.value.set(1 / e[0], 1 / e[5]); u.uPrev.value.copy(prevFromView); u.uStill.value = still ? 1 : 0; u.uFresh.value = this.fresh ? 1 : 0;
    this.pass(this.mRes, b); this.reset = this.fresh = false; this.frame++; return b;
  }
  dispose() { this.dil.forEach((t) => t.dispose()); this.hist.forEach((t) => t.dispose()); this.mDil.dispose(); this.mRes.dispose(); this.q.dispose(); }
}
