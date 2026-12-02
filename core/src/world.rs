//! Deterministic world generation: height grid, biome grid, islands, ports.
//! Everything lives in fixed-size statics (zeroed => .bss, so the .wasm stays tiny).

use crate::data::*;
use crate::rng::Rng;

pub const GRID: usize = 321; // grid points per side
pub const N: usize = GRID * GRID;
pub const CELL: f32 = 10.0; // world units between grid points
pub const HALF: f32 = 1600.0; // world spans [-HALF, HALF]
pub const DEEP: f32 = -12.0;
pub const LIMIT: f32 = 1540.0; // sailable area

static mut HEIGHTS: [f32; N] = [0.0; N];
static mut BIOMES: [u8; N] = [0; N];

pub fn heights() -> &'static mut [f32; N] {
    unsafe { &mut *core::ptr::addr_of_mut!(HEIGHTS) }
}
pub fn biomes() -> &'static mut [u8; N] {
    unsafe { &mut *core::ptr::addr_of_mut!(BIOMES) }
}

// ---- noise ----------------------------------------------------------------
#[inline]
fn hash(x: i32, y: i32, seed: u32) -> f32 {
    let mut h = (x as u32).wrapping_mul(374_761_393)
        ^ (y as u32).wrapping_mul(668_265_263)
        ^ seed.wrapping_mul(2_246_822_519);
    h = (h ^ (h >> 13)).wrapping_mul(1_274_126_177);
    h ^= h >> 16;
    (h & 0x00ff_ffff) as f32 / 16_777_215.0
}

pub fn vnoise(x: f32, y: f32, seed: u32) -> f32 {
    let xi = x.floor();
    let yi = y.floor();
    let (xf, yf) = (x - xi, y - yi);
    let (ix, iy) = (xi as i32, yi as i32);
    let u = xf * xf * (3.0 - 2.0 * xf);
    let v = yf * yf * (3.0 - 2.0 * yf);
    let a = hash(ix, iy, seed);
    let b = hash(ix + 1, iy, seed);
    let c = hash(ix, iy + 1, seed);
    let d = hash(ix + 1, iy + 1, seed);
    a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

pub fn fbm(x: f32, y: f32, seed: u32) -> f32 {
    (vnoise(x, y, seed) * 0.57 + vnoise(x * 2.03, y * 2.03, seed + 1) * 0.29 + vnoise(x * 4.1, y * 4.1, seed + 2) * 0.14)
        .clamp(0.0, 1.0)
}

#[inline]
fn smooth(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

// ---- biomes ---------------------------------------------------------------
pub fn biome_at(x: f32, z: f32) -> u8 {
    let wx = x + (fbm(x * 0.0022, z * 0.0022, 91) - 0.5) * 360.0;
    let wz = z + (fbm(x * 0.0022, z * 0.0022, 92) - 0.5) * 360.0;
    let mut best = f32::MAX;
    let mut b = OPEN;
    for &(sx, sz, sb) in BIOME_SEEDS.iter() {
        let d = (wx - sx) * (wx - sx) + (wz - sz) * (wz - sz);
        if d < best {
            best = d;
            b = sb;
        }
    }
    b
}

// ---- islands --------------------------------------------------------------
#[derive(Clone, Copy)]
pub struct Island {
    pub x: f32,
    pub z: f32,
    pub r: f32,
    pub peak: f32,
    pub biome: u8,
    pub seed: u32,
}
impl Island {
    const fn zero() -> Self {
        Island { x: 0.0, z: 0.0, r: 0.0, peak: 0.0, biome: 0, seed: 0 }
    }
}
pub const MAX_ISLANDS: usize = 220;
static mut ISLANDS: [Island; MAX_ISLANDS] = [Island::zero(); MAX_ISLANDS];
static mut N_ISLANDS: usize = 0;

fn islands() -> &'static mut [Island; MAX_ISLANDS] {
    unsafe { &mut *core::ptr::addr_of_mut!(ISLANDS) }
}

fn island_height(is: &Island, x: f32, z: f32) -> f32 {
    let dx = x - is.x;
    let dz = z - is.z;
    let lim = is.r * 1.3;
    if dx.abs() > lim || dz.abs() > lim {
        return DEEP;
    }
    let d = (dx * dx + dz * dz).sqrt();
    let warp = 0.72 + 0.56 * fbm(x * 0.011, z * 0.011, is.seed);
    let t = 1.0 - d / (is.r * warp);
    if t <= 0.0 {
        return DEEP;
    }
    let s = match is.biome {
        POLAR => smooth(t * 2.4),         // ice cliffs
        SWAMP => smooth(t * 1.7),         // flat mud banks
        DESERT => smooth(t).powf(0.8),    // rolling dunes
        TUNDRA => smooth(t * 1.4),
        _ => smooth(t),
    };
    DEEP + (is.peak - DEEP) * s
}

fn roughness(b: u8) -> f32 {
    match b {
        POLAR => 3.0,
        TUNDRA => 6.0,
        MED => 4.0,
        DESERT => 2.5,
        JUNGLE => 8.0,
        SWAMP => 0.8,
        _ => 4.0,
    }
}

/// Bilinear height sample in world units.
pub fn height_at(x: f32, z: f32) -> f32 {
    let fx = ((x + HALF) / CELL).clamp(0.0, (GRID - 1) as f32 - 0.001);
    let fz = ((z + HALF) / CELL).clamp(0.0, (GRID - 1) as f32 - 0.001);
    let ix = fx as usize;
    let iz = fz as usize;
    let tx = fx - ix as f32;
    let tz = fz - iz as f32;
    let h = heights();
    let i = iz * GRID + ix;
    let a = h[i];
    let b = h[i + 1];
    let c = h[i + GRID];
    let d = h[i + GRID + 1];
    let ab = a + (b - a) * tx;
    let cd = c + (d - c) * tx;
    ab + (cd - ab) * tz
}

#[derive(Clone, Copy)]
pub struct Port {
    pub dock: (f32, f32),
    pub coast: (f32, f32),
    pub center: (f32, f32),
    pub r: f32,
    pub biome: u8,
    pub dir: (f32, f32),
}
impl Port {
    pub const fn zero() -> Self {
        Port { dock: (0.0, 0.0), coast: (0.0, 0.0), center: (0.0, 0.0), r: 0.0, biome: 0, dir: (1.0, 0.0) }
    }
}

/// Builds the whole world. Returns port geometry for each city.
pub fn generate(ports: &mut [Port; N_CITIES]) {
    let mut rng = Rng::new(0x5EA_D0C5);
    let isl = islands();
    let mut n = 0usize;

    // City islands first.
    for (i, &(x, z, r, peak, _a, b)) in CITY_ISLANDS.iter().enumerate() {
        isl[n] = Island { x, z, r, peak, biome: b, seed: 100 + i as u32 };
        n += 1;
    }

    // Extra islets per biome seed region.
    for (si, &(sx, sz, b)) in BIOME_SEEDS.iter().enumerate() {
        let count = match b {
            SWAMP => 22,
            JUNGLE => 9,
            POLAR => 10,
            TUNDRA => 7,
            MED => 7,
            DESERT => 6,
            _ => 3,
        };
        for k in 0..count {
            for _try in 0..30 {
                let ang = rng.range(0.0, core::f32::consts::TAU);
                let rad = rng.range(0.0, 430.0);
                let x = sx + ang.cos() * rad;
                let z = sz + ang.sin() * rad;
                if x.abs() > 1450.0 || z.abs() > 1450.0 {
                    continue;
                }
                if biome_at(x, z) != b {
                    continue;
                }
                let (r, peak) = match b {
                    SWAMP => (rng.range(25.0, 60.0), rng.range(2.0, 4.0)),
                    JUNGLE => (rng.range(45.0, 100.0), rng.range(18.0, 42.0)),
                    POLAR => {
                        if k % 2 == 0 {
                            (rng.range(15.0, 28.0), rng.range(8.0, 14.0)) // icebergs
                        } else {
                            (rng.range(50.0, 120.0), rng.range(18.0, 40.0))
                        }
                    }
                    TUNDRA => (rng.range(40.0, 100.0), rng.range(12.0, 30.0)),
                    MED => (rng.range(30.0, 80.0), rng.range(10.0, 22.0)),
                    DESERT => (rng.range(40.0, 110.0), rng.range(6.0, 14.0)),
                    _ => (rng.range(30.0, 60.0), rng.range(8.0, 14.0)),
                };
                // keep harbours clear
                let mut ok = true;
                for &(cx, cz, cr, _, _, _) in CITY_ISLANDS.iter() {
                    let d = ((x - cx) * (x - cx) + (z - cz) * (z - cz)).sqrt();
                    if d < cr + r + 150.0 {
                        ok = false;
                        break;
                    }
                }
                if !ok || n >= MAX_ISLANDS {
                    continue;
                }
                isl[n] = Island { x, z, r, peak, biome: b, seed: 1000 + (si * 50 + k) as u32 };
                n += 1;
                break;
            }
        }
    }
    unsafe { N_ISLANDS = n };

    // Rasterise heights + biomes.
    let hs = heights();
    let bs = biomes();
    for gz in 0..GRID {
        for gx in 0..GRID {
            let x = gx as f32 * CELL - HALF;
            let z = gz as f32 * CELL - HALF;
            let mut h = DEEP + (fbm(x * 0.004, z * 0.004, 7) - 0.5) * 4.0;
            let mut hb = 255u8;
            for is in isl.iter().take(n) {
                let hi = island_height(is, x, z);
                if hi > h {
                    h = hi;
                    hb = is.biome;
                }
            }
            // southern ice wall (Antarctic shelf) closes the map.
            let wall = 1440.0 + (fbm(x * 0.006, 3.0, 55) - 0.5) * 120.0;
            if z > wall {
                let t = (z - wall) / 120.0;
                let hi = DEEP + (30.0 - DEEP) * smooth(t * 1.5);
                if hi > h {
                    h = hi;
                    hb = POLAR;
                }
            }
            let b = if hb != 255 && h > -2.0 { hb } else { biome_at(x, z) };
            if h > 0.0 {
                let r = roughness(b);
                h += (fbm(x * 0.03, z * 0.03, 11) - 0.5) * r * (h.min(4.0) / 4.0);
                if b == DESERT {
                    h += (x * 0.06 + (z * 0.02).sin() * 3.0).sin() * 0.8;
                }
            }
            hs[gz * GRID + gx] = h;
            bs[gz * GRID + gx] = b;
        }
    }

    // Ports: march from island centre along dock direction.
    for (i, &(x, z, r, _p, a, b)) in CITY_ISLANDS.iter().enumerate() {
        let (dx, dz) = (a.cos(), a.sin());
        let mut coast = (x, z);
        let mut dock = (x + dx * r, z + dz * r);
        let mut found_coast = false;
        let mut t = 0.0;
        while t < 700.0 {
            let px = x + dx * t;
            let pz = z + dz * t;
            let h = height_at(px, pz);
            if !found_coast && h < 0.0 {
                coast = (px - dx * 2.0, pz - dz * 2.0);
                found_coast = true;
            }
            if found_coast && h < -5.0 {
                dock = (px + dx * 10.0, pz + dz * 10.0);
                break;
            }
            t += 2.0;
        }
        ports[i] = Port { dock, coast, center: (x, z), r, biome: b, dir: (dx, dz) };
    }
}

/// Random water position inside biome `b` (rejection sampling).
pub fn random_water(rng: &mut Rng, b: u8, hmin: f32, hmax: f32, avoid: &[(f32, f32)], avoid_r: f32) -> (f32, f32) {
    let mut fallback = (0.0, 0.0);
    for t in 0..400 {
        // pick a seed of this biome
        let mut idx = (rng.next() as usize) % BIOME_SEEDS.len();
        let mut guard = 0;
        while BIOME_SEEDS[idx].2 != b && guard < 40 {
            idx = (idx + 1) % BIOME_SEEDS.len();
            guard += 1;
        }
        let (sx, sz, _) = BIOME_SEEDS[idx];
        let ang = rng.range(0.0, core::f32::consts::TAU);
        let rad = rng.range(0.0, 480.0);
        let x = (sx + ang.cos() * rad).clamp(-LIMIT + 40.0, LIMIT - 40.0);
        let z = (sz + ang.sin() * rad).clamp(-LIMIT + 40.0, LIMIT - 40.0);
        let h = height_at(x, z);
        if h < hmin || h > hmax {
            continue;
        }
        if t < 300 && biome_at(x, z) != b {
            continue;
        }
        fallback = (x, z);
        let mut ok = true;
        for &(ax, az) in avoid {
            if (ax - x) * (ax - x) + (az - z) * (az - z) < avoid_r * avoid_r {
                ok = false;
                break;
            }
        }
        if ok {
            return (x, z);
        }
    }
    fallback
}
