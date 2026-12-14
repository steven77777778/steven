// =============================================================================
//  CarVisual.js — 車輛外觀與動畫綁定
//  • 載入 /assets/car/car.glb（GLTFLoader），依軸距自動縮放、貼地、對齊重心
//  • 依節點名稱找出四個輪胎（wheel_FL / Tyre-FR / RL_wheel … 皆可），建立
//    「懸吊行程 → 轉向 → 滾動」三層樞紐；找方向盤、Halo、安全帽
//  • GLB 缺方向盤或 Halo 時補上程序化版本（座艙視角需要）
//  • 缺少 car.glb 時使用 ProceduralCar（同一套綁定流程）
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createProceduralCar } from './ProceduralCar.js';
import { clamp } from '../core/MathUtil.js';

const V = CONFIG.vehicle;
const GROUND = - V.cgHeight;
const A_FRONT = V.wheelbase * ( 1 - V.frontWeight );
const A_REAR = - V.wheelbase * V.frontWeight;
const WHEEL_KEYS = [ 'FL', 'FR', 'RL', 'RR' ];
const CODES = { fl: 'FL', lf: 'FL', fr: 'FR', rf: 'FR', rl: 'RL', lr: 'RL', bl: 'RL', lb: 'RL', rr: 'RR', br: 'RR', rb: 'RR' };

// 由節點名稱判斷輪位
export function classifyWheel( name ) {

	if ( ! name ) return null;
	const n = name.toLowerCase();
	if ( ! /(wheel|tyre|tire|rim|reifen|rueda|roue)/.test( n ) ) return null;
	if ( /(steer|nut|bolt|caliper|brake|disc|duct|arm|susp|hub|cover)/.test( n ) && ! /(wheel_|tyre_|tire_)/.test( n ) ) return null;
	const tokens = n.split( /[^a-z]+/ ).filter( Boolean );
	for ( let t of tokens ) {

		t = t.replace( /(wheel|tyre|tire|rim)/g, '' );
		if ( CODES[ t ] ) return CODES[ t ];

	}

	const compact = n.replace( /[^a-z]/g, '' );
	const front = /front|vorne|vl|vr/.test( compact );
	const rear = /rear|back|hinten/.test( compact );
	const left = /left|links/.test( compact );
	const right = /right|rechts/.test( compact );
	if ( ( front || rear ) && ( left || right ) ) return ( front ? 'F' : 'R' ) + ( left ? 'L' : 'R' );
	return null;

}

function isDescendantOfAny( obj, list ) {

	let p = obj.parent;
	while ( p ) {

		if ( list.includes( p ) ) return true;
		p = p.parent;

	}

	return false;

}

export class CarVisual {

	constructor( vehicle, assets, ctx ) {

		this.vehicle = vehicle;
		this.ctx = ctx;
		this.root = new THREE.Group();
		this.root.name = 'car';
		this.wheelRigs = [];
		this.armGroups = [];
		this.forearms = [];
		this.steering = null;
		this.halo = null;
		this.cockpitHidden = [];
		this.display = null;
		this.source = 'procedural';
		this._displayTimer = 0;
		this._registered = new WeakSet();

		let model = null;
		if ( assets && assets.car ) {

			try {

				model = this._prepareGLTF( assets.car );
				this.source = 'glb';

			} catch ( e ) {

				console.warn( '[CarVisual] car.glb 解析失敗，改用程序化車體：', e );
				model = null;

			}

		}

		if ( ! model ) {

			model = createProceduralCar( ctx );
			this.root.add( model );
			this._rigProcedural( model );

		}

		this.root.traverse( ( o ) => {

			if ( o.isMesh ) {

				o.castShadow = true;
				o.receiveShadow = true;
				this._registerMaterials( o.material );

			}

		} );

		this._tmpV = new THREE.Vector3();
		this._tmpV2 = new THREE.Vector3();

	}

	_registerMaterials( mat ) {

		const list = Array.isArray( mat ) ? mat : [ mat ];
		for ( const m of list ) {

			if ( ! m || this._registered.has( m ) ) continue;
			this._registered.add( m );
			this.ctx.registerMaterial( m ); // RenderContext.registerMaterial 為冪等

		}

	}

	// -------------------------------------------------------------------------
	// GLB：正規化（方向、縮放、貼地）＋ 綁定
	// -------------------------------------------------------------------------
	_prepareGLTF( gltf ) {

		const scene = gltf.scene || ( gltf.scenes && gltf.scenes[ 0 ] );
		if ( ! scene ) throw new Error( 'GLB 沒有場景' );
		const model = scene.clone( true );
		const align = new THREE.Group();
		align.name = 'car-glb-align';
		align.add( model );
		align.rotation.y = ( CONFIG.assets.carYawDeg || 0 ) * Math.PI / 180;
		this.root.add( align );
		this.root.updateMatrixWorld( true );

		// 找輪胎節點
		const groups = { FL: [], FR: [], RL: [], RR: [] };
		model.traverse( ( o ) => {

			const k = classifyWheel( o.name );
			if ( k && ! isDescendantOfAny( o, groups[ k ] ) ) groups[ k ].push( o );

		} );
		const found = WHEEL_KEYS.every( ( k ) => groups[ k ].length > 0 );
		const boxOf = ( nodes ) => {

			const b = new THREE.Box3();
			for ( const n of nodes ) b.expandByObject( n );
			return b;

		};

		const box = new THREE.Box3().setFromObject( align );
		const size = box.getSize( new THREE.Vector3() );
		if ( found ) {

			let boxes = WHEEL_KEYS.map( ( k ) => boxOf( groups[ k ] ) );
			let centers = boxes.map( ( b ) => b.getCenter( new THREE.Vector3() ) );
			let zF = ( centers[ 0 ].z + centers[ 1 ].z ) / 2, zR = ( centers[ 2 ].z + centers[ 3 ].z ) / 2;
			if ( zF < zR ) {

				// 模型車頭朝 -Z：轉 180°
				align.rotation.y += Math.PI;
				this.root.updateMatrixWorld( true );
				boxes = WHEEL_KEYS.map( ( k ) => boxOf( groups[ k ] ) );
				centers = boxes.map( ( b ) => b.getCenter( new THREE.Vector3() ) );
				zF = ( centers[ 0 ].z + centers[ 1 ].z ) / 2; zR = ( centers[ 2 ].z + centers[ 3 ].z ) / 2;
				console.info( '[CarVisual] car.glb 車頭朝 -Z，已自動旋轉 180°' );

			}

			// 左右：本專案 +X 為左；若 FL 在 -X，表示命名或座標相反 → 鏡射交換
			if ( centers[ 0 ].x < centers[ 1 ].x ) {

				[ groups.FL, groups.FR ] = [ groups.FR, groups.FL ];
				[ groups.RL, groups.RR ] = [ groups.RR, groups.RL ];
				[ boxes[ 0 ], boxes[ 1 ], boxes[ 2 ], boxes[ 3 ] ] = [ boxes[ 1 ], boxes[ 0 ], boxes[ 3 ], boxes[ 2 ] ];
				[ centers[ 0 ], centers[ 1 ], centers[ 2 ], centers[ 3 ] ] = [ centers[ 1 ], centers[ 0 ], centers[ 3 ], centers[ 2 ] ];

			}

			const s = V.wheelbase / Math.max( 1e-3, zF - zR );
			let bottom = Infinity;
			for ( const b of boxes ) bottom = Math.min( bottom, b.min.y );
			const cx = ( centers[ 0 ].x + centers[ 1 ].x + centers[ 2 ].x + centers[ 3 ].x ) / 4;
			align.scale.setScalar( s );
			align.position.set( - cx * s, GROUND - bottom * s, A_FRONT - zF * s );
			this.root.updateMatrixWorld( true );
			// 建立輪胎樞紐
			for ( let i = 0; i < 4; i ++ ) {

				const b = boxOf( groups[ WHEEL_KEYS[ i ] ] );
				const c = b.getCenter( new THREE.Vector3() );
				this._makeWheelRig( i, c, groups[ WHEEL_KEYS[ i ] ] );

			}

			console.info( `[CarVisual] car.glb 已載入：縮放 ${s.toFixed( 3 )}，輪胎節點 ${WHEEL_KEYS.map( ( k ) => groups[ k ].map( ( n ) => n.name ).join( '+' ) ).join( ', ' )}` );

		} else {

			// 無輪胎節點：以車長縮放，輪胎不會轉動
			let len = size.z, wid = size.x;
			if ( wid > len * 1.2 ) {

				align.rotation.y += Math.PI / 2;
				this.root.updateMatrixWorld( true );
				const b2 = new THREE.Box3().setFromObject( align );
				b2.getSize( size );
				len = size.z;

			}

			const s = CONFIG.assets.carTargetLength / Math.max( 1e-3, len );
			align.scale.setScalar( s );
			this.root.updateMatrixWorld( true );
			const b3 = new THREE.Box3().setFromObject( align );
			const c3 = b3.getCenter( new THREE.Vector3() );
			align.position.x -= c3.x;
			align.position.y += GROUND - b3.min.y;
			align.position.z += ( 3.0 + A_REAR - 0.95 ) / 2 - c3.z;
			console.warn( '[CarVisual] car.glb 中找不到四個輪胎節點（名稱需含 wheel/tyre/tire 與 FL/FR/RL/RR），輪胎將不會轉向與滾動。' );

		}

		this.root.updateMatrixWorld( true );
		// 方向盤 / Halo / 安全帽
		model.traverse( ( o ) => {

			const n = ( o.name || '' ).toLowerCase();
			if ( ! this.steering && /steer/.test( n ) && ! /(arm|rod|rack|link|column)/.test( n ) ) this.steering = o;
			if ( ! this.halo && /halo/.test( n ) ) this.halo = o;
			if ( /(helmet|driver|pilot|visor)/.test( n ) ) this.cockpitHidden.push( o );

		} );

		if ( this.steering ) {

			// 以方向盤自身包圍盒中心為旋轉中心，軸向沿車體前後（略傾）
			const b = new THREE.Box3().setFromObject( this.steering );
			const c = b.getCenter( new THREE.Vector3() );
			const tilt = new THREE.Group();
			tilt.position.copy( c );
			tilt.rotation.x = 0.3;
			const pivot = new THREE.Group();
			tilt.add( pivot );
			this.root.add( tilt );
			this.root.updateMatrixWorld( true );
			pivot.attach( this.steering );
			this.steering = pivot;

		}

		if ( ! this.steering || ! this.halo ) {

			const donor = createProceduralCar( this.ctx );
			const P = donor.userData.procedural;
			if ( ! this.steering ) {

				const tilt = P.steering.parent;
				this.root.add( tilt );
				this.steering = P.steering;
				this.display = P.display;
				console.info( '[CarVisual] car.glb 無方向盤節點，已加入程序化方向盤' );

			}

			if ( ! this.halo ) {

				const halo = donor.getObjectByName( 'halo' );
				if ( halo ) {

					this.root.add( halo );
					this.halo = halo;
					console.info( '[CarVisual] car.glb 無 Halo 節點，已加入程序化 Halo' );

				}

			}

		}

		return model;

	}

	_makeWheelRig( index, center, nodes ) {

		const pivot = new THREE.Group();
		pivot.name = `rig_${WHEEL_KEYS[ index ]}`;
		pivot.position.copy( center );
		const steer = new THREE.Group();
		const spin = new THREE.Group();
		pivot.add( steer );
		steer.add( spin );
		this.root.add( pivot );
		this.root.updateMatrixWorld( true );
		for ( const n of nodes ) spin.attach( n );
		this.wheelRigs[ index ] = { pivot, steer, spin, baseY: center.y, front: index < 2 };

	}

	_rigProcedural( model ) {

		this.root.updateMatrixWorld( true );
		for ( let i = 0; i < 4; i ++ ) {

			const node = model.getObjectByName( `wheel_${WHEEL_KEYS[ i ]}` );
			const c = node.getWorldPosition( new THREE.Vector3() );
			this._makeWheelRig( i, c, [ node ] );

		}

		const P = model.userData.procedural;
		this.armGroups = P.armGroups;
		this.forearms = P.forearms;
		this.steering = P.steering;
		this.halo = model.getObjectByName( 'halo' );
		this.display = P.display;
		this.cockpitHidden.push( P.helmet );
		const torso = P.driver.children.find( ( c ) => c !== P.helmet );
		if ( torso ) this.cockpitHidden.push( torso );

	}

	// -------------------------------------------------------------------------
	// 每幀
	// -------------------------------------------------------------------------
	update( alpha, cameraMode, dt ) {

		const v = this.vehicle;
		v.getInterpolated( alpha, this.root.position, this.root.quaternion );
		for ( let i = 0; i < 4; i ++ ) {

			const rig = this.wheelRigs[ i ];
			if ( ! rig ) continue;
			const w = v.wheels[ i ];
			const travel = w.centerY - ( w.radius - V.cgHeight );
			rig.pivot.position.y = rig.baseY + travel;
			if ( rig.front ) rig.steer.rotation.y = w.steer;
			rig.spin.rotation.x = w.spin;

		}

		for ( const g of this.armGroups ) {

			const w = v.wheels[ g.userData.wheelIndex ];
			const travel = w.centerY - ( w.radius - V.cgHeight );
			g.rotation.z = clamp( g.userData.side * travel / g.userData.reach, - 0.2, 0.2 );

		}

		if ( this.steering ) this.steering.rotation.z = v.steeringWheelAngle;

		// 前臂：手肘 → 握把（隨方向盤轉動）
		if ( this.forearms.length && this.steering ) {

			this.root.updateMatrixWorld( true );
			const inv = this._invRoot || ( this._invRoot = new THREE.Matrix4() );
			inv.copy( this.root.matrixWorld ).invert();
			for ( const fa of this.forearms ) {

				const grip = this._tmpV.set( 0.12 * fa.userData.side, - 0.005, - 0.03 );
				this.steering.localToWorld( grip );
				grip.applyMatrix4( inv );
				const elbow = fa.userData.elbow;
				fa.position.copy( elbow );
				const d = this._tmpV2.subVectors( grip, elbow );
				const len = d.length();
				fa.scale.set( 1, 1, len );
				fa.lookAt( this._tmpV2.copy( grip ).applyMatrix4( this.root.matrixWorld ) );

			}

		}

		const cockpit = cameraMode === 'cockpit';
		for ( const o of this.cockpitHidden ) o.visible = ! cockpit;

		// 方向盤螢幕
		this._displayTimer -= dt;
		if ( this.display && this._displayTimer <= 0 ) {

			this._displayTimer = 0.08;
			this._drawDisplay();

		}

	}

	_drawDisplay() {

		const v = this.vehicle;
		const c = this.display.canvas, g = c.getContext( '2d' );
		const W = c.width, H = c.height;
		g.fillStyle = '#020304';
		g.fillRect( 0, 0, W, H );
		// 轉速燈
		const S = CONFIG.hud.shiftLights;
		const n = S.count;
		const rpm = v.rpm;
		const lit = clamp( ( rpm - S.greenRpm ) / ( S.flashRpm - S.greenRpm ), 0, 1 ) * n;
		const flash = rpm >= S.flashRpm && ( Math.floor( performance.now() / 70 ) % 2 === 0 );
		for ( let i = 0; i < n; i ++ ) {

			const on = flash || i < lit;
			const f = i / n;
			g.fillStyle = on ? ( flash ? '#3f7bff' : f < 0.34 ? '#21e05a' : f < 0.67 ? '#ff2a2a' : '#3f7bff' ) : '#16191d';
			g.fillRect( 8 + i * ( W - 16 ) / n, 6, ( W - 16 ) / n - 3, 14 );

		}

		g.fillStyle = '#f2f2f2';
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.font = 'bold 78px Arial, sans-serif';
		g.fillText( v.gearLabel, W / 2, H * 0.58 );
		g.font = 'bold 28px Arial, sans-serif';
		g.textAlign = 'left';
		g.fillText( String( Math.round( v.speedKmh ) ), 10, H * 0.5 );
		g.textAlign = 'right';
		g.fillStyle = v.tcActive ? '#ffd21a' : '#5a6068';
		g.font = 'bold 20px Arial, sans-serif';
		g.fillText( 'TC', W - 10, H * 0.42 );
		g.fillStyle = v.absActive ? '#ffd21a' : '#5a6068';
		g.fillText( 'ABS', W - 10, H * 0.62 );
		g.textAlign = 'center';
		g.fillStyle = '#9aa3ad';
		g.font = '18px Arial, sans-serif';
		g.fillText( `${Math.round( rpm )} rpm`, W / 2, H * 0.9 );
		this.display.texture.needsUpdate = true;

	}

}
