import * as THREE from 'three';
import type { RayLighting } from './raylighting';
import { RESOLVED, TemporalResolve } from './tsr';
import { Volumetrics } from './volumetric';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mat = (u: any, f: string, d: any = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + f, depthTest: false, depthWrite: false, defines: d });
/** View position of the depth texel nearest to a uv. Half-resolution passes sit exactly on the corner between four full-resolution
 * texels, where nearest filtering picks a row at random; on a street seen at a grazing angle that is centimetres of false depth and shows
 * up as dark horizontal bands. Bias, snap, and rebuild the position from the texel that was really read. */
const VIEWPOS = 'vec3 vp(vec2 u){ivec2 mx=textureSize(tD,0),t=clamp(ivec2(floor(u*vec2(mx)+.25)),ivec2(0),mx-1);float z=texelFetch(tD,t,0).x;vec4 v=uPI*vec4((vec2(t)+.5)/vec2(mx)*2.-1.,z*2.-1.,1.);return v.xyz/v.w;}';
/** colour grade, vignette, ACES and grain, shared by both output paths */
const LW = 96, LH = 54;
const GRADE = /* glsl */ `float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1);c*=mix(vec3(1.),vec3(1.055,1.,.93),uWarm);c=mix(c,c*vec3(.93,.985,1.09),uNt*.55*(1.-smoothstep(.0,.35,l)));vec2 q=vUv-.5;c*=1.-dot(q,q)*.42;gl_FragColor=vec4(c*uFade,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453);gl_FragColor.rgb+=(g-.5)*.016*(1.-gl_FragColor.rgb*.6);`;
export interface PostInput { cam: THREE.PerspectiveCamera; time: number; warm: number; night: number; fade: number; sun: any; prevFromView: THREE.Matrix4; still: boolean }
/** HDR frame graph.
 * temporal: jittered scene + motion -> GTAO, traced light, volumetrics -> temporal super resolution -> bloom -> sharpened ACES output
 * classic:  MSAA scene -> SSAO -> bloom -> ACES with edge AA */
export class Post {
  ray: RayLighting | null = null; /** strength of the screen-space bounce */ gi = 1; /** exposure: target log2 luminance, how far to adapt, local lift of shadows, of highlights */ key = new THREE.Vector4(-2.55, 0.55, 0.22, 0.1); private lum: THREE.WebGLRenderTarget[] = []; private eye: THREE.WebGLRenderTarget[] = []; private eyeT = -1; main!: THREE.WebGLRenderTarget; ao!: THREE.WebGLRenderTarget; ao2!: THREE.WebGLRenderTarget; lit!: THREE.WebGLRenderTarget; pyr: THREE.WebGLRenderTarget[] = []; q = new FullScreenQuad(); hq = true; temporal = false; /** input (render) size */ w = 1; h = 1; /** output size */ ow = 1; oh = 1; tsr: TemporalResolve; vol: Volumetrics; sharp = 0.55; volumetric = true;
  mAO = mat({ tD: { value: null }, uPI: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uR: { value: 0.85 } }, /* glsl */ `
    uniform highp sampler2D tD;uniform mat4 uPI,uP;uniform vec2 uPx;uniform float uR; ${VIEWPOS}
    void main(){float z=texture2D(tD,vUv).x;if(z>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=vp(vUv);if(-p.z>120.){gl_FragColor=vec4(1.);return;}
      vec3 r=vp(vUv+vec2(uPx.x,0.))-p,l=p-vp(vUv-vec2(uPx.x,0.)),t=vp(vUv+vec2(0.,uPx.y))-p,b=p-vp(vUv-vec2(0.,uPx.y));vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t.z)<abs(b.z)?t:b;vec3 n=normalize(cross(dx,dy));
      float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;float ao=0.;float sr=clamp(uR*uP[1][1]*.5/-p.z,.004,.16);float asp=uPx.x/uPx.y;
      for(int i=0;i<NS;i++){float f=(float(i)+.5)/float(NS);float a=an+float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*sr*f*vec2(asp,1.);vec3 v=vp(vUv+o)-p;float d=length(v);ao+=max(0.,dot(n,v)/(d+.001)-.09)*(1.-smoothstep(uR*.6,uR*1.5,d));}
      ao=1.-ao*2.1/float(NS);gl_FragColor=vec4(mix(clamp(ao,0.,1.),1.,smoothstep(60.,120.,-p.z)));}`, { NS: 11 });
  /** ground-truth ambient occlusion: horizon search in two rotating slices, integrated against the cosine lobe */
  mGT = mat({ tD: { value: null }, uPI: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uR: { value: 1.6 }, uFr: { value: 0 } }, /* glsl */ `
    uniform highp sampler2D tD;uniform mat4 uPI,uP;uniform vec2 uPx;uniform float uR,uFr; ${VIEWPOS}
    void main(){float z=texture2D(tD,vUv).x;if(z>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=vp(vUv);if(-p.z>140.){gl_FragColor=vec4(1.);return;}
      vec3 r=vp(vUv+vec2(uPx.x,0.))-p,l=p-vp(vUv-vec2(uPx.x,0.)),t=vp(vUv+vec2(0.,uPx.y))-p,b=p-vp(vUv-vec2(0.,uPx.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b)),v=normalize(-p);
      float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uFr,vec2(.06711056,.00583715)))),ig2=fract(ig*7.13+uFr*.618034);float R=uR*(1.+.04*-p.z);float sr=clamp(R*uP[1][1]*.5/-p.z,uPx.y*5.,.22);float vis=0.;
      for(int s=0;s<2;s++){float ph=(float(s)+ig)*1.5707963;vec2 om=vec2(cos(ph),sin(ph));vec3 dr=vec3(om,0.),od=dr-dot(dr,v)*v,ax=normalize(cross(dr,v)),pn=n-ax*dot(n,ax);float pl=max(length(pn),1e-4);float cn=clamp(dot(pn,v)/pl,-1.,1.),na=sign(dot(od,pn))*acos(cn);
        for(int k=0;k<2;k++){float sd=k==0?-1.:1.;float low=cos(na+sd*1.5707963),hc=low;
          for(int i=0;i<5;i++){float f=(float(i)+ig2)/5.;vec2 o=om*sd*(sr*f*f+uPx.y*1.5)*vec2(uPx.x/uPx.y,1.);vec3 q=vp(vUv+o)-p;float dl=length(q);float c=dot(q,v)/max(dl,1e-4);hc=max(hc,mix(low,c,clamp(1.-(dl-R*.35)/(R*.65),0.,1.)));}
          float h=na+clamp(sd*acos(clamp(hc,-1.,1.))-na,-1.5707963,1.5707963);vis+=pl*.25*(cn+2.*h*sin(na)-cos(2.*h-na));}}
      vis=clamp(vis*.5,0.,1.);gl_FragColor=vec4(mix(pow(vis,1.35),1.,smoothstep(70.,140.,-p.z)));}`);
  /** ground-truth occlusion and one bounce of light from everything on screen, in one horizon search. Whenever a sample raises the
   * horizon, the arc between the old and the new horizon sees that sample: its radiance fills exactly this part of the hemisphere. */
  mGI = mat({ tD: { value: null }, tC: { value: null }, uPI: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uR: { value: 1.6 }, uRg: { value: 7 }, uFr: { value: 0 }, uMax: { value: 8 } }, /* glsl */ `
    uniform highp sampler2D tD,tC;uniform mat4 uPI,uP;uniform vec2 uPx;uniform float uR,uRg,uFr,uMax; ${VIEWPOS}
    vec3 rad(vec2 u){vec3 c=max(texture2D(tC,u).rgb,vec3(0.));float m=max(c.r,max(c.g,c.b));return m<1e5?c*min(1.,uMax/max(m,1e-4)):vec3(0.);}
    void main(){float z=texture2D(tD,vUv).x;if(z>=.99999){gl_FragColor=vec4(0.,0.,0.,1.);return;}vec3 p=vp(vUv);if(-p.z>220.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
      vec3 r=vp(vUv+vec2(uPx.x,0.))-p,l=p-vp(vUv-vec2(uPx.x,0.)),t=vp(vUv+vec2(0.,uPx.y))-p,b=p-vp(vUv-vec2(0.,uPx.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b)),v=normalize(-p);
      float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uFr,vec2(.06711056,.00583715)))),ig2=fract(ig*7.13+uFr*.618034);float far=1.+.04*-p.z,R=uR*far,Rg=uRg*far;float sa=clamp(R*uP[1][1]*.5/-p.z,uPx.y*5.,.22),sg=clamp(Rg*uP[1][1]*.5/-p.z,uPx.y*8.,.42);float vis=0.;vec3 gi=vec3(0.);
      for(int s=0;s<NSL;s++){float ph=(float(s)+ig)*3.14159265/float(NSL);vec2 om=vec2(cos(ph),sin(ph));vec3 dr=vec3(om,0.),od=dr-dot(dr,v)*v,ax=normalize(cross(dr,v)),pn=n-ax*dot(n,ax);float pl=max(length(pn),1e-4);float cn=clamp(dot(pn,v)/pl,-1.,1.),na=sign(dot(od,pn))*acos(cn),sn=sin(na);
        #define ARC(c) (na+clamp(sd*acos(clamp(c,-1.,1.))-na,-1.5707963,1.5707963))
        #define INT(h) (cn+2.*(h)*sn-cos(2.*(h)-na))
        for(int k=0;k<2;k++){float sd=k==0?-1.:1.;float low=cos(na+sd*1.5707963),hc=low,hg=low,ig0=INT(ARC(low));
          for(int i=0;i<NST;i++){float f=(float(i)+ig2)/float(NST);float len=sg*f*f+uPx.y*1.5;vec2 o=om*sd*len*vec2(uPx.x/uPx.y,1.),u=vUv+o;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;vec3 q=vp(u)-p;float dl=length(q);float c=dot(q,v)/max(dl,1e-4);
            if(len<sa*1.05)hc=max(hc,mix(low,c,clamp(1.-(dl-R*.35)/(R*.65),0.,1.)));
            float cg=mix(low,c,clamp(1.3-dl/Rg,0.,1.));if(cg>hg){hg=cg;float in1=INT(ARC(hg));gi+=rad(u)*max(0.,ig0-in1)*pl*.25;ig0=in1;}}
          vis+=pl*.25*INT(ARC(hc));}}
      vis=clamp(vis/float(NSL),0.,1.);gl_FragColor=vec4(gi/float(NSL),mix(pow(vis,1.35),1.,smoothstep(70.,140.,-p.z)));}`, { NSL: 2, NST: 9 });
  mBl = mat({ tA: { value: null }, tD: { value: null }, uD: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() } }, /* glsl */ `uniform sampler2D tA;uniform highp sampler2D tD;uniform vec2 uD,uNF;float lz(vec2 u){float z=texture2D(tD,u+.25/vec2(textureSize(tD,0))).x*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}void main(){float z=lz(vUv),w=0.;vec4 s=vec4(0.);for(int i=-3;i<=3;i++){vec2 u=vUv+uD*float(i);float k=exp(-abs(lz(u)-z)/(z*.02+.05))*(1.-abs(float(i))*.2);s+=texture2D(tA,u)*k;w+=k;}gl_FragColor=s/w;}`);
  /** adds screen-space and traced lighting to the raw scene, still at input resolution so the resolve can clean it up */
  mLit = mat({ tM: { value: null }, uGi: { value: 1 }, tC: { value: null }, tA: { value: null }, tV: { value: null }, tRT: { value: null }, tD: { value: null }, uRT: { value: 0 }, uV: { value: 0 }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uE: { value: 1 } }, /* glsl */ `
    uniform highp sampler2D tC,tA,tV,tRT,tD,tM;uniform float uRT,uV,uE,uGi;vec3 alb(){float k=texelFetch(tM,ivec2(gl_FragCoord.xy),0).a-2.;if(k<-.5)return vec3(.3);k=floor(k+.5);vec3 q=vec3(floor(k/128.),floor(mod(k,128.)/8.),mod(k,8.))/vec3(7.,15.,7.);return q*q;}uniform vec2 uPx,uNF;float lz(vec2 u){float z=texture2D(tD,u+.25/vec2(textureSize(tD,0))).x*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
    void main(){vec3 c=max(texture2D(tC,vUv).rgb,vec3(0.));if(!(c.r+c.g+c.b<1e5))c=vec3(0.);float lum=dot(c,vec3(.25,.6,.15));
      // depth-aware upsample of the half-resolution buffers
      vec2 hp=vUv/(uPx*2.)-.5,b=floor(hp),f=hp-b;float z=lz(vUv),ws=0.;vec4 v=vec4(0.),ag=vec4(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 o=vec2(x,y),u=(b+o+.5)*uPx*2.;vec2 k=mix(1.-f,f,o);float w=(k.x*k.y+.02)*exp(-abs(lz(u)-z)/(z*.03+.06))+1e-5;ag+=texture2D(tA,u)*w;v+=texture2D(tV,u)*w;ws+=w;}ag/=ws;v/=ws;float ao=ag.a;
      // coloured multi-bounce: bright surfaces do not go grey in the corners
      vec3 al=clamp(c/(lum+.25),.12,.85);vec3 A=2.0404*al-.3324,B=-4.7951*al+.6417,C=2.7552*al+.6903;vec3 mb=max(vec3(ao),((ao*A+B)*ao+C)*ao);c*=mix(vec3(1.),mb,1.-smoothstep(.5,1.6,lum*uE));c+=ag.rgb*min(alb(),vec3(.85))*uGi;
      if(uRT>.5){vec4 rt=texture2D(tRT,vUv);c*=mix(1.,rt.a,.6*(1.-smoothstep(.7,2.,lum)));c+=rt.rgb*clamp(c/(lum+.18),.1,.8)*.6;}
      if(uV>.5)c+=v.rgb;gl_FragColor=vec4(c,1.);}`);
  /** log luminance of the finished frame on a coarse grid: r = itself, later blurred into the base layer of the local exposure */
  mLum = mat({ tC: { value: null } }, /* glsl */ `uniform highp sampler2D tC;${RESOLVED} void main(){vec2 px=vec2(1./float(LW),1./float(LH));float s=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec3 c=resolved(texture2D(tC,vUv+(vec2(x,y)-1.5)*.25*px).rgb);s+=log2(clamp(dot(c,vec3(.2126,.7152,.0722)),.0015,12.));}gl_FragColor=vec4(s/16.,0.,0.,1.);}`, { LW, LH });
  mLb = mat({ tC: { value: null }, uD: { value: new THREE.Vector2() } }, 'uniform highp sampler2D tC;uniform vec2 uD;void main(){float s=0.,w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)/18.);s+=texture2D(tC,vUv+uD*float(i)).x*k;w+=k;}gl_FragColor=vec4(s/w,0.,0.,1.);}');
  /** eye adaptation: weighted mean of the grid, eased over time */
  mAd = mat({ tC: { value: null }, tP: { value: null }, uK: { value: 1 } }, 'uniform highp sampler2D tC,tP;uniform float uK;void main(){float s=0.,w=0.;for(int y=0;y<9;y++)for(int x=0;x<16;x++){vec2 u=(vec2(x,y)+.5)/vec2(16.,9.);vec2 q=u-vec2(.5,.46);float k=exp(-dot(q,q)*3.);float l=clamp(texture2D(tC,u).x,-7.,1.8);s+=l*k;w+=k;}s/=w;float p=texture2D(tP,vec2(.5)).x;gl_FragColor=vec4(mix(p,s,uK),0.,0.,1.);}');
  mPre = mat({ tC: { value: null }, uE: { value: 1 }, uT: { value: 0 }, uPx: { value: new THREE.Vector2() } }, /* glsl */ `uniform sampler2D tC;uniform float uE,uT;uniform vec2 uPx;${RESOLVED}vec3 k(vec2 o){vec3 c=texture2D(tC,vUv+o*uPx).rgb;c=min(uT>.5?resolved(c):c*uE,vec3(24.));float l=max(c.r,max(c.g,c.b));float t=smoothstep(TH,TH+1.6,l);c*=t;return c/(1.+l*.35);}void main(){gl_FragColor=vec4((k(vec2(-1.))+k(vec2(1.,-1.))+k(vec2(-1.,1.))+k(vec2(1.)))*.25,1.);}`, { TH: '1.35' });
  mDn = mat({ tC: { value: null }, uPx: { value: new THREE.Vector2() } }, 'uniform sampler2D tC;uniform vec2 uPx;void main(){vec3 s=texture2D(tC,vUv).rgb*4.;s+=texture2D(tC,vUv+uPx).rgb+texture2D(tC,vUv-uPx).rgb+texture2D(tC,vUv+uPx*vec2(1.,-1.)).rgb+texture2D(tC,vUv-uPx*vec2(1.,-1.)).rgb;gl_FragColor=vec4(s/8.,1.);}');
  mUp = mat({ tC: { value: null }, tB: { value: null }, uPx: { value: new THREE.Vector2() } }, 'uniform sampler2D tC,tB;uniform vec2 uPx;void main(){vec3 s=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.7854;s+=texture2D(tC,vUv+vec2(cos(a),sin(a))*uPx*1.5).rgb;}gl_FragColor=vec4(texture2D(tB,vUv).rgb+s/8.*.8,1.);}');
  mFin = mat({ tC: { value: null }, tA: { value: null }, tB: { value: null }, tRT: { value: null }, uRT: { value: 0 }, uPx: { value: new THREE.Vector2() }, uAO: { value: 1 }, uBloom: { value: 0.1 }, uTime: { value: 0 }, uWarm: { value: 0 }, uHQ: { value: 1 }, uFade: { value: 1 }, uNt: { value: 0 } }, /* glsl */ `
    uniform sampler2D tC,tA,tB,tRT;uniform float uRT;uniform vec2 uPx;uniform float uAO,uBloom,uTime,uWarm,uHQ,uFade,uNt; float lu(vec3 c){float l=dot(c,vec3(.25,.6,.15));return sqrt(l/(1.+l));}
    vec3 aa(vec2 u){vec3 m=texture2D(tC,u).rgb;if(uHQ<.5)return m;vec3 a=texture2D(tC,u+vec2(-1.,-1.)*uPx).rgb,b=texture2D(tC,u+vec2(1.,-1.)*uPx).rgb,c=texture2D(tC,u+vec2(-1.,1.)*uPx).rgb,d=texture2D(tC,u+uPx).rgb;float lm=lu(m),la=lu(a),lb=lu(b),lc=lu(c),ld=lu(d);float mn=min(lm,min(min(la,lb),min(lc,ld))),mx=max(lm,max(max(la,lb),max(lc,ld)));if(mx-mn<max(.035,mx*.12))return m+(m-(a+b+c+d)*.25)*.18;
      vec2 dr=vec2(-((la+lb)-(lc+ld)),(la+lc)-(lb+ld));float rd=max((la+lb+lc+ld)*.03125,.0078);dr=clamp(dr/(min(abs(dr.x),abs(dr.y))+rd),-6.,6.)*uPx;vec3 r1=.5*(texture2D(tC,u+dr*(1./3.-.5)).rgb+texture2D(tC,u+dr*(2./3.-.5)).rgb);vec3 r2=r1*.5+.25*(texture2D(tC,u-dr*.5).rgb+texture2D(tC,u+dr*.5).rgb);float l2=lu(r2);return l2<mn||l2>mx?r1:r2;}
    void main(){vec3 c=max(aa(vUv),vec3(0.));if(uHQ>.5){float o=texture2D(tA,vUv).x;float l=dot(c,vec3(.3,.6,.1));c*=mix(1.,o,uAO*(1.-smoothstep(.5,1.6,l*toneMappingExposure)));c+=texture2D(tB,vUv).rgb*uBloom/toneMappingExposure;}
      if(uRT>.5){vec4 rt=texture2D(tRT,vUv);float lum=dot(c,vec3(.25,.6,.15));c*=mix(1.,rt.a,.72*(1.-smoothstep(.7,2.,lum)));c+=rt.rgb*clamp(c/(lum+.18),.1,.8)*.45;}
      ${GRADE}}`);
  /** output of the temporal path: contrast-adaptive sharpening in a bounded space, bloom, grade */
  mOut = mat({ tC: { value: null }, tB: { value: null }, uBloom: { value: 0.1 }, uTime: { value: 0 }, uWarm: { value: 0 }, uFade: { value: 1 }, uNt: { value: 0 }, uSharp: { value: 0.5 }, tL: { value: null }, tE: { value: null }, uKey: { value: new THREE.Vector4() } }, /* glsl */ `
    uniform highp sampler2D tC,tL,tE;uniform sampler2D tB;uniform vec4 uKey;uniform float uBloom,uTime,uWarm,uFade,uNt,uSharp;ivec2 mx;${RESOLVED}
    vec3 tap(ivec2 o){return texelFetch(tC,clamp(ivec2(gl_FragCoord.xy)+o,ivec2(0),mx),0).rgb;}
    void main(){mx=textureSize(tC,0)-1;vec3 e=tap(ivec2(0)),b=tap(ivec2(0,1)),d=tap(ivec2(-1,0)),f=tap(ivec2(1,0)),h=tap(ivec2(0,-1));vec3 lo=min(min(b,d),min(f,h)),hi=max(max(b,d),max(f,h));
      vec3 h0=min(lo,e)/max(4.*hi,1e-4),h1=(1.-max(hi,e))/min(4.*lo-4.,-1e-4);vec3 lb=max(-h0,h1);float lobe=max(-.1875,min(max(lb.r,max(lb.g,lb.b)),0.))*uSharp;vec3 c=clamp(((b+d+f+h)*lobe+e)/(4.*lobe+1.),0.,.9985);
      c=(resolved(c)+texture2D(tB,vUv).rgb*uBloom)/toneMappingExposure;
      /* the eye settles on the average of the view; dark and bright regions are then pulled a little towards it, as film and sensors do */
      float av=texture2D(tE,vec2(.5)).x,ev=clamp((uKey.x-av)*uKey.y,-1.4,1.2),bs=clamp(texture2D(tL,vUv).x-av,-4.,3.);c*=exp2(ev-bs*(bs<0.?uKey.z:uKey.w));
      ${GRADE}}`);
  constructor(public r: THREE.WebGLRenderer) { const o = { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as any; for (let i = 0; i < 2; i++) { this.lum.push(new THREE.WebGLRenderTarget(LW, LH, o)); this.eye.push(new THREE.WebGLRenderTarget(1, 1, o)); } this.tsr = new TemporalResolve(r); this.vol = new Volumetrics(r); }
  /** w,h: output size. scale: render scale, only meaningful in temporal mode */
  size(w: number, h: number, hq: boolean, temporal = false, scale = 1) {
    this.free(); this.hq = hq; this.temporal = temporal && hq; this.ow = w; this.oh = h; const iw = this.temporal ? Math.max(2, Math.round(w * scale)) : w, ih = this.temporal ? Math.max(2, Math.round(h * scale)) : h; this.w = iw; this.h = ih;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.main = new THREE.WebGLRenderTarget(iw, ih, { ...o, count: this.temporal ? 2 : 1, samples: this.temporal ? 0 : hq ? 4 : 2, depthTexture: new THREE.DepthTexture(iw, ih, THREE.UnsignedIntType) });
    if (this.temporal) { this.main.textures[1].minFilter = this.main.textures[1].magFilter = THREE.NearestFilter; this.lit = new THREE.WebGLRenderTarget(iw, ih, { ...o, depthBuffer: false }); this.tsr.size(iw, ih, w, h); this.vol.size(iw, ih); }
    if (hq) { const a = { type: this.temporal ? THREE.HalfFloatType : THREE.UnsignedByteType, format: this.temporal ? THREE.RGBAFormat : THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.ao = new THREE.WebGLRenderTarget(iw >> 1, ih >> 1, a as any); this.ao2 = new THREE.WebGLRenderTarget(iw >> 1, ih >> 1, a as any); for (let k = 0; k < 2; k++) for (let i = 0; i < (k ? 4 : 5); i++) this.pyr.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), { ...o, depthBuffer: false })); }
  }
  private free() { this.main?.depthTexture?.dispose(); this.main?.dispose(); this.lit?.dispose(); this.ao?.dispose(); this.ao2?.dispose(); this.pyr.forEach((p) => p.dispose()); this.pyr = []; }
  dispose() { this.free(); for (const t of [...this.lum, ...this.eye]) t.dispose(); this.tsr.dispose(); this.vol.dispose(); for (const m of [this.mAO, this.mGT, this.mGI, this.mLum, this.mLb, this.mAd, this.mBl, this.mLit, this.mPre, this.mDn, this.mUp, this.mFin, this.mOut]) m.dispose(); this.q.dispose(); }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.q.material = m; this.r.setRenderTarget(t); this.q.render(this.r); }
  private occlusion(m: THREE.ShaderMaterial, cam: THREE.PerspectiveCamera) { const A = m.uniforms; A.tD.value = this.main.depthTexture; A.uPI.value.copy(cam.projectionMatrixInverse); A.uP.value.copy(cam.projectionMatrix); A.uPx.value.set(1 / this.w, 1 / this.h); this.pass(m, this.ao); const B = this.mBl.uniforms; B.tD.value = this.main.depthTexture; B.uNF.value.set(cam.near, cam.far); B.tA.value = this.ao.texture; B.uD.value.set(2 / this.w, 0); this.pass(this.mBl, this.ao2); B.tA.value = this.ao2.texture; B.uD.value.set(0, 2 / this.h); this.pass(this.mBl, this.ao); }
  private bloom(src: THREE.Texture): THREE.Texture {
    const px = (t: THREE.WebGLRenderTarget) => [1 / t.width, 1 / t.height] as [number, number]; this.mPre.uniforms.tC.value = src; this.mPre.uniforms.uT.value = this.temporal ? 1 : 0; this.mPre.uniforms.uE.value = this.r.toneMappingExposure; this.mPre.uniforms.uPx.value.set(1 / this.ow, 1 / this.oh); this.pass(this.mPre, this.pyr[0]); for (let i = 1; i < 5; i++) { this.mDn.uniforms.tC.value = this.pyr[i - 1].texture; this.mDn.uniforms.uPx.value.set(...px(this.pyr[i - 1])); this.pass(this.mDn, this.pyr[i]); }
    let c = this.pyr[4]; for (let i = 3; i >= 0; i--) { const U = this.mUp.uniforms; U.tC.value = c.texture; U.tB.value = this.pyr[i].texture; U.uPx.value.set(...px(c)); this.pass(this.mUp, this.pyr[5 + i]); c = this.pyr[5 + i]; } return c.texture;
  }
  render(p: PostInput, output = true) {
    const { cam } = p; if (this.temporal) return this.renderTemporal(p, output);
    const F = this.mFin.uniforms; F.tC.value = this.main.texture; F.uPx.value.set(1 / this.w, 1 / this.h); F.uTime.value = p.time; F.uWarm.value = p.warm; F.uNt.value = p.night; F.uFade.value = p.fade; F.uHQ.value = this.hq ? 1 : 0;
    if (this.hq) { this.occlusion(this.mAO, cam); F.tB.value = this.bloom(this.main.texture); F.tA.value = this.ao.texture; }
    F.uRT.value = this.ray && this.hq ? 1 : 0; if (this.ray && this.hq) F.tRT.value = this.ray.render(this.r, cam, this.main.depthTexture!, this.main.texture, this.w, this.h);
    if (output) this.pass(this.mFin, null);
  }
  private renderTemporal(p: PostInput, output: boolean) {
    const { cam } = p, t = this.tsr, depth = this.main.depthTexture!, exposure = this.r.toneMappingExposure; t.dilate(cam, depth, this.main.textures[1]);
    const Gi = this.mGI.uniforms; Gi.uFr.value = t.frame % 64; Gi.tC.value = this.main.textures[0]; Gi.uMax.value = 5 / exposure; this.occlusion(this.mGI, cam); const L = this.mLit.uniforms; L.tM.value = this.main.textures[1]; L.uGi.value = this.gi; L.tC.value = this.main.textures[0]; L.tA.value = this.ao.texture; L.tD.value = depth; L.uNF.value.set(cam.near, cam.far); L.uPx.value.set(1 / this.w, 1 / this.h); L.uE.value = exposure;
    const v = this.volumetric && this.vol.strength > 0.001; L.uV.value = v ? 1 : 0; L.tV.value = v ? this.vol.render(cam, depth, p.sun) : null;
    L.uRT.value = this.ray ? 1 : 0; L.tRT.value = this.ray ? this.ray.renderTemporal(this.r, cam, depth, this.main.textures[0], t, p.prevFromView, this.w, this.h) : null; this.pass(this.mLit, this.lit);
    const cut = t.reset || t.frame < 3; const h = t.resolve(cam, this.lit.texture, exposure, p.prevFromView, p.still); if (!output) return;
    this.mLum.uniforms.tC.value = h.texture; this.pass(this.mLum, this.lum[0]); { const A = this.mAd.uniforms, dt = p.time - this.eyeT; this.eye.reverse(); A.tC.value = this.lum[0].texture; A.tP.value = this.eye[1].texture; A.uK.value = this.eyeT < 0 || cut || dt < 0 || dt > 2 ? 1 : 1 - Math.exp(-dt / 0.6); this.eyeT = p.time; this.pass(this.mAd, this.eye[0]); for (let i = 0; i < 2; i++) { const B = this.mLb.uniforms; B.tC.value = this.lum[0].texture; B.uD.value.set(1.4 / LW, 0); this.pass(this.mLb, this.lum[1]); B.tC.value = this.lum[1].texture; B.uD.value.set(0, 1.4 / LH); this.pass(this.mLb, this.lum[0]); } }
    const O = this.mOut.uniforms; O.tL.value = this.lum[0].texture; O.tE.value = this.eye[0].texture; O.uKey.value.copy(this.key); O.uKey.value.x -= 0.55 * p.night; O.uKey.value.z *= 1 - 0.3 * p.night; O.tB.value = this.bloom(h.texture); O.tC.value = h.texture; O.uBloom.value = this.mFin.uniforms.uBloom.value; O.uTime.value = p.time; O.uWarm.value = p.warm; O.uNt.value = p.night; O.uFade.value = p.fade; O.uSharp.value = this.sharp; this.pass(this.mOut, null);
  }
}
