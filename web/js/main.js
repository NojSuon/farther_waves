// Brass & Bait — bootstrap + main loop.
import * as THREE from 'three';
import { loadCore } from './core.js';
import { resolveQuality, isTouch } from './quality.js';
import { buildAtlas } from './atlas.js';
import { Ocean } from './ocean.js';
import { Sky } from './sky.js';
import { World } from './terrain.js';
import { Spots } from './spots.js';
import { Precipitation, Smoke, Trail, syncPointUniforms } from './particles.js';
import { Boat } from './boat.js';
import { OrbitFollow } from './camera.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { CELL } from './atlas.js';
import { STATE as S, WEATHER, BIOMES, CITIES, SPECIES, GOODS, N_UPG } from './data.js';

const loadingText = document.getElementById('loading-text');
const say = (t) => { loadingText.textContent = t; };

async function main() {
  const Q = resolveQuality();
  if (isTouch()) document.body.classList.add('touch');

  // ---------------------------------------------------------------- renderer
  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, stencil: false, powerPreference: 'high-performance' });
  let pr = Math.min(window.devicePixelRatio || 1, Q.maxPR);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe2ee, Q.view * 0.35, Q.view);
  scene.background = null;
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, Q.view + 120);

  say('Waking the Rust boiler (WebAssembly)…');
  const core = await loadCore('./core.wasm');
  const loaded = core.load();

  say('Raising islands and polishing brass…');
  await new Promise((r) => setTimeout(r, 0));
  const atlas = buildAtlas();
  const mats = {
    world: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    boatGlow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  const smoke = new Smoke(scene, atlas, Q.smokePer);
  const ocean = new Ocean(scene, core, Q);
  const sky = new Sky(scene, Q, mats);
  const world = new World(scene, core, Q, mats, smoke);
  const spots = new Spots(scene, core, atlas);
  const precip = new Precipitation(scene, atlas, Q.rain);
  const foam = new Trail(scene, atlas, 90, { cell: CELL.foam, life: 1.8, size: 1.6, grow: 3.5, color: 0xffffff, alpha: 0.75 });
  const boatSmoke = new Trail(scene, atlas, 60, { cell: CELL.smoke, life: 3.2, size: 1.5, grow: 6, color: 0x9a9590, alpha: 0.55 });
  const boat = new Boat(scene, mats, Q, foam, boatSmoke);
  const orbit = new OrbitFollow(camera, (x, z) => core.heightAt(x, z));
  const pointMats = [precip.mat, smoke.mat, foam.mat, boatSmoke.mat, spots.mat];

  const st = core.state;
  const levels = () => Array.from({ length: N_UPG }, (_, i) => st[S.UPG0 + i]);
  boat.rebuild(levels());
  world.syncOwned();
  orbit.snapBehind(st[S.HEADING]);
  orbit.target.set(st[S.X], 3, st[S.Z]);
  world.warm(st[S.X], st[S.Z]);

  // ---------------------------------------------------------------- UI
  let panelOpen = false;
  const ui = new UI(core, {
    onAction: () => doAction(),
    onPanel: (open) => { panelOpen = open; input.locked = open || ui.mgActive(); if (!open) core.save(); },
    onUpgrade: () => boat.rebuild(levels()),
    onOwned: () => world.syncOwned(),
    onSave: () => core.save(),
    onReset: () => { core.wipe(); location.reload(); },
  });
  const input = new Input(canvas, orbit, {
    onKey: (k) => {
      if (ui.mgActive()) { if (k === ' ' || k === 'e' || k === 'enter') ui.mgHit(); return; }
      if (k === 'escape') return ui.closePanel();
      if (panelOpen) return;
      if (k === 'e' || k === ' ' || k === 'enter') doAction();
      else if (k === 'c') ui.openCargo();
      else if (k === 'm') ui.openMap();
    },
  });

  let nearest = -1;
  function doAction() {
    if (panelOpen || ui.mgActive()) return;
    const docked = st[S.DOCKED];
    if (docked >= 0) { ui.openPort(docked); return; }
    if (nearest >= 0) startFishing(nearest);
  }
  function startFishing(i) {
    const r = core.e.fish_begin(i);
    if (r === -1) return ui.toast('Nothing is biting here right now.', 'warn');
    if (r === -2) return ui.toast('These need better Fishing Gear — visit a Shipyard!', 'warn');
    if (r === -3) return ui.toast('Your hold is full! Sell or dump some cargo.', 'warn');
    input.locked = true;
    ui.startMinigame(r, st[S.DIFF], st[S.GEAR], (ok) => {
      const res = core.e.fish_end(ok ? 1 : 0);
      input.locked = panelOpen;
      if (!ok) return ui.toast(`🎣 ${ui.missQuip()}`, 'warn');
      if (r === 16) {
        if (st[S.RW_KIND] === 0) ui.toast(`📦 A soggy wallet! +${st[S.RW_AMT]} coins`, 'good');
        else ui.toast(`📦 Salvaged ${st[S.RW_AMT]} × ${GOODS[st[S.RW_IDX]].emo} ${GOODS[st[S.RW_IDX]].name}!`, 'good');
      } else {
        ui.toast(`${SPECIES[r].emo} ${SPECIES[r].name} — ${res.toFixed(2)} t. ${SPECIES[r].quip}`, 'good');
      }
      core.save();
    });
  }

  if (!loaded) ui.intro();

  // ---------------------------------------------------------------- events from Rust
  let shake = 0;
  function onEvent(code, a, b) {
    const pb = st[S.BIOME];
    switch (code) {
      case 1: {
        const w = WEATHER[b];
        if (a === pb) ui.toast(`${w.emo} ${w.name} rolls in!${w.note ? ' ' + w.note : ''}`, 'warn');
        else if (Math.random() < 0.5) ui.toast(`📰 Dockside gossip: ${w.name} over the ${BIOMES[a].name}.`);
        break;
      }
      case 2: if (a === pb) ui.toast('🌤️ The skies clear.'); break;
      case 3: ui.toast(`💥 Crunch! Hull −${Math.round(a)}`, 'warn'); shake = 0.5; break;
      case 4: ui.toast(`🦩 You sank! The Pelican Salvage Co. towed you to ${CITIES[a].name} (fee ${Math.round(b)}). Your fish swam off.`, 'warn'); orbit.snapBehind(st[S.HEADING]); break;
      case 6: ui.toast('🧊💧 An ice block melted in the heatwave!', 'warn'); break;
      case 7: ui.toast(`📅 Day ${a}${b > 1 ? ` — counting houses earned ${Math.round(b)} coins` : ''}`, 'good'); break;
      case 8: ui.toast('🌙 Night falls: different fish bite, and lanterns matter.'); break;
      case 9: ui.toast('☀️ Dawn breaks over the Brass Ocean.'); break;
      case 10: ui.toast('🐉 Here be sea-dragons. Turn back, captain!', 'warn'); break;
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
  const fpsEl = document.getElementById('fps');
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

  // ---------------------------------------------------------------- loop
  const clock = new THREE.Clock();
  let t = 0, slowT = 0, hudT = 0, saveT = 0;
  document.getElementById('loading').remove();
  document.getElementById('hud').hidden = false;
  addEventListener('visibilitychange', () => { if (document.hidden) core.save(); });
  addEventListener('pagehide', () => core.save());

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t0 = performance.now();
    t += dt;
    core.views();

    // --- simulation (Rust)
    const ctl = input.read(st[S.HEADING]);
    core.e.tick(dt, ctl.throttle, ctl.turn);
    core.drainEvents(onEvent);

    const bx = st[S.X], bz = st[S.Z], night = st[S.NIGHT];

    // --- weather smoothing
    const tt = st[S.WTYPE], ti = st[S.WINT];
    if (tt !== wvis.type) { wvis.k = Math.max(0, wvis.k - dt * 0.6); if (wvis.k <= 0.01) wvis.type = tt; }
    else wvis.k += (ti - wvis.k) * Math.min(1, dt * 0.8);
    const W = WEATHER[wvis.type];
    wx.intensity = wvis.type ? wvis.k : 0;
    wx.dark = W.dark || 0; wx.aurora = !!W.aurora; wx.lightning = !!W.lightning;
    wx.tint = W.tint !== undefined ? tint.set(W.tint) : null;
    if (wx.tint && BIOMES[st[S.BIOME]]) wx.tint.lerp(fogCol.set(BIOMES[st[S.BIOME]].fog), 0.3);

    // --- camera
    const by = 0.25;
    orbit.update(dt, bx, by, bz, st[S.HEADING], st[S.SPEED]);
    if (shake > 0) { shake -= dt; camera.position.x += (Math.random() - 0.5) * shake * 2; camera.position.y += (Math.random() - 0.5) * shake * 2; }
    const cam = camera.position;

    // --- sky / lights / fog
    const L = sky.update(dt, t, st[S.TOD], cam, wx, scene.fog.color);
    const visMult = 1 + ((W.fog ?? 1) - 1) * wx.intensity;
    scene.fog.far = Q.view * visMult * (night ? 0.85 : 1);
    scene.fog.near = scene.fog.far * 0.3;
    const lightAmt = Math.max(0.25, 1 - L.night * 0.75) * (1 - L.dark * 0.5);

    // --- ocean
    ocean.update(cam, t);
    const ou = ocean.uniforms;
    ou.uSunDir.value.copy(sky.uniforms.uSunDir.value);
    if (ou.uSunDir.value.y < 0) ou.uSunDir.value.multiplyScalar(-1);
    ou.uSunCol.value.copy(sky.color.sunCol).multiplyScalar(L.sunI * (1 - L.dark * 0.7));
    ou.uAmb.value.copy(sky.color.amb);
    ou.uFogColor.value.copy(scene.fog.color);
    ou.uFogNear.value = scene.fog.near; ou.uFogFar.value = scene.fog.far;
    ou.uBoat.value.set(bx, bz);
    ou.uLightR.value = st[S.LIGHT_R];
    ou.uLightAmt.value = L.night;
    ou.uWaveAmp.value = 1 + ((W.waves ?? 1) - 1) * wx.intensity;
    ou.uTea.value = W.tea ? wx.intensity * 0.6 : 0;
    mats.glow.color.setScalar(0.45 + L.night * 0.75);
    mats.boatGlow.color.setScalar(0.55 + L.night * 0.6);

    // --- boat & particles
    boat.update(dt, t, bx, bz, st[S.HEADING], st[S.SPEED], ctl.turn, L.night, st[S.LIGHT_R]);
    foam.update(t, cam, lightAmt);
    boatSmoke.update(t, cam, lightAmt);
    smoke.update(t, cam, lightAmt);
    precip.update(t, cam, W.p, wx.intensity, W.wind || 4, lightAmt);
    spots.highlight = nearest;
    spots.update(t, 1 - L.night * 0.3, cam, scene.fog.far);
    const projScale = innerHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    syncPointUniforms(pointMats, pr, projScale, scene.fog.near, scene.fog.far);

    // --- world streaming (cheap checks a few times per second, build 1 chunk/frame max)
    slowT -= dt;
    if (slowT <= 0) { slowT = 0.3; world.update(bx, bz); }
    world.pump();

    // --- UI (throttled DOM writes)
    ui.mgUpdate(dt);
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.15;
      ui.hud(st, core.money());
      ui.minimap(st);
      nearest = core.e.nearest_spot();
      const docked = st[S.DOCKED], sp = Math.abs(st[S.SPEED]);
      let hint = '';
      if (ui.mgActive() || panelOpen) ui.action(null);
      else if (docked >= 0) { ui.action('⚓', 'Enter Port'); hint = `${CITIES[docked].name}${isTouch() ? '' : ' — press E'}`; }
      else if (nearest >= 0 && sp < 5) { ui.action('🎣', 'Cast!'); hint = isTouch() ? '' : 'Press E to fish'; }
      else {
        ui.action(null);
        if (nearest >= 0) hint = 'Slow down to fish';
        else {
          for (let c = 0; c < 7; c++) {
            const d = core.city(c).dock;
            if (Math.hypot(d[0] - bx, d[1] - bz) < 110) { hint = sp > 6 ? `Ease off the throttle to dock at ${CITIES[c].name}` : `Sail up to the pier to dock at ${CITIES[c].name}`; break; }
          }
        }
      }
      if (!hint && st[S.CARGO] >= st[S.CAP] - 0.05) hint = 'Hold full — sell at a port';
      ui.hint(hint);
    }
    saveT += dt;
    if (saveT > 20) { saveT = 0; core.save(); }

    renderer.render(scene, camera);
    adapt(dt, performance.now() - t0);
  });
}

main().catch((err) => {
  console.error(err);
  say(`The boiler exploded: ${err.message}. Is core.wasm built? (see README)`);
});
