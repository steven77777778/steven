// HUD: lap timing, minimap, dash, telemetry (inputs, g-meter, tyre usage, balance).
const $ = (id) => document.getElementById(id);

export function fmt(t) {
  if (t == null || !isFinite(t)) return '—';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export class Hud {
  constructor(track) {
    this.track = track;
    this.el = $('hud');
    this.rpm = [];
    const bar = $('rpmbar');
    for (let i = 0; i < 15; i++) { const d = document.createElement('i'); bar.appendChild(d); this.rpm.push(d); }
    this.tyres = [...document.querySelectorAll('#tyres i')];
    this.sectors = [...document.querySelectorAll('#sectors i')];
    this.map = $('map').getContext('2d');
    this.g = $('gmeter').getContext('2d');
    this.msgT = 0; this.camT = 0; this.acc = 0; this.frames = 0; this.fpsT = 0;
    this.buildMap();
  }

  buildMap() {
    const T = this.track;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < T.N; i++) { minX = Math.min(minX, T.px[i]); maxX = Math.max(maxX, T.px[i]); minZ = Math.min(minZ, T.pz[i]); maxZ = Math.max(maxZ, T.pz[i]); }
    const W = 400, H = 360, pad = 24;
    const sc = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxZ - minZ));
    const ox = (W - (maxX - minX) * sc) / 2, oz = (H - (maxZ - minZ) * sc) / 2;
    this.mp = (x, z) => [ox + (x - minX) * sc, oz + (z - minZ) * sc];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => { g.beginPath(); for (let i = 0; i <= T.N; i += 2) { const [x, y] = this.mp(T.px[i % T.N], T.pz[i % T.N]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
    path(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 12; g.stroke();
    path(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 6; g.stroke();
    // elevation tint
    for (let i = 0; i < T.N; i += 2) {
      const j = (i + 2) % T.N;
      const e = (T.py[i] + 50) / 65;
      const [x1, y1] = this.mp(T.px[i], T.pz[i]), [x2, y2] = this.mp(T.px[j], T.pz[j]);
      g.strokeStyle = `hsl(${180 - e * 160},70%,${45 + e * 10}%)`; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    // start line
    const [sx, sy] = this.mp(T.px[0], T.pz[0]);
    g.fillStyle = '#fff'; g.fillRect(sx - 2, sy - 9, 4, 18);
    // corner numbers
    g.font = '700 15px "Titillium Web", sans-serif'; g.fillStyle = 'rgba(255,255,255,.75)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    T.turns.forEach((cn, n) => {
      const i = cn.apex, sg = cn.dir > 0 ? -1 : 1;
      const [x, y] = this.mp(T.px[i] + T.nx[i] * sg * 70, T.pz[i] + T.nz[i] * sg * 70);
      g.fillText(String(n + 1), x, y);
    });
    this.mapBase = c;
  }

  message(html, secs = 2.5) { $('msg').innerHTML = html; $('msg').style.opacity = 1; this.msgT = secs; }
  camera(name) { $('camname').textContent = name; $('camname').style.opacity = 1; this.camT = 1.6; }
  lights(n) {
    const els = document.querySelectorAll('#lights i');
    els.forEach((e, i) => e.classList.toggle('on', i < n));
    $('lights').style.opacity = n >= 0 ? 1 : 0;
  }
  warn(on) { $('warn').style.opacity = on ? 1 : 0; }

  update(dt, v, race, assist) {
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) { $('fps').textContent = `${Math.round(this.frames / this.fpsT)} fps`; this.frames = 0; this.fpsT = 0; }
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) $('msg').style.opacity = 0; }
    if (this.camT > 0) { this.camT -= dt; if (this.camT <= 0) $('camname').style.opacity = 0; }
    this.acc += dt;
    if (this.acc < 1 / 30) return;
    this.acc = 0;
    // dash
    $('speed').firstChild.nodeValue = String(Math.round(v.speed * 3.6));
    $('gear').textContent = v.gear < 0 ? 'R' : v.gear === 0 ? 'N' : v.gear;
    const f = (v.rpm - 8000) / (12100 - 8000);
    const flash = v.rpm > 12050 && Math.floor(performance.now() / 80) % 2;
    this.rpm.forEach((d, i) => {
      const on = f * 15 > i;
      d.style.background = flash ? '#3d7bff' : on ? (i < 5 ? '#36e27e' : i < 10 ? '#ff3b3b' : '#9b6bff') : 'rgba(255,255,255,.12)';
    });
    $('aTC').classList.toggle('on', assist.tc);
    $('aABS').classList.toggle('on', assist.abs);
    $('aDRS').classList.toggle('on', v.drs);
    // timing
    $('lapnum').textContent = race.lap > 0 ? `第 ${race.lap} 圈` : '第 0 圈 · 暖胎圈';
    $('laptime').textContent = fmt(race.lap > 0 ? race.lapTime : 0);
    $('laptime').classList.toggle('invalid', race.invalid);
    $('last').textContent = fmt(race.last);
    $('best').textContent = fmt(race.best);
    const dl = $('delta');
    if (race.delta == null) { dl.textContent = '—'; dl.style.color = ''; }
    else { dl.textContent = (race.delta >= 0 ? '+' : '−') + Math.abs(race.delta).toFixed(2); dl.style.color = race.delta > 0 ? '#ff6b6b' : '#36e27e'; }
    this.sectors.forEach((s, i) => { s.className = race.sectorState[i] || ''; });
    // inputs
    document.querySelector('#bT i').style.height = (v.throttle * 100) + '%';
    document.querySelector('#bB i').style.height = (v.brake * 100) + '%';
    document.querySelector('#steerbar i').style.left = `calc(${50 - v.steer * 48}% - 2px)`;
    // tyres: colour by grip usage, red when sliding
    const order = [0, 1, 2, 3]; // FL FR RL RR -> grid (left col = car left)
    order.forEach((k, n) => {
      const u = v.usage[k], s = v.slip[k];
      let c;
      if (s > 0.15) c = '#ff3b3b';
      else if (u > 0.92) c = '#ffb020';
      else if (u > 0.7) c = '#ffe27a';
      else c = `rgba(${140 + u * 100},${170 + u * 60},${190 - u * 60},1)`;
      this.tyres[n].style.background = c;
      this.tyres[n].style.transform = `scaleY(${0.75 + Math.min(1.6, v.Fz[k] / 4500) * 0.25})`;
    });
    const bal = v.balance;
    const usageF = Math.max(v.usage[0], v.usage[1]), usageR = Math.max(v.usage[2], v.usage[3]);
    const be = $('balance');
    if (v.speed > 8 && bal < -0.03 && usageF > 0.9) { be.textContent = '轉向不足 UNDERSTEER'; be.style.color = '#ffb020'; }
    else if (v.speed > 8 && bal > 0.03 && usageR > 0.9) { be.textContent = '轉向過度 OVERSTEER'; be.style.color = '#ff4f4f'; }
    else { be.textContent = ''; }
    // g-meter
    const g = this.g, R = 80;
    g.clearRect(0, 0, 192, 192);
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2;
    for (const r of [1, 2, 3, 4, 5]) { g.beginPath(); g.arc(96, 96, R * r / 5, 0, Math.PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(16, 96); g.lineTo(176, 96); g.moveTo(96, 16); g.lineTo(96, 176); g.stroke();
    const gx = -v.ay / 9.81, gy = -v.ax / 9.81;
    g.fillStyle = '#22d3c5'; g.beginPath(); g.arc(96 + gx / 5 * R, 96 + gy / 5 * R, 9, 0, Math.PI * 2); g.fill();
    $('gval').textContent = `${Math.hypot(gx, gy).toFixed(1)} G`;
    // minimap
    const m = this.map;
    m.clearRect(0, 0, 400, 360);
    m.drawImage(this.mapBase, 0, 0);
    const [x, y] = this.mp(v.x, v.z);
    m.save(); m.translate(x, y); m.rotate(-v.hdg + Math.PI);
    m.fillStyle = '#ff4f1f'; m.strokeStyle = '#fff'; m.lineWidth = 2.5;
    m.beginPath(); m.moveTo(0, -12); m.lineTo(8, 9); m.lineTo(-8, 9); m.closePath(); m.fill(); m.stroke();
    m.restore();
  }
}
