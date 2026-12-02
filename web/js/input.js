// Keyboard, mouse and touch input -> { throttle, turn } plus camera gestures.
//
// Speed works like a ship's ENGINE ORDER TELEGRAPH: W/S (or ↑/↓, or the brass lever on
// screen) step the order between Astern · Stop · ¼ · ½ · ¾ · Full, and the boat keeps that
// order by itself. X = Stop. A/D (←/→) are the rudder, held.
// Touch: left-thumb joystick = rudder (camera-relative heading), right side drag = orbit,
// pinch = zoom, telegraph buttons on the right.

export const TELE_MIN = -1, TELE_MAX = 4;

export class Input {
  constructor(canvas, orbit, opts) {
    this.orbit = orbit; this.opts = opts;
    this.keys = new Set();
    this.tele = 0; // engine order
    this.joy = null; // {id, ox, oy, x, y}
    this.drag = null;
    this.pinch = null;
    this.locked = false; // while a UI modal is open
    this.camMoved = 0; // accumulated orbit input (for the tutorial)
    this.base = document.getElementById('joy-base');
    this.knob = document.getElementById('joy-knob');
    const zone = document.getElementById('joy-zone');

    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (!this.locked && !e.repeat) {
        if (k === 'w' || k === 'arrowup' || k === 'z') this.setTele(this.tele + 1);
        else if (k === 's' || k === 'arrowdown') this.setTele(this.tele - 1);
        else if (k === 'x') this.setTele(0);
      }
      opts.onKey && opts.onKey(k, e);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());

    // ---- on-screen telegraph
    this.teleBtns = [...document.querySelectorAll('#tele button')];
    this.needle = document.getElementById('tele-needle');
    for (const b of this.teleBtns) {
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (!this.locked) this.setTele(+b.dataset.n); });
    }
    this.setTele(0, true);

    // ---- mouse orbit (desktop)
    canvas.addEventListener('mousedown', (e) => { this.drag = { x: e.clientX, y: e.clientY }; });
    addEventListener('mousemove', (e) => {
      if (!this.drag || this.locked) return;
      const dx = (e.clientX - this.drag.x) * 0.006, dy = (e.clientY - this.drag.y) * 0.004;
      this.orbit.rotate(dx, dy); this.camMoved += Math.abs(dx) + Math.abs(dy);
      this.drag.x = e.clientX; this.drag.y = e.clientY;
    });
    addEventListener('mouseup', () => { this.drag = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.orbit.zoom(e.deltaY > 0 ? 1.1 : 0.9); this.camMoved += 0.15; }, { passive: false });

    // ---- touch
    const touches = new Map();
    const onStart = (e, isZone) => {
      if (this.locked) return;
      for (const t of e.changedTouches) {
        if (isZone && !this.joy) {
          this.joy = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 };
          this.base.style.left = t.clientX + 'px'; this.base.style.top = (t.clientY - zone.getBoundingClientRect().top) + 'px';
          this.base.classList.add('on');
        } else {
          touches.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
      }
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
      e.preventDefault();
    };
    zone.addEventListener('touchstart', (e) => onStart(e, true), { passive: false });
    canvas.addEventListener('touchstart', (e) => onStart(e, false), { passive: false });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (this.joy && t.identifier === this.joy.id) {
          let dx = t.clientX - this.joy.ox, dy = t.clientY - this.joy.oy;
          const m = Math.hypot(dx, dy), R = 50;
          if (m > R) { dx *= R / m; dy *= R / m; }
          this.joy.x = dx / R; this.joy.y = -dy / R;
          this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
        } else if (touches.has(t.identifier)) {
          const p = touches.get(t.identifier);
          if (touches.size === 1 && !this.locked) {
            const dx = (t.clientX - p.x) * 0.008, dy = (t.clientY - p.y) * 0.005;
            this.orbit.rotate(dx, dy); this.camMoved += Math.abs(dx) + Math.abs(dy);
          }
          p.x = t.clientX; p.y = t.clientY;
        }
      }
      if (touches.size === 2 && this.pinch) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.orbit.zoom(this.pinch / d); this.camMoved += 0.05;
        this.pinch = d;
      }
    }, { passive: true });
    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (this.joy && t.identifier === this.joy.id) {
          this.joy = null; this.base.classList.remove('on'); this.knob.style.transform = '';
        }
        touches.delete(t.identifier);
      }
      if (touches.size < 2) this.pinch = null;
    };
    addEventListener('touchend', onEnd);
    addEventListener('touchcancel', onEnd);
  }

  setTele(n, silent = false) {
    n = Math.max(TELE_MIN, Math.min(TELE_MAX, n));
    const changed = n !== this.tele;
    this.tele = n;
    for (const b of this.teleBtns) b.classList.toggle('on', +b.dataset.n === n);
    // dial: -1 → far left (astern), 0 → upright-left (stop) … 4 → far right (full)
    if (this.needle) this.needle.style.transform = `rotate(${-80 + (n + 1) * 32}deg)`;
    if (changed && !silent && this.opts.onTele) this.opts.onTele(n);
  }

  /** commanded throttle for the core: -1 (astern) … 1 (full) */
  throttle() { return this.tele < 0 ? -1 : this.tele / 4; }

  /** returns {throttle, turn}; heading = boat heading */
  read(heading) {
    if (this.locked) return { throttle: this.throttle(), turn: 0 };
    const k = this.keys;
    let turn = 0;
    if (k.has('a') || k.has('arrowleft') || k.has('q')) turn -= 1;
    if (k.has('d') || k.has('arrowright')) turn += 1;
    if (this.joy) {
      const { x, y } = this.joy;
      const mag = Math.min(1, Math.hypot(x, y));
      if (mag > 0.2) {
        if (this.tele < 0) {
          turn = Math.max(-1, Math.min(1, x * 1.4)); // backing up: plain rudder
        } else {
          // point the stick where you want to go (relative to the camera)
          const yaw = this.orbit.yaw;
          const fx = Math.cos(yaw), fz = Math.sin(yaw);
          const dx = fx * y + -fz * x, dz = fz * y + fx * x;
          const want = Math.atan2(dz, dx);
          const diff = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
          turn = Math.max(-1, Math.min(1, diff * 2.2));
        }
      }
    }
    return { throttle: this.throttle(), turn };
  }
}
