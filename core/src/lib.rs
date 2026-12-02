//! Brass & Bait — simulation core.
//!
//! Compiled to `wasm32-unknown-unknown` with NO dependencies and NO allocations.
//! All state lives in fixed statics; JavaScript reads them zero-copy through
//! typed-array views over `memory.buffer` (pointers returned by `*_ptr()`).

#![allow(clippy::missing_safety_doc)]

pub mod data;
pub mod rng;
pub mod world;

use data::*;
use rng::Rng;
use world::*;

pub const MAX_SPOTS: usize = 72;
pub const SPOT_STRIDE: usize = 8;
pub const CITY_STRIDE: usize = 12;
pub const STATE_LEN: usize = 48;
pub const MAX_EVENTS: usize = 48;
pub const DAY_LEN: f32 = 300.0;
pub const FISH_RADIUS: f32 = 18.0;
pub const DOCK_RADIUS: f32 = 36.0;
const SAVE_MAGIC: u32 = 0x4252_4153; // "BRAS"
const SAVE_VERSION: u32 = 1;

// ---------------------------------------------------------------------------
#[derive(Clone, Copy)]
struct Spot {
    x: f32,
    z: f32,
    kind: u8,
    biome: u8,
    when: u8,
    stock: u8,
    respawn: f32,
    alive: bool,
}
impl Spot {
    const fn zero() -> Self {
        Spot { x: 0.0, z: 0.0, kind: 0, biome: 0, when: 0, stock: 0, respawn: 0.0, alive: false }
    }
}

struct Game {
    rng: Rng,
    money: f64,
    bx: f32,
    bz: f32,
    heading: f32,
    speed: f32,
    hull: f32,
    upg: [u8; N_UPG],
    cargo_goods: [f32; N_GOODS],
    cargo_fish: [[f32; N_BIOMES]; N_SPECIES],
    time: f32,
    day: u32,
    clock: f32,
    spots: [Spot; MAX_SPOTS],
    n_spots: usize,
    prices: [[f32; N_GOODS]; N_CITIES],
    factor: [[f32; N_GOODS]; N_CITIES],
    stock: [[f32; N_GOODS]; N_CITIES],
    fish_sat: [[f32; N_SPECIES]; N_CITIES],
    owned: [[u8; N_BLD]; N_CITIES],
    warehouse: [[f32; N_GOODS]; N_CITIES],
    wtype: [u8; N_BIOMES],
    wint: [f32; N_BIOMES],
    wtimer: [f32; N_BIOMES],
    pending: i32,
    pending_spot: i32,
    pending_tons: f32,
    pending_biome: u8,
    last_city: usize,
    bump_cool: f32,
    melt_t: f32,
    was_night: bool,
    edge_cool: f32,
    income_acc: f32,
    ports: [Port; N_CITIES],
    reward: (f32, f32, f32), // kind (0 coins,1 goods), idx, amount
    last_catch: (f32, f32),
}

impl Game {
    const fn new() -> Self {
        Game {
            rng: Rng::new(1),
            money: 250.0,
            bx: 0.0,
            bz: 0.0,
            heading: 0.0,
            speed: 0.0,
            hull: 100.0,
            upg: [0; N_UPG],
            cargo_goods: [0.0; N_GOODS],
            cargo_fish: [[0.0; N_BIOMES]; N_SPECIES],
            time: DAY_LEN * 0.3,
            day: 1,
            clock: 0.0,
            spots: [Spot::zero(); MAX_SPOTS],
            n_spots: 0,
            prices: [[0.0; N_GOODS]; N_CITIES],
            factor: [[1.0; N_GOODS]; N_CITIES],
            stock: [[0.0; N_GOODS]; N_CITIES],
            fish_sat: [[0.0; N_SPECIES]; N_CITIES],
            owned: [[0; N_BLD]; N_CITIES],
            warehouse: [[0.0; N_GOODS]; N_CITIES],
            wtype: [0; N_BIOMES],
            wint: [0.0; N_BIOMES],
            wtimer: [0.0; N_BIOMES],
            pending: -1,
            pending_spot: -1,
            pending_tons: 0.0,
            pending_biome: 0,
            last_city: 0,
            bump_cool: 0.0,
            melt_t: 0.0,
            was_night: false,
            edge_cool: 0.0,
            income_acc: 0.0,
            ports: [Port::zero(); N_CITIES],
            reward: (0.0, 0.0, 0.0),
            last_catch: (-1.0, 0.0),
        }
    }
}

static mut GAME: Game = Game::new();
static mut STATE: [f32; STATE_LEN] = [0.0; STATE_LEN];
static mut SPOTS_OUT: [f32; MAX_SPOTS * SPOT_STRIDE] = [0.0; MAX_SPOTS * SPOT_STRIDE];
static mut CITIES_OUT: [f32; N_CITIES * CITY_STRIDE] = [0.0; N_CITIES * CITY_STRIDE];
static mut WEATHER_OUT: [f32; N_BIOMES * 3] = [0.0; N_BIOMES * 3];
static mut EVENTS: [f32; MAX_EVENTS * 3] = [0.0; MAX_EVENTS * 3];
static mut N_EVENTS: usize = 0;
static mut SAVE_BUF: [u8; 16384] = [0; 16384];

#[inline]
fn g() -> &'static mut Game {
    unsafe { &mut *core::ptr::addr_of_mut!(GAME) }
}
#[inline]
fn state() -> &'static mut [f32; STATE_LEN] {
    unsafe { &mut *core::ptr::addr_of_mut!(STATE) }
}
fn push_event(code: f32, a: f32, b: f32) {
    unsafe {
        let n = N_EVENTS;
        if n >= MAX_EVENTS {
            return;
        }
        let ev = &mut *core::ptr::addr_of_mut!(EVENTS);
        ev[n * 3] = code;
        ev[n * 3 + 1] = a;
        ev[n * 3 + 2] = b;
        N_EVENTS = n + 1;
    }
}

#[inline]
fn dist(a: (f32, f32), b: (f32, f32)) -> f32 {
    ((a.0 - b.0) * (a.0 - b.0) + (a.1 - b.1) * (a.1 - b.1)).sqrt()
}
fn is_night(time: f32) -> bool {
    let t = time / DAY_LEN;
    !(0.23..=0.77).contains(&t)
}
fn wrap_angle(a: f32) -> f32 {
    let tau = core::f32::consts::TAU;
    let mut a = a % tau;
    if a > core::f32::consts::PI {
        a -= tau;
    }
    if a < -core::f32::consts::PI {
        a += tau;
    }
    a
}

// ---------------------------------------------------------------------------
// Cargo helpers
fn cargo_used(gm: &Game) -> f32 {
    let mut t = 0.0;
    for i in 0..N_GOODS {
        t += gm.cargo_goods[i] * GOOD_WEIGHT[i];
    }
    for s in gm.cargo_fish.iter() {
        for v in s.iter() {
            t += *v;
        }
    }
    t
}
fn cargo_cap(gm: &Game) -> f32 {
    HOLD_CAP[gm.upg[1] as usize]
}
fn free_space(gm: &Game) -> f32 {
    (cargo_cap(gm) - cargo_used(gm)).max(0.0)
}

/// Multiplier for fish caught in biome `b` and sold at city `c`:
/// cheap at home, pricier the farther you haul it.
fn fish_dist_mult(gm: &Game, b: usize, c: usize) -> f32 {
    let d = dist(BIOME_CENTER[b], gm.ports[c].center);
    (0.55 + d / 1100.0).clamp(0.55, 2.4)
}

fn event_mod(gm: &Game, c: usize, good: usize) -> f32 {
    let b = gm.ports[c].biome as usize;
    let w = gm.wtype[b];
    let i = gm.wint[b];
    let mut m = 1.0;
    match (w, good) {
        (W_GEARS, 7) => m *= 1.0 - 0.35 * i,
        (W_HEAT, 6) => m *= 1.0 + 0.9 * i,
        (W_DUCKS, 9) => m *= 1.0 - 0.5 * i,
        (W_BLIZZARD, 5) => m *= 1.0 + 0.5 * i,
        (W_SMOG, 1) => m *= 1.0 - 0.2 * i,
        _ => {}
    }
    if good == 4 && gm.wtype[OPEN as usize] == W_TEA {
        m *= 1.0 - 0.4 * gm.wint[OPEN as usize];
    }
    m
}

fn target_price(gm: &Game, c: usize, good: usize) -> f32 {
    GOOD_BASE[good] * gm.factor[c][good] * event_mod(gm, c, good)
}

fn docked(gm: &Game) -> i32 {
    if gm.speed.abs() > 6.0 {
        return -1;
    }
    for (i, p) in gm.ports.iter().enumerate() {
        if dist((gm.bx, gm.bz), p.dock) < DOCK_RADIUS {
            return i as i32;
        }
    }
    -1
}

// ---------------------------------------------------------------------------
// Spots
fn place_spot(gm: &mut Game, i: usize) {
    let s = gm.spots[i];
    let (hmin, hmax) = match s.kind {
        2 => (-8.0, -2.5), // crabs like the shallows
        _ => (-30.0, -6.0),
    };
    let mut avoid = [(0.0f32, 0.0f32); MAX_SPOTS + N_CITIES];
    let mut n = 0;
    for j in 0..gm.n_spots {
        if j != i && gm.spots[j].alive {
            avoid[n] = (gm.spots[j].x, gm.spots[j].z);
            n += 1;
        }
    }
    for p in gm.ports.iter() {
        avoid[n] = p.dock;
        n += 1;
    }
    let mut rng = gm.rng;
    let (x, z) = random_water(&mut rng, s.biome, hmin, hmax, &avoid[..n], 70.0);
    gm.rng = rng;
    let sp = &mut gm.spots[i];
    sp.x = x;
    sp.z = z;
    sp.alive = true;
    sp.when = match sp.kind {
        0 => {
            let r = gm.rng.f();
            if r < 0.4 {
                0
            } else if r < 0.7 {
                1
            } else {
                2
            }
        }
        1 | 5 => 2,
        2 | 4 => 1,
        _ => 0,
    };
    sp.stock = match sp.kind {
        0 => 3 + (gm.rng.next() % 4) as u8,
        6 => 1,
        _ => 1 + (gm.rng.next() % 2) as u8,
    };
}

fn spot_active(s: &Spot, night: bool) -> bool {
    s.alive && (s.when == 0 || (s.when == 1 && !night) || (s.when == 2 && night))
}

fn vis_range(gm: &Game) -> f32 {
    let pb = biome_at(gm.bx, gm.bz) as usize;
    let vm = 1.0 + (WEATHER_FX[gm.wtype[pb] as usize].3 - 1.0) * gm.wint[pb];
    let base = if is_night(gm.time) { LANTERN_R[gm.upg[3] as usize] * 2.4 + 30.0 } else { 420.0 };
    base * vm
}

// ---------------------------------------------------------------------------
// Exports: lifecycle
#[no_mangle]
pub extern "C" fn init(seed: u32) {
    let gm = g();
    *gm = Game::new();
    gm.rng = Rng::new(seed);
    generate(&mut gm.ports);

    // distance-based price factors
    for c in 0..N_CITIES {
        for good in 0..N_GOODS {
            let p = GOOD_PRODUCER[good];
            let f = if p == c {
                0.55
            } else {
                let d = dist(gm.ports[c].center, gm.ports[p].center);
                let quirk = 0.9 + 0.2 * (((c * 31 + good * 17) % 11) as f32 / 10.0);
                ((0.8 + d / 1100.0) * quirk).min(2.7)
            };
            gm.factor[c][good] = f;
            gm.prices[c][good] = GOOD_BASE[good] * f;
            gm.stock[c][good] = if p == c { 16.0 } else { 0.0 };
        }
    }

    // spots
    let mut n = 0;
    for b in 0..N_BIOMES {
        for (kind, &count) in SPOT_LAYOUT[b].iter().enumerate() {
            for _ in 0..count {
                if n >= MAX_SPOTS {
                    break;
                }
                gm.spots[n] = Spot { kind: kind as u8, biome: b as u8, ..Spot::zero() };
                gm.n_spots = n + 1;
                place_spot(gm, n);
                n += 1;
            }
        }
    }

    // weather timers (start port stays sunny for a while)
    for b in 0..N_BIOMES {
        gm.wtimer[b] = gm.rng.range(25.0, 90.0);
    }
    gm.wtimer[MED as usize] = 150.0;

    // boat at the start port
    let p = gm.ports[0];
    gm.bx = p.dock.0 + p.dir.0 * 25.0;
    gm.bz = p.dock.1 + p.dir.1 * 25.0;
    gm.heading = p.dir.1.atan2(p.dir.0);
    gm.hull = HULL_HP[0];
    gm.was_night = is_night(gm.time);

    // static city table for JS
    let co = unsafe { &mut *core::ptr::addr_of_mut!(CITIES_OUT) };
    for (i, p) in gm.ports.iter().enumerate() {
        let o = i * CITY_STRIDE;
        co[o] = p.dock.0;
        co[o + 1] = p.dock.1;
        co[o + 2] = p.coast.0;
        co[o + 3] = p.coast.1;
        co[o + 4] = p.center.0;
        co[o + 5] = p.center.1;
        co[o + 6] = p.r;
        co[o + 7] = p.biome as f32;
        co[o + 8] = p.dir.0;
        co[o + 9] = p.dir.1;
        co[o + 10] = CITY_ISLANDS[i].3;
    }
    write_outputs(0.0);
}

#[no_mangle]
pub extern "C" fn tick(dt: f32, throttle: f32, turn: f32) {
    let dt = dt.clamp(0.0, 0.1);
    let gm = g();
    gm.clock += dt;

    // --- time of day
    gm.time += dt;
    if gm.time >= DAY_LEN {
        gm.time -= DAY_LEN;
        gm.day += 1;
        push_event(EV_NEW_DAY, gm.day as f32, gm.income_acc);
        gm.income_acc = 0.0;
    }
    let night = is_night(gm.time);
    if night != gm.was_night {
        push_event(if night { EV_NIGHT } else { EV_DAWN }, 0.0, 0.0);
        gm.was_night = night;
    }

    // --- weather per biome
    for b in 0..N_BIOMES {
        gm.wtimer[b] -= dt;
        if gm.wtype[b] != 0 {
            if gm.wtimer[b] > 6.0 {
                gm.wint[b] = (gm.wint[b] + dt * 0.25).min(1.0);
            } else {
                gm.wint[b] = (gm.wint[b] - dt / 6.0).max(0.0);
            }
            if gm.wtimer[b] <= 0.0 {
                push_event(EV_WEATHER_END, b as f32, gm.wtype[b] as f32);
                gm.wtype[b] = 0;
                gm.wint[b] = 0.0;
                gm.wtimer[b] = gm.rng.range(50.0, 120.0);
            }
        } else if gm.wtimer[b] <= 0.0 {
            if gm.rng.chance(0.6) {
                let opts = BIOME_DISASTERS[b];
                let w = opts[(gm.rng.next() % 3) as usize];
                gm.wtype[b] = w;
                gm.wint[b] = 0.0;
                gm.wtimer[b] = gm.rng.range(45.0, 95.0);
                push_event(EV_WEATHER_START, b as f32, w as f32);
            } else {
                gm.wtimer[b] = gm.rng.range(40.0, 80.0);
            }
        }
    }

    // --- boat
    let pb = biome_at(gm.bx, gm.bz) as usize;
    let wt = gm.wtype[pb] as usize;
    let wi = gm.wint[pb];
    let fx = WEATHER_FX[wt];
    let speed_mult = 1.0 + (fx.0 - 1.0) * wi;
    let max_speed = ENGINE_SPEED[gm.upg[0] as usize] * speed_mult;
    let throttle = throttle.clamp(-1.0, 1.0);
    let target = if throttle >= 0.0 { throttle * max_speed } else { throttle * max_speed * 0.4 };
    let accel = 7.0 + gm.upg[0] as f32 * 2.0;
    let dv = target - gm.speed;
    let step = if dv.abs() < 0.001 {
        0.0
    } else if dv.signum() == gm.speed.signum() || gm.speed == 0.0 {
        dv.clamp(-accel * dt, accel * dt)
    } else {
        dv.clamp(-accel * 1.8 * dt, accel * 1.8 * dt) // braking is stronger
    };
    gm.speed += step;
    if throttle == 0.0 {
        gm.speed *= 1.0 - dt * 0.6; // water drag
    }

    let mut turn = turn.clamp(-1.0, 1.0);
    turn += (gm.clock * 2.7).sin() * fx.2 * wi * 0.6; // storms / aurora tug the wheel
    let turn_rate = 1.5 * (0.35 + 0.65 * (gm.speed.abs() / 7.0).min(1.0));
    let dir = if gm.speed < -0.5 { -1.0 } else { 1.0 };
    gm.heading = wrap_angle(gm.heading + turn * turn_rate * dir * dt);

    let (fxv, fzv) = (gm.heading.cos(), gm.heading.sin());
    let nx = gm.bx + fxv * gm.speed * dt;
    let nz = gm.bz + fzv * gm.speed * dt;
    let probe = 4.0 * gm.speed.signum();
    let blocked = |x: f32, z: f32| height_at(x + fxv * probe, z + fzv * probe) > -1.2 || height_at(x, z) > -1.2;
    if !blocked(nx, nz) {
        gm.bx = nx;
        gm.bz = nz;
    } else if !blocked(nx, gm.bz) {
        gm.bx = nx;
        gm.speed *= 1.0 - dt * 2.0;
    } else if !blocked(gm.bx, nz) {
        gm.bz = nz;
        gm.speed *= 1.0 - dt * 2.0;
    } else {
        let hit = gm.speed.abs();
        if hit > 7.0 && gm.bump_cool <= 0.0 {
            let dmg = (hit - 7.0) * 1.6;
            gm.hull -= dmg;
            push_event(EV_HULL_HIT, dmg, 0.0);
            gm.bump_cool = 0.8;
        }
        gm.speed *= -0.3;
    }
    gm.bump_cool -= dt;

    // world edge
    gm.edge_cool -= dt;
    if gm.bx.abs() > LIMIT || gm.bz.abs() > LIMIT {
        gm.bx = gm.bx.clamp(-LIMIT, LIMIT);
        gm.bz = gm.bz.clamp(-LIMIT, LIMIT);
        gm.speed *= 0.5;
        if gm.edge_cool <= 0.0 {
            push_event(EV_EDGE, 0.0, 0.0);
            gm.edge_cool = 6.0;
        }
    }

    // weather hull damage (lantern lvl2+ keeps blizzard ice off)
    let mut hull_dps = fx.1 * wi;
    if wt as u8 == W_BLIZZARD && gm.upg[3] >= 2 {
        hull_dps = 0.0;
    }
    gm.hull -= hull_dps * dt;

    // heatwave melts ice blocks in the hold
    if wt as u8 == W_HEAT && wi > 0.5 && gm.cargo_goods[6] >= 1.0 {
        gm.melt_t += dt;
        if gm.melt_t > 8.0 {
            gm.melt_t = 0.0;
            gm.cargo_goods[6] -= 1.0;
            push_event(EV_ICE_MELT, 1.0, 0.0);
        }
    }

    // sinking -> towed home by the Pelican Salvage Co.
    let hmax = HULL_HP[gm.upg[2] as usize];
    if gm.hull <= 0.0 {
        let c = gm.last_city;
        let fee = (gm.money * 0.1).min(300.0).max(0.0);
        gm.money -= fee;
        for s in gm.cargo_fish.iter_mut() {
            for v in s.iter_mut() {
                *v = 0.0;
            }
        }
        for v in gm.cargo_goods.iter_mut() {
            *v = (*v * 0.5).floor();
        }
        let p = gm.ports[c];
        gm.bx = p.dock.0 + p.dir.0 * 20.0;
        gm.bz = p.dock.1 + p.dir.1 * 20.0;
        gm.heading = p.dir.1.atan2(p.dir.0);
        gm.speed = 0.0;
        gm.hull = hmax * 0.5;
        gm.pending = -1;
        push_event(EV_SANK, c as f32, fee as f32);
    }
    gm.hull = gm.hull.min(hmax);

    // --- docking bookkeeping
    let dc = docked(gm);
    if dc >= 0 {
        gm.last_city = dc as usize;
    }

    // --- spots
    for i in 0..gm.n_spots {
        if !gm.spots[i].alive {
            gm.spots[i].respawn -= dt;
            if gm.spots[i].respawn <= 0.0 {
                place_spot(gm, i);
            }
        }
    }

    // --- economy
    let k = (dt / 70.0).min(1.0);
    let ks = 1.0 - (dt / 90.0).min(1.0);
    for c in 0..N_CITIES {
        for good in 0..N_GOODS {
            let t = target_price(gm, c, good);
            gm.prices[c][good] += (t - gm.prices[c][good]) * k;
            if GOOD_PRODUCER[good] == c {
                gm.stock[c][good] = (gm.stock[c][good] + dt * 0.08).min(24.0);
            }
        }
        for s in gm.fish_sat[c].iter_mut() {
            *s *= ks;
        }
        // buildings
        for b in 0..N_BLD {
            if gm.owned[c][b] == 0 {
                continue;
            }
            if b == 1 {
                let inc = COUNTING_INCOME * dt / DAY_LEN;
                gm.money += inc as f64;
                gm.income_acc += inc;
            }
            let good = BLD_GOOD[b];
            if good >= 0 {
                let w = &mut gm.warehouse[c][good as usize];
                *w = (*w + BLD_RATE[b] * dt / DAY_LEN).min(WAREHOUSE_CAP);
            }
        }
    }

    write_outputs(dt);
}

fn write_outputs(_dt: f32) {
    let gm = g();
    let st = state();
    let night = is_night(gm.time);
    let pb = biome_at(gm.bx, gm.bz) as usize;
    let vr = vis_range(gm);
    st[0] = gm.bx;
    st[1] = gm.bz;
    st[2] = gm.heading;
    st[3] = gm.speed;
    st[4] = gm.hull;
    st[5] = HULL_HP[gm.upg[2] as usize];
    st[6] = cargo_used(gm);
    st[7] = cargo_cap(gm);
    st[8] = gm.time / DAY_LEN;
    st[9] = gm.day as f32;
    st[10] = pb as f32;
    st[11] = gm.wtype[pb] as f32;
    st[12] = gm.wint[pb];
    st[13] = LANTERN_R[gm.upg[3] as usize];
    st[14] = ENGINE_SPEED[gm.upg[0] as usize];
    st[15] = if night { 1.0 } else { 0.0 };
    st[16] = vr;
    st[17] = gm.last_catch.0;
    st[18] = gm.last_catch.1;
    st[19] = if gm.pending >= 0 {
        if gm.pending == SALVAGE {
            0.15
        } else {
            SPECIES[gm.pending as usize].diff
        }
    } else {
        0.0
    };
    st[20] = gm.upg[4] as f32;
    st[21] = docked(gm) as f32;
    st[22] = gm.reward.0;
    st[23] = gm.reward.1;
    st[24] = gm.reward.2;
    st[25] = gm.last_city as f32;
    st[26] = gm.pending_tons;
    for i in 0..N_UPG {
        st[27 + i] = gm.upg[i] as f32;
    }
    st[32] = gm.clock;

    let so = unsafe { &mut *core::ptr::addr_of_mut!(SPOTS_OUT) };
    for i in 0..gm.n_spots {
        let s = &gm.spots[i];
        let o = i * SPOT_STRIDE;
        let d = dist((gm.bx, gm.bz), (s.x, s.z));
        so[o] = s.x;
        so[o + 1] = s.z;
        so[o + 2] = s.kind as f32;
        so[o + 3] = if spot_active(s, night) { 1.0 } else if s.alive { 0.5 } else { 0.0 };
        so[o + 4] = if s.alive && d < vr { 1.0 } else { 0.0 };
        so[o + 5] = s.when as f32;
        so[o + 6] = s.stock as f32;
        so[o + 7] = d;
    }
    let wo = unsafe { &mut *core::ptr::addr_of_mut!(WEATHER_OUT) };
    for b in 0..N_BIOMES {
        wo[b * 3] = gm.wtype[b] as f32;
        wo[b * 3 + 1] = gm.wint[b];
        wo[b * 3 + 2] = gm.wtimer[b];
    }
}

// ---------------------------------------------------------------------------
// Exports: memory views
#[no_mangle]
pub extern "C" fn heights_ptr() -> *const f32 {
    heights().as_ptr()
}
#[no_mangle]
pub extern "C" fn biomes_ptr() -> *const u8 {
    biomes().as_ptr()
}
#[no_mangle]
pub extern "C" fn grid_size() -> u32 {
    GRID as u32
}
#[no_mangle]
pub extern "C" fn cell_size() -> f32 {
    CELL
}
#[no_mangle]
pub extern "C" fn world_half() -> f32 {
    HALF
}
#[no_mangle]
pub extern "C" fn state_ptr() -> *const f32 {
    state().as_ptr()
}
#[no_mangle]
pub extern "C" fn spots_ptr() -> *const f32 {
    core::ptr::addr_of!(SPOTS_OUT) as *const f32
}
#[no_mangle]
pub extern "C" fn spot_count() -> u32 {
    g().n_spots as u32
}
#[no_mangle]
pub extern "C" fn cities_ptr() -> *const f32 {
    core::ptr::addr_of!(CITIES_OUT) as *const f32
}
#[no_mangle]
pub extern "C" fn weather_ptr() -> *const f32 {
    core::ptr::addr_of!(WEATHER_OUT) as *const f32
}
#[no_mangle]
pub extern "C" fn prices_ptr() -> *const f32 {
    g().prices.as_ptr() as *const f32
}
#[no_mangle]
pub extern "C" fn stock_ptr() -> *const f32 {
    g().stock.as_ptr() as *const f32
}
#[no_mangle]
pub extern "C" fn cargo_goods_ptr() -> *const f32 {
    g().cargo_goods.as_ptr()
}
/// [species][origin biome] tons
#[no_mangle]
pub extern "C" fn cargo_fish_ptr() -> *const f32 {
    g().cargo_fish.as_ptr() as *const f32
}
#[no_mangle]
pub extern "C" fn owned_ptr() -> *const u8 {
    g().owned.as_ptr() as *const u8
}
#[no_mangle]
pub extern "C" fn warehouse_ptr() -> *const f32 {
    g().warehouse.as_ptr() as *const f32
}
#[no_mangle]
pub extern "C" fn events_ptr() -> *const f32 {
    core::ptr::addr_of!(EVENTS) as *const f32
}
#[no_mangle]
pub extern "C" fn events_len() -> u32 {
    unsafe { N_EVENTS as u32 }
}
#[no_mangle]
pub extern "C" fn events_clear() {
    unsafe { N_EVENTS = 0 }
}
#[no_mangle]
pub extern "C" fn money() -> f64 {
    g().money
}
#[no_mangle]
pub extern "C" fn height_at_xz(x: f32, z: f32) -> f32 {
    height_at(x, z)
}
#[no_mangle]
pub extern "C" fn biome_at_xz(x: f32, z: f32) -> u32 {
    biome_at(x, z) as u32
}

// ---------------------------------------------------------------------------
// Exports: market
#[no_mangle]
pub extern "C" fn docked_city() -> i32 {
    docked(g())
}
#[no_mangle]
pub extern "C" fn buy_price(c: u32, good: u32) -> f32 {
    g().prices[c as usize % N_CITIES][good as usize % N_GOODS] * 1.08
}
#[no_mangle]
pub extern "C" fn sell_price(c: u32, good: u32) -> f32 {
    g().prices[c as usize % N_CITIES][good as usize % N_GOODS] * 0.92
}

/// returns crates bought (>0) or error: -1 money, -2 space, -3 out of stock, -4 not docked
#[no_mangle]
pub extern "C" fn buy(c: u32, good: u32, qty: u32) -> i32 {
    let gm = g();
    let (c, good) = (c as usize, good as usize);
    if c >= N_CITIES || good >= N_GOODS || docked(gm) != c as i32 {
        return -4;
    }
    let mut n = 0;
    let mut err = 0;
    for _ in 0..qty {
        let price = gm.prices[c][good] * 1.08;
        if gm.stock[c][good] < 1.0 {
            err = -3;
            break;
        }
        if gm.money < price as f64 {
            err = -1;
            break;
        }
        if free_space(gm) + 1e-4 < GOOD_WEIGHT[good] {
            err = -2;
            break;
        }
        gm.money -= price as f64;
        gm.stock[c][good] -= 1.0;
        gm.cargo_goods[good] += 1.0;
        gm.prices[c][good] += GOOD_BASE[good] * gm.factor[c][good] * 0.03;
        n += 1;
    }
    write_outputs(0.0);
    if n > 0 {
        n
    } else {
        err
    }
}

#[no_mangle]
pub extern "C" fn sell(c: u32, good: u32, qty: u32) -> i32 {
    let gm = g();
    let (c, good) = (c as usize, good as usize);
    if c >= N_CITIES || good >= N_GOODS || docked(gm) != c as i32 {
        return -4;
    }
    let mut n = 0;
    for _ in 0..qty {
        if gm.cargo_goods[good] < 1.0 {
            break;
        }
        let price = gm.prices[c][good] * 0.92;
        gm.money += price as f64;
        gm.cargo_goods[good] -= 1.0;
        let floor = GOOD_BASE[good] * 0.3;
        gm.prices[c][good] = (gm.prices[c][good] - GOOD_BASE[good] * gm.factor[c][good] * 0.035).max(floor);
        n += 1;
    }
    write_outputs(0.0);
    n
}

/// price per ton for `species` caught in `origin` biome, at city `c`
#[no_mangle]
pub extern "C" fn fish_price(c: u32, species: u32, origin: u32) -> f32 {
    let gm = g();
    let (c, s, b) = (c as usize % N_CITIES, species as usize % N_SPECIES, origin as usize % N_BIOMES);
    SPECIES[s].price * fish_dist_mult(gm, b, c) / (1.0 + gm.fish_sat[c][s] * 0.05)
}
#[no_mangle]
pub extern "C" fn fish_dist_multiplier(origin: u32, c: u32) -> f32 {
    fish_dist_mult(g(), origin as usize % N_BIOMES, c as usize % N_CITIES)
}

/// sell all of a species (or every species when species >= N_SPECIES). returns coins.
#[no_mangle]
pub extern "C" fn sell_fish(c: u32, species: u32) -> f32 {
    let gm = g();
    let c = c as usize;
    if c >= N_CITIES || docked(gm) != c as i32 {
        return -4.0;
    }
    let mut total = 0.0;
    for s in 0..N_SPECIES {
        if species as usize != s && (species as usize) < N_SPECIES {
            continue;
        }
        for b in 0..N_BIOMES {
            let tons = gm.cargo_fish[s][b];
            if tons <= 0.0 {
                continue;
            }
            let p = SPECIES[s].price * fish_dist_mult(gm, b, c) / (1.0 + gm.fish_sat[c][s] * 0.05);
            total += p * tons;
            gm.fish_sat[c][s] += tons;
            gm.cargo_fish[s][b] = 0.0;
        }
    }
    gm.money += total as f64;
    write_outputs(0.0);
    total
}

#[no_mangle]
pub extern "C" fn dump_good(good: u32, qty: u32) {
    let gm = g();
    if (good as usize) < N_GOODS {
        let v = &mut gm.cargo_goods[good as usize];
        *v = (*v - qty as f32).max(0.0);
    }
    write_outputs(0.0);
}
#[no_mangle]
pub extern "C" fn dump_fish(species: u32) {
    let gm = g();
    if (species as usize) < N_SPECIES {
        for v in gm.cargo_fish[species as usize].iter_mut() {
            *v = 0.0;
        }
    }
    write_outputs(0.0);
}

// ---------------------------------------------------------------------------
// Exports: port buildings
#[no_mangle]
pub extern "C" fn building_cost(b: u32) -> f32 {
    BLD_COST[b as usize % N_BLD]
}
/// 1 ok, -1 money, -3 already owned, -4 not docked
#[no_mangle]
pub extern "C" fn buy_building(c: u32, b: u32) -> i32 {
    let gm = g();
    let (c, b) = (c as usize, b as usize);
    if c >= N_CITIES || b >= N_BLD || docked(gm) != c as i32 {
        return -4;
    }
    if gm.owned[c][b] != 0 {
        return -3;
    }
    if gm.money < BLD_COST[b] as f64 {
        return -1;
    }
    gm.money -= BLD_COST[b] as f64;
    gm.owned[c][b] = 1;
    1
}
/// move warehouse crates into the hold. returns crates moved.
#[no_mangle]
pub extern "C" fn collect_warehouse(c: u32) -> i32 {
    let gm = g();
    let c = c as usize;
    if c >= N_CITIES || docked(gm) != c as i32 {
        return -4;
    }
    let mut n = 0;
    for good in 0..N_GOODS {
        while gm.warehouse[c][good] >= 1.0 && free_space(gm) + 1e-4 >= GOOD_WEIGHT[good] {
            gm.warehouse[c][good] -= 1.0;
            gm.cargo_goods[good] += 1.0;
            n += 1;
        }
    }
    write_outputs(0.0);
    n
}

// ---------------------------------------------------------------------------
// Exports: shipyard
#[no_mangle]
pub extern "C" fn upgrade_level(t: u32) -> i32 {
    g().upg[t as usize % N_UPG] as i32
}
#[no_mangle]
pub extern "C" fn upgrade_cost(t: u32) -> f32 {
    let l = g().upg[t as usize % N_UPG];
    if l >= MAX_LVL {
        return -1.0;
    }
    (UPG_COST[l as usize] * UPG_MULT[t as usize % N_UPG]).round()
}
/// new level, or -1 money, -3 maxed, -4 not docked
#[no_mangle]
pub extern "C" fn upgrade(t: u32) -> i32 {
    let gm = g();
    let t = t as usize;
    if t >= N_UPG || docked(gm) < 0 {
        return -4;
    }
    let l = gm.upg[t];
    if l >= MAX_LVL {
        return -3;
    }
    let cost = (UPG_COST[l as usize] * UPG_MULT[t]).round();
    if gm.money < cost as f64 {
        return -1;
    }
    gm.money -= cost as f64;
    gm.upg[t] = l + 1;
    if t == 2 {
        gm.hull += HULL_HP[l as usize + 1] - HULL_HP[l as usize];
    }
    write_outputs(0.0);
    gm.upg[t] as i32
}
#[no_mangle]
pub extern "C" fn repair_cost(c: u32) -> f32 {
    let gm = g();
    let missing = HULL_HP[gm.upg[2] as usize] - gm.hull;
    if (c as usize) < N_CITIES && gm.owned[c as usize][0] != 0 {
        return 0.0;
    }
    (missing * 1.2).ceil().max(0.0)
}
/// returns coins spent, -4 not docked
#[no_mangle]
pub extern "C" fn repair(c: u32) -> f32 {
    let gm = g();
    if docked(gm) != c as i32 {
        return -4.0;
    }
    let hmax = HULL_HP[gm.upg[2] as usize];
    let missing = hmax - gm.hull;
    if missing <= 0.0 {
        return 0.0;
    }
    if gm.owned[c as usize][0] != 0 {
        gm.hull = hmax;
        write_outputs(0.0);
        return 0.0;
    }
    let afford = (gm.money as f32 / 1.2).min(missing).max(0.0);
    let cost = (afford * 1.2).ceil();
    gm.money -= cost as f64;
    gm.hull += afford;
    write_outputs(0.0);
    cost
}

// ---------------------------------------------------------------------------
// Exports: fishing
/// index of the closest fishable spot, or -1
#[no_mangle]
pub extern "C" fn nearest_spot() -> i32 {
    let gm = g();
    let night = is_night(gm.time);
    let mut best = -1;
    let mut bd = FISH_RADIUS;
    for i in 0..gm.n_spots {
        let s = &gm.spots[i];
        if !s.alive {
            continue;
        }
        let d = dist((gm.bx, gm.bz), (s.x, s.z));
        if d < bd && spot_active(s, night) {
            bd = d;
            best = i as i32;
        }
    }
    best
}

fn roll_school(gm: &mut Game, b: u8, night: bool) -> usize {
    let mut weights = [0.0f32; N_SPECIES];
    let mut total = 0.0;
    for (i, s) in SPECIES.iter().enumerate() {
        if s.weight <= 0.0 || s.biomes & (1 << b) == 0 {
            continue;
        }
        let ok_time = s.when == 0 || (s.when == 1 && !night) || (s.when == 2 && night);
        if !ok_time {
            continue;
        }
        let mut w = s.weight;
        if night && i == 8 {
            w *= 1.6; // golden tuna love moonlight
        }
        weights[i] = w;
        total += w;
    }
    if gm.wtype[b as usize] == W_FROG {
        weights[FROG] = 8.0 * gm.wint[b as usize];
        total += weights[FROG];
    }
    let mut r = gm.rng.f() * total;
    for (i, w) in weights.iter().enumerate() {
        if *w <= 0.0 {
            continue;
        }
        if r < *w {
            return i;
        }
        r -= *w;
    }
    9
}

/// returns species id (0..15), 16 for salvage, or -1 not available, -2 gear too low, -3 hold full
#[no_mangle]
pub extern "C" fn fish_begin(i: u32) -> i32 {
    let gm = g();
    let i = i as usize;
    if i >= gm.n_spots {
        return -1;
    }
    let night = is_night(gm.time);
    let s = gm.spots[i];
    if !spot_active(&s, night) || dist((gm.bx, gm.bz), (s.x, s.z)) > FISH_RADIUS + 4.0 {
        return -1;
    }
    let mut species = KIND_SPECIES[s.kind as usize];
    if species < 0 {
        species = roll_school(gm, s.biome, night) as i32;
    }
    let free = free_space(gm);
    if species == SALVAGE {
        gm.pending = SALVAGE;
        gm.pending_tons = 0.0;
    } else {
        let sp = &SPECIES[species as usize];
        if sp.gear > gm.upg[4] {
            return -2;
        }
        if free < sp.tmin {
            return -3;
        }
        let mut tons = gm.rng.range(sp.tmin, sp.tmax);
        if night && s.kind != 0 {
            tons *= 1.2;
        }
        if species == 12 && gm.wtype[s.biome as usize] == W_AURORA {
            tons *= 1.5;
        }
        gm.pending = species;
        gm.pending_tons = tons.min(free);
    }
    gm.pending_spot = i as i32;
    gm.pending_biome = s.biome;
    write_outputs(0.0);
    species
}

/// finish the minigame. returns tons caught (salvage: 1 on success), 0 on failure.
#[no_mangle]
pub extern "C" fn fish_end(success: u32) -> f32 {
    let gm = g();
    if gm.pending < 0 || gm.pending_spot < 0 {
        return 0.0;
    }
    let i = gm.pending_spot as usize;
    let species = gm.pending;
    gm.pending = -1;
    gm.pending_spot = -1;
    let mut result = 0.0;
    let consume = if success != 0 {
        if species == SALVAGE {
            // soggy treasure
            if gm.rng.chance(0.5) {
                let coins = gm.rng.range(40.0, 220.0).round();
                gm.money += coins as f64;
                gm.reward = (0.0, 0.0, coins);
            } else {
                let good = (gm.rng.next() as usize) % N_GOODS;
                let want = 1 + gm.rng.next() % 3;
                let mut n = 0;
                for _ in 0..want {
                    if free_space(gm) + 1e-4 >= GOOD_WEIGHT[good] {
                        gm.cargo_goods[good] += 1.0;
                        n += 1;
                    }
                }
                if n == 0 {
                    let coins = gm.rng.range(30.0, 120.0).round();
                    gm.money += coins as f64;
                    gm.reward = (0.0, 0.0, coins);
                } else {
                    gm.reward = (1.0, good as f32, n as f32);
                }
            }
            result = 1.0;
        } else {
            let tons = gm.pending_tons.min(free_space(gm));
            gm.cargo_fish[species as usize][gm.pending_biome as usize] += tons;
            gm.last_catch = (species as f32, tons);
            result = tons;
        }
        true
    } else {
        gm.rng.chance(0.35) // scared the school
    };
    if consume {
        let s = &mut gm.spots[i];
        s.stock = s.stock.saturating_sub(1);
        if s.stock == 0 {
            s.alive = false;
            s.respawn = gm.rng.range(25.0, 60.0);
            push_event(EV_SPOT_GONE, i as f32, s.kind as f32);
        }
    }
    gm.pending_tons = 0.0;
    write_outputs(0.0);
    result
}

// ---------------------------------------------------------------------------
// Save / load (little-endian, versioned)
struct W<'a> {
    b: &'a mut [u8],
    p: usize,
}
impl W<'_> {
    fn u32(&mut self, v: u32) {
        self.b[self.p..self.p + 4].copy_from_slice(&v.to_le_bytes());
        self.p += 4;
    }
    fn f32(&mut self, v: f32) {
        self.u32(v.to_bits());
    }
    fn f64(&mut self, v: f64) {
        self.b[self.p..self.p + 8].copy_from_slice(&v.to_le_bytes());
        self.p += 8;
    }
}
struct R<'a> {
    b: &'a [u8],
    p: usize,
}
impl R<'_> {
    fn u32(&mut self) -> u32 {
        let mut a = [0u8; 4];
        a.copy_from_slice(&self.b[self.p..self.p + 4]);
        self.p += 4;
        u32::from_le_bytes(a)
    }
    fn f32(&mut self) -> f32 {
        f32::from_bits(self.u32())
    }
    fn f64(&mut self) -> f64 {
        let mut a = [0u8; 8];
        a.copy_from_slice(&self.b[self.p..self.p + 8]);
        self.p += 8;
        f64::from_le_bytes(a)
    }
}

#[no_mangle]
pub extern "C" fn save_ptr() -> *mut u8 {
    core::ptr::addr_of_mut!(SAVE_BUF) as *mut u8
}

#[no_mangle]
pub extern "C" fn save() -> u32 {
    let gm = g();
    let buf = unsafe { &mut *core::ptr::addr_of_mut!(SAVE_BUF) };
    let mut w = W { b: buf, p: 0 };
    w.u32(SAVE_MAGIC);
    w.u32(SAVE_VERSION);
    w.f64(gm.money);
    w.f32(gm.bx);
    w.f32(gm.bz);
    w.f32(gm.heading);
    w.f32(gm.hull);
    w.f32(gm.time);
    w.u32(gm.day);
    w.u32(gm.last_city as u32);
    for v in gm.upg {
        w.u32(v as u32);
    }
    for v in gm.cargo_goods {
        w.f32(v);
    }
    for s in gm.cargo_fish {
        for v in s {
            w.f32(v);
        }
    }
    for c in 0..N_CITIES {
        for good in 0..N_GOODS {
            w.f32(gm.prices[c][good]);
            w.f32(gm.stock[c][good]);
            w.f32(gm.warehouse[c][good]);
        }
        for b in 0..N_BLD {
            w.u32(gm.owned[c][b] as u32);
        }
    }
    w.p as u32
}

/// JS copies bytes into save_ptr() first. returns 1 on success.
#[no_mangle]
pub extern "C" fn load(len: u32) -> i32 {
    let buf = unsafe { &*core::ptr::addr_of!(SAVE_BUF) };
    let need = 4 * 9 + 8 + 4 * N_UPG + 4 * N_GOODS + 4 * N_SPECIES * N_BIOMES + N_CITIES * (12 * N_GOODS + 4 * N_BLD);
    if (len as usize) < need || len as usize > buf.len() {
        return 0;
    }
    let mut r = R { b: &buf[..len as usize], p: 0 };
    if r.u32() != SAVE_MAGIC || r.u32() != SAVE_VERSION {
        return 0;
    }
    let gm = g();
    gm.money = r.f64();
    gm.bx = r.f32();
    gm.bz = r.f32();
    gm.heading = r.f32();
    gm.hull = r.f32();
    gm.time = r.f32() % DAY_LEN;
    gm.day = r.u32();
    gm.last_city = (r.u32() as usize).min(N_CITIES - 1);
    for i in 0..N_UPG {
        gm.upg[i] = (r.u32() as u8).min(MAX_LVL);
    }
    for i in 0..N_GOODS {
        gm.cargo_goods[i] = r.f32().max(0.0);
    }
    for s in 0..N_SPECIES {
        for b in 0..N_BIOMES {
            gm.cargo_fish[s][b] = r.f32().max(0.0);
        }
    }
    for c in 0..N_CITIES {
        for good in 0..N_GOODS {
            gm.prices[c][good] = r.f32();
            gm.stock[c][good] = r.f32();
            gm.warehouse[c][good] = r.f32();
        }
        for b in 0..N_BLD {
            gm.owned[c][b] = (r.u32() != 0) as u8;
        }
    }
    // safety: if saved inside land somehow, return to last port
    if height_at(gm.bx, gm.bz) > -1.2 {
        let p = gm.ports[gm.last_city];
        gm.bx = p.dock.0 + p.dir.0 * 20.0;
        gm.bz = p.dock.1 + p.dir.1 * 20.0;
    }
    gm.speed = 0.0;
    gm.was_night = is_night(gm.time);
    write_outputs(0.0);
    1
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn world_and_ports_are_sane() {
        init(42);
        let gm = g();
        for (i, p) in gm.ports.iter().enumerate() {
            assert!(height_at(p.dock.0, p.dock.1) < -3.0, "dock {i} not in water");
            assert!(height_at(p.center.0, p.center.1) > 0.0, "city {i} island underwater");
        }
        assert!(height_at(gm.bx, gm.bz) < -1.2, "boat spawns on land");
        assert!(gm.n_spots > 40);
        for i in 0..gm.n_spots {
            let s = &gm.spots[i];
            assert!(height_at(s.x, s.z) < -2.0, "spot {i} on land");
        }
    }
    #[test]
    fn save_roundtrip() {
        init(7);
        g().money = 1234.5;
        g().upg[1] = 2;
        let n = save();
        g().money = 0.0;
        assert_eq!(load(n), 1);
        assert_eq!(g().money, 1234.5);
        assert_eq!(g().upg[1], 2);
    }
    #[test]
    fn fishing_and_trading_loop() {
        init(11);
        // park on the first school spot that is active right now
        let night = is_night(g().time);
        let i = (0..g().n_spots).find(|&i| g().spots[i].kind == 0 && spot_active(&g().spots[i], night)).unwrap();
        g().bx = g().spots[i].x;
        g().bz = g().spots[i].z;
        assert_eq!(nearest_spot(), i as i32);
        let sp = fish_begin(i as u32);
        assert!((0..16).contains(&sp), "species {sp}");
        let tons = fish_end(1);
        assert!(tons > 0.0);
        // haul it to the farthest port: should beat the local price
        let b = g().spots[i].biome as usize;
        let local = (0..N_CITIES).map(|c| fish_dist_mult(g(), b, c)).fold(f32::MAX, f32::min);
        let far = (0..N_CITIES).map(|c| fish_dist_mult(g(), b, c)).fold(0.0, f32::max);
        assert!(far > local * 1.5);
        // dock at the start port and trade
        let p = g().ports[0];
        g().bx = p.dock.0;
        g().bz = p.dock.1;
        g().speed = 0.0;
        assert_eq!(docked_city(), 0);
        let m0 = money();
        assert!(buy(0, 7, 1) == 1, "clockwork parrots are made in Zanzibrass");
        assert!(money() < m0);
        assert_eq!(sell(0, 7, 1), 1);
        assert!(sell_fish(0, 99) > 0.0);
        // buildings
        g().money = 5000.0;
        assert_eq!(buy_building(0, 4), 1);
        for _ in 0..800 {
            tick(0.1, 0.0, 0.0);
        }
        assert!(g().warehouse[0][8] >= 1.0, "cannery produced food");
        assert!(collect_warehouse(0) >= 1);
        g().hull = 10.0;
        assert_eq!(buy_building(0, 0), 1);
        assert_eq!(repair(0), 0.0);
        assert_eq!(g().hull, HULL_HP[0]);
    }
    #[test]
    fn ticks_run() {
        init(3);
        for _ in 0..2000 {
            tick(0.05, 1.0, 0.3);
        }
        assert!(g().hull > -1000.0);
    }
}
