// =============================================================================
//  SurfaceMaterials.js — 地表 PBR 材質（全部使用完整 albedo/normal/roughness/AO/displacement）
//  路面第二層：胎痕暗帶（行車線）、煞車拖痕、接縫、細微裂紋、修補塊、白線、起跑格
//  草地/碎石：反平鋪取樣 + 世界座標大尺度色調變化
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';

const ANTI_TILE_MAP = /* glsl */`
#ifdef USE_MAP
	{
		vec4 texA = texture2D( map, vMapUv );
		vec2 uvB = mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv * 0.43 + vec2( 0.37, 0.11 );
		vec4 texB = texture2D( map, uvB );
		float blendN = smoothstep( 0.38, 0.62, texture2D( uNoiseTex, vMapUv * 0.061 ).r );
		vec4 sampledDiffuseColor = mix( texA, texB, blendN * uAntiTile );
		diffuseColor *= sampledDiffuseColor;
	}
#endif
`;

const MACRO_VARIATION = /* glsl */`
	{
		#ifdef USE_FOG
			vec3 surfWorld = cameraPosition + vFogWorldOffset;
			float camDist = length( vFogWorldOffset );
		#else
			vec3 surfWorld = vec3( vMapUv.x, 0.0, vMapUv.y ) * 4.0;
			float camDist = 10.0;
		#endif
		vec4 macroN = texture2D( uNoiseTex, surfWorld.xz * uMacroScale );
		vec4 macroN2 = texture2D( uNoiseTex, surfWorld.xz * uMacroScale * 4.7 + 0.31 );
		diffuseColor.rgb *= mix( vec3( 1.0 ), uMacroTintA, smoothstep( 0.45, 0.75, macroN.r ) * uMacroStrength );
		diffuseColor.rgb *= mix( vec3( 1.0 ), uMacroTintB, smoothstep( 0.4, 0.7, macroN2.g ) * uMacroStrength * 0.7 );
		diffuseColor.rgb *= 0.92 + 0.16 * macroN.b;
		#ifdef USE_MAP
			// 遠距離混入更大尺度取樣，降低重複感
			float farMix = smoothstep( 25.0, 180.0, camDist ) * uFarBlend;
			vec4 farTex = texture2D( map, vMapUv * 0.173 + 0.21 );
			diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * ( farTex.rgb / max( vec3( 0.02 ), texture2D( map, vMapUv ).rgb ) ), farMix * 0.5 );
		#endif
	}
`;

const ROAD_LAYER = /* glsl */`
	float rLat = vRoad.x;
	float rS = vRoad.y;
	float rLine = vRoad.z;
	float rBrake = vRoad.w;
	vec4 rN1 = texture2D( uNoiseTex, vec2( rLat * 0.013 + 0.3, rS * 0.0031 ) );
	vec4 rN2 = texture2D( uNoiseTex, vec2( rLat * 0.071, rS * 0.021 ) );
	vec4 rCk = texture2D( uCrackTex, vec2( rLat, rS ) * 0.083 );
	// 修補塊（不同色調的新柏油）
	float rPatch = smoothstep( 0.61, 0.635, rN1.g ) * step( abs( rLat ), uHalfWidth - 0.2 );
	diffuseColor.rgb *= mix( 1.0, 0.74, rPatch );
	diffuseColor.rgb *= 0.9 + 0.2 * rN1.r;
	// 行車線胎痕暗帶：左右輪軌跡 + 較寬的整體橡膠沉積
	float dl = rLat - rLine;
	float tracks = exp( - pow( ( dl - 0.8 ) / 0.42, 2.0 ) ) + exp( - pow( ( dl + 0.8 ) / 0.42, 2.0 ) );
	float rubber = clamp( 0.55 * tracks + 0.38 * exp( - pow( dl / 2.7, 2.0 ) ), 0.0, 1.0 ) * ( 0.7 + 0.6 * rN2.b );
	// 煞車區拖痕（縱向條紋）
	float streak = smoothstep( 0.52, 0.86, texture2D( uNoiseTex, vec2( rLat * 1.9, rS * 0.0042 ) ).a );
	float skid = streak * rBrake * ( exp( - pow( ( dl - 0.8 ) / 0.28, 2.0 ) ) + exp( - pow( ( dl + 0.8 ) / 0.28, 2.0 ) ) );
	rubber = clamp( rubber + skid * 0.95, 0.0, 1.0 );
	diffuseColor.rgb *= 1.0 - 0.5 * rubber;
	// 細微裂紋
	float crack = max( rCk.r, rCk.b * 0.6 ) * ( 1.0 - rPatch );
	diffuseColor.rgb *= 1.0 - 0.58 * crack;
	// 施工接縫：縱向（中線附近）與橫向（每 41 m）
	float seamL = 1.0 - smoothstep( 0.01, 0.028, abs( rLat - 0.18 ) );
	float seamT = 1.0 - smoothstep( 0.012, 0.035, abs( fract( rS / 41.0 + 0.5 ) - 0.5 ) * 41.0 );
	float seam = max( seamL, seamT ) * ( 0.6 + 0.4 * rN2.r );
	diffuseColor.rgb *= 1.0 - 0.32 * seam;
	// 標線：邊線、起終點線、起跑格
	float edgeLine = step( uHalfWidth - 0.32, abs( rLat ) ) * step( abs( rLat ), uHalfWidth - 0.12 );
	float startLine = step( rS, 0.4 ) + step( uTrackLength - 0.4, rS );
	float gridZone = step( uTrackLength - 175.0, rS ) * step( rS, uTrackLength - 9.0 );
	float slotD = mod( uTrackLength - rS, 8.0 );
	float gridSide = mod( floor( ( uTrackLength - rS ) / 8.0 ), 2.0 ) * 2.0 - 1.0;
	float gridLine = gridZone * step( slotD, 0.16 ) * step( abs( rLat - gridSide * 2.6 ), 1.25 );
	float paint = clamp( edgeLine + startLine + gridLine, 0.0, 1.0 ) * ( 0.82 + 0.18 * rN2.r ) * ( 1.0 - 0.55 * rubber ) * ( 1.0 - 0.7 * crack );
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75, 0.75, 0.73 ), paint );
`;

const ROAD_ROUGHNESS = /* glsl */`
	roughnessFactor = clamp( roughnessFactor * ( 1.0 - 0.2 * rubber ) + 0.1 * crack + 0.05 * rPatch - 0.25 * paint, 0.05, 1.0 );
`;

const KERB_LAYER = /* glsl */`
	float kStripe = step( 0.5, fract( vKerb.x / ( 2.0 * uStripe ) ) );
	vec3 kPaint = mix( vec3( 0.58, 0.03, 0.025 ), vec3( 0.80, 0.80, 0.78 ), kStripe );
	vec4 kN = texture2D( uNoiseTex, vec2( vKerb.x * 0.045, vKerb.y * 0.5 ) );
	float detail = clamp( diffuseColor.r / 0.72, 0.6, 1.25 );
	diffuseColor.rgb = kPaint * detail;
	// 內側輪胎磨耗與橡膠沉積
	float kWear = ( 1.0 - smoothstep( 0.0, 0.55, vKerb.y ) ) * smoothstep( 0.35, 0.75, kN.g );
	diffuseColor.rgb *= 1.0 - 0.5 * kWear;
	// 外側凸紋陰影
	float rib = smoothstep( 0.5, 0.58, vKerb.y ) * ( 1.0 - smoothstep( 0.8, 0.86, vKerb.y ) );
	diffuseColor.rgb *= 1.0 - rib * 0.22 * ( 0.5 + 0.5 * sin( vKerb.x / uRumble * 6.2831853 ) );
	// 外緣細線
	diffuseColor.rgb *= 1.0 - 0.35 * smoothstep( 0.93, 0.99, vKerb.y );
`;

export class SurfaceMaterials {

	constructor( textures, ctx ) {

		this.tex = textures;
		this.ctx = ctx;
		this.noiseTex = textures.noise;
		this.crackTex = textures.cracks;
		const A = CONFIG.assets;
		this.convention = A.normalMapConvention;

		this.road = this._road( textures.asphalt );
		this.kerb = this._kerb( textures.kerb );
		this.grass = this._ground( textures.grass, 'grass', { tintA: [ 1.18, 1.1, 0.72 ], tintB: [ 0.78, 0.9, 0.7 ], macro: 0.0045, strength: 0.75 } );
		this.terrain = this._ground( textures.grass, 'terrain', { tintA: [ 1.2, 1.08, 0.7 ], tintB: [ 0.72, 0.85, 0.66 ], macro: 0.0016, strength: 0.9, displacement: false } );
		this.gravel = this._ground( textures.gravel, 'gravel', { tintA: [ 1.08, 1.04, 0.95 ], tintB: [ 0.86, 0.85, 0.84 ], macro: 0.01, strength: 0.5 } );
		this.runoff = this._ground( textures.asphalt, 'runoff', { tintA: [ 1.12, 1.12, 1.1 ], tintB: [ 0.9, 0.9, 0.92 ], macro: 0.02, strength: 0.4, color: 0xd8d8d8 } );
		this.metal = this._metal( textures.metal );

	}

	_base( set, name, opts = {} ) {

		const dispScale = opts.displacement === false ? 0 : ( CONFIG.assets.displacementScale[ name ] ?? 0.01 );
		const m = new THREE.MeshStandardMaterial( {
			name: `surface-${name}`,
			map: set.albedo,
			normalMap: set.normal,
			roughnessMap: set.roughness,
			aoMap: set.ao,
			aoMapIntensity: opts.aoIntensity ?? 1.0,
			displacementMap: dispScale > 0 ? set.displacement : null,
			displacementScale: dispScale,
			displacementBias: - dispScale * 0.5,
			roughness: 1.0,
			metalness: opts.metalness ?? 0.0,
			color: opts.color ?? 0xffffff,
			envMapIntensity: opts.envMapIntensity ?? 1.0
		} );
		const ns = opts.normalScale ?? 1.0;
		m.normalScale.set( ns, this.convention === 'DX' ? - ns : ns );
		return m;

	}

	_road( set ) {

		const m = this._base( set, 'asphalt', { normalScale: 1.0 } );
		const uniforms = {
			uNoiseTex: { value: this.noiseTex },
			uCrackTex: { value: this.crackTex },
			uHalfWidth: { value: CONFIG.track.roadWidth / 2 },
			uTrackLength: { value: 5000 },
			uAntiTile: { value: 1.0 }
		};
		this.roadUniforms = uniforms;
		this.ctx.registerMaterial( m, ( shader ) => {

			Object.assign( shader.uniforms, uniforms );
			shader.vertexShader = shader.vertexShader
				.replace( '#include <common>', '#include <common>\nattribute vec4 aRoad;\nvarying vec4 vRoad;' )
				.replace( '#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;' );
			shader.fragmentShader = shader.fragmentShader
				.replace( '#include <common>', '#include <common>\nvarying vec4 vRoad;\nuniform sampler2D uNoiseTex;\nuniform sampler2D uCrackTex;\nuniform float uHalfWidth;\nuniform float uTrackLength;\nuniform float uAntiTile;' )
				.replace( '#include <map_fragment>', ANTI_TILE_MAP + ROAD_LAYER )
				.replace( '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + ROAD_ROUGHNESS );

		}, 'road-v1' );
		return m;

	}

	_kerb( set ) {

		const m = this._base( set, 'kerb', { normalScale: 0.8 } );
		// 路緣石僅高於路面數毫米：以多邊形偏移避免遠距離深度衝突
		m.polygonOffset = true;
		m.polygonOffsetFactor = - 2;
		m.polygonOffsetUnits = - 4;
		const K = CONFIG.track.kerb;
		const uniforms = {
			uNoiseTex: { value: this.noiseTex },
			uStripe: { value: K.stripeLength },
			uRumble: { value: K.rumblePeriod }
		};
		this.ctx.registerMaterial( m, ( shader ) => {

			Object.assign( shader.uniforms, uniforms );
			shader.vertexShader = shader.vertexShader
				.replace( '#include <common>', '#include <common>\nattribute vec2 aKerb;\nvarying vec2 vKerb;' )
				.replace( '#include <begin_vertex>', '#include <begin_vertex>\nvKerb = aKerb;' );
			shader.fragmentShader = shader.fragmentShader
				.replace( '#include <common>', '#include <common>\nvarying vec2 vKerb;\nuniform sampler2D uNoiseTex;\nuniform float uStripe;\nuniform float uRumble;' )
				.replace( '#include <map_fragment>', '#include <map_fragment>\n' + KERB_LAYER );

		}, 'kerb-v1' );
		return m;

	}

	_ground( set, name, o ) {

		const m = this._base( set, name, { color: o.color, displacement: o.displacement } );
		const uniforms = {
			uNoiseTex: { value: this.noiseTex },
			uAntiTile: { value: 1.0 },
			uMacroScale: { value: o.macro },
			uMacroStrength: { value: o.strength },
			uMacroTintA: { value: new THREE.Vector3( ...o.tintA ) },
			uMacroTintB: { value: new THREE.Vector3( ...o.tintB ) },
			uFarBlend: { value: 1.0 }
		};
		this.ctx.registerMaterial( m, ( shader ) => {

			Object.assign( shader.uniforms, uniforms );
			shader.fragmentShader = shader.fragmentShader
				.replace( '#include <common>', '#include <common>\nuniform sampler2D uNoiseTex;\nuniform float uAntiTile;\nuniform float uMacroScale;\nuniform float uMacroStrength;\nuniform vec3 uMacroTintA;\nuniform vec3 uMacroTintB;\nuniform float uFarBlend;' )
				.replace( '#include <map_fragment>', ANTI_TILE_MAP + MACRO_VARIATION );

		}, 'ground-v1' );
		return m;

	}

	_metal( set ) {

		const m = this._base( set, 'metal', { metalness: 1.0, normalScale: 0.6, displacement: false } );
		m.roughness = 1.0;
		this.ctx.registerMaterial( m );
		return m;

	}

	setTrackLength( L ) {

		this.roadUniforms.uTrackLength.value = L;

	}

}
