// Keyboard, gamepad and touch input.
export class Input {
  constructor() {
    this.keys = new Set();
    this.out = { throttle: 0, brake: 0, steer: 0, drs: false, analog: false };
    this.handlers = {};
    this.touch = { left: 0, right: 0, gas: 0, brake: 0 };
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
  bindTouch(root) {
    const bind = (el, key) => {
      const on = (e) => { e.preventDefault(); this.touch[key] = 1; el.classList.add('on'); };
      const off = (e) => { e.preventDefault(); this.touch[key] = 0; el.classList.remove('on'); };
      el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
    };
    for (const el of root.querySelectorAll('[data-touch]')) bind(el, el.dataset.touch);
  }
  update(dt) {
    const k = this.keys, o = this.out;
    let thr = k.has('KeyW') || k.has('ArrowUp') || this.touch.gas ? 1 : 0;
    let brk = k.has('KeyS') || k.has('ArrowDown') || this.touch.brake ? 1 : 0;
    let st = (k.has('KeyA') || k.has('ArrowLeft') || this.touch.left ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') || this.touch.right ? 1 : 0);
    let drs = k.has('KeyF') || k.has('Space');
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
    }
    o.drs = drs; o.analog = analog;
    return o;
  }
}
