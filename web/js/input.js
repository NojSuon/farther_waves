// Keyboard, mouse and touch input -> { throttle, turn } plus camera gestures.
// Touch: left-side floating joystick (camera-relative), right side drag = orbit, pinch = zoom.

export class Input {
  constructor(canvas, orbit, opts) {
    this.orbit = orbit; this.opts = opts;
    this.keys = new Set();
    this.joy = null; // {id, ox, oy, x, y}
    this.drag = null;
    this.pinch = null;
    this.locked = false; // while UI modal open
    this.base = document.getElementById('joy-base');
    this.knob = document.getElementById('joy-knob');
    const zone = document.getElementById('joy-zone');

    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      opts.onKey && opts.onKey(k, e);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());

    // ---- mouse orbit (desktop)
    canvas.addEventListener('mousedown', (e) => { this.drag = { x: e.clientX, y: e.clientY }; });
    addEventListener('mousemove', (e) => {
      if (!this.drag || this.locked) return;
      this.orbit.rotate((e.clientX - this.drag.x) * 0.006, (e.clientY - this.drag.y) * 0.004);
      this.drag.x = e.clientX; this.drag.y = e.clientY;
    });
    addEventListener('mouseup', () => { this.drag = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.orbit.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });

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
          if (touches.size === 1 && !this.locked) this.orbit.rotate((t.clientX - p.x) * 0.008, (t.clientY - p.y) * 0.005);
          p.x = t.clientX; p.y = t.clientY;
        }
      }
      if (touches.size === 2 && this.pinch) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.orbit.zoom(this.pinch / d);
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

  /** returns {throttle, turn}; camYaw = orbit yaw, heading = boat heading */
  read(heading) {
    if (this.locked) return { throttle: 0, turn: 0 };
    const k = this.keys;
    let throttle = 0, turn = 0;
    if (k.has('w') || k.has('arrowup') || k.has('z')) throttle += 1;
    if (k.has('s') || k.has('arrowdown')) throttle -= 1;
    if (k.has('a') || k.has('arrowleft') || k.has('q')) turn -= 1;
    if (k.has('d') || k.has('arrowright')) turn += 1;
    if (this.joy) {
      const { x, y } = this.joy;
      const mag = Math.min(1, Math.hypot(x, y));
      if (mag > 0.15) {
        const yaw = this.orbit.yaw;
        const fx = Math.cos(yaw), fz = Math.sin(yaw);
        const dx = fx * y + -fz * x, dz = fz * y + fx * x;
        const want = Math.atan2(dz, dx);
        const diff = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
        turn = Math.max(-1, Math.min(1, diff * 2.2));
        throttle = mag * (Math.abs(diff) < 1.6 ? 1 : 0.35);
      }
    }
    return { throttle, turn };
  }
}
