# Brass & Bait — Farther Waves

A funny, low-poly, steampunk fishing-and-trading game set on a fictional
industrial-revolution **Indian Ocean**. Sail a googly-eyed paddle-tug between
seven ports, catch fish (and narwhals, and whales…), trade goods, buy port
buildings and survive very weird weather.

Built with **Rust → WebAssembly** (simulation) + **JavaScript / three.js** (rendering & UI).
Runs in the browser on desktops, iPads and phones.

## Run it

Requirements: [Rust](https://rustup.rs) (stable). Nothing else — no Node, no bundler.

```powershell
./build.ps1 -Serve        # Windows
./build.sh serve          # macOS / Linux
```

Open <http://localhost:8080>. Add `-Lan` / `lan` to play on a phone or iPad on the same Wi-Fi.

`web/` is a fully static site (the built `web/core.wasm` is committed), so it can be
hosted as-is on GitHub Pages or any static host.

## Controls

| | Desktop | Touch |
|---|---|---|
| Throttle / steer | W/S + A/D (or arrows) | left-thumb joystick (camera-relative) |
| Orbit camera | drag | right-thumb drag |
| Zoom | mouse wheel | pinch |
| Fish / enter port | E or Space | big brass button |
| Cargo / map | C / M | HUD buttons |

## The world

| Biome | Port | Makes | Weird weather |
|---|---|---|---|
| Coral Coast (Mediterranean) | **Zanzibrass** (start), **Mombrassa** | Clockwork Parrots, Teak Furniture | Monsoon Rain, **Gear Hail** |
| Saffron Desert | **Dhowbai** | Coffee, Dates | Sandstorm, **Heatwave** (ice melts in your hold) |
| Mangrove Mire (swamp) | **Sundarbolts** | Textiles, Tea | **Frog Rain**, Factory Smog |
| Spice Jungle | **Spicekettle** | Spices, Rubber Ducks | Cyclone, **Duck Downpour** |
| Cabbage Tundra | **Kerguelump** | Coal, Canned Food | Snowfall, Blizzard |
| Polar Pumpfields | **Brrrabad Station** | Ice Blocks, Steam Oil | Snowfall, **Aurora Madness** |
| The Open Brine | — | — | Cyclone, **Great Tea Spill** |

Weather has real effects: speed, hull damage, steering wobble, visibility and local prices
(Gear Hail crashes parrot prices, Heatwave makes ice valuable in the desert…).

## Gameplay systems

- **Fishing spots** — white rings with a fish icon; gold rings are specials (Bog Eels,
  Snow Crabs, Narwhals, Whales, Giant Squid) that need better gear. Brown rings are salvage.
  A timing minigame reels them in. Spots deplete and respawn elsewhere.
- **Day / night** — a 5-minute day. Some spots only bite by day or by night (💤 otherwise),
  night specials are heavier, and at night you only see spots within your lantern range.
- **Distance economy** — fish sell **cheap in the biome they were caught** and pay more the
  farther you haul them (up to ×2.4). Goods work the same way: cheap at the port that makes
  them, pricier the farther away. Selling floods a market; prices recover over time.
- **Storage** — every crate and fish has a weight in tons; the hold has a capacity.
- **Port buildings** — in any port: *Dry Dock* (free repairs there), *Counting House*
  (passive income), *Textile Mill*, *Furniture Workshop*, *Cannery*, *Clockwork Foundry*
  (fill that port's warehouse with goods to haul elsewhere). They appear in the town in 3D.
- **Boat upgrades** — Boiler (speed), Hold (capacity), Hull (HP), Lanterns (night sight),
  Gear (unlocks specials). Each level visibly changes the boat: more stacks, containers,
  iron → copper → gilded hull, searchlights, harpoon cannon, steam crane, a golden duck.
- **Damage** — crashing into rocks and storms damage the hull. Sinking means the Pelican
  Salvage Co. tows you to the last port for a fee (your fish escape).
- **Saves** automatically to `localStorage`.

## Architecture & performance

```
core/        Rust simulation → core.wasm (~80 KB, no dependencies, no allocations)
  world.rs   deterministic world gen: 321² height grid, biome Voronoi, islands, ports
  lib.rs     boat physics + coast collision, weather per biome, economy, fishing, buildings, save/load
  data.rs    numeric tables (order mirrors web/js/data.js)
server/      tiny std-only static server with the correct wasm MIME type
web/         index.html, css, js modules (three.js from CDN via importmap)
```

Built for low-end phones and laptops:

- **Zero-copy WASM bridge** — JS reads Rust state through typed-array views over linear
  memory; no bindgen glue, no per-frame allocations or serialisation.
- **Very few draw calls** — each terrain chunk (terrain + all trees/rocks) is ONE merged,
  vertex-coloured mesh; each town is 2 meshes; the boat is 4; all spot icons are 1 `Points`;
  rings, clouds and airships are instanced. A typical frame is ~15–25 draw calls.
- **Flat shading without normals** — normals are derived in the fragment shader, halving
  vertex memory.
- **Lazy streaming** — chunks build near the player (max one per frame) and hide beyond the fog.
- **GPU-only particles** — rain/snow/sand/frogs/ducks/gears, chimney smoke, wake and boat
  smoke are animated entirely in vertex shaders from a shared sprite atlas.
- **One ocean plane** follows the camera; shallows, shore foam and biome water colour come from
  a single baked texture of the Rust height grid; the boat lantern is a shader light pool.
- **Quality presets** (auto-detected, switchable): view distance, ocean resolution, particle
  counts, terrain resolution, vegetation density, AA.
- **Adaptive resolution** — pixel ratio scales with measured FPS against the display's real
  refresh ceiling (so 30 Hz-capped devices aren't over-penalised).
- No shadow maps, no post-processing, no real-time lights besides sun + hemisphere
  (optional boat point light on High).

## Tests

```powershell
cargo test -p fishing_core -- --test-threads=1
```

Covers world sanity (ports in water, islands above it, spots reachable), the fish → haul →
sell loop, trading, building production, dry-dock repairs and save/load round-trips.
