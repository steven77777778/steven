// Keyboard, gamepad and touch input.
export class Input {
  constructor() {
    this.keys = new Set();
    this.out = { throttle: 0, brake: 0, steer: 0, drs: false, analog: false };
    this.handlers = {};
    this.touch = { left: 0, right: 0, gas: 0, brake: 0, stick: null };
    this.tiltAngle = 0;
    this.padPrev = [];
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.fire(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  on(name, fn) { this.handlers[name] = fn; }
  emit(name) { this.handlers[name] && this.handlers[name](); }
  fire(code) {
    const map = {
      KeyE: 'up', ShiftLeft: 'up', KeyQ: 'down', ControlLeft: 'down', KeyC: 'camera', KeyR: 'reset',
      Escape: 'menu', KeyP: 'menu', KeyH: 'hud', KeyT: 'time', Digit1: 'cam1', Digit2: 'cam2', Digit3: 'cam3', Digit4: 'cam4', Digit5: 'cam5'
    };
    if (map[code]) this.emit(map[code]);
  }
  // Touch controls: one full-screen layer, zones resolved from each pointer's
  // current position (so a thumb can slide from throttle to brake).
  bindTouch(root, opts) {
    this.touchOpts = opts; // { mode: () => 'drag'|'buttons'|'tilt', sens: () => number }
    this.pointers = new Map();
    const pads = { gas: root.querySelector('[data-pad=gas]'), brake: root.querySelector('[data-pad=brake]'),
      left: root.querySelector('[data-pad=left]'), right: root.querySelector('[data-pad=right]') };
    const base = root.querySelector('.stickbase'), knob = root.querySelector('.stickknob');
    this.touchEls = { pads, base, knob, root };
    const zone = (x, y, p) => {
      const W = innerWidth;
      if (x > W * 0.56) return x > W - Math.max(W * 0.2, 120) ? 'gas' : 'brake';
      if (x < W * 0.44) {
        const m = this.touchOpts.mode();
        if (m === 'buttons') return x < W * 0.22 ? 'left' : 'right';
        if (m === 'drag') return 'stick';
      }
      return null;
    };
    const down = (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      try { root.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const p = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, z: null };
      p.z = zone(p.x, p.y, p);
      if (p.z === 'stick') {
        // a stick already held keeps ownership; extra fingers on the left are ignored
        for (const q of this.pointers.values()) if (q.z === 'stick') p.z = null;
      }
      this.pointers.set(e.pointerId, p);
      this.refreshTouch();
    };
    const move = (e) => {
      const p = this.pointers.get(e.pointerId); if (!p) return;
      e.preventDefault();
      p.x = e.clientX; p.y = e.clientY;
      if (p.z !== 'stick') p.z = zone(p.x, p.y, p) === 'stick' ? null : zone(p.x, p.y, p);
      this.refreshTouch();
    };
    const up = (e) => { if (this.pointers.delete(e.pointerId)) this.refreshTouch(); };
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    root.addEventListener('lostpointercapture', up);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  resetTouch() { if (this.pointers) { this.pointers.clear(); this.refreshTouch(); } }
  refreshTouch() {
    const t = this.touch; t.gas = t.brake = t.left = t.right = 0; t.stick = null;
    const W = innerWidth;
    for (const p of this.pointers.values()) {
      if (p.z === 'stick') {
        const R = Math.min(W * 0.12, 120) / (this.touchOpts.sens ? this.touchOpts.sens() : 1);
        const dx = p.x - p.x0;
        let v = Math.max(-1, Math.min(1, dx / R));
        // slight dead zone and progressive response
        v = Math.sign(v) * Math.max(0, Math.abs(v) - 0.04) / 0.96;
        t.stick = -Math.sign(v) * Math.abs(v) ** 1.25;
        t.stickPos = { x0: p.x0, y0: p.y0, x: p.x0 + Math.max(-R, Math.min(R, dx)) };
      } else if (p.z) t[p.z] = 1;
    }
    const { pads, base, knob } = this.touchEls;
    for (const k in pads) if (pads[k]) pads[k].classList.toggle('on', !!t[k]);
    if (base) {
      const on = t.stick != null;
      base.style.opacity = knob.style.opacity = on ? 1 : 0;
      if (on) {
        const sp = t.stickPos;
        base.style.transform = `translate(${sp.x0}px, ${sp.y0}px)`;
        knob.style.transform = `translate(${sp.x}px, ${sp.y0}px)`;
      }
    }
  }
  // Tilt steering from the gravity vector, expressed in screen coordinates.
  enableTilt() {
    if (this.tiltOn) return Promise.resolve(true);
    const start = () => {
      this.tiltOn = true; this.tiltSign = 0;
      addEventListener('devicemotion', (e) => {
        const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
        const ang = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI / 180;
        const sx = g.x * Math.cos(ang) - g.y * Math.sin(ang);
        const sy = g.x * Math.sin(ang) + g.y * Math.cos(ang);
        // platforms disagree on the sign of the reported vector: the top of
        // a screen the player is looking at points up, so learn the sign from it
        if (Math.abs(sy) > 3) this.tiltSign = this.tiltSign * 0.9 + Math.sign(sy) * 0.1;
        const sg = this.tiltSign >= 0 ? 1 : -1;
        this.tiltAngle = Math.atan2(sx * sg, Math.max(0.5, Math.abs(sy)));
      });
      return true;
    };
    const DM = window.DeviceMotionEvent;
    if (DM && typeof DM.requestPermission === 'function') {
      return DM.requestPermission().then((r) => r === 'granted' ? start() : false).catch(() => false);
    }
    return Promise.resolve(DM ? start() : false);
  }
  update(dt) {
    const k = this.keys, o = this.out;
    const t = this.touch;
    if (t.brake) t.drs = false;
    let thr = k.has('KeyW') || k.has('ArrowUp') || (t.gas && !t.brake) ? 1 : 0;
    let brk = k.has('KeyS') || k.has('ArrowDown') || t.brake ? 1 : 0;
    let st = (k.has('KeyA') || k.has('ArrowLeft') || t.left ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') || t.right ? 1 : 0);
    let analogSteer = null;
    const mode = this.touchOpts && this.touchOpts.mode();
    if (t.stick != null) analogSteer = t.stick;
    else if (mode === 'tilt' && this.tiltOn) {
      const max = 0.42 / (this.touchOpts.sens ? this.touchOpts.sens() : 1);
      let v = Math.max(-1, Math.min(1, this.tiltAngle / max));
      v = Math.sign(v) * Math.max(0, Math.abs(v) - 0.05) / 0.95;
      analogSteer = v; // clockwise tilt gives a negative angle = steer right
    }
    let drs = k.has('KeyF') || k.has('Space') || !!t.drs;
    let analog = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const ax = p.axes[0] || 0;
      const rt = p.buttons[7] ? p.buttons[7].value : 0, lt = p.buttons[6] ? p.buttons[6].value : 0;
      if (Math.abs(ax) > 0.08 || rt > 0.02 || lt > 0.02) {
        analog = true;
        const dz = Math.sign(ax) * Math.max(0, Math.abs(ax) - 0.08) / 0.92;
        st = -Math.sign(dz) * Math.abs(dz) ** 1.4;
        thr = Math.max(thr, rt); brk = Math.max(brk, lt);
      }
      const pressed = (i) => p.buttons[i] && p.buttons[i].pressed;
      const edges = [[0, 'up'], [2, 'down'], [5, 'up'], [4, 'down'], [3, 'camera'], [9, 'menu'], [8, 'reset']];
      for (const [i, ev] of edges) { const was = this.padPrev[i]; const now = pressed(i); if (now && !was) this.emit(ev); this.padPrev[i] = now; }
      if (pressed(1)) drs = true;
      break;
    }
    if (analog) { o.throttle = thr; o.brake = brk; o.steer = st; }
    else {
      const ramp = (cur, tgt, up, down) => tgt > cur ? Math.min(tgt, cur + up * dt) : Math.max(tgt, cur - down * dt);
      o.throttle = ramp(o.throttle, thr, 4.5, 9);
      o.brake = ramp(o.brake, brk, 7, 10);
      o.steer = st;
      if (analogSteer != null && st === 0) { o.steer = analogSteer; analog = true; }
    }
    o.drs = drs; o.analog = analog;
    return o;
  }
}
