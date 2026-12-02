// Procedural ambience & effects with the Web Audio API: zero downloads, a few dozen nodes.
// Beds (always running, gains follow the game): sea swell, wind, rain, engine chug, night insects.
// One-shots: gulls, steam whistle, dock bell, coins, splash, cannon, crunch, reel clicks.
// Starts on the first user gesture (browser autoplay rules) and suspends when the tab is hidden.

const VOL_KEY = 'brassbait.vol', MUTE_KEY = 'brassbait.mute';

export class Sound {
  constructor() {
    this.ctx = null;
    let v = 0.7, m = false;
    try { v = +(localStorage.getItem(VOL_KEY) ?? 0.7); m = localStorage.getItem(MUTE_KEY) === '1'; } catch (_) { /* ignore */ }
    this.volume = Number.isFinite(v) ? v : 0.7;
    this.muted = m;
    this.gullT = 4; this.chugPhase = 0;
    const start = () => { this.start(); removeEventListener('pointerdown', start); removeEventListener('keydown', start); };
    addEventListener('pointerdown', start);
    addEventListener('keydown', start);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  setVolume(v) {
    this.volume = v;
    try { localStorage.setItem(VOL_KEY, String(v)); } catch (_) { /* ignore */ }
    this._applyMaster();
  }
  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch (_) { /* ignore */ }
    this._applyMaster();
  }
  _applyMaster() { if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.8, this.ctx.currentTime, 0.1); }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    // gentle compressor keeps the cannon from clipping on phone speakers
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this._applyMaster();

    // 2 s of white + brown noise, shared by every noise source
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      w[i] = Math.random() * 2 - 1;
      last = (last + 0.02 * w[i]) / 1.02;
      b[i] = last * 3.5;
    }

    const bed = (buf, type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      return { f, g };
    };
    // sea: brown noise, slow swell LFO on the gain
    this.sea = bed(this.brown, 'lowpass', 700, 0.4);
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.13; lfoG.gain.value = 0.12;
    lfo.connect(lfoG).connect(this.sea.g.gain);
    lfo.start();
    this.wind = bed(this.white, 'bandpass', 500, 0.8);
    this.rain = bed(this.white, 'highpass', 2500, 0.3);
    // engine: low square through a lowpass, chugged by gain automation in update()
    const eo = ctx.createOscillator(); eo.type = 'square'; eo.frequency.value = 42;
    const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 220;
    this.engG = ctx.createGain(); this.engG.gain.value = 0;
    eo.connect(ef).connect(this.engG).connect(this.master);
    eo.start();
    this.engOsc = eo;
    // night insects: high sine, amplitude-modulated into chirps
    const io = ctx.createOscillator(); io.frequency.value = 4300;
    const am = ctx.createOscillator(); am.frequency.value = 22; am.type = 'square';
    const amG = ctx.createGain(); amG.gain.value = 0.5;
    this.bugG = ctx.createGain(); this.bugG.gain.value = 0;
    const ioG = ctx.createGain(); ioG.gain.value = 0.5;
    am.connect(amG).connect(ioG.gain);
    io.connect(ioG).connect(this.bugG).connect(this.master);
    io.start(); am.start();
  }

  /** called ~6×/s with the game's state */
  update(dt, s) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, k = 0.4;
    const storm = s.waves; // 0.7 … 2.6
    this.sea.g.gain.setTargetAtTime(0.16 + Math.min(0.25, (storm - 1) * 0.12), now, k);
    this.sea.f.frequency.setTargetAtTime(500 + storm * 250, now, k);
    this.wind.g.gain.setTargetAtTime(0.02 + Math.min(0.22, s.wind * 0.008 + s.speed * 0.002), now, k);
    this.wind.f.frequency.setTargetAtTime(380 + Math.sin(now * 0.37) * 120 + s.wind * 12, now, 0.8);
    this.rain.g.gain.setTargetAtTime(s.rain * 0.18, now, k);
    // engine: rpm follows the telegraph order, loudness follows speed
    const rpm = Math.abs(s.throttle);
    this.engOsc.frequency.setTargetAtTime(36 + rpm * 30, now, 0.3);
    this.chugPhase += dt * (1.5 + rpm * 6);
    const chug = rpm > 0.01 ? 0.05 + rpm * 0.07 : 0.015;
    this.engG.gain.setTargetAtTime(chug * (0.6 + 0.4 * Math.abs(Math.sin(this.chugPhase * Math.PI))), now, 0.04);
    this.bugG.gain.setTargetAtTime(s.night && s.nearLand ? 0.012 : 0, now, 1);
    // gulls by day near the coast
    this.gullT -= dt;
    if (this.gullT <= 0) {
      this.gullT = 6 + Math.random() * 12;
      if (!s.night && s.nearLand && s.rain < 0.3) this.gull();
    }
  }

  // ---------------------------------------------------------------- one-shots
  _env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  _tone(freq, type, peak, a, d, when = 0, glideTo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + a + d);
    this._env(g, t, a, peak, d);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + a + d + 0.05);
  }
  _noise(type, freq, peak, a, d, when = 0, sweepTo, buf) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = buf || this.white;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + a + d);
    const g = this.ctx.createGain();
    this._env(g, t, a, peak, d);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.5); src.stop(t + a + d + 0.05);
  }
  gull() {
    const n = 2 + ((Math.random() * 3) | 0), base = 1500 + Math.random() * 500;
    for (let i = 0; i < n; i++) this._tone(base, 'triangle', 0.04, 0.02, 0.22, i * 0.28, base * 0.62);
  }
  whistle() { // steam whistle: two detuned tones + hiss
    this._tone(392, 'sawtooth', 0.05, 0.08, 0.9, 0); this._tone(494, 'sawtooth', 0.04, 0.08, 0.9, 0);
    this._noise('bandpass', 3000, 0.05, 0.05, 0.9);
  }
  bell() { for (const [f, p] of [[880, 0.1], [2210, 0.04], [1320, 0.05]]) this._tone(f, 'sine', p, 0.005, 1.6); }
  coin() { this._tone(1320, 'square', 0.03, 0.005, 0.08); this._tone(1760, 'square', 0.03, 0.005, 0.2, 0.07); }
  click() { this._tone(900, 'triangle', 0.03, 0.002, 0.05); }
  splash() { this._noise('lowpass', 2500, 0.18, 0.01, 0.6, 0, 300); }
  reel(ok) { ok ? this._tone(660, 'triangle', 0.06, 0.005, 0.12, 0, 990) : this._tone(220, 'sawtooth', 0.05, 0.005, 0.25, 0, 110); }
  crunch() { this._noise('lowpass', 900, 0.4, 0.005, 0.35, 0, 120, this.brown); this._tone(70, 'sine', 0.25, 0.005, 0.3); }
  cannon() {
    this._tone(55, 'sine', 0.6, 0.005, 0.6, 0, 30);
    this._noise('lowpass', 1800, 0.5, 0.003, 0.9, 0, 90, this.brown);
    this._noise('highpass', 3000, 0.08, 0.002, 0.15);
  }
  bite() { this._noise('bandpass', 700, 0.3, 0.005, 0.15); this._noise('bandpass', 500, 0.3, 0.005, 0.15, 0.12); }
  telegraph() { this.bell(); this._tone(1760, 'sine', 0.03, 0.005, 0.3, 0.12); }
  thunder() { this._noise('lowpass', 400, 0.5, 0.05, 2.5, 0, 60, this.brown); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this._tone(f, 'triangle', 0.06, 0.01, 0.35, i * 0.12)); }
}
