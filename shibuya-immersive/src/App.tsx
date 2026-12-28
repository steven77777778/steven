import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Engine, type Hud, type Quality, type Upscale } from './engine/engine';
import { readGpu, type GpuInfo } from './engine/gpu';
import type { Season } from './engine/environment';
import type { JoyState } from './engine/player';
import { CrossingMark, Icon } from './ui/Icon';
import { clock, moments, SCENES, SEASONS, TOOLS, timeLabel, type Panel } from './ui/data';
import poster from './assets/poster.webp';

interface Prefs {
  quality: Quality; season: Season; hour: number; muted: boolean; volume: number;
  sensitivity: number; fov: number; bob: boolean; exposure: number; bloom: number; fps: number; upscale: Upscale; dyn: boolean; sharp: number; haze: number;
  bits: Record<string, boolean>; tools: Record<string, boolean>;
}
const defaults: Prefs = {
  quality: 'high', season: 'rain', hour: 20.3, muted: false, volume: .48, sensitivity: 1, fov: 62, bob: true, exposure: -.12, bloom: .06, fps: 60, upscale: 'off', dyn: true, sharp: .55, haze: 1,
  bits: { location: true, compass: true, guide: true, clock: true, performance: false },
  tools: { scene: true, weather: true, time: true, view: true, quality: true },
};
const isTouch = () => matchMedia('(pointer: coarse)').matches || innerWidth < 700;
/** which adapter will this page get? asked once, before the first launch picks a preset */
function probeGpu(): GpuInfo {
  try { const gl=document.createElement('canvas').getContext('webgl2',{powerPreference:'high-performance'})!;const g=readGpu(gl);gl.getExtension('WEBGL_lose_context')?.loseContext();return g; } catch { return {name:'未知顯示卡',tier:'unknown'}; }
}
function preset(): Pick<Prefs,'quality'|'upscale'> {
  if(isTouch())return {quality:'low',upscale:'off'};
  const t=probeGpu().tier;return t==='rtx'?{quality:'ultra',upscale:'quality'}:t==='discrete'?{quality:'high',upscale:'quality'}:{quality:'high',upscale:'off'};
}
function loadPrefs(): Prefs {
  try { let raw=localStorage.getItem('shibuya.preferences.v3');let p=JSON.parse(raw||'{}');
    // settings from before the desktop tier existed carry over, the graphics preset is chosen again
    if(!raw){raw=localStorage.getItem('shibuya.preferences.v2');p=JSON.parse(raw||'{}');delete p.quality;}
    return {...defaults,...(p.quality?{}:preset()),bob:!matchMedia('(prefers-reduced-motion: reduce)').matches,fov:innerWidth<innerHeight?74:62,...p,bits:{...defaults.bits,...p.bits},tools:{...defaults.tools,...p.tools}}; } catch { return {...defaults,...preset()}; }
}
const tips = [
  ['W A S D','自由移動'],['SHIFT','加速行走'],['滑鼠','環顧四周'],['C','第一 / 第三人稱'],
  ['M / F / T / G','地點 / 天氣 / 時間 / 畫質'],['H','隱藏 / 顯示介面'],['P','相片模式'],['ESC','釋放滑鼠 / 選單'],
];

function IconButton({icon,label,onClick,active=false,className=''}:{icon:string;label:string;onClick:()=>void;active?:boolean;className?:string}) {
  return <button type="button" className={`icon-button ${active?'is-active':''} ${className}`} aria-label={label} title={label} onClick={onClick}><Icon name={icon}/></button>;
}
function Toggle({label,sub,on,onChange,disabled=false}:{label:string;sub?:string;on:boolean;onChange:()=>void;disabled?:boolean}) {
  return <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onChange} className="toggle-row"><span><span className="option-label">{label}</span>{sub&&<span className="option-sub">{sub}</span>}</span><span className={`switch ${on?'on':''}`}><i/></span></button>;
}
function Fold({label,children,aside}:{label:string;children:ReactNode;aside?:ReactNode}) {
  const [open,setOpen]=useState(true);
  return <section className={`control-section ${open?'':'is-folded'}`}><div className="section-line"><h3>{label}</h3><span className="section-aside">{aside}</span><button type="button" className="tiny-button" onClick={()=>setOpen(!open)} aria-label={`${open?'隱藏':'顯示'}${label}選項`} title={`${open?'隱藏':'顯示'}此選項`} aria-expanded={open}><Icon name={open?'eye':'eyeOff'} size={15}/></button></div>{open&&<div className="section-body">{children}</div>}</section>;
}
function Range({label,value,min,max,step=1,onChange,display}:{label:string;value:number;min:number;max:number;step?:number;onChange:(v:number)=>void;display?:string}) {
  return <div className="range-control"><div className="range-label"><label>{label}</label><output>{display||value}</output></div><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))} style={{'--range':`${(value-min)/(max-min)*100}%`} as React.CSSProperties}/></div>;
}

export default function App() {
  const canvas=useRef<HTMLCanvasElement>(null), eng=useRef<Engine|null>(null);
  const [prefs,setPrefs]=useState<Prefs>(loadPrefs), [ready,setReady]=useState(false),[progress,setProgress]=useState(0),[loading,setLoading]=useState('準備進入城市'),[error,setError]=useState('');
  const [playing,setPlaying]=useState(false),[paused,setPaused]=useState(false),[photo,setPhoto]=useState(false),[hidden,setHidden]=useState(false),[dock,setDock]=useState(true),[panel,setPanel]=useState<Panel>(null);
  const [third,setThird]=useState(false),[scene,setScene]=useState('scramble'),[autoTime,setAutoTime]=useState(false),[full,setFull]=useState(false),[locked,setLocked]=useState(false),[mobile,setMobile]=useState(isTouch);
  const [gpu,setGpu]=useState<GpuInfo>({name:'',tier:'unknown'});
  const [ray,setRay]=useState<'off'|'building'|'on'|'error'>('off'),[toast,setToast]=useState(''),[capturing,setCapturing]=useState(false),[grid,setGrid]=useState(false);
  const [hud,setHud]=useState<Hud>({place:'澀谷站前十字路口',fps:0,walk:false,remain:8,hour:prefs.hour,yaw:.66,x:13,z:18,gpu:0,res:'',out:''});
  const [joy,setJoy]=useState<JoyState>({on:false,x:0,y:0,dx:0,dy:0});
  const prefsRef=useRef(prefs);prefsRef.current=prefs;
  const toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const notify=useCallback((text:string)=>{setToast(text);if(toastTimer.current)clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3300);},[]);
  const patchPrefs=(p:Partial<Prefs>)=>setPrefs(s=>({...s,...p}));
  const bit=(name:string,v?:boolean)=>setPrefs(p=>({...p,bits:{...p.bits,[name]:v??!p.bits[name]}}));

  useEffect(()=>{try{localStorage.setItem('shibuya.preferences.v3',JSON.stringify(prefs));}catch{/* private browsing */}},[prefs]);
  useEffect(()=>{
    let alive=true;let e:Engine;
    const p=prefsRef.current;
    try { e=new Engine(canvas.current!,p.quality,isTouch());e.upscale=p.upscale;e.dynamicRes=p.dyn;setGpu(e.gpu);eng.current=e;(window as any).__sh=e; }
    catch(err){setError(`此裝置無法啟動 WebGL 2。請使用最新版 Chrome、Edge 或 Safari。${err instanceof Error?' '+err.message:''}`);return;}
    e.onHud=h=>{if(alive){setHud(h);if(e.rayState!==ray)setRay(e.rayState);}};
    e.onJoy=j=>{if(alive)setJoy(j);};
    e.onAuto=q=>{if(alive){patchPrefs({quality:q});if(q==='low')setRay('off');notify(q==='low'?'已依裝置效能切換為流暢畫質，可隨時手動調整。':'已依裝置效能切換為電影畫質，可隨時手動調整。');}};
    e.init((v,t)=>{if(alive){setProgress(s=>Math.max(s,v));setLoading(t);}}).then(()=>{
      if(!alive)return;const p=prefsRef.current;if(e.quality!==p.quality)e.setQuality(p.quality);e.setUpscale(p.upscale);e.dynamicRes=p.dyn;e.post.sharp=p.sharp;e.post.vol.strength=p.haze;e.env.set(p.season,p.hour,true);e.env.update(30,e.r);e.exposureBias=p.exposure;e.bloom=p.bloom;e.sound.setMuted(p.muted);e.sound.setVolume(p.volume);e.player.sensitivity=p.sensitivity;e.setFov(p.fov);e.player.bob=p.bob;e.targetFPS=p.fps;setReady(true);
    }).catch(err=>{console.error(err);if(alive)setError('城市載入失敗。請重新載入，或確認瀏覽器已啟用硬體加速。');});
    const lost=(ev:Event)=>{ev.preventDefault();if(alive)setError('顯示卡連線已中斷，請重新載入以恢復場景。');};
    const c=canvas.current!;c.addEventListener('webglcontextlost',lost);
    return()=>{alive=false;c.removeEventListener('webglcontextlost',lost);e.dispose();if(toastTimer.current)clearTimeout(toastTimer.current);};
  },[]);

  useEffect(()=>{const update=()=>setMobile(isTouch());const fs=()=>setFull(!!document.fullscreenElement);window.addEventListener('resize',update);document.addEventListener('fullscreenchange',fs);return()=>{window.removeEventListener('resize',update);document.removeEventListener('fullscreenchange',fs);};},[]);
  useEffect(()=>{if(eng.current?.player)eng.current.player.onLock=setLocked;},[ready]);
  useEffect(()=>{if(!ready)return;const e=eng.current!;e.player.enabled=playing&&!paused;e.photo=photo;e.player.bob=prefs.bob&&!photo;e.exposureBias=prefs.exposure;e.bloom=prefs.bloom;e.targetFPS=prefs.fps;e.dynamicRes=prefs.dyn;e.post.sharp=prefs.sharp;e.post.vol.strength=prefs.haze;e.player.sensitivity=prefs.sensitivity;e.sound.setMuted(prefs.muted);e.sound.setVolume(prefs.volume);},[ready,playing,paused,photo,prefs.exposure,prefs.bloom,prefs.fps,prefs.dyn,prefs.sharp,prefs.haze,prefs.bob,prefs.sensitivity,prefs.muted,prefs.volume]);

  const unlock=()=>{if(document.pointerLockElement)document.exitPointerLock();};
  const openPanel=(p:Panel)=>{unlock();setHidden(false);setPanel(s=>s===p?null:p);eng.current?.sound.ui();};
  const begin=(spot=scene)=>{const e=eng.current;if(!ready||!e)return;e.start();e.go(spot);e.player.third=third;e.paused=false;setPlaying(true);setPaused(false);setPanel(null);setHidden(false);setDock(true);setPhoto(false);notify(mobile?'左側拖曳移動，右側滑動環顧。':'WASD 自由移動。點擊街景鎖定滑鼠，ESC 釋放。');};
  const travel=(id:string)=>{const e=eng.current;if(!e)return;setScene(id);if(!playing)begin(id);else{e.go(id);e.player.clearInput();}setPanel(null);const s=SCENES.find(s=>s.id===id)!;notify(`已抵達 ${s.name}`);};
  const season=(s:Season)=>{patchPrefs({season:s});if(ready)eng.current?.setSeason(s);eng.current?.sound.ui();};
  const hour=(v:number)=>{patchPrefs({hour:v});if(ready)eng.current?.setHour(v);setAutoTime(false);if(eng.current)eng.current.autoTime=false;};
  const quality=(q:Quality)=>{patchPrefs({quality:q});if(ready)eng.current?.setQuality(q);if(q==='low')setRay('off');eng.current?.sound.ui();};
  const upscale=(u:Upscale)=>{patchPrefs({upscale:u});if(ready)eng.current?.setUpscale(u);eng.current?.sound.ui();};
  const temporal=prefs.quality!=='low'&&prefs.upscale!=='off';
  const perspective=()=>{if(!eng.current?.player)return;const v=eng.current.togglePerspective();setThird(v);eng.current.sound.ui();notify(v?'第三人稱視角，滾輪可調整鏡頭距離。':'第一人稱視角。');};
  const allHide=()=>{unlock();setHidden(v=>!v);setPanel(null);};
  const fullScreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{notify('此瀏覽器不支援全螢幕，仍可正常漫步。');}};
  const togglePhoto=()=>{if(!playing)return;unlock();setPhoto(p=>!p);setPanel(null);setPaused(false);eng.current?.pause(false);if(!photo)notify('相片模式：世界已暫停，你仍可移動與構圖。');};
  const snapshot=async()=>{if(!eng.current||capturing)return;setCapturing(true);try{const b=await eng.current.screenshot();const url=URL.createObjectURL(b);const a=document.createElement('a');a.href=url;a.download=`SHIBUYA_${clock(hud.hour).replace(':','')}_${Date.now()}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),20000);notify('已下載無介面的場景相片。');}catch{notify('無法匯出相片，請重試。');}setCapturing(false);};
  const togglePause=(p:boolean)=>{unlock();setPaused(p);eng.current?.pause(p);setPanel(null);};

  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.target instanceof HTMLElement&&e.target.matches('input,textarea,select'))||e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.code==='Enter'&&!playing&&ready&&!(e.target instanceof HTMLElement&&e.target.closest('button,a'))){e.preventDefault();begin();return;}
      if(!playing){if(e.code==='Escape')setPanel(null);return;}
      if(e.code==='KeyH'){e.preventDefault();allHide();}
      else if(e.code==='KeyC'){e.preventDefault();perspective();}
      else if(e.code==='KeyP'){e.preventDefault();togglePhoto();}
      else if(e.code==='Space'&&photo){e.preventDefault();void snapshot();}
      else if(e.code==='KeyM')openPanel('scene');else if(e.code==='KeyF')openPanel('weather');else if(e.code==='KeyT')openPanel('time');else if(e.code==='KeyG')openPanel('quality');
      else if(e.code==='Escape'){if(panel)setPanel(null);else if(photo)togglePhoto();else togglePause(!paused);}
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[playing,ready,hidden,third,photo,paused,panel,scene,mobile,hud.hour,capturing]);

  const currentSeason=SEASONS.find(s=>s.id===prefs.season)!;
  const currentScene=SCENES.find(s=>s.id===scene)!;
  const areaEnglish=({'忠犬八公廣場':'HACHIKŌ SQUARE','澀谷站前十字路口':'SHIBUYA SCRAMBLE CROSSING','中心街入口':'CENTER-GAI ENTRANCE','中心街':'CENTER-GAI','中心街深處':'CENTER-GAI','SHIBUYA 109':'SHIBUYA 109','道玄坂':'DŌGENZAKA','文化村通':'BUNKAMURA-DŌRI','神宮通':'JINGŪ-DŌRI','井之頭通':'INOKASHIRA-DŌRI','宮益坂下':'MIYAMASUZAKA','JR 高架橋下':'YAMANOTE VIADUCT','澀谷站西口':'SHIBUYA WEST EXIT'} as Record<string,string>)[hud.place]||currentScene.en;
  const bearing=((360-hud.yaw*180/Math.PI)%360+360)%360;
  const compassIndex=Math.round(bearing/45),dirs=['N','NE','E','SE','S','SW','W','NW'];
  const bearings=[-2,-1,0,1,2].map(i=>dirs[(compassIndex+i+16)%8]);
  const panelTitle=panel==='scene'?'下一個街角':panel==='weather'?'城市的四季':panel==='time'?'你的東京時刻':panel==='view'?'換個角度看東京':panel==='quality'?'讓每一束光更真實':panel==='help'?'漫步指南':panel==='about'?'關於這座城市':'依你的習慣';
  const panelEnglish=TOOLS.find(t=>t.id===panel)?.en||({help:'HOW TO EXPLORE',settings:'YOUR EXPERIENCE',about:'BEHIND THE CITY'} as Record<string,string>)[panel||'settings'];

  return <main className={`experience ${playing?'in-game':'in-menu'} ${ready?'is-ready':''} ${hidden?'hud-hidden':''} ${mobile?'is-touch':''} ${photo?'photo-mode':''}`}>
    <canvas ref={canvas} className="world-canvas" tabIndex={0} aria-label="可自由漫步的澀谷 3D 場景。使用 WASD 移動，滑鼠環顧，C 切換視角。"/>
    <div className="loading-poster" style={{backgroundImage:`url(${poster})`}} aria-hidden="true"/>
    <div className="cinema-shade" aria-hidden="true"/>

    {!hidden&&<header className="top-bar">
      <button className="wordmark" aria-label={playing?'開啟漫步選單':'SHIBUYA IMMERSIVE'} onClick={()=>playing?togglePause(true):setPanel(null)}><span className="brand-mark"><CrossingMark/></span><span>SHIBUYA<span>IMMERSIVE</span></span></button>
      {playing&&prefs.bits.compass&&<div className="compass-wrap"><div className="compass" aria-label={`目前朝向 ${Math.round(bearing)} 度`}><span>{bearings[0]}</span><i/><span>{bearings[1]}</span><i/><b>{bearings[2]}</b><i/><span>{bearings[3]}</span><i/><span>{bearings[4]}</span><div className="compass-needle" style={{transform:`translateX(${(bearing-compassIndex*45)*1.2}px)`}}/></div><button className="tiny-button dismiss-hud" title="隱藏方位提示" aria-label="隱藏方位提示" onClick={()=>bit('compass',false)}><Icon name="eyeOff" size={14}/></button></div>}
      <div className="top-actions">
        {playing&&prefs.bits.clock&&<button className="world-status" title="調整時間" onClick={()=>openPanel('time')}><span>{clock(hud.hour)}</span><i/><Icon name={currentSeason.icon} size={17}/><small>{currentSeason.temp}</small></button>}
        {playing&&prefs.bits.performance&&<span className="fps"><i className={hud.fps<24?'slow':''}/>{hud.fps||'--'} <small>FPS{hud.gpu>0?` · GPU ${hud.gpu.toFixed(1)} ms`:''}{temporal&&hud.res?` · ${hud.res}`:''}</small></span>}
        <IconButton icon={prefs.muted?'mute':'volume'} label={prefs.muted?'開啟環境音效':'靜音環境音效'} onClick={()=>{eng.current?.sound.start();patchPrefs({muted:!prefs.muted});}}/>
        <IconButton icon={full?'shrink':'full'} label={full?'離開全螢幕':'進入全螢幕'} onClick={()=>void fullScreen()} className="fullscreen-button"/>
        {playing&&<IconButton icon="camera" label="相片模式 (P)" active={photo} onClick={togglePhoto} className="photo-button"/>}
        <IconButton icon="settings" label="介面與操作設定" active={panel==='settings'} onClick={()=>openPanel('settings')}/>
        {playing&&<IconButton icon="eyeOff" label="隱藏全部介面 (H)" onClick={allHide}/>}
      </div>
    </header>}

    {!playing&&!hidden&&<>
      <section className="main-menu">
        <div className="hero-eyebrow"><span/>A LIVING CITY. YOUR OWN PACE.</div>
        <h1><span className="hero-title">SHIBUYA<span className="title-dot">.</span></span><span className="hero-subtitle">IMMERSIVE</span></h1>
        <p className="hero-copy">讓東京，發生在你身邊。</p>
        <p className="hero-description">穿過人潮與霓虹，走進屬於你的澀谷。</p>
        <div className="entry-actions">
          <button className="enter-button" disabled={!ready||!!error} onClick={()=>begin()}><span>{ready?'開始漫步':'正在喚醒東京'}<small>{ready?'ENTER SHIBUYA':'BUILDING YOUR WORLD'}</small></span>{ready?<Icon name="arrow" size={25}/>:<span className="loading-ring"/>}</button>
          <button className="text-button" onClick={()=>openPanel('help')}>操作指南<Icon name="chevron" size={14}/></button>
        </div>
        {!ready&&!error&&<div className="load-progress" role="progressbar" aria-label={loading} aria-valuenow={Math.round(progress*100)} aria-valuemin={0} aria-valuemax={100}><div className="load-track"><i style={{width:`${progress*100}%`}}/></div><span>{loading}</span><b>{String(Math.round(progress*100)).padStart(2,'0')}%</b></div>}
      </section>
      <div className="intro-caption"><span className="caption-line"/><span>渋谷、いま。<small>TOKYO, JAPAN / 35.6595° N, 139.7005° E</small></span></div>
      <footer className="menu-footer"><span>AN INDEPENDENT DIGITAL WALK</span><button onClick={()=>openPanel('about')}>SCULTA 3D <i/> ABOUT THIS WORLD <Icon name="arrow" size={12}/></button></footer>
    </>}

    {playing&&!hidden&&!paused&&<>
      {prefs.bits.location&&<div className="location-hud"><div className="location-meta"><span className="live-dot"/>FREE ROAM <span className="location-divider">/</span> TOKYO, JP<button className="tiny-button dismiss-hud" aria-label="隱藏地點資訊" title="隱藏地點資訊" onClick={()=>bit('location',false)}><Icon name="eyeOff" size={14}/></button></div><h2 key={hud.place}>{hud.place}</h2><p>{areaEnglish}<span>{third?'THIRD PERSON':'FIRST PERSON'}</span></p></div>}
      {prefs.bits.guide&&!photo&&<div className="walking-hint"><span>{mobile?<><Icon name="walk" size={15}/>左側移動 <i/> 右側環顧</>:<><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移動 <i/><Icon name="mouse" size={15}/> 環顧 <i/><kbd>C</kbd> 切換視角</>}</span><button className="tiny-button" aria-label="隱藏操作提示" onClick={()=>bit('guide',false)}><Icon name="close" size={13}/></button></div>}
      <div className="dock-wrap">
        {dock&&!photo?<nav className="control-dock" aria-label="漫步控制列">{TOOLS.filter(t=>prefs.tools[t.id]).map(t=><button key={t.id} className={`dock-item ${panel===t.id?'selected':''}`} aria-label={`開啟${t.label}選項`} aria-expanded={panel===t.id} onClick={()=>openPanel(t.id)}><Icon name={t.id==='weather'?currentSeason.icon:t.icon} size={21}/><span>{t.label}</span><small>{t.key}</small></button>)}<button className="dock-collapse" aria-label="隱藏操作工具列" title="隱藏工具列" onClick={()=>{setDock(false);setPanel(null);}}><Icon name="down" size={15}/></button></nav>:!photo&&<button className="dock-restore" onClick={()=>setDock(true)} aria-label="顯示操作工具列"><Icon name="settings" size={17}/><span>漫步設定</span><Icon name="down" size={13} style={{transform:'rotate(180deg)'}}/></button>}
      </div>
      {photo&&<><div className="photo-title"><span className="live-dot"/>PHOTO MODE <span>世界暫停，靈感繼續。</span><button className="tiny-button" title="離開相片模式" onClick={togglePhoto}><Icon name="close" size={16}/></button></div>{grid&&<div className="photo-grid" aria-hidden="true"><i/><i/><b/><b/></div>}<div className="photo-controls"><button className={grid?'grid-active':''} title="切換九宮格構圖線" aria-pressed={grid} onClick={()=>setGrid(!grid)}><Icon name="view" size={18}/></button><button className="shutter" disabled={capturing} onClick={()=>void snapshot()}><Icon name="camera" size={19}/>{capturing?'匯出中':'下載相片'}<kbd>SPACE</kbd></button><button onClick={togglePhoto} title="返回漫步">返回 <kbd>P</kbd></button></div></>}
    </>}

    {hidden&&<button className="restore-ui" aria-label="顯示操作介面 (H)" title="顯示介面 (H)" onClick={allHide}><Icon name="eye" size={20}/><span>顯示介面</span><kbd>H</kbd></button>}
    {playing&&!paused&&mobile&&joy.on&&<div className="touch-joystick" style={{left:joy.x,top:joy.y}} aria-hidden="true"><i style={{transform:`translate(${joy.dx*42}px,${joy.dy*42}px)`}}/></div>}
    {playing&&!paused&&!mobile&&!hidden&&!locked&&!panel&&<button className="look-hint" onClick={()=>{try{Promise.resolve(canvas.current?.requestPointerLock()).catch(()=>notify('按住滑鼠拖曳也可以環顧。'));}catch{notify('按住滑鼠拖曳也可以環顧。');}}}><Icon name="mouse" size={13}/>點擊街景環顧<Icon name="close" size={11}/></button>}

    {!hidden&&panel&&<aside className="settings-panel" key={panel} aria-label={panelTitle}>
      <div className="panel-head"><div><span className="panel-eyebrow">{panelEnglish}</span><h2>{panelTitle}</h2></div><IconButton icon="close" label={`隱藏${panelTitle}選項`} onClick={()=>setPanel(null)}/></div>
      <div className="panel-scroll">
        {panel==='scene'&&<><p className="panel-intro">四個地標，一座相連的城市。</p><div className="scene-list">{SCENES.map((s,i)=><button key={s.id} className={`scene-choice ${scene===s.id?'active':''}`} aria-pressed={scene===s.id} onClick={()=>travel(s.id)}><img src={s.image} alt={s.jp}/><span className="scene-choice-copy"><small>0{i+1} / {s.en}</small><strong>{s.name}</strong><span>{s.tag}</span></span><Icon name={scene===s.id?'check':'arrow'} size={17}/></button>)}</div><p className="panel-note"><Icon name="walk" size={16}/>可快速抵達，也能沿街自行步行前往。</p></>}
        {panel==='weather'&&<><p className="panel-intro">同一個街角，每次都不一樣。</p><div className="weather-list">{SEASONS.map(s=><button className={`weather-choice ${s.id===prefs.season?'active':''}`} key={s.id} onClick={()=>season(s.id)} aria-pressed={s.id===prefs.season}><span className="weather-icon" style={{color:s.color}}><Icon name={s.icon} size={26}/></span><span><strong>{s.name}</strong><small>{s.description}</small></span><em>{s.temp}</em>{s.id===prefs.season&&<Icon name="check" size={15}/>}</button>)}</div><p className="panel-note">天氣、植被與路面將在數秒內平滑轉換。</p></>}
        {panel==='time'&&<><div className="time-readout"><span>{clock(autoTime?hud.hour:prefs.hour)}</span><p>{timeLabel(autoTime?hud.hour:prefs.hour,prefs.season)}<i/>TOKYO LOCAL TIME</p></div><div className="time-slider-wrap"><div className="sun-path" aria-hidden="true"><svg viewBox="0 0 300 47"><path d="M0 44h300"/><path d="M0 44C65 44 68 1 150 1s85 43 150 43"/><circle cx={Math.min(295,Math.max(5,prefs.hour/24*300))} cy={44-Math.sin(prefs.hour/24*Math.PI)*40} r="4"/></svg></div><input className="time-slider" type="range" min="0" max="23.95" step="0.05" value={autoTime?hud.hour:prefs.hour} aria-label="24 小時時間" onChange={e=>hour(Number(e.target.value))}/><div className="time-ticks"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div></div><div className="time-presets">{moments(prefs.season).map(([n,h])=><button key={n} onClick={()=>hour(Number(h))} className={Math.abs(prefs.hour-Number(h))<.15?'active':''}>{n}</button>)}</div><Fold label="時間流動"><Toggle label="讓晝夜自然流動" sub="約 20 分鐘經歷完整一日" on={autoTime} onChange={()=>{if(autoTime&&eng.current)patchPrefs({hour:eng.current.env.hour});setAutoTime(!autoTime);if(eng.current)eng.current.autoTime=!autoTime;}}/></Fold></>}
        {panel==='view'&&<><div className="view-choices"><button aria-pressed={!third} className={!third?'active':''} onClick={()=>{if(third)perspective();}}><span>01</span><Icon name="view" size={34}/><strong>第一人稱</strong><small>走進城市的視線</small>{!third&&<Icon name="check" size={14}/>}</button><button aria-pressed={third} className={third?'active':''} onClick={()=>{if(!third)perspective();}}><span>03</span><Icon name="person" size={34}/><strong>第三人稱</strong><small>看見自己的旅程</small>{third&&<Icon name="check" size={14}/>}</button></div><Fold label="鏡頭"><Range label="畫面視野" min={50} max={85} value={prefs.fov} display={`${prefs.fov}°`} onChange={v=>{patchPrefs({fov:v});if(ready)eng.current?.setFov(v);}}/><Range label="環顧靈敏度" min={.3} max={2} step={.05} value={prefs.sensitivity} display={`${prefs.sensitivity.toFixed(2)}×`} onChange={v=>patchPrefs({sensitivity:v})}/><Toggle label="自然步行晃動" sub="關閉可減少鏡頭動態" on={prefs.bob} onChange={()=>patchPrefs({bob:!prefs.bob})}/></Fold><p className="panel-note">{mobile?'第三人稱可用雙指縮放調整鏡頭距離。':'按 C 隨時切換視角，滾輪調整第三人稱距離。'}</p></>}
        {panel==='quality'&&<><div className="quality-choices"><button className={prefs.quality==='low'?'active':''} aria-pressed={prefs.quality==='low'} onClick={()=>quality('low')}><span>PERFORMANCE</span><strong>流暢優先</strong><small>標準反射 / 精簡人群</small><Icon name={prefs.quality==='low'?'check':'graphics'} size={17}/></button><button className={prefs.quality==='high'?'active':''} aria-pressed={prefs.quality==='high'} onClick={()=>quality('high')}><span>CINEMATIC</span><strong>電影畫質</strong><small>高解析陰影 / 完整反射</small><Icon name={prefs.quality==='high'?'check':'graphics'} size={17}/></button><button className={`wide ${prefs.quality==='ultra'?'active':''}`} aria-pressed={prefs.quality==='ultra'} onClick={()=>{quality('ultra');if(prefs.upscale==='off')upscale('quality');}}><span>ULTRA / RTX DESKTOP</span><strong>極致桌機</strong><small>全部材質 / 4K 柔和陰影 / 滿載人潮</small><Icon name={prefs.quality==='ultra'?'check':'graphics'} size={17}/></button></div>
          {gpu.tier==='integrated'&&!mobile&&<p className="error-inline">目前使用的是 {gpu.name}。若電腦另有獨立顯示卡，請到 Windows「設定 → 系統 → 顯示器 → 圖形」將瀏覽器設為「高效能」後重新啟動。</p>}
          {prefs.quality!=='low'&&<Fold label="時域超解析" aside={<span className={`ray-status ${temporal?'enabled':''}`}>{temporal?`${hud.res||'ACTIVE'}`:'OFF'}</span>}><div className="segmented upscale">{([['off','關閉'],['native','原生 AA'],['quality','品質'],['balanced','平衡'],['performance','效能']] as [Upscale,string][]).map(([u,n])=><button key={u} aria-pressed={prefs.upscale===u} className={prefs.upscale===u?'active':''} onClick={()=>upscale(u)}>{n}</button>)}</div>{temporal&&<><Toggle label="動態解析度" sub={`超出 ${prefs.fps} FPS 預算時自動降低內部解析度`} on={prefs.dyn} onChange={()=>patchPrefs({dyn:!prefs.dyn})}/><Range label="銳利度" min={0} max={1} step={.05} value={prefs.sharp} display={`${Math.round(prefs.sharp*100)}%`} onChange={v=>patchPrefs({sharp:v})}/><Range label="體積光" min={0} max={2} step={.1} value={prefs.haze} display={prefs.haze===0?'關閉':`${prefs.haze.toFixed(1)}×`} onChange={v=>patchPrefs({haze:v})}/></>}<p className="technical-note">以較低解析度渲染，再用動態向量累積多幀細節重建，原理與 DLSS / FSR 2 相同。瀏覽器無法存取 NVIDIA NGX，因此這不是 NVIDIA DLSS。</p></Fold>}<Fold label="混合光線追蹤" aside={<span className={`ray-status ${ray==='on'?'enabled':''}`}>{ray==='building'?'BUILDING BVH':ray==='on'?'ACTIVE':'OPTIONAL'}</span>}><Toggle label="幾何光追間接光" sub={ray==='building'?'正在建立城市 BVH，加速結構僅需建立一次。':'RTAO + 單次反彈間接光'} on={ray==='on'} disabled={ray==='building'} onChange={async()=>{const on=ray!=='on';if(on&&prefs.quality==='low')patchPrefs({quality:'high'});setRay(on?'building':'off');await eng.current?.setRayTracing(on);setRay(eng.current?.rayState||'off');}}/><p className="technical-note">追蹤靜態 Sculta 幾何，搭配即時平面反射。開啟時域超解析時，結果會沿動態向量累積，移動中也能保持穩定。非硬體 RTX，亦非完整路徑追蹤；啟用後會增加 GPU 負載。</p>{ray==='error'&&<p className="error-inline">此裝置無法啟動光追，已保留標準電影渲染。</p>}</Fold><Fold label="影像調校"><Range label="曝光補償" min={-1} max={1} step={.05} value={prefs.exposure} display={`${prefs.exposure>0?'+':''}${prefs.exposure.toFixed(2)} EV`} onChange={v=>patchPrefs({exposure:v})}/><Range label="微光暈" min={0} max={.15} step={.01} value={prefs.bloom} display={prefs.bloom.toFixed(2)} onChange={v=>patchPrefs({bloom:v})}/><p className="technical-note">固定高閾值泛光，保留 LED 與招牌細節。</p></Fold><Fold label="效能"><div className="segmented"><button className={prefs.fps===30?'active':''} onClick={()=>patchPrefs({fps:30})}>30 FPS 上限</button><button className={prefs.fps===60?'active':''} onClick={()=>patchPrefs({fps:60})}>60 FPS 上限</button><button className={prefs.fps===120?'active':''} onClick={()=>patchPrefs({fps:120})}>120 FPS 上限</button></div><Toggle label="顯示即時 FPS" on={prefs.bits.performance} onChange={()=>bit('performance')}/><div className="render-info"><span>色調映射</span><b>ACES FILMIC</b><span>反射</span><b>PLANAR + IBL</b><span>抗鋸齒</span><b>{temporal?'TEMPORAL + CAS':prefs.quality==='low'?'MSAA 2×':'MSAA + FXAA'}</b><span>內部 / 輸出</span><b>{hud.res?`${hud.res} → ${hud.out}`:'--'}</b><span>顯示卡</span><b>{gpu.name||'--'}</b></div></Fold></>}
        {panel==='settings'&&<>{playing&&<button className="outline-action" onClick={togglePhoto}><Icon name="camera" size={17}/>啟動相片模式<Icon name="arrow" size={15}/></button>}<Fold label="顯示"><Toggle label="全螢幕漫步" on={full} onChange={()=>void fullScreen()}/></Fold><Fold label="聲音"><Toggle label="環境空間音效" sub="雨聲、腳步、車流與行人號誌" on={!prefs.muted} onChange={()=>{eng.current?.sound.start();patchPrefs({muted:!prefs.muted});}}/><Range label="主音量" min={0} max={1} step={.02} value={prefs.volume} display={`${Math.round(prefs.volume*100)}%`} onChange={v=>patchPrefs({volume:v})}/></Fold><Fold label="你的介面"><p className="technical-note">每項資訊皆可獨立隱藏，按 H 可全畫面淨空。</p>{[['location','目前地點'],['compass','方位提示'],['clock','時間與天氣'],['guide','操作提示']].map(([k,n])=><Toggle key={k} label={n} on={prefs.bits[k]} onChange={()=>bit(k)}/>)}<button className="outline-action" onClick={allHide}><Icon name="eyeOff" size={17}/>隱藏全部介面<kbd>H</kbd></button></Fold><Fold label="工具列項目">{TOOLS.map(t=><Toggle key={t.id} label={`${t.label}選項`} on={prefs.tools[t.id]} onChange={()=>setPrefs(p=>({...p,tools:{...p.tools,[t.id]:!p.tools[t.id]}}))}/>)}</Fold><div className="panel-links"><button onClick={()=>setPanel('help')}>操作指南<Icon name="arrow" size={16}/></button><button onClick={()=>setPanel('about')}>關於這座城市<Icon name="arrow" size={16}/></button><button onClick={()=>{const base=preset();setPrefs({...defaults,...base});if(ready){eng.current?.setSeason(defaults.season);eng.current?.setHour(defaults.hour);eng.current?.setQuality(base.quality);eng.current?.setUpscale(base.upscale);eng.current?.setFov(defaults.fov);}notify('已還原預設體驗設定。');}}><span>還原預設設定</span><Icon name="reset" size={16}/></button></div></>}
        {panel==='help'&&<><p className="panel-intro">不必趕路，這裡沒有任務。</p>{mobile?<div className="touch-guide"><div className="phone-outline"><span>移動</span><i/><span>環顧</span><Icon name="view" size={28}/></div><p>左手在畫面左側拖曳移動；右手在右側滑動環顧。搖桿僅在觸碰時出現。</p></div>:<div className="key-guide">{tips.map(([k,v])=><div key={k}><kbd>{k}</kbd><span>{v}</span></div>)}</div>}<Fold label="小提醒"><p className="about-copy">點擊街景可鎖定滑鼠，按 ESC 釋放後即可操作選單。四個地標彼此連通，你可以直接走過去。亮著燈的店面都能走進去，靠近自動門就會打開；拉下鐵捲門的店今天公休。行人與車輛會依號誌交替通行。</p></Fold><button className="outline-action" onClick={()=>{setPanel(null);if(!playing)begin();}}>開始探索<Icon name="arrow" size={18}/></button></>}
        {panel==='about'&&<><div className="about-brand"><CrossingMark size={37}/><span>SHIBUYA<small>IMMERSIVE</small></span></div><p className="about-copy">一個以東京澀谷街區為靈感的瀏覽器即時 3D 漫步體驗。四個地標、四季與二十四小時，留給你慢慢探索。</p><Fold label="城市與渲染"><p className="about-copy">建築與場景道具由 Sculta（sculta-3d）生成，使用公開地理輪廓與街景研究重建。這是風格化模擬，不是實景攝影、UE5 原生遊戲或測量級數位孿生。</p><p className="technical-note">PBR 掃描材質、體積光照探針、級聯陰影、平面反射、可選 BVH 光追間接光，以及 ACES 色調映射。</p></Fold><Fold label="資料與致謝"><div className="credit-links"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">地圖 © OpenStreetMap contributors <Icon name="arrow" size={14}/></a><a href="https://polyhaven.com/license" target="_blank" rel="noreferrer">PBR 材質 / Poly Haven (CC0) <Icon name="arrow" size={14}/></a><a href="https://github.com/wrong-nebula/sculta" target="_blank" rel="noreferrer">Sculta 3D 建模引擎 <Icon name="arrow" size={14}/></a><a href="https://www.tokyu.co.jp/history/chapter07_5_1/" target="_blank" rel="noreferrer">街區研究 / 東急歷史資料 <Icon name="arrow" size={14}/></a></div><p className="technical-note">廣告與店舖內景為原創視覺素材。環境音由 Web Audio 即時合成。字體採 SIL Open Font License。</p></Fold></>}
      </div>
      <div className="panel-foot"><span className="small-dot"/>你的設定，自動保留。<button onClick={()=>setPanel(null)}>收合<Icon name="down" size={12}/></button></div>
    </aside>}

    {playing&&paused&&!hidden&&<div className="pause-backdrop"><section className="pause-menu" aria-label="暫停選單"><span className="panel-eyebrow">TAKE YOUR TIME</span><h2>城市會等你。</h2><p>暫停一下，再繼續下一段漫步。</p><button className="enter-button" onClick={()=>togglePause(false)}><span>繼續漫步<small>BACK TO THE CITY</small></span><Icon name="arrow" size={22}/></button><button onClick={()=>{togglePause(false);openPanel('settings');}}>體驗設定<Icon name="settings" size={17}/></button><button onClick={()=>{togglePause(false);travel('scramble');}}>回到澀谷十字路口<Icon name="reset" size={17}/></button><button onClick={()=>{eng.current!.started=false;eng.current!.photo=false;eng.current!.pause(false);eng.current!.player.enabled=false;setPlaying(false);setPaused(false);setPhoto(false);}}>返回主畫面<Icon name="chevron" size={17}/></button></section></div>}
    {toast&&!hidden&&<div className="toast" role="status" key={toast}><Icon name="check" size={15}/>{toast}</div>}
    {error&&<div className="error-screen" role="alert"><CrossingMark size={42}/><h2>暫時無法進入城市</h2><p>{error}</p><button className="enter-button" onClick={()=>location.reload()}><span>重新載入<small>TRY AGAIN</small></span><Icon name="reset" size={20}/></button></div>}
  </main>;
}
