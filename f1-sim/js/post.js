// Post-processing: HDR render → bloom → speed blur + chromatic aberration → ACES tone map → grade/vignette/grain → SMAA.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const LensShader = {
  uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 }, uCA: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uBlur; uniform float uCA; varying vec2 vUv;
    void main(){
      vec2 dir = vUv - vec2(0.5, 0.52);
      float dist = length(dir);
      float amt = uBlur * smoothstep(0.12, 0.8, dist);
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 10; i++) {
        float t = float(i) / 9.0;
        float w = 1.0 - t * 0.6;
        vec2 uv = vUv - dir * amt * t;
        vec2 ca = dir * uCA * dist;
        col.r += texture2D(tDiffuse, uv + ca).r * w;
        col.g += texture2D(tDiffuse, uv).g * w;
        col.b += texture2D(tDiffuse, uv - ca).b * w;
        tot += w;
      }
      gl_FragColor = vec4(col / tot, 1.0);
    }`
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 1.1 }, uGrain: { value: 0.035 }, uSat: { value: 1.08 }, uContrast: { value: 1.06 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uSat, uContrast; varying vec2 vUv;
    float rnd(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uContrast + 0.5;
      col += vec3(0.018, 0.006, -0.016) * smoothstep(0.45, 1.0, l) + vec3(-0.01, 0.0, 0.014) * (1.0 - smoothstep(0.0, 0.35, l));
      vec2 d = vUv - 0.5;
      col *= 1.0 - dot(d, d) * uVig;
      col += (rnd(vUv * 1000.0 + fract(uTime) * 17.0) - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.render = new RenderPass(scene, camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.16, 0.4, 2.2);
    this.lens = new ShaderPass(LensShader);
    this.output = new OutputPass();
    this.grade = new ShaderPass(GradeShader);
    this.smaa = new SMAAPass(size.x * renderer.getPixelRatio(), size.y * renderer.getPixelRatio());
    for (const p of [this.render, this.bloom, this.lens, this.output, this.grade, this.smaa]) this.composer.addPass(p);
    this.time = 0;
  }
  setSize(w, h) {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }
  draw(dt, speed, fx) {
    this.time += dt;
    const s = Math.min(1, speed / 95);
    this.lens.enabled = fx.blur || fx.ca;
    this.lens.uniforms.uBlur.value = fx.blur ? s * s * 0.045 : 0;
    this.lens.uniforms.uCA.value = fx.ca ? 0.004 + s * 0.006 : 0;
    this.bloom.enabled = fx.bloom;
    this.grade.uniforms.uTime.value = this.time;
    this.composer.render(dt);
  }
}
