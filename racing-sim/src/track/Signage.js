// =============================================================================
//  Signage.js — 煞車標示牌 300 / 200 / 100 m（自動偵測長直道後的重煞彎）
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { roundedRectShape } from '../core/GeometryUtil.js';
import { ProceduralTextures } from '../core/ProceduralTextures.js';
import { wrapIndex } from '../core/MathUtil.js';

// 找出重煞彎：曲率超過門檻，且之前有足夠長的直線
export function findBrakingCorners( track ) {

	const N = track.N, ds = track.ds;
	const B = CONFIG.track.brakeBoards;
	const k = track.kSmooth;
	const corners = [];
	let straight = 0;
	let inCorner = false;
	// 從一個直線段開始掃描兩圈，避免起點落在彎中
	for ( let n = 0; n < N * 2; n ++ ) {

		const i = n % N;
		const a = Math.abs( k[ i ] );
		if ( a > B.cornerCurvature ) {

			if ( ! inCorner && straight * ds >= B.minStraight && n >= N ) {

				corners.push( { index: i, side: k[ i ] > 0 ? 1 : - 1, approach: straight * ds } );

			}

			inCorner = true;
			straight = 0;

		} else {

			if ( a < B.cornerCurvature * 0.45 ) inCorner = false;
			straight ++;

		}

	}

	return corners;

}

function boardGeometry( w, h ) {

	const g = new THREE.ExtrudeGeometry( roundedRectShape( w, h, 0.035 ), { depth: 0.035, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 6 } );
	// 正反兩面（group 0）以位置重新計算 UV → 貼圖覆蓋整個面板
	const pos = g.attributes.position, uv = g.attributes.uv;
	for ( let i = 0; i < pos.count; i ++ ) uv.setXY( i, ( pos.getX( i ) + w / 2 ) / w, ( pos.getY( i ) + h / 2 ) / h );
	g.translate( 0, 0, - 0.0175 );
	return g;

}

function legGeometry( height ) {

	const g = new THREE.ExtrudeGeometry( roundedRectShape( 0.06, 0.06, 0.012 ), { depth: height, bevelEnabled: false, curveSegments: 4 } );
	g.rotateX( - Math.PI / 2 );
	return g;

}

export function buildSignage( track, mats, ctx ) {

	const group = new THREE.Group();
	group.name = 'signage';
	const B = CONFIG.track.brakeBoards;
	const corners = findBrakingCorners( track );
	const w = 1.15, h = 0.82, panelY = 1.25;
	const panel = boardGeometry( w, h );
	const leg = legGeometry( panelY + h / 2 - 0.05 );
	const faceMats = {};
	for ( const d of B.distances ) {

		const m = new THREE.MeshStandardMaterial( { map: ProceduralTextures.makeSignTexture( String( d ) ), roughness: 0.55, metalness: 0.0 } );
		ctx.registerMaterial( m );
		faceMats[ d ] = m;

	}

	const frameMat = mats.metal;
	const pos = new THREE.Vector3(), tan = new THREE.Vector3(), left = new THREE.Vector3();
	for ( const c of corners ) {

		const side = - c.side; // 位於彎道外側（車手入彎前的那一側）
		for ( const d of B.distances ) {

			if ( d > c.approach - 30 ) continue;
			const f = wrapIndex( c.index - Math.round( d / track.ds ), track.N );
			const lateral = side * ( track.halfWidth + track.kerbWidth + 3.2 );
			track.frameAt( f, lateral, pos, tan, left );
			const board = new THREE.Group();
			board.position.copy( pos );
			// 面板正面朝向來車（-切線方向），略微轉向賽道中央
			const yaw = Math.atan2( - tan.x, - tan.z ) + side * 0.12;
			board.rotation.y = yaw;
			const p = new THREE.Mesh( panel, [ faceMats[ d ], frameMat ] );
			p.position.y = panelY;
			p.castShadow = true;
			p.receiveShadow = true;
			board.add( p );
			for ( const x of [ - w * 0.32, w * 0.32 ] ) {

				const l = new THREE.Mesh( leg, frameMat );
				l.position.set( x, - 0.3, - 0.05 );
				l.castShadow = true;
				board.add( l );

			}

			group.add( board );

		}

	}

	group.userData.corners = corners;
	return group;

}
