// =============================================================================
//  EngineAudio.js — WebAudio 即時合成（不需音效檔）
//  • 引擎：點火頻率 = rpm/60 × 每轉點火數，自訂諧波波形 + 次諧波 + 失真 + 依油門開合的低通
//  • 收油回火：高轉速放油時隨機爆音
//  • 輪胎尖叫（帶通噪聲）、風切（低通噪聲 ∝ v²）、路緣石震動、碰撞聲
// =============================================================================
import { CONFIG } from '../config.js';
import { clamp } from '../core/MathUtil.js';

export class EngineAudio {

	constructor() {

		this.enabled = CONFIG.audio.enabled;
		this.muted = false;
		this.ctx = null;
		this.started = false;
		const resume = () => this.start();
		window.addEventListener( 'keydown', resume );
		window.addEventListener( 'pointerdown', resume );
		window.addEventListener( 'gamepadconnected', resume );

	}

	start() {

		if ( ! this.enabled ) return;
		if ( this.ctx ) {

			if ( this.ctx.state === 'suspended' ) this.ctx.resume();
			return;

		}

		const AC = window.AudioContext || window.webkitAudioContext;
		if ( ! AC ) return;
		const ctx = new AC();
		this.ctx = ctx;
		const master = ctx.createGain();
		master.gain.value = this.muted ? 0 : CONFIG.audio.volume;
		const comp = ctx.createDynamicsCompressor();
		comp.threshold.value = - 14;
		comp.ratio.value = 4;
		master.connect( comp );
		comp.connect( ctx.destination );
		this.master = master;

		// 引擎：自訂諧波（奇偶混合，偏粗糙）
		const N = 32;
		const real = new Float32Array( N ), imag = new Float32Array( N );
		for ( let k = 1; k < N; k ++ ) {

			imag[ k ] = ( 1 / Math.pow( k, 0.85 ) ) * ( k % 2 === 0 ? 0.65 : 1 ) * ( k % 5 === 0 ? 1.5 : 1 );
			real[ k ] = ( k % 3 === 0 ? 0.25 : 0 ) / k;

		}

		const wave = ctx.createPeriodicWave( real, imag );
		this.osc = ctx.createOscillator();
		this.osc.setPeriodicWave( wave );
		this.osc2 = ctx.createOscillator();
		this.osc2.type = 'sawtooth';
		this.sub = ctx.createOscillator();
		this.sub.type = 'triangle';
		const shaper = ctx.createWaveShaper();
		const curve = new Float32Array( 2048 );
		for ( let i = 0; i < curve.length; i ++ ) {

			const x = ( i / ( curve.length - 1 ) ) * 2 - 1;
			curve[ i ] = Math.tanh( x * 2.2 );

		}

		shaper.curve = curve;
		shaper.oversample = '2x';
		this.engineFilter = ctx.createBiquadFilter();
		this.engineFilter.type = 'lowpass';
		this.engineFilter.Q.value = 1.4;
		this.engineGain = ctx.createGain();
		this.engineGain.gain.value = 0;
		const g1 = ctx.createGain(); g1.gain.value = 0.55;
		const g2 = ctx.createGain(); g2.gain.value = 0.18;
		const g3 = ctx.createGain(); g3.gain.value = 0.35;
		this.osc.connect( g1 ); this.osc2.connect( g2 ); this.sub.connect( g3 );
		g1.connect( shaper ); g2.connect( shaper ); g3.connect( shaper );
		shaper.connect( this.engineFilter );
		this.engineFilter.connect( this.engineGain );
		this.engineGain.connect( master );
		// 進氣嘯聲（高頻帶通）
		this.intakeFilter = ctx.createBiquadFilter();
		this.intakeFilter.type = 'bandpass';
		this.intakeFilter.Q.value = 6;
		this.intakeGain = ctx.createGain();
		this.intakeGain.gain.value = 0;
		this.osc2.connect( this.intakeFilter );
		this.intakeFilter.connect( this.intakeGain );
		this.intakeGain.connect( master );

		// 噪聲來源
		const noiseBuf = ctx.createBuffer( 1, ctx.sampleRate * 2, ctx.sampleRate );
		const nd = noiseBuf.getChannelData( 0 );
		for ( let i = 0; i < nd.length; i ++ ) nd[ i ] = Math.random() * 2 - 1;
		const noise = () => {

			const s = ctx.createBufferSource();
			s.buffer = noiseBuf;
			s.loop = true;
			s.start();
			return s;

		};

		// 輪胎尖叫
		this.squealFilter = ctx.createBiquadFilter();
		this.squealFilter.type = 'bandpass';
		this.squealFilter.frequency.value = 1100;
		this.squealFilter.Q.value = 9;
		this.squealGain = ctx.createGain();
		this.squealGain.gain.value = 0;
		noise().connect( this.squealFilter );
		this.squealFilter.connect( this.squealGain );
		this.squealGain.connect( master );
		// 風切
		this.windFilter = ctx.createBiquadFilter();
		this.windFilter.type = 'lowpass';
		this.windFilter.frequency.value = 600;
		this.windGain = ctx.createGain();
		this.windGain.gain.value = 0;
		noise().connect( this.windFilter );
		this.windFilter.connect( this.windGain );
		this.windGain.connect( master );
		// 路緣石震動
		this.kerbOsc = ctx.createOscillator();
		this.kerbOsc.type = 'square';
		this.kerbFilter = ctx.createBiquadFilter();
		this.kerbFilter.type = 'lowpass';
		this.kerbFilter.frequency.value = 260;
		this.kerbGain = ctx.createGain();
		this.kerbGain.gain.value = 0;
		this.kerbOsc.connect( this.kerbFilter );
		this.kerbFilter.connect( this.kerbGain );
		this.kerbGain.connect( master );
		// 爆音 / 碰撞
		this.popFilter = ctx.createBiquadFilter();
		this.popFilter.type = 'lowpass';
		this.popFilter.frequency.value = 900;
		this.popGain = ctx.createGain();
		this.popGain.gain.value = 0;
		noise().connect( this.popFilter );
		this.popFilter.connect( this.popGain );
		this.popGain.connect( master );

		this.osc.start(); this.osc2.start(); this.sub.start(); this.kerbOsc.start();
		this.started = true;

	}

	toggleMute() {

		this.muted = ! this.muted;
		if ( this.master ) this.master.gain.setTargetAtTime( this.muted ? 0 : CONFIG.audio.volume, this.ctx.currentTime, 0.05 );
		return this.muted;

	}

	setPaused( p ) {

		if ( ! this.ctx ) return;
		if ( p ) this.ctx.suspend(); else this.ctx.resume();

	}

	update( dt, v ) {

		if ( ! this.started || ! this.ctx || this.ctx.state !== 'running' ) return;
		const t = this.ctx.currentTime;
		const tc = 0.025;
		const rpm = v.rpm;
		const fire = rpm / 60 * CONFIG.audio.cylindersPerRev;
		const thr = v.effectiveThrottle;
		this.osc.frequency.setTargetAtTime( fire, t, 0.01 );
		this.osc2.frequency.setTargetAtTime( fire * 2.0, t, 0.01 );
		this.sub.frequency.setTargetAtTime( fire * 0.5, t, 0.01 );
		this.engineFilter.frequency.setTargetAtTime( 500 + fire * ( 3 + 7 * thr ), t, tc );
		const load = 0.35 + 0.65 * thr;
		const rpmN = clamp( ( rpm - 3000 ) / 11000, 0, 1 );
		this.engineGain.gain.setTargetAtTime( ( 0.12 + 0.3 * rpmN ) * load * ( v.powertrain.shiftTimer > 0 ? 0.55 : 1 ), t, tc );
		this.intakeFilter.frequency.setTargetAtTime( fire * 4, t, tc );
		this.intakeGain.gain.setTargetAtTime( 0.05 * thr * rpmN, t, tc );
		// 收油回火
		if ( thr < 0.05 && rpm > 9000 && Math.random() < dt * 9 ) {

			this.popGain.gain.cancelScheduledValues( t );
			this.popGain.gain.setValueAtTime( 0.25 + Math.random() * 0.25, t );
			this.popGain.gain.exponentialRampToValueAtTime( 0.001, t + 0.05 + Math.random() * 0.05 );

		}

		// 碰撞
		if ( v.impactEvent > 0 ) {

			const k = clamp( v.impactEvent / 12000, 0.2, 1 );
			this.popFilter.frequency.setValueAtTime( 300, t );
			this.popGain.gain.cancelScheduledValues( t );
			this.popGain.gain.setValueAtTime( 0.9 * k, t );
			this.popGain.gain.exponentialRampToValueAtTime( 0.001, t + 0.35 );
			this.popFilter.frequency.setValueAtTime( 900, t + 0.4 );

		}

		const spd = v.speed;
		this.squealGain.gain.setTargetAtTime( 0.22 * v.slideIntensity, t, 0.04 );
		this.squealFilter.frequency.setTargetAtTime( 900 + 400 * v.slideIntensity, t, 0.05 );
		this.windGain.gain.setTargetAtTime( clamp( spd * spd / 9000, 0, 0.35 ), t, 0.1 );
		this.windFilter.frequency.setTargetAtTime( 300 + spd * 12, t, 0.1 );
		this.kerbOsc.frequency.setTargetAtTime( Math.max( 8, spd / CONFIG.track.kerb.rumblePeriod ), t, 0.02 );
		this.kerbGain.gain.setTargetAtTime( 0.35 * clamp( v.kerbIntensity, 0, 1 ), t, 0.02 );

	}

}
