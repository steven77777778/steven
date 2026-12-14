import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import * as TX from './textures.js';
import { litMaterials } from './registry.js';
import { Track, SURF } from './track.js';
import { Environment } from './environment.js';
import { buildScenery } from './scenery.js';
import { CarModel } from './car.js';
import { Vehicle } from './physics.js';
import { CameraRig, CAM_MODES } from './camera.js';
import { Post } from './post.js';
import { CarAudio } from './audio.js';
import { Input } from './input.js';
import { Hud, fmt } from './hud.js';
import { Effects } from './effects.js';
import { bakeStatic } from './bake.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('eifelring.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('eifelring.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};

const coarse = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
if (coarse) document.body.classList.add('touchui');
const QUALITY = {
  low: { pr: 0.75, shadow: 1024, csmFar: 260, trees: 3500, terrainSeg: 220, tex: 512 },
  medium: { pr: 1, shadow: 2048, csmFar: 450, trees: 7000, terrainSeg: 300, tex: 1024 },
  high: { pr: 1.5, shadow: 2048, csmFar: 700, trees: 11000, terrainSeg: 380, tex: 1024 }
};
const qName = store.get('quality', coarse ? 'low' : 'medium');
const quality = QUALITY[qName] || QUALITY.medium;
const settings = Object.assign({
  blur: true, ca: true, bloom: true, shake: true, dynFov: true, hud: true,
  tc: true, abs: true, steer: true, autoGear: true, time: 15.5, timeFlow: false, volume: 0.7, cam: 0,
  steerMode: 'drag', steerSens: 1
}, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);

const frame = () => new Promise(r => requestAnimationFrame(() => r()));
async function progress(txt, f) { $('loadTxt').textContent = txt; $('loadBar').style.width = (f * 100) + '%'; await frame(); await frame(); }

async function boot() {
  await progress('建立渲染器…', 0.05);
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pr));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  TX.setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.05, 9000);

  await progress('生成賽道與路緣石…', 0.15);
  const track = new Track();
  track.buildMeshes(quality);
  scene.add(track.group);

  await progress('天空與光照…', 0.35);
  const env = new Environment(renderer, scene, quality);

  await progress('雕塑地形…', 0.45);
  env.buildTerrain(track);

  await progress('看台、維修區與周邊建築…', 0.62);
  const scenery = buildScenery(scene, track, env);

  await progress('種植艾菲爾森林…', 0.72);
  env.buildForest(track, scenery.exclusions);

  await progress('合併靜態幾何…', 0.8);
  const baked = bakeStatic(scene, new Set([env.sky]));
  console.log('static meshes merged', baked);

  await progress('組裝賽車…', 0.85);
  const model = new CarModel();
  scene.add(model.root);
  const veh = new Vehicle(track);
  Object.assign(veh.assist, { tc: settings.tc, abs: settings.abs, steer: settings.steer, autoGear: settings.autoGear });

  // cascaded shadow maps for the sun
  const csm = new CSM({
    maxFar: quality.csmFar, cascades: 3, mode: 'practical', parent: scene, shadowMapSize: quality.shadow,
    lightDirection: new THREE.Vector3(-1, -1, -1).normalize(), camera, lightIntensity: 3, lightMargin: 250, lightFar: 2500
  });
  csm.fade = true;
  for (const l of csm.lights) { l.shadow.bias = -0.000012; l.shadow.normalBias = 0.025; }
  for (const m of litMaterials) {
    csm.setupMaterial(m);
    if (m.userData.patch) {
      const base = m.onBeforeCompile, patch = m.userData.patch;
      m.onBeforeCompile = (sh, r) => { base(sh, r); patch(sh); };
      m.customProgramCacheKey = () => 'patched-' + m.uuid;
    }
  }
  env.csm = csm;
  env.setTime(settings.time);
  csm.updateFrustums();

  const rig = new CameraRig(camera, track);
  rig.set(settings.cam || 0);
  const post = new Post(renderer, scene, camera, quality);
  const fx = new Effects(scene);
  const audio = new CarAudio(); audio.setVolume(settings.volume);
  const input = new Input();
  const hud = new Hud(track);

  await progress('編譯著色器…', 0.93);
  model.root.position.set(veh.x, veh.y, veh.z);
  model.root.rotation.set(0, veh.hdg, 0, 'YXZ');
  camera.position.set(veh.x + 8, veh.y + 4, veh.z + 8);
  camera.lookAt(veh.x, veh.y, veh.z);
  camera.updateMatrixWorld();
  csm.update();
  renderer.compile(scene, camera);
  post.draw(0.016, 0, settings);

  // ------------------------------------------------------------ race state
  const N = track.N;
  const race = {
    phase: 'intro', lap: 0, lapTime: 0, last: null, best: store.get('best', null), invalid: false, delta: null,
    sectorState: ['', '', ''], sectorStart: 0, sectorBest: store.get('sectors', [null, null, null]), sector: 0,
    trace: new Float32Array(N).fill(-1), bestTrace: null, prevS: 0, lightsT: 0, goT: 0
  };
  const bt = store.get('bestTrace', null);
  if (bt && bt.length === N) race.bestTrace = Float32Array.from(bt);
  const secIdx = [Math.floor(N / 3), Math.floor(2 * N / 3)];

  function startLights() {
    veh.reset(0, -40);
    fx.clear();
    race.phase = 'lights'; race.lightsT = 0; race.lap = 0; race.lapTime = 0; race.invalid = false; race.delta = null;
    race.goT = 5 + 0.4 + Math.random() * 1.6;
    veh.held = true;
    hud.message('準備起跑<small>五燈熄滅即出發 · 按住油門保持轉速</small>', 3);
  }

  function crossLine() {
    if (race.lap > 0) {
      const t = race.lapTime;
      race.last = t;
      const valid = !race.invalid;
      if (valid && (race.best == null || t < race.best)) {
        race.best = t; race.bestTrace = race.trace.slice();
        store.set('best', t); store.set('bestTrace', Array.from(race.bestTrace));
        hud.message(`${fmt(t)}<small>個人最佳圈速！</small>`, 3.5);
      } else hud.message(`${fmt(t)}<small>${valid ? '單圈時間' : '本圈因超出賽道界限不計'}</small>`, 3);
    }
    race.lap++; race.lapTime = 0; race.invalid = false; race.trace.fill(-1); race.sector = 0; race.sectorStart = 0;
    race.sectorState = ['', '', ''];
  }

  function updateRace(dt) {
    if (race.phase === 'lights') {
      race.lightsT += dt;
      const n = Math.min(5, Math.floor(race.lightsT));
      hud.lights(race.lightsT >= race.goT ? 0 : n);
      track.startLights.forEach((m, i) => { m.emissiveIntensity = (race.lightsT < race.goT && i < n) ? 6 : 0; });
      if (race.lightsT >= race.goT) {
        race.phase = 'running'; veh.held = false;
        hud.message('出發！', 1.4);
        setTimeout(() => hud.lights(-1), 1200);
      }
      return;
    }
    if (race.phase !== 'running') return;
    const s = veh.q.s, L = track.length;
    // crossing the line forward
    if (race.prevS > L - 60 && s < 60) crossLine();
    else if (race.prevS < 60 && s > L - 60 && race.lap > 0) race.invalid = true; // went backwards over line
    race.prevS = s;
    if (race.lap > 0) {
      race.lapTime += dt;
      const i = veh.q.i;
      if (race.trace[i] < 0) race.trace[i] = race.lapTime;
      if (race.bestTrace && race.bestTrace[i] >= 0) race.delta = race.lapTime - race.bestTrace[i];
      // sectors
      const sec = i >= secIdx[1] ? 2 : i >= secIdx[0] ? 1 : 0;
      if (sec > race.sector && sec === race.sector + 1) {
        const st = race.lapTime - race.sectorStart;
        const b = race.sectorBest[race.sector];
        race.sectorState[race.sector] = race.invalid ? 'y' : (b == null || st < b) ? 'p' : 'g';
        if (!race.invalid && (b == null || st < b)) { race.sectorBest[race.sector] = st; store.set('sectors', race.sectorBest); }
        race.sector = sec; race.sectorStart = race.lapTime;
      }
      // track limits: all four wheels beyond the kerbs
      let out = 0; for (let k = 0; k < 4; k++) if (veh.surf[k] !== SURF.ROAD && veh.surf[k] !== SURF.KERB) out++;
      if (out === 4 && veh.speed > 5) {
        if (!race.invalid) { race.invalid = true; hud.warn(true); setTimeout(() => hud.warn(false), 2200); }
      }
    }
  }

  // ------------------------------------------------------------ UI wiring
  const startEl = $('start'), menuEl = $('menu');
  $('qualitySel').value = qName; $('qualitySel2').value = qName;
  const reloadQ = (e) => { store.set('quality', e.target.value); location.reload(); };
  $('qualitySel').onchange = reloadQ; $('qualitySel2').onchange = reloadQ;

  const camBtns = $('camBtns');
  CAM_MODES.forEach((c, i) => {
    const b = document.createElement('button'); b.textContent = c.name; b.id = 'cam_' + c.id;
    b.onclick = () => { setCam(i); };
    camBtns.appendChild(b);
  });
  function setCam(i) {
    const c = rig.set(i); settings.cam = i; saveSettings();
    model.setCockpitView(c.id === 'cockpit');
    hud.camera(c.name);
    [...camBtns.children].forEach((b, n) => b.style.borderColor = n === i ? 'var(--accent)' : '');
  }
  const bindCheck = (id, key, after) => {
    const el = $(id); el.checked = !!settings[key];
    el.onchange = () => { settings[key] = el.checked; saveSettings(); after && after(); };
  };
  const applyAssist = () => Object.assign(veh.assist, { tc: settings.tc, abs: settings.abs, steer: settings.steer, autoGear: settings.autoGear });
  bindCheck('oTC', 'tc', applyAssist); bindCheck('oABS', 'abs', applyAssist); bindCheck('oSteer', 'steer', applyAssist); bindCheck('oGear', 'autoGear', applyAssist);
  bindCheck('oBlur', 'blur'); bindCheck('oCA', 'ca'); bindCheck('oBloom', 'bloom'); bindCheck('oShake', 'shake'); bindCheck('oFov', 'dynFov');
  bindCheck('oHud', 'hud', () => hud.el.classList.toggle('on', settings.hud && race.phase !== 'intro'));
  bindCheck('timeFlow', 'timeFlow');
  const timeR = $('timeR');
  const showTime = () => { const h = Math.floor(settings.time), m = Math.floor((settings.time - h) * 60); $('timeLbl').textContent = ` · ${h}:${String(m).padStart(2, '0')}`; };
  timeR.value = settings.time; showTime();
  timeR.oninput = () => { settings.time = parseFloat(timeR.value); env.setTime(settings.time); showTime(); saveSettings(); };
  const volR = $('volR'); volR.value = settings.volume;
  volR.oninput = () => { settings.volume = parseFloat(volR.value); audio.setVolume(settings.volume); saveSettings(); };

  // touch steering options
  const touchEl = $('touch');
  const steerSels = [...document.querySelectorAll('.steerSel')];
  const applySteerMode = () => {
    touchEl.classList.toggle('buttons', settings.steerMode === 'buttons');
    touchEl.querySelector('.steerhint').textContent = settings.steerMode === 'tilt' ? '左右傾斜手機轉向' : '左側按住並左右滑動轉向';
    steerSels.forEach(el => el.value = settings.steerMode);
  };
  steerSels.forEach(el => el.onchange = () => {
    settings.steerMode = el.value; saveSettings(); applySteerMode();
    if (el.value === 'tilt') input.enableTilt().then(ok => { if (!ok) { settings.steerMode = 'drag'; saveSettings(); applySteerMode(); } });
  });
  applySteerMode();
  const sensR = $('sensR'); sensR.value = settings.steerSens;
  sensR.oninput = () => { settings.steerSens = parseFloat(sensR.value); saveSettings(); };
  input.bindTouch(touchEl, { mode: () => settings.steerMode, sens: () => settings.steerSens });
  $('tDrs').onclick = () => { input.touch.drs = !input.touch.drs; };

  let paused = false;
  function openMenu() {
    if (race.phase === 'intro') return;
    paused = !paused; menuEl.classList.toggle('on', paused); if (paused) showTime();
    input.resetTouch();
  }
  $('resume').onclick = () => { paused = false; menuEl.classList.remove('on'); };
  $('restart').onclick = () => { paused = false; menuEl.classList.remove('on'); startLights(); };
  $('go').onclick = () => {
    audio.start();
    startEl.classList.remove('on');
    hud.el.classList.toggle('on', settings.hud);
    setCam(settings.cam || 0);
    if (coarse) {
      touchEl.classList.add('on'); $('touchbtns').classList.add('on'); document.body.classList.add('playing');
      if (settings.steerMode === 'tilt') input.enableTilt();
      // landscape fullscreen where the browser allows it
      const de = document.documentElement;
      if (de.requestFullscreen && !document.fullscreenElement) {
        de.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
      }
    }
    startLights();
  };
  $('tCam').onclick = () => setCam((rig.mode + 1) % CAM_MODES.length);
  $('tMenu').onclick = () => openMenu();
  $('tReset').onclick = () => input.emit('reset');
  input.on('up', () => { if (!veh.assist.autoGear || veh.gear < 1) veh.shiftUp(); else veh.shiftUp(); });
  input.on('down', () => veh.shiftDown());
  input.on('camera', () => setCam((rig.mode + 1) % CAM_MODES.length));
  for (let i = 0; i < 5; i++) input.on('cam' + (i + 1), () => setCam(i));
  input.on('reset', () => { if (race.phase === 'running') { veh.reset(veh.q.i, 0); race.invalid = race.lap > 0 ? true : race.invalid; } });
  input.on('menu', openMenu);
  input.on('hud', () => { settings.hud = !settings.hud; $('oHud').checked = settings.hud; hud.el.classList.toggle('on', settings.hud); saveSettings(); });
  input.on('time', () => { settings.time = settings.time >= 20.5 ? 6 : settings.time + 1; timeR.value = settings.time; env.setTime(settings.time); showTime(); saveSettings(); });

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    post.setSize(innerWidth, innerHeight);
    csm.updateFrustums();
  });

  // ------------------------------------------------------------ loop
  const clock = new THREE.Clock();
  let acc = 0, introT = 0;
  const STEP = 1 / 240;
  const tDrs = $('tDrs');
  function loop() {
    requestAnimationFrame(loop);
    if (coarse) tDrs.classList.toggle('on', !!input.touch.drs);
    const dt = Math.min(0.05, clock.getDelta());
    const inp = input.update(dt);
    if (!paused) {
      if (race.phase === 'running' || race.phase === 'lights') {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 12) { veh.step(STEP, inp); acc -= STEP; n++; }
        if (n === 12) acc = 0;
        veh.throttle = inp.throttle; veh.brake = inp.brake; veh.steerInput = inp.steer;
        updateRace(dt);
      }
      if (settings.timeFlow) {
        settings.time += dt / 60;
        if (settings.time > 21) settings.time = 5.5;
        env.setTime(settings.time);
        if (menuEl.classList.contains('on')) { timeR.value = settings.time; showTime(); }
      }
    }
    // car pose
    model.root.position.set(veh.x, veh.y, veh.z);
    model.root.rotation.set(veh.pitch, veh.hdg, 0, 'YXZ');
    const vis = {
      steerAngle: veh.steerAngle, wheelOmega: paused ? [0, 0, 0, 0] : veh.wheelOmega, wheelLift: veh.wheelLift,
      bodyPitch: veh.bodyPitch, bodyRoll: veh.bodyRoll,
      bodyHeave: veh.bodyHeave + (veh.offTrack ? (Math.random() - 0.5) * 0.02 * Math.min(1, veh.speed / 20) : 0) + (veh.kerbHit ? Math.sin(performance.now() * 0.12) * 0.008 : 0),
      steerInput: veh.steer, drs: veh.drs, rpm: veh.rpm, gear: veh.gear, speed: veh.speed, harvest: veh.harvest,
      lapStr: race.lap > 0 ? fmt(race.lapTime) : ''
    };
    model.update(paused ? 0 : dt, vis);

    const impactNow = veh.impact;
    // camera
    let camChanged;
    if (race.phase === 'intro') {
      introT += dt;
      const a = introT * 0.12;
      const r = 9 + Math.sin(introT * 0.21) * 2.5;
      camera.position.set(veh.x + Math.sin(a) * r, veh.y + 1.6 + Math.sin(introT * 0.3) * 0.8, veh.z + Math.cos(a) * r);
      camera.lookAt(veh.x, veh.y + 0.5, veh.z);
      camera.fov = 42; camera.near = 0.1; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      camChanged = introT < 0.1;
    } else {
      camChanged = rig.update(paused ? 0 : dt, model.root, veh, settings);
    }
    if (camChanged || settings.dynFov) csm.updateFrustums();
    csm.update();
    env.update(dt, camera);
    if (!paused) {
      fx.update(dt, veh, env.sunIntensity / 3.4);
      audio.update(dt, veh, rig.current.id);
    }
    if (impactNow > 3 && !paused) audio.thump(impactNow);
    scenery.update(dt, race.phase === 'running' && veh.speed > 60 ? 1 : 0.25);
    post.draw(dt, race.phase === 'intro' ? 0 : veh.speed, settings);
    if (race.phase !== 'intro') hud.update(dt, Object.assign(veh, { throttle: veh.throttle ?? 0 }), race, veh.assist);
  }

  await progress('完成', 1);
  $('loading').style.opacity = 0;
  setTimeout(() => $('loading').remove(), 700);
  startEl.classList.add('on');
  loop();

  // expose for debugging/tests
  window.__sim = { veh, race, track, rig, env, camera, renderer, setCam, startLights, settings, input, scene, post, csm, model };
}

boot().catch(err => {
  console.error(err);
  $('loadTxt').textContent = '載入失敗：' + (err && err.message ? err.message : err);
});
