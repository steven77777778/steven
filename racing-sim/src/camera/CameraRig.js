// =============================================================================
//  CameraRig.js — 三種視角（C 鍵切換）
//   • chase：第三人稱彈簧追車（臨界阻尼附近的二階彈簧，地面避讓）
//   • tcam：車頂 T-cam（剛性安裝，完整感受俯仰與側傾）
//   • cockpit：第一人稱座艙（方向盤、Halo 可見；地平線部分鎖定、頭部慣性）
//  動態 FOV：70°（靜止）→ 85°（300 km/h）
//  鏡頭震動：Perlin 噪聲，隨速度增大，壓路緣石 / 路面顛簸 / 碰撞時加強
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { ShakeNoise } from '../core/Noise.js';
import { clamp, damp, lerp } from '../core/MathUtil.js';

const MODES = [ 'chase', 'tcam', 'cockpit' ];
const MODE_NAMES = { chase: '追車視角', tcam: 'T-cam 車頂', cockpit: '座艙視角' };
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _off = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _flip = new THREE.Quaternion().setFromAxisAngle( new THREE.Vector3( 0, 1, 0 ), Math.PI );
const _X = new THREE.Vector3( 1, 0, 0 );

export class CameraRig {

	constructor( ctx, vehicle, carVisual, track ) {

		this.ctx = ctx;
		this.camera = ctx.camera;
		this.vehicle = vehicle;
		this.carVisual = carVisual;
		this.track = track;
		this.mode = MODES.includes( CONFIG.camera.startMode ) ? CONFIG.camera.startMode : 'chase';
		this.noise = new ShakeNoise( 1234 );
		this.shakeTime = 0;
		this.fov = CONFIG.camera.fovMin;
		this.chasePos = new THREE.Vector3();
		this.chaseVel = new THREE.Vector3();
		this.lookPos = new THREE.Vector3();
		this.headOffset = new THREE.Vector3();
		this.cut = true;
		this.onCut = null;
		this.shakeAmount = 0;
		this.groundHint = - 1;

	}

	get modeName() {

		return MODE_NAMES[ this.mode ];

	}

	cycle() {

		this.mode = MODES[ ( MODES.indexOf( this.mode ) + 1 ) % MODES.length ];
		this.cut = true;
		return this.mode;

	}

	setMode( m ) {

		if ( MODES.includes( m ) ) {

			this.mode = m;
			this.cut = true;

		}

	}

	update( dt ) {

		const C = CONFIG.camera;
		const cam = this.camera;
		const v = this.vehicle;
		const car = this.carVisual.root;
		if ( v.cameraCut ) this.cut = true;
		const carPos = car.position, carQ = car.quaternion;
		const ex = _v.set( 1, 0, 0 ).applyQuaternion( carQ ).clone();
		const ey = _v.set( 0, 1, 0 ).applyQuaternion( carQ ).clone();
		const ez = _v.set( 0, 0, 1 ).applyQuaternion( carQ ).clone();

		// ---- 動態 FOV ----
		const kmh = v.speedKmh;
		const t = clamp( kmh / C.fovSpeedKmh, 0, 1 );
		const targetFov = lerp( C.fovMin, C.fovMax, t * t * ( 3 - 2 * t ) * 0.35 + t * 0.65 );
		this.fov = this.cut ? targetFov : damp( this.fov, targetFov, C.fovSmoothing, dt );
		let vfov = this.fov;
		if ( C.fovAxis === 'horizontal' ) vfov = 2 * Math.atan( Math.tan( this.fov * Math.PI / 360 ) / cam.aspect ) * 180 / Math.PI;
		cam.fov = vfov;
		const near = this.mode === 'cockpit' ? CONFIG.render.nearCockpit : CONFIG.render.near;
		if ( cam.near !== near ) cam.near = near;
		cam.updateProjectionMatrix();

		// ---- 鏡頭震動強度 ----
		const S = C.shake;
		const sp = clamp( kmh / 300, 0, 1.3 );
		let amp = S.speedAmplitude * Math.pow( sp, 1.5 ) + S.kerbAmplitude * clamp( v.kerbIntensity, 0, 1.5 ) + S.bumpAmplitude * v.roughness + Math.min( 0.03, v.impact / 40000 ) + v.scrape * 0.004;
		if ( this.mode === 'chase' ) amp *= S.chaseScale;
		this.shakeAmount = damp( this.shakeAmount, amp, 18, dt );
		this.shakeTime += dt * ( S.baseFrequency + S.speedFrequency * kmh );
		const st = this.shakeTime, A = this.shakeAmount;
		const shakePitch = this.noise.sample( st, 0 ) * A;
		const shakeYaw = this.noise.sample( st, 1 ) * A * 0.6;
		const shakeRoll = this.noise.sample( st, 2 ) * A * 0.8;
		const posK = A * S.positionScale / 0.01;
		const shakePos = _v2.set( this.noise.sample( st * 1.3, 3 ) * posK * 0.5, this.noise.sample( st * 1.3, 4 ) * posK, 0 );

		if ( this.mode === 'chase' ) {

			const ch = C.chase;
			// 水平前向（倒車時仍以車頭為準）
			const fwd = _fwd.set( ez.x, 0, ez.z );
			if ( fwd.lengthSq() < 1e-6 ) fwd.set( 0, 0, 1 );
			fwd.normalize();
			const desired = _desired.copy( carPos ).addScaledVector( fwd, - ch.distance );
			desired.y += ch.height;
			if ( this.cut ) {

				this.chasePos.copy( desired );
				this.chaseVel.copy( v.velocity );

			} else {

				// 二階彈簧（子步以確保低幀率穩定）
				const n = Math.max( 1, Math.ceil( dt / ( 1 / 240 ) ) );
				const h = dt / n;
				for ( let i = 0; i < n; i ++ ) {

					const ax = ch.stiffness * ( desired.x - this.chasePos.x ) - ch.damping * ( this.chaseVel.x - v.velocity.x );
					const ay = ch.stiffness * ( desired.y - this.chasePos.y ) - ch.damping * ( this.chaseVel.y - v.velocity.y );
					const az = ch.stiffness * ( desired.z - this.chasePos.z ) - ch.damping * ( this.chaseVel.z - v.velocity.z );
					this.chaseVel.x += ax * h; this.chaseVel.y += ay * h; this.chaseVel.z += az * h;
					this.chasePos.addScaledVector( this.chaseVel, h );
					desired.addScaledVector( v.velocity, h );

				}

			}

			// 距離限制（避免高速時被甩太遠或穿入車體）
			const off = _off.subVectors( this.chasePos, carPos );
			const dist = off.length();
			if ( dist > ch.distance * 1.6 ) this.chasePos.copy( carPos ).addScaledVector( off, ch.distance * 1.6 / dist );
			if ( dist < ch.distance * 0.6 ) this.chasePos.copy( carPos ).addScaledVector( off, ch.distance * 0.6 / Math.max( dist, 1e-3 ) );
			// 地面避讓
			const g = this.track.groundQuery( this.chasePos.x, this.chasePos.z, this.groundHint );
			this.groundHint = g.index;
			if ( this.chasePos.y < g.height + 0.45 ) {

				this.chasePos.y = g.height + 0.45;
				if ( this.chaseVel.y < 0 ) this.chaseVel.y = 0;

			}

			cam.position.copy( this.chasePos ).add( shakePos );
			const look = _look.copy( carPos ).addScaledVector( fwd, ch.lookAhead );
			look.y += ch.lookHeight;
			this.lookPos.copy( look );
			cam.up.set( 0, 1, 0 );
			cam.lookAt( look );
			_e.set( shakePitch, shakeYaw, shakeRoll, 'YXZ' );
			cam.quaternion.multiply( _q.setFromEuler( _e ) );

		} else {

			const cfg = this.mode === 'tcam' ? C.tcam : C.cockpit;
			const o = cfg.offset;
			// 座艙：頭部慣性（加速度的反方向位移）
			if ( this.mode === 'cockpit' ) {

				const hi = cfg.headInertia;
				const target = _v.set( - v.gLat * hi, - Math.max( - 2, Math.min( 2, v.gVert - 1 ) ) * hi * 0.6, - v.gLong * hi );
				if ( this.cut ) this.headOffset.copy( target );
				else this.headOffset.lerp( target, 1 - Math.exp( - dt * 10 ) );

			} else {

				this.headOffset.set( 0, 0, 0 );

			}

			const lx = o[ 0 ] + this.headOffset.x, ly = o[ 1 ] + this.headOffset.y, lz = o[ 2 ] + this.headOffset.z;
			cam.position.copy( carPos ).addScaledVector( ex, lx ).addScaledVector( ey, ly ).addScaledVector( ez, lz );
			// 姿態：車體姿態（相機 -Z 朝車頭）→ 部分鎖定地平線
			_q.copy( carQ ).multiply( _flip );
			if ( this.mode === 'cockpit' && cfg.horizonLock > 0 ) {

				const yaw = Math.atan2( ez.x, ez.z );
				_q2.setFromAxisAngle( _v.set( 0, 1, 0 ), yaw ).multiply( _flip );
				_q.slerp( _q2, cfg.horizonLock );

			}

			_q2.setFromAxisAngle( _X, cfg.pitchDeg * Math.PI / 180 );
			_q.multiply( _q2 );
			_e.set( shakePitch, shakeYaw, shakeRoll, 'YXZ' );
			_q.multiply( _q2.setFromEuler( _e ) );
			cam.quaternion.copy( _q );
			// 位置震動（相機局部座標）
			cam.position.add( shakePos.applyQuaternion( _q ).multiplyScalar( this.mode === 'cockpit' ? 0.5 : 1 ) );

		}

		cam.updateMatrixWorld();
		if ( this.cut ) {

			this.cut = false;
			if ( this.onCut ) this.onCut();

		}


	}

}
