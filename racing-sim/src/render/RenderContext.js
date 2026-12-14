// =============================================================================
//  RenderContext.js — 渲染器、場景、相機、級聯陰影（CSM）、環境光與太陽
//  • WebGLRenderer：ACES 色調映射、sRGB 輸出、PCF 軟陰影（Vogel disk 半徑）
//  • CSM：4K 陰影貼圖 × 多級聯；所有受光材質必須經 registerMaterial 註冊
//  • HDRI：/assets/hdri/sky.hdr → 背景 + PMREM 環境光；自動在 HDR 中找出太陽，
//    方向光（太陽）與 HDRI 旋轉同步
//  • 缺 HDRI：Preetham 程序化天空（含雲），依時間 / 緯度計算太陽位置，PMREM 由天空即時生成
// =============================================================================
import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { CONFIG, getQualitySettings } from '../config.js';
import { Atmosphere } from './Atmosphere.js';
import { clamp, smoothstep, lerp } from '../core/MathUtil.js';

const DEG = Math.PI / 180;

export class RenderContext {

	constructor( canvasParent ) {

		const R = CONFIG.render;
		this.quality = getQualitySettings();
		this.qualityName = CONFIG.quality.preset;
		const renderer = new THREE.WebGLRenderer( {
			antialias: false, // 由 SMAA 處理
			powerPreference: 'high-performance',
			stencil: false,
			alpha: false,
			preserveDrawingBuffer: false
		} );
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = R.exposure;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.PCFShadowMap; // r18x：PCF + shadow.radius = 柔和陰影
		renderer.setPixelRatio( this._pixelRatio() );
		renderer.setSize( window.innerWidth, window.innerHeight );
		renderer.info.autoReset = false; // 由主迴圈每影格歸零一次
		renderer.domElement.id = 'gl';
		canvasParent.appendChild( renderer.domElement );
		this.renderer = renderer;
		this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

		this.scene = new THREE.Scene();
		this.camera = new THREE.PerspectiveCamera( CONFIG.camera.fovMin, window.innerWidth / window.innerHeight, R.near, R.far );
		this.camera.position.set( 0, 5, - 10 );
		this.scene.add( this.camera );

		this.atmosphere = new Atmosphere();
		this.scene.fog = this.atmosphere.fog;

		this.registry = [];
		this._registered = new WeakSet(); // 不用 userData 旗標：material.clone() 會複製 userData
		this._csmGen = 0; // CSM 重建代數（併入程式快取鍵，強制重新編譯）
		this.sunDirection = new THREE.Vector3( 0.4, 0.7, 0.3 ).normalize();
		this.sunColor = new THREE.Color( 1, 0.96, 0.9 );
		this.sunIntensity = CONFIG.lighting.sunIntensity;
		this.timeOfDay = CONFIG.lighting.timeOfDay;
		this.mode = 'sky';
		this.envRT = null;
		this.sky = null;
		this.envSkyScene = null;
		this._envDirty = true;
		this._envTimer = 0;
		this._lastFov = 0;
		this._lastNear = 0;
		this._lastAspect = 0;

		this.pmrem = new THREE.PMREMGenerator( renderer );
		this._createCSM();
		this.listeners = [];

		window.addEventListener( 'resize', () => this.resize() );

	}

	_pixelRatio() {

		return Math.min( window.devicePixelRatio || 1, CONFIG.render.maxDevicePixelRatio ) * this.quality.pixelRatio;

	}

	// -------------------------------------------------------------------------
	// CSM
	// -------------------------------------------------------------------------
	_createCSM() {

		const Q = this.quality, S = CONFIG.lighting.shadow;
		this.csm = new CSM( {
			camera: this.camera,
			parent: this.scene,
			cascades: Q.cascades,
			maxFar: Q.shadowMaxFar,
			mode: 'practical',
			shadowMapSize: Q.shadowMapSize,
			shadowBias: S.bias,
			lightDirection: this.sunDirection.clone().negate(),
			lightIntensity: this.sunIntensity,
			lightNear: 1,
			lightFar: S.lightFar,
			lightMargin: S.lightMargin
		} );
		this.csm.fade = S.fade;
		for ( const l of this.csm.lights ) {

			l.shadow.radius = S.radius;
			l.shadow.normalBias = S.normalBias;
			l.shadow.blurSamples = 12;
			l.color.copy( this.sunColor );

		}

		this.csm.updateFrustums();

	}

	_rebuildCSM() {

		// 注意：不可呼叫 CSM.dispose()——它會從已編譯材質的 uniforms 中刪除 CSM_cascades 等項目，
		// 若新程式與舊程式快取鍵相同（例如串接數相同），three 會沿用舊的 uniform 清單而在上傳時崩潰。
		const old = this.csm;
		old.remove();
		for ( const l of old.lights ) l.dispose();
		old.shaders.clear();
		this._csmGen ++;
		this._createCSM();
		for ( const e of this.registry ) {

			this._setupMaterial( e.material, e.hook, e.key );
			e.material.needsUpdate = true;

		}

	}

	// -------------------------------------------------------------------------
	// 材質註冊（冪等）：CSM + 大氣 uniforms + 自訂 hook，並設定程式快取鍵
	// -------------------------------------------------------------------------
	registerMaterial( material, extraHook = null, cacheKey = '' ) {

		if ( ! material || this._registered.has( material ) ) return material;
		this._registered.add( material );
		this.registry.push( { material, hook: extraHook, key: cacheKey } );
		this._setupMaterial( material, extraHook, cacheKey );
		return material;

	}

	_setupMaterial( material, extraHook, cacheKey ) {

		const lit = material.isMeshStandardMaterial || material.isMeshPhongMaterial || material.isMeshLambertMaterial || material.isMeshToonMaterial;
		const atmoUniforms = this.atmosphere.uniforms;
		if ( lit ) this.csm.setupMaterial( material );
		const csmHook = lit ? material.onBeforeCompile : null;
		material.onBeforeCompile = ( shader, renderer ) => {

			if ( csmHook ) csmHook.call( material, shader, renderer );
			Object.assign( shader.uniforms, atmoUniforms );
			if ( extraHook ) extraHook( shader, renderer );

		};
		const key = `ctx|${lit ? 'csm' + this._csmGen : 'nolit'}|${cacheKey}`;
		material.customProgramCacheKey = () => key;

	}

	// 掃描整個場景，自動註冊遺漏的材質（防止 CSM 疊光或霧參數缺失）
	registerSceneMaterials( root = this.scene ) {

		let count = 0;
		root.traverse( ( o ) => {

			if ( ! ( o.isMesh || o.isPoints || o.isLine || o.isSprite ) ) return;
			const mats = Array.isArray( o.material ) ? o.material : [ o.material ];
			for ( const m of mats ) {

				if ( ! m || this._registered.has( m ) || m.isShaderMaterial ) continue;
				this.registerMaterial( m );
				count ++;

			}

		} );
		if ( count ) console.info( `[RenderContext] 自動註冊 ${count} 個材質` );
		return count;

	}

	// -------------------------------------------------------------------------
	// 環境：HDRI 或 程序化天空
	// -------------------------------------------------------------------------
	setupEnvironment( hdri ) {

		const L = CONFIG.lighting;
		if ( hdri ) {

			this.mode = 'hdri';
			const rot = L.hdriRotationDeg * DEG;
			// 背景用削峰版本（太陽亮度上限 skyMaxLuminance），避免 Bloom 把整個畫面泛白
			this.backgroundTex = this._clampEquirect( hdri, CONFIG.render.skyMaxLuminance / Math.max( 1e-3, CONFIG.render.backgroundIntensity ) );
			this.scene.background = this.backgroundTex || hdri;
			this.scene.backgroundIntensity = CONFIG.render.backgroundIntensity;
			this.scene.backgroundRotation.set( 0, rot, 0 );
			this.scene.environmentRotation.set( 0, rot, 0 );
			const info = this._analyzeHDRI( hdri );
			// 環境光用「太陽削峰」版本，避免與方向光重複照明
			const envSrc = info.clamped || hdri;
			this.envRT = this.pmrem.fromEquirectangular( envSrc );
			if ( info.clamped ) info.clamped.dispose();
			this.scene.environment = this.envRT.texture;
			this.scene.environmentIntensity = L.envIntensity;
			// 太陽方向：HDR 貼圖方向 → 依旋轉轉到世界
			const dir = info.sunDir.clone().applyEuler( new THREE.Euler( 0, rot, 0 ) );
			this.sunDirection.copy( dir ).normalize();
			this.sunColor.copy( info.sunColor );
			this.atmosphere.setFogColor( info.horizon );
			console.info( `[RenderContext] HDRI 太陽：仰角 ${( Math.asin( this.sunDirection.y ) / DEG ).toFixed( 1 )}°，方位 ${( Math.atan2( this.sunDirection.x, - this.sunDirection.z ) / DEG ).toFixed( 1 )}°${info.detected ? '' : '（未偵測到明確太陽，使用預設仰角）'}` );

		} else {

			this.mode = 'sky';
			const sky = new Sky();
			sky.name = 'procedural-sky';
			sky.scale.setScalar( 3000 );
			sky.frustumCulled = false;
			this._patchSky( sky.material );
			const u = sky.material.uniforms;
			const S = L.sky;
			u.turbidity.value = S.turbidity;
			u.rayleigh.value = S.rayleigh;
			u.mieCoefficient.value = S.mieCoefficient;
			u.mieDirectionalG.value = S.mieDirectionalG;
			if ( u.cloudCoverage ) u.cloudCoverage.value = S.cloudCoverage;
			if ( u.cloudDensity ) u.cloudDensity.value = S.cloudDensity;
			this.sky = sky;
			this.scene.add( sky );
			this.scene.background = null;
			// 環境用的天空（同一材質，在 PMREM 場景中）
			this.envSkyScene = new THREE.Scene();
			const envSky = new Sky();
			envSky.material.dispose();
			envSky.material = sky.material;
			envSky.scale.setScalar( 50 );
			this.envSkyScene.add( envSky );
			this.scene.environmentIntensity = L.envIntensity;
			this._applyTimeOfDay();
			this._regenerateSkyEnv();

		}

		this._applySunToLights();

	}

	_patchSky( material ) {

		material.uniforms.uSkyScale = { value: 0.55 };
		material.uniforms.uSkyMax = { value: CONFIG.render.skyMaxLuminance };
		// 亮度上限（保持色相）：太陽盤原始值可達 6 萬，會讓 Bloom 淹沒畫面
		material.fragmentShader = material.fragmentShader
			.replace( 'uniform float time;', 'uniform float time;\nuniform float uSkyScale;\nuniform float uSkyMax;' )
			.replace( 'gl_FragColor = vec4( texColor, 1.0 );', 'vec3 skyOut = texColor * uSkyScale;\n\t\t\tfloat skyLum = dot( skyOut, vec3( 0.2126, 0.7152, 0.0722 ) );\n\t\t\tif ( skyLum > uSkyMax ) skyOut *= uSkyMax / skyLum;\n\t\t\tgl_FragColor = vec4( skyOut, 1.0 );' );
		if ( ! material.fragmentShader.includes( 'uniform float uSkyScale' ) ) {

			material.fragmentShader = 'uniform float uSkyScale;\nuniform float uSkyMax;\n' + material.fragmentShader;

		}

		material.needsUpdate = true;

	}

	// 在 HDR 資料中尋找太陽（亮度最高的區域），並計算地平線平均色
	// 複製等距長方 HDR 貼圖並把亮度高於 limit 的像素等比例壓低（保持色相）；無需削峰時回傳 null
	_clampEquirect( tex, limit ) {

		const img = tex.image;
		if ( ! img || ! img.data || ! ( img.data instanceof Float32Array ) ) return null;
		const data = img.data, ch = data.length / ( img.width * img.height );
		if ( ch < 3 ) return null;
		let over = false;
		for ( let i = 0; i < data.length; i += ch ) {

			if ( 0.2126 * data[ i ] + 0.7152 * data[ i + 1 ] + 0.0722 * data[ i + 2 ] > limit ) {

				over = true;
				break;

			}

		}

		if ( ! over ) return null;
		const copy = new Float32Array( data );
		for ( let i = 0; i < copy.length; i += ch ) {

			const l = 0.2126 * copy[ i ] + 0.7152 * copy[ i + 1 ] + 0.0722 * copy[ i + 2 ];
			if ( l > limit ) {

				const k = limit / l;
				copy[ i ] *= k; copy[ i + 1 ] *= k; copy[ i + 2 ] *= k;

			}

		}

		const out = new THREE.DataTexture( copy, img.width, img.height, tex.format, tex.type );
		out.mapping = THREE.EquirectangularReflectionMapping;
		out.colorSpace = tex.colorSpace;
		out.flipY = tex.flipY;
		out.minFilter = THREE.LinearFilter;
		out.magFilter = THREE.LinearFilter;
		out.generateMipmaps = false;
		out.needsUpdate = true;
		return out;

	}

	_analyzeHDRI( tex ) {

		const img = tex.image;
		const W = img.width, H = img.height, data = img.data;
		const ch = data.length / ( W * H );
		const toFloat = data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : ( v ) => v;
		const lum = ( i ) => 0.2126 * toFloat( data[ i ] ) + 0.7152 * toFloat( data[ i + 1 ] ) + 0.0722 * toFloat( data[ i + 2 ] );
		// 只在上半球搜尋（列 0 = 天頂）
		let best = - 1, bestL = 0;
		const step = Math.max( 1, Math.floor( W / 1024 ) );
		let sum = 0, n = 0;
		for ( let r = 0; r < H / 2; r += step ) {

			for ( let c = 0; c < W; c += step ) {

				const i = ( r * W + c ) * ch;
				const l = lum( i );
				sum += l; n ++;
				if ( l > bestL ) {

					bestL = l; best = r * W + c;

				}

			}

		}

		const mean = sum / Math.max( 1, n );
		const br = Math.floor( best / W ), bc = best % W;
		// 亮度加權質心
		let wr = 0, wc = 0, ws = 0;
		const col = new THREE.Color( 0, 0, 0 );
		const win = Math.max( 2, Math.floor( W / 96 ) );
		for ( let r = Math.max( 0, br - win ); r < Math.min( H, br + win ); r ++ ) {

			for ( let dc = - win; dc < win; dc ++ ) {

				const c = ( ( bc + dc ) % W + W ) % W;
				const i = ( r * W + c ) * ch;
				const l = lum( i );
				if ( l < bestL * 0.5 ) continue;
				wr += r * l; wc += ( bc + dc ) * l; ws += l;
				col.r += toFloat( data[ i ] ); col.g += toFloat( data[ i + 1 ] ); col.b += toFloat( data[ i + 2 ] );

			}

		}

		const rr = ws > 0 ? wr / ws : br, cc = ws > 0 ? wc / ws : bc;
		const u = ( ( cc + 0.5 ) / W + 1 ) % 1;
		const v = 1 - ( rr + 0.5 ) / H; // flipY：第 0 列 = v 1
		const detected = bestL > mean * 12 && bestL > 4;
		const phi = ( u - 0.5 ) * Math.PI * 2;
		let lat = ( v - 0.5 ) * Math.PI;
		if ( ! detected ) lat = CONFIG.lighting.hdriSunFallbackElevationDeg * DEG;
		const sunDir = new THREE.Vector3( Math.cos( lat ) * Math.cos( phi ), Math.sin( lat ), Math.cos( lat ) * Math.sin( phi ) );
		const m = Math.max( col.r, col.g, col.b, 1e-6 );
		const sunColor = detected ? new THREE.Color( col.r / m, col.g / m, col.b / m ).lerp( new THREE.Color( 1, 1, 1 ), 0.35 ) : new THREE.Color( 1, 0.97, 0.92 );
		// 地平線平均色（仰角 0~8°）
		const horizon = new THREE.Color( 0, 0, 0 );
		let hn = 0;
		const r0 = Math.floor( H * 0.5 - H * ( 8 / 180 ) ), r1 = Math.floor( H * 0.5 );
		for ( let r = r0; r < r1; r += Math.max( 1, Math.floor( ( r1 - r0 ) / 12 ) ) ) {

			for ( let c = 0; c < W; c += Math.max( 1, Math.floor( W / 256 ) ) ) {

				const i = ( r * W + c ) * ch;
				const l = lum( i );
				const k = l > 20 ? 20 / l : 1;
				horizon.r += toFloat( data[ i ] ) * k; horizon.g += toFloat( data[ i + 1 ] ) * k; horizon.b += toFloat( data[ i + 2 ] ) * k;
				hn ++;

			}

		}

		horizon.multiplyScalar( 1 / Math.max( 1, hn ) );
		// 削峰版本（環境光用）
		let clamped = null;
		if ( detected && data instanceof Float32Array ) {

			const limit = Math.max( 24, mean * 30 );
			const copy = new Float32Array( data );
			for ( let i = 0; i < copy.length; i += ch ) {

				const l = 0.2126 * copy[ i ] + 0.7152 * copy[ i + 1 ] + 0.0722 * copy[ i + 2 ];
				if ( l > limit ) {

					const k = limit / l;
					copy[ i ] *= k; copy[ i + 1 ] *= k; copy[ i + 2 ] *= k;

				}

			}

			clamped = new THREE.DataTexture( copy, W, H, tex.format, tex.type );
			clamped.mapping = THREE.EquirectangularReflectionMapping;
			clamped.colorSpace = tex.colorSpace;
			clamped.flipY = tex.flipY;
			clamped.minFilter = tex.minFilter;
			clamped.magFilter = tex.magFilter;
			clamped.generateMipmaps = false;
			clamped.needsUpdate = true;

		}

		return { sunDir, sunColor, horizon, detected, clamped };

	}

	// 依時間、緯度計算太陽方向（世界：X 東、Z 南、Y 上）
	_applyTimeOfDay() {

		const L = CONFIG.lighting;
		const lat = L.latitudeDeg * DEG;
		const dec = 19.5 * DEG; // 七月下旬
		const h = ( this.timeOfDay - 12 ) * 15 * DEG;
		const east = - Math.cos( dec ) * Math.sin( h );
		const north = Math.sin( dec ) * Math.cos( lat ) - Math.cos( dec ) * Math.sin( lat ) * Math.cos( h );
		const up = Math.sin( dec ) * Math.sin( lat ) + Math.cos( dec ) * Math.cos( lat ) * Math.cos( h );
		const d = new THREE.Vector3( east, up, - north ).normalize();
		d.applyAxisAngle( new THREE.Vector3( 0, 1, 0 ), L.northOffsetDeg * DEG );
		this.sunDirection.copy( d );
		// 低仰角 → 暖色、較暗
		const s = Math.max( 0, d.y );
		const warm = smoothstep( 0.0, 0.45, s );
		this.sunColor.setRGB( 1.0, lerp( 0.52, 0.96, warm ), lerp( 0.28, 0.9, warm ) );
		this.sunIntensity = CONFIG.lighting.sunIntensity * smoothstep( - 0.03, 0.18, d.y );
		if ( this.sky ) {

			const u = this.sky.material.uniforms;
			u.sunPosition.value.copy( d );
			this.atmosphere.setFogColor( new THREE.Color().setRGB( lerp( 0.75, 0.6, warm ), lerp( 0.6, 0.7, warm ), lerp( 0.5, 0.82, warm ) ).multiplyScalar( 0.35 + 0.65 * smoothstep( - 0.05, 0.3, d.y ) ) );

		}

	}

	_regenerateSkyEnv() {

		if ( ! this.envSkyScene ) return;
		const u = this.sky.material.uniforms;
		const disc = u.showSunDisc.value;
		u.showSunDisc.value = 0; // 太陽由方向光負責
		const old = this.envRT;
		this.envRT = this.pmrem.fromScene( this.envSkyScene, 0, 0.1, 200 );
		u.showSunDisc.value = disc;
		this.scene.environment = this.envRT.texture;
		if ( old ) old.dispose();
		this._envDirty = false;

	}

	_applySunToLights() {

		this.csm.lightDirection.copy( this.sunDirection ).negate().normalize();
		for ( const l of this.csm.lights ) {

			l.color.copy( this.sunColor );
			l.intensity = this.sunIntensity;

		}

		this.atmosphere.setSun( this.sunDirection, this.sunColor, Math.min( 1, this.sunIntensity / CONFIG.lighting.sunIntensity ) * 1.4 );
		this.atmosphere.setEnvScale( CONFIG.lighting.envIntensity );

	}

	setTimeOfDay( hours ) {

		if ( this.mode !== 'sky' ) return false;
		this.timeOfDay = ( ( hours % 24 ) + 24 ) % 24;
		this._applyTimeOfDay();
		this._applySunToLights();
		this._envDirty = true;
		return true;

	}

	// -------------------------------------------------------------------------
	// 畫質
	// -------------------------------------------------------------------------
	setQuality( name ) {

		const prev = this.quality;
		const next = CONFIG.quality.presets[ name ];
		if ( ! next ) return;
		this.quality = next;
		this.qualityName = name;
		CONFIG.quality.preset = name;
		this.renderer.setPixelRatio( this._pixelRatio() );
		if ( prev.cascades !== next.cascades || prev.shadowMapSize !== next.shadowMapSize || prev.shadowMaxFar !== next.shadowMaxFar ) this._rebuildCSM();
		this._applySunToLights();
		this.resize();
		for ( const fn of this.listeners ) fn( name, next );

	}

	onQualityChange( fn ) {

		this.listeners.push( fn );

	}

	resize() {

		const w = window.innerWidth, h = window.innerHeight;
		this.renderer.setSize( w, h );
		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
		this.csm.updateFrustums();
		if ( this.onResize ) this.onResize( w, h, this.renderer.getPixelRatio() );

	}

	// -------------------------------------------------------------------------
	// 每幀
	// -------------------------------------------------------------------------
	update( dt ) {

		const cam = this.camera;
		if ( Math.abs( cam.fov - this._lastFov ) > 0.05 || cam.near !== this._lastNear || cam.aspect !== this._lastAspect ) {

			this._lastFov = cam.fov;
			this._lastNear = cam.near;
			this._lastAspect = cam.aspect;
			cam.updateProjectionMatrix();
			this.csm.updateFrustums();

		}

		if ( this.mode === 'sky' ) {

			const speed = CONFIG.lighting.dayCycleSpeed;
			if ( speed !== 0 ) this.setTimeOfDay( this.timeOfDay + speed * dt );
			this.sky.position.copy( cam.position );
			const u = this.sky.material.uniforms;
			if ( u.time ) u.time.value += dt;
			this._envTimer -= dt;
			if ( this._envDirty && this._envTimer <= 0 ) {

				this._regenerateSkyEnv();
				this._envTimer = 0.4;

			}

		}

		this.csm.update();

	}

	get sunElevationDeg() {

		return Math.asin( clamp( this.sunDirection.y, - 1, 1 ) ) / DEG;

	}

}
