// Names, emoji, colours and flavour text. ORDER MUST MATCH core/src/data.rs.

export const BIOMES = [
  { name: 'Polar Pumpfields', water: 0x2b5d7a, fog: 0xcfe0ea,
    land: [0xdde9f0, 0xf4f8fb, 0xd2e8f3, 0xb4dcec], rock: 0x9fc3d6 },
  { name: 'Cabbage Tundra', water: 0x2f6170, fog: 0xb9c6c6,
    land: [0x8a8f86, 0x6f8a5c, 0x7d8c74, 0xeef2f3], rock: 0x6b6f6c },
  { name: 'Coral Coast', water: 0x17a6b8, fog: 0xd9e7e4,
    land: [0xf1e2b8, 0x9fb85c, 0xbaa46e, 0xd8c79c], rock: 0xb8a58a },
  { name: 'Saffron Desert', water: 0x1fb3b0, fog: 0xf0dcb4,
    land: [0xf2d8a0, 0xe8bb74, 0xdb9d5c, 0xc77f47], rock: 0xb87a4e },
  { name: 'Spice Jungle', water: 0x12907f, fog: 0xc8dcc6,
    land: [0xe9d8a2, 0x3e9a3a, 0x2e7d33, 0x56704a], rock: 0x6f6a55 },
  { name: 'Mangrove Mire', water: 0x4d6a3a, fog: 0xa9b38f,
    land: [0x6f6c43, 0x5a6e31, 0x4b5b2b, 0x6a7b3b], rock: 0x5b5340 },
  { name: 'The Open Brine', water: 0x1d6fa3, fog: 0xcfe2ee,
    land: [0xead9a8, 0x82b05c, 0x8b8a6a, 0xaaaaaa], rock: 0x8c8577 },
];

export const CITIES = [
  { name: 'Zanzibrass', blurb: 'Coral-stone alleys, brass domes and a clockwork parrot on every balcony.' },
  { name: 'Mombrassa', blurb: 'Teak workshops where the furniture is carved by steam-powered chisels.' },
  { name: 'Dhowbai', blurb: 'Wind-towers, coffee houses and oil derricks that hum lullabies.' },
  { name: 'Sundarbolts', blurb: 'Mangrove mills spinning cotton so fast the tigers wear scarves.' },
  { name: 'Spicekettle', blurb: 'Every chimney smells of cardamom. The ducks are made of rubber. Mostly.' },
  { name: 'Kerguelump', blurb: 'Coal, cabbage and canned soup at the bottom of the world.' },
  { name: 'Brrrabad Station', blurb: 'A brass observatory on the ice, staffed by very serious penguins.' },
];

export const GOODS = [
  { name: 'Spices', emo: '🌶️' },
  { name: 'Textiles', emo: '🧵' },
  { name: 'Teak Furniture', emo: '🪑' },
  { name: 'Coffee', emo: '☕' },
  { name: 'Tea', emo: '🍵' },
  { name: 'Coal', emo: '⛏️' },
  { name: 'Ice Blocks', emo: '🧊' },
  { name: 'Clockwork Parrots', emo: '🦜' },
  { name: 'Canned Food', emo: '🥫' },
  { name: 'Rubber Ducks', emo: '🦆' },
  { name: 'Dates', emo: '🌴' },
  { name: 'Steam Oil', emo: '🛢️' },
];

export const SPECIES = [
  { name: 'Grumpy Cod', emo: '🐟', quip: 'It looks personally offended.' },
  { name: 'Sleepy Sardines', emo: '🐟', quip: 'They didn\'t even wake up.' },
  { name: 'Disco Mackerel', emo: '🪩', quip: 'Still dancing in the bucket.' },
  { name: 'Sandy Flounder', emo: '🐟', quip: 'Both eyes are judging you.' },
  { name: 'Piranha Pal', emo: '🐠', quip: 'Friendly! Do not test that.' },
  { name: 'Mud Catfish', emo: '🐟', quip: 'Whiskers like a retired admiral.' },
  { name: 'Ice Pike', emo: '🐟', quip: 'Cold-blooded. Literally.' },
  { name: 'Pufferfish', emo: '🐡', quip: 'Puffed up with pride.' },
  { name: 'Golden Tuna', emo: '✨', quip: 'Shiny! Worth a fortune somewhere far away.' },
  { name: 'Old Boot', emo: '👢', quip: 'Size 11. No foot, thankfully.' },
  { name: 'Bog Eel', emo: '🐍', quip: 'Slippery, sparky and slightly smug.' },
  { name: 'Snow Crab', emo: '🦀', quip: 'Pinched you twice. Worth it.' },
  { name: 'Narwhal', emo: '🦄', quip: 'The unicorn of the sea is now in your hold. Somehow.' },
  { name: 'Whale', emo: '🐋', quip: 'You caught a WHALE. It\'s… it\'s in the boat now.' },
  { name: 'Giant Squid', emo: '🦑', quip: 'Eight arms, two tentacles, zero chill.' },
  { name: 'Confused Frog', emo: '🐸', quip: 'It fell from the sky and is still processing.' },
];

// Spot kind → atlas icon cell
export const SPOT_KINDS = ['School of fish', 'Bog Eels', 'Snow Crabs', 'Narwhals', 'Whale', 'Giant Squid', 'Floating salvage'];

export const WEATHER = [
  { name: 'Clear skies', emo: '☀️' },
  { name: 'Monsoon Rain', emo: '🌧️', p: 'rain', fog: 0.8, dark: 0.25, waves: 1.4, tint: 0x9aa6b0 },
  { name: 'Cyclone', emo: '🌀', p: 'rain', fog: 0.55, dark: 0.5, waves: 2.6, lightning: true, wind: 18, tint: 0x6f7a84 },
  { name: 'Snowfall', emo: '🌨️', p: 'snow', fog: 0.75, dark: 0.15, waves: 1.0, tint: 0xe6edf2 },
  { name: 'Blizzard', emo: '❄️', p: 'snow', fog: 0.42, dark: 0.3, waves: 1.6, wind: 22, tint: 0xf0f4f8 },
  { name: 'Aurora Madness', emo: '🌌', aurora: true, fog: 1.0, dark: 0.1, waves: 1.0, note: 'Compasses spin, narwhals party.' },
  { name: 'Gear Hail', emo: '⚙️', p: 'gears', fog: 0.85, dark: 0.15, waves: 1.2, tint: 0xc9b99a, note: 'An airship factory sneezed.' },
  { name: 'Sandstorm', emo: '🏜️', p: 'sand', fog: 0.38, dark: 0.15, waves: 1.3, wind: 26, tint: 0xd9a865 },
  { name: 'Heatwave', emo: '🔥', fog: 0.9, dark: -0.1, waves: 0.7, tint: 0xffd9a0, note: 'Ice Blocks are melting!' },
  { name: 'Duck Downpour', emo: '🦆', p: 'ducks', fog: 0.75, dark: 0.15, waves: 1.3, tint: 0xd8d8a0, note: 'The duck factory exploded again.' },
  { name: 'Frog Rain', emo: '🐸', p: 'frogs', fog: 0.75, dark: 0.25, waves: 1.1, tint: 0x8fa070, note: 'Confused frogs in every net.' },
  { name: 'Factory Smog', emo: '🏭', fog: 0.33, dark: 0.3, waves: 0.8, tint: 0x8b8770 },
  { name: 'Great Tea Spill', emo: '🫖', fog: 0.9, dark: 0.0, waves: 1.6, tea: true, tint: 0xd8c0a0, note: 'A clipper spilled its tea. Currents are fast!' },
];

export const UPGRADES = [
  { name: 'Boiler & Paddles', emo: '🔥', stat: 'Top speed', unit: 'kn', vals: [20, 27, 35, 44, 55],
    lv: ['Wheezy kettle', 'Twin boilers', 'Copper turbine', 'Triple-expansion', 'Experimental aether drive'] },
  { name: 'Cargo Hold', emo: '📦', stat: 'Capacity', unit: 't', vals: [6, 10, 16, 25, 40],
    lv: ['Two crates & a dream', 'Extra crates', 'Reinforced hold', 'Shipping container', 'Twin containers'] },
  { name: 'Hull Plating', emo: '🛡️', stat: 'Hull', unit: 'hp', vals: [100, 150, 220, 300, 400],
    lv: ['Weathered teak', 'Iron plates', 'Riveted steel', 'Copper sheathing', 'Gilded brass (and a duck)'] },
  { name: 'Lanterns', emo: '🏮', stat: 'Night sight', unit: 'm', vals: [25, 50, 80, 115, 160],
    lv: ['Candle in a jar', 'Gas lamps', 'Brass searchlight', 'Arc lamp array', 'Tesla beacon'] },
  { name: 'Fishing Gear', emo: '🎣', stat: 'Gear', unit: '', vals: [0, 1, 2, 3, 4],
    lv: ['Bent rod', 'Crab pots & eel traps (eels, crabs)', 'Harpoon cannon (narwhals)', 'Steam crane (whales, squid)', 'Clockwork reel (easier catches)'] },
];

export const BUILDINGS = [
  { name: 'Dry Dock', emo: '🔧', desc: 'Free hull repairs at this port, forever.' },
  { name: 'Counting House', emo: '🏦', desc: 'Passive income: +160 coins per day.' },
  { name: 'Textile Mill', emo: '🧵', desc: 'Weaves 5 crates of Textiles per day into your warehouse.' },
  { name: 'Furniture Workshop', emo: '🪑', desc: 'Carves 3 crates of Teak Furniture per day.' },
  { name: 'Cannery', emo: '🥫', desc: 'Packs 6 crates of Canned Food per day.' },
  { name: 'Clockwork Foundry', emo: '🦜', desc: 'Winds up 2.5 crates of Clockwork Parrots per day.' },
];

export const STATE = {
  X: 0, Z: 1, HEADING: 2, SPEED: 3, HULL: 4, HULL_MAX: 5, CARGO: 6, CAP: 7, TOD: 8, DAY: 9,
  BIOME: 10, WTYPE: 11, WINT: 12, LIGHT_R: 13, MAX_SPEED: 14, NIGHT: 15, VIS: 16,
  LAST_SPECIES: 17, LAST_TONS: 18, DIFF: 19, GEAR: 20, DOCKED: 21, RW_KIND: 22, RW_IDX: 23, RW_AMT: 24,
  LAST_CITY: 25, PENDING_TONS: 26, UPG0: 27, CLOCK: 32, RENOWN: 33,
};
export const SPOT_STRIDE = 8;
export const CITY_STRIDE = 12;
export const MISSION_STRIDE = 9, MAX_ACTIVE = 3, OFFERS = 3;
export const N_SPECIES = 16, N_BIOMES = 7, N_GOODS = 12, N_CITIES = 7, N_BLD = 6, N_UPG = 5;

export const PALETTE = {
  brass: 0xc9a227, brassDark: 0x8a6418, copper: 0xb8693a, verdigris: 0x4f9d8a, iron: 0x3c3a3f,
  ironDark: 0x262427, brick: 0x9c4a35, soot: 0x2b2826, teak: 0x7a4a26, teakDark: 0x5a3519,
  coral: 0xefe6d2, sandstone: 0xd8b27a, white: 0xf4efe2, rust: 0x8d4a2a, canvas: 0xe8dcc0,
  glass: 0xffd27a,
};

export const FUNNY_MISSES = [
  'It got away and took your dignity with it.',
  'The fish winked at you. Then left.',
  'You reeled in… a strong sense of regret.',
  'Close! The fish files a complaint.',
  'Snap! That one\'s telling all its friends.',
];
