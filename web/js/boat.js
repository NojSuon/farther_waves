// The player's steam paddle-tug. Every upgrade changes the model.
// 4 draw calls: hull (vertex colours), glow (lamps/windows), paddle wheels, googly pupils.
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';
import { PALETTE as P } from './data.js';
import { wave } from './ocean.js';

const HULL_COL = [0x6e4424, 0x4a4d55, 0x3d5a4e, 0xb8693a, 0xc9a227];
const STRIPE_COL = [0xefe6d2, 0xc9a227, 0xc9a227, 0x4f9d8a, 0xf4efe2];

export class Boat {
  constructor(scene, mats, quality, foam, smoke) {
    this.mats = mats; this.foam = foam; this.smoke = smoke;
    this.group = new THREE.Group();
    this.tilt = new THREE.Group(); // pitch/roll inside yaw
    this.group.add(this.tilt);
    scene.add(this.group);
    this.key = '';
    this.stacks = [];
    this.wheel = null; this.pupils = null;
    this.lean = 0; this.foamT = 0; this.smokeT = 0;
    if (quality.boatLight) {
      this.light = new THREE.PointLight(0xffc070, 0, 60, 1.6);
      this.light.position.set(1.5, 5, 0);
      this.tilt.add(this.light);
    }
  }

  rebuild(lv) {
    const key = lv.join(',');
    if (key === this.key) return;
    this.key = key;
    for (const c of [...this.tilt.children]) if (c !== this.light) { this.tilt.remove(c); c.geometry && c.geometry.dispose(); }
    const [e, h, u, l, g] = lv;
    const L = 1 + h * 0.07;
    const hullCol = HULL_COL[u], stripe = STRIPE_COL[u], deck = 0x9a6a3a;
    const gb = new GeoBuilder(), glow = new GeoBuilder();

    // --- hull
    gb.box(0, -1.0, 0, 7.6 * L, 2.0, 3.4, hullCol);
    gb.wedge(3.8 * L, -1.0, 0, 2.6, 2.0, 3.4, hullCol);
    gb.cyl(-3.8 * L, -1.0, 0, 1.7, 1.7, 2.0, hullCol, 10);
    gb.box(0, 0.55, 0, 7.7 * L, 0.35, 3.5, stripe);
    gb.box(0, -1.05, 0, 7.4 * L, 0.5, 3.0, 0x2a1d18); // waterline / keel
    gb.box(0, 1.0, 0, 7.6 * L, 0.2, 3.2, deck);
    gb.wedge(3.8 * L, 1.0, 0, 2.5, 0.2, 3.2, deck);
    gb.cyl(-3.8 * L, 1.0, 0, 1.6, 1.6, 0.2, deck, 10);
    for (let i = -3; i <= 3; i++) for (const zz of [-1.6, 1.6]) gb.cyl(i * 1.1 * L, 1.2, zz, 0.08, 0.08, 0.7, P.brass, 4);
    gb.box(0, 1.85, 1.6, 7.6 * L, 0.12, 0.12, P.brass);
    gb.box(0, 1.85, -1.6, 7.6 * L, 0.12, 0.12, P.brass);
    if (u >= 1) for (let i = -2; i <= 2; i++) for (const zz of [-1.72, 1.72]) gb.box(i * 1.5 * L, -0.6, zz, 1.3, 1.0, 0.1, u >= 3 ? 0x9a5530 : 0x5b5f66);
    if (u >= 2) for (let i = -3; i <= 3; i++) for (const zz of [-1.74, 1.74]) gb.sphere(i * 1.1 * L, 0.2, zz, 0.12, 0.12, 0.12, P.brass);
    // rubber tyres as fenders (tug classic)
    for (const xx of [-2.2, 0, 2.2]) for (const zz of [-1.85, 1.85]) gb.torus(xx * L, 0.0, zz, 0.45, 0.16, 0x1d1d1d, 0, Math.PI / 2, 8);

    // --- paddle housings
    for (const zz of [1.75, -2.35]) {
      gb.cyl(0.3, 0.2, zz, 1.75, 1.75, 0.6, hullCol, 10, 0, Math.PI / 2);
      gb.torus(0.3, 0.2, zz + 0.3, 1.78, 0.1, P.brass, 0, 0, 12);
    }

    // --- cabin / wheelhouse
    gb.box(-0.6, 1.1, 0, 2.8, 2.3, 2.5, 0xefe6d2);
    gb.box(-0.6, 3.4, 0, 3.3, 0.3, 3.0, P.copper);
    gb.box(-0.6, 3.7, 0, 1.4, 0.5, 1.4, P.brass);
    for (const zz of [-0.7, 0, 0.7]) glow.box(0.82, 2.3, zz, 0.08, 0.7, 0.5, 0xffd27a);
    for (const xx of [-1.3, 0.1]) for (const zz of [-1.28, 1.28]) glow.box(xx, 2.3, zz, 0.7, 0.7, 0.06, 0xffd27a);
    gb.gear(-0.6, 2.6, 1.3, 0.55, P.brass, 0, Math.PI / 2); // decorative cog on the cabin

    // --- engine: boilers + smokestacks
    const nStacks = [1, 1, 2, 2, 3][e];
    const sr = 0.4 + e * 0.07, sh = 2.4 + e * 0.5;
    this.stacks = [];
    if (e >= 1) gb.cyl(-2.4, 1.6, 0.0, 0.8, 0.8, 1.8 * L, P.copper, 8, 0, 0, Math.PI / 2);
    for (let i = 0; i < nStacks; i++) {
      const zz = nStacks === 1 ? 0 : (i / (nStacks - 1) - 0.5) * 1.6;
      const xx = -2.2 - (nStacks === 3 && i === 1 ? 0.6 : 0);
      gb.cyl(xx, 1.1, zz, sr, sr * 1.1, sh, e >= 4 ? 0xd8d8e0 : P.brass, 8);
      gb.cyl(xx, 1.1 + sh, zz, sr * 1.15, sr * 1.15, 0.45, 0x1d1d1d, 8);
      if (e >= 4) glow.torus(xx, 1.1 + sh * 0.6, zz, sr * 1.3, 0.08, 0x7fe0ff, Math.PI / 2, 0, 10);
      this.stacks.push(new THREE.Vector3(xx, 1.6 + sh, zz));
    }

    // --- cargo hold
    const aft = -3.6 * L;
    const crate = (x, y, z, s, c) => gb.box(x, y, z, s, s, s, c, 0, 0, 0, 0.1);
    if (h <= 2) {
      crate(aft, 1.2, 0.6, 0.9, P.teak);
      if (h >= 1) { crate(aft, 1.2, -0.6, 0.9, 0x8a5a2b); gb.cyl(aft + 0.9, 1.2, 1.0, 0.35, 0.35, 0.9, P.rust, 6); }
      if (h >= 2) { crate(aft, 2.1, 0.0, 0.85, 0x6b7a3a); crate(aft + 0.9, 1.2, -0.9, 0.8, P.teak); }
    } else {
      gb.box(aft, 1.2, 0, 1.6, 1.4, 2.6, 0x2f6f8f);
      for (let k = -2; k <= 2; k++) gb.box(aft + 0.81, 1.25, k * 0.5, 0.05, 1.3, 0.12, 0x24566f);
      if (h >= 4) gb.box(aft, 2.6, 0, 1.6, 1.4, 2.6, 0xb8452a);
    }

    // --- mast + flag
    gb.cyl(1.4, 1.1, 0, 0.1, 0.14, 5.5, P.teakDark, 5);
    gb.box(1.55, 5.6, 0, 1.6, 0.9, 0.06, 0xc0392b);
    gb.box(1.55, 5.6, 0, 0.5, 0.9, 0.07, P.brass);

    // --- lanterns
    glow.box(-0.85, 3.95, -0.25, 0.5, 0.5, 0.5, 0xffc864);
    if (l >= 1) { glow.box(1.25, 4.4, -0.2, 0.4, 0.4, 0.4, 0xffc864); glow.box(-3.9 * L, 1.8, -0.2, 0.4, 0.4, 0.4, 0xffc864); }
    if (l >= 2) { gb.cyl(0.4, 3.7, 0, 0.45, 0.45, 0.9, P.brass, 8, 0, 0, -Math.PI / 2); glow.cyl(1.32, 3.7, 0, 0.38, 0.38, 0.06, 0xfff4c8, 8, 0, 0, -Math.PI / 2); }
    if (l >= 3) for (let i = -2; i <= 2; i++) glow.sphere(i * 1.4 * L, 2.05, 1.6, 0.14, 0.14, 0.14, 0xffe0a0), glow.sphere(i * 1.4 * L, 2.05, -1.6, 0.14, 0.14, 0.14, 0xffe0a0);
    if (l >= 4) { for (let k = 0; k < 3; k++) gb.torus(1.4, 5.0 + k * 0.4, 0, 0.5 - k * 0.12, 0.06, P.copper, Math.PI / 2, 0, 10); glow.sphere(1.4, 6.6, 0, 0.35, 0.35, 0.35, 0x9fe8ff); }

    // --- fishing gear
    if (g === 0) gb.cyl(-3.0 * L, 1.1, 1.3, 0.04, 0.07, 4, P.teak, 4, 0, 0.6, 0.5);
    if (g >= 1) { for (const zz of [-1.1, 1.1]) { gb.box(-1.9 * L + 0.4, 1.1, zz, 0.8, 0.6, 0.6, 0x3a3a3a); gb.box(-1.9 * L + 0.4, 1.1, zz, 0.85, 0.08, 0.65, P.brass); } }
    if (g >= 2) { gb.cyl(4.2 * L, 1.1, 0, 0.35, 0.45, 0.6, P.ironDark, 6); gb.cyl(4.2 * L, 1.6, 0, 0.12, 0.18, 2.2, P.brass, 6, 0, 0, -1.25); }
    if (g >= 3) { gb.cyl(2.4, 1.1, 0.9, 0.18, 0.22, 3.4, P.ironDark, 5); gb.box(3.2, 4.3, 0.9, 2.6, 0.25, 0.25, P.brass, 0, 0, -0.3); gb.cyl(4.4, 2.6, 0.9, 0.04, 0.04, 1.4, P.ironDark, 3); }
    if (g >= 4) gb.gear(-0.6, 4.6, 0, 0.6, P.brass, 0, 0);

    // --- figurehead: golden rubber duck (gilded hull only)
    if (u >= 4) {
      gb.sphere(6.0 * L, 1.0, 0, 0.6, 0.45, 0.45, 0xffd23a);
      gb.sphere(6.3 * L, 1.55, 0, 0.32, 0.32, 0.32, 0xffd23a);
      gb.box(6.6 * L, 1.45, 0, 0.3, 0.12, 0.2, 0xff8a1a);
    }
    // --- googly eyes
    for (const zz of [-1.32, 1.32]) gb.sphere(4.25 * L, 0.35, zz, 0.55, 0.55, 0.3, 0xffffff, 1);
    const pg = new GeoBuilder();
    pg.sphere(0, 0, 0, 0.26, 0.26, 0.12, 0x111111, 1);
    const pGeo = pg.build();
    this.pupils = [];
    for (const zz of [-1, 1]) {
      const p = new THREE.Mesh(pGeo, this.mats.world);
      p.userData.base = new THREE.Vector3(4.25 * L + 0.12, 0.35, zz * 1.62);
      p.position.copy(p.userData.base);
      this.tilt.add(p);
      this.pupils.push(p);
    }

    this.tilt.add(new THREE.Mesh(gb.build(), this.mats.world));
    this.tilt.add(new THREE.Mesh(glow.build(), this.mats.boatGlow));

    // --- paddle wheels (one mesh, both sides share the axle)
    const wb = new GeoBuilder();
    const R = 1.55;
    for (const zz of [2.05, -2.05]) {
      wb.cyl(0, 0, zz - 0.25, 0.3, 0.3, 0.5, P.ironDark, 6, 0, Math.PI / 2);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        wb.box(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55 - 0.2, zz, R * 0.9, 0.4, 0.45, k % 2 ? P.teak : 0x8a1f1f, 0, 0, a);
      }
    }
    this.wheel = new THREE.Mesh(wb.build(), this.mats.world);
    this.wheel.position.set(0.3, 0.2, 0);
    this.tilt.add(this.wheel);
    this.length = 7.6 * L;
  }

  update(dt, t, x, z, heading, speed, turn, night, lightR) {
    const gx = this.group;
    const y = wave(x, z, t) * 0.9;
    gx.position.set(x, y + 0.25, z);
    gx.rotation.y = -heading;
    const fx = Math.cos(heading), fz = Math.sin(heading);
    const bow = wave(x + fx * 4, z + fz * 4, t), stern = wave(x - fx * 4, z - fz * 4, t);
    const port = wave(x - fz * 2, z + fx * 2, t), stbd = wave(x + fz * 2, z - fx * 2, t);
    this.lean += ((-turn * Math.min(1, Math.abs(speed) / 15)) * 0.12 - this.lean) * Math.min(1, dt * 3);
    this.tilt.rotation.z = Math.atan2(bow - stern, 8) * 0.9 + speed * 0.003;
    this.tilt.rotation.x = Math.atan2(port - stbd, 4) * 0.9 + this.lean;
    if (this.wheel) this.wheel.rotation.z -= speed * dt * 0.55;
    // googly pupils jiggle with speed and turning
    for (const p of this.pupils) {
      const b = p.userData.base;
      p.position.set(b.x + Math.sin(t * 9) * 0.05 * Math.min(1, Math.abs(speed) / 10), b.y + Math.sin(t * 13 + b.z) * 0.08 * Math.min(1, Math.abs(speed) / 6) - 0.05, b.z - turn * 0.1);
    }
    if (this.light) { this.light.intensity = night * 40; this.light.distance = lightR * 1.3; }

    // wake foam
    this.foamT -= dt;
    const sp = Math.abs(speed);
    if (sp > 1 && this.foamT <= 0) {
      this.foamT = 0.06;
      const sx = x - fx * this.length * 0.55, sz = z - fz * this.length * 0.55;
      for (const side of [-1, 1]) {
        const ox = -fz * side * 1.3, oz = fx * side * 1.3;
        this.foam.emit(t, sx + ox, y + 0.3, sz + oz, ox * 0.8, 0, oz * 0.8);
      }
      // paddle splash
      for (const side of [-1, 1]) this.foam.emit(t, x - fz * side * 2.4, y + 0.4, z + fx * side * 2.4, -fx * 2 - fz * side, 0.6, -fz * 2 + fx * side);
    }
    // stack smoke (more when throttling)
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = sp > 1 ? 0.12 : 0.35;
      const c = Math.cos(-heading), s = Math.sin(-heading);
      for (const st of this.stacks) {
        const wx = x + st.x * c + st.z * s, wz = z - st.x * s + st.z * c;
        this.smoke.emit(t, wx, y + st.y, wz, -fx * speed * 0.4 + 0.6, 2.5, -fz * speed * 0.4 + 0.3);
      }
    }
  }
}
