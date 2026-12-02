//! Static game tables. The ORDER of every table must match `web/js/data.js`
//! (JS owns names/emoji/flavour text, Rust owns the numbers).
//!
//! World: a fictitious steampunk "Indian Ocean". -Z is north.
//!   north: desert (Arabian coast) + swamp (Bengal mangroves)
//!   west: "mediterranean" (Swahili coral coast)   east: spice jungle
//!   centre: open sea        south: sub-antarctic tundra, then polar ice

// ---- Biomes ---------------------------------------------------------------
pub const POLAR: u8 = 0;
pub const TUNDRA: u8 = 1;
pub const MED: u8 = 2;
pub const DESERT: u8 = 3;
pub const JUNGLE: u8 = 4;
pub const SWAMP: u8 = 5;
pub const OPEN: u8 = 6;
pub const N_BIOMES: usize = 7;

/// Representative centre of each biome (used for "where was this fish caught").
pub const BIOME_CENTER: [(f32, f32); N_BIOMES] = [
    (0.0, 1400.0),
    (0.0, 950.0),
    (-1150.0, 100.0),
    (-350.0, -1200.0),
    (1150.0, 100.0),
    (1000.0, -1100.0),
    (0.0, 0.0),
];

/// Voronoi seeds that define biome regions (x, z, biome).
pub const BIOME_SEEDS: [(f32, f32, u8); 19] = [
    (-500.0, -1250.0, DESERT),
    (100.0, -1300.0, DESERT),
    (-1250.0, -1100.0, DESERT),
    (900.0, -1200.0, SWAMP),
    (1350.0, -850.0, SWAMP),
    (-1150.0, -300.0, MED),
    (-1150.0, 450.0, MED),
    (1100.0, -250.0, JUNGLE),
    (1150.0, 450.0, JUNGLE),
    (0.0, -350.0, OPEN),
    (0.0, 350.0, OPEN),
    (-520.0, 0.0, OPEN),
    (520.0, 0.0, OPEN),
    (-650.0, 900.0, TUNDRA),
    (650.0, 900.0, TUNDRA),
    (0.0, 950.0, TUNDRA),
    (0.0, 1450.0, POLAR),
    (-1100.0, 1400.0, POLAR),
    (1100.0, 1400.0, POLAR),
];

const fn m(b: u8) -> u8 {
    1 << b
}
const ALL: u8 = 0x7f;

// ---- Cities ---------------------------------------------------------------
pub const N_CITIES: usize = 7;
/// (island x, island z, island radius, peak height, dock angle (rad), biome)
/// dock direction = (cos a, sin a) in (x, z)
pub const CITY_ISLANDS: [(f32, f32, f32, f32, f32, u8); N_CITIES] = [
    (-1150.0, -250.0, 170.0, 22.0, 0.0, MED),       // 0 Zanzibrass (start)
    (-1150.0, 450.0, 160.0, 20.0, 0.0, MED),        // 1 Mombrassa
    (-350.0, -1200.0, 190.0, 14.0, 1.5708, DESERT), // 2 Dhowbai
    (1000.0, -1100.0, 160.0, 5.0, 2.3562, SWAMP),   // 3 Sundarbolts
    (1150.0, 200.0, 190.0, 32.0, 3.1416, JUNGLE),   // 4 Spicekettle
    (300.0, 950.0, 180.0, 28.0, -1.5708, TUNDRA),   // 5 Kerguelump
    (-500.0, 1330.0, 190.0, 34.0, -1.5708, POLAR),  // 6 Brrrabad Station
];

// ---- Trade goods ----------------------------------------------------------
pub const N_GOODS: usize = 12;
// Spices, Textiles, Teak Furniture, Coffee, Tea, Coal, Ice Blocks,
// Clockwork Parrots, Canned Food, Rubber Ducks, Dates, Steam Oil
pub const GOOD_BASE: [f32; N_GOODS] = [40.0, 35.0, 55.0, 45.0, 30.0, 12.0, 15.0, 80.0, 25.0, 28.0, 22.0, 50.0];
pub const GOOD_WEIGHT: [f32; N_GOODS] = [1.0, 1.0, 2.0, 1.0, 0.5, 2.0, 1.0, 0.5, 1.0, 0.5, 1.0, 1.5];
/// which city produces each good (cheap there, pricier the farther you sail)
pub const GOOD_PRODUCER: [usize; N_GOODS] = [4, 3, 1, 2, 3, 5, 6, 0, 5, 4, 2, 6];

// ---- Port buildings -------------------------------------------------------
pub const N_BLD: usize = 6;
// Dry Dock, Counting House, Textile Mill, Furniture Workshop, Cannery, Clockwork Foundry
pub const BLD_COST: [f32; N_BLD] = [800.0, 1500.0, 1200.0, 1400.0, 1000.0, 2200.0];
/// good produced (-1 = none)
pub const BLD_GOOD: [i32; N_BLD] = [-1, -1, 1, 2, 8, 7];
/// crates per in-game day
pub const BLD_RATE: [f32; N_BLD] = [0.0, 0.0, 5.0, 3.0, 6.0, 2.5];
pub const COUNTING_INCOME: f32 = 160.0; // coins per day
pub const WAREHOUSE_CAP: f32 = 24.0;

// ---- Fish -----------------------------------------------------------------
pub const N_SPECIES: usize = 16;
pub const SALVAGE: i32 = 16;
pub const FROG: usize = 15;

pub struct Species {
    pub price: f32, // per ton, before distance multiplier
    pub tmin: f32,
    pub tmax: f32,
    pub diff: f32,
    pub gear: u8,
    pub biomes: u8, // spawn mask for schools (0 = spot-locked special)
    pub when: u8,   // 0 any, 1 day, 2 night
    pub weight: f32,
}
#[allow(clippy::too_many_arguments)]
const fn sp(price: f32, tmin: f32, tmax: f32, diff: f32, gear: u8, biomes: u8, when: u8, weight: f32) -> Species {
    Species { price, tmin, tmax, diff, gear, biomes, when, weight }
}
pub const SPECIES: [Species; N_SPECIES] = [
    sp(40.0, 0.2, 0.6, 0.20, 0, m(POLAR) | m(TUNDRA) | m(MED) | m(OPEN), 1, 10.0), // Grumpy Cod
    sp(30.0, 0.1, 0.4, 0.10, 0, ALL, 2, 10.0),                                     // Sleepy Sardines
    sp(60.0, 0.2, 0.5, 0.35, 0, m(MED) | m(DESERT) | m(OPEN), 2, 7.0),             // Disco Mackerel
    sp(50.0, 0.3, 0.7, 0.25, 0, m(DESERT) | m(MED), 1, 8.0),                       // Sandy Flounder
    sp(80.0, 0.1, 0.4, 0.45, 0, m(JUNGLE), 0, 8.0),                                // Piranha Pal
    sp(45.0, 0.4, 1.0, 0.30, 0, m(SWAMP) | m(JUNGLE), 1, 8.0),                     // Mud Catfish
    sp(55.0, 0.3, 0.8, 0.35, 0, m(POLAR) | m(TUNDRA), 0, 8.0),                     // Ice Pike
    sp(90.0, 0.1, 0.3, 0.40, 0, m(JUNGLE) | m(MED) | m(DESERT), 1, 5.0),           // Pufferfish
    sp(240.0, 0.5, 1.2, 0.65, 0, ALL, 0, 1.2),                                     // Golden Tuna
    sp(4.0, 0.1, 0.15, 0.00, 0, ALL, 0, 2.5),                                      // Old Boot
    sp(150.0, 0.3, 0.8, 0.55, 1, 0, 2, 0.0),                                       // Bog Eel
    sp(130.0, 0.2, 0.5, 0.45, 1, 0, 1, 0.0),                                       // Snow Crab
    sp(120.0, 1.5, 3.0, 0.70, 2, 0, 0, 0.0),                                       // Narwhal
    sp(70.0, 6.0, 10.0, 0.80, 3, 0, 1, 0.0),                                       // Whale
    sp(110.0, 2.0, 4.0, 0.75, 3, 0, 2, 0.0),                                       // Giant Squid
    sp(30.0, 0.05, 0.1, 0.10, 0, 0, 0, 0.0),                                       // Confused Frog
];

// ---- Fishing spots --------------------------------------------------------
// kind: 0 school, 1 eel, 2 crab, 3 narwhal, 4 whale, 5 squid, 6 salvage
pub const KIND_SPECIES: [i32; 7] = [-1, 10, 11, 12, 13, 14, SALVAGE];
/// per biome: count of each spot kind
pub const SPOT_LAYOUT: [[u8; 7]; N_BIOMES] = [
    [4, 0, 1, 3, 1, 0, 1], // polar
    [4, 0, 2, 0, 1, 0, 1], // tundra
    [5, 0, 1, 0, 0, 0, 2], // med
    [5, 0, 1, 0, 0, 0, 2], // desert
    [6, 1, 0, 0, 0, 0, 1], // jungle
    [4, 3, 0, 0, 0, 0, 1], // swamp
    [6, 0, 0, 0, 2, 3, 2], // open sea
];

// ---- Upgrades -------------------------------------------------------------
pub const N_UPG: usize = 5; // engine, hold, hull, lantern, gear
pub const MAX_LVL: u8 = 4;
pub const ENGINE_SPEED: [f32; 5] = [20.0, 27.0, 35.0, 44.0, 55.0];
pub const HOLD_CAP: [f32; 5] = [6.0, 10.0, 16.0, 25.0, 40.0];
pub const HULL_HP: [f32; 5] = [100.0, 150.0, 220.0, 300.0, 400.0];
pub const LANTERN_R: [f32; 5] = [25.0, 50.0, 80.0, 115.0, 160.0];
pub const UPG_COST: [f32; 4] = [150.0, 420.0, 1150.0, 2900.0];
pub const UPG_MULT: [f32; N_UPG] = [1.0, 1.0, 0.8, 0.7, 1.1];

// ---- Weather --------------------------------------------------------------
// 0 Clear, 1 Monsoon Rain, 2 Cyclone, 3 Snowfall, 4 Blizzard, 5 Aurora Madness,
// 6 Gear Hail, 7 Sandstorm, 8 Heatwave, 9 Duck Downpour, 10 Frog Rain,
// 11 Factory Smog, 12 Great Tea Spill
pub const N_WEATHER: usize = 13;
pub const W_BLIZZARD: u8 = 4;
pub const W_AURORA: u8 = 5;
pub const W_GEARS: u8 = 6;
pub const W_HEAT: u8 = 8;
pub const W_DUCKS: u8 = 9;
pub const W_FROG: u8 = 10;
pub const W_SMOG: u8 = 11;
pub const W_TEA: u8 = 12;
/// (speed mult, hull damage/s, steering jitter, visibility mult)
pub const WEATHER_FX: [(f32, f32, f32, f32); N_WEATHER] = [
    (1.0, 0.0, 0.0, 1.0),
    (0.95, 0.0, 0.0, 0.8),
    (0.8, 0.45, 0.18, 0.55),
    (0.9, 0.0, 0.0, 0.75),
    (0.7, 0.5, 0.1, 0.45),
    (1.0, 0.0, 0.6, 1.0),
    (0.9, 0.4, 0.0, 0.8),
    (0.75, 0.2, 0.05, 0.4),
    (1.0, 0.0, 0.0, 0.9),
    (0.9, 0.05, 0.0, 0.7),
    (0.9, 0.0, 0.0, 0.75),
    (1.0, 0.0, 0.0, 0.35),
    (1.35, 0.0, 0.15, 0.85),
];
pub const BIOME_DISASTERS: [[u8; 3]; N_BIOMES] = [
    [3, 5, 5],    // polar: snowfall, aurora madness
    [3, 4, 4],    // tundra: snowfall, blizzard
    [1, 6, 6],    // swahili coast: monsoon rain, gear hail
    [7, 8, 7],    // desert: sandstorm, heatwave
    [2, 9, 1],    // jungle: cyclone, duck downpour, rain
    [10, 11, 11], // swamp: frog rain, factory smog
    [2, 12, 1],   // open: cyclone, great tea spill, rain
];

// ---- Event codes pushed to JS --------------------------------------------
pub const EV_WEATHER_START: f32 = 1.0;
pub const EV_WEATHER_END: f32 = 2.0;
pub const EV_HULL_HIT: f32 = 3.0;
pub const EV_SANK: f32 = 4.0;
pub const EV_SPOT_GONE: f32 = 5.0;
pub const EV_ICE_MELT: f32 = 6.0;
pub const EV_NEW_DAY: f32 = 7.0;
pub const EV_NIGHT: f32 = 8.0;
pub const EV_DAWN: f32 = 9.0;
pub const EV_EDGE: f32 = 10.0;
pub const EV_INCOME: f32 = 11.0;
pub const EV_MISSION_FAIL: f32 = 12.0;
pub const EV_FOE_ATTACK: f32 = 13.0;
pub const EV_FOE_PUSHED: f32 = 14.0;
