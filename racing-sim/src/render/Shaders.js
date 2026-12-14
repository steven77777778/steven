// =============================================================================
//  Shaders.js — 後處理著色器
//  MotionBlurShader：以深度重建世界座標，透過上一幀的檢視投影矩陣重投影求每像素速度；
//    車體像素（落在車輛定向包圍盒內）改用車輛上一幀的矩陣 → 追車視角中車身清晰、
//    背景依速度拉出動態模糊；取樣時略過「車 / 背景」遮罩不同的樣本，避免邊緣拖影
//  GradeShader：Lift/Gamma/Gain、對比、飽和、色調、暗角、底片顆粒（色調映射後）
// =============================================================================
import * as THREE from 'three';

export const MotionBlurShader = {
	name: 'MotionBlurShader',
	defines: { SAMPLES: 12 },
	uniforms: {
		tDiffuse: { value: null },
		tDepth: { value: null },
		uInvViewProj: { value: new THREE.Matrix4() },
		uPrevViewProj: { value: new THREE.Matrix4() },
		uCarInv: { value: new THREE.Matrix4() },
		uPrevCar: { value: new THREE.Matrix4() },
		uCarCenter: { value: new THREE.Vector3( 0, 0.3, 0.2 ) },
		uCarHalf: { value: new THREE.Vector3( 1.08, 0.78, 2.95 ) },
		uScale: { value: 0.55 },
		uMaxLen: { value: 0.035 },
		uAspect: { value: 1.7778 },
		uNoise: { value: 0 }
	},
	vertexShader: /* glsl */`
		varying vec2 vUv;
		void main() {
			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
		}
	`,
	fragmentShader: /* glsl */`
		uniform sampler2D tDiffuse;
		uniform sampler2D tDepth;
		uniform mat4 uInvViewProj;
		uniform mat4 uPrevViewProj;
		uniform mat4 uCarInv;
		uniform mat4 uPrevCar;
		uniform vec3 uCarCenter;
		uniform vec3 uCarHalf;
		uniform float uScale;
		uniform float uMaxLen;
		uniform float uAspect;
		uniform float uNoise;
		varying vec2 vUv;

		vec3 worldAt( vec2 uv, float depth ) {
			vec4 ndc = vec4( uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0 );
			vec4 w = uInvViewProj * ndc;
			return w.xyz / w.w;
		}

		float carMask( vec3 wp ) {
			vec3 l = abs( ( uCarInv * vec4( wp, 1.0 ) ).xyz - uCarCenter );
			return step( l.x, uCarHalf.x ) * step( l.y, uCarHalf.y ) * step( l.z, uCarHalf.z );
		}

		float hash12( vec2 p ) {
			vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
			p3 += dot( p3, p3.yzx + 33.33 );
			return fract( ( p3.x + p3.y ) * p3.z );
		}

		void main() {
			vec4 base = texture2D( tDiffuse, vUv );
			if ( uScale <= 0.0 ) { gl_FragColor = base; return; }
			float d = texture2D( tDepth, vUv ).x;
			vec3 wp = worldAt( vUv, min( d, 0.9999995 ) );
			float m = carMask( wp );
			vec3 prevWp = wp;
			if ( m > 0.5 ) prevWp = ( uPrevCar * vec4( ( uCarInv * vec4( wp, 1.0 ) ).xyz, 1.0 ) ).xyz;
			vec4 pc = uPrevViewProj * vec4( prevWp, 1.0 );
			if ( pc.w <= 0.01 ) { gl_FragColor = base; return; }
			vec2 prevUv = pc.xy / pc.w * 0.5 + 0.5;
			vec2 vel = ( vUv - prevUv ) * uScale;
			float len = length( vec2( vel.x, vel.y / uAspect ) );
			if ( len > uMaxLen ) vel *= uMaxLen / len;
			if ( len < 0.0006 ) { gl_FragColor = base; return; }
			vec3 acc = base.rgb;
			float wsum = 1.0;
			float jitter = ( hash12( gl_FragCoord.xy + uNoise ) - 0.5 ) / float( SAMPLES );
			for ( int i = 0; i < SAMPLES; i ++ ) {
				float t = ( float( i ) + 0.5 ) / float( SAMPLES ) - 0.5 + jitter;
				vec2 suv = vUv + vel * t;
				if ( suv.x < 0.0 || suv.y < 0.0 || suv.x > 1.0 || suv.y > 1.0 ) continue;
				float sd = texture2D( tDepth, suv ).x;
				float sm = carMask( worldAt( suv, min( sd, 0.9999995 ) ) );
				if ( abs( sm - m ) > 0.5 ) continue;
				acc += texture2D( tDiffuse, suv ).rgb;
				wsum += 1.0;
			}
			gl_FragColor = vec4( acc / wsum, base.a );
		}
	`
};

export const GradeShader = {
	name: 'GradeShader',
	uniforms: {
		tDiffuse: { value: null },
		uLift: { value: new THREE.Vector3( 0, 0, 0 ) },
		uGamma: { value: new THREE.Vector3( 1, 1, 1 ) },
		uGain: { value: new THREE.Vector3( 1, 1, 1 ) },
		uTint: { value: new THREE.Vector3( 1, 1, 1 ) },
		uContrast: { value: 1.0 },
		uSaturation: { value: 1.0 },
		uGrain: { value: 0.0 },
		uTime: { value: 0.0 },
		uVigAmount: { value: 0.3 },
		uVigRadius: { value: 0.85 },
		uVigSoft: { value: 0.55 },
		uAspect: { value: 1.7778 },
		uResolution: { value: new THREE.Vector2( 1920, 1080 ) }
	},
	vertexShader: /* glsl */`
		varying vec2 vUv;
		void main() {
			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
		}
	`,
	fragmentShader: /* glsl */`
		uniform sampler2D tDiffuse;
		uniform vec3 uLift;
		uniform vec3 uGamma;
		uniform vec3 uGain;
		uniform vec3 uTint;
		uniform float uContrast;
		uniform float uSaturation;
		uniform float uGrain;
		uniform float uTime;
		uniform float uVigAmount;
		uniform float uVigRadius;
		uniform float uVigSoft;
		uniform float uAspect;
		uniform vec2 uResolution;
		varying vec2 vUv;

		float hash12( vec2 p ) {
			vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
			p3 += dot( p3, p3.yzx + 33.33 );
			return fract( ( p3.x + p3.y ) * p3.z );
		}

		void main() {
			vec4 c = texture2D( tDiffuse, vUv );
			vec3 col = clamp( c.rgb, 0.0, 1.0 );
			// Lift / Gamma / Gain
			col = col * uGain + uLift * ( 1.0 - col );
			col = pow( max( col, vec3( 0.0 ) ), 1.0 / max( uGamma, vec3( 0.01 ) ) );
			// 對比（以中灰為軸）
			col = clamp( ( col - 0.5 ) * uContrast + 0.5, 0.0, 1.0 );
			float l = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
			col = mix( vec3( l ), col, uSaturation ) * uTint;
			// 暗角
			vec2 p = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
			float r = length( p ) / length( vec2( uAspect, 1.0 ) * 0.5 );
			float vig = smoothstep( uVigRadius, uVigRadius - uVigSoft, r );
			col *= mix( 1.0 - uVigAmount, 1.0, vig );
			// 顆粒（暗部較明顯）
			float n = hash12( vUv * uResolution + fract( uTime * 13.7 ) * 100.0 ) - 0.5;
			col += n * uGrain * ( 1.0 - 0.6 * l );
			gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), c.a );
		}
	`
};
