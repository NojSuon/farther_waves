// Steampunk-industrial architecture + vegetation for each biome.
// Everything is appended into GeoBuilders (solid + glow) so a whole town is 2 draw calls.
import { PALETTE as P, BIOMES } from './data.js';
import { rng, vnoise } from './geo.js';

// ground-height sampler (set by the terrain) so props sit on the detailed surface
let GH = null;
export function setGround(fn) { GH = fn; }

const POLAR = 0, TUNDRA = 1, MED = 2, DESERT = 3, JUNGLE = 4, SWAMP = 5;

// ---------------------------------------------------------------- shared kit
function chimney(gb, smoke, x, y, z, h, r = 1.2, col = P.brick) {
  gb.cyl(x, y, z, r * 0.85, r, h, col, 6);
  gb.cyl(x, y + h, z, r * 1.05, r * 1.05, 0.8, P.soot, 6);
  if (smoke) smoke.push(x, y + h + 0.8, z, 0);
}
function lamp(gb, glow, x, y, z, h = 6) {
  gb.cyl(x, y, z, 0.18, 0.25, h, P.ironDark, 4);
  gb.box(x - 0.5, y + h, z - 0.5, 1, 0.25, 1, P.brass);
  glow.box(x - 0.4, y + h + 0.25, z - 0.4, 0.8, 1.0, 0.8, 0xffc864);
  gb.cone(x, y + h + 1.25, z, 0.7, 0.8, P.ironDark, 4);
}
function windows(glow, x, y, z, w, d, ry, n, h = 1.1, col = 0xffd27a) {
  // little glowing panes along the +z / -z faces (local frame rotated by ry)
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n * w - w / 2;
    for (const side of [-1, 1]) {
      const lx = u, lz = side * (d / 2 + 0.06);
      glow.box(x + lx * c + lz * s, y, z - lx * s + lz * c, 0.9, h, 0.15, col, ry);
    }
  }
}
function waterTower(gb, x, y, z, s = 1) {
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gb.box(x + a * 1.6 * s - 0.2, y, z + b * 1.6 * s - 0.2, 0.4, 9 * s, 0.4, P.ironDark);
  gb.cyl(x, y + 9 * s, z, 2.6 * s, 2.6 * s, 4 * s, P.copper, 8);
  gb.cone(x, y + 13 * s, z, 2.9 * s, 1.6 * s, P.verdigris, 8);
}
function crates(gb, rnd, x, y, z, n = 3) {
  for (let i = 0; i < n; i++) {
    const s = 1.2 + rnd() * 0.8;
    gb.box(x + (rnd() - 0.5) * 5, y, z + (rnd() - 0.5) * 5, s, s, s, [P.teak, 0x8a5a2b, 0x6b7a3a, 0x9c4a35][i % 4], rnd() * 3, 0, 0, 0.15);
  }
  gb.cyl(x + 2.5, y, z - 2, 0.7, 0.7, 1.4, P.rust, 6);
}
function crane(gb, glow, x, y, z, ry) {
  gb.cyl(x, y, z, 0.6, 0.9, 11, P.ironDark, 6);
  gb.box(x - 1.2, y + 10, z - 1.2, 2.4, 2, 2.4, P.brass, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  gb.box(x + c * 4, y + 11.5, z - s * 4, 10, 0.6, 0.6, P.iron, ry);
  gb.box(x - c * 2.5, y + 11, z + s * 2.5, 2.2, 1.6, 1.6, P.soot, ry); // counterweight
  gb.cyl(x + c * 8.5, y + 6, z - s * 8.5, 0.06, 0.06, 5.5, P.ironDark, 3);
  gb.box(x + c * 8.5 - 0.5, y + 5.2, z - s * 8.5 - 0.5, 1, 0.8, 1, P.brassDark);
  gb.gear(x, y + 7, z + 0.9, 1.2, P.brass, ry, Math.PI / 2);
}
function flag(gb, x, y, z, col, h = 8) {
  gb.cyl(x, y, z, 0.12, 0.15, h, P.ironDark, 4);
  gb.box(x + 0.1, y + h - 2, z - 0.05, 2.6, 1.6, 0.1, col);
}

// ---------------------------------------------------------------- vegetation
function palm(gb, rnd, x, y, z, s = 1) {
  const lean = (rnd() - 0.5) * 0.5, ry = rnd() * 6.28;
  let px = x, py = y, pz = z;
  const segH = 3 * s;
  for (let i = 0; i < 3; i++) {
    gb.cyl(px, py, pz, 0.32 * s, 0.42 * s, segH, i % 2 ? 0x7a5a36 : 0x8a6a42, 5, ry, 0, lean * (i + 1) * 0.4);
    px += Math.sin(-lean * (i + 1) * 0.4) * segH * Math.cos(ry) * -1;
    py += segH * 0.97;
  }
  for (let i = 0; i < 6; i++) {
    const a = ry + (i / 6) * Math.PI * 2;
    gb.box(px + Math.cos(a) * 2.2 * s, py - 0.3, pz - Math.sin(a) * 2.2 * s, 5 * s, 0.2, 1.3 * s, i % 2 ? 0x3f8f3a : 0x4fa646, a, 0, -0.35, 0.12);
  }
  gb.sphere(px, py - 0.4, pz, 0.6 * s, 0.6 * s, 0.6 * s, 0x6b4a22);
}
function datePalm(gb, rnd, x, y, z) {
  palm(gb, rnd, x, y, z, 0.9);
  gb.sphere(x, y + 7.6, z, 0.9, 0.5, 0.9, 0xb5651d);
}
function rainTree(gb, rnd, x, y, z) {
  const h = 9 + rnd() * 7;
  gb.cyl(x, y - 0.5, z, 0.55, 0.9, h, 0x5a4330, 5);
  const greens = [0x2f7d32, 0x3e9a3a, 0x276b2b, 0x4a8f3a];
  for (let i = 0; i < 3; i++) {
    const r = 4 + rnd() * 2.5;
    gb.sphere(x + (rnd() - 0.5) * 4, y + h - 1 + i * 1.8, z + (rnd() - 0.5) * 4, r, r * 0.65, r, greens[(i + (rnd() * 4) | 0) % 4], 0, rnd() * 3, 0.15);
  }
}
function bananaPlant(gb, rnd, x, y, z) {
  gb.cyl(x, y, z, 0.35, 0.45, 2.5, 0x6d8b3a, 5);
  for (let i = 0; i < 4; i++) {
    const a = rnd() * 6.28;
    gb.box(x + Math.cos(a) * 1.4, y + 2.6, z - Math.sin(a) * 1.4, 3.2, 0.15, 1.6, 0x5fae3e, a, 0, 0.5, 0.15);
  }
}
function mangrove(gb, rnd, x, y, z) {
  const h = 3 + rnd() * 2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.28 + rnd();
    gb.cyl(x + Math.cos(a) * 1.4, y - 1.2, z + Math.sin(a) * 1.4, 0.12, 0.18, 3, 0x4b3d2a, 3, -a, 0, 0.5);
  }
  gb.cyl(x, y + 0.6, z, 0.3, 0.45, h, 0x4b3d2a, 5);
  gb.sphere(x, y + h + 1.2, z, 3.4, 2, 3.4, 0x3d5a24, 0, rnd() * 3, 0.2);
  gb.sphere(x + 1.4, y + h + 0.4, z - 1, 2.2, 1.5, 2.2, 0x4a6a2a, 0, 0, 0.2);
}
function baobab(gb, rnd, x, y, z) {
  gb.cyl(x, y - 0.3, z, 1.0, 2.0, 7, 0x8b6e55, 7);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.28 + rnd();
    gb.cyl(x, y + 6.4, z, 0.15, 0.4, 3, 0x7b5e45, 4, -a, 0, 0.8);
    gb.sphere(x + Math.cos(a) * 2.6, y + 9, z + Math.sin(a) * 2.6, 1.6, 1, 1.6, 0x6f8f3a);
  }
}
function acacia(gb, rnd, x, y, z) {
  gb.cyl(x, y, z, 0.25, 0.4, 5, 0x6e5338, 4, 0, 0, (rnd() - 0.5) * 0.4);
  gb.cyl(x, y + 5, z, 4.5, 4, 1.2, 0x7d8f3e, 7, rnd() * 3, 0, 0, 0.15);
}
function rock(gb, rnd, x, y, z, col, s = 1) {
  const r = (1 + rnd() * 2.2) * s;
  gb.sphere(x, y + r * 0.2, z, r, r * (0.6 + rnd() * 0.5), r * (0.8 + rnd() * 0.4), col, 0, rnd() * 6, 0.18);
}
function reeds(gb, rnd, x, y, z) {
  for (let i = 0; i < 4; i++) gb.cone(x + (rnd() - 0.5) * 3, y - 0.3, z + (rnd() - 0.5) * 3, 0.25, 3 + rnd() * 2, 0x7f8a3a, 3);
}
function cabbage(gb, rnd, x, y, z) {
  gb.sphere(x, y + 0.4, z, 1.1, 0.8, 1.1, 0x7fae5a, 0, rnd() * 6, 0.2);
  gb.sphere(x, y + 0.9, z, 0.6, 0.5, 0.6, 0xbfe08a);
}
function iceSpire(gb, rnd, x, y, z) {
  const h = 8 + rnd() * 12;
  gb.cyl(x, y - 1, z, 0, 2 + rnd() * 2, h, rnd() < 0.5 ? 0x9fe0ee : 0xc6f0f7, 5, rnd() * 3, 0, (rnd() - 0.5) * 0.3, 0.1);
}
function penguin(gb, rnd, x, y, z) {
  const ry = rnd() * 6.28;
  gb.sphere(x, y + 0.9, z, 0.55, 0.9, 0.5, 0x1d1d22, 0, ry);
  gb.sphere(x + Math.cos(ry) * 0.22, y + 0.85, z - Math.sin(ry) * 0.22, 0.38, 0.7, 0.35, 0xf6f6f0, 0, ry);
  gb.box(x + Math.cos(ry) * 0.5, y + 1.5, z - Math.sin(ry) * 0.5, 0.35, 0.15, 0.2, 0xf0a020, ry);
}
function derrick(gb, glow, rnd, x, y, z) {
  const h = 13;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gb.box(x + a * 2.2, y, z + b * 2.2, 0.35, h, 0.35, P.ironDark, 0, b * 0.17, -a * 0.17);
  for (let k = 1; k < 4; k++) gb.box(x - 2.2 + k * 0.45, y + k * 3.2, z - 2.2 + k * 0.45, 4.4 - k * 0.9, 0.25, 4.4 - k * 0.9, P.iron);
  gb.box(x - 0.6, y + h, z - 0.6, 1.2, 1, 1.2, P.brass);
  gb.box(x + 2, y, z - 1, 4, 2.5, 2, P.rust); // pump house
  gb.box(x + 1, y + 3.5, z - 0.25, 7, 0.5, 0.5, P.brassDark, 0, 0, 0.25);
  glow.box(x - 0.25, y + h + 1, z - 0.25, 0.5, 0.5, 0.5, 0xff8040);
}

// ---------------------------------------------------------------- ground cover & small life
function tuft(gb, rnd, x, y, z, col, h = 0.9) {
  // 3 crossed grass blades (3 triangles)
  const r = ((col >> 16) & 255) / 255, g = ((col >> 8) & 255) / 255, b = (col & 255) / 255;
  for (let i = 0; i < 3; i++) {
    const a = rnd() * 6.28, hh = h * (0.6 + rnd() * 0.7), w = 0.22, lean = (rnd() - 0.5) * 0.6;
    const ca = Math.cos(a) * w, sa = Math.sin(a) * w, j = 0.85 + rnd() * 0.3;
    gb.tri(x - ca, y - 0.1, z - sa, x + ca, y - 0.1, z + sa, x + lean, y + hh, z + lean * 0.5, r * j, g * j, b * j);
  }
}
function flowers(gb, rnd, x, y, z, cols) {
  for (let i = 0; i < 3; i++) {
    const fx = x + (rnd() - 0.5) * 1.6, fz = z + (rnd() - 0.5) * 1.6, h = 0.45 + rnd() * 0.4;
    gb.tri(fx - 0.04, y - 0.05, fz, fx + 0.04, y - 0.05, fz, fx, y + h, fz, 0.25, 0.5, 0.2);
    const c = cols[(rnd() * cols.length) | 0];
    gb.box(fx, y + h - 0.1, fz, 0.32, 0.18, 0.32, c, rnd() * 3);
  }
}
function bush(gb, rnd, x, y, z, col) {
  const s = 0.9 + rnd() * 0.8;
  gb.sphere(x, y + 0.4 * s, z, 1.5 * s, 1.0 * s, 1.5 * s, col, 0, rnd() * 3, 0.25);
  gb.sphere(x + 0.7 * s, y + 0.3 * s, z + 0.4 * s, 0.9 * s, 0.7 * s, 0.9 * s, col, 0, rnd() * 3, 0.3);
}
function fern(gb, rnd, x, y, z) {
  const n = 5, ry = rnd() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = ry + (i / n) * 6.28;
    gb.box(x + Math.cos(a) * 0.8, y + 0.35, z - Math.sin(a) * 0.8, 1.9, 0.08, 0.5, i % 2 ? 0x3c8c3a : 0x2f7a32, a, 0, 0.45);
  }
}
function cactus(gb, rnd, x, y, z) {
  const h = 3 + rnd() * 3, col = 0x5b8a3c;
  gb.cyl(x, y - 0.2, z, 0.38, 0.45, h, col, 6);
  gb.sphere(x, y + h - 0.2, z, 0.38, 0.3, 0.38, col);
  for (const side of [-1, 1]) {
    if (rnd() < 0.3) continue;
    const ah = h * (0.35 + rnd() * 0.3), ry = rnd() * 3;
    const c = Math.cos(ry) * side, s = Math.sin(ry) * side;
    gb.box(x + c * 0.6, y + ah, z - s * 0.6, 1.0, 0.45, 0.45, col, ry);
    gb.cyl(x + c * 1.0, y + ah, z - s * 1.0, 0.25, 0.28, 1.4 + rnd(), col, 5);
  }
  if (rnd() < 0.4) gb.sphere(x, y + h + 0.05, z, 0.18, 0.12, 0.18, 0xff5a9a);
}
function deadShrub(gb, rnd, x, y, z) {
  for (let i = 0; i < 4; i++) gb.cyl(x, y - 0.1, z, 0.03, 0.07, 0.8 + rnd() * 0.8, 0x8a6a48, 3, rnd() * 6, 0, (rnd() - 0.5) * 1.4);
}
function shell(gb, rnd, x, y, z) {
  const c = [0xf6e3d0, 0xf2b8a0, 0xe8d2b0, 0xffffff][(rnd() * 4) | 0];
  gb.cone(x, y - 0.05, z, 0.28, 0.25, c, 5, rnd() * 6);
}
function starfish(gb, rnd, x, y, z) {
  const c = rnd() < 0.5 ? 0xe8703a : 0xd94f6a, ry = rnd() * 6;
  for (let i = 0; i < 5; i++) { const a = ry + (i / 5) * 6.28; gb.box(x + Math.cos(a) * 0.22, y - 0.02, z - Math.sin(a) * 0.22, 0.5, 0.08, 0.14, c, a); }
}
function driftwood(gb, rnd, x, y, z) {
  gb.cyl(x, y + 0.15, z, 0.18, 0.24, 3 + rnd() * 2, 0xb59a7a, 5, rnd() * 6, 0, Math.PI / 2 - 0.05);
}
function crab(gb, rnd, x, y, z) {
  const ry = rnd() * 6, c = 0xd8401f;
  gb.sphere(x, y + 0.12, z, 0.32, 0.16, 0.24, c, 0, ry);
  for (const s of [-1, 1]) {
    gb.sphere(x + Math.sin(ry) * s * 0.35, y + 0.2, z + Math.cos(ry) * s * 0.35, 0.12, 0.1, 0.12, c);
    gb.box(x + Math.cos(ry) * 0.15 + Math.sin(ry) * s * 0.12, y + 0.3, z - Math.sin(ry) * 0.15 + Math.cos(ry) * s * 0.12, 0.04, 0.12, 0.04, 0x222222);
  }
}
function turtle(gb, rnd, x, y, z) {
  const ry = rnd() * 6;
  gb.sphere(x, y + 0.2, z, 0.9, 0.38, 0.75, 0x5a6b3a, 0, ry);
  gb.sphere(x + Math.cos(ry) * 0.95, y + 0.2, z - Math.sin(ry) * 0.95, 0.28, 0.22, 0.24, 0x8aa06a, 0, ry);
}
function camel(gb, rnd, x, y, z) {
  const ry = rnd() * 6, c = Math.cos(ry), s = Math.sin(ry), col = 0xc9995a;
  const at = (fwd, side) => [x + c * fwd + s * side, z - s * fwd + c * side];
  for (const [f, sd] of [[0.8, 0.35], [0.8, -0.35], [-0.8, 0.35], [-0.8, -0.35]]) { const [px, pz] = at(f, sd); gb.cyl(px, y, pz, 0.1, 0.12, 1.6, col, 4); }
  let [px, pz] = at(0, 0); gb.sphere(px, y + 1.9, pz, 1.2, 0.5, 0.5, col, 0, ry);
  [px, pz] = at(0.1, 0); gb.sphere(px, y + 2.45, pz, 0.5, 0.45, 0.4, 0xb8884a, 0, ry); // hump
  [px, pz] = at(1.25, 0); gb.cyl(px, y + 1.9, pz, 0.14, 0.2, 1.1, col, 4, ry, 0, -0.5);
  [px, pz] = at(1.6, 0); gb.sphere(px, y + 2.9, pz, 0.38, 0.22, 0.2, col, 0, ry);
}
function sheep(gb, rnd, x, y, z) {
  const ry = rnd() * 6, c = Math.cos(ry), s = Math.sin(ry);
  gb.sphere(x, y + 0.75, z, 0.75, 0.5, 0.5, 0xf2efe6, 1, ry, 0.08);
  gb.sphere(x + c * 0.75, y + 0.85, z - s * 0.75, 0.25, 0.22, 0.2, 0x2a2622, 0, ry);
  for (const [f, sd] of [[0.4, 0.25], [0.4, -0.25], [-0.4, 0.25], [-0.4, -0.25]]) gb.cyl(x + c * f + s * sd, y, z - s * f + c * sd, 0.06, 0.07, 0.45, 0x2a2622, 3);
}
function flamingo(gb, rnd, x, y, z) {
  const ry = rnd() * 6, c = Math.cos(ry), s = Math.sin(ry), pink = 0xf28aa0;
  gb.cyl(x, y - 0.6, z, 0.035, 0.035, 1.9, 0xd86a80, 3);
  gb.sphere(x, y + 1.55, z, 0.45, 0.3, 0.25, pink, 0, ry);
  gb.cyl(x + c * 0.3, y + 1.6, z - s * 0.3, 0.05, 0.06, 0.9, pink, 3, ry, 0, -0.25);
  gb.sphere(x + c * 0.45, y + 2.5, z - s * 0.45, 0.13, 0.1, 0.1, pink);
  gb.box(x + c * 0.6, y + 2.45, z - s * 0.6, 0.2, 0.06, 0.06, 0x2a2622, ry);
}
function seal(gb, rnd, x, y, z) {
  const ry = rnd() * 6, c = Math.cos(ry), s = Math.sin(ry);
  gb.sphere(x, y + 0.3, z, 1.1, 0.4, 0.45, 0x6b6f78, 0, ry);
  gb.sphere(x + c * 0.95, y + 0.55, z - s * 0.95, 0.3, 0.28, 0.28, 0x6b6f78, 0, ry);
}
function lilyPad(gb, rnd, x, y, z) {
  const r = 0.7 + rnd() * 0.6;
  gb.cyl(x, y, z, r, r, 0.06, rnd() < 0.5 ? 0x4c8a3a : 0x5c9a42, 7, rnd() * 6);
  if (rnd() < 0.3) { gb.sphere(x, y + 0.15, z, 0.2, 0.16, 0.2, 0xf6b8d0); gb.sphere(x, y + 0.22, z, 0.08, 0.08, 0.08, 0xffe07a); }
}
function kelp(gb, rnd, x, y, z) {
  for (let i = 0; i < 3; i++) gb.cone(x + (rnd() - 0.5) * 1.5, y - 1.5, z + (rnd() - 0.5) * 1.5, 0.2, 1.4 + rnd() * 1.4, 0x5a6e2a, 3);
}

const GRASS = {
  [MED]: [0x7fa848, 0x92b552, 0x6f9a3e], [DESERT]: [0xc2b06a, 0xa8a05a], [SWAMP]: [0x6c7a35, 0x5a6e2f, 0x7f8a3a],
  [JUNGLE]: [0x3f9a3a, 0x4fae44, 0x2f8a35], [TUNDRA]: [0x7f8f6a, 0x6f8a5c, 0x99a57d], [POLAR]: [0xd8e4ea], 6: [0x82b05c],
};
const FLOWERS = {
  [MED]: [0xff6a6a, 0xffd23f, 0xffffff, 0xd36bff], [JUNGLE]: [0xff4f7a, 0xffa53f, 0xff2fa8], [SWAMP]: [0xf6b8d0, 0xffffff],
  [TUNDRA]: [0xb8a0ff, 0xffffff, 0xffe680], 6: [0xffd23f, 0xffffff],
};

function broadleaf(gb, rnd, x, y, z) {
  const h = 4 + rnd() * 3, lean = (rnd() - 0.5) * 0.25;
  gb.cyl(x, y - 0.3, z, 0.28, 0.45, h, 0x6a4e34, 5, rnd() * 6, 0, lean);
  const greens = [0x5f9a3a, 0x4f8a34, 0x6fa844, 0x3f7a30];
  const n = 2 + ((rnd() * 2) | 0);
  for (let i = 0; i < n; i++) {
    const r = 2 + rnd() * 1.4;
    gb.sphere(x + (rnd() - 0.5) * 2.2 + lean * h, y + h - 0.4 + i * 0.9, z + (rnd() - 0.5) * 2.2, r, r * 0.75, r, greens[(rnd() * 4) | 0], 0, rnd() * 3, 0.18);
  }
}
function shrubs(gb, rnd, x, y, z, col) {
  // a low clump of 2–3 bushes around a point
  const n = 2 + ((rnd() * 2) | 0);
  for (let i = 0; i < n; i++) {
    const px = x + (rnd() - 0.5) * 3.5, pz = z + (rnd() - 0.5) * 3.5;
    bush(gb, rnd, px, Y(px, pz, y), pz, col);
  }
}
/** ground height at (x,z), falling back to the cell height */
function Y(x, z, y) { return GH ? GH(x, z) : y; }

/** extra small stuff on the same land cell (separate seed): grass, flowers, bushes, animals */
function groundCover(gb, rnd, biome, x, y, z, slope, density) {
  // meadows clump: lots of grass in some places, sparse in others
  const lush = vnoise(x * 0.045 + 1.7, z * 0.045 - 2.3);
  const rich = biome === MED || biome === JUNGLE || biome === SWAMP || biome === TUNDRA || biome === 6;
  const base = rich ? 7 : biome === DESERT ? 1.2 : 2.5;
  const tufts = Math.floor(density * base * (0.25 + lush * 1.5) + rnd());
  const g = GRASS[biome] || GRASS[6];
  if (biome !== POLAR && slope < 1.3) {
    const tall = biome === SWAMP || biome === JUNGLE ? 1.4 : 1.0;
    for (let i = 0; i < tufts; i++) {
      const tx = x + (rnd() - 0.5) * 10, tz = z + (rnd() - 0.5) * 10, ty = Y(tx, tz, y);
      if (ty < 0.6) continue; // no grass in the surf
      gb.plant(ty, 0.32);
      tuft(gb, rnd, tx, ty, tz, g[(rnd() * g.length) | 0], tall * (0.8 + lush * 0.6));
      gb.endPlant();
    }
  }
  const r = rnd();
  const fx = x + (rnd() - 0.5) * 8, fz = z + (rnd() - 0.5) * 8;
  const fy = Y(fx, fz, y);
  const beach = fy < 1.8;
  switch (biome) {
    case MED:
      if (beach) { if (r < 0.08) shell(gb, rnd, fx, fy, fz); else if (r < 0.11) starfish(gb, rnd, fx, fy, fz); else if (r < 0.13) crab(gb, rnd, fx, fy, fz); else if (r < 0.145) turtle(gb, rnd, fx, fy, fz); else if (r < 0.17) driftwood(gb, rnd, fx, fy, fz); }
      else if (r < 0.22 * density) { gb.plant(fy, 0.3); flowers(gb, rnd, fx, fy, fz, FLOWERS[MED]); gb.endPlant(); }
      else if (r < 0.36 * density) { gb.plant(fy, 0.05); bush(gb, rnd, fx, fy, fz, 0x5f8f38); gb.endPlant(); }
      else if (r < 0.38) sheep(gb, rnd, fx, fy, fz);
      break;
    case DESERT:
      if (r < 0.08) { gb.plant(fy, 0.02); cactus(gb, rnd, fx, fy, fz); gb.endPlant(); }
      else if (r < 0.16) deadShrub(gb, rnd, fx, fy, fz);
      else if (r < 0.17 && !beach) camel(gb, rnd, fx, fy, fz);
      else if (beach && r < 0.22) shell(gb, rnd, fx, fy, fz);
      else if (r < 0.26) rock(gb, rnd, fx, fy, fz, BIOMES[DESERT].rock, 0.35);
      break;
    case JUNGLE:
      gb.plant(fy, 0.12);
      if (r < 0.45 * density) fern(gb, rnd, fx, fy, fz);
      else if (r < 0.58 * density) flowers(gb, rnd, fx, fy, fz, FLOWERS[JUNGLE]);
      else if (r < 0.72 * density) bush(gb, rnd, fx, fy, fz, 0x2f7d32);
      gb.endPlant();
      if (beach && r > 0.9) turtle(gb, rnd, fx, fy, fz);
      break;
    case SWAMP:
      gb.plant(fy, 0.12);
      if (r < 0.35 * density) fern(gb, rnd, fx, fy, fz);
      else if (r < 0.44) flowers(gb, rnd, fx, fy, fz, FLOWERS[SWAMP]);
      gb.endPlant();
      break;
    case TUNDRA:
      if (r < 0.16 * density) { gb.plant(fy, 0.3); flowers(gb, rnd, fx, fy, fz, FLOWERS[TUNDRA]); gb.endPlant(); }
      else if (r < 0.2 && !beach) sheep(gb, rnd, fx, fy, fz);
      else if (r < 0.28) rock(gb, rnd, fx, fy, fz, BIOMES[TUNDRA].rock, 0.4);
      break;
    case POLAR:
      if (beach && r < 0.06) seal(gb, rnd, fx, fy, fz);
      else if (r < 0.12) rock(gb, rnd, fx, fy, fz, 0xe8f2f6, 0.5);
      break;
    default:
      if (beach) { if (r < 0.07) shell(gb, rnd, fx, fy, fz); else if (r < 0.09) crab(gb, rnd, fx, fy, fz); else if (r < 0.12) driftwood(gb, rnd, fx, fy, fz); }
      else if (r < 0.2 * density) { gb.plant(fy, 0.3); flowers(gb, rnd, fx, fy, fz, FLOWERS[6]); gb.endPlant(); }
      else if (r < 0.34 * density) { gb.plant(fy, 0.05); bush(gb, rnd, fx, fy, fz, 0x5f8f38); gb.endPlant(); }
  }
}

// placement slots inside a 10 m cell for the extra tree passes
const SLOTS = [[0, 0], [-2.6, -2.6], [2.6, 2.6], [2.6, -2.6], [-2.6, 2.6]];

/** vegetation/props at a land grid point. returns nothing. */
export function decorate(gb, glow, biome, x, y, z, slope, density) {
  groundCover(gb, rng(((x * 19349663) ^ (z * 83492791)) >>> 0), biome, x, y, z, slope, density);
  const rockCol = BIOMES[biome].rock;
  // forests clump into groves with clearings between them
  const grove = 0.35 + vnoise(x * 0.02 + 3.1, z * 0.02 - 7.7) * 1.3;
  const tries = density >= 1 ? 3 : density >= 0.8 ? 2 : 1;
  for (let t = 0; t < tries; t++) {
    const rnd = rng((((x * 73856093) ^ (z * 19349663)) + t * 7919) >>> 0);
    const r = rnd() / (density * (t === 0 ? 1 : grove * 0.8));
    const sp = tries > 1 ? 2.6 : 4;
    const jx = x + SLOTS[t][0] + (rnd() - 0.5) * 2 * sp, jz = z + SLOTS[t][1] + (rnd() - 0.5) * 2 * sp;
    const jy = Y(jx, jz, y);
    if (jy < 0.8) continue;
    if (slope > 1.4) { if (r < 0.12) rock(gb, rnd, jx, jy, jz, rockCol, 1.3); continue; }
    const P2 = (k, fn) => { gb.plant(jy, k); fn(); gb.endPlant(); };
    switch (biome) {
      case MED:
        if (r < 0.18) P2(0.035, () => palm(gb, rnd, jx, jy, jz, 0.85 + rnd() * 0.3));
        else if (r < 0.22 && jy > 4 && t === 0) P2(0.015, () => baobab(gb, rnd, jx, jy, jz));
        else if (r < 0.32) P2(0.03, () => broadleaf(gb, rnd, jx, jy, jz));
        else if (r < 0.42) P2(0.05, () => shrubs(gb, rnd, jx, jy, jz, 0x6f9a3e));
        else if (r < 0.45 && t === 0) rock(gb, rnd, jx, jy, jz, rockCol);
        break;
      case DESERT:
        if (r < 0.1 && jy < 4) P2(0.035, () => datePalm(gb, rnd, jx, jy, jz));
        else if (r < 0.15) P2(0.03, () => acacia(gb, rnd, jx, jy, jz));
        else if (r < 0.19 && t === 0) rock(gb, rnd, jx, jy, jz, rockCol);
        else if (r < 0.198 && jy > 3 && t === 0) derrick(gb, glow, rnd, jx, jy, jz);
        break;
      case SWAMP:
        if (r < 0.42) P2(0.025, () => mangrove(gb, rnd, jx, jy, jz));
        else if (r < 0.62) P2(0.12, () => reeds(gb, rnd, jx, jy, jz));
        break;
      case JUNGLE:
        if (jy < 3 && r < 0.24) P2(0.035, () => palm(gb, rnd, jx, jy, jz));
        else if (r < 0.5) P2(0.02, () => rainTree(gb, rnd, jx, jy, jz));
        else if (r < 0.66) P2(0.09, () => bananaPlant(gb, rnd, jx, jy, jz));
        else if (r < 0.69 && t === 0) rock(gb, rnd, jx, jy, jz, rockCol);
        break;
      case TUNDRA:
        if (r < 0.16) cabbage(gb, rnd, jx, jy, jz);
        else if (r < 0.26 && t === 0) rock(gb, rnd, jx, jy, jz, rockCol);
        else if (r < 0.36) P2(0.05, () => shrubs(gb, rnd, jx, jy, jz, 0x4f6b45));
        break;
      case POLAR:
        if (t > 0) break;
        if (r < 0.06) iceSpire(gb, rnd, jx, jy, jz);
        else if (r < 0.1) rock(gb, rnd, jx, jy, jz, rockCol);
        else if (r < 0.15 && jy < 6) { for (let i = 0; i < 3; i++) { const px = jx + (rnd() - 0.5) * 5, pz = jz + (rnd() - 0.5) * 5; penguin(gb, rnd, px, Y(px, pz, jy), pz); } }
        break;
      default:
        if (r < 0.16) P2(0.035, () => palm(gb, rnd, jx, jy, jz, 0.8 + rnd() * 0.35));
        else if (r < 0.26) P2(0.03, () => broadleaf(gb, rnd, jx, jy, jz));
        else if (r < 0.36) P2(0.05, () => shrubs(gb, rnd, jx, jy, jz, 0x5f8f38));
        else if (r < 0.4 && t === 0) rock(gb, rnd, jx, jy, jz, rockCol);
    }
  }
}

/** shallow water / surf line (-2.5 < h < 1): lily pads, reeds, kelp, wading birds, surf rocks */
export function decorateShore(gb, biome, x, h, z, density) {
  const rnd = rng(((x * 2654435761) ^ (z * 40503)) >>> 0);
  const r = rnd() / density;
  const jx = x + (rnd() - 0.5) * 8, jz = z + (rnd() - 0.5) * 8;
  const wet = h < -0.2;
  switch (biome) {
    case SWAMP:
      if (wet && r < 0.35) for (let i = 0; i < 3; i++) lilyPad(gb, rnd, jx + (rnd() - 0.5) * 6, 0.05, jz + (rnd() - 0.5) * 6);
      else if (r < 0.5) { gb.plant(Math.min(h, 0) - 0.3, 0.12); reeds(gb, rnd, jx, Math.max(h, -0.3), jz); gb.endPlant(); }
      else if (wet && r < 0.53) flamingo(gb, rnd, jx, 0, jz);
      break;
    case MED: case JUNGLE:
      if (wet && r < 0.05) flamingo(gb, rnd, jx, 0, jz);
      else if (wet && h < -1 && r < 0.14) { gb.plant(h - 1.5, 0.12); kelp(gb, rnd, jx, h, jz); gb.endPlant(); }
      else if (r < 0.19) rock(gb, rnd, jx, Math.min(h, -0.2), jz, BIOMES[biome].rock, 0.6);
      break;
    case POLAR: case TUNDRA:
      if (r < 0.1) rock(gb, rnd, jx, Math.min(h, -0.3), jz, biome === POLAR ? 0xe8f2f6 : BIOMES[biome].rock, 0.7);
      else if (biome === POLAR && wet && r < 0.13) gb.cyl(jx, -0.3, jz, 1.5 + rnd() * 2, 2 + rnd() * 2, 0.7, 0xeef6fa, 6, rnd() * 3); // ice floe
      break;
    default:
      if (r < 0.08) rock(gb, rnd, jx, Math.min(h, -0.2), jz, BIOMES[biome].rock, 0.6);
  }
}

// ---------------------------------------------------------------- houses
function houseMed(gb, glow, rnd, x, y, z, ry) {
  const w = 6 + rnd() * 4, d = 6 + rnd() * 3, h = 5 + rnd() * 5;
  const col = rnd() < 0.7 ? P.coral : 0xf2dcc0;
  gb.box(x, y - 1, z, w, h + 1, d, col, ry, 0, 0, 0.05);
  gb.box(x, y + h, z, w + 0.4, 0.6, d + 0.4, 0xe0d6c0, ry);
  gb.box(x, y + h * 0.45, z, w * 0.6, 0.3, d + 1.6, P.teak, ry); // carved balcony
  windows(glow, x, y + h * 0.6, z, w, d, ry, 2);
  if (rnd() < 0.35) { gb.cyl(x, y + h + 0.6, z, 2.2, 2.2, 1, col, 8); gb.dome(x, y + h + 1.6, z, 2.3, 2.4, rnd() < 0.5 ? P.verdigris : P.copper, 8); }
}
function houseDesert(gb, glow, rnd, x, y, z, ry) {
  const w = 6 + rnd() * 5, d = 6 + rnd() * 4, h = 4 + rnd() * 4;
  gb.box(x, y - 1, z, w, h + 1, d, P.sandstone, ry, 0, 0, 0.08);
  gb.box(x, y + h, z, w + 0.3, 0.5, d + 0.3, 0xc99a5e, ry);
  windows(glow, x, y + h * 0.55, z, w, d, ry, 2, 1.0, 0xffb860);
  if (rnd() < 0.45) { // wind tower (barjeel)
    gb.box(x + w * 0.25, y + h, z, 2.2, 5, 2.2, 0xe0bf86, ry);
    gb.box(x + w * 0.25, y + h + 4.4, z, 2.6, 0.5, 2.6, P.copper, ry);
  }
}
function stiltHut(gb, glow, rnd, x, y, z, ry, roofCol = 0xc8a85a) {
  const w = 6 + rnd() * 2, d = 5 + rnd() * 2, lift = 2.5;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const c = Math.cos(ry), s = Math.sin(ry), lx = a * w * 0.42, lz = b * d * 0.42;
    gb.cyl(x + lx * c + lz * s, y - 2, z - lx * s + lz * c, 0.25, 0.3, lift + 2, P.teakDark, 4);
  }
  gb.box(x, y + lift, z, w, 3.2, d, P.teak, ry, 0, 0, 0.1);
  gb.roof(x, y + lift + 3.2, z, w + 1.4, 3, d + 1.6, roofCol, ry);
  windows(glow, x, y + lift + 1.8, z, w, d, ry, 1, 1.0, 0xffb860);
}
function millSwamp(gb, glow, smoke, rnd, x, y, z, ry) {
  const w = 16, d = 9;
  gb.box(x, y - 1, z, w, 6, d, P.brick, ry, 0, 0, 0.06);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < 4; i++) { // sawtooth roof
    const u = -w / 2 + 2 + i * 4;
    gb.wedge(x + u * c, y + 5, z - u * s, 4, 2.4, d, i % 2 ? P.iron : 0x5a5f66, ry);
  }
  windows(glow, x, y + 2.4, z, w, d, ry, 4, 1.2, 0xffd27a);
  chimney(gb, smoke, x + (w / 2 - 1) * c, y + 5, z - (w / 2 - 1) * s, 10, 1.1);
}
function houseJungle(gb, glow, rnd, x, y, z, ry) {
  // raised house with upswept "horn" roof
  const w = 8 + rnd() * 3, d = 5 + rnd() * 2, lift = 2.2;
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const c = Math.cos(ry), s = Math.sin(ry), lx = a * w * 0.4, lz = b * d * 0.4;
    gb.cyl(x + lx * c + lz * s, y - 1.5, z - lx * s + lz * c, 0.3, 0.35, lift + 1.5, P.teakDark, 4);
  }
  gb.box(x, y + lift, z, w, 3, d, 0x8a5a2b, ry, 0, 0, 0.1);
  gb.roof(x, y + lift + 3, z, w, 3.6, d + 1.8, 0x3b2a1c, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (const a of [-1, 1]) { // horns
    const lx = a * (w / 2 + 0.6);
    gb.cyl(x + lx * c, y + lift + 4.4, z - lx * s, 0, 0.7, 3.2, 0x3b2a1c, 4, ry, 0, -a * 0.9);
  }
  gb.box(x - (w / 2) * c, y + lift + 4.9, z + (w / 2) * s, 0.4, 0.4, 0.4, P.brass, ry);
  windows(glow, x, y + lift + 1.4, z, w, d, ry, 2, 1.0, 0xffb860);
}
function shedTundra(gb, glow, rnd, x, y, z, ry) {
  const w = 9 + rnd() * 4, d = 6;
  gb.box(x, y - 1, z, w, 4, d, rnd() < 0.5 ? 0x8b8f94 : 0x9a5a3e, ry, 0, 0, 0.08);
  gb.cyl(x - (w / 2) * Math.cos(ry), y + 3, z + (w / 2) * Math.sin(ry), d / 2, d / 2, w, 0x6f747a, 6, ry, 0, -Math.PI / 2);
  windows(glow, x, y + 1.4, z, w, d, ry, 2, 0.9, 0xffd27a);
}
function boilerTank(gb, x, y, z, ry, len = 10) {
  const c = Math.cos(ry), s = Math.sin(ry);
  gb.cyl(x - (len / 2) * c, y + 2.2, z + (len / 2) * s, 2.2, 2.2, len, P.rust, 8, ry, 0, -Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const u = -len / 2 + 1.5 + i * (len - 3) / 2;
    gb.torus(x + u * c, y + 2.2, z - u * s, 2.25, 0.18, P.brassDark, 0, ry + Math.PI / 2, 8);
  }
}
function polarHut(gb, glow, smoke, rnd, x, y, z, ry) {
  if (rnd() < 0.5) {
    gb.dome(x, y - 0.5, z, 4, 4, 0xf4f8fb, 8);
    gb.cyl(x + 1.5, y + 2.5, z, 0.35, 0.35, 3, P.copper, 5);
    glow.box(x - 0.7, y, z + 3.6, 1.4, 1.6, 0.4, 0xffd27a, ry);
    if (smoke && rnd() < 0.5) smoke.push(x + 1.5, y + 5.5, z, 0);
  } else { // red research cabin on stilts
    const w = 8, d = 5;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const c = Math.cos(ry), s = Math.sin(ry), lx = a * w * 0.4, lz = b * d * 0.4;
      gb.box(x + lx * c + lz * s - 0.2, y - 1, z - lx * s + lz * c - 0.2, 0.4, 2.5, 0.4, P.ironDark);
    }
    gb.box(x, y + 1.5, z, w, 3.2, d, 0xc0392b, ry, 0, 0, 0.05);
    gb.box(x, y + 4.7, z, w + 0.4, 0.4, d + 0.4, 0xeeeeee, ry);
    windows(glow, x, y + 2.8, z, w, d, ry, 3, 1.0, 0xfff0b0);
  }
}

// ---------------------------------------------------------------- landmarks
function landmark(biome, gb, glow, smoke, rnd, x, y, z, ry) {
  switch (biome) {
    case MED: { // House of Gears
      gb.box(x, y - 1, z, 22, 9, 16, P.coral, ry);
      gb.box(x, y + 8, z, 18, 7, 13, P.coral, ry);
      gb.box(x, y + 15, z, 23, 0.6, 17, P.teak, ry);
      for (let i = -3; i <= 3; i++) {
        const c = Math.cos(ry), s = Math.sin(ry);
        gb.cyl(x + i * 3 * c + 8.4 * s, y - 1, z - i * 3 * s + 8.4 * c, 0.3, 0.3, 16, P.white, 5);
      }
      windows(glow, x, y + 3, z, 22, 16, ry, 6, 1.6);
      windows(glow, x, y + 10, z, 18, 13, ry, 5, 1.6);
      gb.box(x, y + 15, z, 6, 10, 6, P.coral, ry);
      gb.gear(x, y + 21, z + 3.2, 2.4, P.brass, ry, Math.PI / 2);
      glow.cyl(x, y + 20.4, z + 3.1, 1.6, 1.6, 0.2, 0xfff2c0, 10, ry, Math.PI / 2);
      gb.dome(x, y + 25, z, 3.6, 4, P.verdigris, 10);
      gb.cyl(x, y + 29, z, 0.12, 0.12, 4, P.brass, 4);
      // minaret
      gb.cyl(x + 16, y - 1, z - 6, 1.4, 1.8, 26, P.coral, 8);
      gb.torus(x + 16, y + 20, z - 6, 2, 0.3, P.brass);
      gb.dome(x + 16, y + 25, z - 6, 1.6, 2.6, P.copper, 8);
      break;
    }
    case DESERT: { // Brass Fort
      const c = Math.cos(ry), s = Math.sin(ry);
      gb.box(x, y - 1, z, 26, 8, 26, P.sandstone, ry);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const lx = a * 13, lz = b * 13, tx = x + lx * c + lz * s, tz = z - lx * s + lz * c;
        gb.cyl(tx, y - 1, tz, 3.6, 4, 13, 0xe0bf86, 8);
        for (let k = 0; k < 6; k++) { const an = k / 6 * 6.28; gb.box(tx + Math.cos(an) * 3.4 - 0.5, y + 12, tz + Math.sin(an) * 3.4 - 0.5, 1, 1.2, 1, 0xd2ad72); }
        glow.box(tx - 0.5, y + 8, tz - 0.5, 1, 1.4, 1, 0xffb860);
      }
      gb.cyl(x, y + 7, z, 7, 7, 3, P.sandstone, 10);
      gb.dome(x, y + 10, z, 7.2, 8, P.copper, 10);
      gb.cyl(x, y + 18, z, 0.2, 0.2, 5, P.brass, 4);
      derrick(gb, glow, rnd, x + 24 * c, y, z - 24 * s);
      break;
    }
    case SWAMP: { // Great Jute Mill
      millSwamp(gb, glow, smoke, rnd, x, y, z, ry);
      const c = Math.cos(ry), s = Math.sin(ry);
      millSwamp(gb, glow, smoke, rnd, x - 11 * s, y, z - 11 * c, ry);
      chimney(gb, smoke, x + 6 * s, y, z + 6 * c, 22, 1.8);
      chimney(gb, smoke, x - 8 * c + 6 * s, y, z + 8 * s + 6 * c, 18, 1.5);
      gb.box(x + 12 * c, y - 1, z - 12 * s, 5, 18, 5, P.brick, ry);
      gb.gear(x + 12 * c, y + 14, z - 12 * s + 2.6, 2, P.brass, ry, Math.PI / 2);
      gb.roof(x + 12 * c, y + 17, z - 12 * s, 6, 4, 6, P.verdigris, ry);
      // ghat steps into the water
      for (let k = 0; k < 4; k++) gb.box(x - 18 * c, y - 1 - k * 0.8, z + 18 * s + k * 2, 14, 1, 3, 0xb8a58a, ry);
      break;
    }
    case JUNGLE: { // stepped temple + spice grinder
      for (let k = 0; k < 5; k++) {
        const w = 22 - k * 4;
        gb.box(x, y - 1 + k * 3.2, z, w, 3.2, w, k % 2 ? 0x8a8a6a : 0xa09a72, ry, 0, 0, 0.05);
      }
      gb.cyl(x, y + 15, z, 1.8, 3, 4, 0xa09a72, 8);
      gb.cone(x, y + 19, z, 1.8, 5, P.brass, 8);
      const c = Math.cos(ry), s = Math.sin(ry);
      // steam spice mill with waterwheel
      gb.box(x + 20 * c, y - 1, z - 20 * s, 9, 7, 7, P.teak, ry);
      gb.roof(x + 20 * c, y + 6, z - 20 * s, 10, 3, 8, P.copper, ry);
      gb.torus(x + 20 * c, y + 4, z - 20 * s + 4.6, 4, 0.4, P.brassDark, 0, ry);
      gb.gear(x + 20 * c, y + 4, z - 20 * s + 4.4, 1.8, P.brass, ry, Math.PI / 2);
      chimney(gb, smoke, x + 23 * c, y + 6, z - 23 * s, 7, 0.9, P.copper);
      glow.box(x - 0.8, y + 13.5, z - 0.8, 1.6, 1.6, 1.6, 0xffb040);
      break;
    }
    case TUNDRA: { // coal mine headframe + boilers
      const c = Math.cos(ry), s = Math.sin(ry);
      for (const a of [-1, 1]) {
        gb.box(x + a * 3 * s, y, z + a * 3 * c, 0.6, 20, 0.6, P.ironDark, ry, 0, a * 0.12);
        gb.box(x + a * 3 * s + 6 * c, y, z + a * 3 * c - 6 * s, 0.6, 21, 0.6, P.ironDark, ry, 0.3, 0);
      }
      gb.box(x - 3, y + 19, z - 3, 6, 0.6, 6, P.iron, ry);
      gb.torus(x, y + 21.5, z, 2.6, 0.3, P.rust, 0, ry + Math.PI / 2, 12);
      gb.box(x - 10 * c, y - 1, z + 10 * s, 10, 8, 8, P.brick, ry);
      gb.roof(x - 10 * c, y + 7, z + 10 * s, 11, 3, 9, P.iron, ry);
      chimney(gb, smoke, x - 14 * c, y + 7, z + 14 * s, 12, 1.2);
      boilerTank(gb, x + 8 * s, y, z + 8 * c, ry, 12);
      boilerTank(gb, x + 14 * s, y, z + 14 * c, ry, 10);
      for (let k = 0; k < 3; k++) gb.cone(x - 6 * s + k * 4 * c, y - 1, z - 6 * c - k * 4 * s, 3, 3.5, 0x1e1d1f, 6);
      glow.box(x - 10 * c - 0.6, y + 3, z + 10 * s + 4.05, 1.2, 1.6, 0.2, 0xffd27a, ry);
      break;
    }
    case POLAR: { // brass observatory + drilling rig
      gb.cyl(x, y - 1, z, 8, 8.5, 7, 0xe6ecef, 12);
      gb.dome(x, y + 6, z, 8.2, 8, P.brass, 12);
      gb.box(x - 1.2, y + 8, z - 1.2, 2.4, 6, 9, P.ironDark, ry, -0.4);
      gb.cyl(x, y + 11, z + 4, 1, 1.3, 10, P.copper, 8, ry, -0.9);
      windows(glow, x, y + 3, z, 12, 12, ry, 4, 1.2, 0xfff0b0);
      const c = Math.cos(ry), s = Math.sin(ry);
      const rx = x + 18 * c, rz = z - 18 * s;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gb.box(rx + a * 2.4, y, rz + b * 2.4, 0.4, 22, 0.4, P.iron, 0, b * 0.1, -a * 0.1);
      for (let k = 1; k < 6; k++) gb.box(rx - 2.4 + k * 0.2, y + k * 3.6, rz - 2.4 + k * 0.2, 4.8 - k * 0.4, 0.25, 4.8 - k * 0.4, P.brassDark);
      glow.box(rx - 0.4, y + 22, rz - 0.4, 0.8, 0.8, 0.8, 0xff5030);
      chimney(gb, smoke, rx + 4 * s, y, rz + 4 * c, 8, 0.8, P.copper);
      for (let k = 0; k < 10; k++) penguin(gb, rnd, x - 12 * s + (rnd() - 0.5) * 10, y, z - 12 * c + (rnd() - 0.5) * 10);
      break;
    }
  }
}

// ---------------------------------------------------------------- town planner
const _plans = new Map();
/** deterministic town layout: building plots, 6 owned-building slots, landmark spot */
export function planTown(city, H) {
  if (_plans.has(city.id)) return _plans.get(city.id);
  const [dx, dz] = city.dir;
  const fx = -dx, fz = -dz; // inland
  const rx = -fz, rz = fx;  // along the coast
  const ox = city.coast[0] + fx * 6, oz = city.coast[1] + fz * 6;
  const ry = Math.atan2(-rz, rx);
  const at = (u, v) => [ox + rx * u + fx * v, oz + rz * u + fz * v];
  const ground = (x, z, r) => Math.min(H(x, z), H(x + r, z), H(x - r, z), H(x, z + r), H(x, z - r));
  const rnd = rng(1000 + city.id * 77);
  const slots = [], plots = [];
  let landmark = null;
  // slots: front row both sides of the pier
  const slotCands = [];
  for (let v = 4; v <= 40; v += 6) for (const u of [-16, 16, -30, 30, -44, 44]) slotCands.push([u, v]);
  slotCands.sort((a, b) => (Math.abs(a[0]) + a[1]) - (Math.abs(b[0]) + b[1]));
  for (const [u, v] of slotCands) {
    if (slots.length >= 6) break;
    const [x, z] = at(u, v);
    const g = ground(x, z, 5);
    if (g > 0.6 && g < city.peak * 0.8 && !slots.some((s) => Math.hypot(s.x - x, s.z - z) < 13)) slots.push({ x, z, y: g - 0.2 });
  }
  // landmark
  for (const v of [46, 38, 56, 30, 64]) {
    const [x, z] = at(0, v);
    const g = ground(x, z, 9);
    if (g > 0.8) { landmark = { x, z, y: g - 0.3 }; break; }
  }
  // houses
  for (let v = 8; v <= 90; v += 12) {
    for (let u = -70; u <= 70; u += 12) {
      const [x0, z0] = at(u + (rnd() - 0.5) * 5, v + (rnd() - 0.5) * 5);
      if (Math.abs(u) < 8 && v < 30) continue; // main street to the pier
      if (landmark && Math.hypot(x0 - landmark.x, z0 - landmark.z) < 22) continue;
      if (slots.some((s) => Math.hypot(s.x - x0, s.z - z0) < 10)) continue;
      const g = ground(x0, z0, 4);
      const spread = 1 - (Math.abs(u) / 80) * (v / 100);
      if (g > 0.5 && g < Math.max(city.peak * 0.85, 6) && rnd() < 0.85 * spread) plots.push({ x: x0, z: z0, y: g - 0.2, r: rnd() });
    }
  }
  const plan = { slots, plots, landmark, ry, at, ox, oz, fx, fz, rx, rz };
  _plans.set(city.id, plan);
  return plan;
}

/** the static town (pier, houses, landmark). smoke = flat array of emitters [x,y,z,kind,...] */
export function buildTown(city, H, gb, glow, smoke) {
  const plan = planTown(city, H);
  const b = city.biome;
  const rnd = rng(5000 + city.id * 31);
  const { ry } = plan;
  // ---- pier from coast to dock
  const [cx, cz] = city.coast, [kx, kz] = city.dock;
  const len = Math.hypot(kx - cx, kz - cz) + 6;
  const ang = Math.atan2(-(kz - cz), kx - cx);
  const mx = (cx + kx) / 2, mz = (cz + kz) / 2;
  gb.box(mx, 1.0, mz, len, 0.6, 6, b === POLAR ? 0x8a8f94 : P.teak, ang);
  for (let t = 0; t <= len; t += 6) {
    const px = cx + (kx - cx) * (t / len), pz = cz + (kz - cz) * (t / len);
    for (const side of [-2.6, 2.6]) gb.cyl(px + Math.sin(ang) * side, -3, pz + Math.cos(ang) * side, 0.3, 0.35, 4.4, P.teakDark, 4);
  }
  lamp(gb, glow, kx + Math.sin(ang) * 2.6, 1.6, kz + Math.cos(ang) * 2.6, 5);
  lamp(gb, glow, kx - Math.sin(ang) * 2.6, 1.6, kz - Math.cos(ang) * 2.6, 5);
  crane(gb, glow, cx + (kx - cx) * 0.6 + Math.sin(ang) * 2.2, 1.6, cz + (kz - cz) * 0.6 + Math.cos(ang) * 2.2, ang + Math.PI / 2);
  crates(gb, rnd, cx + (kx - cx) * 0.3, 1.6, cz + (kz - cz) * 0.3, 3);
  // ---- houses
  for (const p of plan.plots) {
    const r2 = rnd();
    const pry = ry + (rnd() - 0.5) * 0.3;
    switch (b) {
      case MED: houseMed(gb, glow, rnd, p.x, p.y, p.z, pry); break;
      case DESERT: houseDesert(gb, glow, rnd, p.x, p.y, p.z, pry); break;
      case SWAMP: if (r2 < 0.2) millSwamp(gb, glow, smoke, rnd, p.x, p.y, p.z, pry); else stiltHut(gb, glow, rnd, p.x, p.y, p.z, pry); break;
      case JUNGLE: if (r2 < 0.25) stiltHut(gb, glow, rnd, p.x, p.y, p.z, pry, 0x6b4a2a); else houseJungle(gb, glow, rnd, p.x, p.y, p.z, pry); break;
      case TUNDRA: if (r2 < 0.2) boilerTank(gb, p.x, p.y, p.z, pry, 8); else shedTundra(gb, glow, rnd, p.x, p.y, p.z, pry); break;
      case POLAR: polarHut(gb, glow, smoke, rnd, p.x, p.y, p.z, pry); break;
    }
    if (r2 > 0.9) chimney(gb, smoke, p.x + 2, p.y, p.z + 2, 9 + rnd() * 6, 0.8);
    else if (r2 > 0.82) lamp(gb, glow, p.x + 5, p.y, p.z + 5, 5);
    else if (r2 > 0.78 && b !== POLAR) waterTower(gb, p.x + 6, p.y, p.z - 4, 0.8);
  }
  if (plan.landmark) landmark(b, gb, glow, smoke, rnd, plan.landmark.x, plan.landmark.y, plan.landmark.z, ry);
}

/** player-owned buildings (rebuilt on purchase). owned = array of 0/1 per building type */
export function buildOwned(city, H, owned, gb, glow, smoke) {
  const plan = planTown(city, H);
  const { ry } = plan;
  const c = Math.cos(ry), s = Math.sin(ry);
  owned.forEach((has, t) => {
    if (!has) return;
    const slot = plan.slots[t];
    if (!slot) return;
    const { x, y, z } = slot;
    const banner = (hx, hy, hz) => flag(gb, hx, hy, hz, 0xc0392b, 10);
    switch (t) {
      case 0: // Dry dock: slipway + gantry
        gb.box(x, y - 1, z, 12, 1.2, 8, 0x7a7a7a, ry);
        for (const a of [-1, 1]) gb.box(x + a * 5 * c - 0.3, y, z - a * 5 * s - 0.3, 0.6, 9, 0.6, P.ironDark);
        gb.box(x, y + 9, z, 11, 0.8, 1, P.brass, ry);
        gb.wedge(x - 3 * c, y + 0.2, z + 3 * s, 6, 2, 3, P.teak, ry);
        gb.gear(x, y + 6, z, 1.6, P.brass, ry, Math.PI / 2);
        banner(x + 6 * c, y, z - 6 * s);
        break;
      case 1: // Counting house: columned bank with copper dome
        gb.box(x, y - 1, z, 10, 7, 8, 0xe9e0c8, ry);
        for (let i = -2; i <= 2; i++) gb.cyl(x + i * 2.2 * c + 4.6 * s, y - 1, z - i * 2.2 * s + 4.6 * c, 0.35, 0.4, 7, P.white, 6);
        gb.roof(x, y + 6, z, 10.6, 2.4, 9.4, 0xd8cfb8, ry);
        gb.dome(x, y + 7, z, 2.4, 2.6, P.verdigris, 8);
        gb.box(x - 1, y + 9.4, z - 1, 2, 2, 0.2, P.brass, ry); // giant coin sign
        windows(glow, x, y + 2.5, z, 10, 8, ry, 3, 1.4, 0xfff0b0);
        banner(x - 6 * c, y, z + 6 * s);
        break;
      default: { // production factory
        const tint = [0, 0, 0x8b5e83, 0x7a4a26, 0x6f7a7f, 0xb8693a][t];
        gb.box(x, y - 1, z, 11, 7, 8, tint, ry);
        gb.roof(x, y + 6, z, 11.6, 3, 8.8, P.iron, ry);
        gb.gear(x + 5.6 * s, y + 4, z + 5.6 * c - 1.2, 1.8, P.brass, ry, Math.PI / 2);
        chimney(gb, smoke, x + 3.5 * c, y + 6, z - 3.5 * s, 9, 0.9, t === 5 ? P.copper : P.brick);
        windows(glow, x, y + 2.5, z, 11, 8, ry, 3, 1.3);
        banner(x - 6 * c, y, z + 6 * s);
      }
    }
  });
}
