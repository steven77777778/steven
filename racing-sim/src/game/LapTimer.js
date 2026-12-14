// =============================================================================
//  LapTimer.js — 圈速計時（每個物理步更新，以內插求得毫秒級過線時間）
//  • 起跑後第一次通過起終點線開始計時（暖身圈）
//  • 三個計時段（sector）、即時與最佳圈差距（delta）
//  • 四輪皆超出白線（含路緣石外緣）→ 本圈無效；重置車輛亦使本圈無效
//  • 最佳圈與最佳圈軌跡存於 localStorage
// =============================================================================
import { CONFIG } from '../config.js';

const STORE_KEY = 'eifel-gp-sim.best.v1';
const TRACE_STEP = 20; // m

export class LapTimer {

	constructor( track ) {

		this.track = track;
		this.length = track.length;
		this.N = track.N;
		this.ds = track.ds;
		this.sectorBounds = CONFIG.track.sectors.map( ( s ) => s * this.length );
		this.state = 'out';
		this.lapTime = 0;
		this.lapDist = 0;
		this.lapCount = 0;
		this.sector = 0;
		this.sectorStart = 0;
		this.currentSectors = [ null, null, null ];
		this.lastSectors = [ null, null, null ];
		this.bestSectors = [ null, null, null ];
		this.lastLap = null;
		this.lastLapValid = true;
		this.invalid = false;
		this.lastF = null;
		this.lastReset = - 1;
		this.trace = [];
		this.events = [];
		this.delta = null;
		this.bestLap = null;
		this.bestTrace = null;
		this._load();

	}

	_load() {

		try {

			const raw = localStorage.getItem( STORE_KEY );
			if ( ! raw ) return;
			const d = JSON.parse( raw );
			if ( Math.abs( d.length - this.length ) < 1 ) {

				this.bestLap = d.best;
				this.bestTrace = d.trace;
				this.bestSectors = d.sectors || [ null, null, null ];

			}

		} catch ( e ) {

			console.warn( '[LapTimer] 無法讀取最佳圈紀錄', e );

		}

	}

	_save() {

		try {

			localStorage.setItem( STORE_KEY, JSON.stringify( { length: this.length, best: this.bestLap, trace: this.bestTrace, sectors: this.bestSectors } ) );

		} catch ( e ) {

			console.warn( '[LapTimer] 無法儲存最佳圈紀錄', e );

		}

	}

	resetBest() {

		this.bestLap = null;
		this.bestTrace = null;
		this.bestSectors = [ null, null, null ];
		try {

			localStorage.removeItem( STORE_KEY );

		} catch ( e ) { /* 忽略 */ }

	}

	_startLap( timeAfterLine ) {

		this.state = 'running';
		this.lapTime = timeAfterLine;
		this.lapDist = 0;
		this.sector = 0;
		this.sectorStart = 0;
		this.currentSectors = [ null, null, null ];
		this.invalid = false;
		this.trace = [ 0 ];

	}

	update( dt, vehicle ) {

		const N = this.N;
		const f = vehicle.trackF;
		if ( this.lastF === null ) this.lastF = f;
		if ( vehicle.resetCount !== this.lastReset ) {

			// 重置：本圈無效，不累計位移
			if ( this.lastReset !== - 1 && this.state === 'running' ) {

				this.invalid = true;
				this.events.push( { type: 'invalid', reason: 'reset' } );

			}

			this.lastReset = vehicle.resetCount;
			this.lastF = f;
			if ( this.state === 'running' ) this.lapTime += dt;
			return;

		}

		let df = f - this.lastF;
		const crossed = df < - N / 2; // 由 N 附近跳回 0（順向過線）
		if ( df < - N / 2 ) df += N;
		if ( df > N / 2 ) df -= N;
		this.lastF = f;

		if ( this.state === 'running' ) {

			this.lapTime += dt;
			this.lapDist += df * this.ds;
			// 軌跡（給 delta）
			while ( this.trace.length * TRACE_STEP <= this.lapDist && this.lapDist < this.length ) this.trace.push( this.lapTime );
			// 計時段
			if ( this.sector < 2 && this.lapDist >= this.sectorBounds[ this.sector ] ) {

				const t = this.lapTime - this.sectorStart;
				this.currentSectors[ this.sector ] = t;
				this.events.push( { type: 'sector', index: this.sector, time: t, best: this.bestSectors[ this.sector ] } );
				this.sectorStart = this.lapTime;
				this.sector ++;

			}

			if ( vehicle.offTrack && ! this.invalid ) {

				this.invalid = true;
				this.events.push( { type: 'invalid', reason: 'track-limits' } );

			}

			this.delta = this._computeDelta();

		}

		if ( crossed && df > 0 ) {

			// 內插過線時刻
			const after = Math.min( dt, dt * ( f / Math.max( 1e-6, df ) ) );
			if ( this.state === 'out' ) {

				this._startLap( after );
				this.events.push( { type: 'start' } );

			} else if ( this.lapDist > this.length * 0.9 ) {

				const lap = this.lapTime - after;
				const s3 = lap - this.sectorStart;
				this.currentSectors[ 2 ] = s3;
				const valid = ! this.invalid;
				const improved = valid && ( this.bestLap === null || lap < this.bestLap );
				if ( valid ) {

					for ( let i = 0; i < 3; i ++ ) {

						const s = this.currentSectors[ i ];
						if ( s !== null && ( this.bestSectors[ i ] === null || s < this.bestSectors[ i ] ) ) this.bestSectors[ i ] = s;

					}

				}

				if ( improved ) {

					this.bestLap = lap;
					this.bestTrace = this.trace.slice();

				}

				if ( valid ) this._save();
				this.lastLap = lap;
				this.lastLapValid = valid;
				this.lastSectors = this.currentSectors.slice();
				this.lapCount ++;
				this.events.push( { type: 'lap', time: lap, valid, best: improved } );
				this._startLap( after );

			} else {

				// 倒車越線或抄捷徑：重新開始本圈
				this._startLap( after );
				this.invalid = true;

			}

		}

	}

	_computeDelta() {

		const bt = this.bestTrace;
		if ( ! bt || bt.length < 2 ) return null;
		const k = this.lapDist / TRACE_STEP;
		const i = Math.floor( k );
		if ( i < 0 || i >= bt.length - 1 ) return null;
		const ref = bt[ i ] + ( bt[ i + 1 ] - bt[ i ] ) * ( k - i );
		return this.lapTime - ref;

	}

	consumeEvents() {

		const e = this.events;
		this.events = [];
		return e;

	}

}
