// =============================================================================
//  main.js — 啟動流程與主迴圈
//  物理固定 120 Hz（累加器），渲染以 alpha 在前後兩個物理狀態間插值
// =============================================================================
import * as THREE from 'three';
import './styles.css';
import { CONFIG } from './config.js';
import { AssetManager } from './core/AssetManager.js';
import { Input } from './core/Input.js';
import { RenderContext } from './render/RenderContext.js';
import { PostFX } from './render/PostFX.js';
import { DetailCuller } from './render/DetailCuller.js';
import { Track } from './track/Track.js';
import { SurfaceMaterials } from './track/SurfaceMaterials.js';
import { buildTrackMeshes } from './track/TrackMeshes.js';
import { buildBarriers } from './track/Barriers.js';
import { buildSignage } from './track/Signage.js';
import { buildGrandstands } from './track/Grandstands.js';
import { Vegetation } from './track/Vegetation.js';
import { Vehicle } from './vehicle/Vehicle.js';
import { CarVisual } from './vehicle/CarVisual.js';
import { CameraRig } from './camera/CameraRig.js';
import { HUD } from './ui/HUD.js';
import { LapTimer } from './game/LapTimer.js';
import { EngineAudio } from './audio/EngineAudio.js';
import { formatLapTime } from './core/MathUtil.js';

const QUALITY_ORDER = [ 'ultra', 'high', 'medium', 'low' ];
const nextFrame = () => new Promise( ( r ) => requestAnimationFrame( () => setTimeout( r, 0 ) ) );

// URL 參數覆寫（方便測試）：?quality=low&camera=cockpit&autoshift=1
function applyUrlOverrides() {

	const p = new URLSearchParams( location.search );
	if ( p.has( 'quality' ) && CONFIG.quality.presets[ p.get( 'quality' ) ] ) CONFIG.quality.preset = p.get( 'quality' );
	if ( p.has( 'camera' ) ) CONFIG.camera.startMode = p.get( 'camera' );
	if ( p.has( 'autoshift' ) ) CONFIG.assists.autoShift = p.get( 'autoshift' ) !== '0';
	if ( p.has( 'time' ) ) CONFIG.lighting.timeOfDay = parseFloat( p.get( 'time' ) ) || CONFIG.lighting.timeOfDay;
	if ( p.has( 'mute' ) ) CONFIG.audio.enabled = false;
	return p;

}

async function boot() {

	const params = applyUrlOverrides();
	const hud = new HUD();
	hud.setLoading( '初始化渲染器' );
	const ctx = new RenderContext( document.getElementById( 'app' ) );
	const assetManager = new AssetManager( ctx.renderer );
	const assets = await assetManager.loadAll( ( label ) => hud.setLoading( label ) );
	hud.setMissing( assets.missing );

	hud.setLoading( '建立光照環境' );
	await nextFrame();
	ctx.setupEnvironment( assets.hdri );

	hud.setLoading( '以樣條生成賽道（中心線、高程、傾斜、路緣石）' );
	await nextFrame();
	const track = new Track();
	const mats = new SurfaceMaterials( assets.textures, ctx );
	mats.setTrackLength( track.length );

	hud.setLoading( '建立路面與地形網格' );
	await nextFrame();
	const trackMeshes = buildTrackMeshes( track, mats );
	ctx.scene.add( trackMeshes.group );

	hud.setLoading( '建立護欄、輪胎牆、煞車標示牌' );
	await nextFrame();
	ctx.scene.add( buildBarriers( track, mats, assets, ctx ) );
	ctx.scene.add( buildSignage( track, mats, ctx ) );
	const stands = buildGrandstands( track, mats, assets, ctx );
	ctx.scene.add( stands.group );

	hud.setLoading( '佈置樹林（實例化 + LOD + 公告板）' );
	await nextFrame();
	const exclusions = stands.placements.map( ( pl ) => ( { x: pl.root.position.x, z: pl.root.position.z, r: pl.length * 0.6 + 18 } ) );
	const vegetation = new Vegetation( track, assets, ctx, ctx.renderer, ctx.quality, exclusions );
	ctx.scene.add( vegetation.group );

	hud.setLoading( '組裝賽車' );
	await nextFrame();
	const vehicle = new Vehicle( track );
	const carVisual = new CarVisual( vehicle, assets, ctx );
	ctx.scene.add( carVisual.root );

	const rig = new CameraRig( ctx, vehicle, carVisual, track );
	const post = new PostFX( ctx, carVisual );
	rig.onCut = () => post.resetHistory();
	const input = new Input();
	const lap = new LapTimer( track );
	const audio = new EngineAudio();
	hud.init( track );

	ctx.registerSceneMaterials();
	// 細節距離剔除（建立時全部可見 → 著色器編譯涵蓋所有材質；首幀起才開始剔除）
	const culler = new DetailCuller( ctx.scene, ctx.quality.detailDistance );
	// 先放好相機再編譯著色器（避免開場卡頓）
	carVisual.update( 1, rig.mode, 0 );
	rig.update( 1 / 60 );
	vegetation.update( ctx.camera, 1 );
	ctx.update( 0 );
	hud.setLoading( '編譯著色器' );
	await nextFrame();
	try {

		await ctx.renderer.compileAsync( ctx.scene, ctx.camera );

	} catch ( e ) {

		console.warn( '[main] compileAsync 失敗，改為首幀編譯', e );

	}

	console.info( `[main] 賽道 ${( track.length / 1000 ).toFixed( 3 )} km，高差 ${( track.elevMax - track.elevMin ).toFixed( 1 )} m；畫質 ${ctx.qualityName}` );

	// ---------------------------------------------------------------------
	// 主迴圈
	// ---------------------------------------------------------------------
	const FIXED = 1 / CONFIG.physics.hz;
	let acc = 0;
	let last = performance.now();
	let paused = false;
	let running = params.has( 'autostart' );
	let steps = 0;

	const handleEvent = ( e ) => {

		switch ( e ) {

			case 'shiftUp': vehicle.shiftUp(); break;
			case 'shiftDown': if ( ! vehicle.shiftDown() && vehicle.powertrain.lastShiftResult === 'overrev-denied' ) hud.toast( '降檔會超轉', 0.8, 'warn' ); break;
			case 'camera': rig.cycle(); hud.toast( rig.modeName ); break;
			case 'reset': vehicle.resetToTrack(); hud.toast( '已重置到賽道' ); break;
			case 'autoShift': CONFIG.assists.autoShift = ! CONFIG.assists.autoShift; hud.toast( `自動換檔：${CONFIG.assists.autoShift ? '開' : '關'}` ); break;
			case 'tractionControl': CONFIG.assists.tractionControl = ! CONFIG.assists.tractionControl; hud.toast( `循跡控制：${CONFIG.assists.tractionControl ? '開' : '關'}` ); break;
			case 'abs': CONFIG.assists.abs = ! CONFIG.assists.abs; hud.toast( `ABS：${CONFIG.assists.abs ? '開' : '關'}` ); break;
			case 'telemetry': hud.toggleTelemetry(); break;
			case 'help': hud.toggleHelp(); break;
			case 'mute': hud.toast( audio.toggleMute() ? '靜音' : '聲音開啟' ); break;
			case 'pause':
				paused = ! paused;
				hud.setPaused( paused );
				audio.setPaused( paused );
				break;
			case 'quality': {

				const i = QUALITY_ORDER.indexOf( ctx.qualityName );
				const next = QUALITY_ORDER[ ( i + 1 ) % QUALITY_ORDER.length ];
				ctx.setQuality( next );
				vegetation.setLodDistance( ctx.quality.treeLodDistance );
				culler.setBaseDistance( ctx.quality.detailDistance );
				hud.toast( `畫質：${next}（樹木數量需重新整理頁面才會變更）`, 2.2 );
				break;

			}

			case 'timeBack':
			case 'timeForward': {

				const ok = ctx.setTimeOfDay( ctx.timeOfDay + ( e === 'timeBack' ? - 0.5 : 0.5 ) );
				hud.toast( ok ? `時間 ${Math.floor( ctx.timeOfDay ).toString().padStart( 2, '0' )}:${Math.round( ( ctx.timeOfDay % 1 ) * 60 ).toString().padStart( 2, '0' )}` : '使用 HDRI 時太陽方向固定（由 HDRI 決定）' );
				break;

			}

			default: break;

		}

	};

	const frame = ( now ) => {

		requestAnimationFrame( frame );
		const rawDt = Math.max( 0, ( now - last ) / 1000 );
		const dt = Math.min( 0.1, rawDt );
		last = now;
		for ( const e of input.consumeEvents() ) if ( running ) handleEvent( e );
		input.speedKmh = vehicle.speedKmh;
		const controls = input.update( dt );

		steps = 0;
		if ( running && ! paused ) {

			acc += dt;
			while ( acc >= FIXED && steps < CONFIG.physics.maxStepsPerFrame ) {

				vehicle.step( FIXED, controls );
				lap.update( FIXED, vehicle );
				acc -= FIXED;
				steps ++;

			}

			if ( steps >= CONFIG.physics.maxStepsPerFrame ) acc = 0;

		}

		const alpha = running ? acc / FIXED : 1;
		carVisual.update( alpha, rig.mode, dt );
		rig.update( dt );
		vegetation.update( ctx.camera, dt );
		culler.update( ctx.camera, dt );
		ctx.update( paused ? 0 : dt );

		for ( const ev of lap.consumeEvents() ) {

			if ( ev.type === 'lap' ) hud.toast( `${ev.valid ? '' : '（無效）'}圈速 ${formatLapTime( ev.time )}${ev.best ? ' — 新的最佳圈！' : ''}`, 3.5, ev.best ? 'best' : '' );
			else if ( ev.type === 'invalid' && ev.reason === 'track-limits' ) hud.toast( '超出賽道界線 — 本圈無效', 2, 'warn' );
			else if ( ev.type === 'start' ) hud.toast( '計時開始', 1.2 );

		}

		const info = ctx.renderer.info;
		hud.update( dt, vehicle, lap, {
			device: controls.device,
			cameraName: rig.modeName,
			quality: ctx.qualityName,
			steps,
			frameTime: rawDt,
			drawCalls: info.render.calls,
			triangles: info.render.triangles,
			sunElevation: ctx.sunElevationDeg
		} );
		audio.update( dt, vehicle );
		// renderer.info 不自動歸零：統計整個影格（含所有後製通道）的繪製量
		info.reset();
		post.render( dt );

	};

	window.__sim = { THREE, ctx, track, vehicle, carVisual, rig, post, lap, input, vegetation, culler, hud, assets, start: () => { running = true; } };
	hud.hideLoading( () => {

		running = true;
		audio.start();
		hud.toast( '按 H 查看操作說明', 3 );

	} );
	requestAnimationFrame( frame );

}

boot().catch( ( e ) => {

	console.error( e );
	const label = document.getElementById( 'loading-label' );
	if ( label ) label.textContent = `啟動失敗：${e && e.message ? e.message : e}`;
	const box = document.getElementById( 'loading' );
	if ( box ) box.classList.add( 'error' );

} );
