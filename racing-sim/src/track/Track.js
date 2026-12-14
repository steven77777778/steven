// =============================================================================
//  Track.js — 賽道核心：樣條中心線、高程、外傾、路面起伏、路緣石/緩衝區配置、
//  地形引導高度場，以及物理用的地面查詢（高度 / 法線 / 表面種類 / 護欄距離）
//  渲染網格與物理共用同一個高度函式 → 視覺與手感一致
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { CENTERLINE_EN, ELEVATION_PROFILE, CAMBER_OVERRIDES } from './TrackData.js';
import { Perlin } from '../core/Noise.js';
import { clamp, lerp, smoothstep, smoothCyclic, wrapIndex } from '../core/MathUtil.js';

export const SURFACE = { ASPHALT: 0, KERB: 1, RUNOFF: 2, GRASS: 3, GRAVEL: 4 };
export const SURFACE_NAMES = [ 'asphalt', 'kerb', 'runoff', 'grass', 'gravel' ];
export const RUNOFF_TYPE = { GRASS: 0, GRAVEL: 1, ASPHALT: 2 };

export class Track {

	constructor() {

		const T = CONFIG.track;
		this.cfg = T;
		this.halfWidth = T.roadWidth / 2;
		this.kerbWidth = T.kerb.width;
		this.noise = new Perlin( 4242 );
		this.terrainNoise = new Perlin( 777 );
		this._buildCenterline();
		this._buildElevation();
		this._buildCurvatureAndBanking();
		this._buildGrid();
		this._buildZones();
		this._buildExtents();
		this._buildTerrainGuide();
		this._q = { f: 0, i: 0, s: 0, t: 0, side: 1, dist: 0 };
		this._g = { height: 0, normal: new THREE.Vector3( 0, 1, 0 ), surface: 0, kerb: 0, f: 0, t: 0, barrier: 0, side: 1 };

	}

	// ---------------------------------------------------------------------
	// 中心線
	// ---------------------------------------------------------------------
	_buildCenterline() {

		const raw = [];
		for ( let i = 0; i < CENTERLINE_EN.length; i += 2 ) raw.push( new THREE.Vector3( CENTERLINE_EN[ i ], 0, - CENTERLINE_EN[ i + 1 ] ) );
		// 細分長直線，避免 Catmull-Rom 在直道產生擺動
		const dense = [];
		for ( let i = 0; i < raw.length; i ++ ) {

			const a = raw[ i ], b = raw[ ( i + 1 ) % raw.length ];
			const k = Math.max( 1, Math.ceil( a.distanceTo( b ) / 40 ) );
			for ( let j = 0; j < k; j ++ ) dense.push( a.clone().lerp( b, j / k ) );

		}

		const curve0 = new THREE.CatmullRomCurve3( dense, true, 'centripetal' );
		curve0.arcLengthDivisions = dense.length * 60;
		// GPS 原始資料在髮夾彎的點很稀疏 → 局部曲率過大；限制最小轉彎半徑
		const pre = curve0.getSpacedPoints( Math.round( curve0.getLength() ) ).slice( 0, - 1 );
		this._limitCurvature( pre, this.cfg.minCornerRadius );
		const ctrl = [];
		for ( let i = 0; i < pre.length; i += 4 ) ctrl.push( pre[ i ] );
		const curve = new THREE.CatmullRomCurve3( ctrl, true, 'centripetal' );
		curve.arcLengthDivisions = ctrl.length * 30;
		this.curve = curve;
		const L = curve.getLength();
		const N = Math.round( L / this.cfg.sampleSpacing );
		this.length = L;
		this.N = N;
		this.ds = L / N;
		const pts = curve.getSpacedPoints( N );
		this.cx = new Float64Array( N );
		this.cz = new Float64Array( N );
		for ( let i = 0; i < N; i ++ ) {

			this.cx[ i ] = pts[ i ].x;
			this.cz[ i ] = pts[ i ].z;

		}

		// 切線（水平）與左法線
		this.tx = new Float32Array( N ); this.tz = new Float32Array( N );
		this.nx = new Float32Array( N ); this.nz = new Float32Array( N );
		for ( let i = 0; i < N; i ++ ) {

			const a = wrapIndex( i - 1, N ), b = wrapIndex( i + 1, N );
			let dx = this.cx[ b ] - this.cx[ a ], dz = this.cz[ b ] - this.cz[ a ];
			const l = Math.hypot( dx, dz ) || 1;
			dx /= l; dz /= l;
			this.tx[ i ] = dx; this.tz[ i ] = dz;
			// left = up × forward = (fz, 0, -fx)
			this.nx[ i ] = dz; this.nz[ i ] = - dx;

		}

		let minX = Infinity, maxX = - Infinity, minZ = Infinity, maxZ = - Infinity;
		for ( let i = 0; i < N; i ++ ) {

			minX = Math.min( minX, this.cx[ i ] ); maxX = Math.max( maxX, this.cx[ i ] );
			minZ = Math.min( minZ, this.cz[ i ] ); maxZ = Math.max( maxZ, this.cz[ i ] );

		}

		this.bounds = { minX, maxX, minZ, maxZ, cx: ( minX + maxX ) / 2, cz: ( minZ + maxZ ) / 2 };

	}

	// 只在過急的彎道做局部 Laplacian 平滑，直到半徑 ≥ minR
	_limitCurvature( pts, minR ) {

		const n = pts.length;
		const maxK = 1 / minR;
		const curv = ( i ) => {

			const a = pts[ wrapIndex( i - 3, n ) ], b = pts[ i ], c = pts[ wrapIndex( i + 3, n ) ];
			const abx = b.x - a.x, abz = b.z - a.z, bcx = c.x - b.x, bcz = c.z - b.z, acx = c.x - a.x, acz = c.z - a.z;
			const cross = abx * bcz - abz * bcx;
			const den = Math.hypot( abx, abz ) * Math.hypot( bcx, bcz ) * Math.hypot( acx, acz );
			return den > 1e-9 ? 2 * Math.abs( cross ) / den : 0;

		};

		const mark = new Uint8Array( n );
		const tmpX = new Float64Array( n ), tmpZ = new Float64Array( n );
		for ( let pass = 0; pass < 400; pass ++ ) {

			mark.fill( 0 );
			let any = false;
			for ( let i = 0; i < n; i ++ ) {

				if ( curv( i ) > maxK ) {

					any = true;
					for ( let d = - 10; d <= 10; d ++ ) mark[ wrapIndex( i + d, n ) ] = 1;

				}

			}

			if ( ! any ) break;
			for ( let i = 0; i < n; i ++ ) {

				tmpX[ i ] = pts[ i ].x; tmpZ[ i ] = pts[ i ].z;
				if ( ! mark[ i ] ) continue;
				let sx = 0, sz = 0;
				for ( let d = - 4; d <= 4; d ++ ) {

					const p = pts[ wrapIndex( i + d, n ) ];
					sx += p.x; sz += p.z;

				}

				tmpX[ i ] = pts[ i ].x + 0.5 * ( sx / 9 - pts[ i ].x );
				tmpZ[ i ] = pts[ i ].z + 0.5 * ( sz / 9 - pts[ i ].z );

			}

			for ( let i = 0; i < n; i ++ ) {

				pts[ i ].x = tmpX[ i ]; pts[ i ].z = tmpZ[ i ];

			}

		}

	}

	// ---------------------------------------------------------------------
	// 高程（剖面樣條 → 平滑），坡度
	// ---------------------------------------------------------------------
	_buildElevation() {

		const N = this.N, P = ELEVATION_PROFILE;
		const y = new Float64Array( N );
		for ( let i = 0; i < N; i ++ ) {

			const u = i / N;
			let k = 0;
			while ( k < P.length - 2 && P[ k + 1 ][ 0 ] < u ) k ++;
			const p1 = P[ k ], p2 = P[ k + 1 ];
			const p0 = P[ Math.max( 0, k - 1 ) ], p3 = P[ Math.min( P.length - 1, k + 2 ) ];
			const t = ( u - p1[ 0 ] ) / Math.max( 1e-6, p2[ 0 ] - p1[ 0 ] );
			// 單調 Hermite（避免過衝）
			const m1 = ( p2[ 1 ] - p0[ 1 ] ) / Math.max( 1e-6, p2[ 0 ] - p0[ 0 ] ) * ( p2[ 0 ] - p1[ 0 ] );
			const m2 = ( p3[ 1 ] - p1[ 1 ] ) / Math.max( 1e-6, p3[ 0 ] - p1[ 0 ] ) * ( p2[ 0 ] - p1[ 0 ] );
			const t2 = t * t, t3 = t2 * t;
			const v = ( 2 * t3 - 3 * t2 + 1 ) * p1[ 1 ] + ( t3 - 2 * t2 + t ) * m1 + ( - 2 * t3 + 3 * t2 ) * p2[ 1 ] + ( t3 - t2 ) * m2;
			y[ i ] = clamp( v, - 0.05, 1.05 ) * this.cfg.elevationRange;

		}

		smoothCyclic( y, this.cfg.elevationSmoothing / this.ds, 3 );
		this.cy = y;
		this.grade = new Float32Array( N );
		for ( let i = 0; i < N; i ++ ) this.grade[ i ] = ( y[ wrapIndex( i + 1, N ) ] - y[ wrapIndex( i - 1, N ) ] ) / ( 2 * this.ds );
		let lo = Infinity, hi = - Infinity;
		for ( let i = 0; i < N; i ++ ) {

			lo = Math.min( lo, y[ i ] ); hi = Math.max( hi, y[ i ] );

		}

		this.elevMin = lo; this.elevMax = hi;

	}

	// ---------------------------------------------------------------------
	// 曲率（正 = 左彎）與外傾
	// ---------------------------------------------------------------------
	_buildCurvatureAndBanking() {

		const N = this.N;
		const k = new Float64Array( N );
		for ( let i = 0; i < N; i ++ ) {

			const a = wrapIndex( i - 2, N ), b = wrapIndex( i + 2, N );
			const dtx = this.tx[ b ] - this.tx[ a ], dtz = this.tz[ b ] - this.tz[ a ];
			k[ i ] = ( dtx * this.nx[ i ] + dtz * this.nz[ i ] ) / ( 4 * this.ds );

		}

		smoothCyclic( k, 4 / this.ds, 2 );
		this.curvature = Float32Array.from( k );

		const kb = Float64Array.from( k );
		smoothCyclic( kb, this.cfg.bankingSmoothing / this.ds, 2 );
		this.kSmooth = Float32Array.from( kb );
		const maxSlope = Math.tan( this.cfg.bankingMaxDeg * Math.PI / 180 );
		const bank = new Float64Array( N );
		for ( let i = 0; i < N; i ++ ) {

			const u = i / N;
			let mult = 1;
			for ( const [ a, b, m ] of CAMBER_OVERRIDES ) {

				const w = smoothstep( a - 0.006, a, u ) * ( 1 - smoothstep( b, b + 0.006, u ) );
				mult = lerp( mult, m, w );

			}

			// left-hand turn (k>0) → 右側（t<0）較高 → slope < 0
			bank[ i ] = clamp( - this.cfg.bankingGain * kb[ i ] * mult, - maxSlope, maxSlope );

		}

		smoothCyclic( bank, 10 / this.ds, 2 );
		this.bank = Float32Array.from( bank );
		// 直線段排水路拱權重
		this.crown = new Float32Array( N );
		const t15 = Math.tan( 1.5 * Math.PI / 180 );
		for ( let i = 0; i < N; i ++ ) this.crown[ i ] = this.cfg.crownSlope * ( 1 - clamp( Math.abs( this.bank[ i ] ) / t15, 0, 1 ) );

	}

	// ---------------------------------------------------------------------
	// 空間格網（最近中心線樣本查詢）
	// ---------------------------------------------------------------------
	_buildGrid() {

		const cell = 20;
		const b = this.bounds;
		this.gridCell = cell;
		this.gridX0 = b.minX - 400; this.gridZ0 = b.minZ - 400;
		this.gridW = Math.ceil( ( b.maxX - b.minX + 800 ) / cell );
		this.gridH = Math.ceil( ( b.maxZ - b.minZ + 800 ) / cell );
		const lists = new Array( this.gridW * this.gridH );
		for ( let i = 0; i < this.N; i ++ ) {

			const gx = Math.floor( ( this.cx[ i ] - this.gridX0 ) / cell ), gz = Math.floor( ( this.cz[ i ] - this.gridZ0 ) / cell );
			const key = gz * this.gridW + gx;
			( lists[ key ] || ( lists[ key ] = [] ) ).push( i );

		}

		this.grid = lists;

	}

	globalNearest( x, z ) {

		const cell = this.gridCell;
		const gx = Math.floor( ( x - this.gridX0 ) / cell ), gz = Math.floor( ( z - this.gridZ0 ) / cell );
		let best = - 1, bestD = Infinity;
		const maxR = Math.max( this.gridW, this.gridH );
		for ( let r = 0; r <= maxR; r ++ ) {

			for ( let dz = - r; dz <= r; dz ++ ) {

				for ( let dx = - r; dx <= r; dx ++ ) {

					if ( Math.abs( dx ) !== r && Math.abs( dz ) !== r ) continue;
					const cx = gx + dx, cz = gz + dz;
					if ( cx < 0 || cz < 0 || cx >= this.gridW || cz >= this.gridH ) continue;
					const list = this.grid[ cz * this.gridW + cx ];
					if ( ! list ) continue;
					for ( let k = 0; k < list.length; k ++ ) {

						const i = list[ k ];
						const ddx = this.cx[ i ] - x, ddz = this.cz[ i ] - z;
						const d = ddx * ddx + ddz * ddz;
						if ( d < bestD ) {

							bestD = d; best = i;

						}

					}

				}

			}

			if ( best >= 0 && ( r * cell ) * ( r * cell ) > bestD ) break;
			if ( best < 0 && r > 6 && ( x < this.gridX0 || z < this.gridZ0 || x > this.gridX0 + this.gridW * cell || z > this.gridZ0 + this.gridH * cell ) ) {

				// 遠離賽道：退回暴力搜尋（取樣）
				for ( let i = 0; i < this.N; i += 4 ) {

					const ddx = this.cx[ i ] - x, ddz = this.cz[ i ] - z;
					const d = ddx * ddx + ddz * ddz;
					if ( d < bestD ) {

						bestD = d; best = i;

					}

				}

				break;

			}

		}

		return best;

	}

	// 以提示索引做局部搜尋，必要時退回全域搜尋；回傳 (f, t)
	project( x, z, hint = - 1 ) {

		const N = this.N;
		let best = - 1, bestD = Infinity;
		if ( hint >= 0 ) {

			const W = 30;
			for ( let k = - W; k <= W; k ++ ) {

				const i = wrapIndex( hint + k, N );
				const dx = this.cx[ i ] - x, dz = this.cz[ i ] - z;
				const d = dx * dx + dz * dz;
				if ( d < bestD ) {

					bestD = d; best = i;

				}

			}

			const off = wrapIndex( best - hint + N / 2, N ) - N / 2;
			if ( Math.abs( off ) >= W - 1 || bestD > 120 * 120 ) best = - 1;

		}

		if ( best < 0 ) best = this.globalNearest( x, z );
		// 在相鄰兩段上投影細化
		const q = this._q;
		let bestF = best, bestDist = Infinity;
		for ( const j of [ wrapIndex( best - 1, N ), best ] ) {

			const j1 = wrapIndex( j + 1, N );
			const ax = this.cx[ j ], az = this.cz[ j ];
			const sx = this.cx[ j1 ] - ax, sz = this.cz[ j1 ] - az;
			const len2 = sx * sx + sz * sz;
			const u = clamp( ( ( x - ax ) * sx + ( z - az ) * sz ) / len2, 0, 1 );
			const px = ax + sx * u - x, pz = az + sz * u - z;
			const d = px * px + pz * pz;
			if ( d < bestDist ) {

				bestDist = d; bestF = j + u;

			}

		}

		bestF = ( ( bestF % N ) + N ) % N;
		const i0 = Math.floor( bestF ), u = bestF - i0, i1 = wrapIndex( i0 + 1, N );
		const ccx = lerp( this.cx[ i0 ], this.cx[ i1 ], u ), ccz = lerp( this.cz[ i0 ], this.cz[ i1 ], u );
		const nx = lerp( this.nx[ i0 ], this.nx[ i1 ], u ), nz = lerp( this.nz[ i0 ], this.nz[ i1 ], u );
		q.f = bestF;
		q.i = i0;
		q.s = bestF * this.ds;
		q.t = ( x - ccx ) * nx + ( z - ccz ) * nz;
		q.side = q.t >= 0 ? 1 : - 1;
		q.dist = Math.sqrt( bestDist );
		return q;

	}

	// ---------------------------------------------------------------------
	// 路緣石、緩衝區類型與寬度、護欄距離
	// ---------------------------------------------------------------------
	_buildZones() {

		const N = this.N, K = this.cfg.kerb, R = this.cfg.runoff;
		const k = this.curvature;
		const ext = Math.round( K.extend / this.ds );
		const kerbL = new Uint8Array( N ), kerbR = new Uint8Array( N );
		for ( let i = 0; i < N; i ++ ) {

			const a = Math.abs( k[ i ] );
			if ( a > K.minCurvature ) {

				// 內側（apex）路緣石
				if ( k[ i ] > 0 ) kerbL[ i ] = 1; else kerbR[ i ] = 1;
				// 急彎外側（出彎）也有路緣石
				if ( a > K.minCurvature * 1.8 ) {

					if ( k[ i ] > 0 ) kerbR[ i ] = 1; else kerbL[ i ] = 1;

				}

			}

		}

		const dilate = ( arr, r ) => {

			const out = new Uint8Array( N );
			for ( let i = 0; i < N; i ++ ) {

				if ( ! arr[ i ] ) continue;
				for ( let d = - r; d <= r; d ++ ) out[ wrapIndex( i + d, N ) ] = 1;

			}

			return out;

		};

		const erode = ( arr, r ) => {

			const out = new Uint8Array( N );
			for ( let i = 0; i < N; i ++ ) {

				let all = 1;
				for ( let d = - r; d <= r && all; d ++ ) all = arr[ wrapIndex( i + d, N ) ];
				out[ i ] = all;

			}

			return out;

		};

		const close = ( arr ) => erode( dilate( arr, ext + 10 ), 10 );
		this.kerbL = close( kerbL );
		this.kerbR = close( kerbR );

		// 外側嚴重度：前 40 m 到後 90 m 內的最大曲率（且該側為外側）
		const severity = ( side ) => {

			const out = new Float32Array( N );
			const back = Math.round( 40 / this.ds ), fwd = Math.round( 90 / this.ds );
			for ( let i = 0; i < N; i ++ ) {

				let m = 0;
				for ( let d = - fwd; d <= back; d += 2 ) {

					const kk = k[ wrapIndex( i + d, N ) ];
					const outside = side > 0 ? kk < 0 : kk > 0;
					if ( outside ) m = Math.max( m, Math.abs( kk ) );

				}

				out[ i ] = m;

			}

			return out;

		};

		const build = ( side ) => {

			const sev = severity( side );
			const type = new Uint8Array( N ), width = new Float64Array( N );
			for ( let i = 0; i < N; i ++ ) {

				if ( sev[ i ] > R.tightCurvature ) {

					type[ i ] = RUNOFF_TYPE.GRAVEL; width[ i ] = R.gravelWidth;

				} else if ( sev[ i ] > R.mediumCurvature ) {

					type[ i ] = RUNOFF_TYPE.ASPHALT; width[ i ] = R.asphaltWidth + 4;

				} else {

					type[ i ] = RUNOFF_TYPE.GRASS; width[ i ] = R.grassWidth;

				}

			}

			// 碎石區兩端以 dilate 延伸，寬度平滑
			smoothCyclic( width, 30 / this.ds, 3 );
			return { type, width };

		};

		const L = build( 1 ), Rr = build( - 1 );
		this.runoffTypeL = L.type; this.runoffTypeR = Rr.type;
		const base = this.halfWidth + this.kerbWidth;
		this.barrierL = new Float32Array( N ); this.barrierR = new Float32Array( N );
		for ( let i = 0; i < N; i ++ ) {

			this.barrierL[ i ] = base + L.width[ i ];
			this.barrierR[ i ] = base + Rr.width[ i ];

		}

	}

	// ---------------------------------------------------------------------
	// 走廊範圍：受彎道內側曲率半徑與「其他賽道段」（Voronoi）限制，避免網格重疊
	// ---------------------------------------------------------------------
	_buildExtents() {

		const N = this.N;
		const minRoad = this.halfWidth + this.kerbWidth + 3;
		const extL = new Float64Array( N ), extR = new Float64Array( N );
		const kk = Float64Array.from( this.curvature );
		smoothCyclic( kk, 12 / this.ds, 2 );
		const stride = 2;
		for ( let i = 0; i < N; i += stride ) {

			for ( const side of [ 1, - 1 ] ) {

				const barrier = side > 0 ? this.barrierL[ i ] : this.barrierR[ i ];
				let desired = barrier + this.cfg.corridorExtra;
				// 內側曲率限制
				const kc = kk[ i ] * side; // >0 表示此側為內側
				if ( kc > 1e-4 ) desired = Math.min( desired, 0.82 / kc );
				// Voronoi 限制
				let limit = desired;
				for ( let d = minRoad; d <= desired; d += 2 ) {

					const x = this.cx[ i ] + this.nx[ i ] * d * side, z = this.cz[ i ] + this.nz[ i ] * d * side;
					const j = this.globalNearest( x, z );
					const off = Math.abs( wrapIndex( j - i + N / 2, N ) - N / 2 );
					if ( off > 80 / this.ds ) {

						limit = Math.max( minRoad, d - 4 ); // 停在 Voronoi 邊界內側
						break;

					}

				}

				( side > 0 ? extL : extR )[ i ] = Math.max( minRoad, limit );

			}

		}

		// 填補 stride 間隙，最小濾波後平滑
		for ( let i = 0; i < N; i ++ ) {

			if ( i % stride === 0 ) continue;
			const a = i - ( i % stride ), b = wrapIndex( a + stride, N );
			extL[ i ] = Math.min( extL[ a ], extL[ b ] );
			extR[ i ] = Math.min( extR[ a ], extR[ b ] );

		}

		const minFilter = ( arr, r ) => {

			const out = new Float64Array( N );
			for ( let i = 0; i < N; i ++ ) {

				let m = Infinity;
				for ( let d = - r; d <= r; d ++ ) m = Math.min( m, arr[ wrapIndex( i + d, N ) ] );
				out[ i ] = m;

			}

			return out;

		};

		const eL = minFilter( extL, Math.round( 12 / this.ds ) ), eR = minFilter( extR, Math.round( 12 / this.ds ) );
		smoothCyclic( eL, 10 / this.ds, 2 ); smoothCyclic( eR, 10 / this.ds, 2 );
		this.extentL = Float32Array.from( eL );
		this.extentR = Float32Array.from( eR );
		// 護欄需在走廊內側
		const bl = Float64Array.from( this.barrierL ), br = Float64Array.from( this.barrierR );
		for ( let i = 0; i < N; i ++ ) {

			bl[ i ] = clamp( bl[ i ], this.halfWidth + this.kerbWidth + 2.0, this.extentL[ i ] - this.cfg.barrierMinGap );
			br[ i ] = clamp( br[ i ], this.halfWidth + this.kerbWidth + 2.0, this.extentR[ i ] - this.cfg.barrierMinGap );

		}

		smoothCyclic( bl, 6 / this.ds, 2 ); smoothCyclic( br, 6 / this.ds, 2 );
		this.barrierL = Float32Array.from( bl );
		this.barrierR = Float32Array.from( br );

	}

	// ---------------------------------------------------------------------
	// 地形引導場：賽道附近固定為賽道高程，其他區域以 Laplace（SOR）平滑內插
	// ---------------------------------------------------------------------
	_buildTerrainGuide() {

		const T = this.cfg.terrain;
		const G = T.guideResolution;
		const size = T.size;
		this.guideG = G;
		this.guideX0 = this.bounds.cx - size / 2;
		this.guideZ0 = this.bounds.cz - size / 2;
		this.guideCell = size / ( G - 1 );
		const val = new Float32Array( G * G ), dist = new Float32Array( G * G ), fixed = new Uint8Array( G * G );
		let mean = 0;
		for ( let i = 0; i < this.N; i ++ ) mean += this.cy[ i ];
		mean /= this.N;
		for ( let gz = 0; gz < G; gz ++ ) {

			for ( let gx = 0; gx < G; gx ++ ) {

				const x = this.guideX0 + gx * this.guideCell, z = this.guideZ0 + gz * this.guideCell;
				let bestD = Infinity, best = 0;
				for ( let i = 0; i < this.N; i += 6 ) {

					const dx = this.cx[ i ] - x, dz = this.cz[ i ] - z;
					const d = dx * dx + dz * dz;
					if ( d < bestD ) {

						bestD = d; best = i;

					}

				}

				const k = gz * G + gx;
				dist[ k ] = Math.sqrt( bestD );
				if ( dist[ k ] < Math.max( 55, this.guideCell * 0.8 ) ) {

					fixed[ k ] = 1; val[ k ] = this.cy[ best ];

				} else val[ k ] = mean;

			}

		}

		const w = 1.85;
		for ( let it = 0; it < 350; it ++ ) {

			for ( let gz = 0; gz < G; gz ++ ) {

				for ( let gx = 0; gx < G; gx ++ ) {

					const k = gz * G + gx;
					if ( fixed[ k ] ) continue;
					const l = val[ gz * G + Math.max( 0, gx - 1 ) ], r = val[ gz * G + Math.min( G - 1, gx + 1 ) ];
					const u = val[ Math.max( 0, gz - 1 ) * G + gx ], d = val[ Math.min( G - 1, gz + 1 ) * G + gx ];
					val[ k ] += w * ( ( l + r + u + d ) * 0.25 - val[ k ] );

				}

			}

		}

		this.guideVal = val;
		this.guideDist = dist;

	}

	_bilinear( arr, x, z ) {

		const G = this.guideG;
		const fx = clamp( ( x - this.guideX0 ) / this.guideCell, 0, G - 1.001 ), fz = clamp( ( z - this.guideZ0 ) / this.guideCell, 0, G - 1.001 );
		const ix = Math.floor( fx ), iz = Math.floor( fz ), ux = fx - ix, uz = fz - iz;
		const a = arr[ iz * G + ix ], b = arr[ iz * G + ix + 1 ], c = arr[ ( iz + 1 ) * G + ix ], d = arr[ ( iz + 1 ) * G + ix + 1 ];
		return lerp( lerp( a, b, ux ), lerp( c, d, ux ), uz );

	}

	distanceToTrackApprox( x, z ) {

		return this._bilinear( this.guideDist, x, z );

	}

	// 自然地形高度（不含賽道走廊）
	terrainHeight( x, z ) {

		const T = this.cfg.terrain;
		const d = this._bilinear( this.guideDist, x, z );
		const base = this._bilinear( this.guideVal, x, z );
		const n = this.terrainNoise;
		const hills = n.fbm2( x / 900, z / 900, 5 ) * T.hillAmplitude * smoothstep( 90, 750, d );
		const far = ( n.fbm2( x / 2200 + 7, z / 2200 - 3, 4 ) * 0.7 + 0.45 ) * T.farHillAmplitude * smoothstep( 1300, 3200, d );
		const near = n.fbm2( x / 90, z / 90, 3 ) * 2.2 * smoothstep( 25, 90, d );
		return base + hills + Math.max( 0, far ) + near;

	}

	// ---------------------------------------------------------------------
	// 截面高度函式 H(f, t)：f = 中心線樣本索引（可為小數），t = 橫向位置（左正）
	// ---------------------------------------------------------------------
	bumps( s, t ) {

		const B = this.cfg.bumps, n = this.noise;
		return B.large * n.noise2( s / 27, t / 11 ) + B.medium * n.noise2( s / 6.3 + 100, t / 3.7 ) + B.fine * n.noise2( s / 1.9 + 200, t / 1.4 );

	}

	kerbProfile( u, s ) {

		const K = this.cfg.kerb;
		let h = K.height * smoothstep( 0, 0.14, u ) * ( 1 - smoothstep( 0.86, 1.0, u ) ) * ( 1 - 0.25 * u );
		// 外側凸紋（震動）
		const rumble = smoothstep( 0.5, 0.58, u ) * ( 1 - smoothstep( 0.8, 0.86, u ) );
		h += rumble * K.rumbleHeight * ( 0.5 + 0.5 * Math.sin( ( s / K.rumblePeriod ) * Math.PI * 2 ) );
		return h;

	}

	hasKerb( side, f ) {

		const i = wrapIndex( Math.round( f ), this.N );
		return side > 0 ? this.kerbL[ i ] : this.kerbR[ i ];

	}

	sideValue( arrL, arrR, side, f ) {

		const N = this.N, i0 = Math.floor( f ), u = f - i0;
		const a = wrapIndex( i0, N ), b = wrapIndex( i0 + 1, N );
		const arr = side > 0 ? arrL : arrR;
		return arr[ a ] + ( arr[ b ] - arr[ a ] ) * u;

	}

	runoffType( side, f ) {

		const i = wrapIndex( Math.round( f ), this.N );
		return side > 0 ? this.runoffTypeL[ i ] : this.runoffTypeR[ i ];

	}

	centerAt( f, out ) {

		const N = this.N, i0 = Math.floor( f ), u = f - i0;
		const a = wrapIndex( i0, N ), b = wrapIndex( i0 + 1, N );
		out.x = lerp( this.cx[ a ], this.cx[ b ], u );
		out.y = lerp( this.cy[ a ], this.cy[ b ], u );
		out.z = lerp( this.cz[ a ], this.cz[ b ], u );
		return out;

	}

	worldXZ( f, t, out ) {

		const N = this.N, i0 = Math.floor( f ), u = f - i0;
		const a = wrapIndex( i0, N ), b = wrapIndex( i0 + 1, N );
		out.x = lerp( this.cx[ a ], this.cx[ b ], u ) + lerp( this.nx[ a ], this.nx[ b ], u ) * t;
		out.z = lerp( this.cz[ a ], this.cz[ b ], u ) + lerp( this.nz[ a ], this.nz[ b ], u ) * t;
		return out;

	}

	heightAt( f, t, xz ) {

		const N = this.N, i0 = Math.floor( f ), u = f - i0;
		const a = wrapIndex( i0, N ), b = wrapIndex( i0 + 1, N );
		const y = lerp( this.cy[ a ], this.cy[ b ], u );
		const slope = lerp( this.bank[ a ], this.bank[ b ], u );
		const crown = lerp( this.crown[ a ], this.crown[ b ], u );
		const s = f * this.ds;
		const hw = this.halfWidth, kw = this.kerbWidth;
		const side = t >= 0 ? 1 : - 1;
		const at = Math.abs( t );
		if ( at <= hw ) return y + t * slope - crown * at + this.bumps( s, t );
		const edge = hw + kw;
		if ( at <= edge ) {

			let h = y + t * slope - crown * at + this.bumps( s, t ) * ( 1 - ( at - hw ) / kw * 0.5 );
			if ( this.hasKerb( side, f ) ) h += this.kerbProfile( ( at - hw ) / kw, s );
			return h;

		}

		const outer = y + side * edge * slope - crown * edge;
		const B = this.sideValue( this.barrierL, this.barrierR, side, f );
		const E = this.sideValue( this.extentL, this.extentR, side, f );
		const type = this.runoffType( side, f );
		const roughAmp = type === RUNOFF_TYPE.GRAVEL ? 0.035 : ( type === RUNOFF_TYPE.ASPHALT ? 0.008 : 0.025 );
		const fall = Math.min( at - edge, Math.max( 0, B - edge ) ) * 0.018;
		const rough = roughAmp * this.noise.noise2( s / 3.1 + 50, t / 2.3 ) * smoothstep( edge, edge + 2.5, at );
		const runoffH = outer - fall + rough;
		if ( at <= B ) return runoffH;
		const k = smoothstep( B, Math.max( B + 0.5, E ), at );
		if ( k <= 0 ) return runoffH;
		const p = xz || this.worldXZ( f, t, _tmpXZ );
		return lerp( runoffH, this.terrainHeight( p.x, p.z ), k );

	}

	surfaceAt( f, t ) {

		const at = Math.abs( t ), side = t >= 0 ? 1 : - 1;
		const hw = this.halfWidth, edge = hw + this.kerbWidth;
		if ( at <= hw ) return SURFACE.ASPHALT;
		if ( at <= edge ) return this.hasKerb( side, f ) ? SURFACE.KERB : SURFACE.RUNOFF;
		const B = this.sideValue( this.barrierL, this.barrierR, side, f );
		if ( at > B ) return SURFACE.GRASS;
		const type = this.runoffType( side, f );
		if ( type === RUNOFF_TYPE.GRAVEL ) return SURFACE.GRAVEL;
		if ( type === RUNOFF_TYPE.ASPHALT ) return at < edge + this.cfg.runoff.asphaltWidth ? SURFACE.RUNOFF : SURFACE.GRASS;
		return SURFACE.GRASS;

	}

	// ---------------------------------------------------------------------
	// 物理查詢：世界 (x, z) → 地面高度、法線、表面
	// ---------------------------------------------------------------------
	groundQuery( x, z, hint = - 1 ) {

		const q = this.project( x, z, hint );
		const g = this._g;
		const f = q.f, t = q.t;
		_xz.x = x; _xz.z = z;
		g.height = this.heightAt( f, t, _xz );
		const dt = 0.25, dfs = 0.5 / this.ds;
		const hl = this.heightAt( f, t + dt, null ), hr = this.heightAt( f, t - dt, null );
		const hf = this.heightAt( f + dfs, t, null ), hb = this.heightAt( f - dfs, t, null );
		const dHdt = ( hl - hr ) / ( 2 * dt ), dHds = ( hf - hb ) / ( 2 * dfs * this.ds );
		const N = this.N, i0 = Math.floor( f ), u = f - i0, a = wrapIndex( i0, N ), b = wrapIndex( i0 + 1, N );
		const tx = lerp( this.tx[ a ], this.tx[ b ], u ), tz = lerp( this.tz[ a ], this.tz[ b ], u );
		const nx = lerp( this.nx[ a ], this.nx[ b ], u ), nz = lerp( this.nz[ a ], this.nz[ b ], u );
		// e_s = (tx, dHds, tz), e_t = (nx, dHdt, nz)；normal = e_s × e_t
		_es.set( tx, dHds, tz );
		_et.set( nx, dHdt, nz );
		g.normal.crossVectors( _es, _et ).normalize();
		if ( g.normal.y < 0 ) g.normal.negate();
		g.surface = this.surfaceAt( f, t );
		g.kerb = g.surface === SURFACE.KERB ? 1 : 0;
		g.f = f; g.t = t; g.side = q.side;
		g.barrier = this.sideValue( this.barrierL, this.barrierR, q.side, f );
		g.index = q.i;
		return g;

	}

	// 世界座標與方向（給放置物件用）
	frameAt( f, t, outPos, outTangent, outLeft ) {

		this.worldXZ( f, t, _tmpXZ );
		outPos.set( _tmpXZ.x, this.heightAt( f, t, _tmpXZ ), _tmpXZ.z );
		if ( outTangent || outLeft ) {

			const N = this.N, i0 = Math.floor( f ), u = f - i0, a = wrapIndex( i0, N ), b = wrapIndex( i0 + 1, N );
			if ( outTangent ) outTangent.set( lerp( this.tx[ a ], this.tx[ b ], u ), lerp( this.grade[ a ], this.grade[ b ], u ), lerp( this.tz[ a ], this.tz[ b ], u ) ).normalize();
			if ( outLeft ) outLeft.set( lerp( this.nx[ a ], this.nx[ b ], u ), 0, lerp( this.nz[ a ], this.nz[ b ], u ) ).normalize();

		}

		return outPos;

	}

	// 起跑位置（起終點線後方）
	startTransform( offsetMeters = CONFIG.track.startOffset, lateral = - 2.0 ) {

		const f = wrapIndex( Math.round( ( this.length - offsetMeters ) / this.ds ), this.N );
		const pos = new THREE.Vector3(), tan = new THREE.Vector3();
		this.frameAt( f, lateral, pos, tan, null );
		return { f, pos, heading: Math.atan2( tan.x, tan.z ) };

	}

}

const _tmpXZ = { x: 0, z: 0 };
const _xz = { x: 0, z: 0 };
const _es = new THREE.Vector3();
const _et = new THREE.Vector3();
