// DOM UI: HUD (throttled writes), toasts, port panels (market, fishmonger, contracts,
// properties, shipyard), cargo, map, settings, title/pause menu, fishing minigame, minimap.
import {
  BIOMES, CITIES, GOODS, SPECIES, WEATHER, UPGRADES, BUILDINGS, STATE as S,
  N_GOODS, N_SPECIES, N_BIOMES, N_CITIES, N_BLD, N_UPG, MISSION_STRIDE, MAX_ACTIVE, OFFERS,
} from './data.js';
import { getQualitySetting, setQualitySetting } from './quality.js';
import { t, L, lang, setLang, onLang, applyStatic } from './i18n.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(n).toLocaleString(lang === 'es' ? 'es-ES' : 'en-US');
const fmt1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CRATE_T = ['1', '1', '2', '1', '0.5', '2', '1', '0.5', '1', '0.5', '1', '1.5'];
const TELE_KEYS = ['tAstern', 'tStop', 'tQ', 'tH', 'tTQ', 'tFull'];
const TRACK_KEY = 'brassbait.track';

export class UI {
  constructor(core, hooks) {
    this.core = core; this.e = core.e; this.hooks = hooks;
    this.cache = {};
    this.panelOpen = null;
    this.reopen = null;
    this.tab = 'market';
    this.mg = null;
    this.toastEls = [];
    this.target = null; // {x, z} waypoint for minimap/arrow
    this.sawContracts = false;
    try { this.tracked = +(localStorage.getItem(TRACK_KEY) ?? -1); } catch (_) { this.tracked = -1; }
    this.mapImg = this._bakeMap(640);
    applyStatic();
    $('panel-close').onclick = () => this.closePanel();
    $('panel').addEventListener('pointerdown', (e) => { if (e.target.id === 'panel') this.closePanel(); });
    $('cargo-btn').onclick = () => this.openCargo();
    $('tracker').onclick = () => this.openCargo();
    $('btn-map').onclick = () => this.openMap();
    $('minimap').onclick = () => this.openMap();
    $('btn-settings').onclick = () => this.openSettings();
    $('btn-menu').onclick = () => hooks.onMenu(true);
    $('btn-full').onclick = () => {
      const d = document;
      if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el); }
    };
    $('action-btn').onclick = () => hooks.onAction();
    $('mg-btn').onclick = () => this.mgHit();
    $('mg-bar').onpointerdown = () => this.mgHit();
    this.mm = $('minimap').getContext('2d');
    onLang(() => {
      this.cache = {};
      if (this.panelOpen && this.reopen) this.reopen();
      this.hooks.onLangChange && this.hooks.onLangChange();
    });
  }

  // --------------------------------------------------------------- HUD
  set(id, v, prop = 'textContent') {
    const key = id + prop;
    if (this.cache[key] === v) return;
    this.cache[key] = v;
    $(id)[prop] = v;
  }
  hud(st, money, tele) {
    this.set('money', fmt(money));
    const hp = st[S.HULL] / st[S.HULL_MAX];
    this.set('hull-txt', `${Math.ceil(st[S.HULL])}`);
    const hw = `${Math.max(0, hp * 100).toFixed(0)}%`;
    if (this.cache.hw !== hw) { this.cache.hw = hw; $('hull-bar').style.width = hw; }
    const tod = st[S.TOD];
    const mins = Math.floor(tod * 24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(Math.floor(mins % 60 / 10) * 10).padStart(2, '0');
    this.set('clock', `${t('day', { d: st[S.DAY] })} · ${hh}:${mm}`);
    this.set('clock-icon', st[S.NIGHT] ? '🌙' : '☀️');
    const b = st[S.BIOME], w = st[S.WTYPE], wi = st[S.WINT];
    this.set('zone-name', L.biome(b));
    const wtxt = w && wi > 0.05 ? `${WEATHER[w].emo} ${L.weather(w)}` : t(st[S.NIGHT] ? 'calmNight' : 'fair');
    this.set('weather', wtxt);
    this.set('weather', w && wi > 0.05 ? 'weather bad' : 'weather', 'className');
    const used = st[S.CARGO], cap = st[S.CAP];
    this.set('cargo-txt', `${fmt1(used)} / ${cap} t`);
    let fishT = 0; const cf = this.core.cargoFish;
    for (let i = 0; i < cf.length; i++) fishT += cf[i];
    const goodsT = used - fishT;
    const gw = `${Math.min(100, (goodsT / cap) * 100).toFixed(1)}%`, fw = `${Math.min(100, (fishT / cap) * 100).toFixed(1)}%`;
    if (this.cache.gw !== gw) { this.cache.gw = gw; $('cargo-goods').style.width = gw; }
    if (this.cache.fw !== fw) { this.cache.fw = fw; $('cargo-fish').style.width = fw; }
    const full = used >= cap - 0.05;
    if (this.cache.full !== full) { this.cache.full = full; document.querySelector('.cargo-bar').classList.toggle('full', full); }
    this.set('speed-txt', `${Math.abs(st[S.SPEED] * 1.94).toFixed(0)} kn`);
    this.set('telegraph', t(TELE_KEYS[tele + 1]));
    // contract tracker
    const m = this.tracked >= 0 ? this.mission(this.tracked) : null;
    let tr = '';
    if (m && m.state === 2) {
      const left = m.deadline - st[S.DAY];
      tr = `📜 ${this.taskText(m)} · ${left <= 0 ? t('lastDay') : t('daysLeft', { n: left })}`;
    }
    this.set('tracker', tr);
    this.set('tracker', !tr, 'hidden');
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
    setTimeout(() => { el.remove(); this.toastEls = this.toastEls.filter((x) => x !== el); }, 4200);
    this.hooks.onToast && this.hooks.onToast(cls);
  }

  // --------------------------------------------------------------- contracts (data)
  mission(i) {
    const o = i * MISSION_STRIDE, a = this.core.missions;
    return { slot: i, kind: a[o], item: a[o + 1], qty: a[o + 2], dest: a[o + 3], origin: a[o + 4], reward: a[o + 5], deadline: a[o + 6], npc: a[o + 7], state: a[o + 8] };
  }
  offer(c, k) { return this.mission(MAX_ACTIVE + c * OFFERS + k); }
  activeMissions() { const r = []; for (let i = 0; i < MAX_ACTIVE; i++) { const m = this.mission(i); if (m.state === 2) r.push(m); } return r; }
  itemName(m) { return m.kind === 1 ? L.species(m.item) : L.good(m.item); }
  itemEmo(m) { return m.kind === 1 ? SPECIES[m.item].emo : GOODS[m.item].emo; }
  taskText(m) {
    const v = { q: m.kind === 1 ? fmt1(m.qty) : m.qty, emo: this.itemEmo(m), item: this.itemName(m), c: CITIES[m.dest].name };
    return t(m.kind === 1 ? 'taskFish' : 'taskGoods', v);
  }
  haveFor(m) {
    if (m.kind === 0) return this.core.cargoGoods[m.item];
    let s = 0; for (let b = 0; b < N_BIOMES; b++) s += this.core.cargoFish[m.item * N_BIOMES + b];
    return s;
  }
  setTracked(slot) {
    this.tracked = slot;
    try { localStorage.setItem(TRACK_KEY, String(slot)); } catch (_) { /* ignore */ }
  }
  trackedMission() {
    if (this.tracked < 0) return null;
    const m = this.mission(this.tracked);
    return m.state === 2 ? m : null;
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
  minimap(st, time) {
    const ctx = this.mm, W = ctx.canvas.width, core = this.core, half = core.half;
    const span = 1100; // world units across
    const N = this.mapImg.width, s = N / (2 * half);
    const bx = st[S.X], bz = st[S.Z];
    const sx = (bx + half) * s - (span * s) / 2, sz = (bz + half) * s - (span * s) / 2;
    ctx.fillStyle = '#0f2a36'; ctx.fillRect(0, 0, W, W);
    ctx.drawImage(this.mapImg, sx, sz, span * s, span * s, 0, 0, W, W);
    const k = W / span;
    const toPx = (x, z) => [(x - bx) * k + W / 2, (z - bz) * k + W / 2];
    const clampR = (px, py, R) => {
      const dx = px - W / 2, dy = py - W / 2, d = Math.hypot(dx, dy);
      return d > R ? [W / 2 + dx / d * R, W / 2 + dy / d * R] : [px, py];
    };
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
      const [px, py] = clampR(...toPx(city.dock[0], city.dock[1]), W / 2 - 8);
      ctx.fillStyle = '#d4a93a'; ctx.strokeStyle = '#2a1d12'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (this.target) {
      const [px, py] = clampR(...toPx(this.target.x, this.target.z), W / 2 - 10);
      const r = 6 + Math.sin(time * 5) * 1.5;
      ctx.strokeStyle = '#ffe680'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(px, py, 2.5, 0, 7); ctx.fill();
    }
    const h = st[S.HEADING];
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(h);
    ctx.fillStyle = '#ff5a3c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, 5); ctx.lineTo(-3, 0); ctx.lineTo(-6, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // --------------------------------------------------------------- panels
  openPanel(kind, head, tabs, render, reopen) {
    this.panelOpen = kind;
    this.render = render;
    this.reopen = reopen || null;
    $('panel-head').innerHTML = head;
    const tb = $('panel-tabs');
    tb.innerHTML = '';
    if (tabs) {
      for (const [id, label] of tabs) {
        const b = document.createElement('button');
        b.textContent = label;
        b.className = id === this.tab ? 'on' : '';
        b.onclick = () => { this.tab = id; if (id === 'contracts') this.sawContracts = true; [...tb.children].forEach((x) => x.classList.toggle('on', x === b)); this.refresh(); };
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
    b.onclick = (ev) => { ev.stopPropagation(); this.hooks.onClick && this.hooks.onClick(); fn(); this.refresh(); };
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
    const m = { '-1': 'errCoins', '-2': 'errHold', '-3': 'errStock', '-4': 'errDock' }[code];
    if (m) this.toast(t(m), 'warn');
  }
  coins() { this.hooks.onCoins && this.hooks.onCoins(); }

  openPort(c) {
    const city = this.core.city(c);
    const head = `<h2>⚓ ${esc(CITIES[c].name)}</h2><p>${esc(L.biome(city.biome))} — ${esc(L.blurb(c))}</p>`;
    this.tab = this.tab || 'market';
    if (this.tab === 'contracts') this.sawContracts = true;
    this.openPanel('port', head, [['market', t('tabMarket')], ['fish', t('tabFish')], ['contracts', t('tabContracts')], ['props', t('tabProps')], ['yard', t('tabYard')]], (body) => {
      if (this.tab === 'market') this._market(body, c);
      else if (this.tab === 'fish') this._fish(body, c);
      else if (this.tab === 'contracts') this._contracts(body, c);
      else if (this.tab === 'props') this._props(body, c);
      else this._yard(body, c);
    }, () => this.openPort(c));
  }

  _summary(body, extra = '') {
    const d = document.createElement('div');
    d.className = 'summary';
    const st = this.core.state;
    d.innerHTML = `<span>🪙 <b>${fmt(this.core.money())}</b></span><span>📦 ${fmt1(st[S.CARGO])} / ${st[S.CAP]} t</span><span>🛡️ ${Math.ceil(st[S.HULL])} / ${st[S.HULL_MAX]}</span>${extra}`;
    body.appendChild(d);
  }

  _market(body, c) {
    const core = this.core, e = this.e;
    this._summary(body);
    body.insertAdjacentHTML('beforeend', `<p class="note">${t('marketNote')}</p>`);
    body.appendChild(this.row([{ html: t('colGood') }, { html: t('colBuySell') }, { html: t('colStock'), cls: 'hide-sm' }], null, 'head'));
    const minP = [];
    for (let g = 0; g < N_GOODS; g++) { let m = Infinity; for (let k = 0; k < N_CITIES; k++) m = Math.min(m, core.prices[k * N_GOODS + g]); minP.push(m); }
    for (let g = 0; g < N_GOODS; g++) {
      const buy = e.buy_price(c, g), sell = e.sell_price(c, g);
      const stock = Math.floor(core.stock[c * N_GOODS + g]), have = core.cargoGoods[g];
      const ratio = core.prices[c * N_GOODS + g] / minP[g];
      const tag = stock > 0 ? `<span class="tag cheap">${t('madeHere')}</span>` : ratio > 2.6 ? `<span class="tag hot">${t('inDemand')}</span>` : '';
      body.appendChild(this.row([
        { html: `<span class="name"><span class="emo">${GOODS[g].emo}</span><span>${L.good(g)} ${tag}<span class="sub">${t('perCrate', { w: CRATE_T[g] })}</span></span></span>` },
        { html: `${stock > 0 ? `<span class="down">${fmt(buy)}</span>` : '—'} / <span class="up">${fmt(sell)}</span>` },
        { html: `${stock} · <b>${have}</b>`, cls: 'hide-sm' },
      ], [
        stock > 0 && this.btn(t('buy1'), () => { const r = e.buy(c, g, 1); if (r < 0) this.err(r); else this.coins(); }),
        stock > 0 && this.btn(t('buy5'), () => { const r = e.buy(c, g, 5); if (r < 0) this.err(r); else this.coins(); }),
        have > 0 && this.btn(t('sell1'), () => { e.sell(c, g, 1); this.coins(); }, 'copper'),
        have > 0 && this.btn(t('sellAll'), () => { const n = e.sell(c, g, have); this.coins(); this.toast(t('sold', { n, g: L.good(g) }), 'good'); }, 'copper'),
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
        const tt = core.cargoFish[s * N_BIOMES + b];
        if (tt > 0) { tons += tt; val += tt * e.fish_price(c, s, b); }
      }
      if (tons <= 0) continue;
      any = true; total += val;
      rows.push(this.row([
        { html: `<span class="name"><span class="emo">${SPECIES[s].emo}</span><span>${L.species(s)}<span class="sub">${fmt1(tons)} t</span></span></span>` },
        { html: `<span class="up">${fmt(val)} 🪙</span>` },
        { html: `${fmt(val / tons)}/t`, cls: 'hide-sm' },
      ], [this.btn(t('sell'), () => { const v = e.sell_fish(c, s); this.coins(); this.toast(t('soldFish', { s: L.species(s), n: fmt(v) }), 'good'); }, 'copper')]));
    }
    if (any) {
      const top = document.createElement('div');
      top.className = 'summary';
      top.appendChild(Object.assign(document.createElement('span'), { innerHTML: `${t('catchWorth')} <b class="up">${fmt(total)} 🪙</b>` }));
      top.appendChild(this.btn(t('sellAllFish'), () => { const v = e.sell_fish(c, 99); this.coins(); this.toast(t('mongerPays', { n: fmt(v) }), 'good'); }, 'copper big'));
      body.appendChild(top);
      body.appendChild(this.row([{ html: t('colFish') }, { html: t('colValue') }, { html: t('colPerTon'), cls: 'hide-sm' }], null, 'head'));
      rows.forEach((r) => body.appendChild(r));
    } else {
      body.insertAdjacentHTML('beforeend', `<p class="note">${t('emptyFish')}</p>`);
    }
    let tbl = `<p class="note">${t('farBonus')}</p><div class="cards">`;
    for (let b = 0; b < N_BIOMES; b++) {
      const m = e.fish_dist_multiplier(b, c);
      tbl += `<div class="card" style="padding:6px 8px"><span>${L.biome(b)}: <b class="${m >= 1 ? 'up' : 'down'}">×${m.toFixed(2)}</b></span></div>`;
    }
    body.insertAdjacentHTML('beforeend', tbl + '</div>');
  }

  // ---- contracts
  _npcBlock(m, says) {
    const days = m.deadline - this.core.state[S.DAY];
    const due = `${t('dueDay', { d: m.deadline })} · ${days <= 0 ? t('lastDay') : t('daysLeft', { n: days })}`;
    return `<div class="npc"><div class="face">${L.npcEmo(m.origin, m.npc)}</div><div>
      <div class="who">${esc(L.npc(m.origin, m.npc))} <small>· ${L.npcTitle(m.npc)}, ${esc(CITIES[m.origin].name)}</small></div>
      ${says ? `<div class="says">“${esc(L.say(m, CITIES[m.dest].name, this.itemName(m)))}”</div>` : ''}
      <div class="task">${esc(this.taskText(m))}</div>
      <div class="task meta">${t('reward')}: <b class="up">${fmt(m.reward)} 🪙</b> · ${due}</div></div></div>`;
  }
  _activeCards(body, here) {
    const act = this.activeMissions();
    body.insertAdjacentHTML('beforeend', `<p class="note"><b>${t('active', { n: act.length })}</b></p>`);
    if (!act.length) { body.insertAdjacentHTML('beforeend', `<p class="note">${t('noActive')}</p>`); return; }
    const cards = document.createElement('div');
    cards.className = 'cards';
    for (const m of act) {
      const card = document.createElement('div');
      card.className = `card${this.tracked === m.slot ? ' tracked' : ''}`;
      const have = this.haveFor(m);
      card.innerHTML = this._npcBlock(m, false) + `<div class="task meta">${t('haveCargo', { n: m.kind === 1 ? fmt1(have) + ' t' : have })}</div>`;
      const btns = document.createElement('div');
      btns.className = 'btns';
      if (here === m.dest) {
        btns.appendChild(this.btn(`📦 ${t('deliver')}`, () => {
          const r = this.e.deliver_mission(m.slot);
          if (r === -2) this.toast(t('errCargo'), 'warn');
          else if (r === -4) this.toast(t('errDest', { c: CITIES[m.dest].name }), 'warn');
          else if (r > 0) { this.coins(); this.toast(t('paid', { npc: L.npc(m.origin, m.npc), n: fmt(r) }), 'good'); this.hooks.onDelivered && this.hooks.onDelivered(); }
        }, 'green', have + 1e-3 < m.qty));
      }
      btns.appendChild(this.btn(this.tracked === m.slot ? t('tracking') : `📍 ${t('track')}`, () => this.setTracked(m.slot), '', this.tracked === m.slot));
      btns.appendChild(this.btn(t('abandon'), () => {
        this.e.abandon_mission(m.slot);
        if (this.tracked === m.slot) this.setTracked(-1);
        this.toast(t('abandoned', { npc: L.npc(m.origin, m.npc) }));
      }, 'copper'));
      card.appendChild(btns);
      cards.appendChild(card);
    }
    body.appendChild(cards);
  }
  _contracts(body, c) {
    this._summary(body, `<span>⭐ ${t('renown')} <b>${this.core.state[S.RENOWN]}</b></span>`);
    body.insertAdjacentHTML('beforeend', `<p class="note">${t('contractsNote')}</p>`);
    this._activeCards(body, c);
    body.insertAdjacentHTML('beforeend', `<p class="note"><b>📌 ${t('offersHere')}</b></p>`);
    const cards = document.createElement('div');
    cards.className = 'cards';
    let n = 0;
    const full = this.activeMissions().length >= MAX_ACTIVE;
    for (let k = 0; k < OFFERS; k++) {
      const m = this.offer(c, k);
      if (m.state !== 1) continue;
      n++;
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = this._npcBlock(m, true);
      card.appendChild(this.btn(`✍️ ${t('accept')}`, () => {
        const r = this.e.accept_mission(c, k);
        if (r === -1) this.toast(t('errSlots'), 'warn');
        else if (r === -4) this.err(-4);
        else if (r >= 0) { this.setTracked(r); this.toast(t('accepted', { c: CITIES[m.dest].name }), 'good'); this.hooks.onAccepted && this.hooks.onAccepted(); }
      }, '', full));
      cards.appendChild(card);
    }
    if (!n) body.insertAdjacentHTML('beforeend', `<p class="note">${t('noOffers')}</p>`);
    else body.appendChild(cards);
  }

  _props(body, c) {
    const core = this.core, e = this.e;
    this._summary(body);
    let wh = '', whN = 0;
    for (let g = 0; g < N_GOODS; g++) {
      const n = Math.floor(core.warehouse[c * N_GOODS + g]);
      if (n > 0) { wh += `<span class="tag">${GOODS[g].emo} ${n}</span> `; whN += n; }
    }
    const w = document.createElement('div');
    w.className = 'summary';
    w.innerHTML = `<span>${t('warehouse')} ${whN ? wh : `<i>${t('empty')}</i>`}</span>`;
    if (whN) w.appendChild(this.btn(t('loadHold'), () => { const n = e.collect_warehouse(c); if (n < 0) this.err(n); else if (n === 0) this.err(-2); else this.toast(t('loaded', { n }), 'good'); }, 'green'));
    body.appendChild(w);
    body.insertAdjacentHTML('beforeend', `<p class="note">${t('propsNote')}</p>`);
    const cards = document.createElement('div');
    cards.className = 'cards';
    for (let b = 0; b < N_BLD; b++) {
      const own = core.owned[c * N_BLD + b];
      const cost = e.building_cost(b);
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `<h3>${BUILDINGS[b].emo} ${L.bld(b)}</h3><p>${L.bldDesc(b)}</p>`;
      if (own) card.insertAdjacentHTML('beforeend', `<span class="owned">${t('owned')}</span>`);
      else card.appendChild(this.btn(t('buyFor', { n: fmt(cost) }), () => {
        const r = e.buy_building(c, b);
        if (r < 0) this.err(r); else { this.coins(); this.toast(t('bought', { b: L.bld(b), c: CITIES[c].name }), 'good'); this.hooks.onOwned(); }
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
    const dock = core.owned[c * N_BLD] ? ` <span class="tag cheap">${t('dryFree')}</span>` : '';
    const rep = document.createElement('div');
    rep.className = 'summary';
    rep.innerHTML = `<span>🛡️ ${t('hull')} ${Math.ceil(st[S.HULL])} / ${st[S.HULL_MAX]}${dock}</span>`;
    rep.appendChild(this.btn(missing < 0.5 ? t('shipshape') : cost === 0 ? t('repairFree') : t('repairFor', { n: fmt(cost) }), () => {
      const r = e.repair(c);
      if (r < 0) this.err(r); else { this.toast(r === 0 ? t('patched') : t('repaired', { n: fmt(r) }), 'good'); this.hooks.onRepair && this.hooks.onRepair(); }
    }, 'green', missing < 0.5));
    body.appendChild(rep);
    const cards = document.createElement('div');
    cards.className = 'cards';
    for (let u = 0; u < N_UPG; u++) {
      const lvl = e.upgrade_level(u), uc = e.upgrade_cost(u), U = UPGRADES[u];
      const card = document.createElement('div');
      card.className = 'card';
      const pips = Array.from({ length: 4 }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
      const now = `${U.vals[lvl]}${U.unit}`, next = lvl < 4 ? `${U.vals[lvl + 1]}${U.unit}` : '';
      card.innerHTML = `<h3>${U.emo} ${L.upg(u)}</h3><div class="pips">${pips}</div><p>${t('now')}: <b>${L.upgLv(u, lvl)}</b>${u < 4 ? ` (${L.upgStat(u)} ${now})` : ''}${lvl < 4 ? `<br>${t('next')}: ${L.upgLv(u, lvl + 1)}${u < 4 ? ` (${next})` : ''}` : ''}</p>`;
      if (lvl >= 4) card.insertAdjacentHTML('beforeend', `<span class="owned">${t('maxed')}</span>`);
      else card.appendChild(this.btn(t('upgradeFor', { n: fmt(uc) }), () => {
        const r = e.upgrade(u);
        if (r < 0) this.err(r); else { this.toast(`${L.upg(u)}: ${L.upgLv(u, r)}!`, 'good'); this.hooks.onUpgrade(); }
      }, '', core.money() < uc));
      cards.appendChild(card);
    }
    body.appendChild(cards);
  }

  openCargo() {
    this.openPanel('cargo', `<h2>${t('cargoTitle')}</h2><p>${t('cargoSub')}</p>`, null, (body) => {
      const core = this.core, e = this.e;
      this._summary(body);
      let any = false;
      for (let g = 0; g < N_GOODS; g++) {
        const n = core.cargoGoods[g];
        if (!n) continue;
        any = true;
        body.appendChild(this.row([{ html: `<span class="name"><span class="emo">${GOODS[g].emo}</span>${L.good(g)}</span>` }, { html: t('crates', { n }) }, { html: '', cls: 'hide-sm' }],
          [this.btn(t('dump1'), () => e.dump_good(g, 1), 'copper')]));
      }
      for (let s = 0; s < N_SPECIES; s++) {
        let tons = 0;
        for (let b = 0; b < N_BIOMES; b++) tons += core.cargoFish[s * N_BIOMES + b];
        if (tons <= 0) continue;
        any = true;
        body.appendChild(this.row([{ html: `<span class="name"><span class="emo">${SPECIES[s].emo}</span>${L.species(s)}</span>` }, { html: `${fmt1(tons)} t` }, { html: '', cls: 'hide-sm' }],
          [this.btn(t('release'), () => { e.dump_fish(s); this.toast(t('released', { s: L.species(s) })); }, 'copper')]));
      }
      if (!any) body.insertAdjacentHTML('beforeend', `<p class="note">${t('cargoEmpty')}</p>`);
      const docked = core.state[S.DOCKED];
      this._activeCards(body, docked >= 0 ? docked : -1);
    }, () => this.openCargo());
  }

  openMap() {
    this.openPanel('map', `<h2>${t('mapTitle')}</h2>`, null, (body) => {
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
      const wv = core.weather;
      ctx.font = '22px sans-serif';
      const centers = [[0, 1400], [0, 950], [-1150, 100], [-350, -1200], [1150, 100], [1000, -1100], [0, 0]];
      for (let b = 0; b < N_BIOMES; b++) {
        const w = wv[b * 3], i = wv[b * 3 + 1];
        if (w && i > 0.1) ctx.fillText(WEATHER[w].emo, (centers[b][0] + half) * k + 30, (centers[b][1] + half) * k + 40);
      }
      if (this.target) {
        const x = (this.target.x + half) * k, y = (this.target.z + half) * k;
        ctx.strokeStyle = '#ffe680'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.stroke();
        ctx.font = '13px Rye, Georgia, serif'; ctx.fillStyle = '#ffe680'; ctx.fillText(`📍 ${t('mapTarget')}`, x, y + 30);
      }
      const st = core.state;
      const bx = (st[S.X] + half) * k, by = (st[S.Z] + half) * k;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(st[S.HEADING]);
      ctx.fillStyle = '#ff5a3c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-8, 7); ctx.lineTo(-4, 0); ctx.lineTo(-8, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      body.insertAdjacentHTML('beforeend', `<p class="note" style="text-align:center">${t('mapNote')}</p>`);
    }, () => this.openMap());
  }

  openSettings() {
    this.openPanel('settings', `<h2>${t('settingsTitle')}</h2>`, null, (body) => {
      const q = getQualitySetting();
      const au = this.hooks.audio;
      const qn = { auto: t('qAuto'), low: t('qLow'), medium: t('qMedium'), high: t('qHigh') };
      body.innerHTML = `
        <div class="setting"><span>🌐 ${t('language')}</span>
          <select id="set-lang"><option value="en" ${lang === 'en' ? 'selected' : ''}>English</option><option value="es" ${lang === 'es' ? 'selected' : ''}>Español</option></select></div>
        <div class="setting"><span>🔊 ${t('sound')}</span><span><input type="range" class="vol" id="set-vol" min="0" max="1" step="0.05" value="${au.volume}"> <input type="checkbox" id="set-snd" ${au.muted ? '' : 'checked'}></span></div>
        <div class="setting"><span>${t('quality')}<br><small>${t('qualityNote')}</small></span>
          <select id="set-q">${['auto', 'low', 'medium', 'high'].map((v) => `<option value="${v}" ${v === q ? 'selected' : ''}>${qn[v]}</option>`).join('')}</select></div>
        <div class="setting"><span>${t('showFps')}</span><input type="checkbox" id="set-fps" ${$('fps').hidden ? '' : 'checked'}></div>
        <div class="setting"><span>${t('controls')}</span><span style="text-align:right;font-size:13px">${t('controlsTxt')}</span></div>
        <div class="setting"><span>${t('autosave')}</span></div>`;
      body.querySelector('#set-lang').onchange = (ev) => setLang(ev.target.value);
      body.querySelector('#set-vol').oninput = (ev) => au.setVolume(+ev.target.value);
      body.querySelector('#set-snd').onchange = (ev) => au.setMuted(!ev.target.checked);
      body.querySelector('#set-q').onchange = (ev) => { setQualitySetting(ev.target.value); this.hooks.onSave(); location.reload(); };
      body.querySelector('#set-fps').onchange = (ev) => { $('fps').hidden = !ev.target.checked; };
      const s = document.createElement('div');
      s.className = 'setting';
      s.innerHTML = `<span>${t('resetTxt')}</span>`;
      s.appendChild(this.btn(t('resetBtn'), () => { if (confirm(t('resetConfirm'))) this.hooks.onReset(); }, 'copper'));
      body.appendChild(s);
    }, () => this.openSettings());
  }

  // --------------------------------------------------------------- title / pause menu
  showMenu(open, hasSave) {
    $('menu').hidden = !open;
    document.body.classList.toggle('menu-open', open);
    if (!open) return;
    $('m-continue').textContent = t(hasSave ? 'menuContinue' : 'menuStart');
    document.querySelectorAll('.lang-switch button').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  }

  // --------------------------------------------------------------- minigame
  startMinigame(species, diff, gear, onDone) {
    const isSalvage = species === 16;
    const hits = isSalvage ? 1 : 1 + (diff > 0.5 ? 1 : 0) + (diff > 0.72 ? 1 : 0);
    this.mg = {
      t: 0, pos: 0, dir: 1, speed: 0.6 + diff * 1.5, width: Math.max(0.09, Math.min(0.42, 0.32 - diff * 0.22 + gear * 0.03)),
      center: 0.3 + Math.random() * 0.4, hits, got: 0, lives: gear >= 4 ? 2 : 1, onDone, timeout: 8, cool: 0,
    };
    $('mg-title').textContent = isSalvage ? t('mgCrate') : diff > 0.6 ? `😱 ${t('mgBig', { n: L.species(species) })}` : `🎣 ${t('mgBites')}`;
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
    this.hooks.onReel && this.hooks.onReel(inZone);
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
}
export { hex };
