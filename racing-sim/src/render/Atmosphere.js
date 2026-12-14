// =============================================================================
//  Atmosphere.js — 遠景大氣霧與空氣透視（取代 three.js 內建霧）
//  • 指數高度霧：沿視線對密度 a·e^(-b·h) 做解析積分
//  • 分頻消光（藍光較多）→ 遠景自然偏藍、對比下降
//  • 霧色取自環境貼圖（PMREM）在視線方向地平線附近的輻射 → 與天空無縫銜接
//  • 朝太陽方向加入 Mie 前向散射（逆光時遠景發亮）
//  使用方式：scene.fog = new FogExp2(...)（只用來啟用 USE_FOG），
//  並以 RenderContext.registerMaterial 將共享 uniforms 注入材質
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';

let patched = false;

function patchChunks() {

	if ( patched ) return;
	patched = true;
	THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
	varying vec3 vFogWorldOffset;
#endif
`;
	THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
	// 視空間位置轉回世界方向（相機 → 頂點的世界向量）
	vFogWorldOffset = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif
`;
	THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
	varying vec3 vFogWorldOffset;
	uniform vec3 uAtmoSunDir;
	uniform vec3 uAtmoSunColor;
	uniform vec3 uAtmoFogColor;
	uniform vec4 uAtmoParams; // x: 密度, y: 高度衰減, z: 基準高度, w: 環境色倍率
	uniform vec3 uAtmoExtinction;
	uniform vec3 uAtmoMie; // x: 強度, y: 指數, z: 最大不透明度
#endif
`;
	THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
	{
		vec3 fogRay = vFogWorldOffset;
		float fogDist = length( fogRay );
		vec3 fogDir = fogRay / max( fogDist, 1e-4 );
		float fogB = uAtmoParams.y;
		float camH = max( cameraPosition.y - uAtmoParams.z, - 300.0 );
		float kH = fogB * fogRay.y;
		float heightTerm = abs( kH ) > 1e-4 ? ( 1.0 - exp( - kH ) ) / kH : 1.0;
		float tau = uAtmoParams.x * fogDist * exp( - fogB * camH ) * heightTerm;
		vec3 trans = exp( - tau * uAtmoExtinction );
		trans = max( trans, vec3( 1.0 - uAtmoMie.z ) );
		vec3 fogCol = uAtmoFogColor;
		#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
			vec3 envDir = normalize( vec3( fogDir.x, max( fogDir.y, 0.0 ) * 0.5 + 0.05, fogDir.z ) );
			fogCol = mix( uAtmoFogColor, textureLod( envMap, envMapRotation * envDir, roughnessToMip( 0.55 ) ).rgb * uAtmoParams.w, 0.85 );
		#endif
		float mie = pow( max( dot( fogDir, uAtmoSunDir ), 0.0 ), uAtmoMie.y ) * uAtmoMie.x;
		vec3 inscatter = ( fogCol + uAtmoSunColor * mie ) * ( 1.0 - trans );
		gl_FragColor.rgb = gl_FragColor.rgb * trans + inscatter;
	}
#endif
`;

}

export class Atmosphere {

	constructor() {

		patchChunks();
		const A = CONFIG.atmosphere;
		this.uniforms = {
			uAtmoSunDir: { value: new THREE.Vector3( 0, 1, 0 ) },
			uAtmoSunColor: { value: new THREE.Color( 1, 0.95, 0.88 ) },
			uAtmoFogColor: { value: new THREE.Color( 0.62, 0.70, 0.82 ) },
			uAtmoParams: { value: new THREE.Vector4( A.density, A.heightFalloff, A.baseHeight, CONFIG.lighting.envIntensity ) },
			uAtmoExtinction: { value: new THREE.Vector3( ...A.extinctionRGB ) },
			uAtmoMie: { value: new THREE.Vector3( A.mieStrength, A.miePower, A.maxOpacity ) }
		};
		// 只用於啟用 USE_FOG（實際計算由上方 chunk 完成）
		this.fog = new THREE.FogExp2( 0x9fb3cc, 0.0001 );

	}

	setSun( dir, color, intensityScale = 1 ) {

		this.uniforms.uAtmoSunDir.value.copy( dir ).normalize();
		this.uniforms.uAtmoSunColor.value.copy( color ).multiplyScalar( intensityScale );

	}

	setFogColor( color ) {

		this.uniforms.uAtmoFogColor.value.copy( color );
		this.fog.color.copy( color );

	}

	setEnvScale( s ) {

		this.uniforms.uAtmoParams.value.w = s;

	}

	setDensity( d ) {

		this.uniforms.uAtmoParams.value.x = d;

	}

}
