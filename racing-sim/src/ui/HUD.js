// =============================================================================
//  HUD.js — 抬頭顯示（DOM）
//  速度、檔位、15 顆換檔燈、圈速 / 上一圈 / 最佳圈 / Delta / 分段、小地圖、
//  踏板與方向輸入條、輔助系統狀態、遙測面板（I）、說明（H）、載入畫面與缺少素材清單
// =============================================================================
import { CONFIG } from '../config.js';
import { formatLapTime, clamp } from '../core/MathUtil.js';
import { SURFACE_NAMES } from '../track/Track.js';

const SURFACE_LABEL = { asphalt: '柏油', kerb: '路緣石', runoff: '緩衝區柏油', grass: '草地', gravel: '碎石' };

function el( tag, cls, parent, html ) {

	const e = document.createElement( tag );
	if ( cls ) e.className = cls;
	if ( html !== undefined ) e.innerHTML = html;
	if ( parent ) parent.appendChild( e );
	return e;

}

function fmtDelta( d ) {

	if ( d === null || d === undefined || ! isFinite( d ) ) return '';
	return ( d >= 0 ? '+' : '−' ) + Math.abs( d ).toFixed( 3 );

}

export class HUD {

	constructor() {

		this.root = document.getElementById( 'hud' );
		this.loadingEl = document.getElementById( 'loading' );
		this.loadingBar = document.getElementById( 'loading-bar' );
		this.loadingLabel = document.getElementById( 'loading-label' );
		this.missingEl = document.getElementById( 'loading-missing' );
		this.toastTimer = 0;
		this.fps = 60;
		this._fpsAcc = 0;
		this._fpsN = 0;
		this._telemetryTimer = 0;
		this.showTelemetry = false;
		this.loadSteps = 0;

	}

	// -------------------------------------------------------------------------
	// 載入畫面
	// -------------------------------------------------------------------------
	setLoading( label, fraction = null ) {

		this.loadSteps ++;
		if ( this.loadingLabel ) this.loadingLabel.textContent = label;
		if ( this.loadingBar ) {

			const f = fraction !== null ? fraction : Math.min( 0.95, this.loadSteps / 16 );
			this.loadingBar.style.width = `${( f * 100 ).toFixed( 0 )}%`;

		}

	}

	setMissing( missing ) {

		if ( ! this.missingEl ) return;
		if ( ! missing || missing.length === 0 ) {

			this.missingEl.innerHTML = '<div class="ok">✔ 所有外部素材皆已載入</div>';
			return;

		}

		const rows = missing.map( ( m ) => `<li><span class="miss">✗ ${m.素材}</span><span class="fb">→ ${m.備用方案}</span></li>` ).join( '' );
		this.missingEl.innerHTML = `<div class="title">缺少 ${missing.length} 項素材，已使用程序化備用（詳見 console 與 README）</div><ul>${rows}</ul>`;

	}

	hideLoading( startCallback ) {

		if ( ! this.loadingEl ) return;
		this.setLoading( '完成 — 按任意鍵或點擊開始', 1 );
		this.loadingEl.classList.add( 'ready' );
		const go = () => {

			window.removeEventListener( 'keydown', go );
			this.loadingEl.removeEventListener( 'click', go );
			this.loadingEl.classList.add( 'hidden' );
			setTimeout( () => this.loadingEl.remove(), 700 );
			if ( startCallback ) startCallback();

		};

		window.addEventListener( 'keydown', go );
		this.loadingEl.addEventListener( 'click', go );

	}

	showError( err ) {

		if ( this.loadingLabel ) this.loadingLabel.textContent = `發生錯誤：${err && err.message ? err.message : err}`;
		if ( this.loadingEl ) this.loadingEl.classList.add( 'error' );

	}

	// -------------------------------------------------------------------------
	// 建立 HUD
	// -------------------------------------------------------------------------
	init( track ) {

		const R = this.root;
		R.innerHTML = '';
		// 左上：圈速
		const lap = el( 'div', 'panel lap', R );
		this.lapNum = el( 'div', 'lap-num', lap, '暖身圈' );
		this.lapTime = el( 'div', 'lap-time', lap, '0:00.000' );
		this.lapDelta = el( 'div', 'lap-delta', lap, '' );
		const rows = el( 'div', 'lap-rows', lap );
		const rowLast = el( 'div', 'row', rows, '<span>上一圈</span>' );
		this.lastEl = el( 'b', '', rowLast, '--:--.---' );
		const rowBest = el( 'div', 'row', rows, '<span>最佳圈</span>' );
		this.bestEl = el( 'b', 'best', rowBest, '--:--.---' );
		const sectors = el( 'div', 'sectors', lap );
		this.sectorEls = [ 0, 1, 2 ].map( ( i ) => el( 'div', 'sector', sectors, `S${i + 1}` ) );
		this.invalidEl = el( 'div', 'invalid', lap, '本圈無效（超出賽道界線）' );

		// 右上：小地圖
		const mapPanel = el( 'div', 'panel minimap', R );
		this.mapCanvas = el( 'canvas', '', mapPanel );
		this._buildMinimap( track );

		// 底部中央：儀表
		const dash = el( 'div', 'dash', R );
		this.leds = el( 'div', 'leds', dash );
		const S = CONFIG.hud.shiftLights;
		this.ledEls = [];
		for ( let i = 0; i < S.count; i ++ ) {

			const f = i / S.count;
			this.ledEls.push( el( 'i', f < 0.34 ? 'g' : f < 0.67 ? 'r' : 'b', this.leds ) );

		}

		const main = el( 'div', 'dash-main', dash );
		const spd = el( 'div', 'speed', main );
		this.speedEl = el( 'div', 'speed-val', spd, '0' );
		el( 'div', 'unit', spd, 'km/h' );
		this.gearEl = el( 'div', 'gear', main, '1' );
		const rp = el( 'div', 'rpm', main );
		this.rpmEl = el( 'div', 'rpm-val', rp, '0' );
		el( 'div', 'unit', rp, 'rpm' );
		const bars = el( 'div', 'inputs', dash );
		this.thrBar = el( 'i', 'thr', el( 'div', 'bar', bars ) );
		this.brkBar = el( 'i', 'brk', el( 'div', 'bar', bars ) );
		const steerWrap = el( 'div', 'steer', dash );
		this.steerDot = el( 'i', '', steerWrap );
		const aids = el( 'div', 'aids', dash );
		this.aidTC = el( 'span', '', aids, 'TC' );
		this.aidABS = el( 'span', '', aids, 'ABS' );
		this.aidAuto = el( 'span', '', aids, 'AUTO' );
		this.deviceEl = el( 'span', 'device', aids, '⌨' );
		this.surfaceEl = el( 'div', 'surface', dash, '' );

		// 中央提示
		this.toastEl = el( 'div', 'toast', R );
		// 右下：模式資訊
		this.infoEl = el( 'div', 'info', R );
		// 遙測
		this.telemetryEl = el( 'div', 'panel telemetry', R );
		this.telemetryEl.style.display = 'none';
		// 說明
		this.helpEl = el( 'div', 'panel help', R, `
			<h3>操作說明</h3>
			<table>
			<tr><td>W / ↑</td><td>油門（鍵盤為漸進類比）</td></tr>
			<tr><td>S / ↓</td><td>煞車</td></tr>
			<tr><td>A D / ← →</td><td>轉向</td></tr>
			<tr><td>E 或 Shift</td><td>升檔</td></tr>
			<tr><td>Q</td><td>降檔（低速可進 N / R）</td></tr>
			<tr><td>C</td><td>切換視角（追車 / T-cam / 座艙）</td></tr>
			<tr><td>R</td><td>重置到賽道</td></tr>
			<tr><td>T / Y / U</td><td>自動換檔 / 循跡控制 / ABS</td></tr>
			<tr><td>[ ]</td><td>調整時間（程序化天空時）</td></tr>
			<tr><td>G</td><td>切換畫質預設</td></tr>
			<tr><td>I</td><td>遙測面板</td></tr>
			<tr><td>M</td><td>靜音</td></tr>
			<tr><td>P / Esc</td><td>暫停</td></tr>
			<tr><td>H</td><td>顯示 / 隱藏說明</td></tr>
			</table>
			<h3>手把（標準配置）</h3>
			<table>
			<tr><td>左搖桿</td><td>轉向（類比）</td></tr>
			<tr><td>RT / LT</td><td>油門 / 煞車（類比）</td></tr>
			<tr><td>A、RB / X、LB</td><td>升檔 / 降檔</td></tr>
			<tr><td>Y</td><td>切換視角</td></tr>
			<tr><td>B</td><td>遙測</td></tr>
			<tr><td>View / Menu</td><td>重置 / 暫停</td></tr>
			</table>` );
		this.helpEl.style.display = 'none';
		this.pauseEl = el( 'div', 'pause', R, '<div>已暫停</div><small>按 P 或 Esc 繼續</small>' );
		this.pauseEl.style.display = 'none';

	}

	_buildMinimap( track ) {

		const size = CONFIG.hud.minimapSize;
		const dpr = Math.min( 2, window.devicePixelRatio || 1 );
		const c = this.mapCanvas;
		c.width = size * dpr; c.height = size * dpr;
		c.style.width = `${size}px`; c.style.height = `${size}px`;
		const b = track.bounds;
		const span = Math.max( b.maxX - b.minX, b.maxZ - b.minZ );
		const pad = 14 * dpr;
		const scale = ( c.width - 2 * pad ) / span;
		const ox = pad + ( c.width - 2 * pad - ( b.maxX - b.minX ) * scale ) / 2;
		const oz = pad + ( c.height - 2 * pad - ( b.maxZ - b.minZ ) * scale ) / 2;
		this.mapTx = ( x ) => ox + ( x - b.minX ) * scale;
		this.mapTz = ( z ) => oz + ( z - b.minZ ) * scale;
		this.mapDpr = dpr;
		// 底圖
		const base = document.createElement( 'canvas' );
		base.width = c.width; base.height = c.height;
		const g = base.getContext( '2d' );
		g.lineJoin = 'round';
		g.lineCap = 'round';
		const path = () => {

			g.beginPath();
			for ( let i = 0; i <= track.N; i += 4 ) {

				const j = i % track.N;
				const x = this.mapTx( track.cx[ j ] ), y = this.mapTz( track.cz[ j ] );
				if ( i === 0 ) g.moveTo( x, y ); else g.lineTo( x, y );

			}

			g.closePath();

		};

		path();
		g.strokeStyle = 'rgba(0,0,0,0.55)';
		g.lineWidth = 7 * dpr;
		g.stroke();
		path();
		g.strokeStyle = 'rgba(235,240,245,0.92)';
		g.lineWidth = 3.2 * dpr;
		g.stroke();
		// 計時段分隔
		for ( const s of CONFIG.track.sectors ) {

			const i = Math.floor( s * track.N );
			const x = this.mapTx( track.cx[ i ] ), y = this.mapTz( track.cz[ i ] );
			g.fillStyle = '#ffd21a';
			g.beginPath(); g.arc( x, y, 3 * dpr, 0, Math.PI * 2 ); g.fill();

		}

		// 起終點
		const sx = this.mapTx( track.cx[ 0 ] ), sy = this.mapTz( track.cz[ 0 ] );
		g.save();
		g.translate( sx, sy );
		g.rotate( Math.atan2( track.tz[ 0 ], track.tx[ 0 ] ) + Math.PI / 2 );
		g.fillStyle = '#fff';
		g.fillRect( - 6 * dpr, - 1.5 * dpr, 12 * dpr, 3 * dpr );
		g.restore();
		// 北方
		g.fillStyle = 'rgba(255,255,255,0.6)';
		g.font = `${10 * dpr}px sans-serif`;
		g.fillText( 'N ↑', 6 * dpr, 14 * dpr );
		this.mapBase = base;

	}

	// -------------------------------------------------------------------------
	// 每幀更新
	// -------------------------------------------------------------------------
	update( dt, vehicle, lap, extra ) {

		// FPS
		this._fpsAcc += extra.frameTime !== undefined ? extra.frameTime : dt; this._fpsN ++; // 未截斷的實際影格時間
		if ( this._fpsAcc > 0.5 ) {

			this.fps = this._fpsN / this._fpsAcc;
			this._fpsAcc = 0; this._fpsN = 0;

		}

		// 速度 / 檔位 / 轉速
		this.speedEl.textContent = String( Math.round( vehicle.speedKmh ) );
		this.gearEl.textContent = vehicle.gearLabel;
		this.gearEl.classList.toggle( 'shifting', vehicle.powertrain.shiftTimer > 0 );
		const rpm = vehicle.rpm;
		this.rpmEl.textContent = String( Math.round( rpm / 10 ) * 10 );
		const S = CONFIG.hud.shiftLights;
		const lit = clamp( ( rpm - S.greenRpm ) / ( S.blueRpm - S.greenRpm ), 0, 1 ) * S.count;
		const flash = rpm >= S.flashRpm && ( Math.floor( performance.now() / 60 ) % 2 === 0 );
		for ( let i = 0; i < this.ledEls.length; i ++ ) this.ledEls[ i ].classList.toggle( 'on', flash || ( rpm < S.flashRpm && i < lit ) );
		this.leds.classList.toggle( 'flash', flash );
		// 輸入
		this.thrBar.style.height = `${( vehicle.controls.throttle * 100 ).toFixed( 0 )}%`;
		this.brkBar.style.height = `${( vehicle.controls.brake * 100 ).toFixed( 0 )}%`;
		this.steerDot.style.left = `${( 50 + vehicle.steerInput * 50 ).toFixed( 1 )}%`;
		const A = CONFIG.assists;
		this.aidTC.className = A.tractionControl ? ( vehicle.tcActive ? 'act' : 'on' ) : '';
		this.aidABS.className = A.abs ? ( vehicle.absActive ? 'act' : 'on' ) : '';
		this.aidAuto.className = A.autoShift ? 'on' : '';
		this.deviceEl.textContent = extra.device === 'gamepad' ? '🎮' : '⌨';
		const surf = SURFACE_NAMES[ vehicle.surfaceUnder ];
		this.surfaceEl.textContent = ( surf === 'grass' || surf === 'gravel' ) ? `⚠ ${SURFACE_LABEL[ surf ]}` : '';

		// 圈速
		if ( lap.state === 'out' ) {

			this.lapNum.textContent = '暖身圈 — 通過起終點線開始計時';
			this.lapTime.textContent = '--:--.---';
			this.lapDelta.textContent = '';

		} else {

			this.lapNum.textContent = `第 ${lap.lapCount + 1} 圈`;
			this.lapTime.textContent = formatLapTime( lap.lapTime );
			const d = lap.delta;
			this.lapDelta.textContent = fmtDelta( d );
			this.lapDelta.className = 'lap-delta ' + ( d === null ? '' : d <= 0 ? 'faster' : 'slower' );

		}

		this.lapTime.classList.toggle( 'invalid', lap.invalid );
		this.invalidEl.style.display = lap.invalid && lap.state === 'running' ? 'block' : 'none';
		this.lastEl.textContent = lap.lastLap !== null ? formatLapTime( lap.lastLap ) + ( lap.lastLapValid ? '' : ' ✗' ) : '--:--.---';
		this.bestEl.textContent = formatLapTime( lap.bestLap );
		for ( let i = 0; i < 3; i ++ ) {

			const cur = lap.state === 'running' && i < lap.sector ? lap.currentSectors[ i ] : lap.lastSectors[ i ];
			const e = this.sectorEls[ i ];
			e.textContent = cur !== null && cur !== undefined ? cur.toFixed( 3 ) : `S${i + 1}`;
			const best = lap.bestSectors[ i ];
			e.className = 'sector' + ( cur === null || cur === undefined ? '' : ( best !== null && cur <= best + 1e-6 ? ' purple' : ' green' ) ) + ( lap.state === 'running' && i === lap.sector ? ' current' : '' );

		}

		// 小地圖
		const c = this.mapCanvas, g = c.getContext( '2d' );
		g.clearRect( 0, 0, c.width, c.height );
		g.drawImage( this.mapBase, 0, 0 );
		const p = vehicle.position;
		const x = this.mapTx( p.x ), y = this.mapTz( p.z );
		const h = Math.atan2( vehicle.ez.z, vehicle.ez.x );
		const dpr = this.mapDpr;
		g.save();
		g.translate( x, y );
		g.rotate( h );
		g.fillStyle = '#13c9bd';
		g.strokeStyle = '#000';
		g.lineWidth = 1.5 * dpr;
		g.beginPath();
		g.moveTo( 8 * dpr, 0 ); g.lineTo( - 5 * dpr, 4.5 * dpr ); g.lineTo( - 3 * dpr, 0 ); g.lineTo( - 5 * dpr, - 4.5 * dpr );
		g.closePath();
		g.fill(); g.stroke();
		g.restore();

		// 提示
		if ( this.toastTimer > 0 ) {

			this.toastTimer -= dt;
			if ( this.toastTimer <= 0 ) this.toastEl.classList.remove( 'show' );

		}

		this.infoEl.textContent = `${extra.cameraName} · 畫質 ${extra.quality} · ${this.fps.toFixed( 0 )} FPS`;

		// 遙測
		if ( this.showTelemetry ) {

			this._telemetryTimer -= dt;
			if ( this._telemetryTimer <= 0 ) {

				this._telemetryTimer = 0.1;
				this._drawTelemetry( vehicle, extra );

			}

		}

	}

	_drawTelemetry( v, extra ) {

		const w = v.wheels;
		const cell = ( fn ) => w.map( ( x ) => `<td>${fn( x )}</td>` ).join( '' );
		this.telemetryEl.innerHTML = `
			<h3>遙測</h3>
			<table>
			<tr><th></th><th>FL</th><th>FR</th><th>RL</th><th>RR</th></tr>
			<tr><td>負載 N</td>${cell( ( x ) => x.Fz.toFixed( 0 ) )}</tr>
			<tr><td>滑移率</td>${cell( ( x ) => x.kappa.toFixed( 3 ) )}</tr>
			<tr><td>滑移角°</td>${cell( ( x ) => ( x.alpha * 180 / Math.PI ).toFixed( 2 ) )}</tr>
			<tr><td>摩擦利用</td>${cell( ( x ) => ( x.rho ).toFixed( 2 ) )}</tr>
			<tr><td>行程 mm</td>${cell( ( x ) => ( ( x.Lstatic - x.L ) * 1000 ).toFixed( 1 ) )}</tr>
			<tr><td>輪速 rad/s</td>${cell( ( x ) => x.omega.toFixed( 1 ) )}</tr>
			<tr><td>路面</td>${cell( ( x ) => x.contact ? SURFACE_LABEL[ SURFACE_NAMES[ x.surface ] ] : '騰空' )}</tr>
			</table>
			<div class="kv">
			<span>下壓力</span><b>${( v.downforce / 9.81 ).toFixed( 0 )} kgf</b>
			<span>阻力</span><b>${v.drag.toFixed( 0 )} N</b>
			<span>空力係數</span><b>${v.aeroFactor.toFixed( 2 )}</b>
			<span>離地 前/後</span><b>${( v.rideHeightFront * 1000 ).toFixed( 1 )} / ${( v.rideHeightRear * 1000 ).toFixed( 1 )} mm</b>
			<span>橫向 G</span><b>${v.gLat.toFixed( 2 )}</b>
			<span>縱向 G</span><b>${v.gLong.toFixed( 2 )}</b>
			<span>轉速</span><b>${v.rpm.toFixed( 0 )}</b>
			<span>油門(有效)</span><b>${( v.effectiveThrottle * 100 ).toFixed( 0 )}%</b>
			<span>物理步/幀</span><b>${extra.steps}</b>
			<span>繪製呼叫</span><b>${extra.drawCalls}</b>
			<span>三角形</span><b>${( extra.triangles / 1e6 ).toFixed( 2 )} M</b>
			<span>太陽仰角</span><b>${extra.sunElevation.toFixed( 1 )}°</b>
			</div>`;

	}

	toggleTelemetry() {

		this.showTelemetry = ! this.showTelemetry;
		this.telemetryEl.style.display = this.showTelemetry ? 'block' : 'none';

	}

	toggleHelp( force ) {

		const show = force !== undefined ? force : this.helpEl.style.display === 'none';
		this.helpEl.style.display = show ? 'block' : 'none';

	}

	setPaused( p ) {

		this.pauseEl.style.display = p ? 'flex' : 'none';

	}

	toast( text, seconds = 1.6, cls = '' ) {

		this.toastEl.textContent = text;
		this.toastEl.className = `toast show ${cls}`;
		this.toastTimer = seconds;

	}

}
