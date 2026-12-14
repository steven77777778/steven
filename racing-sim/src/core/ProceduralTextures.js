// =============================================================================
//  ProceduralTextures.js — 素材缺少時的「程序化噪聲 PBR 貼圖」備用
//  每組都產生完整的 albedo / normal / roughness / ao / displacement（可無縫平鋪）
//  絕不使用單一純色
// =============================================================================
import * as THREE from 'three';
import { Perlin, worley2p, hash2i, mulberry32 } from './Noise.js';

const toSRGB8 = ( c ) => {

	c = c < 0 ? 0 : ( c > 1 ? 1 : c );
	const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow( c, 1 / 2.4 ) - 0.055;
	return Math.round( s * 255 );

};

const sat = ( x ) => ( x < 0 ? 0 : x > 1 ? 1 : x );
const sstep = ( a, b, x ) => {

	const t = sat( ( x - a ) / ( b - a ) );
	return t * t * ( 3 - 2 * t );

};

function makeDataTexture( data, size, srgb ) {

	const tex = new THREE.DataTexture( data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType );
	tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
	tex.magFilter = THREE.LinearFilter;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.generateMipmaps = true;
	tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
	tex.needsUpdate = true;
	return tex;

}

function grayToRGBA( arr, size ) {

	const out = new Uint8Array( size * size * 4 );
	for ( let i = 0; i < size * size; i ++ ) {

		const v = Math.round( sat( arr[ i ] ) * 255 );
		out[ i * 4 ] = v; out[ i * 4 + 1 ] = v; out[ i * 4 + 2 ] = v; out[ i * 4 + 3 ] = 255;

	}

	return out;

}

// 由高度圖（可平鋪）以 Sobel 算子產生 OpenGL 慣例法線圖
export function heightToNormal( H, size, strength ) {

	const out = new Uint8Array( size * size * 4 );
	const at = ( x, y ) => H[ ( ( y + size ) % size ) * size + ( ( x + size ) % size ) ];
	for ( let y = 0; y < size; y ++ ) {

		for ( let x = 0; x < size; x ++ ) {

			const dx = ( at( x + 1, y - 1 ) + 2 * at( x + 1, y ) + at( x + 1, y + 1 ) ) - ( at( x - 1, y - 1 ) + 2 * at( x - 1, y ) + at( x - 1, y + 1 ) );
			const dy = ( at( x - 1, y + 1 ) + 2 * at( x, y + 1 ) + at( x + 1, y + 1 ) ) - ( at( x - 1, y - 1 ) + 2 * at( x, y - 1 ) + at( x + 1, y - 1 ) );
			let nx = - dx * strength, ny = - dy * strength, nz = 1;
			const l = Math.hypot( nx, ny, nz );
			nx /= l; ny /= l; nz /= l;
			const i = ( y * size + x ) * 4;
			out[ i ] = Math.round( ( nx * 0.5 + 0.5 ) * 255 );
			out[ i + 1 ] = Math.round( ( ny * 0.5 + 0.5 ) * 255 );
			out[ i + 2 ] = Math.round( ( nz * 0.5 + 0.5 ) * 255 );
			out[ i + 3 ] = 255;

		}

	}

	return out;

}

// 可平鋪的盒狀模糊（用來估計凹陷 → AO）
function blurWrap( H, size, r ) {

	const tmp = new Float32Array( size * size ), out = new Float32Array( size * size );
	const inv = 1 / ( 2 * r + 1 );
	for ( let y = 0; y < size; y ++ ) {

		let sum = 0;
		for ( let k = - r; k <= r; k ++ ) sum += H[ y * size + ( ( k + size ) % size ) ];
		for ( let x = 0; x < size; x ++ ) {

			tmp[ y * size + x ] = sum * inv;
			sum += H[ y * size + ( ( x + r + 1 ) % size ) ] - H[ y * size + ( ( x - r + size ) % size ) ];

		}

	}

	for ( let x = 0; x < size; x ++ ) {

		let sum = 0;
		for ( let k = - r; k <= r; k ++ ) sum += tmp[ ( ( k + size ) % size ) * size + x ];
		for ( let y = 0; y < size; y ++ ) {

			out[ y * size + x ] = sum * inv;
			sum += tmp[ ( ( y + r + 1 ) % size ) * size + x ] - tmp[ ( ( y - r + size ) % size ) * size + x ];

		}

	}

	return out;

}

function cavityAO( H, size, radius, strength ) {

	const B = blurWrap( H, size, radius );
	const ao = new Float32Array( size * size );
	for ( let i = 0; i < ao.length; i ++ ) ao[ i ] = sat( 1 - Math.max( 0, B[ i ] - H[ i ] ) * strength );
	return ao;

}

// ---------------------------------------------------------------------------
// 各材質配方：輸出線性 albedo (r,g,b)、高度、粗糙度
// ---------------------------------------------------------------------------
const RECIPES = {

	asphalt( size, seed ) {

		const P = new Perlin( seed ), w = {}, w2 = {};
		const N = size * size;
		const H = new Float32Array( N ), R = new Float32Array( N ), A = new Float32Array( N * 3 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				const grain = P.fbm2p( u * 16, v * 16, 5, 16 );
				const broad = P.fbm2p( u * 4, v * 4, 3, 4 );
				// 骨材約 4–5 cm 一格（4 m 貼圖 / 88 格），粒徑不一；顏色僅比瀝青膠結料略亮（磨耗後的灰）
				worley2p( u * 88, v * 88, 88, seed + 3, w );
				worley2p( u * 150, v * 150, 150, seed + 7, w2 );
				const stone = sstep( 0.36, 0.14, w.f1 ) * ( w.id > 0.4 ? 1 : 0 ) * ( 0.55 + 0.45 * w.id );
				const pit = sstep( 0.14, 0.05, w2.f1 ) * ( w2.id < 0.18 ? 1 : 0 );
				// 骨材凸起很低（磨耗路面），避免逆光時每顆石頭都形成高光亮點
				const h = 0.5 + 0.2 * grain + 0.09 * stone - 0.18 * pit;
				const i = y * size + x;
				H[ i ] = h;
				const base = 0.052 + 0.012 * broad + 0.012 * grain;
				const sc = 0.085 + 0.05 * w.id;
				let r = base, g = base, b = base * 1.03;
				r += stone * ( sc * 1.03 - base ); g += stone * ( sc - base ); b += stone * ( sc * 0.97 - base );
				r *= 1 - 0.45 * pit; g *= 1 - 0.45 * pit; b *= 1 - 0.45 * pit;
				A[ i * 3 ] = r; A[ i * 3 + 1 ] = g; A[ i * 3 + 2 ] = b;
				R[ i ] = sat( 0.86 + 0.05 * grain - 0.04 * stone + 0.05 * pit );

			}

		}

		return { H, R, A, normalStrength: 1.0, aoRadius: 2, aoStrength: 1.6 };

	},

	grass( size, seed ) {

		const P = new Perlin( seed ), w = {};
		const N = size * size;
		const H = new Float32Array( N ), R = new Float32Array( N ), A = new Float32Array( N * 3 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				// 草葉：各向異性高頻噪聲（縱向拉長）+ 叢聚
				let blades = 0, amp = 1, norm = 0;
				for ( let o = 0; o < 4; o ++ ) {

					const pu = 64 << o, pv = 16 << o;
					blades += P.noise2p( u * pu + o * 7, v * pv + o * 3, pu, pv ) * amp;
					norm += amp; amp *= 0.55;

				}

				blades /= norm;
				worley2p( u * 40, v * 40, 40, seed + 11, w );
				const clump = sstep( 0.9, 0.2, w.f1 );
				const dry = sstep( 0.05, 0.45, P.fbm2p( u * 3, v * 3, 3, 3 ) );
				const soil = sstep( 0.25, 0.55, - P.fbm2p( u * 8 + 3, v * 8, 3, 8 ) );
				const h = 0.45 + 0.35 * blades + 0.2 * clump - 0.25 * soil;
				const i = y * size + x;
				H[ i ] = h;
				const lum = 0.75 + 0.5 * blades;
				let r = ( 0.052 + 0.07 * dry ) * lum, g = ( 0.115 + 0.05 * dry ) * lum, b = ( 0.028 + 0.012 * dry ) * lum;
				r = r * ( 1 - soil ) + 0.085 * soil; g = g * ( 1 - soil ) + 0.065 * soil; b = b * ( 1 - soil ) + 0.045 * soil;
				A[ i * 3 ] = r; A[ i * 3 + 1 ] = g; A[ i * 3 + 2 ] = b;
				R[ i ] = sat( 0.82 + 0.1 * blades + 0.06 * soil );

			}

		}

		return { H, R, A, normalStrength: 3.5, aoRadius: 2, aoStrength: 2.5 };

	},

	gravel( size, seed ) {

		const P = new Perlin( seed ), w = {}, ws = {};
		const N = size * size;
		const H = new Float32Array( N ), R = new Float32Array( N ), A = new Float32Array( N * 3 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				const warp = P.fbm2p( u * 8, v * 8, 3, 8 ) * 0.35;
				worley2p( u * 22 + warp, v * 22 - warp, 22, seed + 5, w );
				worley2p( u * 70, v * 70, 70, seed + 9, ws );
				const dome = sat( ( w.f2 - w.f1 ) * 2.4 );
				const small = sat( ( ws.f2 - ws.f1 ) * 2.0 ) * 0.35;
				const h = Math.sqrt( dome ) * 0.75 + small * 0.25 + 0.05 * P.fbm2p( u * 32, v * 32, 3, 32 );
				const i = y * size + x;
				H[ i ] = h;
				const id = w.id;
				let r, g, b;
				if ( id < 0.45 ) {

					r = 0.42; g = 0.36; b = 0.27;

				} else if ( id < 0.8 ) {

					r = 0.33; g = 0.32; b = 0.30;

				} else {

					r = 0.2; g = 0.18; b = 0.16;

				}

				const shade = 0.55 + 0.45 * sat( h * 1.4 );
				const tint = 0.85 + 0.3 * hash2i( Math.floor( id * 1e5 ), 3, seed );
				A[ i * 3 ] = r * shade * tint; A[ i * 3 + 1 ] = g * shade * tint; A[ i * 3 + 2 ] = b * shade * tint;
				R[ i ] = sat( 0.68 + 0.25 * ( 1 - dome ) + 0.05 * P.noise2p( u * 40, v * 40, 40, 40 ) );

			}

		}

		return { H, R, A, normalStrength: 5.0, aoRadius: 4, aoStrength: 2.2 };

	},

	kerb( size, seed ) {

		// 混凝土 / 漆面基底（紅白條紋於著色器內疊加）
		const P = new Perlin( seed ), w = {};
		const N = size * size;
		const H = new Float32Array( N ), R = new Float32Array( N ), A = new Float32Array( N * 3 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				const n = P.fbm2p( u * 24, v * 24, 4, 24 );
				const blot = sstep( 0.2, 0.5, P.fbm2p( u * 4 + 9, v * 4, 3, 4 ) );
				worley2p( u * 90, v * 90, 90, seed + 2, w );
				const pore = sstep( 0.12, 0.03, w.f1 ) * ( w.id < 0.3 ? 1 : 0 );
				const i = y * size + x;
				H[ i ] = 0.5 + 0.18 * n - 0.4 * pore;
				const l = 0.82 + 0.1 * n - 0.18 * blot - 0.35 * pore;
				A[ i * 3 ] = l; A[ i * 3 + 1 ] = l * 0.995; A[ i * 3 + 2 ] = l * 0.98;
				R[ i ] = sat( 0.55 + 0.15 * n + 0.2 * blot );

			}

		}

		return { H, R, A, normalStrength: 1.6, aoRadius: 2, aoStrength: 2 };

	},

	metal( size, seed ) {

		// 熱浸鍍鋅鋼板：結晶花紋 + 拉絲 + 白鏽
		const P = new Perlin( seed ), w = {};
		const N = size * size;
		const H = new Float32Array( N ), R = new Float32Array( N ), A = new Float32Array( N * 3 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				worley2p( u * 12, v * 12, 12, seed + 4, w );
				const spangle = w.id;
				const brushed = P.noise2p( u * 256, v * 4, 256, 4 ) * 0.5 + P.noise2p( u * 128, v * 2, 128, 2 ) * 0.5;
				const rust = sstep( 0.28, 0.5, P.fbm2p( u * 6, v * 6, 4, 6 ) );
				const i = y * size + x;
				H[ i ] = 0.5 + 0.05 * brushed + 0.08 * rust + 0.02 * spangle;
				const l = 0.56 + 0.1 * spangle + 0.03 * brushed;
				A[ i * 3 ] = l * ( 1 - 0.1 * rust ) + 0.1 * rust; A[ i * 3 + 1 ] = l + 0.08 * rust; A[ i * 3 + 2 ] = l * 1.01 + 0.06 * rust;
				R[ i ] = sat( 0.32 + 0.18 * spangle + 0.08 * brushed + 0.35 * rust );

			}

		}

		return { H, R, A, normalStrength: 0.8, aoRadius: 2, aoStrength: 1.2 };

	},

	concrete( size, seed ) {

		const P = new Perlin( seed ), w = {};
		const N = size * size;
		const H = new Float32Array( N ), R = new Float32Array( N ), A = new Float32Array( N * 3 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				const n = P.fbm2p( u * 12, v * 12, 5, 12 );
				const stain = sstep( 0.0, 0.5, P.fbm2p( u * 2, v * 3, 3, 2 ) );
				worley2p( u * 64, v * 64, 64, seed, w );
				const pore = sstep( 0.1, 0.02, w.f1 ) * ( w.id < 0.25 ? 1 : 0 );
				const i = y * size + x;
				H[ i ] = 0.5 + 0.2 * n - 0.4 * pore;
				const l = 0.36 + 0.06 * n - 0.1 * stain - 0.12 * pore;
				A[ i * 3 ] = l; A[ i * 3 + 1 ] = l * 0.99; A[ i * 3 + 2 ] = l * 0.96;
				R[ i ] = sat( 0.78 + 0.12 * n );

			}

		}

		return { H, R, A, normalStrength: 1.8, aoRadius: 2, aoStrength: 2 };

	}

};

export class ProceduralTextures {

	static recipeNames() {

		return Object.keys( RECIPES );

	}

	// 產生完整 PBR 貼圖組
	static generateSet( name, size = 512, seed = 1 ) {

		const recipe = RECIPES[ name ] || RECIPES.concrete;
		const { H, R, A, normalStrength, aoRadius, aoStrength } = recipe( size, seed );
		const N = size * size;
		const albedo = new Uint8Array( N * 4 );
		for ( let i = 0; i < N; i ++ ) {

			albedo[ i * 4 ] = toSRGB8( A[ i * 3 ] );
			albedo[ i * 4 + 1 ] = toSRGB8( A[ i * 3 + 1 ] );
			albedo[ i * 4 + 2 ] = toSRGB8( A[ i * 3 + 2 ] );
			albedo[ i * 4 + 3 ] = 255;

		}

		// 高度正規化到 0..1 作為 displacement
		let lo = Infinity, hi = - Infinity;
		for ( let i = 0; i < N; i ++ ) {

			if ( H[ i ] < lo ) lo = H[ i ]; if ( H[ i ] > hi ) hi = H[ i ];

		}

		const Hn = new Float32Array( N );
		for ( let i = 0; i < N; i ++ ) Hn[ i ] = ( H[ i ] - lo ) / Math.max( 1e-6, hi - lo );
		const ao = cavityAO( Hn, size, aoRadius, aoStrength );
		const set = {
			albedo: makeDataTexture( albedo, size, true ),
			normal: makeDataTexture( heightToNormal( Hn, size, normalStrength * ( size / 512 ) ), size, false ),
			roughness: makeDataTexture( grayToRGBA( R, size ), size, false ),
			ao: makeDataTexture( grayToRGBA( ao, size ), size, false ),
			displacement: makeDataTexture( grayToRGBA( Hn, size ), size, false ),
			procedural: true
		};
		for ( const k of [ 'albedo', 'normal', 'roughness', 'ao', 'displacement' ] ) set[ k ].name = `procedural-${name}-${k}`;
		return set;

	}

	// 低頻多通道噪聲（著色器內的大尺度變化、補丁）
	static makeNoiseTexture( size = 256, seed = 99 ) {

		const P = new Perlin( seed );
		const data = new Uint8Array( size * size * 4 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size, i = ( y * size + x ) * 4;
				data[ i ] = Math.round( sat( 0.5 + 0.5 * P.fbm2p( u * 4, v * 4, 5, 4 ) * 1.6 ) * 255 );
				data[ i + 1 ] = Math.round( sat( 0.5 + 0.5 * P.fbm2p( u * 8 + 3, v * 8, 4, 8 ) * 1.6 ) * 255 );
				data[ i + 2 ] = Math.round( sat( 0.5 + 0.5 * P.fbm2p( u * 16 + 5, v * 16, 3, 16 ) * 1.6 ) * 255 );
				data[ i + 3 ] = Math.round( sat( 0.5 + 0.5 * P.fbm2p( u * 32 + 1, v * 32, 2, 32 ) * 1.6 ) * 255 );

			}

		}

		const t = makeDataTexture( data, size, false );
		t.name = 'procedural-noise';
		return t;

	}

	// 路面裂紋遮罩（R：裂紋、G：修補塊、B：細紋）
	static makeCrackTexture( size = 512, seed = 21 ) {

		const P = new Perlin( seed ), w = {}, w2 = {};
		const data = new Uint8Array( size * size * 4 );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				const wx = P.fbm2p( u * 6, v * 6, 4, 6 ) * 0.6, wy = P.fbm2p( u * 6 + 7, v * 6 + 3, 4, 6 ) * 0.6;
				worley2p( u * 9 + wx, v * 9 + wy, 9, seed, w );
				worley2p( u * 31 + wx * 2, v * 31 + wy * 2, 31, seed + 1, w2 );
				const region = sstep( 0.1, 0.45, P.fbm2p( u * 3, v * 3, 3, 3 ) );
				const crack = sstep( 0.05, 0.0, w.f2 - w.f1 ) * region;
				const fine = sstep( 0.035, 0.0, w2.f2 - w2.f1 ) * region * 0.6;
				const patch = sstep( 0.55, 0.6, P.fbm2p( u * 2 + 11, v * 2, 3, 2 ) * 0.5 + 0.5 );
				const i = ( y * size + x ) * 4;
				data[ i ] = Math.round( sat( crack ) * 255 );
				data[ i + 1 ] = Math.round( patch * 255 );
				data[ i + 2 ] = Math.round( sat( fine ) * 255 );
				data[ i + 3 ] = 255;

			}

		}

		const t = makeDataTexture( data, size, false );
		t.name = 'procedural-cracks';
		return t;

	}

	// 樹皮（程序化樹木用）
	static makeBarkSet( size = 256, seed = 31, conifer = true ) {

		const P = new Perlin( seed );
		const N = size * size;
		const H = new Float32Array( N ), albedo = new Uint8Array( N * 4 ), rough = new Float32Array( N );
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const u = x / size, v = y / size;
				const ridges = P.ridged2p( u * 8, v * 2, 4, conifer ? 8 : 4 );
				const flakes = P.fbm2p( u * 16, v * 16, 3, 16 );
				const h = conifer ? 0.6 * ridges + 0.4 * ( flakes * 0.5 + 0.5 ) : 0.25 * ridges + 0.75 * ( 0.5 + 0.5 * P.fbm2p( u * 6, v * 6, 4, 6 ) );
				const i = y * size + x;
				H[ i ] = h;
				const l = conifer ? 0.06 + 0.07 * h : 0.16 + 0.08 * h;
				const r = conifer ? l * 1.15 : l, g = conifer ? l * 0.92 : l * 0.98, b = conifer ? l * 0.78 : l * 0.95;
				albedo[ i * 4 ] = toSRGB8( r ); albedo[ i * 4 + 1 ] = toSRGB8( g ); albedo[ i * 4 + 2 ] = toSRGB8( b ); albedo[ i * 4 + 3 ] = 255;
				rough[ i ] = 0.85 + 0.1 * flakes;

			}

		}

		return {
			albedo: makeDataTexture( albedo, size, true ),
			normal: makeDataTexture( heightToNormal( H, size, 4 ), size, false ),
			roughness: makeDataTexture( grayToRGBA( rough, size ), size, false )
		};

	}

	// 碳纖維斜紋編織
	static makeCarbonTexture( size = 256 ) {

		const data = new Uint8Array( size * size * 4 );
		const cells = 16;
		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const cx = Math.floor( x / size * cells ), cy = Math.floor( y / size * cells );
				const fx = ( x / size * cells ) % 1, fy = ( y / size * cells ) % 1;
				const twill = ( ( cx + cy ) >> 1 ) & 1;
				const along = twill ? fx : fy;
				const shade = 0.5 + 0.5 * Math.sin( along * Math.PI );
				const l = 0.018 + 0.035 * shade * ( twill ? 1 : 0.8 );
				const i = ( y * size + x ) * 4;
				const s = toSRGB8( l );
				data[ i ] = s; data[ i + 1 ] = s; data[ i + 2 ] = toSRGB8( l * 1.08 ); data[ i + 3 ] = 255;

			}

		}

		const t = makeDataTexture( data, size, true );
		t.name = 'procedural-carbon';
		return t;

	}

	// 煞車標示牌文字貼圖（無商標）
	static makeSignTexture( text, options = {} ) {

		const c = document.createElement( 'canvas' );
		c.width = 512; c.height = 360;
		const g = c.getContext( '2d' );
		const rnd = mulberry32( text.length * 97 + text.charCodeAt( 0 ) );
		g.fillStyle = options.background || '#f2f2ee';
		g.fillRect( 0, 0, c.width, c.height );
		g.lineWidth = 26;
		g.strokeStyle = options.border || '#151515';
		g.strokeRect( 13, 13, c.width - 26, c.height - 26 );
		g.fillStyle = options.color || '#111111';
		g.font = 'bold 210px "Arial Narrow", Arial, Helvetica, sans-serif';
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.fillText( text, c.width / 2, c.height / 2 + 8 );
		// 髒污與刮痕
		for ( let i = 0; i < 380; i ++ ) {

			g.fillStyle = `rgba(60,50,40,${0.02 + rnd() * 0.06})`;
			const r = 2 + rnd() * 18;
			g.beginPath();
			g.arc( rnd() * c.width, c.height * ( 0.55 + rnd() * 0.45 ), r, 0, Math.PI * 2 );
			g.fill();

		}

		for ( let i = 0; i < 60; i ++ ) {

			g.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.1})`;
			g.lineWidth = 1;
			g.beginPath();
			const x = rnd() * c.width, y = rnd() * c.height;
			g.moveTo( x, y ); g.lineTo( x + ( rnd() - 0.5 ) * 60, y + ( rnd() - 0.5 ) * 20 );
			g.stroke();

		}

		const t = new THREE.CanvasTexture( c );
		t.colorSpace = THREE.SRGBColorSpace;
		t.anisotropy = 8;
		return t;

	}

}
