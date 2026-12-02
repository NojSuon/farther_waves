// Chunked terrain + vegetation (1 draw call per chunk), built lazily near the
// player and hidden beyond the fog. Towns are separate meshes (2 draw calls each).
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';
import { BIOMES, N_CITIES, N_BLD } from './data.js';
import { decorate, buildTown, buildOwned, planTown } from './biomes.js';

const CH = 32; // grid cells per chunk side
const _c = new THREE.Color();

export class World {
  constructor(scene, core, quality, mats, smoke) {
    this.scene = scene; this.core = core; this.q = quality; this.mats = mats; this.smoke = smoke;
    this.n = Math.floor((core.grid - 1) / CH);
    this.chunks = [];
    this.queue = [];
    this.H = (x, z) => core.heightAt(x, z);
    this.cities = [];
    for (let i = 0; i < N_CITIES; i++) this.cities.push(core.city(i));
    this.towns = new Array(N_CITIES).fill(null);
    this.ownedMeshes = new Array(N_CITIES).fill(null);
    this.ownedKey = new Array(N_CITIES).fill('');
    this.townCenters = this.cities.map((c) => {
      const p = planTown(c, this.H);
      return [p.ox + p.fx * 40, p.oz + p.fz * 40];
    });
    this.palette = BIOMES.map((b) => ({
      land: b.land.map((h) => new THREE.Color(h)), rock: new THREE.Color(b.rock),
    }));
    const hs = core.heights, g = core.grid;
    for (let cz = 0; cz < this.n; cz++) {
      for (let cx = 0; cx < this.n; cx++) {
        let max = -99;
        for (let z = cz * CH; z <= cz * CH + CH; z += 2) for (let x = cx * CH; x <= cx * CH + CH; x += 2) max = Math.max(max, hs[z * g + x]);
        const size = CH * core.cell;
        this.chunks.push({
          cx, cz, land: max > -2.5, mesh: null, queued: false,
          x: -core.half + (cx + 0.5) * size, z: -core.half + (cz + 0.5) * size,
        });
      }
    }
  }

  _terrainColor(biome, h, slope, out) {
    const p = this.palette[biome] || this.palette[6];
    let c;
    if (h < 0.2) c = p.land[0];
    else if (slope > 1.1 && biome !== 0) c = p.rock;
    else if (h < 1.6) c = p.land[0];
    else if (h < 9) c = p.land[1];
    else if (h < 20) c = p.land[2];
    else c = p.land[3];
    out.copy(c);
    if (h < -0.5) out.multiplyScalar(0.7);
    return out;
  }

  buildChunk(ch) {
    const core = this.core, g = core.grid, cell = core.cell, half = core.half;
    const hs = core.heights, bs = core.biomes;
    const gb = new GeoBuilder(), glow = new GeoBuilder();
    const step = this.q.terrainStep;
    const x0 = ch.cx * CH, z0 = ch.cz * CH;
    for (let gz = z0; gz < z0 + CH; gz += step) {
      for (let gx = x0; gx < x0 + CH; gx += step) {
        const i00 = gz * g + gx, i10 = i00 + step, i01 = i00 + g * step, i11 = i01 + step;
        const h00 = hs[i00], h10 = hs[i10], h01 = hs[i01], h11 = hs[i11];
        if (Math.max(h00, h10, h01, h11) < -3.5) continue;
        const X0 = gx * cell - half, Z0 = gz * cell - half, X1 = X0 + cell * step, Z1 = Z0 + cell * step;
        const b = bs[i00];
        const j = 1 + (((gx * 928371 + gz * 1237) % 97) / 97 - 0.5) * 0.08;
        // tri A: 00,01,10   tri B: 10,01,11
        let hA = (h00 + h01 + h10) / 3, sA = Math.max(Math.abs(h00 - h10), Math.abs(h00 - h01)) / (cell * step) * 10;
        this._terrainColor(b, hA, sA / 4, _c);
        gb.tri(X0, h00, Z0, X0, h01, Z1, X1, h10, Z0, _c.r * j, _c.g * j, _c.b * j);
        hA = (h10 + h01 + h11) / 3; sA = Math.max(Math.abs(h11 - h10), Math.abs(h11 - h01)) / (cell * step) * 10;
        this._terrainColor(b, hA, sA / 4, _c);
        gb.tri(X1, h10, Z0, X0, h01, Z1, X1, h11, Z1, _c.r / j, _c.g / j, _c.b / j);
      }
    }
    // vegetation & props (skip town areas)
    const density = this.q.name === 'low' ? 0.55 : this.q.name === 'medium' ? 0.8 : 1;
    for (let gz = z0; gz < z0 + CH; gz++) {
      for (let gx = x0; gx < x0 + CH; gx++) {
        const i = gz * g + gx, h = hs[i];
        if (h < 1.0) continue;
        const x = gx * cell - half, z = gz * cell - half;
        let nearTown = false;
        for (let c = 0; c < N_CITIES; c++) {
          const t = this.townCenters[c];
          const dx = t[0] - x, dz = t[1] - z;
          if (dx * dx + dz * dz < 95 * 95) { nearTown = true; break; }
        }
        if (nearTown) continue;
        const slope = Math.max(Math.abs(hs[i + 1] - h), Math.abs(hs[i + g] - h)) / 4;
        decorate(gb, glow, bs[i], x, h, z, slope, density);
      }
    }
    const group = new THREE.Group();
    if (gb.vertexCount) group.add(new THREE.Mesh(gb.build(), this.mats.world));
    if (glow.vertexCount) group.add(new THREE.Mesh(glow.build(), this.mats.glow));
    group.matrixAutoUpdate = false;
    this.scene.add(group);
    ch.mesh = group;
  }

  buildTownMesh(i) {
    const city = this.cities[i];
    const gb = new GeoBuilder(), glow = new GeoBuilder();
    const emitters = [];
    buildTown(city, this.H, gb, glow, emitters);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(gb.build(), this.mats.world));
    if (glow.vertexCount) group.add(new THREE.Mesh(glow.build(), this.mats.glow));
    group.matrixAutoUpdate = false;
    this.scene.add(group);
    this.towns[i] = group;
    this.smoke.setEmitters(`town${i}`, emitters);
  }

  /** rebuild player-owned building meshes when ownership changes */
  syncOwned() {
    const own = this.core.owned;
    for (let c = 0; c < N_CITIES; c++) {
      const arr = Array.from(own.subarray(c * N_BLD, c * N_BLD + N_BLD));
      const key = arr.join('');
      if (key === this.ownedKey[c]) continue;
      this.ownedKey[c] = key;
      if (this.ownedMeshes[c]) {
        this.scene.remove(this.ownedMeshes[c]);
        this.ownedMeshes[c].traverse((o) => o.geometry && o.geometry.dispose());
        this.ownedMeshes[c] = null;
      }
      if (!arr.some(Boolean)) { this.smoke.setEmitters(`own${c}`, []); continue; }
      const gb = new GeoBuilder(), glow = new GeoBuilder(), em = [];
      buildOwned(this.cities[c], this.H, arr, gb, glow, em);
      const group = new THREE.Group();
      group.add(new THREE.Mesh(gb.build(), this.mats.world));
      if (glow.vertexCount) group.add(new THREE.Mesh(glow.build(), this.mats.glow));
      group.matrixAutoUpdate = false;
      this.scene.add(group);
      this.ownedMeshes[c] = group;
      this.smoke.setEmitters(`own${c}`, em);
    }
  }

  /** synchronous warm-up around a point (used at load) */
  warm(x, z) {
    const r = this.q.view * 0.6;
    for (const ch of this.chunks) {
      if (ch.land && !ch.mesh && Math.hypot(ch.x - x, ch.z - z) < r) this.buildChunk(ch);
    }
    for (let i = 0; i < N_CITIES; i++) {
      const c = this.cities[i].center;
      if (Math.hypot(c[0] - x, c[1] - z) < this.q.view + 200) this.buildTownMesh(i);
    }
  }

  /** visibility + lazy build budget: call every few frames */
  update(x, z) {
    const view = this.q.view, size = CH * this.core.cell;
    const lim = view + size * 0.75;
    for (const ch of this.chunks) {
      if (!ch.land) continue;
      const d = Math.hypot(ch.x - x, ch.z - z);
      if (d < lim) {
        if (ch.mesh) ch.mesh.visible = true;
        else if (!ch.queued) { ch.queued = true; this.queue.push(ch); }
      } else if (ch.mesh) ch.mesh.visible = false;
    }
    for (let i = 0; i < N_CITIES; i++) {
      const c = this.cities[i].center;
      const d = Math.hypot(c[0] - x, c[1] - z);
      const near = d < view + 220;
      if (near && !this.towns[i]) this.buildTownMesh(i);
      if (this.towns[i]) this.towns[i].visible = near;
      if (this.ownedMeshes[i]) this.ownedMeshes[i].visible = near;
    }
    // nearest queued chunk first
    if (this.queue.length) {
      this.queue.sort((a, b) => Math.hypot(b.x - x, b.z - z) - Math.hypot(a.x - x, a.z - z));
    }
  }

  /** build at most one chunk per call (spreads cost across frames) */
  pump() {
    const ch = this.queue.pop();
    if (ch) { ch.queued = false; if (!ch.mesh) this.buildChunk(ch); }
  }
}
