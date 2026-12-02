// Fishing spots (white rings + floating icons) and port beacons.
// Rings: 1 InstancedMesh. Icons: 1 Points draw call for everything.
import * as THREE from 'three';
import { CELL, ATLAS_GLSL } from './atlas.js';
import { SPOT_STRIDE, N_CITIES } from './data.js';
import { wave } from './ocean.js';

const MAX = 72;
const KIND_CELL = [CELL.fish, CELL.eel, CELL.crab, CELL.narwhal, CELL.whale, CELL.squid, CELL.salvage];
const RING_COL = [0xffffff, 0xf3d27a, 0xf3d27a, 0xf3d27a, 0xf3d27a, 0xf3d27a, 0xc89a6a];

export class Spots {
  constructor(scene, core, atlas) {
    this.core = core;
    const ring = new THREE.RingGeometry(5.2, 6.6, 28);
    ring.rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), MAX);
    this.rings.frustumCulled = false;
    this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const col = new THREE.Color();
    for (let i = 0; i < MAX; i++) this.rings.setColorAt(i, col.set(0xffffff));
    scene.add(this.rings);

    const n = MAX + N_CITIES;
    this.n = n;
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCell = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    this.aScale = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aCell', this.aCell);
    g.setAttribute('aAlpha', this.aAlpha); g.setAttribute('aScale', this.aScale);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uPR: { value: 1 }, uViewH: { value: 800 }, uCam: { value: new THREE.Vector3() }, uFogNear: { value: 0 }, uFogFar: { value: 1 } },
      transparent: true, depthWrite: false, depthTest: true,
      vertexShader: /* glsl */`
        attribute float aCell, aAlpha, aScale;
        uniform float uPR, uViewH;
        varying float vCell, vA;
        void main(){
          vec4 mv = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float px = aScale * uPR * uViewH / max(1.0, -mv.z);
          gl_PointSize = clamp(px, aScale > 9.0 ? 26.0 * uPR : 0.0, 72.0 * uPR) * step(0.01, aAlpha);
          vCell = aCell; vA = aAlpha;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uAtlas; varying float vCell, vA;
        ${ATLAS_GLSL}
        void main(){
          vec4 t = texture2D(uAtlas, atlasUV(vCell, gl_PointCoord));
          if (t.a < 0.05) discard;
          gl_FragColor = vec4(t.rgb, t.a * vA);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);

    this.cityList = Array.from({ length: N_CITIES }, (_, c) => core.city(c));
    // port beacons: fixed
    for (let c = 0; c < N_CITIES; c++) {
      const city = this.cityList[c], k = MAX + c;
      this.aPos.array[k * 3] = city.dock[0]; this.aPos.array[k * 3 + 1] = 24; this.aPos.array[k * 3 + 2] = city.dock[1];
      this.aCell.array[k] = CELL.anchor; this.aAlpha.array[k] = 1; this.aScale.array[k] = 10;
    }
    this._m = new THREE.Matrix4(); this._c = col;
    this.highlight = -1;
  }

  update(t, nightLight, cam, view) {
    const core = this.core, s = core.spots, count = core.spotCount;
    const m = this._m;
    // port beacons: far ports are projected onto the edge of view so you can steer by them
    for (let c = 0; c < N_CITIES; c++) {
      const city = this.cityList[c], k = MAX + c;
      const dx = city.dock[0] - cam.x, dz = city.dock[1] - cam.z, d = Math.hypot(dx, dz);
      const lim = view * 0.8;
      const f = d > lim ? lim / d : 1;
      this.aPos.array[k * 3] = cam.x + dx * f; this.aPos.array[k * 3 + 2] = cam.z + dz * f;
      this.aPos.array[k * 3 + 1] = d > lim ? 40 : 24;
      this.aAlpha.array[k] = d > lim ? 0.75 : 1;
    }
    for (let i = 0; i < MAX; i++) {
      if (i >= count) { m.makeScale(0, 0, 0); this.rings.setMatrixAt(i, m); this.aAlpha.array[i] = 0; continue; }
      const o = i * SPOT_STRIDE;
      const x = s[o], z = s[o + 1], kind = s[o + 2], active = s[o + 3], visible = s[o + 4], d = s[o + 7];
      if (!visible) { m.makeScale(0, 0, 0); this.rings.setMatrixAt(i, m); this.aAlpha.array[i] = 0; continue; }
      const y = wave(x, z, t) * 0.6 + 0.35;
      const pulse = 1 + Math.sin(t * 2 + i) * 0.06 + (i === this.highlight ? 0.25 : 0);
      m.makeScale(pulse, 1, pulse).setPosition(x, y, z);
      this.rings.setMatrixAt(i, m);
      this.rings.setColorAt(i, this._c.set(active === 1 ? RING_COL[kind] : 0x777777));
      this.aPos.array[i * 3] = x; this.aPos.array[i * 3 + 1] = y + 7 + Math.sin(t * 2.2 + i * 1.7) * 0.6; this.aPos.array[i * 3 + 2] = z;
      this.aCell.array[i] = active === 1 ? KIND_CELL[kind] : CELL.sleep;
      this.aAlpha.array[i] = Math.min(1, (1 - Math.max(0, (d - 300) / 200))) * (0.6 + 0.4 * nightLight);
      this.aScale.array[i] = kind === 0 ? 7 : 8.5;
    }
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    this.aPos.needsUpdate = this.aCell.needsUpdate = this.aAlpha.needsUpdate = this.aScale.needsUpdate = true;
  }
}
