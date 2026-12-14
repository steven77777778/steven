// Synthesised audio: turbo-hybrid V6 engine, turbo whistle, tyre squeal, wind, kerb rumble, impacts.
export class CarAudio {
  constructor() { this.ctx = null; this.volume = 0.7; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    const master = this.master = ctx.createGain();
    master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);

    // noise buffer
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.start(); return s; };

    // engine: detuned saws + sub through a soft clipper and resonant low-pass
    this.eng = ctx.createGain(); this.eng.gain.value = 0;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.2); }
    shaper.curve = curve;
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.Q.value = 2.2;
    const pre = ctx.createGain(); pre.gain.value = 0.5;
    this.oscs = [];
    const mk = (type, mul, g) => { const o = ctx.createOscillator(); o.type = type; const gg = ctx.createGain(); gg.gain.value = g; o.connect(gg).connect(pre); o.start(); this.oscs.push([o, mul]); };
    mk('sawtooth', 1, 0.5); mk('sawtooth', 1.005, 0.35); mk('square', 0.5, 0.35); mk('sawtooth', 2, 0.18); mk('triangle', 3, 0.12);
    pre.connect(shaper).connect(this.engFilter).connect(this.eng).connect(master);
    // exhaust rasp: band-passed noise amplitude-modulated by firing frequency
    this.rasp = ctx.createGain(); this.rasp.gain.value = 0;
    const rn = noise(); const rbp = ctx.createBiquadFilter(); rbp.type = 'bandpass'; rbp.frequency.value = 2400; rbp.Q.value = 0.8;
    rn.connect(rbp).connect(this.rasp).connect(master);

    // turbo whistle
    this.turbo = ctx.createOscillator(); this.turbo.type = 'sine';
    this.turboG = ctx.createGain(); this.turboG.gain.value = 0;
    this.turbo.connect(this.turboG).connect(master); this.turbo.start();

    // tyres
    this.tyreG = ctx.createGain(); this.tyreG.gain.value = 0;
    const tn = noise(); this.tyreBP = ctx.createBiquadFilter(); this.tyreBP.type = 'bandpass'; this.tyreBP.frequency.value = 950; this.tyreBP.Q.value = 7;
    tn.connect(this.tyreBP).connect(this.tyreG).connect(master);
    // wind
    this.windG = ctx.createGain(); this.windG.gain.value = 0;
    const wn = noise(); this.windLP = ctx.createBiquadFilter(); this.windLP.type = 'lowpass'; this.windLP.frequency.value = 600;
    wn.connect(this.windLP).connect(this.windG).connect(master);
    // kerb rumble & gravel
    this.kerbO = ctx.createOscillator(); this.kerbO.type = 'square'; this.kerbO.frequency.value = 30;
    this.kerbG = ctx.createGain(); this.kerbG.gain.value = 0;
    const kl = ctx.createBiquadFilter(); kl.type = 'lowpass'; kl.frequency.value = 180;
    this.kerbO.connect(kl).connect(this.kerbG).connect(master); this.kerbO.start();
    this.gravelG = ctx.createGain(); this.gravelG.gain.value = 0;
    const gn = noise(); const gl = ctx.createBiquadFilter(); gl.type = 'lowpass'; gl.frequency.value = 500;
    gn.connect(gl).connect(this.gravelG).connect(master);
    this.nb = nb;
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  thump(strength) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.nb;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.min(1.2, strength * 0.08), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 0.6);
  }
  pop() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.nb;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 300 + Math.random() * 500; f.Q.value = 1.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + 0.1);
  }

  update(dt, v, camMode) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = 0.03;
    const rpm = v.rpm, thr = v.throttle;
    const f = rpm / 60 * 1.5; // V6: 3 firing events per rev → use half-order fundamental for growl
    for (const [o, mul] of this.oscs) o.frequency.setTargetAtTime(f * mul, t, 0.012);
    const inCar = camMode === 'cockpit' || camMode === 'tcam';
    const load = 0.35 + thr * 0.65;
    this.engFilter.frequency.setTargetAtTime(500 + rpm * 0.18 * load + (inCar ? 0 : 900), t, k);
    this.eng.gain.setTargetAtTime((0.1 + 0.2 * load) * (camMode === 'tv' ? 0.45 : 1), t, k);
    this.rasp.gain.setTargetAtTime(thr * 0.05 * (rpm / 12000), t, k);
    this.turbo.frequency.setTargetAtTime(2600 + rpm * 0.32, t, 0.08);
    this.turboG.gain.setTargetAtTime(thr * 0.012 * Math.min(1, rpm / 9000), t, 0.1);
    let slip = 0; for (let i = 0; i < 4; i++) slip = Math.max(slip, v.slip[i]);
    const sp = v.speed;
    this.tyreG.gain.setTargetAtTime(Math.min(0.35, slip * 0.5) * Math.min(1, sp / 8), t, 0.04);
    this.tyreBP.frequency.setTargetAtTime(800 + slip * 400, t, 0.05);
    this.windG.gain.setTargetAtTime(Math.min(0.3, (sp / 90) ** 2 * 0.28), t, 0.1);
    this.windLP.frequency.setTargetAtTime(300 + sp * 12, t, 0.1);
    this.kerbO.frequency.setTargetAtTime(Math.max(12, sp / 1.5), t, 0.02);
    this.kerbG.gain.setTargetAtTime(v.kerbHit ? 0.5 * Math.min(1, sp / 20) : 0, t, 0.02);
    this.gravelG.gain.setTargetAtTime(v.offTrack ? Math.min(0.4, sp / 40) : 0, t, 0.05);
    // overrun pops when lifting at high rpm
    if (thr < 0.05 && rpm > 8500 && Math.random() < dt * 9) this.pop();
  }
}
