import { InputLatch } from '../logic/InputLatch.js';

const PAD_DZ = 0.2;
const radial = (x, y) => {
  const m = Math.hypot(x, y);
  if (m < PAD_DZ) return [0, 0];
  const k = Math.min(1, (m - PAD_DZ) / (1 - PAD_DZ)) / m;
  return [x * k, y * k];
};

/**
 * Input terpadu: keyboard, mouse, gamepad, sentuh. Semua listener dicatat agar dapat dilepas (dispose()).
 * Tekanan tombol di-latch (InputLatch) dan hanya dikonsumsi oleh fixed-step (lihat endStep()).
 */
export class InputSystem {
  constructor(canvas, doc = document, win = window) {
    this.canvas = canvas; this.doc = doc; this.win = win;
    this.latch = new InputLatch();
    this.listeners = [];
    this.moveX = 0; this.moveZ = 0;
    this.camDelta = { x: 0, y: 0 };
    this.sprint = false;
    this.touchMode = 'auto';
    this.joy = { x: 0, y: 0 };
    this.padConnected = false;
    this.onPadChange = null;
    this.onFirstGesture = null;
    this._gestured = false;
    this._drag = false; this._lx = 0; this._ly = 0;
    this._camTouch = null;
    this._prevPad = {};
    this._bindKeyboard();
    this._bindMouse();
    this._bindPad();
    this._bindTouch();
  }

  _on(target, type, fn, opts) {
    if (!target || !target.addEventListener) return;
    target.addEventListener(type, fn, opts);
    this.listeners.push([target, type, fn, opts]);
  }

  dispose() {
    this.listeners.forEach(([t, ty, fn, o]) => t.removeEventListener(ty, fn, o));
    this.listeners = [];
  }

  _gesture() {
    if (this._gestured) return;
    this._gestured = true;
    if (this.onFirstGesture) this.onFirstGesture();
  }

  _bindKeyboard() {
    this._on(this.win, 'keydown', (e) => {
      this._gesture();
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.latch.press(e.code);
    }, { passive: false });
    this._on(this.win, 'keyup', (e) => this.latch.release(e.code));
    this._on(this.win, 'blur', () => { this.latch.releaseAll(); this.joy.x = this.joy.y = 0; this._touchHeld = {}; });
  }

  _bindMouse() {
    this._on(this.canvas, 'mousedown', (e) => {
      this._gesture();
      if (e.button === 2) { this.latch.press('MouseRight'); return; }
      this._drag = true; this._lx = e.clientX; this._ly = e.clientY;
    });
    this._on(this.canvas, 'contextmenu', (e) => e.preventDefault());
    this._on(this.win, 'mousemove', (e) => {
      if (!this._drag) return;
      this.camDelta.x += (e.clientX - this._lx) * 0.0065;
      this.camDelta.y += (e.clientY - this._ly) * 0.005;
      this._lx = e.clientX; this._ly = e.clientY;
    });
    this._on(this.win, 'mouseup', () => { this._drag = false; this.latch.release('MouseRight'); });
  }

  _bindPad() {
    this._on(this.win, 'gamepadconnected', (e) => { this.padConnected = true; if (this.onPadChange) this.onPadChange(true, e.gamepad && e.gamepad.id); });
    this._on(this.win, 'gamepaddisconnected', () => {
      this.padConnected = false; this._prevPad = {};
      ['PadJump', 'PadSprint'].forEach((k) => this.latch.release(k));
      if (this.onPadChange) this.onPadChange(false);
    });
  }

  _bindTouch() {
    const d = this.doc;
    const joyZone = d.getElementById('joy-zone');
    const knob = d.getElementById('joy-knob');
    this._touchHeld = {};
    if (joyZone) {
      let id = null;
      const upd = (cx, cy) => {
        const r = joyZone.getBoundingClientRect();
        const ox = r.left + r.width / 2, oy = r.top + r.height / 2, max = r.width * 0.36;
        let dx = cx - ox, dy = cy - oy;
        const m = Math.hypot(dx, dy);
        if (m > max) { dx = (dx / m) * max; dy = (dy / m) * max; }
        if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.joy.x = dx / max; this.joy.y = dy / max;
      };
      this._on(joyZone, 'touchstart', (e) => { e.preventDefault(); this._gesture(); const t = e.changedTouches[0]; id = t.identifier; upd(t.clientX, t.clientY); }, { passive: false });
      this._on(joyZone, 'touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === id) upd(t.clientX, t.clientY); }, { passive: false });
      const end = (e) => { for (const t of e.changedTouches) if (t.identifier === id) { id = null; this.joy.x = this.joy.y = 0; if (knob) knob.style.transform = 'translate(0px, 0px)'; } };
      this._on(joyZone, 'touchend', end); this._on(joyZone, 'touchcancel', end);
    }
    const bind = (elId, key, tap) => {
      const el = d.getElementById(elId);
      if (!el) return;
      const down = (e) => { e.preventDefault(); e.stopPropagation(); this._gesture(); this.latch.press(key); };
      const up = (e) => { e.preventDefault(); this.latch.release(key); };
      this._on(el, 'touchstart', down, { passive: false });
      this._on(el, 'touchend', up, { passive: false });
      this._on(el, 'touchcancel', up);
      // dukungan pointer/mouse untuk perangkat hibrida & pengujian desktop
      this._on(el, 'mousedown', (e) => { e.stopPropagation(); this.latch.press(key); });
      this._on(el, 'mouseup', () => this.latch.release(key));
      this._on(el, 'mouseleave', () => this.latch.release(key));
    };
    bind('t-jump', 'TouchJump'); bind('t-glide', 'TouchGlide'); bind('t-dash', 'TouchDash');
    bind('t-wave', 'TouchWave'); bind('t-sprint', 'TouchSprint');

    // Seret layar (bukan di atas kontrol) untuk memutar kamera
    if (this.canvas) {
      this._on(this.canvas, 'touchstart', (e) => {
        this._gesture();
        const t = e.changedTouches[0];
        if (this._camTouch === null) { this._camTouch = { id: t.identifier, x: t.clientX, y: t.clientY }; }
      }, { passive: true });
      this._on(this.canvas, 'touchmove', (e) => {
        for (const t of e.changedTouches) {
          if (this._camTouch && t.identifier === this._camTouch.id) {
            this.camDelta.x += (t.clientX - this._camTouch.x) * 0.0075;
            this.camDelta.y += (t.clientY - this._camTouch.y) * 0.006;
            this._camTouch.x = t.clientX; this._camTouch.y = t.clientY;
          }
        }
      }, { passive: true });
      const end = (e) => { for (const t of e.changedTouches) if (this._camTouch && t.identifier === this._camTouch.id) this._camTouch = null; };
      this._on(this.canvas, 'touchend', end); this._on(this.canvas, 'touchcancel', end);
    }
  }

  updateTouchVisibility(isPlaying) {
    const el = this.doc.getElementById('touch-controls');
    if (!el) return;
    const hasTouch = ('ontouchstart' in this.win) || (this.win.navigator && this.win.navigator.maxTouchPoints > 0);
    el.classList.toggle('active', isPlaying && (this.touchMode === 'on' || (this.touchMode === 'auto' && hasTouch)));
  }

  /** Dipanggil sekali per frame render. */
  poll(dt) {
    const L = this.latch;
    let kx = 0, kz = 0;
    if (L.isHeld('KeyA') || L.isHeld('ArrowLeft')) kx -= 1;
    if (L.isHeld('KeyD') || L.isHeld('ArrowRight')) kx += 1;
    if (L.isHeld('KeyW') || L.isHeld('ArrowUp')) kz -= 1;
    if (L.isHeld('KeyS') || L.isHeld('ArrowDown')) kz += 1;
    if (L.isHeld('KeyQ')) this.camDelta.x -= 1.8 * dt;
    if (L.isHeld('KeyR')) this.camDelta.x += 1.8 * dt;

    // Gamepad (pemetaan standar)
    const pads = this.win.navigator && this.win.navigator.getGamepads ? this.win.navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads || []) if (p && p.connected) { pad = p; break; }
    if (pad) {
      const [lx, ly] = radial(pad.axes[0] || 0, pad.axes[1] || 0);
      const [rx, ry] = radial(pad.axes[2] || 0, pad.axes[3] || 0);
      if (lx || ly) { kx = lx; kz = ly; }
      this.camDelta.x += rx * 2.4 * dt;
      this.camDelta.y += ry * 1.6 * dt;
      const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      const cur = { jump: b(0), dash: b(1), wave: b(2), hint: b(3), sprint: b(5) || b(7), start: b(9) };
      const prev = this._prevPad;
      cur.jump ? L.press('PadJump') : L.release('PadJump');
      cur.sprint ? L.press('PadSprint') : L.release('PadSprint');
      if (cur.dash && !prev.dash) L.press('PadDash'), L.release('PadDash');
      if (cur.wave && !prev.wave) L.press('PadWave'), L.release('PadWave');
      if (cur.hint && !prev.hint) L.press('PadHint'), L.release('PadHint');
      if (cur.start && !prev.start) L.press('PadStart'), L.release('PadStart');
      this._prevPad = cur;
    }

    const rx = kx + this.joy.x, rz = kz + this.joy.y;
    const m = Math.hypot(rx, rz);
    if (m > 1) { this.moveX = rx / m; this.moveZ = rz / m; } else { this.moveX = rx; this.moveZ = rz; }
    this.sprint = L.isHeld('ShiftLeft') || L.isHeld('ShiftRight') || L.isHeld('TouchSprint') || L.isHeld('PadSprint');
  }

  /** Niat gerak untuk satu fixed-step. */
  sample() {
    const L = this.latch;
    const any = (...k) => k.some((x) => L.wasPressed(x));
    const held = (...k) => k.some((x) => L.isHeld(x));
    return {
      moveX: this.moveX, moveZ: this.moveZ, sprint: this.sprint,
      jumpPressed: any('Space', 'TouchJump', 'PadJump'),
      jumpHeld: held('Space', 'TouchJump', 'PadJump'),
      glideHeld: held('TouchGlide'),
      wave: any('KeyE', 'KeyF', 'MouseRight', 'TouchWave', 'PadWave'),
      dash: any('KeyX', 'KeyC', 'TouchDash', 'PadDash')
    };
  }

  /** Edge-trigger pada level frame (menu/dialog/pause). Dikonsumsi lewat consumeUI(). */
  consumeUI(name) {
    const map = {
      pause: ['Escape', 'KeyP', 'PadStart'],
      advance: ['Enter', 'Space', 'NumpadEnter', 'PadJump'],
      skip: ['Escape'],
      hint: ['KeyH', 'PadHint']
    };
    let hit = false;
    for (const k of map[name]) if (this.latch.edges.delete(k)) hit = true;
    return hit;
  }

  endStep() { this.latch.endStep(); }
  consumeCamera() { const o = { x: this.camDelta.x, y: this.camDelta.y }; this.camDelta.x = 0; this.camDelta.y = 0; return o; }
}
