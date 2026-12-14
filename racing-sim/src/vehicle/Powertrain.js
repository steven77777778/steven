// =============================================================================
//  Powertrain.js — 引擎扭力曲線、斷油限速器、自動離合（防熄火 / 起步）、
//  8 速序列式變速箱（換檔斷扭、降檔超轉保護）、反射慣量
// =============================================================================
import { clamp } from '../core/MathUtil.js';

const TO_RPM = 60 / ( 2 * Math.PI );

export class Powertrain {

	constructor( V ) {

		this.e = V.engine;
		this.g = V.gearbox;
		this.gear = 1; // -1 = R，0 = N，1..8
		this.rpm = this.e.idleRpm;
		this.shiftTimer = 0;
		this.limiterCut = false;
		this.engaged = false;
		this.lastShiftResult = '';

	}

	get gearCount() {

		return this.g.ratios.length;

	}

	ratio( gear = this.gear ) {

		if ( gear === 0 ) return 0;
		if ( gear < 0 ) return - this.g.reverse * this.g.finalDrive;
		return this.g.ratios[ gear - 1 ] * this.g.finalDrive;

	}

	torqueAt( rpm ) {

		const c = this.e.torqueCurve;
		if ( rpm <= c[ 0 ][ 0 ] ) return c[ 0 ][ 1 ];
		for ( let i = 1; i < c.length; i ++ ) {

			if ( rpm <= c[ i ][ 0 ] ) {

				const t = ( rpm - c[ i - 1 ][ 0 ] ) / ( c[ i ][ 0 ] - c[ i - 1 ][ 0 ] );
				return c[ i - 1 ][ 1 ] + ( c[ i ][ 1 ] - c[ i - 1 ][ 1 ] ) * t;

			}

		}

		return c[ c.length - 1 ][ 1 ] * Math.max( 0, 1 - ( rpm - c[ c.length - 1 ][ 0 ] ) / 1000 );

	}

	engineBrake( rpm ) {

		return this.e.engineBrake.base + this.e.engineBrake.perRpm * rpm;

	}

	shiftUp() {

		if ( this.shiftTimer > 0 || this.gear >= this.gearCount ) return false;
		this.gear ++;
		this.shiftTimer = this.g.shiftTime;
		this.lastShiftResult = 'up';
		return true;

	}

	// rearOmega：後輪平均角速度；speed：車速（m/s）
	shiftDown( rearOmega, speed ) {

		if ( this.shiftTimer > 0 || this.gear <= - 1 ) return false;
		const next = this.gear - 1;
		if ( next === - 1 && Math.abs( speed ) > 1.5 ) {

			this.lastShiftResult = 'reverse-denied';
			return false;

		}

		if ( next >= 1 ) {

			const rpmNext = Math.abs( rearOmega * this.ratio( next ) ) * TO_RPM;
			if ( rpmNext > this.e.limiterRpm + 350 ) {

				this.lastShiftResult = 'overrev-denied';
				return false;

			}

		}

		this.gear = next;
		this.shiftTimer = this.g.shiftTime;
		this.lastShiftResult = 'down';
		return true;

	}

	// 每個子步呼叫：回傳後軸扭力（N·m，正值向前）與反射到後軸的慣量
	update( h, throttle, rearOmega, out ) {

		const e = this.e;
		const G = this.ratio();
		if ( this.rpm >= e.limiterRpm ) this.limiterCut = true;
		else if ( this.rpm < e.limiterRpm - 220 ) this.limiterCut = false;
		let thr = this.limiterCut ? 0 : clamp( throttle, 0, 1 );
		if ( this.shiftTimer > 0 ) this.shiftTimer -= h;
		const shifting = this.shiftTimer > 0;

		if ( G === 0 || shifting ) {

			// 離合分離：引擎自由轉動（換檔時自動補油/同步轉速）
			if ( shifting && G !== 0 ) {

				const target = clamp( Math.abs( rearOmega * G ) * TO_RPM, e.idleRpm, e.maxRpm );
				this.rpm += ( target - this.rpm ) * Math.min( 1, h * 45 );

			} else {

				const Te = this.torqueAt( this.rpm ) * thr - this.engineBrake( this.rpm ) * ( 1 - thr );
				this.rpm += ( Te / e.inertia ) * h * TO_RPM;
				this.rpm = clamp( this.rpm, e.idleRpm, e.maxRpm );

			}

			this.engaged = false;
			out.torque = 0; out.inertia = 0; out.engaged = false; out.throttle = thr;
			return out;

		}

		const wheelRpm = rearOmega * G * TO_RPM;
		const slipThreshold = thr > 0.05 ? e.idleRpm + thr * ( e.launchRpm - e.idleRpm ) : e.idleRpm;
		if ( wheelRpm < slipThreshold ) {

			// 自動離合滑動：引擎轉速維持在起步轉速，傳遞扭力受離合容量限制
			this.rpm += ( slipThreshold - this.rpm ) * Math.min( 1, h * 12 );
			const Tc = thr > 0.02 ? Math.min( this.torqueAt( this.rpm ) * thr, e.clutchCapacity ) : 0;
			this.engaged = false;
			out.torque = Tc * G * this.g.efficiency;
			out.inertia = 0;
			out.engaged = false;
			out.throttle = thr;
			return out;

		}

		this.rpm = wheelRpm;
		const Te = this.torqueAt( this.rpm ) * thr - this.engineBrake( this.rpm ) * ( 1 - thr );
		this.engaged = true;
		out.torque = Te * G * ( Te > 0 ? this.g.efficiency : 1 );
		out.inertia = e.inertia * G * G;
		out.engaged = true;
		out.throttle = thr;
		return out;

	}

}
