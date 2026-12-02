// One 8x4 sprite atlas (canvas-drawn) shared by spot icons, weather and smoke.
import * as THREE from 'three';

export const CELL = {
  fish: 0, eel: 1, crab: 2, narwhal: 3, whale: 4, squid: 5, salvage: 6, sleep: 7,
  anchor: 8, frog: 9, duck: 10, gear: 11, rain: 12, snow: 13, sand: 14, smoke: 15, foam: 16, sparkle: 17,
};
export const COLS = 8, ROWS = 4;
const S = 64;

function cog(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  g.addColorStop(0, '#fff0a8'); g.addColorStop(0.5, '#d4a93a'); g.addColorStop(1, '#7a5512');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, rr = i % 2 ? r * 0.72 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2a10'; ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function buildAtlas() {
  const c = document.createElement('canvas');
  c.width = COLS * S; c.height = ROWS * S;
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cellXY = (i) => [(i % COLS) * S + S / 2, Math.floor(i / COLS) * S + S / 2];
  const emoji = (i, ch, size = 44) => {
    const [x, y] = cellXY(i);
    ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.fillText(ch, x, y + 3);
  };
  // icon backdrops: brass medallion so emoji read on any background
  const medal = (i, col = '#f2e4c2') => {
    const [x, y] = cellXY(i);
    ctx.fillStyle = 'rgba(30,20,12,.85)';
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = col; ctx.stroke();
  };
  [['fish', '🐟'], ['eel', '🐍'], ['crab', '🦀'], ['narwhal', '🦄'], ['whale', '🐋'], ['squid', '🦑'], ['salvage', '📦'], ['sleep', '💤']]
    .forEach(([k, ch]) => { medal(CELL[k], k === 'fish' ? '#f2e4c2' : k === 'sleep' ? '#888' : '#f3d27a'); emoji(CELL[k], ch, 36); });
  medal(CELL.anchor, '#f3d27a'); emoji(CELL.anchor, '⚓', 38);
  emoji(CELL.frog, '🐸', 50);
  emoji(CELL.duck, '🦆', 50);
  { const [x, y] = cellXY(CELL.gear); cog(ctx, x, y, 26); }
  { // rain streak
    const [x, y] = cellXY(CELL.rain);
    const g = ctx.createLinearGradient(x, y - 28, x, y + 28);
    g.addColorStop(0, 'rgba(210,225,240,0)'); g.addColorStop(1, 'rgba(225,235,250,.9)');
    ctx.fillStyle = g; ctx.fillRect(x - 2, y - 28, 4, 56);
  }
  const blob = (i, inner, outer, r = 28) => {
    const [x, y] = cellXY(i);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner); g.addColorStop(1, outer);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  blob(CELL.snow, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)', 18);
  blob(CELL.sand, 'rgba(230,180,110,.9)', 'rgba(230,180,110,0)', 22);
  blob(CELL.smoke, 'rgba(255,255,255,.85)', 'rgba(255,255,255,0)', 30);
  blob(CELL.foam, 'rgba(255,255,255,.95)', 'rgba(255,255,255,0)', 26);
  blob(CELL.sparkle, 'rgba(255,240,180,1)', 'rgba(255,200,80,0)', 22);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** shared GLSL helper: atlas uv from cell index */
export const ATLAS_GLSL = `
vec2 atlasUV(float cell, vec2 pc){
  float col = mod(cell, ${COLS}.0);
  float row = floor(cell / ${COLS}.0);
  return vec2((col + pc.x) / ${COLS}.0, 1.0 - (row + pc.y) / ${ROWS}.0);
}`;
