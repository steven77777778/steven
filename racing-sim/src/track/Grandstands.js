// =============================================================================
//  Grandstands.js — 看台：優先載入 grandstand.glb；缺檔時以階梯截面擠出、
//  懸臂屋頂截面、工字鋼柱與座椅實例（InstancedMesh）程序化建模
// =============================================================================
import * as THREE from 'three';
import { GRANDSTANDS } from './TrackData.js';
import { extrudeProfileX } from '../core/GeometryUtil.js';
import { extractParts } from './Barriers.js';
import { wrapIndex } from '../core/MathUtil.js';
import { mulberry32 } from '../core/Noise.js';

const ROWS = 14, ROW_DEPTH = 0.82, RISER = 0.42, FRONT_H = 1.3;

// 局部座標：x 沿長度、z 向後（遠離賽道）、y 向上；正面朝 -z
function standGeometries( length ) {

	const depth = ROWS * ROW_DEPTH;
	const topH = FRONT_H + ROWS * RISER;
	// 階梯截面 (z, y)
	const tier = new THREE.Shape();
	tier.moveTo( 0, - 3 );
	tier.lineTo( 0, FRONT_H );
	for ( let r = 0; r < ROWS; r ++ ) {

		tier.lineTo( r * ROW_DEPTH + ROW_DEPTH, FRONT_H + r * RISER );
		tier.lineTo( r * ROW_DEPTH + ROW_DEPTH, FRONT_H + ( r + 1 ) * RISER );

	}

	tier.lineTo( depth + 0.35, topH );
	tier.lineTo( depth + 0.35, - 3 );
	tier.closePath();
	const tierGeo = extrudeProfileX( tier, length, { bevel: 0.01, curveSegments: 2 } );

	// 懸臂屋頂（薄截面，向前延伸並微微上揚）
	const roof = new THREE.Shape();
	const rb = depth + 0.3;
	roof.moveTo( rb, topH + 3.4 );
	roof.quadraticCurveTo( depth * 0.5, topH + 3.9, - 1.2, topH + 4.3 );
	roof.lineTo( - 1.2, topH + 4.12 );
	roof.quadraticCurveTo( depth * 0.5, topH + 3.7, rb, topH + 3.22 );
	roof.closePath();
	const roofGeo = extrudeProfileX( roof, length + 1.0, { bevel: 0.01, curveSegments: 12 } );

	// 後方牆面
	const wall = new THREE.Shape();
	wall.moveTo( depth + 0.35, - 3 ); wall.lineTo( depth + 0.35, topH + 3.4 ); wall.lineTo( depth + 0.55, topH + 3.4 ); wall.lineTo( depth + 0.55, - 3 ); wall.closePath();
	const wallGeo = extrudeProfileX( wall, length, { bevel: 0.005, curveSegments: 1 } );

	// 工字鋼柱
	const ib = new THREE.Shape();
	const fw = 0.3, wh = 0.36, tf = 0.025, tw = 0.016;
	ib.moveTo( - fw / 2, - wh / 2 ); ib.lineTo( fw / 2, - wh / 2 ); ib.lineTo( fw / 2, - wh / 2 + tf ); ib.lineTo( tw / 2, - wh / 2 + tf );
	ib.lineTo( tw / 2, wh / 2 - tf ); ib.lineTo( fw / 2, wh / 2 - tf ); ib.lineTo( fw / 2, wh / 2 ); ib.lineTo( - fw / 2, wh / 2 );
	ib.lineTo( - fw / 2, wh / 2 - tf ); ib.lineTo( - tw / 2, wh / 2 - tf ); ib.lineTo( - tw / 2, - wh / 2 + tf ); ib.lineTo( - fw / 2, - wh / 2 + tf ); ib.closePath();
	const colGeo = new THREE.ExtrudeGeometry( ib, { depth: topH + 3.5 + 3, bevelEnabled: false } );
	colGeo.rotateX( - Math.PI / 2 );
	colGeo.translate( 0, - 3, 0 );

	// 座椅：L 型截面沿 X 擠出 0.44 m
	const seat = new THREE.Shape();
	seat.moveTo( 0.0, 0.0 ); seat.lineTo( 0.36, 0.0 ); seat.lineTo( 0.38, 0.05 ); seat.lineTo( 0.06, 0.06 );
	seat.quadraticCurveTo( 0.02, 0.07, 0.03, 0.12 ); seat.lineTo( 0.07, 0.42 ); seat.lineTo( 0.03, 0.44 ); seat.lineTo( - 0.02, 0.12 );
	seat.quadraticCurveTo( - 0.03, 0.02, 0.0, 0.0 );
	const seatGeo = extrudeProfileX( seat, 0.44, { bevel: 0.008, curveSegments: 4 } );
	// 椅背朝後（+z）→ 座椅面向賽道：截面 z 反轉
	seatGeo.scale( 1, 1, - 1 );
	seatGeo.computeVertexNormals();
	// scale(-1) 反轉了繞序 → 翻轉索引
	const ia = seatGeo.index ? seatGeo.index.array : null;
	if ( ia ) for ( let i = 0; i < ia.length; i += 3 ) {

		const t = ia[ i + 1 ]; ia[ i + 1 ] = ia[ i + 2 ]; ia[ i + 2 ] = t;

	}

	seatGeo.computeVertexNormals();
	return { tierGeo, roofGeo, wallGeo, colGeo, seatGeo, depth, topH };

}

export function buildGrandstands( track, mats, assets, ctx ) {

	const group = new THREE.Group();
	group.name = 'grandstands';
	const concrete = new THREE.MeshStandardMaterial( {
		name: 'concrete', map: assets.textures.concrete.albedo, normalMap: assets.textures.concrete.normal,
		roughnessMap: assets.textures.concrete.roughness, aoMap: assets.textures.concrete.ao, roughness: 1
	} );
	ctx.registerMaterial( concrete );
	const roofMat = mats.metal.clone();
	roofMat.color.setRGB( 0.82, 0.84, 0.86 );
	roofMat.side = THREE.DoubleSide;
	ctx.registerMaterial( roofMat );
	const seatMat = new THREE.MeshStandardMaterial( { name: 'seats', color: 0xffffff, roughness: 0.45, metalness: 0.0 } );
	ctx.registerMaterial( seatMat );
	const palette = [ [ 0.06, 0.16, 0.42 ], [ 0.75, 0.75, 0.75 ], [ 0.7, 0.52, 0.04 ], [ 0.42, 0.05, 0.04 ] ].map( ( c ) => new THREE.Color( ...c ) );
	const rnd = mulberry32( 404 );
	const placements = [];
	const pos = new THREE.Vector3(), tan = new THREE.Vector3(), left = new THREE.Vector3();

	for ( const [ frac, side, length ] of GRANDSTANDS ) {

		const f = wrapIndex( Math.round( frac * track.N ), track.N );
		const B = track.sideValue( track.barrierL, track.barrierR, side, f );
		const E = track.sideValue( track.extentL, track.extentR, side, f );
		const off = Math.min( B + 6.5, E + 4 );
		track.frameAt( f, side * off, pos, tan, left );
		// 底座取看台範圍內地面最低點
		let minY = pos.y;
		for ( let k = - 4; k <= 4; k ++ ) {

			const ff = wrapIndex( f + Math.round( ( k / 8 ) * length / track.ds ), track.N );
			const p2 = track.frameAt( ff, side * ( off + 6 ), new THREE.Vector3() );
			minY = Math.min( minY, p2.y );

		}

		const root = new THREE.Group();
		root.position.set( pos.x, Math.min( pos.y, minY ), pos.z );
		// 局部 -z 朝向賽道：賽道方向 = -side*left
		const toTrack = left.clone().multiplyScalar( - side );
		root.rotation.y = Math.atan2( - toTrack.x, - toTrack.z );
		placements.push( { root, length, f, side, off } );
		group.add( root );

	}

	const glb = assets.props.grandstand;
	if ( glb ) {

		const parts = extractParts( glb );
		const box = new THREE.Box3();
		for ( const p of parts ) {

			p.geometry.computeBoundingBox(); box.union( p.geometry.boundingBox );
			ctx.registerMaterial( p.material );

		}

		const size = box.getSize( new THREE.Vector3() );
		for ( const pl of placements ) {

			const sc = pl.length / Math.max( size.x, 0.01 );
			for ( const p of parts ) {

				const m = new THREE.Mesh( p.geometry, p.material );
				// glb 正面朝 +Z → 轉 180° 使其面向 -z（賽道），並讓正面位於 z = 0、看台向後延伸
				m.rotation.y = Math.PI;
				m.scale.setScalar( sc );
				m.position.set( ( box.min.x + box.max.x ) / 2 * sc, - box.min.y * sc, box.max.z * sc );
				m.castShadow = true; m.receiveShadow = true;
				pl.root.add( m );

			}

		}

		return { group, placements };

	}

	for ( const pl of placements ) {

		const g = standGeometries( pl.length );
		const add = ( geo, mat, cast = true ) => {

			const m = new THREE.Mesh( geo, mat );
			m.castShadow = cast; m.receiveShadow = true;
			pl.root.add( m );
			return m;

		};

		add( g.tierGeo, concrete );
		add( g.roofGeo, roofMat );
		add( g.wallGeo, concrete );
		const cols = Math.floor( pl.length / 9 ) + 1;
		const colInst = new THREE.InstancedMesh( g.colGeo, mats.metal, cols * 2 );
		const d = new THREE.Object3D();
		for ( let c = 0; c < cols; c ++ ) {

			const x = - pl.length / 2 + ( c / ( cols - 1 ) ) * pl.length;
			d.position.set( x, 0, g.depth + 0.8 ); d.updateMatrix(); colInst.setMatrixAt( c * 2, d.matrix );
			d.position.set( x, 0, g.depth * 0.45 ); d.updateMatrix(); colInst.setMatrixAt( c * 2 + 1, d.matrix );

		}

		colInst.castShadow = true; colInst.receiveShadow = true;
		pl.root.add( colInst );
		// 座椅
		const perRow = Math.floor( ( pl.length - 1 ) / 0.5 );
		const seats = new THREE.InstancedMesh( g.seatGeo, seatMat, perRow * ROWS );
		let k = 0;
		const blockColor = palette[ Math.floor( rnd() * palette.length ) ];
		for ( let r = 0; r < ROWS; r ++ ) {

			for ( let s = 0; s < perRow; s ++ ) {

				d.position.set( - pl.length / 2 + 0.5 + s * 0.5, FRONT_H + r * RISER + 0.005, r * ROW_DEPTH + 0.36 );
				d.updateMatrix();
				seats.setMatrixAt( k, d.matrix );
				// 色塊排列（避免任何商標字樣）
				const band = Math.floor( s / 12 ) % 3 === 1 && r > 3 && r < ROWS - 3;
				seats.setColorAt( k, band ? palette[ 1 ] : blockColor );
				k ++;

			}

		}

		seats.castShadow = false; seats.receiveShadow = true;
		seats.computeBoundingSphere();
		seats.userData.detailCull = 1.0; // 細節距離剔除（× 畫質 detailDistance）
		pl.root.add( seats );

	}

	return { group, placements };

}
