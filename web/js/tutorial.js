// Guided tutorial: a brass card under the zone name with one goal at a time.
// Each step has a completion check (polled a few times per second) and an optional
// world target that drives the golden arrow + minimap marker.
import { STATE as S, CITIES, N_CITIES } from './data.js';
import { t, onLang } from './i18n.js';

const KEY = 'brassbait.tut';
const $ = (id) => document.getElementById(id);

export class Tutorial {
  constructor(game) {
    this.g = game; // { core, input, ui, fishTons() }
    let s = null;
    try { s = localStorage.getItem(KEY); } catch (_) { /* ignore */ }
    this.step = s === null ? 0 : s === 'done' ? -1 : +s;
    this.data = {};
    $('tut-skip').onclick = () => this.finish();
    $('tut-next').onclick = () => this.advance();
    onLang(() => this.render());
    this.steps = this._steps();
    this.render();
  }
  get active() { return this.step >= 0 && !this.g.menuOpen(); }
  save() { try { localStorage.setItem(KEY, this.step < 0 ? 'done' : String(this.step)); } catch (_) { /* ignore */ } }
  restart() { this.step = 0; this.data = {}; this.save(); this.render(); }
  finish() { this.step = -1; this.save(); this.render(); }
  advance() {
    this.step++;
    this.data = {};
    if (this.step >= this.steps.length) this.step = -1;
    else this.g.audio.click();
    this.save();
    this.render();
  }

  _nearestCity() {
    const st = this.g.core.state;
    let best = 0, bd = Infinity;
    for (let c = 0; c < N_CITIES; c++) {
      const d = this.g.core.city(c).dock;
      const dd = Math.hypot(d[0] - st[S.X], d[1] - st[S.Z]);
      if (dd < bd) { bd = dd; best = c; }
    }
    return best;
  }
  _nearestSpot() {
    const core = this.g.core, st = core.state, sp = core.spots;
    let best = null, bd = Infinity;
    for (let i = 0; i < core.spotCount; i++) {
      const o = i * 8;
      if (!sp[o + 4] || sp[o + 3] !== 1 || sp[o + 2] !== 0) continue; // visible, biting, common
      const d = Math.hypot(sp[o] - st[S.X], sp[o + 1] - st[S.Z]);
      if (d < bd) { bd = d; best = { x: sp[o], z: sp[o + 1] }; }
    }
    return best;
  }

  _steps() {
    const g = this.g, st = () => g.core.state;
    return [
      { text: () => t('tut0'), done: () => g.input.tele > 0 && Math.abs(st()[S.SPEED]) > 2 },
      {
        text: () => t('tut1'),
        enter: (d) => { d.x = st()[S.X]; d.z = st()[S.Z]; },
        done: (d) => Math.hypot(st()[S.X] - d.x, st()[S.Z] - d.z) > 60,
      },
      {
        text: () => t('tut2'),
        enter: (d) => { d.cam = g.input.camMoved; d.t = 0; },
        done: (d, dt) => { d.t += dt; return g.input.camMoved - d.cam > 1.2 || d.t > 20; },
      },
      {
        text: () => t('tut3'),
        target: () => this._nearestSpot(),
        enter: (d) => { d.fish = g.fishTons(); },
        done: (d) => g.fishTons() > d.fish + 0.01,
      },
      {
        text: () => t('tut4', { c: CITIES[this._nearestCity()].name }),
        target: () => { const c = g.core.city(this._nearestCity()).dock; return { x: c[0], z: c[1] }; },
        done: () => st()[S.DOCKED] >= 0,
      },
      { text: () => t('tut5'), done: () => g.fishTons() < 0.01 },
      { text: () => t('tut6'), done: () => g.ui.sawContracts },
      { text: () => t('tut7'), manual: true },
    ];
  }

  target() {
    if (!this.active) return null;
    const s = this.steps[this.step];
    return s && s.target ? s.target() : null;
  }

  update(dt) {
    if (!this.active) return;
    const s = this.steps[this.step];
    if (!s) return this.finish();
    if (!this.data._entered) { this.data._entered = true; s.enter && s.enter(this.data); }
    if (s.done && s.done(this.data, dt)) this.advance();
    else if (s.text) {
      const html = s.text();
      if (html !== this._last) this.render();
    }
  }

  render() {
    const box = $('tut');
    const s = this.step >= 0 ? this.steps[this.step] : null;
    box.hidden = !s;
    if (!s) return;
    $('tut-step').textContent = `🎓 ${t('tutTitle')} · ${t('tutStep', { n: this.step + 1, m: this.steps.length })}`;
    this._last = s.text();
    $('tut-text').innerHTML = this._last;
    const btn = $('tut-next');
    btn.hidden = !s.manual;
    btn.textContent = this.step === this.steps.length - 1 ? t('tutDone') : t('tutNext');
    $('tut-skip').textContent = t('tutSkip');
    $('tut-skip').hidden = !!s.manual;
  }
}
