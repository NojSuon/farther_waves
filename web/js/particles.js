// GPU-animated particle systems. CPU cost per frame is a handful of uniforms;
// all motion happens in vertex shaders.
import * as THREE from 'three';
import { CELL, ATLAS_GLSL } from './atlas.js';

const FADE_GLSL = `
uniform vec3 uCam; uniform float uFogNear, uFogFar;
float fogFade(vec3 w){ return 1.0 - smoothstep(uFogNear, uFogFar, distance(w, uCam)); }`;

function pointMat(atlas, uniforms, vs, fs, blending = THREE.NormalBlending) {
  return new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: atlas }, uPR: { value: 1 }, uViewH: { value: 800 }, uCam: { value: new THREE.Vector3() }, uFogNear: { value: 100 }, uFogFar: { value: 600 }, ...uniforms },
    vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending,
  });
}

// ------------------------------------------------------------ precipitation
const PRECIP = {
  rain: { cell: CELL.rain, speed: 60, size: 2.2, swirl: 0.0, color: [0.85, 0.9, 1.0], alpha: 0.65 },
  snow: { cell: CELL.snow, speed: 7, size: 1.2, swirl: 1.6, color: [1, 1, 1], alpha: 0.95 },
  sand: { cell: CELL.sand, speed: 4, size: 2.0, swirl: 2.0, color: [1, 0.85, 0.6], alpha: 0.7 },
  frogs: { cell: CELL.frog, speed: 16, size: 2.6, swirl: 0.8, color: [1, 1, 1], alpha: 1 },
  ducks: { cell: CELL.duck, speed: 14, size: 2.8, swirl: 0.8, color: [1, 1, 1], alpha: 1 },
  gears: { cell: CELL.gear, speed: 22, size: 2.0, swirl: 0.4, color: [1, 1, 1], alpha: 1 },
};

export class Precipitation {
  constructor(scene, atlas, count) {
    const pos = new Float32Array(count * 3), rnd = new Float32Array(count);
    for (let i = 0; i < count; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); rnd[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
    this.mat = pointMat(atlas, {
      uTime: { value: 0 }, uSpeed: { value: 50 }, uSize: { value: 2 }, uSwirl: { value: 0 }, uCell: { value: 12 },
      uBox: { value: new THREE.Vector3(140, 70, 140) }, uWind: { value: new THREE.Vector2() }, uAmount: { value: 0 },
      uColor: { value: new THREE.Color() }, uAlpha: { value: 1 },
    }, /* glsl */`
      attribute float aRnd;
      uniform float uTime, uSpeed, uSize, uSwirl, uAmount, uPR, uViewH;
      uniform vec3 uBox; uniform vec2 uWind; uniform vec3 uCam;
      varying float vA;
      void main(){
        vec3 p = position * uBox;
        float sp = 0.75 + 0.5 * aRnd;
        p.y -= uTime * uSpeed * sp;
        p.xz += uWind * uTime * sp;
        p.x += sin(uTime * 1.3 + aRnd * 40.0) * uSwirl;
        p.z += cos(uTime * 1.1 + aRnd * 30.0) * uSwirl;
        vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        rel.y = mod(p.y - uCam.y + uBox.y * 0.3, uBox.y) - uBox.y * 0.3;
        vec3 w = uCam + rel;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        float on = step(aRnd, uAmount);
        gl_PointSize = on * uSize * uPR * uViewH / max(1.0, -mv.z);
        vA = on * (1.0 - smoothstep(30.0, 70.0, length(rel.xz)));
      }`, /* glsl */`
      uniform sampler2D uAtlas; uniform float uCell, uAlpha; uniform vec3 uColor;
      varying float vA;
      ${ATLAS_GLSL}
      void main(){
        vec4 t = texture2D(uAtlas, atlasUV(uCell, gl_PointCoord));
        if (t.a < 0.05) discard;
        gl_FragColor = vec4(t.rgb * uColor, t.a * vA * uAlpha);
        #include <colorspace_fragment>
      }`);
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
  }
  update(t, cam, kind, amount, wind, light) {
    const u = this.mat.uniforms;
    if (!kind || amount < 0.02) { this.points.visible = false; return; }
    const p = PRECIP[kind];
    this.points.visible = true;
    u.uTime.value = t; u.uCam.value.copy(cam);
    u.uCell.value = p.cell; u.uSpeed.value = p.speed; u.uSize.value = p.size; u.uSwirl.value = p.swirl;
    u.uColor.value.setRGB(p.color[0] * light, p.color[1] * light, p.color[2] * light);
    u.uAlpha.value = p.alpha; u.uAmount.value = amount;
    u.uWind.value.set(wind, wind * 0.3);
  }
}

// ------------------------------------------------------------ chimney smoke
export class Smoke {
  constructor(scene, atlas, perEmitter) {
    this.scene = scene; this.atlas = atlas; this.per = perEmitter;
    this.sets = new Map();
    this.points = null;
    this.mat = pointMat(atlas, { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(2, 1) }, uLight: { value: 1 } }, /* glsl */`
      attribute float aSeed;
      uniform float uTime, uPR, uViewH, uLight; uniform vec2 uWind;
      varying float vA; varying float vShade;
      ${FADE_GLSL}
      void main(){
        float life = fract(uTime * 0.12 + aSeed);
        vec3 w = position;
        w.y += life * 26.0;
        w.x += (sin(aSeed * 60.0 + life * 3.0) * 2.0 + uWind.x * 9.0) * life;
        w.z += (cos(aSeed * 40.0) * 2.0 + uWind.y * 9.0) * life;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (3.0 + life * 9.0) * uPR * uViewH / max(1.0, -mv.z);
        vA = (1.0 - life) * smoothstep(0.0, 0.08, life) * 0.55 * fogFade(w);
        vShade = (0.55 + 0.3 * fract(aSeed * 13.0)) * uLight;
      }`, /* glsl */`
      uniform sampler2D uAtlas;
      varying float vA; varying float vShade;
      ${ATLAS_GLSL}
      void main(){
        vec4 t = texture2D(uAtlas, atlasUV(${CELL.smoke}.0, gl_PointCoord));
        gl_FragColor = vec4(vec3(vShade), t.a * vA);
        #include <colorspace_fragment>
      }`);
  }
  /** emitters = flat [x,y,z,kind,...] */
  setEmitters(key, emitters) {
    this.sets.set(key, emitters);
    this._rebuild();
  }
  _rebuild() {
    let n = 0;
    for (const e of this.sets.values()) n += (e.length / 4) * this.per;
    if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); this.points = null; }
    if (!n) return;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    let k = 0;
    for (const e of this.sets.values()) {
      for (let i = 0; i < e.length; i += 4) {
        for (let j = 0; j < this.per; j++) {
          pos[k * 3] = e[i]; pos[k * 3 + 1] = e[i + 1]; pos[k * 3 + 2] = e[i + 2];
          seed[k] = j / this.per + Math.random() * 0.1;
          k++;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }
  update(t, cam, light) {
    const u = this.mat.uniforms;
    u.uTime.value = t; u.uCam.value.copy(cam); u.uLight.value = light;
  }
}

// ------------------------------------------------------------ ring-buffer trails (wake foam + boat smoke)
export class Trail {
  constructor(scene, atlas, count, opts) {
    this.n = count; this.i = 0; this.opts = opts;
    const pos = new Float32Array(count * 3).fill(0), born = new Float32Array(count).fill(-999), vel = new Float32Array(count * 3);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aBorn = new THREE.BufferAttribute(born, 1).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.BufferAttribute(vel, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aBorn', this.aBorn); g.setAttribute('aVel', this.aVel);
    this.mat = pointMat(atlas, { uTime: { value: 0 }, uLife: { value: opts.life }, uGrow: { value: opts.grow }, uSize0: { value: opts.size }, uLight: { value: 1 }, uTint: { value: new THREE.Color(opts.color) } }, /* glsl */`
      attribute float aBorn; attribute vec3 aVel;
      uniform float uTime, uLife, uGrow, uSize0, uPR, uViewH;
      varying float vA;
      ${FADE_GLSL}
      void main(){
        float age = uTime - aBorn;
        float k = clamp(age / uLife, 0.0, 1.0);
        vec3 w = position + aVel * age;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = step(age, uLife) * (uSize0 + k * uGrow) * uPR * uViewH / max(1.0, -mv.z);
        vA = (1.0 - k) * fogFade(w);
      }`, /* glsl */`
      uniform sampler2D uAtlas; uniform float uLight; uniform vec3 uTint;
      varying float vA;
      ${ATLAS_GLSL}
      void main(){
        vec4 t = texture2D(uAtlas, atlasUV(${opts.cell}.0, gl_PointCoord));
        gl_FragColor = vec4(uTint * uLight, t.a * vA * ${opts.alpha.toFixed(2)});
        #include <colorspace_fragment>
      }`);
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(t, x, y, z, vx = 0, vy = 0, vz = 0) {
    const i = this.i;
    this.aPos.array[i * 3] = x; this.aPos.array[i * 3 + 1] = y; this.aPos.array[i * 3 + 2] = z;
    this.aVel.array[i * 3] = vx; this.aVel.array[i * 3 + 1] = vy; this.aVel.array[i * 3 + 2] = vz;
    this.aBorn.array[i] = t;
    // upload only the touched element
    for (const [a, s] of [[this.aPos, 3], [this.aVel, 3], [this.aBorn, 1]]) {
      if (a.addUpdateRange) a.addUpdateRange(i * s, s);
      a.needsUpdate = true;
    }
    this.i = (i + 1) % this.n;
  }
  update(t, cam, light) {
    const u = this.mat.uniforms;
    u.uTime.value = t; u.uCam.value.copy(cam); u.uLight.value = light;
  }
}

/** keep pixel-ratio / viewport-height dependent uniforms in sync */
export function syncPointUniforms(mats, pr, viewH, fogNear, fogFar) {
  for (const m of mats) {
    const u = m.uniforms;
    u.uPR.value = pr; u.uViewH.value = viewH;
    u.uFogNear.value = fogNear; u.uFogFar.value = fogFar;
  }
}
