// =============================================================================
//  TrackMeshes.js — 由賽道高度函式生成網格：路面（高細分）、路緣石、
//  緩衝區（草地 / 碎石 / 柏油）、護欄外草地與地形。分段建立以利視錐剔除與陰影剔除。
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { RUNOFF_TYPE } from './Track.js';
import { wrapIndex, smoothCyclic, clamp } from '../core/MathUtil.js';

const CHUNK = 256;

// 行車線（近似）：彎心偏向內側，入彎前與出彎後偏外側
function computeRacingLine( track ) {

	const N = track.N, hw = track.halfWidth;
	const k = Float64Array.from( track.curvature );
	smoothCyclic( k, 8 / track.ds, 2 );
	const off = Math.round( 45 / track.ds );
	const line = new Float64Array( N );
	for ( let i = 0; i < N; i ++ ) {

		const K = k[ i ] - 0.5 * ( k[ wrapIndex( i - off, N ) ] + k[ wrapIndex( i + off, N ) ] );
		line[ i ] = clamp( K * 110, - 1, 1 ) * ( hw - 1.5 );

	}

	smoothCyclic( line, 18 / track.ds, 3 );
	// 煞車區：前方 150 m 內有急彎且目前在直線
	const brake = new Float64Array( N );
	const ahead = Math.round( 150 / track.ds );
	for ( let i = 0; i < N; i ++ ) {

		if ( Math.abs( k[ i ] ) > 1 / 220 ) continue;
		let b = 0;
		for ( let d = 0; d < ahead; d += 3 ) {

			if ( Math.abs( k[ wrapIndex( i + d, N ) ] ) > 1 / 110 ) {

				b = 1 - d / ahead;
				break;

			}

		}

		brake[ i ] = b;

	}

	smoothCyclic( brake, 10 / track.ds, 2 );
	return { line: Float32Array.from( line ), brake: Float32Array.from( brake ) };

}

// 依網格鄰點計算法線（環向循環，橫向邊界單側差分）
function gridNormals( pos, N, M, sign, skirt = false ) {

	const nrm = new Float32Array( pos.length );
	const lastJ = skirt ? M - 2 : M - 1; // 裙邊欄不參與差分，並沿用相鄰欄法線
	const P = ( i, j, c ) => pos[ ( i * M + j ) * 3 + c ];
	for ( let i = 0; i < N; i ++ ) {

		const ip = ( i + 1 ) % N, im = ( i - 1 + N ) % N;
		for ( let j = 0; j < M; j ++ ) {

			const jj = Math.min( j, lastJ );
			const jp = Math.min( jj + 1, lastJ ), jm = Math.max( jj - 1, 0 );
			const ax = P( ip, jj, 0 ) - P( im, jj, 0 ), ay = P( ip, jj, 1 ) - P( im, jj, 1 ), az = P( ip, jj, 2 ) - P( im, jj, 2 );
			const bx = P( i, jp, 0 ) - P( i, jm, 0 ), by = P( i, jp, 1 ) - P( i, jm, 1 ), bz = P( i, jp, 2 ) - P( i, jm, 2 );
			let nx = ( ay * bz - az * by ) * sign, ny = ( az * bx - ax * bz ) * sign, nz = ( ax * by - ay * bx ) * sign;
			const l = Math.hypot( nx, ny, nz ) || 1;
			const k = ( i * M + j ) * 3;
			nrm[ k ] = nx / l; nrm[ k + 1 ] = ny / l; nrm[ k + 2 ] = nz / l;

		}

	}

	return nrm;

}

// 將完整的環狀網格切成多段幾何；quadGroup(i, j) 回傳材質群組或 -1（略過）
function chunkGrid( { N, M, pos, nrm, uv, extras, groups, quadGroup, flip, sAttr } ) {

	const out = [];
	for ( let i0 = 0; i0 < N; i0 += CHUNK ) {

		const i1 = Math.min( N, i0 + CHUNK );
		const rings = i1 - i0 + 1;
		const vc = rings * M;
		const P = new Float32Array( vc * 3 ), Nn = new Float32Array( vc * 3 ), U = new Float32Array( vc * 2 );
		const E = {};
		for ( const [ name, { array, size } ] of Object.entries( extras || {} ) ) E[ name ] = { arr: new Float32Array( vc * size ), size, src: array };
		for ( let r = 0; r < rings; r ++ ) {

			const ri = ( i0 + r ) % N;
			const unwrapped = i0 + r;
			for ( let j = 0; j < M; j ++ ) {

				const s = ( ri * M + j ), d = ( r * M + j );
				P[ d * 3 ] = pos[ s * 3 ]; P[ d * 3 + 1 ] = pos[ s * 3 + 1 ]; P[ d * 3 + 2 ] = pos[ s * 3 + 2 ];
				Nn[ d * 3 ] = nrm[ s * 3 ]; Nn[ d * 3 + 1 ] = nrm[ s * 3 + 1 ]; Nn[ d * 3 + 2 ] = nrm[ s * 3 + 2 ];
				U[ d * 2 ] = uv[ s * 2 ]; U[ d * 2 + 1 ] = uv[ s * 2 + 1 ];
				for ( const e of Object.values( E ) ) for ( let c = 0; c < e.size; c ++ ) e.arr[ d * e.size + c ] = e.src[ s * e.size + c ];
				// 跨越起點的環：縱向座標不回繞（貼圖連續）
				if ( unwrapped >= N && sAttr ) sAttr( E, U, d, unwrapped );

			}

		}

		const lists = Array.from( { length: groups }, () => [] );
		for ( let r = 0; r < rings - 1; r ++ ) {

			const ri = ( i0 + r ) % N;
			for ( let j = 0; j < M - 1; j ++ ) {

				const g = quadGroup( ri, j );
				if ( g < 0 ) continue;
				const a = r * M + j, b = a + 1, c = a + M, d = c + 1;
				if ( flip ) lists[ g ].push( a, b, c, b, d, c );
				else lists[ g ].push( a, c, b, b, c, d );

			}

		}

		const total = lists.reduce( ( s, l ) => s + l.length, 0 );
		if ( total === 0 ) continue;
		const idx = vc > 65535 ? new Uint32Array( total ) : new Uint16Array( total );
		const geo = new THREE.BufferGeometry();
		let o = 0;
		lists.forEach( ( l, g ) => {

			idx.set( l, o );
			if ( l.length ) geo.addGroup( o, l.length, g );
			o += l.length;

		} );
		geo.setAttribute( 'position', new THREE.BufferAttribute( P, 3 ) );
		geo.setAttribute( 'normal', new THREE.BufferAttribute( Nn, 3 ) );
		geo.setAttribute( 'uv', new THREE.BufferAttribute( U, 2 ) );
		for ( const [ name, e ] of Object.entries( E ) ) geo.setAttribute( name, new THREE.BufferAttribute( e.arr, e.size ) );
		geo.setIndex( new THREE.BufferAttribute( idx, 1 ) );
		geo.computeBoundingSphere();
		geo.computeBoundingBox();
		out.push( geo );

	}

	return out;

}

export function buildTrackMeshes( track, mats ) {

	const group = new THREE.Group();
	group.name = 'track';
	const N = track.N, ds = track.ds, hw = track.halfWidth, kw = track.kerbWidth;
	const tile = CONFIG.assets.tileSize;
	const { line, brake } = computeRacingLine( track );
	const xz = { x: 0, z: 0 };

	// ------------------------------------------------------------------ 路面
	{

		const segs = CONFIG.track.roadLateralSegments;
		const M = segs + 1;
		const pos = new Float32Array( N * M * 3 ), uv = new Float32Array( N * M * 2 ), aRoad = new Float32Array( N * M * 4 );
		for ( let i = 0; i < N; i ++ ) {

			for ( let j = 0; j < M; j ++ ) {

				const t = - hw + ( 2 * hw * j ) / segs;
				track.worldXZ( i, t, xz );
				const k = i * M + j;
				pos[ k * 3 ] = xz.x; pos[ k * 3 + 1 ] = track.heightAt( i, t, xz ); pos[ k * 3 + 2 ] = xz.z;
				uv[ k * 2 ] = t / tile.asphalt; uv[ k * 2 + 1 ] = ( i * ds ) / tile.asphalt;
				aRoad[ k * 4 ] = t; aRoad[ k * 4 + 1 ] = i * ds; aRoad[ k * 4 + 2 ] = line[ i ]; aRoad[ k * 4 + 3 ] = brake[ i ];

			}

		}

		const nrm = gridNormals( pos, N, M, 1 );
		const geos = chunkGrid( {
			N, M, pos, nrm, uv, groups: 1, flip: false,
			extras: { aRoad: { array: aRoad, size: 4 } },
			quadGroup: () => 0,
			sAttr: ( E, U, d, unwrapped ) => {

				E.aRoad.arr[ d * 4 + 1 ] = unwrapped * ds;
				U[ d * 2 + 1 ] = ( unwrapped * ds ) / tile.asphalt;

			}
		} );
		for ( const g of geos ) {

			const m = new THREE.Mesh( g, mats.road );
			m.receiveShadow = true;
			m.castShadow = false;
			m.name = 'road';
			group.add( m );

		}

	}

	// ------------------------------------------------------------------ 路緣石
	for ( const side of [ 1, - 1 ] ) {

		const M = 5;
		const has = side > 0 ? track.kerbL : track.kerbR;
		const pos = new Float32Array( N * M * 3 ), uv = new Float32Array( N * M * 2 ), aKerb = new Float32Array( N * M * 2 );
		for ( let i = 0; i < N; i ++ ) {

			for ( let j = 0; j < M; j ++ ) {

				const u = j / ( M - 1 );
				const t = side * ( hw + kw * u );
				track.worldXZ( i, t, xz );
				const k = i * M + j;
				// 路緣石網格略高 2 mm，避免與路面邊緣 Z-fighting
				pos[ k * 3 ] = xz.x; pos[ k * 3 + 1 ] = track.heightAt( i, t, xz ) + 0.002; pos[ k * 3 + 2 ] = xz.z;
				uv[ k * 2 ] = ( u * kw ) / tile.kerb; uv[ k * 2 + 1 ] = ( i * ds ) / tile.kerb;
				aKerb[ k * 2 ] = i * ds; aKerb[ k * 2 + 1 ] = u;

			}

		}

		const nrm = gridNormals( pos, N, M, side );
		const geos = chunkGrid( {
			N, M, pos, nrm, uv, groups: 1, flip: side < 0,
			extras: { aKerb: { array: aKerb, size: 2 } },
			quadGroup: ( i ) => ( has[ i ] && has[ ( i + 1 ) % N ] ? 0 : - 1 ),
			sAttr: ( E, U, d, unwrapped ) => {

				E.aKerb.arr[ d * 2 ] = unwrapped * ds;
				U[ d * 2 + 1 ] = ( unwrapped * ds ) / tile.kerb;

			}
		} );
		for ( const g of geos ) {

			const m = new THREE.Mesh( g, mats.kerb );
			m.receiveShadow = true;
			m.name = 'kerb';
			group.add( m );

		}

	}

	// ------------------------------------------------------------------ 緩衝區 + 草地邊坡 + 裙邊
	// 材質群組：0 草地、1 碎石、2 柏油緩衝區
	const runoffMats = [ mats.grass, mats.gravel, mats.runoff ];
	for ( const side of [ 1, - 1 ] ) {

		const STRIP = 5, RUN = 8, VERGE = 6;
		const M = STRIP + RUN + VERGE + 1;
		const pos = new Float32Array( N * M * 3 ), uv = new Float32Array( N * M * 2 );
		const edge = hw + kw;
		const barrier = side > 0 ? track.barrierL : track.barrierR;
		const extent = side > 0 ? track.extentL : track.extentR;
		const lateral = new Float32Array( N * M );
		for ( let i = 0; i < N; i ++ ) {

			const B = barrier[ i ], E = extent[ i ];
			for ( let j = 0; j < M; j ++ ) {

				let a, drop = 0;
				if ( j < STRIP ) a = hw + kw * ( j / ( STRIP - 1 ) );
				else if ( j < STRIP + RUN ) a = edge + ( B - edge ) * ( ( j - STRIP + 1 ) / RUN );
				else if ( j < STRIP + RUN + VERGE ) a = B + ( E - B ) * ( ( j - STRIP - RUN + 1 ) / VERGE );
				else {

					a = E; drop = 3.5;

				}

				const t = side * a;
				track.worldXZ( i, t, xz );
				const k = i * M + j;
				lateral[ k ] = a;
				pos[ k * 3 ] = xz.x; pos[ k * 3 + 1 ] = track.heightAt( i, t, xz ) - drop; pos[ k * 3 + 2 ] = xz.z;

			}

		}

		const nrm = gridNormals( pos, N, M, side, true );
		// 世界座標貼圖 UV（避免寬度變化造成拉伸）；依群組使用不同平鋪尺寸 → 以草地尺寸為準，碎石/柏油在著色器中自然縮放
		for ( let k = 0; k < N * M; k ++ ) {

			uv[ k * 2 ] = pos[ k * 3 ] / tile.grass;
			uv[ k * 2 + 1 ] = - pos[ k * 3 + 2 ] / tile.grass;

		}

		const typeArr = side > 0 ? track.runoffTypeL : track.runoffTypeR;
		const hasKerb = side > 0 ? track.kerbL : track.kerbR;
		const asphaltW = CONFIG.track.runoff.asphaltWidth;
		const geos = chunkGrid( {
			N, M, pos, nrm, uv, groups: 3, flip: side < 0,
			quadGroup: ( i, j ) => {

				if ( j < STRIP - 1 ) return hasKerb[ i ] && hasKerb[ ( i + 1 ) % N ] ? - 1 : 2;
				if ( j < STRIP + RUN - 1 ) {

					const type = typeArr[ i ];
					if ( type === RUNOFF_TYPE.GRAVEL ) return 1;
					if ( type === RUNOFF_TYPE.ASPHALT ) {

						const mid = 0.5 * ( lateral[ i * M + j ] + lateral[ i * M + j + 1 ] );
						return mid < edge + asphaltW ? 2 : 0;

					}

					return 0;

				}

				return 0;

			}
		} );
		for ( const g of geos ) {

			const m = new THREE.Mesh( g, runoffMats );
			m.receiveShadow = true;
			m.name = 'runoff';
			group.add( m );

		}

	}

	// ------------------------------------------------------------------ 地形
	group.add( buildTerrain( track, mats ) );
	return { group, racingLine: line, brakeZone: brake };

}

function buildTerrain( track, mats ) {

	const T = CONFIG.track.terrain;
	const R = T.resolution;
	const size = T.size;
	const x0 = track.bounds.cx - size / 2, z0 = track.bounds.cz - size / 2;
	const step = size / R;
	const M = R + 1;
	const pos = new Float32Array( M * M * 3 ), uv = new Float32Array( M * M * 2 );
	const tile = CONFIG.assets.tileSize.grass * 2.2;
	let hint = - 1;
	for ( let gz = 0; gz < M; gz ++ ) {

		for ( let gx = 0; gx < M; gx ++ ) {

			const x = x0 + gx * step, z = z0 + gz * step;
			let h = track.terrainHeight( x, z );
			const dApprox = track.distanceToTrackApprox( x, z );
			if ( dApprox < 110 ) {

				const q = track.project( x, z, hint );
				hint = q.i;
				const E = track.sideValue( track.extentL, track.extentR, q.side, q.f );
				if ( Math.abs( q.t ) < E - 0.25 ) {

					// 藏在走廊網格下方
					h = Math.min( h, track.heightAt( q.f, q.t, { x, z } ) - 1.2 );

				}

			}

			const k = gz * M + gx;
			pos[ k * 3 ] = x; pos[ k * 3 + 1 ] = h; pos[ k * 3 + 2 ] = z;
			uv[ k * 2 ] = x / tile; uv[ k * 2 + 1 ] = - z / tile;

		}

	}

	const idx = new Uint32Array( R * R * 6 );
	let o = 0;
	for ( let gz = 0; gz < R; gz ++ ) {

		for ( let gx = 0; gx < R; gx ++ ) {

			const a = gz * M + gx, b = a + 1, c = a + M, d = c + 1;
			// +x 右、+z 向下（南）：(a, c, b) 的法線朝上
			idx[ o ++ ] = a; idx[ o ++ ] = c; idx[ o ++ ] = b;
			idx[ o ++ ] = b; idx[ o ++ ] = c; idx[ o ++ ] = d;

		}

	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
	geo.setAttribute( 'uv', new THREE.BufferAttribute( uv, 2 ) );
	geo.setIndex( new THREE.BufferAttribute( idx, 1 ) );
	geo.computeVertexNormals();
	geo.computeBoundingSphere();
	const mesh = new THREE.Mesh( geo, mats.terrain );
	mesh.receiveShadow = true;
	mesh.name = 'terrain';
	return mesh;

}


