import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, BVHShaderGLSL, SAH } from 'three-mesh-bvh';
import type { World } from './assets';
import { G } from './shaders';
import type { TemporalResolve } from './tsr';

const vertexShader = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Hybrid geometry ray tracing. The BVH contains the original Sculta static street meshes,
 * not a screen-space approximation. Dynamic people keep their raster shadows and SSAO. */
export class RayLighting {
  private tree: MeshBVHUniformStruct;
  private colors: FloatVertexAttributeTexture;
  private geo: THREE.BufferGeometry;
  private trace: THREE.ShaderMaterial;
  private filter: THREE.ShaderMaterial;
  private q = new FullScreenQuad();
  private a!: THREE.WebGLRenderTarget;
  private b!: THREE.WebGLRenderTarget;
  private out!: THREE.WebGLRenderTarget;
  private w = 0;
  private h = 0;
  private frame = 0;
  private layers = 1;
  private prev = new THREE.Matrix4();
  triangles = 0;

  constructor(world: World) {
    const positions: number[] = [], colors: number[] = [];
    for (const m of world.meshes) {
      if (m.k[0] === '@' || !['facade', 'trim', 'sign', 'ground'].includes(m.c)) continue;
      const g = m.geo, p = g.getAttribute('position'), ix = g.index!;
      const col = g.getAttribute(m.c === 'facade' ? 'aC' : 'aCol');
      const base = m.c === 'ground' ? [0.13, 0.13, 0.13] : [0.28, 0.28, 0.28];
      for (let t = 0; t < ix.count; t += 3) {
        const i0 = ix.getX(t), i1 = ix.getX(t + 1), i2 = ix.getX(t + 2);
        const x = (p.getX(i0) + p.getX(i1) + p.getX(i2)) / 3;
        const z = (p.getZ(i0) + p.getZ(i1) + p.getZ(i2)) / 3;
        if (m.c !== 'ground' && (x < -225 || x > 150 || z < -215 || z > 190)) continue;
        for (const i of [i0, i1, i2]) {
          positions.push(p.getX(i), p.getY(i), p.getZ(i));
          colors.push(...(col ? [col.getX(i), col.getY(i), col.getZ(i)].map((v) => Math.pow(v / 255, 2.2)) : base));
        }
      }
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const color = new THREE.Float32BufferAttribute(colors, 3);
    const bvh = new MeshBVH(this.geo, { strategy: SAH, targetLeafSize: 6, maxDepth: 36 });
    this.triangles = positions.length / 9;
    this.tree = new MeshBVHUniformStruct(); this.tree.updateFrom(bvh);
    this.colors = new FloatVertexAttributeTexture(); this.colors.updateFrom(color);
    this.trace = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader,
      uniforms: {
        ...G,
        bvh: { value: this.tree }, colorTex: { value: this.colors }, tD: { value: null }, tC: { value: null }, tPrev: { value: null },
        uPI: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uPV: { value: new THREE.Matrix4() },
        uPx: { value: new THREE.Vector2() }, uFrame: { value: 0 },
        tM: { value: null }, tPM: { value: null }, tPrevN: { value: null }, uTemporal: { value: 0 }, uRays: { value: 2 }, uValid: { value: 0 }, uPrev: { value: new THREE.Matrix4() },
      },
      fragmentShader: /* glsl */ `
        precision highp usampler2D;
        precision highp isampler2D;
        precision highp sampler3D;
        ${BVHShaderGLSL.common_functions}
        ${BVHShaderGLSL.bvh_struct_definitions}
        ${BVHShaderGLSL.bvh_ray_functions}
        varying vec2 vUv;
        layout(location=1) out highp vec4 gN; // accumulated sample count (temporal path only)
        uniform highp sampler2D tM,tPM,tPrevN; uniform float uTemporal,uValid; uniform int uRays; uniform mat4 uPrev;
        uniform BVH bvh;
        uniform sampler2D colorTex,tC,tPrev;uniform highp sampler2D tD;
        uniform sampler3D uVolB;
        uniform mat4 uPI,uCW,uPV;
        uniform vec2 uPx,uVolMin,uVolSize;
        uniform float uFrame,uNight,uVolMax;
        uniform vec3 uSkyUp,uSkyHor;
        float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        // snapped to the depth texel that is actually read, see VIEWPOS in post.ts
        vec3 pos(vec2 u){ivec2 mx=textureSize(tD,0),t=clamp(ivec2(floor(u*vec2(mx)+.25)),ivec2(0),mx-1);float z=texelFetch(tD,t,0).r;vec4 p=uPI*vec4((vec2(t)+.5)/vec2(mx)*2.-1.,z*2.-1.,1.);return p.xyz/p.w;}
        vec3 bounce(vec3 p,vec3 n){
          vec3 u=vec3((p.x-uVolMin.x)/uVolSize.x,pow(clamp((p.y-.5)/62.,.0001,1.),.5263),(p.z-uVolMin.y)/uVolSize.y);
          vec3 c=texture(uVolB,u).rgb;
          return c*c*uVolMax*uNight*.3+mix(uSkyHor,uSkyUp,n.y*.5+.5)*.3;
        }
        void main(){
          gN=vec4(0.);
          float dep=texture2D(tD,vUv+.25/vec2(textureSize(tD,0))).r;
          if(dep>.999985){gl_FragColor=vec4(0.,0.,0.,1.);return;}
          vec3 p=pos(vUv);
          if(-p.z>125.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
          vec3 dr=pos(vUv+vec2(uPx.x,0.))-p,dl=p-pos(vUv-vec2(uPx.x,0.));
          vec3 dt=pos(vUv+vec2(0.,uPx.y))-p,db=p-pos(vUv-vec2(0.,uPx.y));
          vec3 n=normalize(cross(abs(dr.z)<abs(dl.z)?dr:dl,abs(dt.z)<abs(db.z)?dt:db));
          n=normalize(mat3(uCW)*n); vec3 wp=(uCW*vec4(p,1.)).xyz;
          vec3 T=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),B=cross(n,T);
          vec3 light=vec3(0.);float occ=0.;
          float rw=1./float(uRays);
          for(int i=0;i<2;i++){
            if(i>=uRays)break;
            vec2 xy=vec2(rnd(gl_FragCoord.xy+vec2(uFrame*17.1,float(i)*73.)),rnd(gl_FragCoord.yx+vec2(float(i)*11.,uFrame*7.3)));
            float r=sqrt(xy.x),a=xy.y*6.283185;
            vec3 rd=normalize(T*(r*cos(a))+B*(r*sin(a))+n*sqrt(1.-xy.x));
            uvec4 fi=uvec4(0u);vec3 fn=vec3(0.),bc=vec3(0.);float sd=1.,dist=0.;
            bool hit=bvhIntersectFirstHit(bvh,wp+n*.07,rd,fi,fn,bc,sd,dist);
            if(hit&&dist<12.&&dist>.015){
              occ+=exp(-dist*.48)*rw;
              vec3 hp=wp+n*.07+rd*dist;
              vec3 al=clamp(textureSampleBarycoord(colorTex,bc,fi.xyz).rgb,.015,.8);
              vec3 li=bounce(hp+fn*.35,fn);
              vec4 sc=uPV*vec4(hp,1.);vec2 uv=sc.xy/sc.w*.5+.5;
              if(sc.w>0.&&all(greaterThan(uv,vec2(.01)))&&all(lessThan(uv,vec2(.99)))){
                vec3 ep=pos(uv);float dz=abs(length((uCW*vec4(ep,1.)).xyz-hp));
                if(dz<.45)li=mix(li,min(texture2D(tC,uv).rgb,vec3(2.5)),.65);
              }
              light+=al*li*rw*(1.-smoothstep(5.,12.,dist));
            }
          }
          vec4 res=vec4(min(light,vec3(.65)),1.-occ*.6);
          if(uTemporal>.5){
            // follow the surface to where it was last frame instead of restarting whenever the camera moves
            ivec2 mx=textureSize(tM,0)-1;vec4 M=texelFetch(tM,clamp(ivec2(vUv*vec2(mx+1)),ivec2(0),mx),0);vec2 hu=vUv-M.xy;float n=0.;
            if(uValid>.5&&all(greaterThan(hu,vec2(0.)))&&all(lessThan(hu,vec2(1.)))){
              float was=(uPrev*vec4(p,1.)).w,had=texelFetch(tPM,clamp(ivec2(hu*vec2(mx+1)),ivec2(0),mx),0).z;
              if(abs(had-was)<.12+was*.06){n=min(texture2D(tPrevN,hu).x,mix(28.,10.,clamp(length(M.xy)*40.,0.,1.)));res=mix(texture2D(tPrev,hu),res,1./(n+1.));}
            }
            gN=vec4(n+1.);
          } else if(uFrame>.5)res=mix(res,texture2D(tPrev,vUv),min(.93,uFrame/(uFrame+1.)));
          gl_FragColor=res;
        }`,
    });
    this.filter = new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, vertexShader,
      uniforms: { tRT: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() } },
      fragmentShader: /* glsl */ `
        varying vec2 vUv;uniform sampler2D tRT;uniform highp sampler2D tD;uniform vec2 uPx,uNF;
        float lz(vec2 u){float z=texture2D(tD,u+.25/vec2(textureSize(tD,0))).r*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
        void main(){float z=lz(vUv),ws=0.;vec4 s=vec4(0.);for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
          vec2 o=vec2(float(x),float(y));vec2 u=vUv+o*uPx;
          float w=exp(-abs(lz(u)-z)/(.05+z*.012)-dot(o,o)*.26);s+=texture2D(tRT,u)*w;ws+=w;
        }gl_FragColor=s/max(ws,.001);}`,
    });
  }

  private alloc(w: number, h: number, layers: number) {
    if (w === this.w && h === this.h && layers === this.layers) return;
    this.a?.dispose();this.b?.dispose();this.out?.dispose(); this.w = w;this.h = h;this.layers = layers;this.frame = 0;
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(w,h,{ ...opts, count: layers });this.b = new THREE.WebGLRenderTarget(w,h,{ ...opts, count: layers });this.out = new THREE.WebGLRenderTarget(w,h,opts);
  }

  /** one ray per half-resolution pixel, accumulated along motion vectors */
  renderTemporal(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, depth: THREE.Texture, color: THREE.Texture, t: TemporalResolve, prevFromView: THREE.Matrix4, width: number, height: number) {
    this.alloc(Math.max(2, width >> 1), Math.max(2, height >> 1), 2); if (t.reset || t.fresh) this.frame = 0;
    const u=this.trace.uniforms;u.tD.value=depth;u.tC.value=color;u.tPrev.value=this.b.textures[0];u.tPrevN.value=this.b.textures[1];u.tM.value=t.motion;u.tPM.value=t.lastMotion;u.uTemporal.value=1;u.uRays.value=1;u.uValid.value=this.frame>0?1:0;u.uPrev.value.copy(prevFromView);
    u.uPI.value.copy(camera.projectionMatrixInverse);u.uCW.value.copy(camera.matrixWorld);u.uPV.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);u.uPx.value.set(1/width,1/height);u.uFrame.value=(this.frame++)%512;
    this.q.material=this.trace;r.setRenderTarget(this.a);this.q.render(r);
    const f=this.filter.uniforms;f.tRT.value=this.a.textures[0];f.tD.value=depth;f.uPx.value.set(1/this.w,1/this.h);f.uNF.value.set(camera.near,camera.far);
    this.q.material=this.filter;r.setRenderTarget(this.out);this.q.render(r);
    [this.a,this.b]=[this.b,this.a];return this.out.texture;
  }

  render(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, depth: THREE.Texture, color: THREE.Texture, width: number, height: number) {
    const w = Math.max(2, Math.round(width / 3)), h = Math.max(2, Math.round(height / 3));
    this.alloc(w, h, 1);
    const pv = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    let change = 0;for(let i=0;i<16;i++)change+=Math.abs(pv.elements[i]-this.prev.elements[i]);
    if(change>.001)this.frame=0;this.prev.copy(pv);
    const u=this.trace.uniforms;u.tD.value=depth;u.tC.value=color;u.tPrev.value=this.b.texture;u.uTemporal.value=0;u.uRays.value=2;
    u.uPI.value.copy(camera.projectionMatrixInverse);u.uCW.value.copy(camera.matrixWorld);u.uPV.value.copy(pv);u.uPx.value.set(1/width,1/height);u.uFrame.value=this.frame++;
    this.q.material=this.trace;r.setRenderTarget(this.a);this.q.render(r);
    const f=this.filter.uniforms;f.tRT.value=this.a.texture;f.tD.value=depth;f.uPx.value.set(1/w,1/h);f.uNF.value.set(camera.near,camera.far);
    this.q.material=this.filter;r.setRenderTarget(this.out);this.q.render(r);
    [this.a,this.b]=[this.b,this.a];return this.out.texture;
  }

  dispose(){this.tree.dispose();this.colors.dispose();this.geo.dispose();this.trace.dispose();this.filter.dispose();this.a?.dispose();this.b?.dispose();this.out?.dispose();this.q.dispose();}
}