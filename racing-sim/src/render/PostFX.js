// =============================================================================
//  PostFX.js — 後處理鏈（HDR 半浮點緩衝）
//   1. ScenePass：場景 → 自有 RT（含浮點深度貼圖）→ GTAO（以深度重建法線）
//   2. MotionBlur：深度重投影的相機/車輛速度模糊（速度感）
//   3. UnrealBloom：高光泛光（閾值以上的 HDR 值）
//   4. OutputPass：ACES 色調映射 + sRGB
//   5. Grade：調色、暗角、顆粒
//   6. SMAA：形態學抗鋸齒 → 螢幕
// =============================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { CONFIG } from '../config.js';
import { MotionBlurShader, GradeShader } from './Shaders.js';

class ScenePass extends Pass {

	constructor( scene, camera, quality ) {

		super();
		this.scene = scene;
		this.camera = camera;
		this.needsSwap = true;
		const depth = new THREE.DepthTexture( 1, 1 );
		depth.type = THREE.FloatType;
		this.rt = new THREE.WebGLRenderTarget( 1, 1, { type: THREE.HalfFloatType, depthTexture: depth, samples: 0 } );
		this.rt.texture.name = 'scene-hdr';
		const G = CONFIG.post.gtao;
		this.gtao = new GTAOPass( scene, camera, 1, 1, { depthTexture: depth }, {
			radius: G.radius, distanceExponent: G.distanceExponent, thickness: G.thickness, scale: G.scale, distanceFallOff: G.distanceFallOff, samples: quality.gtaoSamples
		}, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 12 } );
		this.gtao.output = GTAOPass.OUTPUT.Default;
		this.gtao.blendIntensity = G.blendIntensity;
		this.gtaoEnabled = quality.gtao;
		this.copy = new FullScreenQuad( new THREE.ShaderMaterial( {
			uniforms: THREE.UniformsUtils.clone( CopyShader.uniforms ),
			vertexShader: CopyShader.vertexShader,
			fragmentShader: CopyShader.fragmentShader,
			depthTest: false,
			depthWrite: false
		} ) );

	}

	setQuality( q ) {

		this.gtaoEnabled = q.gtao;
		this.gtao.updateGtaoMaterial( { samples: q.gtaoSamples } );

	}

	setSize( w, h ) {

		this.rt.setSize( w, h );
		this.gtao.setSize( w, h );

	}

	render( renderer, writeBuffer ) {

		renderer.setRenderTarget( this.rt );
		renderer.clear();
		renderer.render( this.scene, this.camera );
		if ( this.gtaoEnabled ) {

			this.gtao.renderToScreen = false;
			this.gtao.render( renderer, writeBuffer, this.rt );

		} else {

			this.copy.material.uniforms.tDiffuse.value = this.rt.texture;
			renderer.setRenderTarget( writeBuffer );
			this.copy.render( renderer );

		}

	}

	dispose() {

		this.rt.dispose();
		this.gtao.dispose();
		this.copy.dispose();

	}

}

export class PostFX {

	constructor( ctx, carVisual ) {

		this.ctx = ctx;
		this.carVisual = carVisual;
		const renderer = ctx.renderer;
		const q = ctx.quality;
		const P = CONFIG.post;
		this.composer = new EffectComposer( renderer );
		this.scenePass = new ScenePass( ctx.scene, ctx.camera, q );
		this.composer.addPass( this.scenePass );

		this.motionBlur = new ShaderPass( MotionBlurShader );
		this.motionBlur.material.defines.SAMPLES = q.motionBlurSamples;
		this.motionBlur.uniforms.tDepth.value = this.scenePass.rt.depthTexture;
		this.motionBlur.uniforms.uMaxLen.value = P.motionBlur.maxLength;
		this.motionBlur.enabled = P.motionBlur.enabled;
		this.composer.addPass( this.motionBlur );

		this.bloom = new UnrealBloomPass( new THREE.Vector2( window.innerWidth, window.innerHeight ), P.bloom.strength, P.bloom.radius, P.bloom.threshold );
		this._patchBloomHighPass( this.bloom, P.bloom );
		this.bloom.enabled = q.bloom;
		this.composer.addPass( this.bloom );

		this.output = new OutputPass();
		this.composer.addPass( this.output );

		this.grade = new ShaderPass( GradeShader );
		const Gr = P.grading, Vg = P.vignette, u = this.grade.uniforms;
		u.uLift.value.set( ...Gr.lift );
		u.uGamma.value.set( ...Gr.gamma );
		u.uGain.value.set( ...Gr.gain );
		u.uTint.value.set( ...Gr.tint );
		u.uContrast.value = Gr.contrast;
		u.uSaturation.value = Gr.saturation;
		u.uGrain.value = Gr.grain;
		u.uVigAmount.value = Vg.amount;
		u.uVigRadius.value = Vg.radius;
		u.uVigSoft.value = Vg.softness;
		this.composer.addPass( this.grade );

		this.smaa = new SMAAPass();
		this.smaa.enabled = q.smaa && P.smaa;
		this.composer.addPass( this.smaa );

		this.prevViewProj = new THREE.Matrix4();
		this.viewProj = new THREE.Matrix4();
		this.prevCar = new THREE.Matrix4();
		this.hasHistory = false;
		this.time = 0;
		this.resize( window.innerWidth, window.innerHeight, renderer.getPixelRatio() );
		ctx.onResize = ( w, h, pr ) => this.resize( w, h, pr );
		ctx.onQualityChange( ( name, qq ) => this.setQuality( qq ) );

	}

	setQuality( q ) {

		this.scenePass.setQuality( q );
		this.bloom.enabled = q.bloom;
		this.smaa.enabled = q.smaa && CONFIG.post.smaa;
		if ( this.motionBlur.material.defines.SAMPLES !== q.motionBlurSamples ) {

			this.motionBlur.material.defines.SAMPLES = q.motionBlurSamples;
			this.motionBlur.material.needsUpdate = true;

		}

	}

	setMotionBlur( on ) {

		this.motionBlur.enabled = on;

	}

	resize( w, h, pr ) {

		this.composer.setPixelRatio( pr );
		this.composer.setSize( w, h );
		this.motionBlur.uniforms.uAspect.value = w / h;
		this.grade.uniforms.uAspect.value = w / h;
		this.grade.uniforms.uResolution.value.set( w * pr, h * pr );

	}

	// UnrealBloom 原本的高通濾波：亮度超過門檻就讓整個像素通過 → HDR 天空（亮度 5–40）
	// 整片被加回畫面，畫面泛白。改為「軟膝」只取超過門檻的部分，並限制單像素最大貢獻（避免螢火蟲）
	_patchBloomHighPass( bloom, B ) {

		const u = bloom.highPassUniforms;
		u.smoothWidth.value = B.knee * B.threshold;
		u.uMaxBright = { value: B.maxBrightness };
		bloom.materialHighPassFilter.fragmentShader = /* glsl */`
			uniform sampler2D tDiffuse;
			uniform float luminosityThreshold;
			uniform float smoothWidth;
			uniform float uMaxBright;
			varying vec2 vUv;
			void main() {
				vec3 c = texture2D( tDiffuse, vUv ).rgb;
				float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
				float knee = max( smoothWidth, 1e-4 );
				float soft = clamp( l - luminosityThreshold + knee, 0.0, 2.0 * knee );
				soft = soft * soft / ( 4.0 * knee );
				float excess = max( soft, l - luminosityThreshold );
				vec3 b = c * ( excess / max( l, 1e-4 ) );
				float bl = excess;
				if ( bl > uMaxBright ) b *= uMaxBright / bl;
				gl_FragColor = vec4( b, 1.0 );
			}
		`;
		bloom.materialHighPassFilter.needsUpdate = true;

	}

	// 相機切換 / 重置時呼叫：清除上一幀矩陣，避免整個畫面被拉出模糊
	resetHistory() {

		this.hasHistory = false;

	}

	render( dt ) {

		const cam = this.ctx.camera;
		this.time += dt;
		cam.updateMatrixWorld();
		this.viewProj.multiplyMatrices( cam.projectionMatrix, cam.matrixWorldInverse );
		const car = this.carVisual.root;
		car.updateMatrixWorld();
		if ( ! this.hasHistory ) {

			this.prevViewProj.copy( this.viewProj );
			this.prevCar.copy( car.matrixWorld );
			this.hasHistory = true;

		}

		const mu = this.motionBlur.uniforms;
		mu.uInvViewProj.value.copy( this.viewProj ).invert();
		mu.uPrevViewProj.value.copy( this.prevViewProj );
		mu.uCarInv.value.copy( car.matrixWorld ).invert();
		mu.uPrevCar.value.copy( this.prevCar );
		// 快門比例以 60 fps 為基準換算，避免高幀率時模糊變短、低幀率時過長
		const fpsScale = dt > 0 ? Math.min( 2, Math.max( 0.08, ( 1 / 60 ) / dt ) ) : 1;
		mu.uScale.value = CONFIG.post.motionBlur.shutter * fpsScale;
		mu.uNoise.value = ( this.time * 61.7 ) % 100;
		this.grade.uniforms.uTime.value = this.time;
		this.composer.render( dt );
		this.prevViewProj.copy( this.viewProj );
		this.prevCar.copy( car.matrixWorld );

	}

}
