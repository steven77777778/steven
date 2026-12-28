import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { G } from './shaders';

/** Light scattered by the air itself. By day the march reads the sun cascades (shafts between buildings, under trees),
 * after dark it reads the baked neon / street-lamp irradiance volume, so signs glow into rain and haze.
 * Half resolution with a per-frame offset; the temporal resolve integrates the noise. */
export class Volumetrics {
  target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); strength = 1; private q = new FullScreenQuad();
  private m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', defines: { STEPS: 18 }, uniforms: { uVolB: G.uVolB, uVolC: G.uVolC, uVolMin: G.uVolMin, uVolSize: G.uVolSize, uVolMax: G.uVolMax, uNight: G.uNight, uSunDir: G.uSunDir, uFogDen: G.uFogDen, uRain: G.uRain, uSnow: G.uSnow, uTime: G.uTime, uJit: G.uJit, uSkyHor: G.uSkyHor, tD: { value: null }, tS: { value: null }, uSM: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uSC: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uSun: { value: new THREE.Vector3() }, uSunOn: { value: 0 }, uPI: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uK: { value: 1 } }, fragmentShader: /* glsl */ `
    precision highp sampler3D; varying vec2 vUv; uniform highp sampler2D tD,tS; uniform sampler3D uVolB,uVolC; uniform vec2 uVolMin,uVolSize; uniform float uVolMax,uNight,uFogDen,uRain,uSnow,uTime,uJit,uSunOn,uK; uniform vec3 uSunDir,uSun,uSkyHor; uniform mat4 uSM[2],uPI,uCW; uniform vec4 uSC[2];
    float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float hg(float mu,float g){return .0796*(1.-g*g)/pow(max(1.+g*g-2.*g*mu,1e-3),1.5);}
    float sunAt(vec3 p,float z){ int i=z<uSC[0].y?0:1; if(z>uSC[1].y)return 1.; vec4 c=uSM[i]*vec4(p,1.); c.xyz/=c.w; if(any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.)))||c.z>1.)return 1.; return step(c.z-.0006,textureLod(tS,c.xy,0.).r); }
    void main(){
      ivec2 ds=textureSize(tD,0),dt0=clamp(ivec2(floor(vUv*vec2(ds)+.25)),ivec2(0),ds-1); float z=texelFetch(tD,dt0,0).r; vec4 v=uPI*vec4((vec2(dt0)+.5)/vec2(ds)*2.-1.,z*2.-1.,1.); v.xyz/=v.w; vec3 o=uCW[3].xyz,w=(uCW*vec4(v.xyz,1.)).xyz-o; float len=length(w); vec3 d=w/max(len,1e-3); float cz=-normalize(v.xyz).z; float L=min(len,uNight>.5?72.:110.);
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uJit,vec2(.06711056,.00583715)))); float mu=dot(d,uSunDir);
      float base=uFogDen*(1.+1.4*uRain+.8*uSnow); vec3 acc=vec3(0.); float T=1.,pt=0.; vec3 sun=uSun*(hg(mu,.72)*.75+hg(mu,.15)*.35);
      for(int i=0;i<STEPS;i++){ float f=(float(i)+j)/float(STEPS); float t=L*f*sqrt(f),dt=t-pt; pt=t; vec3 p=o+d*t;
        float den=base*exp(-max(p.y,0.)*.035)*(.55+.9*vn3(p*.17+vec3(uTime*.11,-uTime*.03,uTime*.07))); vec3 Li=vec3(0.);
        if(uNight>.02){ vec3 u=vec3((p.x-uVolMin.x)/uVolSize.x,pow(clamp((p.y-.5)/62.,.0001,1.),.5263),(p.z-uVolMin.y)/uVolSize.y); vec2 e=min(u.xz,1.-u.xz); float k=smoothstep(-.02,.03,min(e.x,e.y)); vec3 b=textureLod(uVolB,u,0.).rgb,c=(textureLod(uVolC,u,0.).xyz-.5)*2.; b=b*b*uVolMax; Li+=b*k*uNight*max(.12,1.+1.9*dot(c,d))*.055; }
        if(uSunOn>.5)Li+=sun*sunAt(p,t*cz);
        acc+=T*Li*den*dt; T*=exp(-den*dt); }
      gl_FragColor=vec4(min(acc*uK,vec3(12.)),T); }` });
  constructor(private r: THREE.WebGLRenderer) {}
  size(w: number, h: number) { this.target.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); }
  render(cam: THREE.PerspectiveCamera, depth: THREE.Texture, sun: any): THREE.Texture {
    const u = this.m.uniforms; u.tD.value = depth; u.uPI.value.copy(cam.projectionMatrixInverse); u.uCW.value.copy(cam.matrixWorld); u.uK.value = this.strength;
    // the cascades are only readable as plain depth while the soft-shadow path is active
    const map = sun.shadow.map?.depthTexture, on = sun.intensity > 0.02 && map && !map.compareFunction; u.uSunOn.value = on ? 1 : 0; u.tS.value = on ? map : null; if (on) for (let i = 0; i < 2; i++) { u.uSM.value[i].copy(sun.shadow.getMatrix(i)); u.uSC.value[i].copy(sun.shadow._cascadeData[i]); } u.uSun.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity);
    this.q.material = this.m; this.r.setRenderTarget(this.target); this.q.render(this.r); return this.target.texture;
  }
  dispose() { this.target.dispose(); this.m.dispose(); this.q.dispose(); }
}
