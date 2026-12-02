// Farther Waves — bootstrap + main loop.
import * as THREE from 'three';
import { loadCore } from './core.js';
import { resolveQuality, isTouch } from './quality.js';
import { buildAtlas, CELL } from './atlas.js';
import { Ocean, waveState } from './ocean.js';
import { Wildlife } from './wildlife.js';
import { Sky } from './sky.js';
import { World } from './terrain.js';
import { Spots } from './spots.js';
import { Precipitation, Smoke, Trail, syncPointUniforms } from './particles.js';
import { Boat } from './boat.js';
import { OrbitFollow } from './camera.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Foes, Cannon, Waypoint } from './foes.js';
import { Sound } from './audio.js';
import { Tutorial } from './tutorial.js';
import { t, L, setLang, applyStatic } from './i18n.js';
import { STATE as S, WEATHER, CITIES, SPECIES, GOODS, N_UPG, N_CITIES, N_BIOMES } from './data.js';

applyStatic();
const loadingText = document.getElementById('loading-text');
const say = (s) => { loadingText.textContent = s; };
const $ = (id) => document.getElementById(id);

async function main() {
  const Q = resolveQuality();
  if (isTouch()) document.body.classList.add('touch');

  // ---------------------------------------------------------------- renderer
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, stencil: false, powerPreference: 'high-performance' });
  let pr = Math.min(window.devicePixelRatio || 1, Q.maxPR);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe2ee, Q.view * 0.35, Q.view);
  scene.background = null;
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, Q.view + 120);

  say(t('loadingWasm'));
  const core = await loadCore('./core.wasm');
  const loaded = core.load();

  say(t('loadingWorld'));
  await new Promise((r) => setTimeout(r, 0));
  const atlas = buildAtlas();
  const mats = {
    world: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    boatGlow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  // Wind: anything built in GeoBuilder "plant mode" carries an aSway weight; trees, palms,
  // grass and reeds sway in the vertex shader (towns/boats have no aSway → untouched).
  const windU = { uTime: { value: 0 }, uWind: { value: 1 } };
  mats.world.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windU.uTime; sh.uniforms.uWind = windU.uWind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSway;\nuniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aSway > 0.0) {
          vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
          float ph = wp.x * 0.11 + wp.z * 0.07;
          float gust = 0.55 + 0.45 * sin(uTime * 0.37 + wp.x * 0.004 + wp.z * 0.003);
          float s = (sin(uTime * 1.7 + ph) * 0.65 + sin(uTime * 3.3 + ph * 1.9) * 0.25) * gust;
          transformed.x += s * aSway * uWind;
          transformed.z += s * aSway * uWind * 0.6;
        }`);
  };
  const smoke = new Smoke(scene, atlas, Q.smokePer);
  const ocean = new Ocean(scene, core, Q);
  const sky = new Sky(scene, Q, mats);
  const world = new World(scene, core, Q, mats, smoke);
  const spots = new Spots(scene, core, atlas);
  const precip = new Precipitation(scene, atlas, Q.rain);
  const foam = new Trail(scene, atlas, 140, { cell: CELL.foam, life: 1.8, size: 1.6, grow: 3.5, color: 0xffffff, alpha: 0.75 });
  const boatSmoke = new Trail(scene, atlas, 90, { cell: CELL.smoke, life: 3.2, size: 1.5, grow: 6, color: 0x9a9590, alpha: 0.55 });
  const boat = new Boat(scene, mats, Q, foam, boatSmoke);
  const foes = new Foes(scene, core, mats, foam, boatSmoke);
  const wildlife = new Wildlife(scene, core, Q, foam);
  const cannon = new Cannon(scene, foam, boatSmoke);
  const waypoint = new Waypoint(scene);
  const orbit = new OrbitFollow(camera, (x, z) => core.heightAt(x, z));
  const pointMats = [precip.mat, smoke.mat, foam.mat, boatSmoke.mat, spots.mat];
  const audio = new Sound();

  const st = core.state;
  const levels = () => Array.from({ length: N_UPG }, (_, i) => st[S.UPG0 + i]);
  boat.rebuild(levels());
  world.syncOwned();
  orbit.snapBehind(st[S.HEADING]);
  orbit.target.set(st[S.X], 3, st[S.Z]);
  world.warm(st[S.X], st[S.Z]);

  // ---------------------------------------------------------------- UI, menu, input
  let panelOpen = false, menuOpen = true, hasSave = loaded;
  const ui = new UI(core, {
    audio,
    onAction: () => doAction(),
    onPanel: (open) => { panelOpen = open; input.locked = open || ui.mgActive() || menuOpen; if (!open) core.save(); },
    onUpgrade: () => { boat.rebuild(levels()); audio.fanfare(); },
    onOwned: () => { world.syncOwned(); audio.fanfare(); },
    onSave: () => core.save(),
    onReset: () => newVoyage(),
    onMenu: (open) => setMenu(open),
    onCoins: () => audio.coin(),
    onClick: () => audio.click(),
    onReel: (ok) => audio.reel(ok),
    onRepair: () => audio.bell(),
    onAccepted: () => audio.whistle(),
    onDelivered: () => audio.fanfare(),
    onLangChange: () => { if (menuOpen) ui.showMenu(true, hasSave); },
  });
  const input = new Input(canvas, orbit, {
    onTele: () => audio.telegraph(),
    onKey: (k) => {
      if (ui.mgActive()) { if (k === ' ' || k === 'e' || k === 'enter') ui.mgHit(); return; }
      if (k === 'escape') { if (panelOpen) ui.closePanel(); else setMenu(!menuOpen); return; }
      if (panelOpen || menuOpen) return;
      if (k === 'e' || k === ' ' || k === 'enter') doAction();
      else if (k === 'f') fire();
      else if (k === 'c') ui.openCargo();
      else if (k === 'm') ui.openMap();
    },
  });
  const tutorial = new Tutorial({
    core, input, ui, audio,
    menuOpen: () => menuOpen,
    fishTons: () => { let s = 0; for (const v of core.cargoFish) s += v; return s; },
  });

  function setMenu(open) {
    if (ui.mgActive()) return;
    if (open && panelOpen) ui.closePanel();
    menuOpen = open;
    input.locked = open || panelOpen;
    ui.showMenu(open, hasSave);
    if (!open) hasSave = true;
    else core.save();
  }
  function newVoyage() {
    core.wipe();
    try { localStorage.removeItem('brassbait.tut'); localStorage.removeItem('brassbait.track'); } catch (_) { /* ignore */ }
    location.reload();
  }
  $('m-continue').onclick = () => { audio.start(); audio.whistle(); setMenu(false); };
  $('m-tutorial').onclick = () => { tutorial.restart(); setMenu(false); };
  $('m-settings').onclick = () => { setMenu(false); ui.openSettings(); };
  $('m-new').onclick = () => { if (confirm(t('resetConfirm'))) newVoyage(); };
  document.querySelectorAll('.lang-switch button').forEach((b) => { b.onclick = () => { setLang(b.dataset.lang); ui.showMenu(true, hasSave); }; });
  $('fire-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fire(); });

  // ?debug in the URL exposes internals for testing in the console
  if (new URLSearchParams(location.search).has('debug')) window.bb = { core, scene, renderer, camera, input, ui, tutorial, audio, fire, spawn: (k = 0, d = 60) => core.e.debug_spawn_foe(k, d), tp: (x, z, h = 0, t = -1) => core.e.debug_teleport(x, z, h, t) };

  let nearest = -1;
  function doAction() {
    if (panelOpen || menuOpen || ui.mgActive()) return;
    const docked = st[S.DOCKED];
    if (docked >= 0) { input.setTele(0, true); ui.openPort(docked); return; }
    if (nearest >= 0) startFishing(nearest);
  }
  function startFishing(i) {
    const r = core.e.fish_begin(i);
    if (r === -1) return ui.toast(t('nothingBiting'), 'warn');
    if (r === -2) return ui.toast(t('needGear'), 'warn');
    if (r === -3) return ui.toast(t('holdFullWarn'), 'warn');
    input.setTele(0, true);
    input.locked = true;
    audio.splash();
    ui.startMinigame(r, st[S.DIFF], st[S.GEAR], (ok) => {
      const res = core.e.fish_end(ok ? 1 : 0);
      input.locked = panelOpen || menuOpen;
      if (!ok) return ui.toast(`🎣 ${L.miss()}`, 'warn');
      audio.splash();
      if (r === 16) {
        if (st[S.RW_KIND] === 0) ui.toast(t('wallet', { n: st[S.RW_AMT] }), 'good');
        else ui.toast(t('salvaged', { n: st[S.RW_AMT], g: `${GOODS[st[S.RW_IDX]].emo} ${L.good(st[S.RW_IDX])}` }), 'good');
        audio.coin();
      } else {
        ui.toast(t('caught', { emo: SPECIES[r].emo, name: L.species(r), t: res.toFixed(2), quip: L.quip(r) }), 'good');
      }
      core.save();
    });
  }

  // ---------------------------------------------------------------- cannon
  const _from = new THREE.Vector3(), _to = new THREE.Vector3();
  let reloadToastT = 0;
  function fire() {
    if (panelOpen || menuOpen || ui.mgActive()) return;
    audio.start();
    const r = core.e.fire_cannon(orbit.yaw);
    if (r === -2) {
      if (performance.now() - reloadToastT > 1500) { reloadToastT = performance.now(); ui.toast(t('reloading')); }
      return;
    }
    audio.cannon();
    shake = Math.max(shake, 0.25);
    const bx = st[S.X], bz = st[S.Z];
    _from.set(bx + Math.cos(orbit.yaw) * 3, 2.5, bz + Math.sin(orbit.yaw) * 3);
    if (r >= 0) { const [fx, fz] = foes.pos(r); _to.set(fx, 0.5, fz); }
    else { _to.set(bx + Math.cos(orbit.yaw) * 70, 0, bz + Math.sin(orbit.yaw) * 70); ui.toast(t('cannonMiss')); }
    cannon.fire(clock.elapsedTime, _from, _to);
  }

  // ---------------------------------------------------------------- events from Rust
  let shake = 0;
  function onEvent(code, a, b) {
    const pb = st[S.BIOME];
    switch (code) {
      case 1: {
        const w = WEATHER[b];
        if (a === pb) ui.toast(`${t('wxStart', { emo: w.emo, name: L.weather(b) })}${L.wnote(b) ? ' ' + L.wnote(b) : ''}`, 'warn');
        else if (Math.random() < 0.5) ui.toast(t('gossip', { w: L.weather(b), b: L.biome(a) }));
        break;
      }
      case 2: if (a === pb) ui.toast(t('clears')); break;
      case 3: ui.toast(t('crunch', { n: Math.round(a) }), 'warn'); shake = 0.5; audio.crunch(); break;
      case 4: ui.toast(t('sank', { c: CITIES[a].name, f: Math.round(b) }), 'warn'); orbit.snapBehind(st[S.HEADING]); input.setTele(0, true); audio.crunch(); break;
      case 6: ui.toast(t('melt'), 'warn'); break;
      case 7: ui.toast(`${t('newDay', { d: a })}${b > 1 ? t('income', { n: Math.round(b) }) : ''}`, 'good'); if (b > 1) audio.coin(); break;
      case 8: ui.toast(t('nightFalls')); break;
      case 9: ui.toast(t('dawn')); break;
      case 10: ui.toast(t('edge'), 'warn'); break;
      case 12: { const c = Math.floor(a / 4), n = a % 4; ui.toast(t('missionFail', { npc: L.npc(c, n) }), 'warn'); break; }
      case 13:
        if (a === 0) { ui.toast(b > 0 ? t('sharkBite', { t: b.toFixed(1) }) : t('sharkBite0'), 'warn'); audio.bite(); }
        else { ui.toast(t('pirateRaid', { n: Math.round(b) }), 'warn'); audio.crunch(); }
        shake = 0.6;
        break;
      case 14: ui.toast(t(a === 0 ? 'pushedShark' : 'pushedPirate'), 'good'); break;
    }
  }

  // ---------------------------------------------------------------- sizing / adaptive resolution
  function resize() {
    renderer.setPixelRatio(pr);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  // Adaptive resolution. The target is the display's real ceiling (learned as the best
  // sustained fps seen: 30/60/90/120 Hz), so frame-capped devices aren't punished.
  let frames = 0, acc = 0, goodSecs = 0, workAcc = 0, refresh = 0, seconds = 0;
  const fpsEl = $('fps');
  function adapt(dt, workMs) {
    frames++; acc += dt; workAcc += workMs;
    if (acc < 1) return;
    const fps = frames / acc, work = workAcc / frames;
    frames = 0; acc = 0; workAcc = 0; seconds++;
    if (seconds > 2) refresh = Math.max(refresh * 0.995, fps); // ignore load hitches
    if (!fpsEl.hidden) fpsEl.textContent = `${fps.toFixed(0)}/${refresh.toFixed(0)} fps · js ${work.toFixed(1)}ms · ${Q.name} · ${pr.toFixed(2)}x · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris`;
    if (document.hidden || seconds < 4) return;
    const target = Math.min(refresh, 60);
    if (fps < target * 0.8 && pr > Q.minPR) { pr = Math.max(Q.minPR, pr - 0.1); resize(); goodSecs = 0; }
    else if (fps >= target * 0.95) { if (++goodSecs >= 3 && pr < Math.min(devicePixelRatio || 1, Q.maxPR)) { pr = Math.min(Q.maxPR, pr + 0.05); resize(); goodSecs = 0; } }
    else goodSecs = 0;
  }

  // ---------------------------------------------------------------- weather visual state (smoothed)
  const wvis = { type: 0, k: 0 };
  const tint = new THREE.Color(), fogCol = new THREE.Color();
  const wx = { dark: 0, tint: null, intensity: 0, aurora: false, lightning: false };
  const BIOME_FOG = [0xcfe0ea, 0xb9c6c6, 0xd9e7e4, 0xf0dcb4, 0xc8dcc6, 0xa9b38f, 0xcfe2ee];

  // helpers for the HUD tick
  function nearLand(bx, bz) {
    for (let k = 0; k < 6; k++) {
      const a = k * 1.047;
      if (core.heightAt(bx + Math.cos(a) * 140, bz + Math.sin(a) * 140) > 0) return true;
    }
    return false;
  }
  const lastFoeState = new Float32Array(8);
  let lastDocked = -1, warnCool = 0;

  // ---------------------------------------------------------------- loop
  const clock = new THREE.Clock();
  let tt = 0, slowT = 0, hudT = 0, saveT = 0;
  $('loading').remove();
  $('hud').hidden = false;
  ui.showMenu(true, hasSave);
  input.locked = true;
  addEventListener('visibilitychange', () => { if (document.hidden) core.save(); });
  addEventListener('pagehide', () => core.save());

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t0 = performance.now();
    tt += dt;
    core.views();

    // --- simulation (Rust) — paused under the menu
    const ctl = input.read(st[S.HEADING]);
    if (!menuOpen) {
      core.e.tick(dt, ctl.throttle, ctl.turn);
      core.drainEvents(onEvent);
    } else {
      orbit.rotate(dt * 0.06, 0); orbit.idle = 0;
    }

    const bx = st[S.X], bz = st[S.Z], night = st[S.NIGHT];

    // --- weather smoothing
    const ty = st[S.WTYPE], ti = st[S.WINT];
    if (ty !== wvis.type) { wvis.k = Math.max(0, wvis.k - dt * 0.6); if (wvis.k <= 0.01) wvis.type = ty; }
    else wvis.k += (ti - wvis.k) * Math.min(1, dt * 0.8);
    const W = WEATHER[wvis.type];
    wx.intensity = wvis.type ? wvis.k : 0;
    wx.dark = W.dark || 0; wx.aurora = !!W.aurora; wx.lightning = !!W.lightning;
    wx.tint = W.tint !== undefined ? tint.set(W.tint) : null;
    if (wx.tint) wx.tint.lerp(fogCol.set(BIOME_FOG[st[S.BIOME]] ?? 0xcfe2ee), 0.3);

    // --- camera
    orbit.update(dt, bx, 0.25, bz, st[S.HEADING], st[S.SPEED]);
    if (shake > 0) { shake -= dt; camera.position.x += (Math.random() - 0.5) * shake * 2; camera.position.y += (Math.random() - 0.5) * shake * 2; }
    const cam = camera.position;

    // --- sky / lights / fog
    const Lt = sky.update(dt, tt, st[S.TOD], cam, wx, scene.fog.color);
    const visMult = 1 + ((W.fog ?? 1) - 1) * wx.intensity;
    scene.fog.far = Q.view * visMult * (night ? 0.85 : 1);
    scene.fog.near = scene.fog.far * 0.3;
    const lightAmt = Math.max(0.25, 1 - Lt.night * 0.75) * (1 - Lt.dark * 0.5);

    // --- ocean
    ocean.update(cam, tt);
    const ou = ocean.uniforms;
    ou.uSunDir.value.copy(sky.uniforms.uSunDir.value);
    if (ou.uSunDir.value.y < 0) ou.uSunDir.value.multiplyScalar(-1);
    ou.uSunCol.value.copy(sky.color.sunCol).multiplyScalar(Lt.sunI * (1 - Lt.dark * 0.7));
    ou.uAmb.value.copy(sky.color.amb);
    ou.uFogColor.value.copy(scene.fog.color);
    ou.uFogNear.value = scene.fog.near; ou.uFogFar.value = scene.fog.far;
    ou.uBoat.value.set(bx, bz);
    ou.uLightR.value = st[S.LIGHT_R];
    ou.uLightAmt.value = Lt.night;
    ou.uWaveAmp.value = 1 + ((W.waves ?? 1) - 1) * wx.intensity;
    ou.uTea.value = W.tea ? wx.intensity * 0.6 : 0;
    ou.uTop.value.copy(sky.uniforms.uTop.value); ou.uHor.value.copy(sky.uniforms.uHor.value); ou.uNight.value = Lt.night;
    waveState.amp = ou.uWaveAmp.value;
    windU.uTime.value = tt; windU.uWind.value = 1 + (W.wind || 0) * wx.intensity * 0.05;
    mats.glow.color.setScalar(0.45 + Lt.night * 0.75);
    mats.boatGlow.color.setScalar(0.55 + Lt.night * 0.6);

    // --- boat, foes & particles
    boat.update(dt, tt, bx, bz, st[S.HEADING], st[S.SPEED], ctl.turn, Lt.night, st[S.LIGHT_R]);
    foes.update(dt, tt);
    cannon.update(dt, tt);
    wildlife.update(dt, tt, bx, bz, { night: Lt.night > 0.5, storm: (W.waves ?? 1) > 1.3 ? wx.intensity : 0, biome: st[S.BIOME] });
    foam.update(tt, cam, lightAmt);
    boatSmoke.update(tt, cam, lightAmt);
    smoke.update(tt, cam, lightAmt);
    precip.update(tt, cam, W.p, wx.intensity, W.wind || 4, lightAmt);
    spots.highlight = nearest;
    spots.update(tt, 1 - Lt.night * 0.3, cam, scene.fog.far);
    const projScale = innerHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    syncPointUniforms(pointMats, pr, projScale, scene.fog.near, scene.fog.far);

    // --- goal: tutorial target, else the tracked contract's port
    let target = tutorial.target();
    if (!target) {
      const m = ui.trackedMission();
      if (m) { const d = core.city(m.dest).dock; target = { x: d[0], z: d[1] }; }
    }
    ui.target = target;
    waypoint.update(tt, bx, bz, menuOpen ? null : target);

    // --- world streaming (cheap checks a few times per second, build 1 chunk/frame max)
    slowT -= dt;
    if (slowT <= 0) { slowT = 0.3; world.update(bx, bz); }
    world.pump();

    // --- UI (throttled DOM writes)
    ui.mgUpdate(dt);
    hudT -= dt;
    if (hudT <= 0) {
      const hdt = 0.15 - hudT;
      hudT = 0.15;
      ui.hud(st, core.money(), input.tele);
      ui.minimap(st, tt);
      tutorial.update(hdt);
      nearest = core.e.nearest_spot();
      const docked = st[S.DOCKED], sp = Math.abs(st[S.SPEED]);
      if (docked >= 0 && lastDocked < 0) audio.bell();
      lastDocked = docked;
      let hint = '';
      if (ui.mgActive() || panelOpen || menuOpen) ui.action(null);
      else if (docked >= 0) { ui.action('⚓', t('enterPort')); hint = `${CITIES[docked].name}${isTouch() ? '' : t('pressE')}`; }
      else if (nearest >= 0 && sp < 5) { ui.action('🎣', t('cast')); hint = isTouch() ? '' : t('pressEFish'); }
      else {
        ui.action(null);
        if (nearest >= 0) hint = t('stopToFish');
        else {
          for (let c = 0; c < N_CITIES; c++) {
            const d = core.city(c).dock;
            if (Math.hypot(d[0] - bx, d[1] - bz) < 110) { hint = sp > 6 ? t('easeDock', { c: CITIES[c].name }) : t('sailPier', { c: CITIES[c].name }); break; }
          }
        }
      }
      if (!hint && st[S.CARGO] >= st[S.CAP] - 0.05) hint = t('holdFull');
      ui.hint(hint);

      // foes: warn when one starts chasing, pulse the fire button while threatened
      warnCool -= hdt;
      const fv = foes.views();
      for (let i = 0; i < foes.n; i++) {
        const s2 = fv[i * 8 + 4];
        if (s2 === 2 && lastFoeState[i] !== 2 && warnCool <= 0 && !menuOpen) {
          ui.toast(t(fv[i * 8 + 3] === 0 ? 'warnShark' : 'warnPirate'), 'warn');
          warnCool = 8;
        }
        lastFoeState[i] = s2;
      }
      const threat = foes.nearestThreat(bx, bz);
      const fb = $('fire-btn');
      fb.classList.toggle('hot', threat.d < 110);
      fb.style.setProperty('--cd', (core.e.cannon_cooldown() / 1.4).toFixed(2));

      // ambience
      audio.update(hdt, {
        waves: 1 + ((W.waves ?? 1) - 1) * wx.intensity, wind: (W.wind || 3) * (wvis.type ? wx.intensity : 0.4),
        rain: W.p === 'rain' ? wx.intensity : 0, speed: sp, throttle: menuOpen ? 0 : input.throttle(),
        night: !!night, nearLand: nearLand(bx, bz),
      });
    }
    saveT += dt;
    if (saveT > 20 && !menuOpen) { saveT = 0; core.save(); }

    renderer.render(scene, camera);
    adapt(dt, performance.now() - t0);
  });
}

main().catch((err) => {
  console.error(err);
  say(t('boom', { e: err.message }));
});
