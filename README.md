# Farther Waves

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

### Website (GitHub Pages)

`.github/workflows/pages.yml` runs the Rust tests, rebuilds `core.wasm` and publishes `web/`
on every push to `main`. One-time setup: **Settings → Pages → Source: GitHub Actions**.
The game is then live at `https://<user>.github.io/farther_waves/`.

## Controls

Speed works like a real ship's **engine order telegraph** (World-of-Warships style): pick an
order and the boat holds it — no need to keep a key pressed.

| | Desktop | Touch |
|---|---|---|
| Engine order (Astern · Stop · ¼ · ½ · ¾ · Full) | W / S (or ↑/↓) step it, X = Stop, or click the brass lever | tap the brass lever |
| Rudder | A / D (or ←/→) | left-thumb joystick (point where you want to go) |
| Orbit camera / zoom | drag / wheel | right-thumb drag / pinch |
| Fish / enter port | E or Space | big brass button |
| Fire cannon | F | 💥 button |
| Cargo / map / menu | C / M / Esc | HUD buttons (☰ = menu) |

The menu (☰ or Esc) pauses the game and has Continue, Tutorial, Settings, **English / Español**
and New voyage. Language follows the browser by default and is remembered.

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
- **Contracts** — every port has a notice board of NPCs (4 per port, each with their own
  silly reasons) asking you to *"deliver 6 crates of Coffee to Dhowbai by day 5"* or *"bring
  1.5 t of Bog Eel"*. Up to 3 active at once; deadlines are real; deliveries earn coins and
  **Renown** (which raises future rewards). The golden arrow points to the tracked one.
- **Sharks & pirates** — sharks bite the hull and steal fish; steam pirates ram you and
  plunder coins (more at night, faster as the days go by). Ports are safe harbours. The
  cannon auto-aims (preferring what the camera faces) and shoves them away; they flee.
- **Tutorial** — an 8-step guided first voyage with a golden waypoint arrow; skippable and
  replayable from the menu.
- **Sound** — procedural Web Audio ambience (sea swell, wind, rain, engine chug that follows
  the telegraph, gulls near coasts, night insects) and effects (bells, whistle, cannon, coins,
  splashes). Zero audio downloads; volume/mute in Settings.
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
- **Wave shader** — 4 Gerstner swell trains (the same formula in JS so boats and wildlife ride
  the waves), two scrolling ripple layers from one 128² baked detail texture, fresnel sky
  reflection, sun glitter, subsurface glow on crests, shallow-water caustics, storm
  whitecaps and surf rolling onto beaches. Low preset drops the second ripple layer.
- **Living world for free** — trees, palms, grass and reeds sway in the vertex shader (a
  per-vertex `aSway` weight baked into the merged chunk mesh, plus baked AO at plant bases);
  terrain gets sub-cell detail noise; groves, meadows, flowers, shells, crabs, flamingos,
  kelp, seals… are baked into the same chunk draw call. Gull flocks are one `InstancedMesh`
  (wing flap in the vertex shader); dolphins/orcas and jumping fish are a tiny mesh pool.
- **ACES filmic tone mapping** on every material, sky and ocean included.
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
sell loop, trading, building production, dry-dock repairs, save/load round-trips, contracts
(accept → deliver → save/load → expiry), the Stop order really stopping, and sharks/pirates
(chase → bite → cannon knock-back).

Open the game with `?debug` to get `bb` in the console (`bb.spawn(1)` spawns a pirate).
