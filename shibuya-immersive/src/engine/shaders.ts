import * as THREE from 'three';
import type { Textures, World } from './assets';

/* ------------------------------------------------------------------ uniforms shared by every material */
export const G: Record<string, { value: any }> = {
  uCapture: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uLamp: { value: 0 }, uSign: { value: 0.3 }, uScreen: { value: 1 }, uWin: { value: 0.3 }, uLit: { value: 0.5 }, uHour: { value: 12 },
  uSkyUp: { value: new THREE.Vector3(0.3, 0.45, 0.8) }, uSkyHor: { value: new THREE.Vector3(0.5, 0.6, 0.7) }, uBounce: { value: new THREE.Vector3(0.1, 0.1, 0.1) }, uGlow: { value: new THREE.Vector3(0, 0, 0) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFogCol: { value: new THREE.Vector3(0.6, 0.7, 0.8) }, uFogSun: { value: new THREE.Vector3(0, 0, 0) }, uFogDen: { value: 0.001 },
  uWet: { value: 0 }, uPuddle: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uPass: { value: 0 }, uHQ: { value: 1 },
  uSigA: { value: new THREE.Vector3(0, 0, 1) }, uSigB: { value: new THREE.Vector3(1, 0, 0) }, uSigP: { value: new THREE.Vector2(1, 0) },
  uVolA: { value: null }, uVolB: { value: null }, uVolC: { value: null }, uVolMin: { value: new THREE.Vector2() }, uVolSize: { value: new THREE.Vector2() }, uVolMax: { value: 1 }, uFlick: { value: new THREE.Vector4(1, 1, 1, 1) },
  uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }, uReflPx: { value: new THREE.Vector2(1, 1) },
  uSignTex: { value: null }, uAdsTex: { value: null }, uRooms: { value: null }, uFaces: { value: null }, uFoliage: { value: null }, uGAlb: { value: null }, uGNor: { value: null }, uGOrm: { value: null }, uWAlb: { value: null }, uWNor: { value: null }, uWOrm: { value: null }, uVideo: { value: null }, uVideoOn: { value: 0 },
  // temporal pipeline: un-jittered view-projection of this / the previous frame, mip bias for sub-native rendering, animated noise index
  uPVn: { value: new THREE.Matrix4() }, uPVp: { value: new THREE.Matrix4() }, uLodB: { value: 0 }, uJit: { value: 0 }, uUltra: { value: 0 }, uDetail: { value: null }, uSunSize: { value: 0.02 }, /** strength of the lamps inside shops */ uShK: { value: 0.5 },
};
/** second render target of the main pass: screen-space motion (uv units) + reactive mask. Ignored by single-target passes. */
export const MOTION = /* glsl */ `
layout(location=1) out highp vec4 gMotion; uniform mat4 uPVn,uPVp;
/* albedo of opaque surfaces rides along in the spare channel (3-4-3 bits, square-root coded) for the screen-space light bounce */
float packAlb(vec3 a){vec3 q=floor(sqrt(clamp(a,0.,1.))*vec3(7.,15.,7.)+.5);return 2.+q.r*128.+q.g*8.+q.b;}
vec2 motionOf(vec4 now,vec4 prev){vec4 a=uPVn*now,b=uPVp*prev;return (a.xy/max(a.w,1e-3)-b.xy/max(b.w,1e-3))*.5;}
`;
export const motionUniforms = { uPVn: G.uPVn, uPVp: G.uPVp };
export function bindTextures(w: World, t: Textures) {
  const [X0, X1, Z0, Z1] = w.head.bounds; G.uVolA.value = w.volA; G.uVolB.value = w.volB; G.uVolC.value = w.volC; G.uVolMin.value.set(X0, Z0); G.uVolSize.value.set(X1 - X0, Z1 - Z0); G.uVolMax.value = w.head.vol.max;
  G.uSignTex.value = t.signs; G.uAdsTex.value = t.ads; G.uRooms.value = t.rooms; G.uFaces.value = t.faces; G.uFoliage.value = t.foliage; G.uGAlb.value = t.gAlb; G.uGNor.value = t.gNor; G.uGOrm.value = t.gOrm; G.uWAlb.value = t.wAlb; G.uWNor.value = t.wNor; G.uWOrm.value = t.wOrm;
}

/* ------------------------------------------------------------------ GLSL library */
const LIB = /* glsl */ `
precision highp sampler3D; precision highp sampler2DArray;
uniform float uTime,uNight,uLamp,uSign,uScreen,uWin,uLit,uHour,uFogDen,uWet,uPuddle,uRain,uSnow,uPass,uHQ,uVolMax,uCapture,uLodB,uUltra,uJit,uSunSize; uniform sampler2D uDetail; uniform vec3 uSkyUp,uSkyHor,uBounce,uGlow,uSunDir,uFogCol,uFogSun; uniform vec4 uFlick;
uniform sampler3D uVolA,uVolB,uVolC; uniform vec2 uVolMin,uVolSize;
varying vec3 vWP; varying vec3 vWN;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);} float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
float sdB(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
vec3 volUV(vec3 p){return vec3((p.x-uVolMin.x)/uVolSize.x,pow(clamp((p.y-.5)/62.,.0001,1.),.5263),(p.z-uVolMin.y)/uVolSize.y);}
float volIn(vec3 u){vec2 e=min(u.xz,1.-u.xz);return smoothstep(-.02,.03,min(e.x,e.y));}
// x: sky visibility for n, rest: night irradiance
vec4 shibLight(vec3 p,vec3 n){
  vec3 u=volUV(p+n*1.25);float k=volIn(u);vec4 a=texture(uVolA,u);float s=max(.012,a.x+dot((a.yzw-.5)/.9,n));s=mix(.5+.5*n.y,s,k);
  vec3 b=texture(uVolB,u).rgb;vec4 c=texture(uVolC,u);b=b*b*uVolMax;vec3 d=(c.xyz-.5)*2.;float fl=mix(1.,uFlick.x,c.w*.7);
  float sh=1.+1.75*dot(d,n);vec3 q=b*(sh>.34?sh:.34*exp((sh-.34)*.8))*fl;return vec4(q*k,s);}
vec3 shibIrr(vec3 p,vec3 n){vec4 l=shibLight(p,n);vec3 sk=mix(uSkyHor,uSkyUp,clamp(n.y*.5+.5,0.,1.));return PI*(sk*l.w+uBounce*(1.-l.w*.8)*(.75-.25*n.y))+l.rgb*uNight+uGlow*(.4+.6*l.w);}
vec3 shibFog(vec3 c,vec3 wp){vec3 d=wp-cameraPosition;float L=length(d);d/=max(L,1e-3);float hf=exp(-max(wp.y,0.)*.012);float f=1.-exp(-L*uFogDen*(.35+.65*hf));float s=pow(max(dot(d,uSunDir),0.),10.);return mix(c,uFogCol+uFogSun*s,f*.96);}
`;
export const LIGHTS = /* glsl */ `
#ifdef USE_ENVMAP
 { vec3 nW=shibInvDir(geometryNormal,viewMatrix); vec3 rW=reflect(-shibInvDir(geometryViewDir,viewMatrix),nW); vec4 rl=shibLight(vWP+nW*.6,normalize(mix(rW,nW,material.roughness*.5)));
   vec3 ibl=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness); float occ=clamp(rl.w*1.35+.05,0.,1.); occ=mix(1.,occ,smoothstep(.0,.55,material.roughness)*.75+.25);
   radiance+=ibl*occ*(1.-uCapture)+rl.rgb*uNight*.3183*(.35+.65*material.roughness); }
#endif
 irradiance+=shibIrr(vWP,shibInvDir(geometryNormal,viewMatrix));
`;
const INVT = /* glsl */ `
#ifndef SHIB_INVT
#define SHIB_INVT
vec3 shibInvDir(in vec3 d,in mat4 m){return normalize((vec4(d,0.)*m).xyz);}
#endif
`;

/* Percentage-closer soft shadows on the raw sun atlas (BasicShadowMap): blocker search, then a contact-hardening disk.
 * The pattern rotates every frame, so the temporal resolve turns a handful of taps into a smooth penumbra. */
const PCSS = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0 && ! defined( SHADOWMAP_TYPE_PCF ) && ! defined( SHADOWMAP_TYPE_VSM )
 uniform float uJit,uSunSize;
 vec2 shDisk(int i,int n,float phi){float r=sqrt((float(i)+.5)/float(n)),t=float(i)*2.39996323+phi;return vec2(cos(t),sin(t))*r;}
 float shibPCSS(sampler2D m,vec2 size,vec3 c){
  int k=c.x<.5?0:1; mat4 M=sunShadowMatrix[k];
  vec3 pm=vec3(length(vec3(M[0][0],M[1][0],M[2][0])),length(vec3(M[0][1],M[1][1],M[2][1])),length(vec3(M[0][2],M[1][2],M[2][2]))); // atlas uv and depth per metre
  vec2 tx=vec2(.5,1.)/size; vec4 tile=vec4(float(k)*.5+tx.x,tx.y,float(k)*.5+.5-tx.x,1.-tx.y);
  float phi=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uJit,vec2(.06711056,.00583715))))*6.2831853;
  float sum=0.,cnt=0.; float R=min(.9,uSunSize*22.);
  for(int i=0;i<8;i++){vec2 o=i==0?vec2(0.):shDisk(i-1,7,phi)*R; // the centre tap keeps shadows thinner than the disk spacing (arms, heads) from dropping out
   float d=textureLod(m,clamp(c.xy+o*pm.xy,tile.xy,tile.zw),0.).r;float z=c.z-length(o)*.35*pm.z;if(d<z){sum+=d;cnt+=1.;}}
  if(cnt<.5)return 1.; if(cnt>7.5)return 0.; // fully lit or fully covered: only the penumbra pays for the second pass
  float dist=max(0.,(c.z-sum/cnt)/pm.z); float w=clamp(dist*uSunSize,1.1*tx.y/pm.y,.8);
  float s=0.; int N=k==0?16:11; for(int i=0;i<16;i++){if(i>=N)break;vec2 o=shDisk(i,N,phi+1.7)*w;float d=textureLod(m,clamp(c.xy+o*pm.xy,tile.xy,tile.zw),0.).r;s+=step(c.z-length(o)*.35*pm.z,d);}
  return s/float(N); }
#endif
`;
const SHADOW_PARS = (() => {
  const src = THREE.ShaderChunk.shadowmap_pars_fragment; let hit = 0;
  const out = src.replace(/float depth = textureLod\( shadowMap, shadowCoord\.xy, 0\.0 \)\.r;[\s\S]*?#endif/, () => { hit++; return '#if NUM_SUN_LIGHT_SHADOWS > 0\nshadow = shibPCSS( shadowMap, shadowMapSize, shadowCoord.xyz );\n#endif'; })
    .replace(/(uniform SunLightShadow sunLightShadows\[ NUM_SUN_LIGHT_SHADOWS \];\s*#endif)/, (m) => { hit++; return m + '\n' + PCSS; });
  if (hit !== 2) console.warn('PCSS hook not found in this three.js revision, keeping stock shadows'); return hit === 2 ? out : src;
})();
/* Steep parallax over the scanned height channel (orm.g). Explicit gradients keep mip selection stable inside the loop. */
const POM = /* glsl */ `
vec2 pom(highp sampler2DArray hm,vec2 uv,vec2 gx,vec2 gy,float layer,vec2 slope,float depth,int n){ // slope: uv shift per unit of depth, already in texture space
 float st=1./float(n),ray=1.,ph=1.,h=1.; vec2 d=slope*depth*st; vec2 u=uv;
 for(int i=0;i<14;i++){ if(i>=n)break; h=textureGrad(hm,vec3(u,layer),gx,gy).g; if(h>=ray)break; ph=h; ray-=st; u+=d; }
 float a=h-ray,b=(ray+st)-ph; float t=clamp(a/max(a+b,1e-4),0.,1.); return u-d*t; }
`;

/* fine cracks and joints that the shadow map cannot resolve darken the sun when it comes in at a low angle to them */
const DIRECT = THREE.ShaderChunk.lights_fragment_begin.replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow', 'directLight.color *= mix(1.,clamp(abs(dot(geometryNormal,directLight.direction))+2.*aoK*aoK-1.,0.,1.),.85); directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow');
type Patch = { vPrev?: string; reactive?: string; pom?: boolean; vPars?: string; vNormal?: string; vMain?: string; fPars?: string; fColor?: string; fEmissive?: string; fLights?: string; fEnd?: string; fGlobal?: string; fSwap?: [string, string][]; uniforms?: Record<string, { value: any }>; key: string };
/** injects the world lighting model into a standard PBR material */
export function patch<T extends THREE.Material>(m: T, p: Patch): T {
  (m as any).onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, G, p.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; ${p.vPrev ? 'varying vec3 vPP;' : ''}\n${p.vPars || ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${p.vNormal || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vMain || ''}`)
      .replace('#include <fog_vertex>', `{ vec4 q=vec4(transformed,1.); vec3 qn=objectNormal;\n#ifdef USE_INSTANCING\nq=instanceMatrix*q; qn=mat3(instanceMatrix)*qn;\n#endif\nvWP=(modelMatrix*q).xyz; vWN=normalize(mat3(modelMatrix)*qn+vec3(0.,1e-6,0.)); ${p.vPrev || ''} }`);
    let f: string = s.fragmentShader; const has = false;
    f = f.replace('#include <common>', `#include <common>\n${has ? '' : INVT}${LIB}${MOTION}${p.vPrev ? 'varying vec3 vPP;' : ''}${p.pom ? POM : ''}\n${p.fGlobal || ''}\n${p.fPars || ''}`).replace('#include <shadowmap_pars_fragment>', SHADOW_PARS.replace('uniform float uJit,uSunSize;', '')).replace('#include <map_fragment>', '').replace('#include <color_fragment>', '');
    f = f.replace('#include <normal_fragment_maps>', `vec3 Nw=normalize(vWN); vec3 Vw=normalize(cameraPosition-vWP); vec3 emi=vec3(0.); float aoK=1.;\n${p.fColor || ''}\nnormal=normalize((viewMatrix*vec4(Nw,0.)).xyz);`).replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=emi; ${p.fEmissive || ''}`);
    f = f.replace('#include <lights_fragment_begin>', DIRECT).replace('#include <lights_fragment_maps>', p.fLights ?? LIGHTS).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=aoK;').replace('#include <opaque_fragment>', `${p.fEnd || ''}\noutgoingLight=min(max(vec3(0.),shibFog(outgoingLight,vWP)),vec3(500.)); /* no invalid number may reach the history */\n#include <opaque_fragment>\ngMotion=vec4(motionOf(vec4(vWP,1.),vec4(${p.vPrev ? 'vPP' : 'vWP'},1.)),${p.reactive || '0.'},${(m as any).transparent ? '1.' : 'packAlb(diffuseColor.rgb*(1.-metalnessFactor))'});`).replace('#include <fog_fragment>', '');
    if (p.fSwap) { let c = THREE.ShaderChunk.lights_physical_pars_fragment; for (const [a, b] of p.fSwap) { if (!c.includes(a)) console.warn('light hook not found in this three.js revision:', p.key); c = c.replace(a, b); } f = f.replace('#include <lights_physical_pars_fragment>', c); }
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => p.key; return m;
}
const std = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, fog: false, ...o });

/* ------------------------------------------------------------------ weathering shared by hard surfaces */
export const WEATHER = /* glsl */ `
void weather(inout vec3 alb,inout float ro,inout vec3 N,vec3 wp,float keep){
  float up=clamp(N.y,0.,1.); if(uWet>.01){float st=.5+.5*vn(vec2(dot(wp.xz,vec2(.83,.56))*3.1,wp.y*.35));float w=uWet*mix(.45*st,1.,up)*keep;alb*=mix(1.,.62,w);ro=mix(ro,min(ro,.16+.25*(1.-up)),w*.85);}
  if(uSnow>.01){float n=vn(wp.xz*2.3)*.5+vn(wp.xz*7.1)*.25;float s=smoothstep(.62-.35*uSnow,.9-.2*uSnow,up+n*.25)*smoothstep(0.,.3,uSnow)*keep;alb=mix(alb,vec3(.86,.9,.96),s);ro=mix(ro,.75,s);}
}`;

/* previous-frame position of a rigid instance: iPrev = (dx, dy, dz, dYaw) back to where it was one frame ago */
const RIGID_PREV = '{ vec3 c0=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz, l0=vWP-c0; float cs=cos(iPrev.w),sn=sin(iPrev.w); vPP=vec3(l0.x*cs+l0.z*sn,l0.y,-l0.x*sn+l0.z*cs)+c0+iPrev.xyz; }';
/* ------------------------------------------------------------------ TRIM: vertex-coloured PBR + scanned detail + dynamic emitters */
export function trimMaterial(kind: 'static' | 'prop' | 'car') {
  const car = kind === 'car';
  return patch(std(), {
    key: 'trim_' + kind,
    vPrev: car ? RIGID_PREV : undefined,
    vPars: `attribute vec4 aCol; attribute vec4 aPbr; varying vec4 vCol; varying vec4 vPb; ${car ? 'attribute vec4 iPrev; attribute vec4 iTint; attribute vec4 iCar; varying vec4 vTint; varying vec4 vCar;' : ''}`,
    vMain: `vCol=aCol/255.; vPb=vec4(aPbr.xyz/255.,aPbr.w); ${car ? 'vTint=iTint; vCar=iCar;' : ''}`,
    fPars: `varying vec4 vCol; varying vec4 vPb; uniform sampler2DArray uWAlb,uWNor,uWOrm; uniform vec3 uSigA,uSigB; uniform vec2 uSigP; ${car ? 'varying vec4 vTint; varying vec4 vCar;' : ''} ${WEATHER}`,
    fColor: /* glsl */ `
      vec3 alb=pow(vCol.rgb,vec3(2.2)); float ro=vPb.x, me=vPb.y; int mode=int(vPb.w+.5); float lay=vCol.a*255.;
      if(lay<250.&&uPass<.5){ vec3 an=abs(Nw); vec2 uv; vec3 T,B; if(an.y>an.x&&an.y>an.z){uv=vWP.xz;T=vec3(1,0,0);B=vec3(0,0,-1);}else if(an.x>an.z){uv=vec2(vWP.z,-vWP.y);T=vec3(0,0,1);B=vec3(0,1,0);}else{uv=vec2(vWP.x,-vWP.y);T=vec3(1,0,0);B=vec3(0,1,0);} float sc=lay>4.5&&lay<5.5?1.1:lay>.5&&lay<2.5?2.6:3.4; vec3 q=vec3(uv/sc,floor(lay+.5)); vec3 t=texture(uWAlb,q,uLodB).rgb/.4; alb*=mix(vec3(1.),t,.9); vec3 o=texture(uWOrm,q,uLodB).rgb; ro=clamp(ro*(.55+.75*o.r),.05,1.); aoK=o.b; vec3 n=texture(uWNor,q,uLodB).xyz*2.-1.; float dk=uUltra*(1.-smoothstep(2.5,9.,length(cameraPosition-vWP))); vec2 mg=vec2(0.); if(dk>.001){ vec4 dt=texture(uDetail,uv*1.9,uLodB); mg=(dt.xy*2.-1.)*.55*dk; alb*=1.+(dt.z-.5)*.5*dk; ro=clamp(ro+(dt.w-.5)*.35*dk,.05,1.); } Nw=normalize(Nw+T*(n.x*.8+mg.x)+B*(n.y*.8+mg.y)); alb*=.78+.35*vn(uv*.21+3.); }
      else if(uPass<.5&&me<.5&&mode==0){ alb*=.88+.2*vn(vWP.xz*1.7+vWP.y*1.3); ro=clamp(ro+.12*(vn(vWP.xy*9.+vWP.z*7.)-.5),.04,1.); }
      ${car ? `if(mode==20){alb=vTint.rgb; ro=mix(.2,.5,vTint.a); me=.3; ro+=.05*vn(vWP.xz*3.);} if(mode==21){alb=vec3(.7);ro=.08;emi=vec3(1.,.97,.9)*(.15+7.*uLamp);} if(mode==22){emi=vec3(1.,.03,.02)*(.06+.9*uLamp+4.5*vCar.x);} if(mode==23){float b=step(.5,fract(uTime*1.35))*vCar.y;emi=vec3(1.,.42,.02)*(b*5.);} if(mode==24){emi=vec3(1.,.86,.5)*(.1+1.6*uLamp);} if(mode==25){emi=vec3(1.,.97,.9)*(.25+.75*uLamp)*.8;}` : `if(mode==20){alb=mix(vec3(.05,.08,.12),vec3(.5,.52,.55),h11(floor(vWP.x*.6)+floor(vWP.z*.6)));me=.2;}`}
      if(mode>0&&mode<20){ float k=0.; if(mode==1)k=uLamp; else if(mode==2)k=mix(.35,1.,uLamp); else if(mode==10)k=uSigA.x; else if(mode==11)k=uSigA.y; else if(mode==12)k=uSigA.z; else if(mode==13)k=uSigB.x; else if(mode==14)k=uSigB.y; else if(mode==15)k=uSigB.z; else if(mode==16)k=uSigP.x; else if(mode==17)k=uSigP.y;
        emi=alb*vPb.z*12.*k; if(mode>=16){vec2 g=fract(vWP.xy*60.);emi*=.6+.6*smoothstep(.5,.2,length(g-.5));} if(mode>=10){alb*=.12;} else alb*=.6; }
      if(uPass<.5&&mode<10)weather(alb,ro,Nw,vWP,${car ? '.7' : '1.'});
      diffuseColor.rgb=alb; roughnessFactor=ro; metalnessFactor=me;`,
  });
}

/* ------------------------------------------------------------------ SIGN atlas (light boxes, neon, prints) */
export function signMaterial(varRect = false, moving = false) {
  return patch(std({ roughness: 0.35 }), {
    key: 'sign_' + varRect + moving, vPrev: moving ? RIGID_PREV : undefined, vPars: `${moving ? 'attribute vec4 iPrev;' : ''} attribute vec4 aS; varying vec4 vS; varying vec2 vUvS; ${varRect ? 'attribute vec4 iRect;' : ''}`, vMain: `vS=aS/255.; vUvS=uv; ${varRect ? 'if(aS.w>128.)vUvS=mix(iRect.xy,iRect.zw,uv);' : ''}`, fPars: `varying vec4 vS; varying vec2 vUvS; uniform sampler2D uSignTex; ${WEATHER}`,
    fColor: /* glsl */ `vec3 t=texture(uSignTex,vUvS,uLodB).rgb; float kind=vS.y*255./60.; float seed=vS.z; float k=uSign; if(kind>.5&&kind<1.5)k*=.62; if(kind>1.5)k*=.7; if(vS.x>.5){k*=1.45; if(seed>.86)k*=.72+.28*step(.12,vn(vec2(uTime*7.+seed*90.,seed)));} emi=t*k; float ro=.32; diffuseColor.rgb=t*.42; if(uPass<.5)weather(diffuseColor.rgb,ro,Nw,vWP,.5); roughnessFactor=ro;`,
  });
}

/* ------------------------------------------------------------------ LED walls: playlist, transitions, visible diode pitch at close range */
export function screenMaterial(screens: any[], ads: number[][]) {
  const prog = screens.map((s) => s.prog); while (prog.length < 16) prog.push(0); const tiles = ads.map((a) => new THREE.Vector4(a[0] / 4096, a[1] / 2240, a[2] / 4096, a[3] / 2240));
  return patch(std({ roughness: 0.4 }), {
    key: 'screen', reactive: '.3', uniforms: { uProg: { value: prog }, uTiles: { value: tiles } }, vPars: 'attribute vec4 aS; varying vec4 vS; varying vec2 vUvS;', vMain: 'vS=aS; vUvS=uv;',
    fPars: /* glsl */ `varying vec4 vS; varying vec2 vUvS; uniform sampler2D uAdsTex,uVideo; uniform float uVideoOn; uniform float uProg[16]; uniform vec4 uTiles[13];
      vec3 slide(float idx,vec2 uv,float asp,float t){ bool land=asp>1.05; int n=land?int(mod(idx,8.)):8+int(mod(idx,5.)); vec4 r=uTiles[n]; float ta=land?1.7778:.75; vec2 s=asp>ta?vec2(1.,ta/asp):vec2(asp/ta,1.); s*=.985-.05*t; float fx=.5; if(!land)fx=.5; vec2 q=(uv-.5)*s; q.x+=(1.-s.x)*(fx-.5); q+=.5; q=clamp(q,.004,.996); vec2 dd=vec2(length(dFdx(vWP)),length(dFdy(vWP))); return textureLod(uAdsTex,r.xy+vec2(q.x,1.-q.y)*r.zw,clamp(log2(max(dd.x,dd.y)*r.w*2240./max(vS.z/255.*32./asp,.5))+uLodB,0.,6.)).rgb; }`,
    fColor: /* glsl */ `int id=int(vS.x+.5); float asp=vS.y/255.*3.; float wM=vS.z/255.*32.; float T=9.; float ph=uTime/T+uProg[id]*.37; float k=floor(ph)+uProg[id]; float f=fract(ph); vec2 uv=vUvS;
      vec3 a=slide(k,uv,asp,f), c=a; float tr=smoothstep(.93,1.,f); if(tr>0.){ vec3 b=slide(k+1.,uv,asp,0.); float m; int e=int(mod(k,3.)); if(e==0)m=step(1.-tr,uv.x+.08*sin(uv.y*9.)); else if(e==1)m=step(h21(floor(uv*vec2(asp,1.)*14.)),tr); else m=smoothstep(0.,.1,tr*1.2-abs(uv.y-.5)*1.6); c=mix(a,b,clamp(m,0.,1.)); }
      if(uVideoOn>.5&&asp<1.05&&mod(k,2.)<.5){vec2 q=(uv-.5)*vec2(min(1.,asp/.5625),min(1.,.5625/asp))+.5; float hx=mod(k,4.)<1.?0.:.5; c=pow(texture(uVideo,vec2(hx+q.x*.5,q.y)).rgb,vec3(2.2));}
      float px=.028; vec2 g=uv*vec2(wM,wM/asp)/px; float fw=fwidth(g.x)+fwidth(g.y); float vis=1.-smoothstep(.25,.9,fw); vec2 gc=fract(g)-.5; float dot_=smoothstep(.46,.26,length(gc))*1.75; c*=mix(1.,dot_,vis); c*=.96+.04*sin(uv.y*900.+uTime*3.)*(1.-vis);
      vec2 md=fract(uv*vec2(wM,wM/asp)/.96); float seam=min(min(md.x,1.-md.x),min(md.y,1.-md.y)); c*=mix(1.,smoothstep(0.,.012,seam)*.12+.88,1.-smoothstep(.004,.03,fwidth(md.x)));
      emi=c*uScreen; diffuseColor.rgb=vec3(.02); roughnessFactor=.45;`,
  });
}

/* ------------------------------------------------------------------ FACADE: procedural fenestration with recessed frames + interior mapping (photo rooms / offices) */
export function facadeMaterial() {
  return patch(std(), {
    key: 'facade', pom: true, vPars: 'attribute vec4 aW; attribute vec4 aC; varying vec2 vF; flat varying vec4 vWl; flat varying vec4 vTi;', vMain: 'vF=uv; vWl=vec4(aW.xy/256.,aW.z,aW.w/65535.); vTi=vec4(aC.rgb/255.,aC.w/20.);',
    fPars: /* glsl */ `varying vec2 vF; flat varying vec4 vWl; flat varying vec4 vTi; uniform sampler2DArray uWAlb,uWNor,uWOrm; uniform sampler2D uRooms,uSignTex; ${WEATHER}
      // bay, window ratio, sill, head | frame, recess, layer, metres per tile | mullion pitch, room kind, floor height, metal
      const vec4 SA[14]=vec4[14](vec4(4.,0.,1.,1.),vec4(2.9,.66,.95,.5),vec4(6.,1.,.95,.42),vec4(3.,1.,.18,.12),vec4(3.6,.84,.62,.4),vec4(1.8,0.,0.,0.),vec4(3.2,.5,.3,.3),vec4(3.6,.36,1.05,.75),vec4(3.,1.,.5,.1),vec4(4.4,.9,1.,.5),vec4(1.35,1.,0.,0.),vec4(5.,.86,.9,.7),vec4(5.,0.,1.,1.),vec4(4.2,.95,.35,.45));
      const vec4 SB[14]=vec4[14](vec4(.05,.1,0.,3.6),vec4(.06,.16,1.,2.2),vec4(.05,.14,0.,3.8),vec4(.05,.05,0.,3.),vec4(.06,.12,2.,2.4),vec4(.03,.02,0.,3.),vec4(.05,.2,3.,1.6),vec4(.07,.18,6.,4.),vec4(.06,.06,0.,3.),vec4(.06,.14,7.,1.9),vec4(.05,.06,0.,3.),vec4(.06,.1,0.,3.4),vec4(.05,.05,4.,1.8),vec4(.07,.1,0.,3.2));
      const vec4 SC[14]=vec4[14](vec4(0.,0.,3.45,0.),vec4(1.45,0.,3.45,0.),vec4(1.5,0.,3.45,0.),vec4(1.5,0.,3.6,.6),vec4(1.2,1.,3.45,0.),vec4(0.,0.,3.7,.9),vec4(0.,1.,3.45,.2),vec4(.9,0.,3.3,0.),vec4(1.5,0.,4.2,.7),vec4(1.1,1.,3.45,0.),vec4(0.,2.,9.,0.),vec4(1.6,0.,4.6,.1),vec4(0.,0.,3.45,.4),vec4(1.4,2.,3.9,.1));
      // one-point-perspective photograph re-projected onto a box room
      vec3 photoRoom(vec2 p,vec3 rd,vec2 sz,float dep,float room,float lod){ vec3 inv=1./(abs(rd)+1e-4); float tx=(rd.x>0.?sz.x-p.x:p.x)*inv.x, ty=(rd.y>0.?sz.y-p.y:p.y)*inv.y, tz=dep*inv.z; float t=min(tz,min(tx,ty)); vec3 q=vec3(p,0.)+rd*t; float z=clamp(-q.z,0.,dep), f=dep*.82, s=f/(f+z); vec2 uv=q.xy/sz; vec2 c=vec2(.5,.54); uv=clamp(c+(uv-c)*s,.006,.994); vec2 cell=vec2(mod(room,4.),floor(room/4.)); return textureLod(uRooms,(cell+vec2(uv.x,1.-uv.y))/vec2(4.,2.),lod).rgb; }
      vec3 officeRoom(vec2 p,vec3 rd,vec2 sz,float dep,vec2 id,float lit,out float glow){ vec3 inv=1./(abs(rd)+1e-4); float tx=(rd.x>0.?sz.x-p.x:p.x)*inv.x, ty=(rd.y>0.?sz.y-p.y:p.y)*inv.y, tz=dep*inv.z; float t=min(tz,min(tx,ty)); vec3 q=vec3(p,0.)+rd*t; float h=h21(id+3.1); vec3 wc=mix(vec3(.62,.6,.56),vec3(.5,.56,.6),h); vec3 c; glow=0.;
        if(t==ty){ if(rd.y>0.){ vec2 g=vec2(fract(q.x/1.6),fract(-q.z/1.8)); float l=step(.2,g.x)*step(g.x,.8)*step(.38,g.y)*step(g.y,.62); c=wc*.75; glow=l*lit; } else c=mix(vec3(.16,.15,.14),vec3(.3,.24,.18),step(.6,h)); }
        else if(t==tz){ c=wc*(.8+.2*step(.5,fract(q.x*.7+h))); float sh=step(.15,fract(q.x/.9+h))*step(q.y,1.9)*step(.45,h21(vec2(floor(q.x/.9),id.x+id.y*7.))); c=mix(c,vec3(.2,.18,.16)*(.6+.8*h21(floor(vec2(q.x*7.,q.y*4.))+id)),sh*.85); } else c=wc*.7;
        float dz=-1.6; float tt=dz/rd.z; vec2 fp=p+rd.xy*tt; if(tt<t){ float w=h21(vec2(floor(fp.x/.8),id.x*3.+id.y)); float hh=.7+.55*step(.5,w)*h11(w*17.); float fig=step(fp.y,hh)*step(.25,w); float hd=step(length(fp-vec2((floor(fp.x/.8)+.5)*.8,1.25+.2*w)),.12)*step(.72,w); c=mix(c,vec3(.06,.06,.07),max(fig,hd)*.85); }
        c*=exp(q.z*.09); return c; }`,
    fColor: /* glsl */ `
      int sm=int(vWl.z+.5),st=sm%32; bool skin=(sm/32)%2==1,real=sm>=64; /* skin: masonry in front of the windows; real: the glass line behind it */ vec4 A=SA[st],Bq=SB[st],Cq=SC[st]; if(real)Bq.y=.012; float L=vWl.x,H=vWl.y,seed=vWl.w; vec3 T=abs(Nw.y)>.7?vec3(1,0,0):normalize(vec3(Nw.z,0.,-Nw.x)),B=abs(Nw.y)>.7?vec3(0,0,-1):vec3(0,1,0),N0=Nw; float gH=vTi.w; vec3 tint=pow(vTi.rgb,vec3(2.2)); float ro=.6,me=0.; vec3 alb=tint; vec2 uv=vF; vec2 dU=dFdx(uv),dV2=dFdy(uv),fw2=abs(dU)+abs(dV2); float aa=max(fw2.x,fw2.y); vec3 rd=vec3(dot(-Vw,T),dot(-Vw,B),dot(-Vw,Nw)); rd.z=min(rd.z,-.04);
      // ---- wall skin
      vec3 q=vec3(uv.x/Bq.w,-uv.y/Bq.w,Bq.z); float dV=length(cameraPosition-vWP); if(uUltra>.5&&uPass<.5&&dV<13.&&st!=5){ float dp=.016*(1.-smoothstep(7.,13.,dV)); vec2 sl=rd.xy/max(-rd.z,.22); float lb=exp2(uLodB)/Bq.w; q.xy=pom(uWOrm,q.xy,dU*lb,dV2*lb,Bq.z,vec2(sl.x,-sl.y)/Bq.w,dp,8); } if(uPass<.5||uHQ>.5){ vec3 t=texture(uWAlb,q,uLodB).rgb/.4; vec3 o=texture(uWOrm,q,uLodB).rgb; float tk=1.-smoothstep(.02,.35,aa); alb*=mix(vec3(1.),t,.35+.6*tk); ro=clamp(.25+.75*o.r,.1,1.); aoK=mix(1.,o.b,.8); vec3 n=texture(uWNor,q,uLodB).xyz*2.-1.; float dk=uUltra*(1.-smoothstep(2.5,9.,dV)); if(dk>.001){ vec4 dt=texture(uDetail,uv*1.7,uLodB); n.xy+=(dt.xy*2.-1.)*.5*dk; alb*=1.+(dt.z-.5)*.45*dk; ro=clamp(ro+(dt.w-.5)*.3*dk,.1,1.); } Nw=normalize(Nw+(T*n.x+B*n.y)*tk*.9); }
      float grime=fbm(vec2(uv.x*.9+seed*31.,uv.y*.11))*.6+fbm(uv*vec2(.35,.3)+seed*17.)*.6; alb*=mix(1.1,.58,smoothstep(.35,.95,grime)*(st==3||st==8||st==5?.25:.8)); alb*=.72+.28*smoothstep(0.,1.4,uv.y);
      if(st==5){ vec2 g=vec2(uv.x/1.84,uv.y/.92); vec2 c=floor(g),e=abs(fract(g)-.5); float sm=max(smoothstep(.49-aa*.3,.497,e.x),smoothstep(.482-aa*.6,.494,e.y)); vec2 r=h22(c+seed*50.)-.5; alb=tint*(.92+.12*r.x)*(1.-.75*sm); me=.86; ro=.3+.12*r.y+.1*vn(uv*1.4); Nw=normalize(N0+T*(r.x*.02+(vn(uv*.8+c)-.5)*.035)+B*(r.y*.02)); }
      float win=0.; vec3 inn=vec3(0.); vec2 p=vec2(0.),hs=vec2(0.),ctr=vec2(0.); float fh=Cq.z; float glassK=0.; vec2 cell=vec2(0.); float nb=1.,bw=L; bool shop=st==10;
      if(A.y>0.&&L>2.&&uv.y>gH+(skin?-9.:.02)&&(!skin||abs(N0.y)<.5)){ nb=max(1.,floor(L/A.x+.5)); bw=L/nb; float nf=max(1.,floor((H-gH-.3)/fh+.5)); fh=(H-gH)/nf; if(shop){nb=1.;bw=L;fh=H;} cell=vec2(floor(uv.x/bw),floor((uv.y-gH)/fh)); p=vec2(uv.x-cell.x*bw,uv.y-gH-cell.y*fh); float sill=A.z,head=A.w; if(shop){sill=.1;head=.06;} if(!real&&!skin&&st==1&&h11(cell.y+seed*9.)>.8)sill*=.6; hs=vec2(bw*A.y*.5-(A.y>.99?0.:.0),(fh-sill-head)*.5); ctr=vec2(bw*.5,sill+hs.y);
        float d=sdB(p-ctr,hs); win=skin?0.:1.-smoothstep(-aa*.7,aa*.7,d);
        if(skin){ /* rain carries dust off the sills and leaves it below their ends; soffits stay darker */ float dn=ctr.y-hs.y-p.y; if(dn<0.)dn+=fh; float inx=smoothstep(hs.x+.12,hs.x-.02,abs(p.x-ctr.x)); float ends=smoothstep(.22,.0,abs(abs(p.x-ctr.x)-hs.x)); float st1=smoothstep(.35,.85,vn(vec2(uv.x*7.+seed*50.,uv.y*.35))); alb*=1.-(.42*ends+.24*inx*st1)*exp(-dn*1.1)*(.5+.5*h11(cell.x+cell.y*7.+seed*31.)); alb*=1.-.16*smoothstep(.5,.0,uv.y-gH); }
      }
      if(win>.001){
        vec2 off=rd.xy/(-rd.z)*Bq.y; vec2 p2=p+off*(1.-smoothstep(.3,1.2,aa)); float d2=sdB(p2-ctr,hs); float open=A.y>.99&&!shop?step(p2.y,ctr.y+hs.y)*step(ctr.y-hs.y,p2.y):step(d2,0.); vec2 e=hs-abs(p2-ctr); float fr=Bq.x; float frame=1.-smoothstep(fr-aa*.5,fr+aa*.5,A.y>.99&&!shop?e.y:min(e.x,e.y));
        float mp=Cq.x; if(shop)mp=max(.9,L/max(2.,floor(L/1.35+.5))); if(mp>0.){ float m=abs(fract((p2.x-(shop?0.:ctr.x-hs.x))/mp+.0)-.5)*mp; frame=max(frame,smoothstep(mp*.5-fr*.75-aa*.6,mp*.5-fr*.75+aa*.3,m)); } if(shop){ float tr=abs(p2.y-2.25); frame=max(frame,1.-smoothstep(.035,.035+aa,tr)); }
        // pane character: slight tilt, so reflections break up between sheets
        vec2 pane=vec2(floor(p2.x/max(mp,.9)),cell.y)+cell*13.; vec2 hp=h22(pane+seed*71.); vec3 Ng=normalize(N0+T*((hp.x-.5)*.016+(vn(uv*.5+hp*9.)-.5)*.012)+B*(hp.y-.5)*.01);
        float roomN=shop?1.:(Cq.y>1.5?1.:max(1.,floor(6./bw+.5))); vec2 rc=vec2(floor(cell.x/roomN),cell.y); float hr=h21(rc*vec2(1.7,3.1)+seed*113.); vec2 rs=vec2(bw*roomN,fh); vec2 rp=vec2(p2.x+(cell.x-rc.x*roomN)*bw,p2.y); float onP=Cq.y>.5?mix(.55,.96,uLit):uLit; float on=shop?1.:step(hr,onP); float glow=0.; vec3 rm; float lod=clamp(log2(aa*230.)+uLodB,0.,5.);
        if(shop){ float r=floor(vTi.x*255./20.+.5); rm=photoRoom(rp,rd,rs,4.8,r,lod); inn=rm*mix(.75,1.25,uLamp); }
        else if(Cq.y>.5&&hr<.8){ float r=floor(h21(rc+seed*7.7)*8.); if(Cq.y>1.5)r=3.+floor(hr*3.)*0.+step(.4,hr)*3.; rm=photoRoom(rp,rd,rs,4.2,r,lod); inn=rm*(on>.5?.9:.05)*mix(.5,1.,uLamp); }
        else { vec3 of=officeRoom(rp,rd,rs,5.,rc+seed*40.,on,glow); vec3 tc=mix(vec3(1.,.72,.45),vec3(.86,.95,1.),step(.35,h21(rc+5.5))); inn=of*tc*(on>.5?.62:.035)+glow*tc*1.6; float bl=h21(cell+seed*19.); float len=bl<.45?0.:bl<.8?.35+.5*fract(bl*9.):1.; float by=ctr.y+hs.y-len*hs.y*2.; if(p2.y>by&&uPass<.5){ float sl=.75+.25*smoothstep(.2,.5,abs(fract(p2.y/.05)-.5))*(1.-smoothstep(.01,.05,aa)); inn=mix(inn,(vec3(.72,.7,.66)*sl)*(on>.5?tc*.42:vec3(.06)),.92); } }
        inn*=uWin; inn+=vec3(.02,.022,.024)*(uSkyHor)*.6;
        if(shop&&uPass<.5){ float hs1=h11(seed*91.+floor(p2.x/1.1)); if(hs1>.62){ vec2 sp=vec2(mod(p2.x,1.1)-.55,p2.y-1.35); float s=sdB(sp,vec2(.3,.4)); if(s<0.){ float k=floor(hs1*97.); vec2 a=vec2(2.+mod(k,10.)*404.,3236.)+vec2(sp.x/.6+.5,.5-sp.y/.8)*vec2(400.,540.); inn=texture(uSignTex,a/4096.).rgb*.55*uWin; } } }
        vec3 fc=st==3||st==8?vec3(.42,.44,.46):st==7?vec3(.3,.3,.29):vec3(.12,.12,.125); if(h11(seed*77.)>.6)fc=vec3(.55,.56,.57); vec3 rev=alb*.45;
        float gl=open*(1.-frame); vec3 Nf=N0; alb=mix(alb,mix(rev,mix(fc,vec3(.008),gl),open),win); ro=mix(ro,mix(.7,mix(.38,.045+.03*hp.x,gl),open),win); me=mix(me,mix(0.,mix(.6,0.,gl),open),win); Nw=normalize(mix(Nw,mix(Nf,Ng,gl),win)); aoK=mix(aoK,mix(.45,1.,open),win); glassK=gl*win; float F=.06+.94*pow(1.-max(dot(Ng,Vw),0.),5.); emi=inn*glassK*(1.-F)*(st==3||st==8?vec3(.8,.9,.92):vec3(1.));
      }
      if(st==8){ float fl=step(.985,fract(uv.y/4.2+.5)); emi+=fl*vec3(.5,.62,.8)*.12*uLamp; }
      if(uPass<.5)weather(alb,ro,Nw,vWP,1.-glassK*.6); diffuseColor.rgb=alb; roughnessFactor=ro; metalnessFactor=me;`,
  });
}

/* ------------------------------------------------------------------ GROUND: scanned asphalt / pavers, paint wear, puddles, planar reflections, rain rings, slush */
export function groundMaterial() {
  return patch(std(), {
    key: 'ground', pom: true, vPars: 'attribute vec4 aG; flat varying float vG;', vMain: 'vG=floor(aG.x/16.+.5);',
    fPars: /* glsl */ `flat varying float vG; uniform sampler2DArray uGAlb,uGNor,uGOrm; uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn; uniform vec2 uReflPx; float gPud=0.; float gWet=0.; vec2 gRip=vec2(0.);
      vec2 ripple(vec2 p,float t){ vec2 s=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(k==0?2.6:3.7)+float(k)*7.3; vec2 i=floor(q); vec2 r=h22(i+float(k)*11.); float ph=fract(t*(.9+.5*r.x)+r.y); vec2 f=fract(q)-.5-(r-.5)*.5; float d=length(f); float w=sin((d-ph*.5)*52.)*smoothstep(.07,0.,abs(d-ph*.5))*(1.-ph); s+=f/max(d,.01)*w; } return s; }`,
    fColor: /* glsl */ `
      vec2 w=vWP.xz,gX=dFdx(w),gY=dFdy(w); float dC=length(cameraPosition-vWP); int c=int(vG+.5); float lay=c==1?1.:c==2?2.:c==3?3.:0.; float sc=c==0||c>3?2.7:c==1?1.9:c==2?2.4:1.7; vec2 ruv=w/sc; if(c==1)ruv=mat2(.98,.17,-.17,.98)*ruv; mat2 rt=mat2(1.); if(c==1)rt=mat2(.98,.17,-.17,.98); if(c==3){rt=mat2(.766,.643,-.643,.766);ruv=rt*ruv;}
      if(uUltra>.5&&uPass<.5&&dC<17.&&vWN.y>.5&&c!=6){ float dp=(c==0||c>3?.014:c==3?.02:.012)*(1.-smoothstep(9.,17.,dC)); vec2 sl=-Vw.xz/max(Vw.y,.2); mat2 gm=rt*(exp2(uLodB)/sc); ruv=pom(uGOrm,ruv,gm*gX,gm*gY,lay,rt*sl/sc,dp,int(mix(14.,7.,clamp(Vw.y*1.4,0.,1.)))); }
      vec3 t=texture(uGAlb,vec3(ruv,lay),uLodB).rgb/.4, o=texture(uGOrm,vec3(ruv,lay),uLodB).rgb; vec3 n=texture(uGNor,vec3(ruv,lay),uLodB).xyz*2.-1.; if(lay<.5){ vec2 r2=mat2(.8,.6,-.6,.8)*w/6.1; t=mix(t,texture(uGAlb,vec3(r2,0.),uLodB).rgb/.4,.45); n.xy+= (texture(uGNor,vec3(r2,0.),uLodB).xy*2.-1.)*.5; }
      float dk=uUltra*(1.-smoothstep(2.5,10.,dC)), dro=0.; if(dk>.001){ vec4 dt=texture(uDetail,ruv*(lay<.5?6.3:4.1),uLodB); n.xy+=(dt.xy*2.-1.)*.6*dk; t*=1.+(dt.z-.5)*.55*dk; dro=(dt.w-.5)*.3*dk; }
      float mac=fbm(w*.13), fine=vn(w*1.9); vec3 base=c==1?vec3(.3,.29,.275):c==2?vec3(.25,.245,.24):c==3?vec3(.27,.25,.225):c==7?vec3(.36,.355,.345):vec3(.078,.08,.085); vec3 alb=base*t*(.74+.5*mac); float ro=clamp(.55+.45*o.r+dro,.3,1.); aoK=o.b;
      if(c==0||c==4||c==5){ // patched trenches, oil and tyre polish
        vec2 pg=floor(w/vec2(5.3,3.7)); float pt=h21(pg); vec2 pf=fract(w/vec2(5.3,3.7)); float inb=step(.08,pf.x)*step(pf.x,.85)*step(.15,pf.y)*step(pf.y,.7); if(pt>.8)alb*=mix(1.,.72+.5*fract(pt*31.),inb); alb*=1.-.35*smoothstep(.62,.8,fbm(w*.45+9.)); }
      if(c==4||c==5){ vec3 pc=c==4?vec3(.7,.7,.68):vec3(.72,.44,.05); float wear=fbm(w*3.1)*.7+vn(w*13.)*.3; float k=smoothstep(.72,.45,wear)*(.72+.28*smoothstep(.2,.6,o.g)); alb=mix(alb,pc*(.82+.25*fine)*mix(1.,.8,mac),k*.94); ro=mix(ro,.5,k); n.xy*=mix(1.,.5,k); }
      if(c==6){ vec2 g=fract(w/.15)-.5; float db=smoothstep(.3,.2,length(g)); float vis=1.-smoothstep(.02,.07,fwidth(w.x)); alb=vec3(.66,.43,.045)*(.75+.35*fine)*(1.+.2*db*vis); n=vec3(-g*db*(1.-db)*6.*vis,1.); ro=.6; }
      float up=clamp(vWN.y,0.,1.); float low=fbm(w*.31+4.7)*.6+fbm(w*.09+1.3)*.55; float ht=o.g; gPud=smoothstep(.60,.70,low+(.5-ht)*.12)*uPuddle*up*(c==1||c==2||c==7?.55:1.); if(c==4||c==5||c==6)gPud*=.6; gWet=clamp(uWet*(.72+.5*low)+gPud,0.,1.)*up;
      alb*=mix(1.,c==0?.52:.6,gWet); ro=mix(ro,mix(.34,.2,smoothstep(.3,.8,ht)),gWet); ro=mix(ro,.035,gPud); float nk=mix(1.,.35,gWet)*(1.-gPud*.97)*(1.-smoothstep(14.,70.,dC)*.8);
      if(uRain>.02&&dC<26.&&uPass<.5){ gRip=ripple(w,uTime)*uRain*(1.-dC/26.)*(.25+.75*gPud); }
      vec3 T=vec3(1,0,0),Bt=vec3(0,0,-1); if(up<.5){T=normalize(vec3(vWN.z,0.,-vWN.x));Bt=vec3(0,1,0);} Nw=normalize(vWN+(T*n.x+Bt*n.y)*nk*.85+vec3(gRip.x,0.,gRip.y)*.16*up);
      if(uSnow>.01){ float tr=c==0||c==4||c==5?.55+.45*smoothstep(.35,.65,vn(vec2(w.x*.35,w.y*.35))):1.; if(c==3)tr=.7; float s=smoothstep(.78-.75*uSnow*tr,.95-.55*uSnow*tr,mac*.55+fine*.3+vn(w*6.)*.2)*up; vec3 sn=mix(vec3(.84,.88,.94),vec3(.42,.43,.45),(1.-tr)*.9+.25*(1.-fine)); alb=mix(alb,sn,s*.95); ro=mix(ro,.7,s); gWet*=1.-s*.8; gPud*=1.-s; Nw=normalize(mix(Nw,normalize(vWN+vec3(vn(w*9.)-.5,0.,vn(w*9.+5.)-.5)*.35),s)); aoK=mix(aoK,1.,s); }
      diffuseColor.rgb=alb; roughnessFactor=ro; metalnessFactor=0.;`,
    fLights: /* glsl */ `
      irradiance+=shibIrr(vWP,Nw);
      { vec4 rl=shibLight(vWP+vec3(0,.6,0),normalize(reflect(-Vw,Nw)+vec3(0,.3,0))); vec3 amb=mix(uSkyHor,uSkyUp,.35)*rl.w+rl.rgb*uNight*.35; radiance+=amb;
        if(uReflOn>.5&&vWN.y>.5){ vec4 rc=uReflMat*vec4(vWP.x,0.,vWP.z,1.); vec2 ru=rc.xy/rc.w; float dist=length(cameraPosition-vWP); vec2 pert=(Nw.xz-vWN.xz)*vec2(.09,.24)/(1.+dist*.045); ru+=pert; float rr=mix(material.roughness,.05,gPud); float lod=clamp(rr*rr*16.+dist*.004*rr,0.,5.); float st=(.006+.085*rr)*(1.-gPud*.92); vec3 s=vec3(0.); float ws=0.; float jit=h21(gl_FragCoord.xy)-.5; int N=uHQ>.5?8:4; for(int i=0;i<8;i++){ if(i>=N)break; float f=(float(i)+.5+jit*.8)/float(N)*2.-1.; float g=exp(-f*f*2.2); vec3 q=textureLod(uRefl,clamp(ru+vec2(f*.12*st*sin(float(i)*2.4),f*st),.002,.998),lod).rgb; s+=min(q,vec3(6.))*g; ws+=g; } s/=ws; radiance=mix(radiance,s,mix(.25,1.,gWet)); } }`,
    fEnd: `if(gWet>.0){ outgoingLight+=vec3(0.); }`,
  });
}

/* ------------------------------------------------------------------ PEOPLE: procedural gait in the vertex stage, photographic faces, garment dyes */
export const GAIT = /* glsl */ `
attribute vec4 aH; attribute vec4 iPos; attribute vec4 iAnim; attribute vec4 iTop; attribute vec4 iBot; attribute vec4 iMisc; varying vec4 vTopC; varying vec4 vBotC; varying vec4 vMisc; varying vec3 vRest; varying float vReg; varying float vFade;
vec2 r2(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(v.x*c-v.y*s,v.x*s+v.y*c);} // (y,z)
void gaitAt(inout vec3 p,inout vec3 n,float ph,vec4 P){
  float lim=floor(aH.y/16.+.5); float am=iAnim.y,pose=iAnim.z;
  float s=lim==4.||lim==2.?1.:-1.; float A=.44*am; float yR=p.y;
  if(lim==4.||lim==5.){ float f=ph+(s>0.?0.:3.14159); float th=A*sin(f)+.04*am; float kn=am*(.12+.95*pow(max(0.,cos(f-.35)),1.6)); float wk=1.-smoothstep(.41,.54,yR); vec2 q=r2(vec2(p.y-.475,p.z),kn*wk); vec2 m=r2(n.yz,kn*wk); p.y=q.x+.475;p.z=q.y;n.yz=m; float wh=1.-smoothstep(.78,.97,yR); q=r2(vec2(p.y-.9,p.z),-th*wh); m=r2(n.yz,-th*wh); p.y=q.x+.9;p.z=q.y;n.yz=m; float ft=1.-smoothstep(.06,.13,yR); p.y+=ft*max(0.,-sin(f))*.0; }
  if(lim==6.){ float w=clamp((.96-yR)/.5,0.,1.); float side=smoothstep(-.11,.11,p.x); float th=mix(A*sin(ph+3.14159),A*sin(ph),side)*w*.72; vec2 q=r2(vec2(p.y-.95,p.z),-th); p.y=q.x+.95;p.z=q.y; n.yz=r2(n.yz,-th); p.z+=.02*w*sin(ph*2.+p.x*9.)*am; }
  float up=smoothstep(.86,1.2,yR);
  if(lim==2.||lim==3.){ float f=ph+(s>0.?3.14159:0.); float sh=A*.72*sin(f), el=.22+.3*max(0.,sin(f))*am; float ab=0.; bool rt=lim==3.; if(rt&&pose>.5&&pose<1.5){sh=.42;el=1.72;ab=.22;} if(rt&&pose>1.5&&pose<2.5){sh=.34;el=1.62;ab=.16;} if(pose>2.5){sh=.3;el=1.25;ab=.3;}
    float we=1.-smoothstep(1.06,1.17,yR); vec2 q=r2(vec2(p.y-1.115,p.z),-el*we); vec2 m=r2(n.yz,-el*we); p.y=q.x+1.115;p.z=q.y;n.yz=m; float ws=1.-smoothstep(1.34,1.44,yR); q=r2(vec2(p.y-1.395,p.z),-sh*ws); m=r2(n.yz,-sh*ws); p.y=q.x+1.395;p.z=q.y;n.yz=m; p.x-=s*ab*we*.55*clamp((1.2-yR)*3.,0.,1.); }
  if(lim==1.){ float pit=pose>.5&&pose<1.5?.42:.05; float yw=.35*sin(uTimeV*.35+iMisc.w*40.)*(1.-am)+.0; vec2 q=r2(vec2(p.y-1.49,p.z),pit); p.y=q.x+1.49;p.z=q.y;n.yz=r2(n.yz,pit); q=r2(p.zx,yw);p.z=q.x;p.x=q.y; m2: ; vec2 k=r2(n.zx,yw);n.z=k.x;n.x=k.y; }
  float tw=.085*am*sin(ph)*mix(-1.,1.,up); vec2 g=r2(p.zx,tw); p.z=g.x;p.x=g.y; g=r2(n.zx,tw); n.z=g.x;n.x=g.y; p.z+=.03*am*up*(p.y-.9); p.y+=am*(.022*cos(ph*2.+.6)-.024)+(1.-am)*.004*sin(uTimeV*1.6+iMisc.w*20.)*up; p.x+=.018*am*cos(ph)+(1.-am)*.02*sin(uTimeV*.4+iMisc.w*30.)*smoothstep(.1,1.,p.y);
  p*=iMisc.z; float a=P.w; float c=cos(a),sn=sin(a); p=vec3(p.x*c+p.z*sn,p.y,-p.x*sn+p.z*c)+P.xyz; n=vec3(n.x*c+n.z*sn,n.y,-n.x*sn+n.z*c); }
void gait(inout vec3 p,inout vec3 n){ vRest=p; vReg=floor(aH.x/16.+.5); vTopC=iTop; vBotC=iBot; vMisc=iMisc; vFade=iAnim.w; gaitAt(p,n,iAnim.x,iPos); }
`.replace('m2: ; ', '');
const VP = 'uniform float uTimeV;'; export const uTimeV = { value: 0 };
export function personMaterial() {
  return patch(std({ side: THREE.DoubleSide }), {
    key: 'person', uniforms: { uTimeV }, vPrev: '{ vec3 pp=position,pn=normal; gaitAt(pp,pn,iAnim.x+iPrv.w,iPos+vec4(iPrv.x,0.,iPrv.y,iPrv.z)); vPP=pp; }', vPars: 'attribute vec4 iPrv;' + VP + GAIT, vNormal: 'vec3 gp=position; gait(gp,objectNormal);', vMain: 'transformed=gp;',
    fPars: /* glsl */ `varying vec4 vTopC,vBotC,vMisc; varying vec3 vRest; varying float vReg,vFade; uniform sampler2D uFaces; const vec3 SK[8]=vec3[8](vec3(.62,.405,.325),vec3(.6,.39,.31),vec3(.6,.385,.31),vec3(.61,.395,.305),vec3(.56,.335,.255),vec3(.53,.3,.225),vec3(.49,.27,.2),vec3(.51,.29,.21)); ${WEATHER}`,
    fColor: /* glsl */ `
      if(vFade<.995&&h21(floor(gl_FragCoord.xy))>vFade)discard; if(!gl_FrontFacing)Nw=-Nw; int r=int(vReg+.5); int fi=int(vMisc.x+.5); vec3 sk=SK[fi]; vec3 alb=vec3(.3); float ro=.8; vec3 R=vRest;
      float fold=(vn(vec2(R.x*13.+vMisc.w*50.,R.y*7.))-.5)+(vn(vec2(R.x*31.+R.z*17.,R.y*19.))-.5)*.5; float weave=1.;
      if(r==1){alb=vTopC.rgb;} else if(r==2){alb=vBotC.rgb;} else if(r==3){alb=mix(vec3(.02),vec3(.62),step(.72,fract(vMisc.w*7.3)));ro=.45;fold*=.2;} else if(r==4){float hv=vMisc.y; alb=hv>.86?vec3(.2,.11,.055):hv>.8?vec3(.34,.33,.32):hv>.74?vec3(.36,.24,.12):vec3(.016,.013,.012); float st=vn(vec2(atan(R.x,R.z+.02)*34.,R.y*5.)); alb*=.65+.9*st; ro=.42+.2*st; fold=(st-.5)*.7;}
      else if(r==5){alb=mix(vec3(.025,.024,.026),mix(vec3(.22,.12,.06),vec3(.42,.36,.27),fract(vMisc.w*3.7)),step(.55,fract(vMisc.w*5.1)));ro=.55;fold*=.4;} else if(r==7){alb=vec3(.74,.74,.73);} else if(r==8){alb=mix(sk*.9,vec3(.02,.02,.024),step(.45,fract(vMisc.w*9.1)));ro=.6;fold*=.15;} else {alb=sk;ro=.5;fold=0.;}
      if(r==6){ vec2 uv=vec2(.5+R.x/.166,(170.+(1.613-R.y)*1690.)/373.); vec2 e=(uv-vec2(.5,.565))/vec2(.355,.44); float mk=(1.-smoothstep(.72,1.,length(e)))*smoothstep(.1,.45,normalize(vWN).y*0.+R.z*11.); vec2 cell=vec2(mod(float(fi),4.),floor(float(fi)/4.)); vec3 f=texture(uFaces,(cell+clamp(uv,.01,.99))/vec2(4.,2.),uLodB).rgb*.80; alb=mix(sk,f,mk); ro=mix(.5,.42,mk); }
      if(r==1||r==2){ float wv=vn(R.xy*vec2(420.,420.)); alb*=.84+.3*wv*(1.-smoothstep(2.,9.,length(cameraPosition-vWP))); ro=.84; float pat=vTopC.a; if(r==1&&pat>.86){float s=step(.5,fract(R.y*21.));alb=mix(alb,vec3(.7),s*.85);} else if(r==1&&pat>.8){vec2 g=abs(fract(R.xy*vec2(12.,12.))-.5);alb*=.6+.7*step(.34,max(g.x,g.y));} }
      alb*=.55+.45*smoothstep(-.45,.2,fold+.25); Nw=normalize(Nw+vec3(fold*.5,fold*.22,fold*.3)*(r==4?.5:.8)); aoK=.55+.45*smoothstep(0.,1.05,R.y); if(r==2&&R.y>.6)aoK*=.8; weather(alb,ro,Nw,vWP,r==6||r==0?0.:.35); diffuseColor.rgb=alb; roughnessFactor=ro; metalnessFactor=0.;`,
    fEnd: `{ float rim=pow(1.-max(dot(Nw,Vw),0.),3.); outgoingLight+=diffuseColor.rgb*rim*(shibLight(vWP,-Vw).rgb*uNight*.25+uSkyHor*.12); }`,
  });
}
export function personDepth() { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => { s.uniforms.uTimeV = uTimeV; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VP + GAIT).replace('#include <begin_vertex>', 'vec3 transformed=position; vec3 gn=vec3(0.,1.,0.); gait(transformed,gn);'); }; m.customProgramCacheKey = () => 'personDepth'; return m; }

/* ------------------------------------------------------------------ UMBRELLA (clear vinyl or fabric) */
export function umbrellaMaterial() {
  return patch(std({ side: THREE.DoubleSide, transparent: true, depthWrite: true, roughness: 0.2 }), {
    key: 'umb', vPrev: '{ vec3 l0=vWP-iPos.xyz; float cs=cos(iPrv.z),sn=sin(iPrv.z); vPP=vec3(l0.x*cs+l0.z*sn,l0.y,-l0.x*sn+l0.z*cs)+iPos.xyz+vec3(iPrv.x,0.,iPrv.y); }', vPars: 'attribute vec4 iPrv; attribute vec4 aH; attribute vec4 iPos; attribute vec4 iUmb; varying vec4 vU; varying float vR; varying vec3 vL;', vNormal: `vec3 gp=position; vR=floor(aH.x/16.+.5); vU=iUmb; vL=position; { float o=iUmb.w; if(vR<.5||(vR>.5&&vR<1.5&&position.y>-.4&&length(position.xz)>.02)){ gp.xz*=mix(.07,1.,o); gp.y=mix(-.02-length(position.xz)*1.25,gp.y,o);} gp*=1.02; gp+=vec3(-.13,1.985,.2); float a=iPos.w,c=cos(a),s=sin(a); gp=vec3(gp.x*c+gp.z*s,gp.y,-gp.x*s+gp.z*c)+iPos.xyz; objectNormal=vec3(objectNormal.x*c+objectNormal.z*s,objectNormal.y,-objectNormal.x*s+objectNormal.z*c); }`, vMain: 'transformed=gp;',
    fPars: 'varying vec4 vU; varying float vR; varying vec3 vL;', fColor: /* glsl */ `if(!gl_FrontFacing)Nw=-Nw; float a=1.; vec3 alb=vU.rgb; float ro=.35; if(vR>.5){alb=vR>1.5?vec3(.03):vec3(.62);ro=.3;} else if(vU.r>.9){ float F=pow(1.-abs(dot(Nw,Vw)),2.); a=.2+.45*F; alb=vec3(.85,.9,.93); ro=.08; float rim=smoothstep(.49,.515,length(vL.xz)); a=max(a,rim*.75); if(uRain>.05){vec2 g=vL.xz*46.;vec2 i=floor(g);float d=length(fract(g)-.5-(h22(i)-.5)*.5);a+=.35*smoothstep(.26,.1,d)*step(.45,h21(i));} } else {ro=.55; alb*=.9+.2*step(.5,fract(atan(vL.x,vL.z)*1.2732)); } if(vU.w<.03)discard; diffuseColor=vec4(alb,a); roughnessFactor=ro;`,
  });
}

/* ------------------------------------------------------------------ FOLIAGE with seasonal pigment */
export const uLeaf = { value: new THREE.Vector4(0.2, 0.35, 0.08, 1) }, uLeaf2 = { value: new THREE.Vector4(0.2, 0.35, 0.08, 0) }, uWind = { value: 0.3 }; // rgb + density | alt rgb + blossom mix
const LEAFV = `attribute vec4 aS; attribute float iSeed; varying vec2 vUvL; varying float vSd; uniform vec4 uLeaf; uniform float uWind,uTimeV;`; const LEAFM = `vUvL=uv; vSd=fract(aS.x/255.+iSeed); { float k=step(vSd,uLeaf.w); vec3 wp=(instanceMatrix*vec4(transformed,1.)).xyz; transformed+=vec3(sin(uTimeV*1.7+wp.x*.7+wp.z*.4),.35*sin(uTimeV*2.3+wp.x),cos(uTimeV*1.3+wp.z*.6))*uWind*.09*(uv.x-.2); transformed*=k; }`;
export function leafMaterial(uKind: { value: number }) {
  return patch(std({ side: THREE.DoubleSide, roughness: 0.75, alphaTest: 0.5 }), {
    key: 'leaf', reactive: '.12', uniforms: { uLeaf, uLeaf2, uWind, uTimeV, uKind }, vPars: LEAFV, vMain: LEAFM, fPars: 'varying vec2 vUvL; varying float vSd; uniform sampler2D uFoliage; uniform vec4 uLeaf,uLeaf2; uniform float uKind;',
    fColor: /* glsl */ `float bl=uLeaf2.w*uKind; float pick=step(h11(vSd*13.7),bl); vec4 t=texture(uFoliage,vec2((vUvL.x+pick)*.5,vUvL.y),uLodB); if(t.a<.42)discard; float l=dot(t.rgb,vec3(.33)); vec3 g=mix(uLeaf.rgb,uLeaf2.rgb,smoothstep(.25,.8,h11(vSd*5.1)))*(.55+.95*l)*(.75+.5*h11(vSd*31.)); vec3 pk=t.rgb*vec3(.93,.72,.78); diffuseColor=vec4(mix(g,pk,pick),1.); roughnessFactor=.7; if(!gl_FrontFacing)Nw=normalize(mix(-Nw,Nw,.6)); float up=clamp(Nw.y*.5+.5,0.,1.); aoK=.5+.5*up; if(uSnow>.05)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.88,.93),uSnow*.6*up);`,
    fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*max(0.,dot(-Vw,uSunDir))*uFogSun*.5;',
  });
}
export function leafDepth() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uLeaf, uWind, uTimeV, uFoliage: G.uFoliage }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + LEAFV).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + LEAFM); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvL; varying float vSd; uniform sampler2D uFoliage;').replace('#include <map_fragment>', 'if(texture2D(uFoliage,vec2(vUvL.x*.5,vUvL.y)).a<.42)discard;'); }; m.customProgramCacheKey = () => 'leafDepth'; return m; }
