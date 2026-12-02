// Loads the Rust/WASM simulation core and exposes zero-copy typed-array views.
import { N_BIOMES, N_CITIES, N_GOODS, N_SPECIES, N_BLD, SPOT_STRIDE, CITY_STRIDE, MISSION_STRIDE, MAX_ACTIVE, OFFERS } from './data.js';

const SAVE_KEY = 'brassbait.save.v1';

export async function loadCore(url) {
  let instance;
  try {
    ({ instance } = await WebAssembly.instantiateStreaming(fetch(url), {}));
  } catch (_) {
    // Fallback for servers without the application/wasm MIME type.
    const bytes = await (await fetch(url)).arrayBuffer();
    ({ instance } = await WebAssembly.instantiate(bytes, {}));
  }
  const e = instance.exports;
  e.init((Math.random() * 0xffffffff) >>> 0);

  const core = {
    e,
    grid: e.grid_size(),
    cell: e.cell_size(),
    half: e.world_half(),
    _buf: null,
    views() {
      // Memory never grows after init (no allocator use), but re-check cheaply.
      if (this._buf === e.memory.buffer) return;
      const b = (this._buf = e.memory.buffer);
      const g = this.grid;
      this.heights = new Float32Array(b, e.heights_ptr(), g * g);
      this.biomes = new Uint8Array(b, e.biomes_ptr(), g * g);
      this.state = new Float32Array(b, e.state_ptr(), 48);
      this.spots = new Float32Array(b, e.spots_ptr(), 72 * SPOT_STRIDE);
      this.cities = new Float32Array(b, e.cities_ptr(), N_CITIES * CITY_STRIDE);
      this.weather = new Float32Array(b, e.weather_ptr(), N_BIOMES * 3);
      this.prices = new Float32Array(b, e.prices_ptr(), N_CITIES * N_GOODS);
      this.stock = new Float32Array(b, e.stock_ptr(), N_CITIES * N_GOODS);
      this.cargoGoods = new Float32Array(b, e.cargo_goods_ptr(), N_GOODS);
      this.cargoFish = new Float32Array(b, e.cargo_fish_ptr(), N_SPECIES * N_BIOMES);
      this.owned = new Uint8Array(b, e.owned_ptr(), N_CITIES * N_BLD);
      this.warehouse = new Float32Array(b, e.warehouse_ptr(), N_CITIES * N_GOODS);
      this.events = new Float32Array(b, e.events_ptr(), 48 * 3);
      this.missions = new Float32Array(b, e.missions_ptr(), (MAX_ACTIVE + N_CITIES * OFFERS) * MISSION_STRIDE);
    },
    spotCount: e.spot_count(),
    money: () => e.money(),
    /** JS-side bilinear height sample (avoids a wasm call in hot loops). */
    heightAt(x, z) {
      const g = this.grid, c = this.cell, h = this.heights;
      let fx = (x + this.half) / c, fz = (z + this.half) / c;
      fx = Math.min(Math.max(fx, 0), g - 1.001);
      fz = Math.min(Math.max(fz, 0), g - 1.001);
      const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * g + ix;
      const ab = h[i] + (h[i + 1] - h[i]) * tx;
      const cd = h[i + g] + (h[i + g + 1] - h[i + g]) * tx;
      return ab + (cd - ab) * tz;
    },
    city(i) {
      const o = i * CITY_STRIDE, c = this.cities;
      return {
        id: i, dock: [c[o], c[o + 1]], coast: [c[o + 2], c[o + 3]], center: [c[o + 4], c[o + 5]],
        r: c[o + 6], biome: c[o + 7], dir: [c[o + 8], c[o + 9]], peak: c[o + 10],
      };
    },
    drainEvents(cb) {
      const n = e.events_len();
      for (let i = 0; i < n; i++) cb(this.events[i * 3], this.events[i * 3 + 1], this.events[i * 3 + 2]);
      e.events_clear();
    },
    save() {
      try {
        const n = e.save();
        const bytes = new Uint8Array(e.memory.buffer, e.save_ptr(), n);
        let s = '';
        for (let i = 0; i < n; i++) s += String.fromCharCode(bytes[i]);
        localStorage.setItem(SAVE_KEY, btoa(s));
        return true;
      } catch (_) { return false; }
    },
    load() {
      try {
        const s = localStorage.getItem(SAVE_KEY);
        if (!s) return false;
        const bin = atob(s);
        const dst = new Uint8Array(e.memory.buffer, e.save_ptr(), bin.length);
        for (let i = 0; i < bin.length; i++) dst[i] = bin.charCodeAt(i);
        return e.load(bin.length) === 1;
      } catch (_) { return false; }
    },
    wipe() {
      try { localStorage.removeItem(SAVE_KEY); } catch (_) { /* private mode */ }
    },
  };
  core.views();
  return core;
}
