// GeoBuilder: bakes many primitives into ONE vertex-coloured BufferGeometry
// (one draw call per chunk/city/boat). Normals are skipped: materials use
// flatShading, which derives facet normals in the fragment shader.
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _c = new THREE.Color();
const cache = new Map();

function tmpl(key, make) {
  let a = cache.get(key);
  if (!a) {
    let g = make();
    if (g.index) g = g.toNonIndexed();
    a = g.attributes.position.array;
    g.dispose();
    cache.set(key, a);
  }
  return a;
}

function wedgeGeo() {
  // triangular-section prism, base on x=0 (z ±0.5, y 0..1) tapering to an edge at x=1
  const v = [
    0, 0, -0.5, 1, 0, 0, 0, 0, 0.5, // bottom
    0, 1, -0.5, 0, 1, 0.5, 1, 1, 0, // top
    0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, // back
    0, 0, -0.5, 0, 1, -0.5, 1, 1, 0, 0, 0, -0.5, 1, 1, 0, 1, 0, 0, // side a
    0, 0, 0.5, 1, 0, 0, 1, 1, 0, 0, 0, 0.5, 1, 1, 0, 0, 1, 0.5, // side b
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return g;
}
function roofGeo() {
  // gable roof: ridge along x at y=1, eaves at z=±0.5, x in [-0.5,0.5]
  const v = [
    -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0,
    -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, 0.5, 0, 0.5,
    -0.5, 0, -0.5, -0.5, 1, 0, -0.5, 0, 0.5,
    0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return g;
}

export class GeoBuilder {
  constructor() { this.pos = []; this.col = []; }

  _push(arr, x, y, z, sx, sy, sz, ry, color, rx, rz, jitter) {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _c.set(color);
    if (jitter) { const j = 1 + (Math.random() - 0.5) * jitter; _c.r *= j; _c.g *= j; _c.b *= j; }
    const P = this.pos, C = this.col, e = _m.elements;
    for (let i = 0; i < arr.length; i += 3) {
      const ax = arr[i], ay = arr[i + 1], az = arr[i + 2];
      P.push(e[0] * ax + e[4] * ay + e[8] * az + e[12], e[1] * ax + e[5] * ay + e[9] * az + e[13], e[2] * ax + e[6] * ay + e[10] * az + e[14]);
      C.push(_c.r, _c.g, _c.b);
    }
    return this;
  }
  box(x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0, jitter = 0) {
    // y is the BOTTOM of the box
    const a = tmpl('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
    return this._push(a, x, y, z, w, h, d, ry, color, rx, rz, jitter);
  }
  cyl(x, y, z, rTop, rBot, h, color, seg = 6, ry = 0, rx = 0, rz = 0, jitter = 0) {
    const ratio = rBot === 0 ? 0 : Math.round((rTop / rBot) * 20) / 20;
    const a = tmpl(`cyl${ratio}:${seg}`, () => new THREE.CylinderGeometry(ratio, 1, 1, seg, 1).translate(0, 0.5, 0));
    return this._push(a, x, y, z, rBot, h, rBot, ry, color, rx, rz, jitter);
  }
  cone(x, y, z, r, h, color, seg = 6, ry = 0, jitter = 0) { return this.cyl(x, y, z, 0, r, h, color, seg, ry, 0, 0, jitter); }
  sphere(x, y, z, sx, sy, sz, color, detail = 0, ry = 0, jitter = 0) {
    const a = tmpl(`ico${detail}`, () => new THREE.IcosahedronGeometry(1, detail));
    return this._push(a, x, y, z, sx, sy, sz, ry, color, 0, 0, jitter);
  }
  dome(x, y, z, r, h, color, seg = 8) {
    const a = tmpl(`dome${seg}`, () => new THREE.SphereGeometry(1, seg, 4, 0, Math.PI * 2, 0, Math.PI / 2));
    return this._push(a, x, y, z, r, h, r, 0, color, 0, 0, 0);
  }
  roof(x, y, z, w, h, d, color, ry = 0) {
    const a = tmpl('roof', roofGeo);
    return this._push(a, x, y, z, w, h, d, ry, color, 0, 0, 0);
  }
  wedge(x, y, z, l, h, w, color, ry = 0) {
    const a = tmpl('wedge', wedgeGeo);
    return this._push(a, x, y, z, l, h, w, ry, color, 0, 0, 0);
  }
  torus(x, y, z, R, tube, color, rx = Math.PI / 2, ry = 0, seg = 10) {
    const k = Math.round((tube / R) * 20) / 20;
    const a = tmpl(`tor${k}:${seg}`, () => new THREE.TorusGeometry(1, k, 4, seg));
    return this._push(a, x, y, z, R, R, R, ry, color, rx, 0, 0);
  }
  /** brass cog: disc + teeth */
  gear(x, y, z, r, color, ry = 0, rx = Math.PI / 2) {
    this.cyl(x, y, z, r * 0.82, r * 0.82, r * 0.25, color, 10, ry, rx);
    const teeth = 8;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      // teeth in the gear plane (gear axis = local y rotated by rx about x)
      _v.set(Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9).applyEuler(_e.set(rx, ry, 0, 'YXZ'));
      this.box(x + _v.x, y + _v.y - r * 0.12, z + _v.z, r * 0.28, r * 0.25, r * 0.28, color, ry, rx, 0);
    }
    return this;
  }
  /** raw triangle with a flat colour */
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b) {
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.col.push(r, g, b, r, g, b, r, g, b);
  }
  get vertexCount() { return this.pos.length / 3; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.computeBoundingSphere();
    this.pos = this.col = null;
    return g;
  }
}

/** deterministic hash rng */
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return (s & 0xffffff) / 0x1000000;
  };
}
