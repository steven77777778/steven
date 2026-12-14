// =============================================================================
//  Input.js — 鍵盤（平滑類比化）+ Gamepad API（類比扳機與搖桿）
// =============================================================================
import { CONFIG } from '../config.js';
import { clamp } from './MathUtil.js';

const ACTION_KEYS = {
	shiftUp: [ 'KeyE', 'ShiftLeft', 'ShiftRight' ],
	shiftDown: [ 'KeyQ' ],
	camera: [ 'KeyC' ],
	reset: [ 'KeyR' ],
	autoShift: [ 'KeyT' ],
	tractionControl: [ 'KeyY' ],
	abs: [ 'KeyU' ],
	telemetry: [ 'KeyI' ],
	help: [ 'KeyH' ],
	mute: [ 'KeyM' ],
	pause: [ 'KeyP', 'Escape' ],
	quality: [ 'KeyG' ],
	timeBack: [ 'BracketLeft' ],
	timeForward: [ 'BracketRight' ]
};

// 標準 Gamepad 對應（https://w3c.github.io/gamepad/#remapping）
const PAD_BUTTONS = {
	shiftUp: [ 0, 5 ], // A / RB
	shiftDown: [ 2, 4 ], // X / LB
	camera: [ 3 ], // Y
	reset: [ 8 ], // Back / View
	pause: [ 9 ], // Start / Menu
	telemetry: [ 1 ] // B
};

export class Input {

	constructor() {

		this.keys = new Set();
		this.events = [];
		this.state = { throttle: 0, brake: 0, steer: 0, device: 'keyboard' };
		this.kb = { throttle: 0, brake: 0, steer: 0 };
		this.padPrev = {};
		this.padActive = false;
		this.padName = '';
		this.speedKmh = 0;

		window.addEventListener( 'keydown', ( e ) => {

			if ( [ 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space' ].includes( e.code ) ) e.preventDefault();
			if ( ! e.repeat ) {

				for ( const [ action, codes ] of Object.entries( ACTION_KEYS ) ) {

					if ( codes.includes( e.code ) ) this.events.push( action );

				}

			}

			this.keys.add( e.code );
			this.padActive = false;

		} );
		window.addEventListener( 'keyup', ( e ) => this.keys.delete( e.code ) );
		window.addEventListener( 'blur', () => this.keys.clear() );
		window.addEventListener( 'gamepadconnected', ( e ) => {

			this.padName = e.gamepad.id;
			console.info( `[Input] 已連接手把：${e.gamepad.id}（mapping: ${e.gamepad.mapping || '非標準'}）` );

		} );

	}

	key( ...codes ) {

		return codes.some( ( c ) => this.keys.has( c ) );

	}

	// 取出本幀的一次性事件
	consumeEvents() {

		const ev = this.events;
		this.events = [];
		return ev;

	}

	update( dt ) {

		const K = CONFIG.input.keyboard;
		const G = CONFIG.input.gamepad;

		// --- 鍵盤：以速率限制把 0/1 轉成平滑類比值 ---
		const up = this.key( 'KeyW', 'ArrowUp' ) ? 1 : 0;
		const down = this.key( 'KeyS', 'ArrowDown' ) ? 1 : 0;
		const left = this.key( 'KeyA', 'ArrowLeft' ) ? 1 : 0;
		const right = this.key( 'KeyD', 'ArrowRight' ) ? 1 : 0;

		const approach = ( v, target, rateUp, rateDown ) => {

			const r = target > v ? rateUp : rateDown;
			const d = target - v;
			const s = r * dt;
			return Math.abs( d ) <= s ? target : v + Math.sign( d ) * s;

		};

		this.kb.throttle = approach( this.kb.throttle, up, K.throttleRate, K.throttleRelease );
		this.kb.brake = approach( this.kb.brake, down, K.brakeRate, K.brakeRelease );
		let steerTarget = right - left;
		if ( CONFIG.assists.keyboardSteerSpeedLimit ) {

			// 高速時限制鍵盤最大轉向，模擬手部細微修正
			const f = clamp( this.speedKmh / 260, 0, 1 );
			steerTarget *= 1 - ( 1 - K.highSpeedSteerScale ) * f;

		}

		const returning = Math.sign( steerTarget ) !== Math.sign( this.kb.steer ) || steerTarget === 0;
		this.kb.steer = approach( this.kb.steer, steerTarget, returning ? K.steerReturnRate : K.steerRate, returning ? K.steerReturnRate : K.steerRate );

		// --- Gamepad ---
		let pad = null;
		// 在沙箱 iframe 中若權限政策禁止手把，getGamepads 會丟出例外 → 視為沒有手把
		let pads = [];
		try {

			pads = ( navigator.getGamepads && navigator.getGamepads() ) || [];

		} catch ( e ) {

			pads = [];

		}

		for ( const p of pads ) {

			if ( p && p.connected ) {

				pad = p; break;

			}

		}

		if ( pad ) {

			const dz = G.deadzone;
			const sx = pad.axes[ 0 ] || 0;
			const mag = Math.max( 0, ( Math.abs( sx ) - dz ) / ( 1 - dz ) );
			const steer = Math.sign( sx ) * Math.pow( mag, G.steerGamma ) * G.steerSensitivity;
			const trig = ( i, axisFallback ) => {

				const b = pad.buttons[ i ];
				let v = b ? b.value : 0;
				if ( pad.mapping !== 'standard' && axisFallback !== undefined && pad.axes[ axisFallback ] !== undefined ) v = ( pad.axes[ axisFallback ] + 1 ) / 2;
				return v < G.triggerDeadzone ? 0 : v;

			};

			const throttle = trig( 7, 5 );
			const brake = trig( 6, 2 );
			if ( Math.abs( steer ) > 0.05 || throttle > 0.05 || brake > 0.05 ) this.padActive = true;

			for ( const [ action, buttons ] of Object.entries( PAD_BUTTONS ) ) {

				const pressed = buttons.some( ( b ) => pad.buttons[ b ] && pad.buttons[ b ].pressed );
				if ( pressed && ! this.padPrev[ action ] ) {

					this.events.push( action );
					this.padActive = true;

				}

				this.padPrev[ action ] = pressed;

			}

			if ( this.padActive ) {

				this.state.throttle = throttle;
				this.state.brake = brake;
				this.state.steer = clamp( steer, - 1, 1 );
				this.state.device = 'gamepad';
				return this.state;

			}

		}

		this.state.throttle = this.kb.throttle;
		this.state.brake = this.kb.brake;
		this.state.steer = this.kb.steer;
		this.state.device = 'keyboard';
		return this.state;

	}

}
