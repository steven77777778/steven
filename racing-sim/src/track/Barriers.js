// =============================================================================
//  Barriers.js — 雙層 Armco（W 型鋼板）護欄、立柱與輪胎牆
//  有 armco.glb / tyre.glb 時以 InstancedMesh 沿賽道放置；
//  缺檔時以 W 型截面沿護欄路徑掃掠（真實截面建模，非基本幾何體）
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { RUNOFF_TYPE } from './Track.js';
import { roundedRectShape } from '../core/GeometryUtil.js';
import { wrapIndex } from '../core/MathUtil.js';

// W 型鋼板截面 [朝賽道凸出 u, 高度 v]（公尺）
const W_PROFILE = [
	[ 0.000, 0.000 ], [ 0.030, 0.022 ], [ 0.078, 0.058 ], [ 0.083, 0.098 ], [ 0.040, 0.140 ], [ 0.012, 0.155 ],
	[ 0.040, 0.170 ], [ 0.083, 0.212 ], [ 0.078, 0.252 ], [ 0.030, 0.288 ], [ 0.000, 0.310 ]
];
const RAIL_HEIGHTS = [ 0.40, 0.78 ];
const POST_SPACING = 2; // 樣本數（≈ 2 m）
const CHUNK_RINGS = 128;

// 沿路徑掃掠（每個截面線段獨立頂點 → 銳利摺邊）
function sweepRail( rings, profile, baseHeight, tile, side ) {

	const segs = profile.length - 1;
	const R = rings.length;
	const pos = new Float32Array( R * segs * 2 * 3 ), nrm = new Float32Array( R * segs * 2 * 3 ), uv = new Float32Array( R * segs * 2 * 2 );
	const idx = [];
	for ( let r = 0; r < R; r ++ ) {

		const g = rings[ r ];
		for ( let k = 0; k < segs; k ++ ) {

			const p0 = profile[ k ], p1 = profile[ k + 1 ];
			const du = p1[ 0 ] - p0[ 0 ], dv = p1[ 1 ] - p0[ 1 ];
			const l = Math.hypot( du, dv );
			const nu = dv / l, nv = - du / l; // 朝賽道側
			for ( let e = 0; e < 2; e ++ ) {

				const p = e === 0 ? p0 : p1;
				const vi = ( r * segs + k ) * 2 + e;
				pos[ vi * 3 ] = g.x + g.ix * p[ 0 ];
				pos[ vi * 3 + 1 ] = g.y + baseHeight + p[ 1 ];
				pos[ vi * 3 + 2 ] = g.z + g.iz * p[ 0 ];
				nrm[ vi * 3 ] = g.ix * nu; nrm[ vi * 3 + 1 ] = nv; nrm[ vi * 3 + 2 ] = g.iz * nu;
				uv[ vi * 2 ] = g.s / tile; uv[ vi * 2 + 1 ] = p[ 1 ] * 3.0;

			}

		}

	}

	for ( let r = 0; r < R - 1; r ++ ) {

		for ( let k = 0; k < segs; k ++ ) {

			const a = ( r * segs + k ) * 2, b = a + 1, c = ( ( r + 1 ) * segs + k ) * 2, d = c + 1;
			// 幾何正面須朝向賽道（與頂點法線一致），左右兩側繞序相反
			if ( side > 0 ) idx.push( a, c, b, b, c, d );
			else idx.push( a, b, c, b, d, c );

		}

	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
	geo.setAttribute( 'normal', new THREE.BufferAttribute( nrm, 3 ) );
	geo.setAttribute( 'uv', new THREE.BufferAttribute( uv, 2 ) );
	geo.setIndex( idx );
	geo.computeBoundingSphere();
	return geo;

}

// 立柱（C 型鋼）+ 兩個間隔塊，合併為單一幾何
function postAssemblyGeometry() {

	const c = new THREE.Shape();
	const w = 0.10, d = 0.075, t = 0.006, lip = 0.018;
	c.moveTo( - w / 2, 0 ); c.lineTo( w / 2, 0 ); c.lineTo( w / 2, d ); c.lineTo( w / 2 - lip, d ); c.lineTo( w / 2 - lip, d - t );
	c.lineTo( w / 2 - t, d - t ); c.lineTo( w / 2 - t, t ); c.lineTo( - w / 2 + t, t ); c.lineTo( - w / 2 + t, d - t );
	c.lineTo( - w / 2 + lip, d - t ); c.lineTo( - w / 2 + lip, d ); c.lineTo( - w / 2, d ); c.closePath();
	const post = new THREE.ExtrudeGeometry( c, { depth: 1.35, bevelEnabled: false } );
	post.rotateX( - Math.PI / 2 ); // 沿 +Y
	post.translate( 0, - 0.35, - 0.145 ); // 埋入地面，位於護欄後方（-Z = 遠離賽道）
	const parts = [ post ];
	for ( const h of RAIL_HEIGHTS ) {

		// 間隔塊：圓角矩形截面（低曲線細分 → 每塊約 60 三角形）
		const blk = new THREE.ExtrudeGeometry( roundedRectShape( 0.09, 0.16, 0.014 ), { depth: 0.13, bevelEnabled: false, curveSegments: 2 } );
		blk.translate( 0, h + 0.155, - 0.145 );
		parts.push( blk );

	}

	const merged = mergeIndexed( parts );
	merged.computeVertexNormals();
	return merged;

}

function mergeIndexed( geoms ) {

	const pos = [], nrm = [], uv = [], idx = [];
	let off = 0;
	for ( let g of geoms ) {

		if ( ! g.attributes.normal ) g.computeVertexNormals();
		const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
		for ( let i = 0; i < p.count; i ++ ) {

			pos.push( p.getX( i ), p.getY( i ), p.getZ( i ) );
			nrm.push( n.getX( i ), n.getY( i ), n.getZ( i ) );
			uv.push( u ? u.getX( i ) : 0, u ? u.getY( i ) : 0 );

		}

		// 非索引幾何（ExtrudeGeometry）：依頂點順序建立索引
		if ( g.index ) {

			const ia = g.index.array;
			for ( let i = 0; i < ia.length; i ++ ) idx.push( ia[ i ] + off );

		} else {

			for ( let i = 0; i < p.count; i ++ ) idx.push( i + off );

		}
		off += p.count;

	}

	const out = new THREE.BufferGeometry();
	out.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	out.setAttribute( 'normal', new THREE.Float32BufferAttribute( nrm, 3 ) );
	out.setAttribute( 'uv', new THREE.Float32BufferAttribute( uv, 2 ) );
	out.setIndex( idx );
	return out;

}

// 程序化輪胎（旋轉截面，軸向為 Y → 平放堆疊）
export function tyreGeometry() {

	const prof = [
		[ 0.19, 0.0 ], [ 0.27, 0.008 ], [ 0.298, 0.045 ], [ 0.306, 0.12 ], [ 0.298, 0.195 ],
		[ 0.27, 0.232 ], [ 0.19, 0.24 ], [ 0.178, 0.12 ], [ 0.19, 0.0 ]
	].map( ( [ x, y ] ) => new THREE.Vector2( x, y ) );
	const g = new THREE.LatheGeometry( prof, 18 );
	g.computeVertexNormals();
	g.computeBoundingBox();
	return g;

}

// 從 glTF 取出所有網格（烘焙世界矩陣），回傳 [{geometry, material}]
export function extractParts( gltf ) {

	const parts = [];
	gltf.scene.updateMatrixWorld( true );
	gltf.scene.traverse( ( o ) => {

		if ( o.isMesh ) {

			const g = o.geometry.clone();
			g.applyMatrix4( o.matrixWorld );
			const mats = Array.isArray( o.material ) ? o.material : [ o.material ];
			parts.push( { geometry: g, material: mats[ 0 ] } );

		}

	} );
	return parts;

}

export function buildBarriers( track, mats, assets, ctx ) {

	const group = new THREE.Group();
	group.name = 'barriers';
	const N = track.N, ds = track.ds;
	const tile = CONFIG.assets.tileSize.metal;
	const railMat = mats.metal.clone();
	railMat.side = THREE.DoubleSide;
	railMat.name = 'armco-rail';
	ctx.registerMaterial( railMat );
	const postMat = mats.metal;
	const armcoGLTF = assets.props.armco;
	const dummy = new THREE.Object3D();

	for ( const side of [ 1, - 1 ] ) {

		const barrier = side > 0 ? track.barrierL : track.barrierR;
		// 護欄路徑環（每 POST_SPACING 個樣本）
		const rings = [];
		for ( let i = 0; i <= N; i += POST_SPACING ) {

			const ii = i % N;
			const a = barrier[ ii ];
			const x = track.cx[ ii ] + track.nx[ ii ] * side * a, z = track.cz[ ii ] + track.nz[ ii ] * side * a;
			const y = track.heightAt( ii, side * a, { x, z } );
			// 朝賽道方向（水平）
			rings.push( { x, y, z, ix: - track.nx[ ii ] * side, iz: - track.nz[ ii ] * side, s: i * ds, i: ii } );

		}

		if ( armcoGLTF ) {

			placeArmcoGLTF( armcoGLTF, rings, group, ctx, dummy );

		} else {

			for ( let r0 = 0; r0 < rings.length - 1; r0 += CHUNK_RINGS ) {

				const sub = rings.slice( r0, Math.min( rings.length, r0 + CHUNK_RINGS + 1 ) );
				for ( const h of RAIL_HEIGHTS ) {

					const m = new THREE.Mesh( sweepRail( sub, W_PROFILE, h, tile, side ), railMat );
					m.castShadow = true;
					m.receiveShadow = true;
					m.name = 'armco';
					group.add( m );

				}

			}

		}

		// 立柱 + 間隔塊（分段 InstancedMesh）
		const postGeo = postAssemblyGeometry();
		for ( let r0 = 0; r0 < rings.length - 1; r0 += CHUNK_RINGS ) {

			const r1 = Math.min( rings.length - 1, r0 + CHUNK_RINGS );
			const inst = new THREE.InstancedMesh( postGeo, postMat, r1 - r0 );
			for ( let r = r0; r < r1; r ++ ) {

				const g = rings[ r ];
				dummy.position.set( g.x, g.y, g.z );
				// 局部 +Z 指向賽道
				dummy.rotation.set( 0, Math.atan2( g.ix, g.iz ), 0 );
				dummy.updateMatrix();
				inst.setMatrixAt( r - r0, dummy.matrix );

			}

			inst.castShadow = true;
			inst.receiveShadow = true;
			inst.computeBoundingSphere();
			inst.name = 'armco-posts';
			group.add( inst );

		}

	}

	group.add( buildTyreWalls( track, assets, ctx, dummy ) );
	return group;

}

function placeArmcoGLTF( gltf, rings, group, ctx, dummy ) {

	const parts = extractParts( gltf );
	const box = new THREE.Box3();
	for ( const p of parts ) {

		p.geometry.computeBoundingBox();
		box.union( p.geometry.boundingBox );

	}

	const size = box.getSize( new THREE.Vector3() );
	const alongX = size.x >= size.z;
	const segLen = alongX ? size.x : size.z;
	// 正規化：長度沿 +Z、正面朝 +X（之後以旋轉對齊切線）
	const center = box.getCenter( new THREE.Vector3() );
	for ( const p of parts ) {

		p.geometry.translate( - center.x, - box.min.y, - center.z );
		if ( alongX ) p.geometry.rotateY( Math.PI / 2 );
		ctx.registerMaterial( p.material );

	}

	// 沿路徑累積弧長放置
	const pts = [];
	let acc = 0;
	for ( let r = 0; r < rings.length - 1; r ++ ) {

		const a = rings[ r ], b = rings[ r + 1 ];
		const d = Math.hypot( b.x - a.x, b.z - a.z );
		let t = ( segLen / 2 - acc );
		while ( t <= d ) {

			const u = t / d;
			pts.push( { x: a.x + ( b.x - a.x ) * u, y: a.y + ( b.y - a.y ) * u, z: a.z + ( b.z - a.z ) * u, dx: b.x - a.x, dz: b.z - a.z, ix: a.ix, iz: a.iz } );
			t += segLen;

		}

		acc = ( acc + d ) % segLen;

	}

	for ( const p of parts ) {

		const inst = new THREE.InstancedMesh( p.geometry, p.material, pts.length );
		pts.forEach( ( q, k ) => {

			dummy.position.set( q.x, q.y, q.z );
			dummy.rotation.set( 0, Math.atan2( q.dx, q.dz ), 0 );
			// 確保正面（+X 經旋轉後）朝向賽道
			const yaw = Math.atan2( q.dx, q.dz );
			const faceX = Math.cos( yaw ), faceZ = - Math.sin( yaw );
			if ( faceX * q.ix + faceZ * q.iz < 0 ) dummy.rotation.y += Math.PI;
			dummy.scale.set( 1, 1, 1.015 );
			dummy.updateMatrix();
			inst.setMatrixAt( k, dummy.matrix );

		} );
		inst.castShadow = true;
		inst.receiveShadow = true;
		inst.computeBoundingSphere();
		group.add( inst );

	}

}

function buildTyreWalls( track, assets, ctx, dummy ) {

	const group = new THREE.Group();
	group.name = 'tyre-walls';
	const N = track.N;
	const stacks = [];
	const spacing = 0.62;
	const stepSamples = spacing / track.ds;
	for ( const side of [ 1, - 1 ] ) {

		const types = side > 0 ? track.runoffTypeL : track.runoffTypeR;
		for ( let f = 0; f < N; f += stepSamples ) {

			const i = Math.floor( f );
			if ( types[ i ] !== RUNOFF_TYPE.GRAVEL ) continue;
			// 只在碎石區中段（避免兩端突兀）
			if ( types[ wrapIndex( i - 12, N ) ] !== RUNOFF_TYPE.GRAVEL || types[ wrapIndex( i + 12, N ) ] !== RUNOFF_TYPE.GRAVEL ) continue;
			const a = track.sideValue( track.barrierL, track.barrierR, side, f ) - 0.42;
			const p = track.worldXZ( f, side * a, { x: 0, z: 0 } );
			const y = track.heightAt( f, side * a, p );
			stacks.push( { x: p.x, y, z: p.z, k: stacks.length } );

		}

	}

	if ( stacks.length === 0 ) return group;
	let geometry, material;
	if ( assets.props.tyre ) {

		const parts = extractParts( assets.props.tyre );
		geometry = parts[ 0 ].geometry;
		geometry.computeBoundingBox();
		const bb = geometry.boundingBox, sz = bb.getSize( new THREE.Vector3() );
		// 平放：最短軸轉為 Y
		if ( sz.x < sz.y && sz.x < sz.z ) geometry.rotateZ( Math.PI / 2 );
		else if ( sz.z < sz.y && sz.z < sz.x ) geometry.rotateX( Math.PI / 2 );
		geometry.computeBoundingBox();
		const b2 = geometry.boundingBox, s2 = b2.getSize( new THREE.Vector3() );
		const sc = 0.61 / Math.max( s2.x, s2.z );
		geometry.translate( - ( b2.min.x + b2.max.x ) / 2, - b2.min.y, - ( b2.min.z + b2.max.z ) / 2 );
		geometry.scale( sc, sc, sc );
		material = parts[ 0 ].material;

	} else {

		geometry = tyreGeometry();
		material = new THREE.MeshStandardMaterial( {
			name: 'tyre-rubber', color: 0xffffff, roughness: 0.88, metalness: 0,
			normalMap: assets.textures.asphalt.normal, normalScale: new THREE.Vector2( 0.35, 0.35 )
		} );

	}

	ctx.registerMaterial( material );
	geometry.computeBoundingBox();
	const layers = 3;
	const layerH = Math.max( 0.2, geometry.boundingBox.max.y - geometry.boundingBox.min.y );
	const color = new THREE.Color();
	// 依沿賽道順序分段（每段至多 48 疊，遇到不連續處即斷開）→ 各段可獨立視錐/距離剔除
	const CHUNK = 48;
	const chunks = [];
	let cur = [];
	for ( const s of stacks ) {

		const prev = cur[ cur.length - 1 ];
		if ( cur.length >= CHUNK || ( prev && Math.hypot( s.x - prev.x, s.z - prev.z ) > 4 ) ) {

			chunks.push( cur );
			cur = [];

		}

		cur.push( s );

	}

	if ( cur.length ) chunks.push( cur );
	for ( const chunk of chunks ) {

		const inst = new THREE.InstancedMesh( geometry, material, chunk.length * layers );
		let k = 0;
		for ( const s of chunk ) {

			for ( let l = 0; l < layers; l ++ ) {

				dummy.position.set( s.x, s.y + l * layerH, s.z );
				dummy.rotation.set( 0, s.k * 1.7 + l, 0 );
				dummy.scale.setScalar( 1 );
				dummy.updateMatrix();
				inst.setMatrixAt( k, dummy.matrix );
				// 程序化輪胎：上層塗紅白漆，其餘為橡膠黑
				if ( ! assets.props.tyre ) {

					if ( l === layers - 1 ) color.setRGB( ...( Math.floor( s.k / 3 ) % 2 ? [ 0.62, 0.62, 0.6 ] : [ 0.45, 0.03, 0.02 ] ) );
					else color.setRGB( 0.022, 0.022, 0.024 );
					inst.setColorAt( k, color );

				}

				k ++;

			}

		}

		inst.castShadow = true;
		inst.receiveShadow = true;
		inst.computeBoundingSphere();
		inst.name = 'tyre-wall';
		inst.userData.detailCull = 0.8;
		group.add( inst );

	}

	return group;

}
