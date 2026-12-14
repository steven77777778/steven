// =============================================================================
//  Noise.js — 可設定種子的 Perlin / fBm / Worley 噪聲（含可平鋪的週期版本）
//  用於：程序化 PBR 備用貼圖、路面起伏、地形、植被分佈、鏡頭震動
// =============================================================================

export function mulberry32( seed ) {

	let a = seed >>> 0;
	return function () {

		a = ( a + 0x6D2B79F5 ) >>> 0;
		let t = a;
		t = Math.imul( t ^ ( t >>> 15 ), t | 1 );
		t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

// 整數座標雜湊 → [0,1)
export function hash2i( x, y, seed = 0 ) {

	let h = ( Math.imul( x | 0, 374761393 ) + Math.imul( y | 0, 668265263 ) + Math.imul( seed | 0, 2147483647 ) ) | 0;
	h = Math.imul( h ^ ( h >>> 13 ), 1274126177 );
	h ^= h >>> 16;
	return ( h >>> 0 ) / 4294967296;

}

function fade( t ) {

	return t * t * t * ( t * ( t * 6 - 15 ) + 10 );

}

const GRAD2 = [
	[ 1, 1 ], [ - 1, 1 ], [ 1, - 1 ], [ - 1, - 1 ],
	[ 1.4142, 0 ], [ - 1.4142, 0 ], [ 0, 1.4142 ], [ 0, - 1.4142 ]
];

export class Perlin {

	constructor( seed = 1 ) {

		const rnd = mulberry32( seed );
		const p = new Uint8Array( 256 );
		for ( let i = 0; i < 256; i ++ ) p[ i ] = i;
		for ( let i = 255; i > 0; i -- ) {

			const j = Math.floor( rnd() * ( i + 1 ) );
			const t = p[ i ]; p[ i ] = p[ j ]; p[ j ] = t;

		}

		this.perm = new Uint8Array( 512 );
		for ( let i = 0; i < 512; i ++ ) this.perm[ i ] = p[ i & 255 ];

	}

	_g2( hash, x, y ) {

		const g = GRAD2[ hash & 7 ];
		return g[ 0 ] * x + g[ 1 ] * y;

	}

	// 1D：用 2D 的一條切線
	noise1( x ) {

		return this.noise2( x, 0.5 );

	}

	// 2D Perlin，範圍約 [-1, 1]
	noise2( x, y ) {

		const xi = Math.floor( x ), yi = Math.floor( y );
		const xf = x - xi, yf = y - yi;
		const X = xi & 255, Y = yi & 255;
		const p = this.perm;
		const aa = p[ p[ X ] + Y ], ab = p[ p[ X ] + Y + 1 ];
		const ba = p[ p[ X + 1 ] + Y ], bb = p[ p[ X + 1 ] + Y + 1 ];
		const u = fade( xf ), v = fade( yf );
		const x1 = this._g2( aa, xf, yf ) + u * ( this._g2( ba, xf - 1, yf ) - this._g2( aa, xf, yf ) );
		const x2 = this._g2( ab, xf, yf - 1 ) + u * ( this._g2( bb, xf - 1, yf - 1 ) - this._g2( ab, xf, yf - 1 ) );
		return ( x1 + v * ( x2 - x1 ) ) * 0.72;

	}

	// 週期性 2D Perlin（px, py 為整數週期）→ 可無縫平鋪
	noise2p( x, y, px, py ) {

		const xi = Math.floor( x ), yi = Math.floor( y );
		const xf = x - xi, yf = y - yi;
		const x0 = ( ( xi % px ) + px ) % px, y0 = ( ( yi % py ) + py ) % py;
		const x1 = ( x0 + 1 ) % px, y1 = ( y0 + 1 ) % py;
		const p = this.perm;
		const aa = p[ p[ x0 & 255 ] + ( y0 & 255 ) ], ab = p[ p[ x0 & 255 ] + ( y1 & 255 ) ];
		const ba = p[ p[ x1 & 255 ] + ( y0 & 255 ) ], bb = p[ p[ x1 & 255 ] + ( y1 & 255 ) ];
		const u = fade( xf ), v = fade( yf );
		const n00 = this._g2( aa, xf, yf ), n10 = this._g2( ba, xf - 1, yf );
		const n01 = this._g2( ab, xf, yf - 1 ), n11 = this._g2( bb, xf - 1, yf - 1 );
		const x1v = n00 + u * ( n10 - n00 );
		const x2v = n01 + u * ( n11 - n01 );
		return ( x1v + v * ( x2v - x1v ) ) * 0.72;

	}

	// fBm（非週期）
	fbm2( x, y, octaves = 5, lacunarity = 2.0, gain = 0.5 ) {

		let sum = 0, amp = 1, freq = 1, norm = 0;
		for ( let i = 0; i < octaves; i ++ ) {

			sum += this.noise2( x * freq + i * 17.13, y * freq - i * 9.71 ) * amp;
			norm += amp;
			amp *= gain;
			freq *= lacunarity;

		}

		return sum / norm;

	}

	// fBm（週期，period 為第一層的整數週期，每層 ×2）
	fbm2p( x, y, octaves, period, gain = 0.5 ) {

		let sum = 0, amp = 1, freq = 1, norm = 0;
		for ( let i = 0; i < octaves; i ++ ) {

			const per = period * freq;
			sum += this.noise2p( x * freq + i * 31, y * freq + i * 17, per, per ) * amp;
			norm += amp;
			amp *= gain;
			freq *= 2;

		}

		return sum / norm;

	}

	// 脊狀噪聲（裂縫、樹皮）
	ridged2p( x, y, octaves, period ) {

		let sum = 0, amp = 0.5, freq = 1, norm = 0;
		for ( let i = 0; i < octaves; i ++ ) {

			const per = period * freq;
			const n = 1 - Math.abs( this.noise2p( x * freq + i * 13, y * freq + i * 7, per, per ) );
			sum += n * n * amp;
			norm += amp;
			amp *= 0.5;
			freq *= 2;

		}

		return sum / norm;

	}

}

// 週期 Worley（Voronoi）噪聲：回傳 F1、F2、最近細胞 id（0..1）
export function worley2p( x, y, period, seed, out ) {

	const xi = Math.floor( x ), yi = Math.floor( y );
	let f1 = 1e9, f2 = 1e9, id = 0;
	for ( let oy = - 1; oy <= 1; oy ++ ) {

		for ( let ox = - 1; ox <= 1; ox ++ ) {

			const cx = xi + ox, cy = yi + oy;
			const wx = ( ( cx % period ) + period ) % period;
			const wy = ( ( cy % period ) + period ) % period;
			const fx = cx + hash2i( wx, wy, seed );
			const fy = cy + hash2i( wx, wy, seed + 101 );
			const dx = fx - x, dy = fy - y;
			const d = Math.sqrt( dx * dx + dy * dy );
			if ( d < f1 ) {

				f2 = f1; f1 = d; id = hash2i( wx, wy, seed + 999 );

			} else if ( d < f2 ) {

				f2 = d;

			}

		}

	}

	out.f1 = f1; out.f2 = f2; out.id = id;
	return out;

}

// 鏡頭震動用：多頻率 1D Perlin
export class ShakeNoise {

	constructor( seed = 7 ) {

		this.p = new Perlin( seed );

	}

	sample( t, channel ) {

		const o = channel * 37.77;
		return this.p.noise2( t, o ) * 0.6 + this.p.noise2( t * 2.13, o + 11.1 ) * 0.28 + this.p.noise2( t * 4.71, o + 23.7 ) * 0.12;

	}

}
