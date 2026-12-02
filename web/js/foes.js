// Sharks, pirates, cannonballs and the golden waypoint arrow.
// Each foe is one mesh sharing a merged, vertex-coloured geometry per kind (≤6 draw calls).
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';
import { PALETTE as P } from './data.js';
import { wave } from './ocean.js';

const FOE_STRIDE = 8;

function sharkGeo() {
  const g = new GeoBuilder();
  const grey = 0x56636e, belly = 0xc9d2d6;
  // back hump just breaking the water, a tall fin and a tail fin
  g.sphere(0, -0.5, 0, 3.4, 0.9, 1.1, grey, 1);
  g.sphere(0.6, -0.75, 0, 3.0, 0.5, 0.95, belly, 0);
  g.tri(-0.6, 0.2, 0, 1.0, 0.2, 0, -1.0, 3.0, 0, 0.34, 0.39, 0.43); // dorsal fin (both faces)
  g.tri(1.0, 0.2, 0, -0.6, 0.2, 0, -1.0, 3.0, 0, 0.30, 0.35, 0.39);
  g.tri(-3.2, -0.3, 0, -4.6, 1.6, 0, -4.3, -0.2, 0, 0.34, 0.39, 0.43); // tail
  g.tri(-4.6, 1.6, 0, -3.2, -0.3, 0, -4.3, -0.2, 0, 0.30, 0.35, 0.39);
  // angry eyebrows (it is a cartoon shark)
  g.box(2.3, 0.05, 0.75, 0.7, 0.14, 0.12, 0x1a1a1a, 0, 0, -0.35);
  g.box(2.3, 0.05, -0.75, 0.7, 0.14, 0.12, 0x1a1a1a, 0, 0, -0.35);
  g.sphere(2.55, -0.15, 0.78, 0.18, 0.18, 0.1, 0xffffff);
  g.sphere(2.55, -0.15, -0.78, 0.18, 0.18, 0.1, 0xffffff);
  return g.build();
}

function pirateGeo() {
  const g = new GeoBuilder();
  const hull = 0x2a2220, trim = 0x8a1f1f, sail = 0x1b1b1d;
  g.box(0, -1.0, 0, 7.0, 2.0, 3.2, hull);
  g.wedge(3.5, -1.0, 0, 2.6, 2.0, 3.2, hull);
  g.box(-3.1, 1.0, 0, 1.4, 1.2, 3.2, hull); // poop deck
  g.box(0, 0.8, 0, 7.2, 0.3, 3.3, trim);
  g.box(0, 1.0, 0, 7.0, 0.2, 3.0, 0x5a3a22);
  // mast, black sail, skull, red flag
  g.cyl(0.4, 1.1, 0, 0.16, 0.18, 9.5, P.teakDark, 6);
  g.box(0.4, 3.0, 0, 0.18, 5.2, 4.6, sail);
  g.sphere(0.55, 5.9, 0, 0.1, 0.9, 0.8, 0xf4efe2, 0); // skull
  g.box(0.6, 5.0, 0, 0.1, 0.25, 1.2, 0xf4efe2, 0, 0.7, 0); // crossbones
  g.box(0.6, 5.0, 0, 0.1, 0.25, 1.2, 0xf4efe2, 0, -0.7, 0);
  g.box(0.4, 10.2, 0.8, 0.06, 0.9, 1.4, 0xd02a1a);
  // bow cannon & a smokestack: these are STEAM pirates
  g.cyl(3.6, 1.2, 0, 0.3, 0.38, 1.8, P.ironDark, 6, 0, 0, -Math.PI / 2);
  g.cyl(-2.0, 1.1, 0, 0.45, 0.55, 3.0, P.iron, 6);
  g.torus(-2.0, 4.0, 0, 0.5, 0.12, P.copper);
  // portholes
  for (const xx of [-1.5, 0.5, 2.2]) for (const zz of [-1.62, 1.62]) g.cyl(xx, -0.2, zz, 0.3, 0.3, 0.08, P.brass, 6, 0, Math.PI / 2);
  return g.build();
}

export class Foes {
  constructor(scene, core, mats, foam, smoke) {
    this.core = core; this.foam = foam; this.smoke = smoke;
    this.n = core.e.max_foes();
    this.geo = [sharkGeo(), pirateGeo()];
    this.meshes = [];
    this.foamT = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const m = new THREE.Mesh(this.geo[0], mats.world);
      m.visible = false;
      m.matrixAutoUpdate = true;
      scene.add(m);
      this.meshes.push(m);
    }
    this.view = null;
  }
  views() {
    if (!this.view || this.view.buffer !== this.core.e.memory.buffer) this.view = new Float32Array(this.core.e.memory.buffer, this.core.e.foes_ptr(), this.n * FOE_STRIDE);
    return this.view;
  }
  /** nearest chasing foe distance (for music/warnings) */
  nearestThreat(bx, bz) {
    const v = this.views();
    let best = Infinity, kind = -1;
    for (let i = 0; i < this.n; i++) {
      const o = i * FOE_STRIDE;
      if (v[o + 4] !== 2) continue;
      const d = Math.hypot(v[o] - bx, v[o + 1] - bz);
      if (d < best) { best = d; kind = v[o + 3]; }
    }
    return { d: best, kind };
  }
  pos(i) { const v = this.views(), o = i * FOE_STRIDE; return [v[o], v[o + 1]]; }
  update(dt, t) {
    const v = this.views();
    for (let i = 0; i < this.n; i++) {
      const o = i * FOE_STRIDE, m = this.meshes[i];
      const state = v[o + 4];
      if (!state) { m.visible = false; continue; }
      const x = v[o], z = v[o + 1], h = v[o + 2], kind = v[o + 3], hit = v[o + 5], sp = v[o + 6];
      if (m.geometry !== this.geo[kind]) m.geometry = this.geo[kind];
      m.visible = true;
      const y = wave(x, z, t) * 0.9;
      m.position.set(x, kind === 0 ? y - 0.2 + Math.sin(t * 3 + i) * 0.15 : y + 0.25, z);
      // a cannon hit makes them spin and wobble comically
      const spin = hit < 1.2 ? (1.2 - hit) * 9 : 0;
      m.rotation.set(kind === 1 ? Math.sin(t * 1.3 + i) * 0.06 : 0, -h + spin, kind === 0 ? Math.sin(t * 6 + i) * 0.12 : Math.sin(t * 0.9 + i) * 0.05);
      const s = hit < 0.4 ? 1 + Math.sin(hit * 40) * 0.15 : 1;
      m.scale.setScalar(s);
      this.foamT[i] -= dt;
      if (sp > 3 && this.foamT[i] <= 0) {
        this.foamT[i] = kind === 0 ? 0.12 : 0.1;
        const fx = Math.cos(h), fz = Math.sin(h);
        this.foam.emit(t, x - fx * 3.5, y + 0.2, z - fz * 3.5, -fx, 0, -fz);
        if (kind === 1 && Math.random() < 0.4) this.smoke.emit(t, x - fx * 2, y + 4.5, z - fz * 2, 0.4, 2.2, 0.3);
      }
    }
  }
}

/** pooled cannonballs: arc from the boat to a point, splash + smoke */
export class Cannon {
  constructor(scene, foam, smoke) {
    this.foam = foam; this.smoke = smoke;
    const geo = new THREE.IcosahedronGeometry(0.45, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1612 });
    this.balls = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false; scene.add(m);
      return { m, t: 0, dur: 0, a: new THREE.Vector3(), b: new THREE.Vector3() };
    });
  }
  fire(t, from, to) {
    const b = this.balls.find((x) => !x.m.visible) || this.balls[0];
    b.a.copy(from); b.b.copy(to); b.t = 0;
    b.dur = Math.max(0.25, from.distanceTo(to) / 140);
    b.m.visible = true;
    for (let k = 0; k < 5; k++) this.smoke.emit(t, from.x, from.y + 1, from.z, (Math.random() - 0.5) * 4, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 4);
  }
  update(dt, t) {
    for (const b of this.balls) {
      if (!b.m.visible) continue;
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      b.m.position.lerpVectors(b.a, b.b, k);
      b.m.position.y += Math.sin(k * Math.PI) * (4 + b.dur * 10);
      if (k >= 1) {
        b.m.visible = false;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          this.foam.emit(t, b.b.x, b.b.y + 0.5, b.b.z, Math.cos(a) * 3, 4 + Math.random() * 3, Math.sin(a) * 3);
        }
      }
    }
  }
}

/** golden brass arrow floating above the boat, pointing at the current goal */
export class Waypoint {
  constructor(scene) {
    const g = new GeoBuilder();
    g.box(-0.9, -0.25, 0, 3.0, 0.5, 0.7, 0xf3d27a); // shaft (along +x)
    g.wedge(0.6, -0.25, 0, 1.6, 0.5, 2.0, 0xd4a93a); // head
    g.gear(-2.5, -0.25, 0, 0.55, 0x8a6418, 0, 0);
    this.mesh = new THREE.Mesh(g.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  update(t, bx, bz, target) {
    const m = this.mesh;
    if (!target) { m.visible = false; return; }
    const dx = target.x - bx, dz = target.z - bz, d = Math.hypot(dx, dz);
    m.visible = d > 30;
    if (!m.visible) return;
    m.position.set(bx, 9 + Math.sin(t * 3) * 0.5, bz);
    m.rotation.set(0, -Math.atan2(dz, dx), 0);
    const s = 1.4 + Math.sin(t * 6) * 0.08;
    m.scale.set(s, s, s);
  }
}
