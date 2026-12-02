// Ambient wildlife: seagull flocks (one InstancedMesh, wings flap in the vertex shader),
// dolphin pods leaping out of open water, and fish jumping at fishing spots.
// Everything is pooled; per frame it is a handful of matrix updates.
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';
import { wave } from './ocean.js';

function gullGeometry() {
  const gb = new GeoBuilder();
  gb.box(0, -0.15, 0, 1.3, 0.32, 0.34, 0xf4f4f0);         // body (along +x)
  gb.sphere(0.7, 0.05, 0, 0.24, 0.2, 0.2, 0xf4f4f0);       // head
  gb.box(0.95, 0.0, 0, 0.3, 0.07, 0.08, 0xf0b020);         // beak
  gb.box(-0.75, -0.1, 0, 0.5, 0.06, 0.4, 0xdcdcdc);        // tail
  const bodyVerts = gb.vertexCount;
  // wings: two quads each side (inner light grey, tips dark)
  const wing = (s) => {
    gb.tri(0.25, 0, 0, -0.25, 0, 0, -0.1, 0, s * 0.9, 0.85, 0.86, 0.88);
    gb.tri(0.25, 0, 0, -0.1, 0, s * 0.9, 0.2, 0, s * 0.9, 0.85, 0.86, 0.88);
    gb.tri(-0.1, 0, s * 0.9, -0.3, 0, s * 1.7, 0.2, 0, s * 0.9, 0.2, 0.2, 0.22);
  };
  wing(1); wing(-1);
  const g = gb.build();
  // per-vertex wing weight = distance along the span
  const pos = g.attributes.position.array, n = pos.length / 3;
  const w = new Float32Array(n);
  for (let i = bodyVerts; i < n; i++) w[i] = Math.abs(pos[i * 3 + 2]) / 1.7;
  g.setAttribute('aWing', new THREE.BufferAttribute(w, 1));
  g.scale(1.3, 1.3, 1.3);
  return g;
}

function dolphinGeometry(col, belly) {
  const gb = new GeoBuilder();
  gb.sphere(0, 0, 0, 1.6, 0.5, 0.5, col, 1);
  gb.sphere(0.2, -0.15, 0, 1.3, 0.3, 0.38, belly, 0);
  gb.cyl(1.55, 0, 0, 0, 0.2, 0.7, col, 4, 0, 0, -Math.PI / 2); // beak
  gb.tri(-0.3, 0.35, 0, 0.3, 0.35, 0, -0.5, 1.0, 0, 0.3, 0.38, 0.48); // dorsal
  gb.tri(0.3, 0.35, 0, -0.3, 0.35, 0, -0.5, 1.0, 0, 0.3, 0.38, 0.48);
  gb.box(-1.7, -0.05, 0, 0.5, 0.08, 1.2, col); // flukes
  return gb.build();
}

function fishGeometry() {
  const gb = new GeoBuilder();
  gb.sphere(0, 0, 0, 0.45, 0.16, 0.1, 0xc9d6e0, 0);
  gb.tri(-0.4, 0, 0, -0.7, 0.2, 0, -0.7, -0.2, 0, 0.7, 0.78, 0.85);
  gb.tri(-0.4, 0, 0, -0.7, -0.2, 0, -0.7, 0.2, 0, 0.7, 0.78, 0.85);
  return gb.build();
}

export class Wildlife {
  constructor(scene, core, quality, foam) {
    this.core = core; this.foam = foam;
    this.time = { value: 0 };
    // ---------------- gulls
    const gullMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    gullMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.time;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aWing;\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
          float flapOn = smoothstep(-0.2, 0.4, sin(uTime * 0.45 + ph));
          transformed.y += sin(uTime * 8.5 + ph * 7.0) * aWing * 0.9 * flapOn + aWing * 0.25 * (1.0 - flapOn);`);
    };
    this.nFlocks = quality.name === 'low' ? 1 : quality.name === 'medium' ? 2 : 3;
    this.perFlock = quality.name === 'low' ? 5 : 7;
    this.gulls = new THREE.InstancedMesh(gullGeometry(), gullMat, this.nFlocks * this.perFlock);
    this.gulls.frustumCulled = false;
    scene.add(this.gulls);
    this.flocks = Array.from({ length: this.nFlocks }, (_, i) => ({
      x: 0, z: 0, y: 32 + i * 9, r: 14 + i * 4, a: i * 2.1, speed: 0.22 + i * 0.05,
      ox: Math.cos(i * 2.3) * (70 + i * 40), oz: Math.sin(i * 2.3) * (70 + i * 40), init: false,
    }));
    this.gullVis = 0;
    // ---------------- dolphins & fish (pooled meshes)
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const dg = dolphinGeometry(0x6a7f96, 0xdfe6ea), og = dolphinGeometry(0x1d1f24, 0xf2f2f2), fg = fishGeometry();
    this.geos = { dolphin: dg, orca: og, fish: fg };
    this.jumpers = Array.from({ length: quality.name === 'low' ? 4 : 8 }, () => {
      const m = new THREE.Mesh(dg, this.mat);
      m.visible = false; scene.add(m);
      return { m, t: 0, dur: 1, x0: 0, z0: 0, dx: 0, dz: 0, len: 10, h: 4, active: false, splashed: false };
    });
    this.podT = 4; this.fishT = 1;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._s = new THREE.Vector3(1, 1, 1); this._p = new THREE.Vector3();
  }

  _jump(kind, x, z, ang, delay = 0) {
    const j = this.jumpers.find((q) => !q.active);
    if (!j) return;
    const big = kind !== 'fish';
    j.m.geometry = this.geos[kind];
    j.active = true; j.t = -delay; j.splashed = false;
    j.dur = big ? 1.4 + Math.random() * 0.3 : 0.7 + Math.random() * 0.2;
    j.len = big ? 11 + Math.random() * 4 : 2.5 + Math.random() * 1.5;
    j.h = big ? 3.5 + Math.random() * 1.5 : 1.2 + Math.random() * 0.8;
    j.x0 = x; j.z0 = z; j.dx = Math.cos(ang); j.dz = Math.sin(ang);
    j.scale = kind === 'orca' ? 1.6 : big ? 1 : 0.8 + Math.random() * 0.5;
  }
  _splash(t, x, z, n, s) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      this.foam.emit(t, x, 0.3, z, Math.cos(a) * s, 2 + Math.random() * 3 * s, Math.sin(a) * s);
    }
  }

  update(dt, t, bx, bz, ctx) {
    this.time.value = t;
    const core = this.core;
    // ---------------- gulls: by day, near coasts, not in storms
    const wantGulls = !ctx.night && ctx.storm < 0.5 ? 1 : 0;
    this.gullVis += (wantGulls - this.gullVis) * Math.min(1, dt * 0.5);
    this.gulls.visible = this.gullVis > 0.02;
    if (this.gulls.visible) {
      let k = 0;
      for (const f of this.flocks) {
        const tx = bx + f.ox, tz = bz + f.oz;
        if (!f.init || Math.hypot(f.x - tx, f.z - tz) > 600) { f.x = tx; f.z = tz; f.init = true; }
        f.x += (tx - f.x) * Math.min(1, dt * 0.05);
        f.z += (tz - f.z) * Math.min(1, dt * 0.05);
        f.a += dt * f.speed;
        for (let i = 0; i < this.perFlock; i++, k++) {
          const a = f.a + i * (6.28 / this.perFlock) + Math.sin(t * 0.3 + i) * 0.3;
          const r = f.r + Math.sin(i * 1.7) * 5;
          const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
          const y = f.y + Math.sin(t * 0.7 + i * 1.3) * 2.5 + (1 - this.gullVis) * 60;
          const heading = a + Math.PI / 2; // tangent of the circle
          this._e.set(-0.3, -heading, Math.sin(t + i) * 0.1, 'YXZ'); // bank into the turn
          this._q.setFromEuler(this._e);
          this._m.compose(this._p.set(x, y, z), this._q, this._s);
          this.gulls.setMatrixAt(k, this._m);
        }
      }
      this.gulls.instanceMatrix.needsUpdate = true;
    }

    // ---------------- dolphin pods in open, deep water
    this.podT -= dt;
    if (this.podT <= 0) {
      this.podT = 7 + Math.random() * 10;
      const a = Math.random() * 6.28, d = 45 + Math.random() * 90;
      const x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d;
      if (core.heightAt(x, z) < -8 && core.heightAt(x + 20, z) < -6 && ctx.storm < 0.8) {
        const kind = ctx.biome === 0 || ctx.biome === 1 ? 'orca' : 'dolphin';
        const dir = Math.random() * 6.28, n = 1 + ((Math.random() * 3) | 0);
        for (let i = 0; i < n; i++) this._jump(kind, x + (Math.random() - 0.5) * 8, z + (Math.random() - 0.5) * 8, dir + (Math.random() - 0.5) * 0.3, i * 0.45);
      }
    }
    // ---------------- fish hopping at nearby visible spots
    this.fishT -= dt;
    if (this.fishT <= 0) {
      this.fishT = 0.8 + Math.random() * 1.6;
      const sp = core.spots;
      let pick = -1, seen = 0;
      for (let i = 0; i < core.spotCount; i++) {
        const o = i * 8;
        if (!sp[o + 4] || sp[o + 3] !== 1) continue;
        if (Math.hypot(sp[o] - bx, sp[o + 1] - bz) > 180) continue;
        seen++;
        if (Math.random() < 1 / seen) pick = o; // reservoir sample
      }
      if (pick >= 0) this._jump('fish', sp[pick] + (Math.random() - 0.5) * 12, sp[pick + 1] + (Math.random() - 0.5) * 12, Math.random() * 6.28);
    }
    // ---------------- animate jumps
    for (const j of this.jumpers) {
      if (!j.active) continue;
      j.t += dt;
      if (j.t < 0) { j.m.visible = false; continue; }
      const k = j.t / j.dur;
      if (k >= 1) {
        j.active = false; j.m.visible = false;
        this._splash(t, j.x0 + j.dx * j.len, j.z0 + j.dz * j.len, j.scale > 0.9 ? 6 : 3, j.scale > 0.9 ? 2.5 : 1);
        continue;
      }
      if (!j.splashed) { j.splashed = true; this._splash(t, j.x0, j.z0, j.scale > 0.9 ? 5 : 2, j.scale > 0.9 ? 2 : 0.8); }
      const x = j.x0 + j.dx * j.len * k, z = j.z0 + j.dz * j.len * k;
      const y = wave(x, z, t) * 0.8 + Math.sin(k * Math.PI) * j.h - 0.6;
      const pitch = Math.atan2(Math.cos(k * Math.PI) * Math.PI * j.h, j.len);
      j.m.visible = true;
      j.m.position.set(x, y, z);
      j.m.rotation.set(0, -Math.atan2(j.dz, j.dx), pitch, 'YXZ');
      j.m.scale.setScalar(j.scale);
    }
  }
}
