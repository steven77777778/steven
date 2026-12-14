// =============================================================================
//  Vehicle.js — 開輪方程式賽車剛體動力學
//  • 固定 120 Hz × 子步（預設 4 → 480 Hz），與渲染分離；渲染端以前後兩態插值
//  • 四輪射線懸吊：彈簧（含預載）、遞減式阻尼、防傾桿、緩衝塊
//  • 輪胎：簡化 Pacejka 組合滑移；每輪計算滑移率與滑移角
//  • 輪速以隱式積分（含輪胎剛性），煞車鎖死處理、限滑差速器、反射引擎慣量
//  • 空力：阻力與下壓力 ∝ v²，下壓力前/後 40/60，離地高度敏感
//  • 重量轉移由接地點受力與懸吊自然產生，轉向不足 / 過度皆為物理結果
//  • 護欄與車體-地面碰撞以衝量處理
//  車體座標：+Z 前、+Y 上、+X 左；重心為原點
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, lerp, DEG } from '../core/MathUtil.js';
import { TireModel } from './Tire.js';
import { Powertrain } from './Powertrain.js';
import { SURFACE, RUNOFF_TYPE } from '../track/Track.js';

const TO_RPM = 60 / ( 2 * Math.PI );
const SURFACE_KEYS = [ 'asphalt', 'kerb', 'runoff', 'grass', 'gravel' ];

// 車體外形（用於護欄碰撞，xz）
const OUTLINE_POINTS = [
	[ 0, 0, 3.02 ], [ 0.98, 0, 2.88 ], [ - 0.98, 0, 2.88 ],
	[ 0.97, 0, 2.30 ], [ - 0.97, 0, 2.30 ], [ 0.97, 0, 1.62 ], [ - 0.97, 0, 1.62 ],
	[ 0.82, 0, 0.20 ], [ - 0.82, 0, 0.20 ], [ 0.82, 0, - 0.70 ], [ - 0.82, 0, - 0.70 ],
	[ 0.99, 0, - 1.28 ], [ - 0.99, 0, - 1.28 ], [ 0.99, 0, - 2.00 ], [ - 0.99, 0, - 2.00 ],
	[ 0.52, 0, - 2.52 ], [ - 0.52, 0, - 2.52 ]
];

// 車體-地面接觸點（底板、鼻翼、尾翼、頂部，用於觸底與翻車）
const HULL_POINTS = [
	[ 0, - 0.262, 1.40 ], [ 0, - 0.262, 0.20 ], [ 0, - 0.262, - 1.30 ],
	[ 0.62, - 0.252, 0.40 ], [ - 0.62, - 0.252, 0.40 ], [ 0.62, - 0.252, - 1.00 ], [ - 0.62, - 0.252, - 1.00 ],
	[ 0, - 0.17, 3.00 ], [ 0.95, - 0.22, 2.85 ], [ - 0.95, - 0.22, 2.85 ],
	[ 0.50, - 0.20, - 2.45 ], [ - 0.50, - 0.20, - 2.45 ],
	[ 0.50, 0.62, - 2.35 ], [ - 0.50, 0.62, - 2.35 ],
	[ 0, 0.74, - 0.35 ], [ 0, 0.62, 0.45 ], [ 0.75, 0.26, - 0.40 ], [ - 0.75, 0.26, - 0.40 ],
	[ 0.80, 0.42, 1.96 ], [ - 0.80, 0.42, 1.96 ], [ 0.78, 0.43, - 1.64 ], [ - 0.78, 0.43, - 1.64 ]
];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _r = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _tireOut = { fx: 0, fy: 0, mu: 0, rho: 0 };
const _tireOut2 = { fx: 0, fy: 0, mu: 0, rho: 0 };

class Wheel {

	constructor( index, front, left, V ) {

		const S = front ? V.suspension.front : V.suspension.rear;
		const W = front ? V.wheels.front : V.wheels.rear;
		const a = V.wheelbase * ( 1 - V.frontWeight );
		const b = V.wheelbase * V.frontWeight;
		this.index = index;
		this.front = front;
		this.left = left;
		this.name = ( front ? 'F' : 'R' ) + ( left ? 'L' : 'R' );
		this.x = ( left ? 1 : - 1 ) * ( front ? V.trackFront : V.trackRear ) / 2;
		this.z = front ? a : - b;
		this.radius = W.radius;
		this.width = W.width;
		this.inertia = W.inertia;
		this.k = S.springRate;
		this.cBump = S.bumpDamping;
		this.cRebound = S.reboundDamping;
		this.antiRoll = S.antiRoll;
		this.Lstatic = S.travelBump;
		this.Lmax = S.travelBump + S.travelDroop;
		this.yA = W.radius - V.cgHeight + this.Lstatic;
		const staticLoad = V.mass * CONFIG.physics.gravity * ( front ? V.frontWeight : 1 - V.frontWeight ) / 2;
		this.staticLoad = staticLoad;
		this.Lfree = this.Lstatic + staticLoad / this.k;
		// 狀態
		this.L = this.Lstatic;
		this.Lprev = this.Lstatic;
		this.Lrate = 0;
		this.contact = false;
		this.wasContact = false;
		this.omega = 0;
		this.spin = 0;
		this.steer = 0;
		this.Fz = 0;
		this.fx = 0;
		this.fy = 0;
		this.kappa = 0;
		this.alpha = 0;
		this.rho = 0;
		this.surface = SURFACE.ASPHALT;
		this.grip = 1;
		this.rolling = 0;
		this.kerb = 0;
		this.trackT = 0;
		this.trackF = 0;
		this.hint = - 1;
		this.ndotu = 1;
		this.absCut = 0;
		this.vx = 0;
		this.vy = 0;
		this.slideSpeed = 0;
		// 世界向量（每子步重算）
		this.A = new THREE.Vector3();
		this.n = new THREE.Vector3( 0, 1, 0 );
		this.fwd = new THREE.Vector3();
		this.lat = new THREE.Vector3();
		this.C = new THREE.Vector3();
		this.groundH = 0;
		// 子步中間值
		this.driveTorque = 0;
		this.brakeTorque = 0;
		this.D = 1;
		this.omegaFree = 0;
		this.denomX = 1;

	}

	// 視覺用：輪心在車體座標的 y
	get centerY() {

		return this.yA - clamp( this.L, - 0.01, this.Lmax );

	}

}

export class Vehicle {

	constructor( track, config = CONFIG ) {

		this.track = track;
		this.cfg = config;
		this.V = config.vehicle;
		this.Ph = config.physics;
		this.assists = config.assists;
		const V = this.V;
		this.mass = V.mass;
		this.invMass = 1 / V.mass;
		this.Ib = new THREE.Vector3( V.inertia.pitch, V.inertia.yaw, V.inertia.roll );
		this.tire = new TireModel( V.tire );
		this.powertrain = new Powertrain( V );
		this.surfaceGrip = SURFACE_KEYS.map( ( k ) => V.surfaces[ k ].grip );
		this.surfaceRolling = SURFACE_KEYS.map( ( k ) => V.surfaces[ k ].rolling );

		this.position = new THREE.Vector3();
		this.velocity = new THREE.Vector3();
		this.quaternion = new THREE.Quaternion();
		this.angularVelocity = new THREE.Vector3();
		this.prevPosition = new THREE.Vector3();
		this.prevQuaternion = new THREE.Quaternion();
		this.prevVelocity = new THREE.Vector3();
		this.ex = new THREE.Vector3( 1, 0, 0 ); // 左
		this.ey = new THREE.Vector3( 0, 1, 0 ); // 上
		this.ez = new THREE.Vector3( 0, 0, 1 ); // 前
		this.force = new THREE.Vector3();
		this.torque = new THREE.Vector3();

		this.wheels = [
			new Wheel( 0, true, true, V ), new Wheel( 1, true, false, V ),
			new Wheel( 2, false, true, V ), new Wheel( 3, false, false, V )
		];

		// 控制與輔助
		this.controls = { throttle: 0, brake: 0, steer: 0 };
		this.steerAngle = 0;
		this.steerInput = 0;
		this.tcCut = 0;
		this.tcActive = false;
		this.absActive = false;
		this.effectiveThrottle = 0;

		// 遙測
		this.speed = 0;
		this.speedKmh = 0;
		this.forwardSpeed = 0;
		this.gLat = 0;
		this.gLong = 0;
		this.gVert = 0;
		this.downforce = 0;
		this.drag = 0;
		this.aeroFactor = 1;
		this.rideHeightFront = V.aero.referenceRideHeight;
		this.rideHeightRear = V.aero.referenceRideHeight;
		this.kerbIntensity = 0;
		this.roughness = 0;
		this.slideIntensity = 0;
		this.impact = 0;
		this.impactEvent = 0;
		this.scrape = 0;
		this.offTrack = false;
		this.trackF = 0;
		this.trackT = 0;
		this.trackHint = - 1;
		this.surfaceUnder = SURFACE.ASPHALT;
		this.flippedTime = 0;
		this.stuckTime = 0;
		this.resetCount = 0;
		this.time = 0;
		this.cameraCut = false;

		this.reset( null );

	}

	// -------------------------------------------------------------------------
	// 重置：放在賽道上（預設起跑位置；否則最近的賽道點）
	// -------------------------------------------------------------------------
	reset( f = null, lateral = null ) {

		const track = this.track;
		let ff, tt;
		if ( f === null ) {

			const st = track.startTransform();
			ff = st.f;
			tt = - 2.0;

		} else {

			ff = f;
			tt = lateral === null ? 0 : lateral;

		}

		const hw = track.halfWidth - 2.2;
		tt = clamp( tt, - hw, hw );
		const pos = _v1, tan = _v2, left = _v3;
		track.frameAt( ff, tt, pos, tan, left );
		// 以賽道表面法線建立姿態
		const g = track.groundQuery( pos.x, pos.z, Math.floor( ff ) );
		const up = _v4.copy( g.normal );
		const fwd = tan.clone().sub( up.clone().multiplyScalar( tan.dot( up ) ) ).normalize();
		const lft = new THREE.Vector3().crossVectors( up, fwd ).normalize();
		_m4.makeBasis( lft, up, fwd );
		this.quaternion.setFromRotationMatrix( _m4 );
		this.position.copy( pos ).addScaledVector( up, this.V.cgHeight + 0.012 );
		this.velocity.set( 0, 0, 0 );
		this.angularVelocity.set( 0, 0, 0 );
		this.prevPosition.copy( this.position );
		this.prevQuaternion.copy( this.quaternion );
		this.prevVelocity.set( 0, 0, 0 );
		for ( const w of this.wheels ) {

			w.L = w.Lstatic; w.Lprev = w.Lstatic; w.Lrate = 0;
			w.omega = 0; w.contact = false; w.wasContact = false; w.hint = Math.floor( ff );
			w.Fz = w.staticLoad; w.fx = 0; w.fy = 0; w.absCut = 0;

		}

		this.powertrain.gear = 1;
		this.powertrain.rpm = this.V.engine.idleRpm;
		this.powertrain.shiftTimer = 0;
		this.tcCut = 0;
		this.trackHint = Math.floor( ff );
		this.trackF = ff;
		this.trackT = tt;
		this.flippedTime = 0;
		this.stuckTime = 0;
		this.resetCount ++;
		this.cameraCut = true;
		this._updateBasis();

	}

	resetToTrack() {

		const q = this.track.project( this.position.x, this.position.z, this.trackHint );
		const f = q.f, t = q.t;
		this.reset( f, clamp( t, - 3, 3 ) );

	}

	shiftUp() {

		return this.powertrain.shiftUp();

	}

	shiftDown() {

		const rearOmega = ( this.wheels[ 2 ].omega + this.wheels[ 3 ].omega ) / 2;
		return this.powertrain.shiftDown( rearOmega, this.forwardSpeed );

	}

	_updateBasis() {

		_m4.makeRotationFromQuaternion( this.quaternion );
		this.ex.setFromMatrixColumn( _m4, 0 );
		this.ey.setFromMatrixColumn( _m4, 1 );
		this.ez.setFromMatrixColumn( _m4, 2 );

	}

	localToWorld( lx, ly, lz, out ) {

		return out.copy( this.position ).addScaledVector( this.ex, lx ).addScaledVector( this.ey, ly ).addScaledVector( this.ez, lz );

	}

	// I⁻¹（世界座標）· v
	_invInertiaWorld( v, out ) {

		const lx = v.dot( this.ex ) / this.Ib.x;
		const ly = v.dot( this.ey ) / this.Ib.y;
		const lz = v.dot( this.ez ) / this.Ib.z;
		return out.set( 0, 0, 0 ).addScaledVector( this.ex, lx ).addScaledVector( this.ey, ly ).addScaledVector( this.ez, lz );

	}

	_addForceAt( F, P ) {

		this.force.add( F );
		_r.subVectors( P, this.position );
		this.torque.x += _r.y * F.z - _r.z * F.y;
		this.torque.y += _r.z * F.x - _r.x * F.z;
		this.torque.z += _r.x * F.y - _r.y * F.x;

	}

	_pointVelocity( P, out ) {

		_r.subVectors( P, this.position );
		const w = this.angularVelocity;
		return out.set(
			this.velocity.x + w.y * _r.z - w.z * _r.y,
			this.velocity.y + w.z * _r.x - w.x * _r.z,
			this.velocity.z + w.x * _r.y - w.y * _r.x
		);

	}

	// -------------------------------------------------------------------------
	// 每個固定步（1/120 s）
	// -------------------------------------------------------------------------
	step( dt, controls ) {

		this.prevPosition.copy( this.position );
		this.prevQuaternion.copy( this.quaternion );
		this.prevVelocity.copy( this.velocity );
		this.cameraCut = false;
		this.time += dt;

		const V = this.V;
		this.controls.throttle = clamp( controls.throttle, 0, 1 );
		this.controls.brake = clamp( controls.brake, 0, 1 );
		this.steerInput = clamp( controls.steer, - 1, 1 );
		// 轉向機（齒條速度限制）
		const targetSteer = - this.steerInput * V.steering.maxLockDeg * DEG;
		const maxRate = 2.4 * dt;
		this.steerAngle += clamp( targetSteer - this.steerAngle, - maxRate, maxRate );
		this._applyAckermann();

		// 自動換檔
		this._autoShift();

		const n = this.Ph.substeps;
		const h = dt / n;
		this.impactEvent = 0;
		for ( let i = 0; i < n; i ++ ) this._substep( h );

		this._collide( dt );
		this._postStep( dt );

	}

	_applyAckermann() {

		const V = this.V;
		const d = this.steerAngle;
		const fl = this.wheels[ 0 ], fr = this.wheels[ 1 ];
		if ( Math.abs( d ) < 1e-5 ) {

			fl.steer = 0; fr.steer = 0;
			return;

		}

		const L = V.wheelbase, T = V.trackFront;
		const R = L / Math.tan( Math.abs( d ) );
		const inner = Math.atan( L / Math.max( 0.5, R - T / 2 ) );
		const outer = Math.atan( L / ( R + T / 2 ) );
		const k = V.steering.ackermann;
		const sgn = Math.sign( d );
		const ad = Math.abs( d );
		// d > 0 → 左轉：左輪為內側
		const leftA = lerp( ad, d > 0 ? inner : outer, k ) * sgn;
		const rightA = lerp( ad, d > 0 ? outer : inner, k ) * sgn;
		fl.steer = leftA;
		fr.steer = rightA;

	}

	_autoShift() {

		const pt = this.powertrain;
		const gb = this.V.gearbox;
		if ( ! this.assists.autoShift ) return;
		if ( pt.shiftTimer > 0 ) return;
		if ( pt.gear <= 0 ) {

			if ( this.controls.throttle > 0.1 && this.forwardSpeed > - 0.5 && pt.gear === 0 ) pt.gear = 1;
			return;

		}

		const rearOmega = ( this.wheels[ 2 ].omega + this.wheels[ 3 ].omega ) / 2;
		const wheelsSlipping = Math.max( this.wheels[ 2 ].kappa, this.wheels[ 3 ].kappa ) > 0.25;
		if ( pt.rpm > gb.autoUpRpm && pt.gear < pt.gearCount && ! wheelsSlipping && pt.engaged ) {

			pt.shiftUp();

		} else if ( pt.gear > 1 ) {

			const rpmLower = Math.abs( rearOmega * pt.ratio( pt.gear - 1 ) ) * TO_RPM;
			if ( pt.rpm < gb.autoDownRpm && rpmLower < gb.autoUpRpm - 600 ) pt.shiftDown( rearOmega, this.forwardSpeed );

		}

	}

	// -------------------------------------------------------------------------
	// 子步
	// -------------------------------------------------------------------------
	_substep( h ) {

		const V = this.V;
		const track = this.track;
		const p = this.position;
		this._updateBasis();
		const ex = this.ex, ey = this.ey, ez = this.ez;
		this.force.set( 0, - this.mass * this.Ph.gravity, 0 );
		this.torque.set( 0, 0, 0 );

		// ---- 1. 懸吊射線 ----
		for ( const w of this.wheels ) {

			w.A.copy( p ).addScaledVector( ex, w.x ).addScaledVector( ey, w.yA ).addScaledVector( ez, w.z );
			const g = track.groundQuery( w.A.x, w.A.z, w.hint );
			w.hint = g.index;
			w.n.copy( g.normal );
			w.groundH = g.height;
			const ndotu = w.n.dot( ey );
			w.ndotu = ndotu;
			w.wasContact = w.contact;
			w.Lprev = w.L;
			const L = ndotu > 0.25 ? ( ( w.A.y - g.height ) * w.n.y - w.radius ) / ndotu : Infinity;
			if ( L < w.Lmax ) {

				w.contact = true;
				w.L = L;
				w.surface = g.surface;
				w.kerb = g.kerb;
				w.trackT = g.t;
				w.trackF = g.f;
				w.grip = this.surfaceGrip[ g.surface ];
				w.rolling = this.surfaceRolling[ g.surface ];

			} else {

				w.contact = false;
				w.L = w.Lmax;
				w.kerb = 0;
				w.trackT = g.t;
				w.trackF = g.f;

			}

		}

		// ---- 2. 彈簧、阻尼、防傾桿 → 垂直負載 ----
		const bumpStop = V.suspension.bumpStopRate;
		for ( let axle = 0; axle < 2; axle ++ ) {

			const wl = this.wheels[ axle * 2 ], wr = this.wheels[ axle * 2 + 1 ];
			const arb = wl.antiRoll * ( clamp( wr.L, 0, wr.Lmax ) - clamp( wl.L, 0, wl.Lmax ) );
			for ( const w of [ wl, wr ] ) {

				if ( ! w.contact ) {

					w.Fz = 0;
					w.Lrate = 0;
					continue;

				}

				let rate;
				if ( w.wasContact ) {

					rate = ( w.L - w.Lprev ) / h;

				} else {

					this._pointVelocity( w.A, _v1 );
					rate = _v1.dot( w.n ) / w.ndotu;

				}

				rate = clamp( rate, - 4, 4 );
				w.Lrate = rate;
				let Fs = w.k * ( w.Lfree - w.L );
				if ( w.L < 0 ) Fs += bumpStop * ( - w.L );
				const c = rate < 0 ? w.cBump : w.cRebound;
				const av = Math.abs( rate ), knee = 0.12;
				const Fd = - Math.sign( rate ) * c * ( av < knee ? av : knee + ( av - knee ) * 0.35 );
				const Farb = w === wl ? arb : - arb;
				w.Fz = clamp( Fs + Fd + Farb, 0, V.tire.maxLoad * 2 );

			}

		}

		// ---- 3. 空力 ----
		this._aero();

		// ---- 4. 輪胎接觸座標與滑移 ----
		const T = V.tire;
		for ( const w of this.wheels ) {

			// 輪胎指向（轉向繞車體 Y）
			const s = Math.sin( w.steer ), c = Math.cos( w.steer );
			_v1.set( 0, 0, 0 ).addScaledVector( ex, s ).addScaledVector( ez, c );
			w.fwd.copy( _v1 ).addScaledVector( w.n, - _v1.dot( w.n ) ).normalize();
			w.lat.crossVectors( w.n, w.fwd );
			w.C.copy( w.A ).addScaledVector( ey, - w.L ).addScaledVector( w.n, - w.radius );
			this._pointVelocity( w.C, _v2 );
			w.vx = _v2.dot( w.fwd );
			w.vy = _v2.dot( w.lat );
			w.denomX = Math.max( Math.abs( w.vx ), T.minLongSpeed );
			w.alpha = Math.atan2( w.vy, Math.max( Math.abs( w.vx ), T.minLatSpeed ) );

		}

		// ---- 5. 動力系統、煞車、差速器、輪速隱式積分 ----
		this._wheelDynamics( h );

		// ---- 6. 施加接地力 ----
		let kerbSum = 0, slide = 0;
		for ( const w of this.wheels ) {

			if ( ! w.contact || w.Fz <= 0 ) {

				w.fx = 0; w.fy = 0; w.rho = 0;
				continue;

			}

			_v3.copy( w.n ).multiplyScalar( w.Fz ).addScaledVector( w.fwd, w.fx ).addScaledVector( w.lat, w.fy );
			this._addForceAt( _v3, w.C );
			if ( w.kerb ) kerbSum += 1;
			if ( w.rho > 1 ) slide += Math.min( 1, ( w.rho - 1 ) * 0.6 ) * Math.min( 1, w.Fz / 3000 );

		}

		this._kerbAcc = ( this._kerbAcc || 0 ) + kerbSum;
		this._slideAcc = ( this._slideAcc || 0 ) + slide;

		// ---- 7. 剛體積分（半隱式歐拉）----
		this._integrate( h );

	}

	_aero() {

		const V = this.V, A = V.aero;
		const rho = this.Ph.airDensity;
		const v = this.velocity;
		const vf = v.dot( this.ez );
		const v2 = v.lengthSq();
		// 離地高度（以前/後懸吊行程推估）
		const fl = this.wheels[ 0 ], fr = this.wheels[ 1 ], rl = this.wheels[ 2 ], rr = this.wheels[ 3 ];
		const rhF = A.referenceRideHeight + ( ( fl.L + fr.L ) / 2 - fl.Lstatic );
		const rhR = A.referenceRideHeight + ( ( rl.L + rr.L ) / 2 - rl.Lstatic );
		this.rideHeightFront = rhF;
		this.rideHeightRear = rhR;
		const lift = Math.max( 0, rhF - A.referenceRideHeight );
		const low = Math.max( 0, A.referenceRideHeight - rhF );
		const factor = clamp( 1 - A.rideHeightSensitivity * lift / ( A.referenceRideHeight * 2 ) + Math.min( 0.06, A.rideHeightSensitivity * low * 1.5 ), 0.35, 1.06 );
		this.aeroFactor = factor;
		// 前端抬高 → 平衡往後移
		const balanceShift = clamp( ( rhR - rhF ) * 1.2, - 0.04, 0.04 );
		const frontShare = clamp( A.frontShare + balanceShift, 0.3, 0.5 );
		const df = 0.5 * rho * A.liftArea * vf * vf * factor;
		this.downforce = df;
		const ey = this.ey, ez = this.ez, p = this.position;
		// 下壓力：前軸 40%、後軸 60%（沿車體 -Y）
		const a = this.wheels[ 0 ].z, b = this.wheels[ 2 ].z;
		_v1.copy( ey ).multiplyScalar( - df * frontShare );
		_v2.copy( p ).addScaledVector( ez, a );
		this._addForceAt( _v1, _v2 );
		_v1.copy( ey ).multiplyScalar( - df * ( 1 - frontShare ) );
		_v2.copy( p ).addScaledVector( ez, b );
		this._addForceAt( _v1, _v2 );
		// 阻力：沿速度反方向，作用點高於重心 → 抬頭力矩
		const speed = Math.sqrt( v2 );
		const drag = 0.5 * rho * A.dragArea * v2;
		this.drag = drag;
		if ( speed > 0.01 ) {

			_v1.copy( v ).multiplyScalar( - drag / speed );
			_v2.copy( p ).addScaledVector( ey, A.dragHeight );
			this._addForceAt( _v1, _v2 );

		}

	}

	_wheelDynamics( h ) {

		const V = this.V, T = V.tire;
		const A = this.assists;
		const pt = this.powertrain;
		const wheels = this.wheels;
		const rl = wheels[ 2 ], rr = wheels[ 3 ];

		// 循跡控制（後輪最大正滑移）
		let throttle = this.controls.throttle;
		if ( A.tractionControl ) {

			const k = Math.max( rl.contact ? rl.kappa : 0, rr.contact ? rr.kappa : 0 );
			const err = k - A.tcTargetSlip;
			if ( err > 0 && throttle > 0.05 ) this.tcCut += h * 25 * err / A.tcTargetSlip;
			else this.tcCut -= h * 3.5;
			this.tcCut = clamp( this.tcCut, 0, 0.92 );
			throttle *= 1 - this.tcCut;

		} else {

			this.tcCut = 0;

		}

		this.tcActive = this.tcCut > 0.02;
		this.effectiveThrottle = throttle;

		// 動力
		const rearOmega = ( rl.omega + rr.omega ) / 2;
		const drive = this._driveOut || ( this._driveOut = { torque: 0, inertia: 0, engaged: false, throttle: 0 } );
		pt.update( h, throttle, rearOmega, drive );
		const Tdrive = drive.torque;
		const Ireflect = drive.inertia / 2;

		// 煞車
		const B = V.brakes;
		const pedal = Math.pow( this.controls.brake, B.pedalGamma );
		const Tbrake = pedal * B.maxTorque;
		let absAny = false;
		for ( const w of wheels ) {

			const share = w.front ? B.bias / 2 : ( 1 - B.bias ) / 2;
			let tb = Tbrake * share;
			if ( A.abs && Math.abs( w.vx ) > 2 && w.contact ) {

				const err = - w.kappa - A.absTargetSlip;
				if ( err > 0 && tb > 0 ) w.absCut += h * 30 * err / A.absTargetSlip;
				else w.absCut -= h * 6;
				w.absCut = clamp( w.absCut, 0, 0.9 );
				tb *= 1 - w.absCut;
				if ( w.absCut > 0.02 ) absAny = true;

			} else {

				w.absCut = 0;

			}

			// 滾動阻力（同樣以「不反轉」的摩擦扭力處理）
			const rr0 = ( T.rollingResistance + w.rolling ) * w.Fz * w.radius;
			w.brakeTorque = tb + ( w.contact ? rr0 : 0 ) + 0.4;
			w.driveTorque = 0;

		}

		this.absActive = absAny;
		rl.driveTorque = Tdrive / 2;
		rr.driveTorque = Tdrive / 2;

		// 每輪：輪胎力與其對 ω 的剛性 → 隱式分母
		for ( const w of wheels ) {

			const I = w.inertia + ( w.front ? 0 : Ireflect );
			if ( w.contact && w.Fz > 0 ) {

				const tanA = w.vy / Math.max( Math.abs( w.vx ), T.minLatSpeed );
				w.kappa = ( w.omega * w.radius - w.vx ) / w.denomX;
				this.tire.compute( w.Fz, w.kappa, tanA, w.grip, _tireOut );
				const eps = 0.004;
				this.tire.compute( w.Fz, w.kappa + eps, tanA, w.grip, _tireOut2 );
				const dFdk = ( _tireOut2.fx - _tireOut.fx ) / eps;
				const secant = Math.abs( w.kappa ) > 1e-4 ? _tireOut.fx / w.kappa : dFdk;
				const kEff = Math.max( dFdk, secant, 0 );
				const dFdw = kEff * w.radius / w.denomX;
				w.D = I + h * w.radius * dFdw;
				w.omegaFree = w.omega + h * ( w.driveTorque - _tireOut.fx * w.radius ) / w.D;

			} else {

				w.D = I;
				w.omegaFree = w.omega + h * w.driveTorque / w.D;

			}

		}

		// 限滑差速器（後軸）：鎖定扭力轉移，不超過使兩輪同速所需
		const D = V.differential;
		const lockCap = D.preload + ( Tdrive >= 0 ? D.powerLock : D.coastLock ) * Math.abs( Tdrive ) + D.viscous * Math.abs( rl.omegaFree - rr.omegaFree );
		const Teq = ( rl.omegaFree - rr.omegaFree ) / ( h * ( 1 / rl.D + 1 / rr.D ) );
		const Tlsd = clamp( Teq, - lockCap, lockCap );
		rl.omegaFree -= h * Tlsd / rl.D;
		rr.omegaFree += h * Tlsd / rr.D;

		// 煞車（含鎖死）與最終輪胎力
		for ( const w of wheels ) {

			const db = h * w.brakeTorque / w.D;
			if ( Math.abs( w.omegaFree ) <= db ) w.omega = 0;
			else w.omega = w.omegaFree - Math.sign( w.omegaFree ) * db;
			w.spin += w.omega * h;
			if ( w.spin > 1000 ) w.spin -= 2 * Math.PI * 159;
			if ( w.spin < - 1000 ) w.spin += 2 * Math.PI * 159;
			if ( w.contact && w.Fz > 0 ) {

				const tanA = w.vy / Math.max( Math.abs( w.vx ), T.minLatSpeed );
				w.kappa = ( w.omega * w.radius - w.vx ) / w.denomX;
				this.tire.compute( w.Fz, w.kappa, tanA, w.grip, _tireOut );
				w.fx = _tireOut.fx;
				w.fy = _tireOut.fy;
				w.rho = _tireOut.rho;
				w.slideSpeed = Math.hypot( w.omega * w.radius - w.vx, w.vy );

			} else {

				w.kappa = 0;
				w.fx = 0; w.fy = 0; w.rho = 0;
				w.slideSpeed = 0;

			}

		}

	}

	_integrate( h ) {

		const m = this.mass;
		this.velocity.addScaledVector( this.force, h / m );
		// 角速度（車體座標下含陀螺項）
		const ex = this.ex, ey = this.ey, ez = this.ez, w = this.angularVelocity, Ib = this.Ib;
		let wx = w.dot( ex ), wy = w.dot( ey ), wz = w.dot( ez );
		const tx = this.torque.dot( ex ), ty = this.torque.dot( ey ), tz = this.torque.dot( ez );
		const Lx = Ib.x * wx, Ly = Ib.y * wy, Lz = Ib.z * wz;
		const gx = wy * Lz - wz * Ly, gy = wz * Lx - wx * Lz, gz = wx * Ly - wy * Lx;
		wx += h * ( tx - gx ) / Ib.x;
		wy += h * ( ty - gy ) / Ib.y;
		wz += h * ( tz - gz ) / Ib.z;
		w.set( 0, 0, 0 ).addScaledVector( ex, wx ).addScaledVector( ey, wy ).addScaledVector( ez, wz );
		this.position.addScaledVector( this.velocity, h );
		// 四元數：dq = ½ ω ⊗ q
		const q = this.quaternion;
		const ax = w.x * h * 0.5, ay = w.y * h * 0.5, az = w.z * h * 0.5;
		const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
		q.set(
			qx + ax * qw + ay * qz - az * qy,
			qy - ax * qz + ay * qw + az * qx,
			qz + ax * qy - ay * qx + az * qw,
			qw - ax * qx - ay * qy - az * qz
		).normalize();

	}

	// -------------------------------------------------------------------------
	// 碰撞：衝量法（護欄 + 車體觸地）
	// -------------------------------------------------------------------------
	_contactImpulse( P, n, pen, restitution, friction, posFactor ) {

		_r.subVectors( P, this.position );
		this._pointVelocity( P, _v1 );
		const vn = _v1.dot( n );
		// 位置修正
		if ( pen > 0 ) this.position.addScaledVector( n, pen * posFactor );
		if ( vn >= 0 ) return 0;
		// 有效質量
		_v2.crossVectors( _r, n );
		this._invInertiaWorld( _v2, _v3 );
		_v4.crossVectors( _v3, _r );
		const kn = this.invMass + _v4.dot( n );
		const e = vn < - 1.0 ? restitution : 0;
		const j = - ( 1 + e ) * vn / kn;
		this._applyImpulse( n, j, _r );
		// 摩擦
		this._pointVelocity( P, _v1 );
		_v1.addScaledVector( n, - _v1.dot( n ) );
		const vt = _v1.length();
		if ( vt > 1e-4 ) {

			const t = _v1.multiplyScalar( - 1 / vt );
			_v2.crossVectors( _r, t );
			this._invInertiaWorld( _v2, _v3 );
			_v4.crossVectors( _v3, _r );
			const kt = this.invMass + _v4.dot( t );
			const jt = Math.min( vt / kt, friction * j );
			this._applyImpulse( t.clone(), jt, _r );

		}

		return j;

	}

	_applyImpulse( dir, j, r ) {

		this.velocity.addScaledVector( dir, j * this.invMass );
		const c = _v2.crossVectors( r, dir ).multiplyScalar( j );
		this._invInertiaWorld( c, _v3 );
		this.angularVelocity.add( _v3 );

	}

	_collide( dt ) {

		const track = this.track;
		const C = this.V.collision;
		this._updateBasis();
		let impact = 0;

		// 護欄
		const P = new THREE.Vector3();
		const nrm = new THREE.Vector3();
		for ( let pass = 0; pass < 2; pass ++ ) {

			let deepest = 0, dp = null, dn = null;
			for ( const o of OUTLINE_POINTS ) {

				this.localToWorld( o[ 0 ], o[ 1 ], o[ 2 ], P );
				const q = track.project( P.x, P.z, this.trackHint );
				const f = q.f, t = q.t, side = q.side;
				const B = track.sideValue( track.barrierL, track.barrierR, side, f );
				const face = B - ( track.runoffType( side, f ) === RUNOFF_TYPE.GRAVEL ? 0.74 : 0.2 );
				const pen = Math.abs( t ) - face;
				if ( pen > deepest ) {

					deepest = pen;
					const i0 = Math.floor( f ) % track.N;
					nrm.set( - track.nx[ i0 ] * side, 0, - track.nz[ i0 ] * side ).normalize();
					dp = P.clone();
					dn = nrm.clone();

				}

			}

			if ( dp ) {

				// 讓接觸點高度落在車體高度（護欄高度內）
				const j = this._contactImpulse( dp, dn, deepest, C.restitution, C.friction, 1.0 );
				impact = Math.max( impact, j );

			} else break;

		}

		// 車體觸地
		const g0 = track.groundQuery( this.position.x, this.position.z, this.trackHint );
		const h0 = g0.height, n0x = g0.normal.x, n0y = g0.normal.y, n0z = g0.normal.z;
		const x0 = this.position.x, z0 = this.position.z;
		let scrape = 0;
		for ( const hp of HULL_POINTS ) {

			this.localToWorld( hp[ 0 ], hp[ 1 ], hp[ 2 ], P );
			const approxH = h0 - ( n0x * ( P.x - x0 ) + n0z * ( P.z - z0 ) ) / n0y;
			if ( P.y - approxH > 0.08 ) continue;
			const g = track.groundQuery( P.x, P.z, this.trackHint );
			const pen = ( g.height - P.y ) * g.normal.y;
			if ( pen > 0 ) {

				nrm.copy( g.normal );
				const j = this._contactImpulse( P, nrm, pen, 0.1, C.groundFriction, 0.6 );
				if ( hp[ 1 ] < - 0.2 ) scrape += Math.min( 1, j / 200 + pen * 20 );
				else impact = Math.max( impact, j * 0.5 );

			}

		}

		this.scrape = lerp( this.scrape, Math.min( 1, scrape ), 0.5 );
		this.impact = Math.max( impact, this.impact * Math.exp( - dt * 6 ) );
		if ( impact > 600 ) this.impactEvent = impact;

	}

	// -------------------------------------------------------------------------
	// 每步收尾：賽道位置、遙測、翻車與脫離自動重置
	// -------------------------------------------------------------------------
	_postStep( dt ) {

		const track = this.track;
		this._updateBasis();
		const q = track.project( this.position.x, this.position.z, this.trackHint );
		const qf = q.f, qt = q.t, qside = q.side;
		this.trackF = qf;
		this.trackT = qt;
		this.trackHint = q.i;
		const v = this.velocity;
		this.speed = v.length();
		this.speedKmh = this.speed * 3.6;
		this.forwardSpeed = v.dot( this.ez );

		// G 值（車體座標，濾波）
		_v1.subVectors( v, this.prevVelocity ).divideScalar( dt );
		_v1.y += this.Ph.gravity;
		const gl = _v1.dot( this.ex ) / this.Ph.gravity, gf = _v1.dot( this.ez ) / this.Ph.gravity, gv = _v1.dot( this.ey ) / this.Ph.gravity;
		const a = 1 - Math.exp( - dt * 12 );
		this.gLat = lerp( this.gLat, gl, a );
		this.gLong = lerp( this.gLong, gf, a );
		this.gVert = lerp( this.gVert, gv, a );

		// 路緣石 / 路面粗糙 / 打滑強度
		const n = this.Ph.substeps;
		const kerb = ( this._kerbAcc || 0 ) / ( n * 4 );
		const slide = ( this._slideAcc || 0 ) / ( n * 4 );
		this._kerbAcc = 0;
		this._slideAcc = 0;
		const speedF = clamp( this.speed / 40, 0, 1 );
		this.kerbIntensity = lerp( this.kerbIntensity, kerb * speedF * 2, 1 - Math.exp( - dt * 20 ) );
		let rough = 0;
		let offCount = 0;
		const edge = track.halfWidth + track.kerbWidth;
		const counts = [ 0, 0, 0, 0, 0 ];
		for ( const w of this.wheels ) {

			rough += Math.abs( w.Lrate );
			if ( Math.abs( w.trackT ) > edge ) offCount ++;
			if ( w.contact ) counts[ w.surface ] ++;

		}

		let best = 0;
		for ( let i = 1; i < 5; i ++ ) if ( counts[ i ] > counts[ best ] ) best = i;
		this.surfaceUnder = best;
		this.roughness = lerp( this.roughness, clamp( rough * 0.6, 0, 1 ), 1 - Math.exp( - dt * 15 ) );
		this.slideIntensity = lerp( this.slideIntensity, clamp( slide * 2.2, 0, 1 ) * clamp( this.speed / 8, 0, 1 ), 1 - Math.exp( - dt * 10 ) );
		this.offTrack = offCount === 4;

		// 翻車或卡住自動重置
		if ( this.ey.y < 0.15 ) this.flippedTime += dt; else this.flippedTime = 0;
		const anyContact = this.wheels.some( ( w ) => w.contact );
		if ( ! anyContact && this.speed < 1 ) this.stuckTime += dt; else this.stuckTime = 0;
		const ground = track.groundQuery( this.position.x, this.position.z, this.trackHint ).height;
		const fallen = this.position.y < ground - 3;
		const E = track.sideValue( track.extentL, track.extentR, qside, qf );
		const outside = Math.abs( qt ) > E + 8;
		if ( this.flippedTime > 1.6 || this.stuckTime > 2.5 || fallen || outside || ! isFinite( this.position.x ) ) this.resetToTrack();

	}

	// -------------------------------------------------------------------------
	// 渲染插值
	// -------------------------------------------------------------------------
	getInterpolated( alpha, outPos, outQuat ) {

		outPos.lerpVectors( this.prevPosition, this.position, alpha );
		outQuat.slerpQuaternions( this.prevQuaternion, this.quaternion, alpha );
		return outPos;

	}

	get rpm() {

		return this.powertrain.rpm;

	}

	get gear() {

		return this.powertrain.gear;

	}

	get gearLabel() {

		const g = this.powertrain.gear;
		return g === - 1 ? 'R' : ( g === 0 ? 'N' : String( g ) );

	}

	// 方向盤（駕駛視角順時針 = 右轉 = 繞 +Z 正向）
	get steeringWheelAngle() {

		return this.steerInput * this.V.steering.wheelRotationDeg * 0.5 * DEG;

	}

}
