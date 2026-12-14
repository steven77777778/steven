// =============================================================================
//  physics-test.mjs — 在 Node 中驗證車輛動力學（不需瀏覽器）
//    npm run test:physics
//  1) 平地測試場：靜置穩定性、0–100 / 0–200 km/h、極速、200→0 煞車距離、
//     定圓穩態橫向 G（低速 / 高速，可看出空力下壓力的效果）
//  2) 實際賽道：簡易自動駕駛跑一圈，檢查數值穩定性與圈速
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../src/config.js';
import { Track, SURFACE } from '../src/track/Track.js';
import { Vehicle } from '../src/vehicle/Vehicle.js';
import { formatLapTime, clamp } from '../src/core/MathUtil.js';

const DT = 1 / CONFIG.physics.hz;

// ---------------------------------------------------------------------------
// 無限平地（實作 Vehicle 需要的賽道介面）
// ---------------------------------------------------------------------------
class FlatTrack {

	constructor() {

		this.N = 4000;
		this.ds = 1;
		this.length = this.N;
		this.halfWidth = 1e5;
		this.kerbWidth = 1;
		this.cx = new Float64Array( this.N );
		this.cz = new Float64Array( this.N );
		this.nx = new Float32Array( this.N ).fill( 1 );
		this.nz = new Float32Array( this.N ).fill( 0 );
		for ( let i = 0; i < this.N; i ++ ) this.cz[ i ] = i;
		this.barrierL = new Float32Array( this.N ).fill( 1e6 );
		this.barrierR = new Float32Array( this.N ).fill( 1e6 );
		this.extentL = new Float32Array( this.N ).fill( 1e7 );
		this.extentR = new Float32Array( this.N ).fill( 1e7 );
		this._g = { height: 0, normal: new THREE.Vector3( 0, 1, 0 ), surface: SURFACE.ASPHALT, kerb: 0, f: 0, t: 0, side: 1, barrier: 1e6, index: 0 };
		this._q = { f: 0, i: 0, s: 0, t: 0, side: 1, dist: 0 };

	}

	project( x, z ) {

		const q = this._q;
		const f = ( ( z % this.N ) + this.N ) % this.N;
		q.f = f; q.i = Math.floor( f ); q.s = f; q.t = x; q.side = x >= 0 ? 1 : - 1; q.dist = Math.abs( x );
		return q;

	}

	groundQuery( x, z ) {

		const q = this.project( x, z );
		const g = this._g;
		g.height = 0; g.normal.set( 0, 1, 0 ); g.surface = SURFACE.ASPHALT; g.kerb = 0;
		g.f = q.f; g.t = q.t; g.side = q.side; g.index = q.i;
		return g;

	}

	sideValue( a ) {

		return a[ 0 ];

	}

	runoffType() {

		return 2;

	}

	frameAt( f, t, pos, tan, left ) {

		pos.set( t, 0, f );
		if ( tan ) tan.set( 0, 0, 1 );
		if ( left ) left.set( 1, 0, 0 );
		return pos;

	}

	startTransform() {

		return { f: 10, pos: new THREE.Vector3( 0, 0, 10 ), heading: 0 };

	}

}

function makeCar( track, assists = {} ) {

	Object.assign( CONFIG.assists, { autoShift: true, tractionControl: true, abs: false }, assists );
	const car = new Vehicle( track );
	return car;

}

function run( car, seconds, controlFn ) {

	const steps = Math.round( seconds / DT );
	for ( let i = 0; i < steps; i ++ ) {

		const c = controlFn( car, i * DT );
		if ( c === false ) return i * DT;
		car.step( DT, c );

	}

	return seconds;

}

const results = [];
function report( name, value, expect ) {

	results.push( { 測試: name, 結果: value, 參考: expect } );

}

// ---------------------------------------------------------------------------
// 1. 靜置
// ---------------------------------------------------------------------------
{

	const car = makeCar( new FlatTrack() );
	const y0 = car.position.y;
	run( car, 3, () => ( { throttle: 0, brake: 0, steer: 0 } ) );
	const loads = car.wheels.map( ( w ) => w.Fz.toFixed( 0 ) ).join(' / ');
	report( '靜置 3 s 後速度 (m/s)', car.speed.toFixed( 4 ), '≈ 0' );
	report( '靜置 重心高度變化 (mm)', ( ( car.position.y - y0 ) * 1000 ).toFixed( 1 ), '|Δ| < 15' );
	report( '靜置 輪荷 FL/FR/RL/RR (N)', loads, '≈ 1781 / 1781 / 2133 / 2133' );

}

// ---------------------------------------------------------------------------
// 2. 加速、極速
// ---------------------------------------------------------------------------
{

	const car = makeCar( new FlatTrack() );
	let t100 = null, t200 = null, t300 = null;
	let maxSpeed = 0;
	run( car, 40, ( c, t ) => {

		if ( t100 === null && c.speedKmh >= 100 ) t100 = t;
		if ( t200 === null && c.speedKmh >= 200 ) t200 = t;
		if ( t300 === null && c.speedKmh >= 300 ) t300 = t;
		maxSpeed = Math.max( maxSpeed, c.speedKmh );
		// 直線保持
		const steer = clamp( c.position.x * 0.08 + c.velocity.x * 0.05, - 0.2, 0.2 );
		return { throttle: 1, brake: 0, steer };

	} );
	report( '0–100 km/h (s)', t100?.toFixed( 2 ), '≈ 2.4–3.0' );
	report( '0–200 km/h (s)', t200?.toFixed( 2 ), '≈ 4.5–5.5' );
	report( '0–300 km/h (s)', t300?.toFixed( 2 ), '≈ 9–12' );
	report( '極速 (km/h)', maxSpeed.toFixed( 1 ), '≈ 330–350' );
	report( '極速時下壓力 (N)', car.downforce.toFixed( 0 ), '≈ 2–2.6 倍車重' );
	report( '極速時前/後離地 (mm)', `${( car.rideHeightFront * 1000 ).toFixed( 1 )} / ${( car.rideHeightRear * 1000 ).toFixed( 1 )}`, '> 0' );

	// 3. 煞車 300 → 0 與 200 → 0
	const brakeTest = ( fromKmh ) => {

		const car2 = makeCar( new FlatTrack(), { abs: true } );
		run( car2, 40, ( c ) => ( c.speedKmh >= fromKmh ? false : { throttle: 1, brake: 0, steer: clamp( c.position.x * 0.08 + c.velocity.x * 0.05, - 0.2, 0.2 ) } ) );
		const z0 = car2.position.z;
		let maxG = 0;
		const t = run( car2, 20, ( c ) => {

			maxG = Math.max( maxG, - c.gLong );
			return c.speed < 0.5 ? false : { throttle: 0, brake: 1, steer: clamp( c.position.x * 0.08 + c.velocity.x * 0.05, - 0.2, 0.2 ) };

		} );
		return { d: car2.position.z - z0, t, maxG };

	};

	const b2 = brakeTest( 200 ), b3 = brakeTest( 300 );
	report( '煞車 200→0 距離 (m)', b2.d.toFixed( 1 ), '≈ 55–75' );
	report( '煞車 300→0 距離 (m)', b3.d.toFixed( 1 ), '≈ 110–140' );
	report( '最大減速 (G)', b3.maxG.toFixed( 2 ), '≈ 4.5–5.5' );

}

// ---------------------------------------------------------------------------
// 4. 定圓（穩態轉向）：以 PI 控制油門維持速度，逐步加大方向盤直到失去穩定
// ---------------------------------------------------------------------------
function skidpad( targetKmh ) {

	const car = makeCar( new FlatTrack(), { tractionControl: true } );
	run( car, 30, ( c ) => ( c.speedKmh >= targetKmh ? false : { throttle: 1, brake: 0, steer: 0 } ) );
	let steer = 0, best = 0, bestSteer = 0, yawRate = 0, betaAtBest = 0;
	for ( let k = 0; k < 40; k ++ ) {

		steer = - 0.02 * ( k + 1 ); // 左轉
		let ok = true;
		let lat = 0;
		run( car, 1.2, ( c, t ) => {

			const err = targetKmh - c.speedKmh;
			const thr = clamp( 0.35 + err * 0.08, 0, 1 );
			const brk = clamp( - err * 0.05, 0, 1 );
			if ( t > 0.8 ) lat = c.gLat;
			return { throttle: thr, brake: brk, steer };

		} );
		yawRate = car.angularVelocity.y;
		const beta = Math.atan2( car.velocity.dot( car.ex ), car.velocity.dot( car.ez ) );
		if ( Math.abs( car.speedKmh - targetKmh ) > 12 || Math.abs( beta ) > 0.2 ) ok = false;
		if ( ok && lat > best ) {

			best = lat; bestSteer = steer; betaAtBest = beta;

		}

		if ( ! ok ) break;

	}

	return { g: best, steer: bestSteer, yawRate, beta: betaAtBest };

}

{

	const s1 = skidpad( 100 );
	const s2 = skidpad( 220 );
	report( '定圓最大橫向 G @100 km/h', s1.g.toFixed( 2 ), '≈ 1.8–2.4' );
	report( '定圓最大橫向 G @220 km/h', s2.g.toFixed( 2 ), '≈ 3.5–4.5（下壓力）' );

}

// ---------------------------------------------------------------------------
// 5. 實際賽道一圈（簡易自動駕駛：純追蹤 + 曲率限速）
// ---------------------------------------------------------------------------
{

	const t0 = performance.now();
	const track = new Track();
	const tBuild = performance.now() - t0;
	CONFIG.assists.autoShift = true;
	CONFIG.assists.tractionControl = true;
	CONFIG.assists.abs = true;
	const car = new Vehicle( track );
	const N = track.N, ds = track.ds;
	// 速度規劃：v ≤ sqrt(μ_eff · g / κ)，再做前向/後向加減速限制
	const vMax = new Float64Array( N );
	for ( let i = 0; i < N; i ++ ) {

		let kMax = 0;
		for ( let k = - 6; k <= 6; k ++ ) kMax = Math.max( kMax, Math.abs( track.kSmooth[ ( i + k + N ) % N ] ) );
		// 含下壓力的可用橫向加速度：a = μ·(g + c·v²)，取 75% 餘裕
		const c1 = 0.75 * 1.6 * 9.81, c2 = 0.75 * 1.6 * 0.00353;
		vMax[ i ] = kMax > c2 + 1e-4 ? Math.min( 95, Math.sqrt( c1 / ( kMax - c2 ) ) ) : 95;

	}

	for ( let pass = 0; pass < 3; pass ++ ) {

		for ( let j = 2 * N; j > 0; j -- ) {

			const i = j % N, n = ( j + 1 ) % N;
			vMax[ i ] = Math.min( vMax[ i ], Math.sqrt( vMax[ n ] * vMax[ n ] + 2 * ( 20 + 0.0025 * vMax[ n ] * vMax[ n ] ) * ds ) );

		}

		for ( let j = 0; j < 2 * N; j ++ ) {

			const i = j % N, p = ( j - 1 + N ) % N;
			vMax[ i ] = Math.min( vMax[ i ], Math.sqrt( vMax[ p ] * vMax[ p ] + 2 * 9 * ds ) );

		}

	}

	let lastF = car.trackF, lapTime = null, maxLat = 0, offs = 0, crossings = 0, lapClock = 0;
	const resets0 = car.resetCount;
	const tSim0 = performance.now();
	const total = run( car, 260, ( c ) => {

		// 純追蹤：前視點在中心線上 + 側滑角反打 + 橫擺阻尼
		const look = Math.max( 9, c.speed * 0.42 );
		const target = track.worldXZ( c.trackF + look / ds, 0, { x: 0, z: 0 } );
		const dx = target.x - c.position.x, dz = target.z - c.position.z;
		const lx = dx * c.ex.x + dz * c.ex.z, lz = dx * c.ez.x + dz * c.ez.z;
		const curvature = 2 * lx / Math.max( 1, lx * lx + lz * lz );
		const vlong = Math.max( 3, c.velocity.dot( c.ez ) );
		const beta = Math.atan2( c.velocity.dot( c.ex ), vlong );
		const yawRate = c.angularVelocity.dot( c.ey );
		let steerAngle = Math.atan( curvature * CONFIG.vehicle.wheelbase ) + 0.9 * beta - 0.06 * ( yawRate - vlong * curvature );
		const steer = clamp( - steerAngle / ( CONFIG.vehicle.steering.maxLockDeg * Math.PI / 180 ), - 1, 1 );
		const iAhead = Math.floor( c.trackF + Math.max( 4, c.speed * 0.25 ) / ds ) % N;
		const err = vMax[ iAhead ] - c.speed;
		let throttle = clamp( err * 0.4 + 0.2, 0, 1 );
		throttle = Math.min( throttle, clamp( 1.25 - Math.abs( c.gLat ) / 2.6 - Math.abs( beta ) * 6, 0.1, 1 ) );
		const brake = clamp( - err * 0.25, 0, 1 );
		maxLat = Math.max( maxLat, Math.abs( c.gLat ) );
		if ( c.offTrack ) offs ++;
		lapClock += DT;
		// 起終點線 = f 由 N 附近跳回 0
		if ( lastF > N * 0.9 && c.trackF < N * 0.1 ) {

			crossings ++;
			if ( crossings === 2 ) {

				lapTime = lapClock;
				return false;

			}

			lapClock = 0;

		}

		lastF = c.trackF;
		return { throttle, brake, steer };

	} );
	const simMs = performance.now() - tSim0;
	report( '賽道建構時間 (ms)', tBuild.toFixed( 0 ), '' );
	report( '自動駕駛飛行圈 圈速', lapTime ? formatLapTime( lapTime ) : `未完成（${total.toFixed( 1 )} s）`, '保守自動駕駛 ≈ 1:40–2:00' );
	report( '自動駕駛 最大橫向 G', maxLat.toFixed( 2 ), '' );
	report( '自動駕駛 出界步數 / 自動重置', `${offs} / ${car.resetCount - resets0}`, '0 / 0' );
	report( '物理效能（每模擬秒耗時 ms）', ( simMs / Math.max( 1, total ) ).toFixed( 1 ), '< 30' );
	report( '數值有限', String( isFinite( car.position.x ) && isFinite( car.velocity.x ) ), 'true' );

}

console.table( results );
