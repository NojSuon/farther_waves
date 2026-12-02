// Single camera-following ocean plane.
// - Gerstner waves (4 trains) in the vertex shader: sharp crests, rounded troughs.
//   The SAME height function runs in JS (wave()) so boats, foes and props ride the swell.
// - Depth + biome tint come from one baked RGBA texture (from the Rust height grid).
// - Fragment: analytic + detail normals (one baked tiling normal map, 2 taps), fresnel sky
//   reflection, sun glitter, subsurface glow through crests, crest foam, shallow-water
//   caustics, sandy shallows and surf lines rolling onto the beaches.
import * as THREE from 'three';
import { BIOMES } from './data.js';

// [dirX, dirZ, wavelength, amplitude, steepness]
const TRAINS = [
  [0.96, 0.28, 62, 0.46, 0.55],
  [-0.37, 0.93, 37, 0.30, 0.5],
  [0.71, -0.71, 21, 0.16, 0.45],
  [-0.94, -0.33, 12.5, 0.08, 0.4],
].map(([x, z, L, A, S]) => {
  const k = (2 * Math.PI) / L, n = Math.hypot(x, z);
  return { dx: x / n, dz: z / n, k, w: Math.sqrt(9.8 * k), A, S };
});

/** shared wave state: main.js sets amp each frame (storms make it bigger) */
export const waveState = { amp: 1 };

/** ocean surface height at (x, z) and time t — matches the vertex shader */
export function wave(x, z, t) {
  let y = 0;
  for (let i = 0; i < 4; i++) {
    const W = TRAINS[i];
    y += W.A * Math.sin(W.k * (W.dx * x + W.dz * z) - W.w * t);
  }
  return y * waveState.amp;
}

const GLSL_TRAINS = TRAINS.map((W) => `vec4(${W.dx.toFixed(4)}, ${W.dz.toFixed(4)}, ${W.k.toFixed(5)}, ${W.w.toFixed(5)})`).join(',');
const GLSL_AMPS = TRAINS.map((W) => `vec2(${W.A.toFixed(3)}, ${W.S.toFixed(3)})`).join(',');

function bakeMap(core) {
  const g = core.grid, hs = core.heights, bs = core.biomes;
  const r = new Float32Array(g * g), gg = new Float32Array(g * g), b = new Float32Array(g * g);
  const cols = BIOMES.map((x) => new THREE.Color(x.water));
  for (let i = 0; i < g * g; i++) { const c = cols[bs[i]] || cols[6]; r[i] = c.r; gg[i] = c.g; b[i] = c.b; }
  // separable box blur so biome water colours blend over ~100m
  const blur = (src, rad) => {
    const tmp = new Float32Array(g * g), out = new Float32Array(g * g);
    for (let y = 0; y < g; y++) {
      let acc = 0, n = 0;
      for (let x = -rad; x < g + rad; x++) {
        if (x + rad < g) { acc += src[y * g + x + rad]; n++; }
        if (x - rad - 1 >= 0) { acc -= src[y * g + x - rad - 1]; n--; }
        if (x >= 0 && x < g) tmp[y * g + x] = acc / n;
      }
    }
    for (let x = 0; x < g; x++) {
      let acc = 0, n = 0;
      for (let y = -rad; y < g + rad; y++) {
        if (y + rad < g) { acc += tmp[(y + rad) * g + x]; n++; }
        if (y - rad - 1 >= 0) { acc -= tmp[(y - rad - 1) * g + x]; n--; }
        if (y >= 0 && y < g) out[y * g + x] = acc / n;
      }
    }
    return out;
  };
  const R = blur(r, 6), G = blur(gg, 6), B = blur(b, 6);
  const data = new Uint8Array(g * g * 4);
  for (let i = 0; i < g * g; i++) {
    data[i * 4] = R[i] * 255; data[i * 4 + 1] = G[i] * 255; data[i * 4 + 2] = B[i] * 255;
    data[i * 4 + 3] = Math.max(0, Math.min(255, ((hs[i] + 12) / 16) * 255));
  }
  const tex = new THREE.DataTexture(data, g, g, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** tiling detail texture: RG = ripple normal (xz), B = foam/caustic noise, A = second noise */
function bakeDetail(N = 128) {
  // tileable value noise via wrapped lattice, a few octaves
  const lattice = (f, seed) => {
    const L = new Float32Array(f * f);
    let s = seed;
    for (let i = 0; i < f * f; i++) { s = (s * 16807) % 2147483647; L[i] = s / 2147483647; }
    return L;
  };
  const sample = (L, f, u, v) => {
    const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y), tx = x - xi, ty = y - yi;
    const a = L[(yi % f) * f + (xi % f)], b = L[(yi % f) * f + ((xi + 1) % f)];
    const c = L[((yi + 1) % f) * f + (xi % f)], d = L[((yi + 1) % f) * f + ((xi + 1) % f)];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const oct = [[4, 1, 11], [8, 0.5, 23], [16, 0.25, 37], [32, 0.12, 53]].map(([f, a, s]) => ({ f, a, L: lattice(f, s) }));
  const oct2 = [[6, 1, 71], [12, 0.5, 89], [24, 0.25, 97]].map(([f, a, s]) => ({ f, a, L: lattice(f, s) }));
  const H = new Float32Array(N * N), H2 = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let h = 0, h2 = 0;
    for (const o of oct) h += sample(o.L, o.f, x / N, y / N) * o.a;
    for (const o of oct2) h2 += sample(o.L, o.f, x / N, y / N) * o.a;
    H[y * N + x] = h; H2[y * N + x] = h2 / 1.75;
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const dx = H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)];
    const dz = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
    data[i * 4] = Math.max(0, Math.min(255, 128 + dx * 160));
    data[i * 4 + 1] = Math.max(0, Math.min(255, 128 + dz * 160));
    data[i * 4 + 2] = Math.max(0, Math.min(255, (H[i] / 1.87) * 255));
    data[i * 4 + 3] = Math.max(0, Math.min(255, H2[i] * 255));
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export class Ocean {
  constructor(scene, core, quality) {
    this.size = quality.view * 2.2;
    this.step = this.size / quality.oceanSeg;
    const geo = new THREE.PlaneGeometry(this.size, this.size, quality.oceanSeg, quality.oceanSeg);
    geo.rotateX(-Math.PI / 2);
    this.uniforms = {
      uTime: { value: 0 }, uMap: { value: bakeMap(core) }, uDetail: { value: bakeDetail() },
      uUvScale: { value: 1 / (core.grid * core.cell) }, uUvOff: { value: core.half + core.cell / 2 },
      uWaveAmp: { value: 1 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
      uAmb: { value: new THREE.Color(0.6, 0.6, 0.6) }, uFogColor: { value: new THREE.Color() },
      uFogNear: { value: 100 }, uFogFar: { value: 600 }, uCam: { value: new THREE.Vector3() },
      uBoat: { value: new THREE.Vector2() }, uLightR: { value: 30 }, uLightAmt: { value: 0 }, uTea: { value: 0 },
      uTop: { value: new THREE.Color(0x3f8fdc) }, uHor: { value: new THREE.Color(0xcfe8f4) }, uNight: { value: 0 },
    };
    const hq = quality.name !== 'low';
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      defines: hq ? { HQ: 1 } : {},
      vertexShader: /* glsl */`
        uniform float uTime, uWaveAmp, uUvScale, uUvOff;
        uniform sampler2D uMap;
        varying vec3 vW; varying vec4 vMap; varying vec3 vN; varying float vCrest;
        const vec4 T[4] = vec4[4](${GLSL_TRAINS});
        const vec2 A[4] = vec2[4](${GLSL_AMPS});
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec4 m = texture2D(uMap, (w.xz + uUvOff) * uUvScale);
          float h = mix(-12.0, 4.0, m.a);
          float damp = (0.25 + 0.75 * smoothstep(-0.5, -6.0, h)) * uWaveAmp;
          vec2 p = w.xz;
          vec3 disp = vec3(0.0); vec2 slope = vec2(0.0);
          for (int i = 0; i < 4; i++) {
            float th = T[i].z * dot(T[i].xy, p) - T[i].w * uTime;
            float s = sin(th), c = cos(th);
            float amp = A[i].x * damp;
            // Gerstner: points orbit, bunching up under the crests
            disp.xz += T[i].xy * (A[i].y / (T[i].z * 4.0)) * c * min(damp, 1.4);
            disp.y += amp * s;
            slope += T[i].xy * (amp * T[i].z * c);
          }
          w.xyz += disp;
          vW = w.xyz; vMap = m;
          vN = normalize(vec3(-slope.x, 1.0, -slope.y));
          vCrest = disp.y / max(0.3, 1.1 * damp);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSunDir, uSunCol, uAmb, uFogColor, uCam, uTop, uHor;
        uniform float uFogNear, uFogFar, uTime, uLightR, uLightAmt, uTea, uNight, uWaveAmp;
        uniform vec2 uBoat;
        uniform sampler2D uDetail;
        varying vec3 vW; varying vec4 vMap; varying vec3 vN; varying float vCrest;
        void main(){
          float h = mix(-12.0, 4.0, vMap.a);
          float fd = distance(vW, uCam);
          vec3 v = (uCam - vW) / fd;
          // --- normals: swell + two scrolling ripple layers (fade with distance)
          vec3 n = vN;
          vec4 d1 = texture2D(uDetail, vW.xz * 0.045 + vec2(uTime * 0.018, uTime * 0.011));
          #ifdef HQ
            vec4 d2 = texture2D(uDetail, vW.xz * 0.11 - vec2(uTime * 0.025, -uTime * 0.02));
            vec2 rip = (d1.rg + d2.rg - 1.0) * 0.9;
          #else
            vec4 d2 = d1;
            vec2 rip = (d1.rg - 0.5) * 0.9;
          #endif
          float ripK = (1.0 - smoothstep(60.0, 260.0, fd)) * (0.6 + 0.4 * uWaveAmp);
          n = normalize(n + vec3(rip.x, 0.0, rip.y) * ripK);

          // --- body colour: deep → shallow → sand showing through
          vec3 tint = mix(vMap.rgb, vec3(0.55, 0.36, 0.18), uTea);
          float sh = smoothstep(-11.0, -0.6, h);
          vec3 deep = tint * 0.32 + vec3(0.0, 0.015, 0.03);
          vec3 shallow = tint * 1.18 + vec3(0.05, 0.09, 0.07);
          vec3 col = mix(deep, shallow, sh * sh);
          col = mix(col, vec3(0.78, 0.7, 0.5), smoothstep(-2.6, -0.4, h) * 0.45 * (1.0 - uTea));
          float light = max(dot(n, uSunDir), 0.0);
          col *= uAmb * 0.9 + uSunCol * (0.25 + light * 0.45);

          // --- shallow caustics (sun-dappled seabed)
          float caus = pow(abs(d1.b - d2.a), 0.5);
          caus = smoothstep(0.75, 0.95, 1.0 - caus) * smoothstep(-6.0, -1.2, h) * (1.0 - smoothstep(-1.2, -0.3, h));
          col += uSunCol * caus * 0.22 * (1.0 - uNight);

          // --- subsurface glow through crests (looking toward the sun)
          float sss = pow(clamp(dot(v, -vec3(uSunDir.x, 0.0, uSunDir.z)) * 0.5 + 0.5, 0.0, 1.0), 3.0) * clamp(vCrest, 0.0, 1.0);
          col += tint * vec3(0.4, 1.2, 1.0) * sss * 0.35 * (1.0 - uNight * 0.8);

          // --- fresnel sky reflection
          vec3 r = reflect(-v, n);
          vec3 sky = mix(uHor, uTop, pow(clamp(r.y, 0.0, 1.0), 0.6));
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
          col = mix(col, sky, clamp(fres * 0.85, 0.0, 0.85));

          // --- sun glitter: broad sheen + sharp sparkles
          vec3 hv = normalize(v + uSunDir);
          float nh = max(dot(n, hv), 0.0);
          col += uSunCol * (pow(nh, 60.0) * 0.35 + pow(nh, 700.0) * 3.0) * (1.0 - uNight * 0.7);

          // --- foam: whitecaps on crests (more in storms) + surf rolling onto beaches
          float noiseF = d1.b * 0.6 + d2.a * 0.4;
          float cap = smoothstep(0.62, 0.95, vCrest + (uWaveAmp - 1.0) * 0.18) * smoothstep(0.42, 0.62, noiseF);
          float shore = smoothstep(-3.2, -0.5, h);
          float rollT = fract(h * 0.9 - uTime * 0.28 + noiseF * 0.5);
          float surf = smoothstep(0.55, 0.62, rollT) * (1.0 - smoothstep(0.62, 0.9, rollT)) * shore;
          float edge = smoothstep(-1.0, -0.2, h) * smoothstep(0.25, 0.55, noiseF + 0.2);
          float foam = clamp(max(max(cap, surf * 0.85), edge), 0.0, 1.0);
          col = mix(col, vec3(0.96, 0.98, 1.0) * (uAmb + uSunCol * 0.6), foam * 0.9);

          // --- boat lantern pool at night
          float d = distance(vW.xz, uBoat);
          float lp = clamp(1.0 - d / uLightR, 0.0, 1.0); lp *= lp;
          float lgl = pow(max(dot(n, normalize(v + vec3(0.0, 0.6, 0.0))), 0.0), 40.0);
          col = col * (1.0 + vec3(1.4, 0.9, 0.45) * lp * uLightAmt) + vec3(1.0, 0.62, 0.28) * uLightAmt * lp * (0.06 + lgl * 0.5);

          col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, fd));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    scene.add(this.mesh);
  }
  update(cam, t) {
    // snap to the vertex grid so waves don't "swim"
    const s = this.step;
    this.mesh.position.set(Math.round(cam.x / s) * s, 0, Math.round(cam.z / s) * s);
    this.uniforms.uTime.value = t;
    this.uniforms.uCam.value.copy(cam);
  }
}
