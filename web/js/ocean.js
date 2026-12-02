// Single camera-following ocean plane. Depth + biome tint come from a baked
// RGBA texture (from the Rust height grid): shallows, shore foam and per-biome
// water colour cost one texture fetch. Waves are vertex-shader sines.
import * as THREE from 'three';
import { BIOMES } from './data.js';

export function wave(x, z, t) {
  return Math.sin(x * 0.045 + t * 1.1) * 0.45 + Math.sin(z * 0.06 - t * 0.9) * 0.35 + Math.sin((x + z) * 0.028 + t * 0.6) * 0.4;
}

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

export class Ocean {
  constructor(scene, core, quality) {
    this.size = quality.view * 2.2;
    this.step = this.size / quality.oceanSeg;
    const geo = new THREE.PlaneGeometry(this.size, this.size, quality.oceanSeg, quality.oceanSeg);
    geo.rotateX(-Math.PI / 2);
    this.uniforms = {
      uTime: { value: 0 }, uMap: { value: bakeMap(core) },
      uUvScale: { value: 1 / (core.grid * core.cell) }, uUvOff: { value: core.half + core.cell / 2 },
      uWaveAmp: { value: 1 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
      uAmb: { value: new THREE.Color(0.6, 0.6, 0.6) }, uFogColor: { value: new THREE.Color() },
      uFogNear: { value: 100 }, uFogFar: { value: 600 }, uCam: { value: new THREE.Vector3() },
      uBoat: { value: new THREE.Vector2() }, uLightR: { value: 30 }, uLightAmt: { value: 0 }, uTea: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        uniform float uTime, uWaveAmp, uUvScale, uUvOff;
        uniform sampler2D uMap;
        varying vec3 vW; varying vec4 vMap;
        float wave(vec2 p, float t){ return sin(p.x*0.045+t*1.1)*0.45 + sin(p.y*0.06-t*0.9)*0.35 + sin((p.x+p.y)*0.028+t*0.6)*0.4; }
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec4 m = texture2D(uMap, (w.xz + uUvOff) * uUvScale);
          float h = mix(-12.0, 4.0, m.a);
          float damp = smoothstep(-0.5, -6.0, h);
          w.y += wave(w.xz, uTime) * uWaveAmp * (0.25 + 0.75 * damp);
          vW = w.xyz; vMap = m;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSunDir, uSunCol, uAmb, uFogColor, uCam;
        uniform float uFogNear, uFogFar, uTime, uLightR, uLightAmt, uTea;
        uniform vec2 uBoat;
        varying vec3 vW; varying vec4 vMap;
        void main(){
          float h = mix(-12.0, 4.0, vMap.a);
          vec3 tint = mix(vMap.rgb, vec3(0.55, 0.36, 0.18), uTea);
          float sh = smoothstep(-10.0, -0.8, h);
          vec3 col = mix(tint * 0.5, tint * 1.2 + 0.05, sh);
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
          if (n.y < 0.0) n = -n;
          float diff = max(dot(n, uSunDir), 0.0);
          col *= uAmb + uSunCol * diff * 0.55;
          vec3 v = normalize(uCam - vW);
          float spec = pow(max(dot(n, normalize(v + uSunDir)), 0.0), 70.0);
          col += uSunCol * spec * 0.55;
          float shore = smoothstep(-2.8, -0.4, h);
          float band = step(0.6, fract(h * 1.2 - uTime * 0.35 + sin(vW.x * 0.07 + vW.z * 0.05) * 0.25)) * shore;
          col = mix(col, vec3(0.96) * (uAmb + uSunCol * 0.5), clamp(max(band * 0.7, smoothstep(-0.9, -0.15, h)), 0.0, 1.0));
          float d = distance(vW.xz, uBoat);
          col += vec3(1.0, 0.72, 0.38) * uLightAmt * (1.0 - smoothstep(uLightR * 0.15, uLightR, d)) * 0.45;
          float fd = distance(vW, uCam);
          col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, fd));
          gl_FragColor = vec4(col, 1.0);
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
