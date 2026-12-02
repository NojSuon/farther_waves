// DOM UI: HUD (throttled writes), toasts, port panels (market, fishmonger,
// properties, shipyard), cargo, map, settings, fishing minigame, minimap.
import {
  BIOMES, CITIES, GOODS, SPECIES, WEATHER, UPGRADES, BUILDINGS, STATE as S,
  N_GOODS, N_SPECIES, N_BIOMES, N_CITIES, N_BLD, N_UPG, FUNNY_MISSES,
} from './data.js';
import { getQualitySetting, setQualitySetting } from './quality.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const fmt1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class UI {
  constructor(core, hooks) {
    this.core = core; this.e = core.e; this.hooks = hooks;
    this.cache = {};
    this.panelOpen = null;
    this.tab = 'market';
    this.mg = null;
    this.toastEls = [];
    this.mapImg = this._bakeMap(640);
    $('panel-close').onclick = () => this.closePanel();
    $('panel').addEventListener('pointerdown', (e) => { if (e.target.id === 'panel') this.closePanel(); });
    $('cargo-btn').onclick = () => this.openCargo();
    $('btn-map').onclick = () => this.openMap();
    $('minimap').onclick = () => this.openMap();
    $('btn-settings').onclick = () => this.openSettings();
    $('btn-full').onclick = () => {
      const d = document;
      if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el); }
    };
    $('action-btn').onclick = () => hooks.onAction();
    $('mg-btn').onclick = () => this.mgHit();
    $('mg-bar').onpointerdown = () => this.mgHit();
    this.mm = $('minimap').getContext('2d');
  }

  // --------------------------------------------------------------- HUD
  set(id, v, prop = 'textContent') {
    const key = id + prop;
    if (this.cache[key] === v) return;
    this.cache[key] = v;
    $(id)[prop] = v;
  }
  hud(st, money) {
    this.set('money', fmt(money));
    const hp = st[S.HULL] / st[S.HULL_MAX];
    this.set('hull-txt', `${Math.ceil(st[S.HULL])}`);
    const hw = `${Math.max(0, hp * 100).toFixed(0)}%`;
    if (this.cache.hw !== hw) { this.cache.hw = hw; $('hull-bar').style.width = hw; }
    const tod = st[S.TOD];
    const mins = Math.floor(tod * 24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(Math.floor(mins % 60 / 10) * 10).padStart(2, '0');
    this.set('clock', `Day ${st[S.DAY]} · ${hh}:${mm}`);
    this.set('clock-icon', st[S.NIGHT] ? '🌙' : '☀️');
    const b = st[S.BIOME], w = st[S.WTYPE], wi = st[S.WINT];
    this.set('zone-name', BIOMES[b].name);
    const wtxt = w && wi > 0.05 ? `${WEATHER[w].emo} ${WEATHER[w].name}` : `${st[S.NIGHT] ? '🌙 Calm night' : '☀️ Fair weather'}`;
    this.set('weather', wtxt);
    const bad = w && wi > 0.05 ? 'weather bad' : 'weather';
    this.set('weather', bad, 'className');
    const used = st[S.CARGO], cap = st[S.CAP];
    this.set('cargo-txt', `${fmt1(used)} / ${cap} t`);
    let goodsT = 0;
    // goods weight share: total - fish
    let fishT = 0; const cf = this.core.cargoFish;
    for (let i = 0; i < cf.length; i++) fishT += cf[i];
    goodsT = used - fishT;
    const gw = `${Math.min(100, (goodsT / cap) * 100).toFixed(1)}%`, fw = `${Math.min(100, (fishT / cap) * 100).toFixed(1)}%`;
    if (this.cache.gw !== gw) { this.cache.gw = gw; $('cargo-goods').style.width = gw; }
    if (this.cache.fw !== fw) { this.cache.fw = fw; $('cargo-fish').style.width = fw; }
    const full = used >= cap - 0.05;
    if (this.cache.full !== full) { this.cache.full = full; document.querySelector('.cargo-bar').classList.toggle('full', full); }
    const sp = st[S.SPEED];
    this.set('speed-txt', `${Math.abs(sp * 1.94).toFixed(0)} kn`);
    const r = sp / st[S.MAX_SPEED];
    this.set('telegraph', r < -0.05 ? 'ASTERN' : r < 0.05 ? 'STOP' : r < 0.4 ? 'SLOW' : r < 0.8 ? 'HALF' : 'FULL AHEAD');
  }
  action(kind, label) {
    const k = kind ? `${kind}|${label}` : '';
    if (this.cache.action === k) return;
    this.cache.action = k;
    const b = $('action-btn');
    b.hidden = !kind;
    if (kind) b.innerHTML = `${kind}<span>${esc(label)}</span>`;
  }
  hint(text) { this.set('hint', text || ''); }

  toast(msg, cls = '') {
    const el = document.createElement('div');
    el.className = `toast ${cls}`;
    el.textContent = msg;
    $('toasts').appendChild(el);
    this.toastEls.push(el);
    while (this.toastEls.length > 3) this.toastEls.shift().remove();
    setTimeout(() => { el.remove(); this.toastEls = this.toastEls.filter((x) => x !== el); }, 3800);
  }

  // --------------------------------------------------------------- minimap & map
  _bakeMap(N) {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(N, N);
    const core = this.core, half = core.half;
    const land = BIOMES.map((b) => b.land[1]), water = BIOMES.map((b) => b.water);
    for (let py = 0; py < N; py++) {
      for (let px = 0; px < N; px++) {
        const x = (px / N) * 2 * half - half, z = (py / N) * 2 * half - half;
        const h = core.heightAt(x, z);
        const gi = Math.round((z + half) / core.cell) * core.grid + Math.round((x + half) / core.cell);
        const b = core.biomes[Math.min(core.biomes.length - 1, Math.max(0, gi))];
        let col, k = 1;
        if (h > 0) { col = land[b]; k = 0.85 + Math.min(0.4, h / 60); }
        else { col = water[b]; k = 0.55 + 0.45 * Math.max(0, (h + 12) / 12); }
        if (h > -1.2 && h <= 0.4) { col = 0xf2e4c2; k = 1; }
        const i = (py * N + px) * 4;
        img.data[i] = Math.min(255, ((col >> 16) & 255) * k);
        img.data[i + 1] = Math.min(255, ((col >> 8) & 255) * k);
        img.data[i + 2] = Math.min(255, (col & 255) * k);
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  minimap(st) {
    const ctx = this.mm, W = ctx.canvas.width, core = this.core, half = core.half;
    const span = 1100; // world units across
    const N = this.mapImg.width, s = N / (2 * half);
    const bx = st[S.X], bz = st[S.Z];
    const sx = (bx + half) * s - (span * s) / 2, sz = (bz + half) * s - (span * s) / 2;
    ctx.fillStyle = '#0f2a36'; ctx.fillRect(0, 0, W, W);
    ctx.drawImage(this.mapImg, sx, sz, span * s, span * s, 0, 0, W, W);
    const k = W / span;
    const toPx = (x, z) => [(x - bx) * k + W / 2, (z - bz) * k + W / 2];
    // spots (visible only)
    const sp = core.spots;
    for (let i = 0; i < core.spotCount; i++) {
      const o = i * 8;
      if (!sp[o + 4]) continue;
      const [px, py] = toPx(sp[o], sp[o + 1]);
      ctx.fillStyle = sp[o + 3] === 1 ? (sp[o + 2] === 0 ? '#ffffff' : '#ffd84a') : '#888';
      ctx.beginPath(); ctx.arc(px, py, 2.6, 0, 7); ctx.fill();
    }
    for (let c = 0; c < N_CITIES; c++) {
      const city = core.city(c);
      let [px, py] = toPx(city.dock[0], city.dock[1]);
      const dx = px - W / 2, dy = py - W / 2, d = Math.hypot(dx, dy), R = W / 2 - 8;
      if (d > R) { px = W / 2 + dx / d * R; py = W / 2 + dy / d * R; }
      ctx.fillStyle = '#d4a93a'; ctx.strokeStyle = '#2a1d12'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 7); ctx.fill(); ctx.stroke();
    }
    // boat arrow
    const h = st[S.HEADING];
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(h);
    ctx.fillStyle = '#ff5a3c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, 5); ctx.lineTo(-3, 0); ctx.lineTo(-6, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // --------------------------------------------------------------- panels
  openPanel(kind, head, tabs, render) {
    this.panelOpen = kind;
    this.render = render;
    $('panel-head').innerHTML = head;
    const tb = $('panel-tabs');
    tb.innerHTML = '';
    if (tabs) {
      for (const [id, label] of tabs) {
        const b = document.createElement('button');
        b.textContent = label;
        b.className = id === this.tab ? 'on' : '';
        b.onclick = () => { this.tab = id; [...tb.children].forEach((x) => x.classList.toggle('on', x === b)); this.refresh(); };
        tb.appendChild(b);
      }
    }
    $('panel').hidden = false;
    this.hooks.onPanel(true);
    this.refresh();
  }
  refresh() { if (this.panelOpen && this.render) { const body = $('panel-body'); const st = body.scrollTop; body.innerHTML = ''; this.render(body); body.scrollTop = st; } }
  closePanel() {
    if (!this.panelOpen) return;
    this.panelOpen = null;
    $('panel').hidden = true;
    this.hooks.onPanel(false);
  }
  btn(label, fn, cls = '', disabled = false) {
    const b = document.createElement('button');
    b.className = `brass-btn ${cls}`;
    b.innerHTML = label;
    b.disabled = disabled;
    b.onclick = (ev) => { ev.stopPropagation(); fn(); this.refresh(); };
    return b;
  }
  row(cells, btns, cls = '') {
    const r = document.createElement('div');
    r.className = `row ${cls}`;
    r.innerHTML = cells.map((c) => `<div class="${c.cls || ''}">${c.html}</div>`).join('');
    if (btns) { const d = document.createElement('div'); d.className = 'btns'; btns.forEach((b) => b && d.appendChild(b)); r.appendChild(d); }
    return r;
  }
  err(code) {
    const m = { '-1': 'Not enough coins, captain.', '-2': 'The hold is full!', '-3': 'Out of stock here.', '-4': 'You need to be docked.' }[code];
    if (m) this.toast(m, 'warn');
  }

  openPort(c) {
    const city = this.core.city(c);
    const head = `<h2>⚓ ${esc(CITIES[c].name)}</h2><p>${esc(BIOMES[city.biome].name)} — ${esc(CITIES[c].blurb)}</p>`;
    this.tab = this.tab || 'market';
    this.openPanel('port', head, [['market', '🏪 Market'], ['fish', '🐟 Fishmonger'], ['props', '🏭 Properties'], ['yard', '🔧 Shipyard']], (body) => {
      if (this.tab === 'market') this._market(body, c);
      else if (this.tab === 'fish') this._fish(body, c);
      else if (this.tab === 'props') this._props(body, c);
      else this._yard(body, c);
    });
  }

  _summary(body) {
    const d = document.createElement('div');
    d.className = 'summary';
    const st = this.core.state;
    d.innerHTML = `<span>🪙 <b>${fmt(this.core.money())}</b></span><span>📦 ${fmt1(st[S.CARGO])} / ${st[S.CAP]} t</span><span>🛡️ ${Math.ceil(st[S.HULL])} / ${st[S.HULL_MAX]}</span>`;
    body.appendChild(d);
  }

  _market(body, c) {
    const core = this.core, e = this.e;
    this._summary(body);
    body.insertAdjacentHTML('beforeend', '<p class="note">Goods are cheapest where they\'re made and pay more the farther you haul them.</p>');
    body.appendChild(this.row([{ html: 'Good' }, { html: 'Buy / Sell' }, { html: 'Stock · Hold', cls: 'hide-sm' }], null, 'head'));
    const minP = [];
    for (let g = 0; g < N_GOODS; g++) { let m = Infinity; for (let k = 0; k < N_CITIES; k++) m = Math.min(m, core.prices[k * N_GOODS + g]); minP.push(m); }
    for (let g = 0; g < N_GOODS; g++) {
      const buy = e.buy_price(c, g), sell = e.sell_price(c, g);
      const stock = Math.floor(core.stock[c * N_GOODS + g]), have = core.cargoGoods[g];
      const ratio = core.prices[c * N_GOODS + g] / minP[g];
      const tag = stock > 0 ? '<span class="tag cheap">made here</span>' : ratio > 2.6 ? '<span class="tag hot">🔥 in demand</span>' : '';
      body.appendChild(this.row([
        { html: `<span class="name"><span class="emo">${GOODS[g].emo}</span><span>${GOODS[g].name} ${tag}<span class="sub">${['1', '1', '2', '1', '0.5', '2', '1', '0.5', '1', '0.5', '1', '1.5'][g]} t / crate</span></span></span>` },
        { html: `${stock > 0 ? `<span class="down">${fmt(buy)}</span>` : '—'} / <span class="up">${fmt(sell)}</span>` },
        { html: `${stock} · <b>${have}</b>`, cls: 'hide-sm' },
      ], [
        stock > 0 && this.btn('Buy 1', () => { const r = e.buy(c, g, 1); if (r < 0) this.err(r); }),
        stock > 0 && this.btn('Buy 5', () => { const r = e.buy(c, g, 5); if (r < 0) this.err(r); }),
        have > 0 && this.btn('Sell 1', () => { e.sell(c, g, 1); }, 'copper'),
        have > 0 && this.btn('Sell all', () => { const n = e.sell(c, g, have); this.toast(`Sold ${n} × ${GOODS[g].name}`, 'good'); }, 'copper'),
      ]));
    }
  }

  _fish(body, c) {
    const core = this.core, e = this.e;
    this._summary(body);
    let any = false, total = 0;
    const rows = [];
    for (let s = 0; s < N_SPECIES; s++) {
      let tons = 0, val = 0;
      for (let b = 0; b < N_BIOMES; b++) {
        const t = core.cargoFish[s * N_BIOMES + b];
        if (t > 0) { tons += t; val += t * e.fish_price(c, s, b); }
      }
      if (tons <= 0) continue;
      any = true; total += val;
      rows.push(this.row([
        { html: `<span class="name"><span class="emo">${SPECIES[s].emo}</span><span>${SPECIES[s].name}<span class="sub">${fmt1(tons)} t</span></span></span>` },
        { html: `<span class="up">${fmt(val)} 🪙</span>` },
        { html: `${fmt(val / tons)}/t`, cls: 'hide-sm' },
      ], [this.btn('Sell', () => { const v = e.sell_fish(c, s); this.toast(`Sold ${SPECIES[s].name} for ${fmt(v)} coins`, 'good'); }, 'copper')]));
    }
    if (any) {
      const top = document.createElement('div');
      top.className = 'summary';
      top.appendChild(Object.assign(document.createElement('span'), { innerHTML: `Catch worth here: <b class="up">${fmt(total)} 🪙</b>` }));
      top.appendChild(this.btn('Sell all fish', () => { const v = e.sell_fish(c, 99); this.toast(`The fishmonger pays ${fmt(v)} coins!`, 'good'); }, 'copper big'));
      body.appendChild(top);
      body.appendChild(this.row([{ html: 'Fish' }, { html: 'Value here' }, { html: 'Per ton', cls: 'hide-sm' }], null, 'head'));
      rows.forEach((r) => body.appendChild(r));
    } else {
      body.insertAdjacentHTML('beforeend', '<p class="note">Your hold smells suspiciously fresh. Go catch something!</p>');
    }
    // teach the distance mechanic
    let tbl = '<p class="note"><b>Far-catch bonus</b> — fish sell for more the farther from their home waters:</p><div class="cards">';
    for (let b = 0; b < N_BIOMES; b++) {
      const m = e.fish_dist_multiplier(b, c);
      tbl += `<div class="card" style="padding:6px 8px"><span>${BIOMES[b].name}: <b class="${m >= 1 ? 'up' : 'down'}">×${m.toFixed(2)}</b></span></div>`;
    }
    body.insertAdjacentHTML('beforeend', tbl + '</div>');
  }

  _props(body, c) {
    const core = this.core, e = this.e;
    this._summary(body);
    // warehouse
    let wh = '', whN = 0;
    for (let g = 0; g < N_GOODS; g++) {
      const n = Math.floor(core.warehouse[c * N_GOODS + g]);
      if (n > 0) { wh += `<span class="tag">${GOODS[g].emo} ${n}</span> `; whN += n; }
    }
    const w = document.createElement('div');
    w.className = 'summary';
    w.innerHTML = `<span>🏚️ Warehouse: ${whN ? wh : '<i>empty</i>'}</span>`;
    if (whN) w.appendChild(this.btn('Load into hold', () => { const n = e.collect_warehouse(c); if (n < 0) this.err(n); else if (n === 0) this.err(-2); else this.toast(`Loaded ${n} crates`, 'good'); }, 'green'));
    body.appendChild(w);
    body.insertAdjacentHTML('beforeend', '<p class="note">Buy buildings in this port: free repairs, passive income, or factories that fill your warehouse with goods to sell in distant ports.</p>');
    const cards = document.createElement('div');
    cards.className = 'cards';
    for (let b = 0; b < N_BLD; b++) {
      const own = core.owned[c * N_BLD + b];
      const cost = e.building_cost(b);
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `<h3>${BUILDINGS[b].emo} ${BUILDINGS[b].name}</h3><p>${BUILDINGS[b].desc}</p>`;
      if (own) card.insertAdjacentHTML('beforeend', '<span class="owned">✓ Owned</span>');
      else card.appendChild(this.btn(`Buy · ${fmt(cost)} 🪙`, () => {
        const r = e.buy_building(c, b);
        if (r < 0) this.err(r); else { this.toast(`${BUILDINGS[b].name} purchased in ${CITIES[c].name}!`, 'good'); this.hooks.onOwned(); }
      }, '', core.money() < cost));
      cards.appendChild(card);
    }
    body.appendChild(cards);
  }

  _yard(body, c) {
    const core = this.core, e = this.e, st = core.state;
    this._summary(body);
    const cost = e.repair_cost(c);
    const missing = st[S.HULL_MAX] - st[S.HULL];
    const dock = core.owned[c * N_BLD] ? ' <span class="tag cheap">Dry Dock: free</span>' : '';
    const rep = document.createElement('div');
    rep.className = 'summary';
    rep.innerHTML = `<span>🛡️ Hull ${Math.ceil(st[S.HULL])} / ${st[S.HULL_MAX]}${dock}</span>`;
    rep.appendChild(this.btn(missing < 0.5 ? 'Shipshape!' : cost === 0 ? 'Repair (free)' : `Repair · ${fmt(cost)} 🪙`, () => {
      const r = e.repair(c);
      if (r < 0) this.err(r); else this.toast(r === 0 ? 'Patched up for free!' : `Repaired for ${fmt(r)} coins`, 'good');
    }, 'green', missing < 0.5));
    body.appendChild(rep);
    const cards = document.createElement('div');
    cards.className = 'cards';
    for (let t = 0; t < N_UPG; t++) {
      const lvl = e.upgrade_level(t), uc = e.upgrade_cost(t), U = UPGRADES[t];
      const card = document.createElement('div');
      card.className = 'card';
      const pips = Array.from({ length: 4 }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
      const now = `${U.vals[lvl]}${U.unit}`, next = lvl < 4 ? `${U.vals[lvl + 1]}${U.unit}` : '';
      card.innerHTML = `<h3>${U.emo} ${U.name}</h3><div class="pips">${pips}</div><p>Now: <b>${U.lv[lvl]}</b>${t < 4 ? ` (${U.stat} ${now})` : ''}${lvl < 4 ? `<br>Next: ${U.lv[lvl + 1]}${t < 4 ? ` (${next})` : ''}` : ''}</p>`;
      if (lvl >= 4) card.insertAdjacentHTML('beforeend', '<span class="owned">★ Maxed out</span>');
      else card.appendChild(this.btn(`Upgrade · ${fmt(uc)} 🪙`, () => {
        const r = e.upgrade(t);
        if (r < 0) this.err(r); else { this.toast(`${U.name}: ${U.lv[r]}!`, 'good'); this.hooks.onUpgrade(); }
      }, '', core.money() < uc));
      cards.appendChild(card);
    }
    body.appendChild(cards);
  }

  openCargo() {
    this.openPanel('cargo', '<h2>📦 Cargo Hold</h2><p>Tons are tons. Whales are very many tons.</p>', null, (body) => {
      const core = this.core, e = this.e;
      this._summary(body);
      let any = false;
      for (let g = 0; g < N_GOODS; g++) {
        const n = core.cargoGoods[g];
        if (!n) continue;
        any = true;
        body.appendChild(this.row([{ html: `<span class="name"><span class="emo">${GOODS[g].emo}</span>${GOODS[g].name}</span>` }, { html: `${n} crates` }, { html: '', cls: 'hide-sm' }],
          [this.btn('🗑 Dump 1', () => e.dump_good(g, 1), 'copper')]));
      }
      for (let s = 0; s < N_SPECIES; s++) {
        let tons = 0;
        for (let b = 0; b < N_BIOMES; b++) tons += core.cargoFish[s * N_BIOMES + b];
        if (tons <= 0) continue;
        any = true;
        body.appendChild(this.row([{ html: `<span class="name"><span class="emo">${SPECIES[s].emo}</span>${SPECIES[s].name}</span>` }, { html: `${fmt1(tons)} t` }, { html: '', cls: 'hide-sm' }],
          [this.btn('🗑 Release', () => { e.dump_fish(s); this.toast(`The ${SPECIES[s].name} swims off, grateful.`); }, 'copper')]));
      }
      if (!any) body.insertAdjacentHTML('beforeend', '<p class="note">Empty. Echoes nicely though.</p>');
    });
  }

  openMap() {
    this.openPanel('map', '<h2>🗺️ Chart of the Brass Ocean</h2>', null, (body) => {
      const wrap = document.createElement('div');
      wrap.className = 'map-wrap';
      const cv = document.createElement('canvas');
      cv.id = 'bigmap'; cv.width = cv.height = 640;
      wrap.appendChild(cv);
      body.appendChild(wrap);
      const ctx = cv.getContext('2d'), core = this.core, half = core.half, k = 640 / (2 * half);
      ctx.drawImage(this.mapImg, 0, 0);
      ctx.font = '15px Rye, Georgia, serif'; ctx.textAlign = 'center';
      for (let c = 0; c < N_CITIES; c++) {
        const city = core.city(c);
        const x = (city.dock[0] + half) * k, y = (city.dock[1] + half) * k;
        ctx.fillStyle = '#d4a93a'; ctx.strokeStyle = '#2a1d12'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke();
        const owned = Array.from(core.owned.subarray(c * N_BLD, c * N_BLD + N_BLD)).map((o, i) => (o ? BUILDINGS[i].emo : '')).join('');
        ctx.strokeText(CITIES[c].name, x, y - 12); ctx.fillStyle = '#f2e4c2'; ctx.fillText(CITIES[c].name, x, y - 12);
        if (owned) { ctx.font = '12px sans-serif'; ctx.fillText(owned, x, y + 22); ctx.font = '15px Rye, Georgia, serif'; }
      }
      // weather per biome
      const wv = core.weather;
      ctx.font = '22px sans-serif';
      const centers = [[0, 1400], [0, 950], [-1150, 100], [-350, -1200], [1150, 100], [1000, -1100], [0, 0]];
      for (let b = 0; b < N_BIOMES; b++) {
        const w = wv[b * 3], i = wv[b * 3 + 1];
        if (w && i > 0.1) ctx.fillText(WEATHER[w].emo, (centers[b][0] + half) * k + 30, (centers[b][1] + half) * k + 40);
      }
      const st = core.state;
      const bx = (st[S.X] + half) * k, by = (st[S.Z] + half) * k;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(st[S.HEADING]);
      ctx.fillStyle = '#ff5a3c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-8, 7); ctx.lineTo(-4, 0); ctx.lineTo(-8, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      body.insertAdjacentHTML('beforeend', '<p class="note" style="text-align:center">North is up. The south ends in an ice wall; the pelicans refuse to go further.</p>');
    });
  }

  openSettings() {
    this.openPanel('settings', '<h2>⚙️ Engine Room</h2>', null, (body) => {
      const q = getQualitySetting();
      body.innerHTML = `
        <div class="setting"><span>Graphics quality<br><small>Auto picks based on your device. Applies on reload.</small></span>
          <select id="set-q">${['auto', 'low', 'medium', 'high'].map((v) => `<option value="${v}" ${v === q ? 'selected' : ''}>${v[0].toUpperCase() + v.slice(1)}</option>`).join('')}</select></div>
        <div class="setting"><span>Show FPS</span><input type="checkbox" id="set-fps" ${$('fps').hidden ? '' : 'checked'}></div>
        <div class="setting"><span>Controls</span><span style="text-align:right;font-size:13px">W/S or ↑/↓: throttle · A/D or ←/→: steer<br>Drag: orbit camera · Wheel/pinch: zoom<br>E / Space: fish or dock · C: cargo · M: map<br>Touch: left thumb = joystick, right = camera</span></div>
        <div class="setting"><span>Progress autosaves in this browser.</span></div>`;
      body.querySelector('#set-q').onchange = (ev) => { setQualitySetting(ev.target.value); this.hooks.onSave(); location.reload(); };
      body.querySelector('#set-fps').onchange = (ev) => { $('fps').hidden = !ev.target.checked; };
      const s = document.createElement('div');
      s.className = 'setting';
      s.innerHTML = '<span>Start a new voyage (erases your save)</span>';
      s.appendChild(this.btn('Reset game', () => { if (confirm('Erase your save and start over?')) this.hooks.onReset(); }, 'copper'));
      body.appendChild(s);
    });
  }

  intro() {
    this.openPanel('intro', '<h2>🦆 Brass &amp; Bait</h2><p>Captain\'s log, day one.</p>', null, (body) => {
      body.innerHTML = `
        <p>You inherited a wheezy paddle-tug with googly eyes, 250 coins and a bent fishing rod. The Brass Ocean awaits.</p>
        <p>🎣 Park inside a <b>white circle</b> to fish. Gold rings hold specials (eels, crabs, narwhals, whales) that need better gear.</p>
        <p>💰 Fish and goods sell <b>cheap at home and dear far away</b>. Buy low, sail far, sell high.</p>
        <p>🏭 Buy <b>port buildings</b>: dry docks for free repairs, counting houses for income, and factories that make goods.</p>
        <p>🌙 Night changes which fish bite. Lanterns let you see spots in the dark. 🌀 Every zone has its own weird weather.</p>
        <p style="font-size:13px;opacity:.8">Desktop: W A S D to steer, drag to look, E to interact. Touch: left thumb steers, right thumb looks.</p>`;
      const d = document.createElement('div');
      d.style.textAlign = 'center';
      d.appendChild(this.btn('Cast off! ⚓', () => this.closePanel(), 'big'));
      body.appendChild(d);
    });
  }

  // --------------------------------------------------------------- minigame
  startMinigame(species, diff, gear, onDone) {
    const isSalvage = species === 16;
    const name = isSalvage ? 'Floating salvage' : SPECIES[species].name;
    const hits = isSalvage ? 1 : 1 + (diff > 0.5 ? 1 : 0) + (diff > 0.72 ? 1 : 0);
    this.mg = {
      t: 0, pos: 0, dir: 1, speed: 0.6 + diff * 1.5, width: Math.max(0.09, Math.min(0.42, 0.32 - diff * 0.22 + gear * 0.03)),
      center: 0.3 + Math.random() * 0.4, hits, got: 0, lives: gear >= 4 ? 2 : 1, onDone, timeout: 8, cool: 0,
    };
    $('mg-title').textContent = isSalvage ? '📦 Hook the crate!' : `${diff > 0.6 ? '😱' : '🎣'} Something ${diff > 0.6 ? 'BIG' : ''} bites… ${diff > 0.6 ? name + '!' : ''}`;
    $('mg-pips').innerHTML = Array.from({ length: hits }, () => '<i></i>').join('');
    this._mgLayout();
    $('minigame').hidden = false;
  }
  _mgLayout() {
    const m = this.mg;
    const z = $('mg-zone');
    z.style.left = `${(m.center - m.width / 2) * 100}%`;
    z.style.width = `${m.width * 100}%`;
  }
  mgActive() { return !!this.mg; }
  mgUpdate(dt) {
    const m = this.mg;
    if (!m) return;
    m.t += dt; m.cool -= dt; m.timeout -= dt;
    m.pos += m.dir * m.speed * dt;
    if (m.pos > 1) { m.pos = 1; m.dir = -1; }
    if (m.pos < 0) { m.pos = 0; m.dir = 1; }
    $('mg-needle').style.left = `${m.pos * 100}%`;
    if (m.timeout <= 0) this._mgEnd(false);
  }
  mgHit() {
    const m = this.mg;
    if (!m || m.cool > 0) return;
    m.cool = 0.15;
    const bar = $('mg-bar');
    const inZone = Math.abs(m.pos - m.center) <= m.width / 2;
    bar.classList.remove('flash-good', 'flash-bad');
    void bar.offsetWidth;
    if (inZone) {
      m.got++;
      bar.classList.add('flash-good');
      $('mg-pips').children[m.got - 1]?.classList.add('on');
      if (m.got >= m.hits) return this._mgEnd(true);
      m.center = 0.15 + Math.random() * 0.7; m.speed *= 1.2; m.width *= 0.85; m.timeout = 8;
      this._mgLayout();
    } else {
      bar.classList.add('flash-bad');
      m.lives--;
      if (m.lives <= 0) this._mgEnd(false);
    }
  }
  _mgEnd(ok) {
    const m = this.mg;
    this.mg = null;
    setTimeout(() => { $('minigame').hidden = true; }, ok ? 250 : 400);
    m.onDone(ok);
  }
  missQuip() { return FUNNY_MISSES[(Math.random() * FUNNY_MISSES.length) | 0]; }
}
export { hex };
