// Sky dome (gradient, sun, moon, stars, aurora, lightning all in one shader),
// lights, low-poly clouds and drifting steampunk airships (instanced).
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';
import { PALETTE as P } from './data.js';

const KEYS = [ // tod, top, horizon, sun colour, sun intensity, ambient
  [0.00, 0x0b1330, 0x1c2648, 0x6f80b8, 0.15, 0.30],
  [0.20, 0x141b3c, 0x3a3560, 0x8a7fb8, 0.15, 0.32],
  [0.26, 0x3b5b99, 0xf0a070, 0xffb070, 0.70, 0.55],
  [0.34, 0x4a8fd0, 0xbfe0f0, 0xfff0d0, 1.00, 0.75],
  [0.50, 0x3f8fdc, 0xcfe8f4, 0xffffff, 1.10, 0.80],
  [0.66, 0x4a8fd0, 0xbfe0f0, 0xfff0d0, 1.00, 0.75],
  [0.74, 0x3a4f8f, 0xf08a5a, 0xff9a5a, 0.70, 0.55],
  [0.80, 0x141b3c, 0x3a3560, 0x8a7fb8, 0.15, 0.32],
  [1.00, 0x0b1330, 0x1c2648, 0x6f80b8, 0.15, 0.30],
].map(([t, a, b, c, i, m]) => ({ t, top: new THREE.Color(a), hor: new THREE.Color(b), sun: new THREE.Color(c), i, m }));

const _a = new THREE.Color(), _b = new THREE.Color();
function sample(tod, key, out) {
  for (let k = 0; k < KEYS.length - 1; k++) {
    const A = KEYS[k], B = KEYS[k + 1];
    if (tod >= A.t && tod <= B.t) {
      const f = (tod - A.t) / (B.t - A.t);
      if (typeof A[key] === 'number') return A[key] + (B[key] - A[key]) * f;
      return out.copy(A[key]).lerp(B[key], f);
    }
  }
  return KEYS[0][key];
}

function airshipGeometry() {
  const gb = new GeoBuilder();
  gb.sphere(0, 0, 0, 16, 5.5, 5.5, 0xb8693a, 1);         // envelope
  for (let i = -2; i <= 2; i++) gb.torus(i * 5, 0, 0, 5.4 - Math.abs(i) * 0.6, 0.25, P.brass, 0, Math.PI / 2, 10);
  gb.box(-17, -1, -0.2, 5, 6, 0.4, P.brassDark);          // fins
  gb.box(-17, -0.2, -3, 5, 0.4, 6, P.brassDark);
  gb.box(-5, -8.5, -1.6, 10, 2.6, 3.2, P.teak);           // gondola
  gb.box(-5.5, -6.2, -1.8, 11, 0.5, 3.6, P.brass);
  for (const z of [-1.4, 1.4]) gb.cyl(-5, -6, z, 0.12, 0.12, 2.6, P.ironDark, 3);
  gb.gear(-11, -7, 0, 1.8, P.brass, 0, 0);               // propeller cog
  gb.box(1, -8, -1.7, 1, 1, 0.1, 0xffd27a);
  return gb.build();
}

export class Sky {
  constructor(scene, quality, mats) {
    this.q = quality;
    this.radius = quality.view * 0.95;
    this.uniforms = {
      uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uAurora: { value: 0 },
      uFlash: { value: 0 }, uTime: { value: 0 }, uCloudy: { value: 0 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(this.radius, 24, 12),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
        fragmentShader: /* glsl */`
          uniform vec3 uTop, uHor, uSunDir; uniform float uNight, uAurora, uFlash, uTime, uCloudy;
          varying vec3 vDir;
          float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
          void main(){
            vec3 d = normalize(vDir);
            float t = clamp(d.y, 0.0, 1.0);
            vec3 col = mix(uHor, uTop, pow(t, 0.55));
            float sd = max(dot(d, uSunDir), 0.0);
            col += vec3(1.0, 0.85, 0.55) * smoothstep(0.9975, 0.999, sd) * (1.0 - uCloudy);
            col += vec3(1.0, 0.6, 0.3) * pow(sd, 10.0) * 0.25 * (1.0 - uNight);
            float md = max(dot(d, -uSunDir), 0.0);
            col += vec3(0.85, 0.9, 1.0) * smoothstep(0.9985, 0.9992, md) * uNight * (1.0 - uCloudy);
            vec3 sp = floor(d * 260.0);
            col += step(0.9975, hash(sp)) * uNight * (1.0 - uCloudy) * t * 0.9;
            if (uAurora > 0.0) {
              float a = sin(d.x * 7.0 + uTime * 0.4 + sin(d.z * 5.0 + uTime * 0.3) * 2.0) * 0.5 + 0.5;
              float band = smoothstep(0.08, 0.3, t) * smoothstep(0.75, 0.35, t);
              col += mix(vec3(0.1, 1.0, 0.55), vec3(0.75, 0.25, 1.0), a) * band * uAurora * (0.55 + 0.45 * sin(d.z * 14.0 + uTime));
            }
            col += uFlash;
            gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`,
      }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -2;
    this.dome = dome;
    scene.add(dome);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 0.8);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.0);
    scene.add(this.hemi, this.sun, this.sun.target);

    // clouds: one instanced mesh
    const cg = new THREE.IcosahedronGeometry(1, 0);
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.92 });
    this.clouds = new THREE.InstancedMesh(cg, this.cloudMat, quality.clouds * 3);
    this.clouds.frustumCulled = false;
    this.cloudData = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < quality.clouds; i++) {
      const base = { x: (Math.random() - 0.5) * 2, z: (Math.random() - 0.5) * 2, y: 120 + Math.random() * 60, parts: [] };
      for (let k = 0; k < 3; k++) base.parts.push([(k - 1) * 28 + Math.random() * 10, Math.random() * 6, Math.random() * 16, 26 + Math.random() * 20, 7 + Math.random() * 5, 18 + Math.random() * 12]);
      this.cloudData.push(base);
    }
    this._m = m; this._q = q; this._s = s; this._p = p;
    scene.add(this.clouds);

    // airships
    this.ships = new THREE.InstancedMesh(airshipGeometry(), mats.world, quality.airships);
    this.ships.frustumCulled = false;
    this.shipData = Array.from({ length: quality.airships }, (_, i) => ({ r: 500 + i * 380, a: i * 2.1, s: 0.012 + i * 0.004, y: 95 + i * 25 }));
    scene.add(this.ships);
    this.flash = 0;
    this.color = { fog: new THREE.Color(), amb: new THREE.Color(), sunCol: new THREE.Color() };
  }

  /**
   * @param tod 0..1   @param wx weather visuals {dark, tint(Color|null), intensity, aurora, lightning}
   */
  update(dt, t, tod, cam, wx, fogTarget) {
    const u = this.uniforms;
    u.uTime.value = t;
    sample(tod, 'top', u.uTop.value);
    sample(tod, 'hor', u.uHor.value);
    const sunI = sample(tod, 'i'), amb = sample(tod, 'm');
    sample(tod, 'sun', this.color.sunCol);
    const night = 1 - Math.min(1, Math.max(0, (sunI - 0.15) / 0.55));
    u.uNight.value = night;
    // sun path
    const a = (tod - 0.25) * Math.PI * 2;
    u.uSunDir.value.set(Math.cos(a) * 0.8, Math.sin(a), 0.35).normalize();
    // weather tint
    const k = wx.intensity;
    if (wx.tint) {
      _a.copy(wx.tint).multiplyScalar(0.35 + 0.65 * (1 - night * 0.8));
      u.uHor.value.lerp(_a, k * 0.85);
      u.uTop.value.lerp(_b.copy(_a).multiplyScalar(0.8), k * 0.7);
    }
    const dark = Math.max(-0.2, wx.dark * k);
    u.uTop.value.multiplyScalar(1 - dark); u.uHor.value.multiplyScalar(1 - dark * 0.7);
    u.uCloudy.value = Math.min(1, k * (wx.dark > 0.2 ? 1 : 0.4));
    u.uAurora.value = (wx.aurora ? k : 0) * Math.max(0.35, night);

    // lightning
    if (wx.lightning && k > 0.5 && Math.random() < dt * 0.25) this.flash = 1;
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const fl = this.flash * (0.5 + 0.5 * Math.sin(t * 60));
    u.uFlash.value = fl * 0.6;

    // lights: when the sun is down the directional light becomes moonlight
    const sd = u.uSunDir.value;
    const up = sd.y > -0.05 ? sd : _p.set(-sd.x, -sd.y, -sd.z);
    this.sun.position.set(cam.x + up.x * 200, up.y * 200, cam.z + up.z * 200);
    this.sun.target.position.set(cam.x, 0, cam.z);
    this.sun.color.copy(this.color.sunCol);
    this.sun.intensity = (sunI * (1 - dark * 0.8)) + fl * 2;
    this.hemi.color.copy(u.uTop.value).lerp(_a.set(0xffffff), 0.5);
    this.hemi.groundColor.copy(u.uHor.value).multiplyScalar(0.6);
    this.hemi.intensity = amb * 1.3 * (1 - dark * 0.5) + fl;
    this.color.amb.copy(u.uHor.value).multiplyScalar(0.25).add(_a.setScalar(amb * 0.85 * (1 - dark * 0.5) + fl * 0.5));
    // fog colour = horizon
    fogTarget.copy(u.uHor.value);
    this.color.fog.copy(u.uHor.value);

    this.dome.position.copy(cam);

    // clouds drift + wrap around camera
    const R = this.q.view * 0.9;
    this.cloudMat.color.setScalar(0.35 + 0.65 * (1 - night * 0.7)).lerp(_a.set(0x55595e), Math.min(1, dark * 1.6));
    const m = this._m, q = this._q, s = this._s, p = this._p;
    let n = 0;
    const W = 2 * R, wrap = (v) => ((v % W) + W) % W;
    for (const c of this.cloudData) {
      c.x += dt * 0.004; // drifts east with the trade winds
      const X = cam.x + wrap(c.x * R - cam.x) - R;
      const Z = cam.z + wrap(c.z * R - cam.z) - R;
      for (const pt of c.parts) {
        m.compose(p.set(X + pt[0], c.y + pt[1], Z + pt[2]), q, s.set(pt[3], pt[4], pt[5]));
        this.clouds.setMatrixAt(n++, m);
      }
    }
    this.clouds.instanceMatrix.needsUpdate = true;

    // airships circle the ocean
    for (let i = 0; i < this.shipData.length; i++) {
      const d = this.shipData[i];
      d.a += dt * d.s;
      const x = Math.cos(d.a) * d.r, z = Math.sin(d.a) * d.r * 1.2;
      q.setFromAxisAngle(_p.set(0, 1, 0), -d.a - Math.PI / 2);
      m.compose(_p.set(x, d.y + Math.sin(t * 0.5 + i) * 3, z), q, s.set(1, 1, 1));
      this.ships.setMatrixAt(i, m);
    }
    this.ships.instanceMatrix.needsUpdate = true;
    return { night, amb, sunI, dark };
  }
}
const _p = new THREE.Vector3();
