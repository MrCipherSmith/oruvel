# Architecture: River-Valley City Builder (working title "Silt and Sun")

> **Changelog**
> - **rev 2 (23 December 2026): consistency fixes.** Amendments assigned by `consistency-report.md` and the Phase 5 gate: own calendar values (C-01); commands can be applied while paused through `applyCommands()` (M-02); render budget relabelled to building instances and rendered figures (M-04); input rule 4 with a scroll-gesture setting, pinch always zooms, four zoom steps (m-06, m-07); a non-hashed `ui` section and a `profile` section in the save envelope (m-02). Wording aligned with the PRD's rev 2 designs where the old working names would contradict it (M-01, n-04): strands and knots instead of ratings, Keepers with yearly Reckonings instead of a favour meter, one works lodge with crew trades instead of guild buildings. No pattern, technology or boundary design changed otherwise.
> - rev 1 (23 December 2026): first version.

> Phase 3 artifact. Input: `stack-decision.md` and the decisions registry. Research date: 23 December 2026.
> Labels: **[VERIFIED]** = confirmed this session by a search excerpt of a primary source (URL in "Sources"); **[FORUM]** = community report, version-specific; **[UNVERIFIED]** = general knowledge, to be confirmed in an M0 spike before it is relied on.
> Research limit: `doc.babylonjs.com`, `developers.cloudflare.com` and `web.dev` could not be opened from this session (hosts outside the allowed network). Facts from those sites come from search-result excerpts, type-declaration files on unpkg, and forum threads.
> Originality rule for this whole document: every rule name, number, table and text below is this project's own and provisional. All numbers are placeholders to be tuned in data files. Nothing is taken from an existing game or from a reimplementation of one.

## Architecture Pattern: Functional core, adapter shell (ports and adapters), organised as a feature-sliced monorepo

**Rationale.** The game has one valuable, long-lived part (the simulation rules) and several replaceable parts (renderer, UI, storage, engine). The simulation is a pure, deterministic state machine: `(state, commands) -> (state, events)`. Everything with side effects (GPU, DOM, IndexedDB, audio, clock) lives in adapters around it. This gives headless tests, replays, save safety, and makes the engine decision after M0 cheap, because only adapters change.

Inside the core, code is sliced by game feature (housing, labour, flood, trade, ...), which is the "pet level: feature-based modules" pattern from the skill matrix.

**Alternatives considered**

| Alternative | Why rejected |
|---|---|
| Engine-centric (game logic in scene objects/components) | Simplest start, but rules become untestable without a GPU, saves depend on engine objects, and the Godot option would mean a full rewrite. |
| Full ECS framework (for example bitecs, miniplex) for everything | Buys flexible composition this game does not need: the entity kinds are few and fixed. Adds a dependency, query-order concerns for determinism, and a second mental model. See D_sim_storage. |
| Client/server split with the sim in a Web Worker from day one | Async boundary, message copies and harder debugging for no measured need at about 1,000 residents. The boundary is designed so the move stays possible. |
| Redux-style immutable state | Copying grid layers every tick is wasteful; mutation inside one `step()` with a hash check gives the same safety. |

## Layer Diagram

```
                +---------------------------------------------------+
                |  apps/game  (composition root, game loop, clock)  |
                +----+--------------+---------------+-----------+---+
                     |              |               |           |
              +------v-----+  +-----v------+  +-----v----+  +---v----+
              | render-    |  |    ui      |  |   save   |  | audio  |
              | babylon    |  | (Preact)   |  |(IndexedDB)|  |        |
              +------+-----+  +-----+------+  +-----+----+  +---+----+
                     |              |               |           |
                     |  read-only SimView, events   |           |
                     |  commands (plain objects)    |           |
                +----v--------------v---------------v-----------v---+
                |            sim-core  (pure TypeScript)            |
                |  state, systems, commands, events, serialize      |
                +-------------------------+-------------------------+
                                          |
                +-------------------------v-------------------------+
                |  content (data files + schemas + compiled ContentDb) |
                +---------------------------------------------------+

 Dev/build side (never in the player bundle unless stated):
   map-tools (generator, validator; validator also used by tests)
   asset-kit + tools/asset-build (recipes -> .glb, atlas, lint, contact sheet)
   tools/origin-check, tools/settler, tools/shots
```

**Dependency direction (enforced by lint, see `tech-bestpractices.md`)**

- `content` imports nothing from the project.
- `sim-core` imports `content` types only. No DOM, no Babylon.js, no Preact, no `Date`, no `Math.random`, no Node APIs.
- `render-babylon`, `ui`, `save`, `audio`, `map-tools` import `sim-core` and `content`. They do not import each other. `ui` never imports Babylon.js; `render-babylon` never imports Preact.
- `apps/game` is the only place that wires adapters together.

## Module Structure

pnpm workspaces, TypeScript project references, `strict` on. Package scope `@rc/*` (placeholder).

```
/
├─ apps/
│  └─ game/                    Vite app: index.html, bootstrap, game loop, PWA registration, dev flags
├─ packages/
│  ├─ content/                 DATA + schemas. No logic beyond validation and compilation.
│  │  ├─ data/
│  │  │  ├─ calendar.json  economy.json  flood.json
│  │  │  ├─ goods/*.json  buildings/*.json  walkers/*.json
│  │  │  ├─ housing-tiers.json  deities/*.json  monuments/*.json
│  │  │  ├─ trade/partners.json
│  │  │  └─ missions/<missionId>/mission.json  own.json  text.ru.json  text.en.json   (what only this mission has and says)
│  │  ├─ maps/<mapId>/map.json + layers.bin        (frozen, curated)
│  │  ├─ text/ru.json  text/en.json                (message catalogues)
│  │  ├─ src/schema/*.ts                           (types + validators)
│  │  └─ src/compile.ts                            (data -> ContentDb, id tables, cross-reference checks)
│  ├─ sim-core/
│  │  └─ src/
│  │     ├─ api/        commands.ts  events.ts  view.ts  index.ts   (the only public surface)
│  │     ├─ kernel/     state.ts  step.ts  scheduler.ts  rng.ts  hash.ts  fixed.ts  calendar.ts
│  │     ├─ grid/       grid.ts  layers.ts  regions.ts  roadGraph.ts  pathfind.ts  desirability.ts
│  │     ├─ entities/   buildings.ts  walkers.ts  stores.ts (struct-of-arrays stores, id allocators)
│  │     ├─ systems/    flood/ farming/ production/ storage/ cartage/ housing/ services/
│  │     │              labour/ population/ finance/ trade/ religion/ monuments/ hazards/
│  │     │              mission/ ratings/ overlays/
│  │     └─ serialize/  encode.ts  decode.ts  (state <-> SaveDoc of the current version)
│  ├─ render-babylon/          scene, camera, terrain chunks, water, instancers, walkers (VAT), ghost, overlays, picking
│  ├─ ui/                      Preact components, signals store, panels, i18n runtime, input map
│  ├─ save/                    envelope, compression, IndexedDB store, migrations, export/import, backup folder
│  ├─ audio/                   Web Audio mixer, SFX bank, music player
│  ├─ map-tools/               generator stages, validator (static + scripted settler), map codec
│  └─ asset-kit/               part generators (pure geometry), recipe types, palette
├─ tools/
│  ├─ asset-build/             recipes -> .glb, atlas, VAT bake, lint, contact sheet
│  ├─ origin-check/            origin-log schema check + "every shipped file has an entry"
│  ├─ settler/                 scripted settler: headless runs, balance and budget reports (CSV/JSON)
│  └─ shots/                   Playwright screenshot runner (agent loop, visual tests)
├─ assets/
│  ├─ recipes/**.json          building/prop/monument recipes (source)
│  ├─ src/                     walker source .glb (CC0 base), Blender scripts, AI image originals, audio originals
│  ├─ built/                   .glb, atlas.png, vat/*.bin   (build outputs, git-ignored or LFS; decided in M0)
│  └─ origin-log/*.jsonl       one record per shipped asset
├─ tests/
│  ├─ scenarios/               headless behaviour scenarios (Node)
│  ├─ replays/                 golden command logs + expected hashes
│  ├─ save-fixtures/           one save per released version
│  └─ e2e/                     Playwright: boot, save/load, screenshots
├─ docs/                       style guide, engine API notes for the agent, ADRs
└─ .github/workflows/ci.yml
```

The dev-only map editor is a module of `apps/game` (`src/dev/mapEdit/`) loaded by dynamic import behind a build flag; it uses `render-babylon` picking and `map-tools`.

## Component Interaction (the core boundary = "API style")

One thread. No network. The boundary is a small, typed, synchronous API made only of plain data, so that it can later cross a Worker or a language boundary.

```ts
// sim-core/api (shape, not final code)
createSim(content: ContentDb, map: MapDoc, mission: MissionDef, seed: number): Sim
loadSim(content: ContentDb, doc: SaveDoc): Sim

interface Sim {
  enqueue(cmd: Command): CommandReceipt      // validated when applied: at the start of the next tick, or by applyCommands()
  applyCommands(): ApplyResult               // rev 2: applies the queue now WITHOUT advancing time; used by the shell while paused
  step(): StepResult                         // advances exactly one tick
  readonly view: SimView                     // read-only accessors over live state, valid until next step()
  serialize(): SaveDoc                       // plain object + typed arrays, current schema version
  hash(): number                             // 32-bit hash of canonical state
}
type StepResult = { tick: number; events: readonly SimEvent[]; rejected: readonly Rejection[] }
type ApplyResult = { tick: number; events: readonly SimEvent[]; rejected: readonly Rejection[] }  // tick is unchanged
```

| Direction | Mechanism | Rules |
|---|---|---|
| UI/renderer -> sim | `Command` objects: `{ kind, ...payload }`, JSON-serialisable | Applied in arrival order at the start of the next tick while the game runs. **While paused (rev 2, finding M-02)** the shell calls `applyCommands()` after enqueueing: the queue is applied at once, the tick counter does not move, no system runs, and only the direct results of the commands change (tiles, buildings, policies, funds) together with the derived layers they dirty. `step()` begins with the same apply routine, so there is one code path. Each command is validated; a rejection returns a reason code (text key), never throws. Accepted commands are appended to the command log with their tick **and their sequence number within that tick**, so a replay reproduces the same state whether a command arrived while paused or running: a replay applies all commands logged for tick T, in sequence order, before stepping from T to T+1. |
| sim -> renderer | `SimView` (typed-array and accessor reads) + per-step `events` + dirty sets (dirty tile rectangles, added/removed/changed building ids) | The renderer keeps its own mirrors (instance buffers, data textures) and updates them only from events and dirty sets. It never scans the whole state each frame, except the walker arrays. |
| sim -> UI | Same `SimView`, sampled into signals by a `ui-bridge` at a fixed low rate (about 4-10 Hz) and on relevant events | Panels read signals. Sim messages carry a text key and parameters, never text. |
| shell -> sim | `step()` calls | Game speed and pause are shell concerns: they change how many `step()` calls happen per real second. They are not commands and are not in the log. While paused the shell makes no `step()` calls and may call `applyCommands()`; the wall clock still never enters the core. |
| save <-> sim | `serialize()` / `loadSim()` | `save` never reaches into state internals. |

**Command vocabulary (initial)**: place building, place road along a path, demolish area, set tax level, set wage level, set labour priority, set goods policy for a storage building, set trade policy per good, open trade route, schedule festival, start/pause monument work, acknowledge mission message, developer commands (flagged; a save that used one is marked).

**Event vocabulary (initial)**: building added/removed/changed state, housing tier changed, walker spawned/despawned, goods delivered, flood phase changed, flood forecast issued, message (key, params, severity, optional tile), goal progress/completed, mission won/lost, festival held, monument stage completed, trade caravan arrived.

**Game loop (in `apps/game`)**

```
accumulator += min(realDelta, 250 ms) * speedFactor
while accumulator >= TICK_MS and stepsThisFrame < MAX_STEPS_PER_FRAME:
    result = sim.step(); route(result.events); accumulator -= TICK_MS
if paused and sim has queued commands:   // rev 2: build, demolish and policy changes take effect while paused
    result = sim.applyCommands(); route(result.events)
alpha = accumulator / TICK_MS            // interpolation factor for walkers and water level
renderer.frame(sim.view, alpha); ui-bridge.sample()
```

`TICK_MS` = 100 (10 ticks per second at normal speed, provisional). Speeds: pause, 1x, 2x, 4x. If steps hit `MAX_STEPS_PER_FRAME` the game slows down instead of spiralling. The wall clock exists only here.

## Simulation Design

### Kernel

- **Fixed tick and calendar.** Time is an integer tick counter. Calendar is data (`calendar.json`). Rev 2 values, derived in the PRD (section 6.2) from this game's own pacing and not from any other game: 40 ticks per day, 24 days per month, ten named months per year in three seasons of unequal length (Swell 3 months, Greening 4, Gathering 3). A year is then 9,600 ticks, 16 minutes at 1x. Season lengths are data, so code must not assume equal seasons or twelve months. All of these are tuning values.
- **Scheduler.** Systems run in one fixed, documented order every tick. Each system has a cadence (every tick, daily, monthly, yearly) and long lists are staggered by `entityId % cadence` so that work is spread evenly and stays deterministic.
- **Arithmetic.** Integers only. All quantities fit in signed 32 bits; fractions use fixed-point helpers in `kernel/fixed.ts` (for example 1/1024 units); multiplication goes through `Math.imul` or checked helpers. No `Math.sin`, `Math.pow`, `Math.sqrt` on floats: curves come from integer lookup tables in content. This rule also makes a port to another language reproduce the same hashes.
- **RNG.** One small seeded generator (for example sfc32 or PCG32 implemented with `Math.imul`), state stored in sim state and in saves. Named sub-streams (flood, events, walker choices, immigration) are derived from the master seed so that adding a random call in one system does not shift another system's sequence.
- **Order stability.** Iteration is always by ascending index in arrays. No iteration over `Map`/`Set`/object keys in rule code. Sorting uses explicit comparators with an id tie-break.
- **Hashing.** `hash()` runs a 32-bit hash (FNV-1a or xxHash32) over the canonical serialisation. Tests compare hashes; dev builds can hash every N ticks to catch divergence early.

### Tile grid and layers

Row-major grid, `index = y * width + x`, map sizes 96x96 to 160x160. Each layer is one typed array in sim state.

| Layer | Type | Owner / update | Notes |
|---|---|---|---|
| `terrain` | Uint8 | map (static; dev edit only) | class enum: land, floodplain, river, rock, dune, marsh ... |
| `height` | Uint8 | map (static) | elevation in steps; river bed lowest |
| `resource` | Uint8 | map; depleting resources change | clay, reeds, stone, ore, game ... |
| `flood` | Uint8 | flood system | 0 = dry, else water depth step this tick; derived, not in map files, stored in saves only as a cache check |
| `fertility` | Uint8 | flood + farming | 0..255; refilled by inundation, spent by harvest |
| `road` | Uint8 | commands | 0 = none, else road type; also plazas later |
| `occupant` | Int32 | buildings store | building id or -1; one entry per covered tile |
| `desirability` | Int16 | desirability system | sum of building stamps |
| `region` | Uint16 | regions system | connected land component id, recomputed when water/road topology changes |
| `overlayScratch` | Uint8 | overlays system | filled on request for the active overlay |

Derived layers (`flood`, `desirability`, `region`) can be rebuilt from the others; a debug check does that and compares.

### Entity storage: struct-of-arrays stores with stable ids (not an ECS framework)

**Choice.** Two hand-written stores, `BuildingStore` and `WalkerStore`, each a set of parallel typed arrays (`kind`, `x`, `y`, `state`, `timer`, `ownerId`, ...) with a generation counter per slot and a free list that always reuses the lowest free index. Kind-specific data lives in small side stores keyed by entity id (houses, producers, storage slots, monument sites). Goods inventories are fixed-width integer arrays indexed by compiled good index.

**Why.**
- The entity kinds are few and fixed (buildings, walkers, plus city-level singletons). Flexible component composition, the main benefit of an ECS, is not needed.
- Typed arrays serialise, hash and diff trivially, which serves the two promoted goals (saves, determinism).
- Lowest-free-index allocation plus ascending iteration gives a stable order with no framework rules to learn.
- The renderer can read walker arrays directly for interpolation without copies.
- No dependency whose internals could change iteration order between versions.

**Cost accepted.** Adding a field means touching the store, the serialiser and a migration. That cost is wanted: it forces every state change through the save discipline.

### Walkers

Two behaviours, one store.

| Behaviour | Used for | Movement | Effect |
|---|---|---|---|
| **Patrol walkers** | service providers sent out by a service building (water carrier, healer, tutor, shrine-keeper, warden, vendor ...; final list is content) | Leave the building onto the adjacent road; at each junction pick the next road tile with the seeded RNG, biased away from recently visited tiles; a step budget from the walker definition; then return by shortest path | Each step, every house (or building) within a small radius of the walker gets its timer for that service refilled. Coverage is a timer per house per service that decays each tick. |
| **Destination walkers** | carters moving goods, buyers fetching goods for a vendor building, migrants, trade caravans and boats, monument labour gangs, festival processions | Path from A to B on the road graph (or on open land / water for kinds that allow it) | Deliver cargo, occupy housing, trade, add labour to a site |

Players shape patrol coverage with road layout; a later content option is a "gate" road piece that patrol walkers do not pass. That is a genre-standard idea expressed in own terms; whether to include it is a PRD decision.

**Pathfinding.**
- Roads form a graph compressed to junction nodes; A* runs on that graph with an integer heuristic. Off-road kinds use grid A* limited to their `region`.
- A `roadVersion` counter invalidates a small path cache keyed by (from node, to node).
- "Nearest building that accepts X" queries use a multi-source breadth-first search on the road graph, cached per good per `roadVersion`.
- Requests go into a queue with a per-tick budget, processed in walker-id order, so a burst never stalls a tick and results stay deterministic.
- Walker position in state is `(fromTile, toTile, progress)` in integer sub-steps; the renderer interpolates.

### Housing evolution

- A house lot has a `tier` (index into `housing-tiers.json`), residents, a goods larder, and service timers.
- Each tier definition lists: capacity, minimum desirability, required water access level, required services (set), required goods with consumption per resident per month, required variety counts (for example "any 2 food kinds"), tax yield, workforce ratio.
- Evaluation runs monthly per house (staggered). If all requirements of the next tier hold, a "rising" timer counts; if a requirement of the current tier fails, a "falling" grace timer counts. Timers give hysteresis so that houses do not flicker.
- The UI can ask the core "what is missing for the next tier" for any house; the answer is a list of requirement keys. This is the main teaching tool for a casual player.
- Vacant capacity draws migrants; lost capacity sends residents away. Rates depend on city mood (a derived integer score from employment, food, taxes, wages and services).

### Labour pool and employment

- Workforce = sum over houses of `residents * tier.workforceRatio` (fixed-point).
- Every employing building has `workersNeeded`. Demand is filled from one city-wide pool by priority category (player-adjustable order), then by building id. A building must have road access to count.
- `efficiency = staffed / needed` scales production rate, patrol frequency and so on.
- Unemployment and labour shortage feed city mood and migration. Wage level and tax level are player commands.
- A city-wide pool (instead of labour-seeking walkers) is a deliberate simplification for a casual audience; it can be made local later without changing the boundary.

### Production chains, storage and cartage

- `goods/*.json` defines goods (id, category: food, material, crafted, luxury; stack unit; base price).
- A producer building definition has: inputs per cycle, outputs per cycle, cycle length in ticks, site requirement (for example adjacent resource tile, floodplain, riverbank), input and output buffer sizes.
- When an output buffer reaches a threshold the building sends a carter (destination walker) to the nearest building that accepts the good: first a consumer workshop that requests it, then a storage building with free space and an accepting policy.
- Storage buildings have slots and a per-good policy (accept, refuse, keep at most N, empty out). Granaries and general yards are just storage definitions with different accepted categories.
- Distribution to houses: a vendor building sends a buyer to storage for goods, then its patrol vendors fill the larders of houses they pass.
- Chains are pure data: adding a chain means adding goods and building definitions, no code.

### Yearly flood cycle and floodplain farming

- `flood.json` holds an integer curve of river level over the year and the distribution of yearly flood strength.
- At a fixed month the flood system rolls next year's strength from the flood RNG stream and emits a forecast event (the accuracy of the forecast message is a tuning value).
- Each tick the river level comes from curve x strength. A floodplain tile is flooded when `height <= level`. The `flood` layer stores the depth step; the renderer animates between ticks.
- Fertility on a floodplain tile is refilled according to how long and how deep it was inundated; a weak flood reaches fewer tiles, a very strong one may reach low-lying ordinary land (damage rules are content and a PRD decision).
- Floodplain farms are buildings that tolerate flooding. They are idle while flooded, grow during the growing season if staffed, and yield once at harvest in proportion to tile fertility and staffing. Dry-land farms depend on irrigation reach (a later feature flag; P2 after release 1.0 by D_scope_1_0). A floodplain farm may be a drawn rectangle of variable size that counts as one building (PRD 7.3).
- Buildings other than flood-tolerant ones cannot be placed on floodplain tiles; roads on floodplain are allowed and are unusable while under water.

### Trade

- `trade/partners.json`: partner settlements on a simple world map with route kind (land or river), opening cost, goods offered and wanted with yearly quotas and prices.
- An open route spawns caravans or boats (destination walkers) at the map entry point; they visit storage yards or a dock building, trade within quotas and the player's per-good policy (import up to N, export above N), then leave.
- Money, quotas and prices are integers; price changes arrive only through mission events.

### Religion and festivals

- Deities are content (`deities/*.json`): an own invented pantheon. Rev 2 (PRD 5.2, 7.7): four Keepers, three tied to a season and one to the turning of the year.
- Rev 2: each Keeper has a small integer **bond** (0..5). It changes once a year at that Keeper's Reckoning day from three yes/no predicates evaluated by the core (worship coverage over the Keeper's span, a yearly offering held in the Keeper's sanctuary, a feast held). There is no continuous favour meter.
- Bond levels switch steady effects on and off from the shared effect vocabulary (the same one mission events use): production bonus, forecast or flood modifier, mood change. Nothing is random and nothing is destroyed or taken away. A mission may offer a "founding vow": a yearly duty predicate plus a benefit effect, both from the shared vocabularies.
- A festival (the PRD's "feast") is scheduled by command, starts at the Keeper's sanctuary building, consumes goods and funds, takes preparation time, then fires on a date with a visible procession.

### Monuments

- `monuments/*.json`: footprint, ordered stages. Each stage lists materials required, labour units required, and which slice of the visual model it reveals.
- A monument is a building in "site" state. Material is delivered by carters from storage (large blocks may need a special hauler kind). Rev 2 (PRD 7.8): labour is applied by work crews sent from one building kind, the works lodge; each stage has a type (earthwork, lifting, finishing) and only crews of the matching trade add labour; the hauler of large blocks is a crew of the lifting trade.
- Stage progress = `min(materialDelivered / needed, labourApplied / needed)`; a stage completes when both are full; the last stage flips the building to "complete", which mission goals can test.
- The renderer shows progress by the recipe's `progress` parameter (pre-baked into N stage meshes).

### Mission goals and scripted events

- `mission.json`: map id, start year and funds, allowed building ids, starting trade partners, goals, events.
- Goals are declarative predicates combined with all/any: population at least N, a strand with at least N knots tied or a named knot tied (rev 2: the PRD replaces percentage ratings by three "strands", each a count of named yes/no "knots" defined in `strands.json` with the same predicate vocabulary), monument complete, stock of good at least N, housing tier share, funds, promises kept at least N, optional deadline.
- Events are `{ trigger, effects[] }`. Triggers: date, condition predicate, random within a window (mission RNG stream). Effects come from the shared vocabulary: show message, modify flood strength, open or close a route, change a price, request goods with a deadline and reward, change migration, grant funds.
- No embedded scripting language. If a mission needs something new, add an effect type in code with a test.

### Overlays

- The UI sets an active overlay (a UI state, not a command). The renderer asks `view.overlay(kind)` and gets either a per-tile Uint8 layer (desirability, fertility, flood reach, water access) or a per-building value (service coverage timers, hazard level, staffing, problems).
- Per-tile overlays are uploaded as a data texture and blended in the terrain shader. Per-building overlays tint building instances and hide or flatten irrelevant buildings.

## Determinism and Testing

| Layer | What | Where it runs |
|---|---|---|
| Unit | fixed-point helpers, RNG, grid ops, pathfinding, each system's rules | Vitest in Node |
| Determinism | same seed + same command log gives the same hash at every checkpoint; run twice in one process and once per CI Node version | Vitest in Node |
| Replay | golden command logs in `tests/replays/` with expected hashes; an intended rule change regenerates them in the same pull request, with the reason in the commit | Vitest in Node |
| Save | `serialize -> load -> continue N ticks` equals an uninterrupted run (hash); every fixture in `tests/save-fixtures/` loads through migrations and steps 1,000 ticks | Vitest in Node (IndexedDB parts with `fake-indexeddb` [UNVERIFIED package choice] and one Playwright test in a real browser) |
| Scenario | scripted behaviour checks: "a house with water and food rises one tier", "a weak flood leaves the high floodplain infertile", "a monument stage completes when materials and labour arrive" | Vitest in Node, using a small scenario DSL (`given map, do commands at ticks, expect predicates`) |
| Balance | `tools/settler`: run a scripted or bot-played city for N years across M seeds; output CSV of population, funds, food stock, tier histogram; flag runs outside target bands | Node, on demand and nightly optional |
| Map validation | static checks and the scripted settler on every frozen map | Vitest in Node |
| Content | schema validation, cross-references, every text key present in `ru.json` | Vitest in Node |
| Visual | Playwright in headless Chromium: boot a fixed save, fixed camera, paused sim, fixed time uniform; `toHaveScreenshot` with tolerance; baselines made on the CI image | CI and agent sandbox |
| Smoke e2e | boot, place a road and a house, save, reload, load | Playwright |

Notes
- Headless Chromium WebGL uses software rendering: `--use-gl=angle --use-angle=swiftshader-webgl --enable-unsafe-swiftshader` per Chromium's SwiftShader document [VERIFIED excerpt]. Screenshot baselines differ between machines, so they are generated only on the CI container [SECONDARY]. Confirmed in spike S4.
- Screenshot tests need a deterministic render: no wall-clock animation (time uniform set by the test), fixed canvas size and device pixel ratio 1.
- The command log plus the starting seed is also the bug-report format: "export bug bundle" writes the save, the log since the last save, and the local message log into one file.

## Rendering (provisional engine: Babylon.js 9.x, WebGL2 baseline)

### Camera
- `ArcRotateCamera` in `Camera.ORTHOGRAPHIC_CAMERA` mode. Zoom changes `orthoLeft/Right/Top/Bottom` (left and bottom negative), derived from one `orthoSize` value and the canvas aspect ratio [FORUM: standard usage; several threads].
- Tilt (`beta`) fixed (about 55-60 degrees from vertical, final value in the style guide). Heading (`alpha`) takes four values, 45 degrees + k x 90 degrees, with a short eased turn. Built-in camera inputs are removed; a custom input handles pan (drag, edge, keys), zoom (wheel or pinch deltas accumulated into four fixed zoom steps) and rotate (keys, buttons). Zoom steps are chosen so that texels and outlines stay crisp.
- Pan is clamped to the map bounds.

### Scene content and techniques

| Content | Technique | Notes |
|---|---|---|
| Terrain | One mesh per 32x32-tile chunk built from `height` and `terrain`; vertex colours or palette UVs; rebuilt only when the map changes (dev edit) | 160x160 map = 25 chunks; chunks are frustum-culled |
| Ground state (wetness, fertility, overlay, grid lines) | One or two map-sized data textures (R8/RGBA8), updated with `texSubImage` for dirty rectangles; sampled in the terrain shader by world position | No per-vertex updates when the flood moves |
| Water and flood | One water mesh over the river and floodplain; vertex shader sets height from a `waterLevel` uniform interpolated between ticks; fragment shader computes depth = level - terrain height from a height texture, giving shoreline colour, foam line and alpha without a depth pre-pass; gentle scrolling normal/noise | The library water material (reflection/refraction render targets) is not used: too costly for the budget |
| Roads | Chunked merged meshes per 32x32 tiles, rebuilt on change of that chunk (auto-tiling by neighbour mask) | Could also be thin instances of 16 tile pieces; decide in S1 |
| Buildings | One source mesh per (building kind, variant, stage); all placed copies are **thin instances**: one draw call per source mesh | See thin-instance rules below |
| Walkers | One low-poly mesh per body type + **baked vertex animation texture**; thin instances with a per-instance animation attribute | See VAT rules below |
| Props/trees | Thin instances per prop mesh, static buffers | |
| Carried goods, tools | Extra thin-instanced prop meshes positioned from the walker arrays (a fixed offset per clip), not bone attachments | Bone attachments do not exist in VAT |
| Placement ghost | A small pool of ordinary meshes with a translucent tint material; green/red by validity from `view.canPlace()`; footprint tiles highlighted through the overlay data texture | |
| Selection | Outline by tint + footprint highlight; no post-process outline in the baseline | |
| Lighting | One directional sun + hemispheric ambient. Baseline shadows: none or blob/contact decals; optional single shadow map refreshed only when buildings change or the camera rotates (static shadow) | Decided by S1 numbers |
| Post-processing | None in the baseline (no SSAO, bloom, depth of field). Optional FXAA only if budget allows | |

### Thin-instance rules
- API confirmed from the 9.x type declarations: `thinInstanceSetBuffer(kind, buffer, stride?, staticBuffer?)`, `thinInstanceBufferUpdated(kind)`, `thinInstanceCount`, `thinInstanceRefreshBoundingInfo(forceRefreshParentInfo?, applySkeleton?, applyMorph?, applyBakedVertexAnimation?)` [VERIFIED: unpkg `.d.ts` excerpts].
- Each instancer owns a pre-sized `Float32Array` (capacity grows by doubling). Add/remove = write or swap-remove in the array, set `thinInstanceCount`, call `thinInstanceBufferUpdated("matrix")`. `thinInstanceSetBuffer` is called only at creation and on capacity growth; calling it per frame has been reported to leak GPU memory [FORUM].
- A thin-instanced mesh is culled as one object: all instances draw or none [UNVERIFIED this session; stated in Babylon docs from memory]. For a top-down city view this is acceptable; if S1 shows waste at close zoom, instancers are split per map quadrant.
- Bounding info is not refreshed automatically after buffer updates [FORUM]. Instancers call `thinInstanceRefreshBoundingInfo` after structural changes, or set `alwaysSelectAsActiveMesh = true` for meshes that span the map.
- Picking never uses mesh picking on instances. The pointer ray is intersected with the terrain height field to get a tile; the tile's `occupant` gives the building; walkers are picked by a screen-space distance test over the walker arrays.
- Per-instance extras (tint, overlay value, construction progress) use one custom instance attribute, registered once.

### Baked vertex animation (VAT) rules
- Built-in classes: `VertexAnimationBaker` (bakes a skinned mesh's clips into a texture) and `BakedVertexAnimationManager` (plays them in the vertex shader) [VERIFIED: files present in `@babylonjs/core` 9.18 on unpkg; docs page "Baked Texture Animations" exists with a "VATs for thin instances" section, seen as excerpt only].
- For thin instances the per-instance buffer must be named exactly `bakedVertexAnimationSettingsInstanced` [FORUM, confirmed fix]; it carries four floats per instance (start frame, end frame, time offset, frames per second) [UNVERIFIED this session].
- Known pitfalls to test in S1: instances stuck in the first pose when the set-up order is wrong [FORUM]; a GLB with several sub-meshes must be merged into one mesh sharing one skeleton before baking [FORUM]; bounds of animated thin instances are refreshed on the CPU and are costly, so walker meshes use `alwaysSelectAsActiveMesh` [FORUM]; float or half-float texture support for the VAT on WebGL2 in Safari [UNVERIFIED].
- Bake timing: M0 bakes at load time (simplest path that the docs describe). If load time exceeds the budget, baking moves to `tools/asset-build` (run in headless Chromium) and the game loads the baked data; the baker has JSON serialisation helpers [UNVERIFIED this session].
- No clip blending. Clip changes are instant with a random time offset per walker. At isometric zoom this is not visible.
- Fallback if VAT cannot be made reliable: rigid-part walkers (boxes animated by per-instance matrices from code).

### Render budget (target: mid-range Apple Silicon laptop, integrated GPU, 8 GB, high-density display)

Provisional numbers; S1 confirms or revises them.

| Budget | Target |
|---|---|
| Frame rate | at least 30 fps at all times in the reference scene below; aim 60 fps |
| Reference scene (rev 2 label; was "the 1,000-resident mark") | up to 1,000 building instances **including beautification**, up to 300 rendered walker **figures** (a crew of six is six figures), 160x160 terrain. This is the contract. Residents are a simulated number and are not part of it; campaign goals reach 3,500 residents inside it (D_population). G1's "about 1,000 residents" is a floor this scene exceeds. |
| Draw calls per frame | at most 200 (aim under 120) |
| Triangles on screen | at most 600k (aim under 300k) |
| Building mesh | 150-1,500 triangles depending on footprint; monuments up to 8k |
| Walker mesh | at most 500 triangles, one material |
| Materials | 4 shared: palette-lit (buildings, props), terrain, water, walker-VAT. Plus ghost and UI-in-world. |
| Textures | one palette, one 1024 or 2048 detail atlas, map data textures, VAT textures; under 64 MB GPU memory total |
| Render resolution | device pixel ratio capped (start at 1.5 on high-density displays, user setting "sharp/balanced/fast") through the engine's hardware scaling level |
| Sim cost | average tick under 4 ms, worst tick under 12 ms in the reference scene and in the PRD's mission 8 reference city |
| JS heap | under 300 MB; no per-frame allocations in the render loop or the tick |
| Load | cold start to main menu under 5 s on broadband; continue-to-city under 5 s |
| Idle behaviour | when paused with no camera motion and no animation, render at a reduced rate to keep the laptop cool |

## UI (HTML/CSS overlay, Preact + signals)

- **Layering.** `<canvas>` fills the window. Above it, one `#ui-root`. The root has `pointer-events: none`; every panel, bar and button has `pointer-events: auto`. So pointer events over free space reach the canvas, and events over UI never do.
- **Input routing.** One `InputRouter` in `apps/game` owns pointer capture, wheel and keyboard. Rules: (1) a modal layer on the stack takes everything; (2) if focus is in a text field, game hotkeys are off; (3) pointer down on the canvas captures the pointer until release, so a drag that crosses a panel continues; (4) wheel over a scrollable panel scrolls the panel; elsewhere it follows the setting "scroll gesture" (rev 2, D_trackpad): **zoom** or **move view**, with the default chosen from the player's device; a pinch (on the web route a wheel event with `ctrlKey` set) always zooms; wheel deltas are accumulated so that one flick with inertia moves one zoom step; (5) Escape closes the top layer, then cancels the active tool, then opens the menu. Hotkeys come from one table (remapping by the player is P2) keyed by `KeyboardEvent.code` (layout-independent, important with a Russian keyboard layout).
- **Tools.** The current tool (inspect, build X, road, demolish, dev-edit) is a UI state machine. Tools turn pointer gestures on tiles into commands and into ghost previews. Validity for previews comes from the core (`view.canPlace(kind, x, y, rotation)`), so UI and rules never disagree.
- **State.** `ui/store` holds signals: (a) sampled sim values (funds, population, date, stocks, ratings, selected building details) written by the `ui-bridge`; (b) pure UI state (open panels, tool, overlay, settings). Components never call the sim directly; they call action functions that enqueue commands.
- **Panels (own layout, designed in the PRD/design phase; listed here only as functional inventory).** Top status bar (funds, population, date, speed controls); build menu by category with cost and one-line description; building inspector (state, staffing, stock, problems, "what is missing"); house inspector (tier, needs met/missing); overview screens for labour, food and goods, trade, worship, ratings, population, finances; overlay picker with legend; mission briefing and goals tracker; message log with "go to location"; world trade map; monument progress; save/load/export/import; settings (language, render quality, sound, hotkeys); update-ready toast; first-run storage notice.
- **Styling.** Plain CSS with custom properties for the theme (colours, spacing, font sizes), one file per component (CSS Modules). No CSS framework. Sizes in `rem` with a UI scale setting. The UI theme follows the same palette as the 3D style guide.
- **Text.** Catalogues `text/ru.json` (source of truth, first), `text/en.json` (kept structurally complete; may hold placeholders until translated). Keys are stable dotted ids (`building.kiln.name`). A tiny formatter supports `{name}` parameters and plural selection with `Intl.PluralRules("ru")` categories `one/few/many/other`, plus `Intl.NumberFormat` for numbers and money. Content data files hold only text keys. The sim emits keys and parameters.
- **Fonts.** One or two self-hosted WOFF2 families with full Cyrillic under the SIL Open Font License, subset to Latin + Cyrillic, declared with `font-display: swap` and preloaded; candidates to evaluate in the design phase: PT Sans / PT Serif, Noto Sans / Noto Serif, Inter, Golos Text [licences UNVERIFIED this session; each goes in the origin log with the licence file]. No web-font CDN (offline play, privacy).
- **Accessibility floor.** Keyboard reachability of all panels, visible focus, text contrast at least WCAG AA, no information by colour alone in overlays (use ramps plus legends), pause available at all times.
- **In-world labels** (if any) are DOM elements positioned from projected coordinates, not canvas text.

## Saves ("database" layer)

### Document model

```
SaveEnvelope {
  format: "rcsave"            // constant
  saveVersion: number          // schema version of payload, integer, +1 per change
  gameVersion: string          // build that wrote it
  contentVersion: string       // content data hash
  missionId, mapId, seed, tick, calendar label, population, playtime
  createdAt, slotKind: "auto" | "manual" | "checkpoint" | "export"
  flags: { devCommandsUsed: boolean }
  payloadEncoding: "gzip" | "none"
  payloadHash: number          // hash of the uncompressed payload bytes
  payload: ArrayBuffer         // encoded SaveDoc (simulation state only; the only hashed part)
  ui?: { camera, heraldLog, lastLens }        // rev 2 (m-02): interface section. NOT simulation state, NOT in payloadHash or sim hash;
                                              // optional; a missing or damaged ui section never makes a save unreadable
  profile?: { campaignProgress }              // rev 2: only in exported files; merged into the profile store on import, never lowers progress
}
SaveDoc (decoded) {
  idTables: { buildings: string[], goods: string[], walkers: string[], ... }  // content string ids in index order
  grid: { width, height, layers: { name -> typed array } }
  buildings: { columns: { name -> typed array }, side stores }
  walkers:   { columns ... }
  city: { funds, rng state, mood, strands and knots, promises, labour priorities, policies ... }
  systems: { flood, trade, religion, monuments, mission ... }
  commandLogTail?: Command[]   // optional, for bug bundles
}
```

- **Id tables.** State stores numeric indices into the content tables; the save stores the string ids for those indices. On load, indices are remapped to the current content. Content can then be reordered or extended without a migration. Removing or renaming a content id requires a migration.
- **Encoding.** A small binary container: JSON header describing sections (name, type, byte offset, length) followed by raw typed-array bytes; little-endian. Compressed with `CompressionStream("gzip")` when available, else stored raw (`payloadEncoding` says which) [availability in the player's Safari UNVERIFIED; S3].

### Storage and safety

- **IndexedDB**, database `rc`, object stores: `saves` (key = slot id, value = envelope with payload as `ArrayBuffer`), `meta` (settings, slot index, last-known-good pointer). One readwrite transaction per save covering both stores, so a save is all-or-nothing.
- **Slots.** 3 rotating autosaves (written to the oldest), 1 "start of year" checkpoint ring of 3, unlimited manual saves (soft cap with a warning), 1 quick-save.
- **When.** Autosave every N minutes of unpaused play (default 5), at the start of each game year, on `visibilitychange` to hidden and on `pagehide`, before applying an app update, and before loading another save.
- **Persistence.** On first run, after a user gesture, call `navigator.storage.persist()` and store the result; show the result in Settings; if it is `false`, show a one-time notice recommending the installed app and the export button. Browsers decide by their own heuristics: WebKit grants based on signals such as being opened as a Home Screen/Dock web app [VERIFIED excerpt, WebKit "Updates to Storage Policy"]; Chromium treats it as a permission decided by engagement/installation heuristics without a prompt [SECONDARY, web.dev excerpt; exact criteria UNVERIFIED]. `navigator.storage.estimate()` is checked before each save; under a threshold the game warns.
- **Export/import.** "Export" writes the envelope as a `.rcsave` file through a download link (and through the File System Access API save picker where present). "Import" reads a file, verifies, migrates, and stores it as a new manual slot; it never overwrites.
- **Backup folder (Chromium only, optional).** The player picks a folder once; the directory handle is kept in IndexedDB; each autosave is also written there. Permission may need re-granting after a restart [UNVERIFIED; S3].
- **Corruption handling.** On load: check `format`, version range, `payloadHash`, section bounds, then run core invariants (grid sizes, id ranges, occupant consistency). On failure: do not delete; mark the slot as "damaged", offer the newest older autosave or checkpoint, and offer "export damaged save" for diagnosis. A save newer than the running game (`saveVersion` too high) is refused with a clear message and left untouched.
- **Write verification.** After each save transaction completes, read back the envelope header and compare the hash for the first save of a session and for every manual save.

### Versioning and migrations

- `saveVersion` is a single integer. Each change to the SaveDoc shape adds `migrations/vN_to_vN+1.ts`: a pure function on the decoded document. Loading runs the chain. Migrations are never edited after release.
- Every release tag adds a fixture to `tests/save-fixtures/` produced by a scripted city of that release. CI loads all fixtures with the current build.
- Rule changes that do not change the shape need no migration, but replays from old versions are not expected to reproduce; only saves are.
- Maps and settings have their own small version fields and the same migration pattern.

## Asset Pipeline

```
assets/recipes/*.json ──► asset-kit (parts -> geometry) ──► tools/asset-build ──► assets/built/*.glb
                                  ▲                               │  ├─► atlas.png, palette.png
docs/style-guide.md (rules) ──────┘                               │  ├─► lint report
assets/src/walker (CC0 base + Blender script) ──► walker.glb ─────┘  ├─► contact sheets (PNG)
AI images (UI art, concepts, detail textures) ──► quantise to palette ─► ui/ and atlas
                                                                     └─► origin-log check
```

- **Kit of parts (`asset-kit`).** Pure TypeScript functions that return geometry (positions, normals, palette UVs, indices) for parts: wall block, battered wall, flat roof with parapet, column, pylon, stair, doorway, awning, storage jar, palm, reed clump, obelisk, stepped block and so on. Parts take dimensions in grid units, palette slot names and a seed. No engine imports, so the same code runs in Node and in the dev preview.
- **Recipes.** A recipe is a data file: footprint, list of part placements, palette slots, variants (housing tiers), `progress` slices (monument stages), attachment points (smoke, flag, door tile). Recipes are validated against a schema.
- **Bake.** `tools/asset-build` evaluates recipes and writes `.glb` with glTF-Transform's `Document` and `NodeIO.write()` in Node [VERIFIED excerpt: gltf-transform.dev NodeIO]. Babylon's own exporter under `NullEngine` is avoided: forum reports describe empty output or failures, including a regression in v9 [FORUM].
- **One material rule.** All buildings and props use one "palette-lit" material. Colour comes from UVs pointing into a small palette texture (one texel block per palette colour) or from vertex colours; S2 picks one. Optional detail (brick courses, wear, painted bands) comes from one shared detail atlas, blended by a second UV set.
- **Style guide rules (`docs/style-guide.md`, written in S2; rule categories fixed here).**
  - *Scale*: 1 tile = 1 world unit; a storey height and door height fixed in units; walker height fixed relative to a storey.
  - *Proportions*: slightly exaggerated vertical scale and chunky details so silhouettes read at the farthest zoom; minimum feature size stated in units; no feature thinner than about one screen pixel at default zoom.
  - *Palette*: one fixed palette of 32-48 colours with named slots (mud-brick light/mid/dark, lime wash, sandstone, granite, wood, reed, linen, water shades, vegetation shades, accent paints); recipes reference slot names, never raw colours.
  - *Texel density*: one value for the detail atlas (provisional 64 texels per world unit) with a tolerance of +/- 25%; palette-only surfaces are exempt.
  - *Shading*: one sun direction, one ambient; no baked lighting or ambient occlusion in textures; soft vertex-normal shading with hard edges at 90-degree corners.
  - *Geometry*: triangle budget per footprint size; origin at the footprint's reference corner on the ground plane; +Y up; front faces the default road side; no hidden bottom faces.
- **Texture atlas.** One detail atlas built by the tool from source tiles (AI-generated or code-drawn), quantised to the palette, padded, with a JSON index. UI icons use a separate SVG or PNG sprite set outside the 3D atlas.
- **Asset lint (CI).** For every `.glb`: triangle count within budget; bounds inside the declared footprint and height limit; origin and axes correct; only the approved material; all colours in the palette; texel density within tolerance; no embedded textures other than atlas references; file size limit.
- **Contact sheet.** `tools/shots` renders every asset from the game camera under the game light into one image per category for human or model review.
- **Walkers.** Source: CC0 rig and clips; mesh restyled by a Blender Python script run headless; export `.glb`; clips listed in a small JSON (name, frame range, fps, loop). VAT baked as described under Rendering.
- **Origin log.** `assets/origin-log/*.jsonl`, one JSON object per line, one per shipped file (or per generated family with a path glob for kit outputs).

```jsonc
{
  "id": "bld.kiln.a",                    // stable id
  "paths": ["assets/built/buildings/kiln_a.glb"],   // file(s) or glob covered
  "kind": "mesh | texture | ui-image | font | audio | music | text | map | animation | data",
  "method": "code | blender-script | ai-image | ai-3d | ai-audio | cc0 | ofl-font | own-manual",
  "source": "assets/recipes/buildings/kiln.json @ <commit>",   // script/recipe path + commit, or source URL
  "tool": "asset-build 0.3.0",           // tool or model name exactly as the vendor/user states it
  "toolVersion": "…",
  "prompt": null, "seed": null,          // for AI outputs: prompt text or file path, seed if any
  "licence": "own-work | CC0-1.0 | OFL-1.1 | ai-terms:<service>:<plan>",
  "licenceUrl": null, "licenceReadOn": "2027-01-15",
  "author": "name or handle of the human who made or accepted it",
  "date": "2027-01-15",
  "humanEdits": "none | description",
  "originalityCheck": { "by": "…", "on": "2027-01-15", "note": "not modelled on a specific existing work" }
}
```

- **CI origin check (`tools/origin-check`).** (1) Every file in the production bundle that is not code (meshes, images, fonts, audio, catalogues, maps) matches exactly one log record by path or glob. (2) Every record validates against the schema. (3) `licence` is in the allow-list. (4) Every record's paths exist (no stale records). (5) AI and CC0 records have `licenceUrl` and `licenceReadOn`. Any failure fails the build.

## Map Pipeline

- **Format.** `maps/<mapId>/map.json` (metadata: `mapVersion`, id, name key, width, height, seed, generator version and parameters, entry/exit points, river control points, layer table with offsets and a hash) + `layers.bin` (raw little-endian typed arrays: `height`, `terrain`, `fertility` base, `resource`, optional `decor`). Flood is never stored. The codec lives in `map-tools` and reuses the save container code.
- **Generator stages (all seeded, integer or table-driven, each stage a pure function with its own RNG sub-stream).**
  1. Base height field from layered value noise.
  2. River: a meandering spline from one edge to another; carve bed and banks.
  3. Floodplain: tiles within a height band above river level and within a distance band.
  4. Terrain classes: rock on steep or high tiles, dunes at the far margins, marsh pockets.
  5. Base fertility by terrain class and distance to the river.
  6. Resources by constrained scatter with per-mission quotas and minimum distances.
  7. Entry and exit points on map edges with a guaranteed land corridor.
  8. Decor (trees, rocks) for the renderer only.
- **Validator (headless, used by tests and by the generator loop).**
  - *Static*: largest connected buildable region at least N tiles; floodplain tile count within range; each required resource present and land-reachable from the entry point; river continuous edge to edge; a clear rectangle for the mission's monument footprint; entry and exit connected; no isolated single-tile pockets above a limit.
  - *Dynamic*: a scripted settler (a fixed list of placement heuristics) plays for a few game years through the normal command API and must reach a food surplus and a population threshold. The settler doubles as the balance bot.
- **Curation.** `pnpm map:gen --mission m03 --count 200` produces candidates, drops failures, ranks by simple scores, and writes top candidates with preview images. The developer picks one, optionally touches it up in edit mode, re-validates, and commits it as frozen. A frozen map is never regenerated; its hash is recorded in the mission file.
- **Dev-only edit mode.** Loaded by dynamic import only when `import.meta.env.DEV` or a build-time flag is set, so it is absent from the player bundle. Brushes for height, terrain, fertility and resources; river control-point handles; flood preview slider; "validate" and "save map" (download or dev-server write).

## Build and Deploy

- **Vite** as dev server and bundler (current stable at project start, pinned [version UNVERIFIED]). Reasons: first-class TypeScript and ESM, fast reload for agent loops, static output, a maintained PWA plugin, and it is what Vitest builds on. Alternative considered: esbuild alone (no PWA/HTML pipeline) and Webpack (slower, more configuration); neither brings a benefit here.
- Babylon.js is imported per module from `@babylonjs/core/...` paths (no barrel import) so tree-shaking works; dev-only tools (Inspector, map editor) are dynamic imports.
- **PWA.** `vite-plugin-pwa` with `registerType: "prompt"` (the plugin's default) and the `virtual:pwa-register` module [VERIFIED excerpts, vite-pwa docs]. Flow: the service worker precaches the build; when a new one is waiting, `onNeedRefresh` sets a signal; the UI shows "new version ready"; on confirm the game autosaves, then calls `updateSW(true)`, which activates the new worker and reloads. `autoUpdate` mode is not used because it forces `skipWaiting`/`clientsClaim` and could swap code under a running session [VERIFIED excerpt]. An update check runs at start and hourly (`registration.update()`), as in the plugin's guide. Precache covers code, `.glb`, atlas, fonts, catalogues and SFX; music is cached at runtime on first play. The Workbox per-file precache size limit must be raised for large files [default value UNVERIFIED].
- **Compatibility guard.** The new build always reads older saves (migrations). The reverse case (old cached build, newer save) is refused cleanly by the `saveVersion` check.
- **CI: one GitHub Actions workflow** (`ci.yml`) on push and pull request: install (pnpm, cached) -> type-check -> lint (including boundary and no-literal-text rules) -> content validation -> unit, determinism, replay, scenario, save-fixture and map-validation tests -> asset build + asset lint + origin check -> Vite build -> Playwright smoke + screenshots (Chromium only) -> deploy. Private repositories have a monthly free minute allowance on GitHub's free plan [UNVERIFIED amount]; the workflow is kept under about 10 minutes and uses caching.
- **Deploy: Cloudflare Pages by Direct Upload from the workflow**, not Cloudflare's Git integration: `cloudflare/wrangler-action@v3` running `pages deploy dist --project-name=<name>` with secrets `CLOUDFLARE_API_TOKEN` (Pages write permission) and `CLOUDFLARE_ACCOUNT_ID` [VERIFIED excerpt, Cloudflare "Use Direct Upload with continuous integration"]. The build runs in GitHub Actions, so the tests gate the deploy. `main` deploys to production; other branches deploy to preview URLs. Free-plan limits seen: 500 Cloudflare-side builds per month (not consumed by direct upload [UNVERIFIED]), 20,000 files per site, 25 MiB per file [VERIFIED excerpt, Pages limits]. Cloudflare's docs now steer new projects towards Workers static assets [SECONDARY excerpt]; Pages remains the decision, with that as the migration path if needed.
- **Headers.** `_headers` file: hashed assets `Cache-Control: public, max-age=31536000, immutable`; `index.html`, `sw.js`, `manifest.webmanifest` `no-cache`. A strict Content-Security-Policy (self only; no remote scripts, fonts or analytics).
- **Access.** The URL is unlisted. Optional: Cloudflare Access in front of the site for a private game [free-tier terms UNVERIFIED]; not required.

## Cross-Cutting Concerns

### Authentication: not applicable
No server, no accounts, no multiplayer. The only "identity" is the browser profile that holds the saves. The deploy token lives in GitHub Actions secrets and nowhere else.

### Error Handling
- **Core.** Commands never throw for player mistakes; they return a rejection code. Internal invariant failures throw a typed `SimInvariantError` with tick and system name.
- **Shell.** A top-level handler catches errors from `step()` and the render loop: pause the game, keep the last good autosave untouched, show a dialog in Russian with "export bug bundle" and "reload last save". Never autosave after an invariant failure.
- **UI.** A Preact error boundary per panel, so a broken panel does not take down the game.
- **Storage.** Every IndexedDB and file operation returns a typed result (`ok | quota | blocked | corrupt | unsupported`), each mapped to a text key.
- **Renderer.** WebGL context loss is handled: pause, rebuild GPU resources from sim state on restore.

### Logging
- No telemetry, no network logging. A local ring buffer (last few hundred entries: level, tick, system, message key) viewable in a dev panel and included in bug bundles.
- Dev builds add a per-system tick timing table and a frame statistics overlay (draw calls, instances, triangles, frame time).

### Validation
- **Content** is validated at build time (schemas + cross-references) and compiled to `ContentDb`; the runtime trusts compiled content.
- **Commands** are validated in the core when applied.
- **Saves and imported files** are untrusted input: validated fully before use (sizes, ranges, hashes), with size caps.
- **Maps** are validated by the map validator at build time; frozen map hashes are checked at load.

### Audio (brief)
Plain Web Audio through a small `audio` package: one `AudioContext` resumed on the first user gesture, three buses (music, effects, ambience) with volume settings, a preloaded SFX bank decoded once, positional pan by screen x only, rate-limiting per sound id. Files in AAC `.m4a` or MP3. Audio reacts to sim events; it never affects the sim.

## Engine Portability

The engine is chosen at the end of M0. Sections above describe the provisional Babylon.js route. The following is engine-neutral by construction and must stay so during M0:

- `content` data files and schemas, text catalogues (as source), mission files
- map format and frozen maps, generator and validator logic (as rules)
- asset recipes, the style guide, built `.glb` files, the palette and atlas, the origin log and its checks
- the simulation design: tick, calendar, layers, stores, systems order, commands, events, SaveDoc shape, integer-only arithmetic, hashes and golden replays

### If Godot wins (Godot 4.8, native macOS)

**What changes**

| Area | Babylon.js route | Godot route |
|---|---|---|
| **Sim-core language** | TypeScript package | Recommended: **port to a plain C# class library** with no Godot types (TypeScript-like syntax and static types; the developer's closest step; runs under `dotnet test` without the engine). Godot 4.8 C# is reported to need .NET 10 [SECONDARY]. Because the core uses only 32-bit integer arithmetic and index-ordered arrays, the port can be checked against the TypeScript original: the same command logs must give the same hashes. The TypeScript core stays in the repository as the reference until the C# one passes all golden replays, then is retired. |
| | | Alternative A: **GDScript port**. Simplest tooling, one language in the editor; weaker typing, slower for tick loops, tests only inside the engine (GUT 9.x or gdUnit4 run with `--headless` [SECONDARY]). |
| | | Alternative B: **keep the TypeScript core through GodotJS** (embeds a JavaScript engine in Godot). The project describes itself as "essentially usable but still under testing", needs a custom editor build, and build automation is manual [VERIFIED excerpt of its README]. Too risky as the base of a long-lived project; only worth a one-day check if keeping one code base becomes the top priority. |
| | | Alternative C: keep the TypeScript core in a hidden web view or side process. Rejected: two runtimes and an IPC layer for one player. |
| **Content compile** | TypeScript tool -> `ContentDb` JSON | Same TypeScript tool kept as a build step (Node stays a dev dependency), output JSON loaded by the C# core. |
| **Renderer** | `render-babylon` | Godot scenes and scripts: `MultiMeshInstance3D` per building kind; walkers as `MultiMesh` with a custom VAT shader reading per-instance custom data (no built-in baker; the VAT texture is produced by `tools/asset-build`); terrain chunks as `ArrayMesh`; water as a spatial shader; orthogonal `Camera3D`. Forward+ or Mobile renderer on Metal [UNVERIFIED]. |
| **UI** | Preact + CSS | Godot `Control` nodes, containers and one `Theme`. Panels are rebuilt; the functional inventory, the tool state machine and the "UI never mutates state" rule stay. Text catalogues are converted by a script to Godot's translation format (PO with plural forms, or CSV); plural handling through Godot's plural-aware translation call [UNVERIFIED]. A font file with Cyrillic is bundled. |
| **Saves** | IndexedDB + export/import + persist() | Real files under `user://saves/`, written to a temporary file then renamed (atomic), same envelope, same SaveDoc sections, same rotation, same migration chain (ported), same fixtures discipline. `persist()`, quota checks and the backup-folder feature disappear. Export/import becomes "reveal in Finder" and a file picker. Saves from the web version can be read if the binary container is kept identical (optional). |
| **Delivery** | URL, PWA, service-worker updates | A zipped `.app` exported by CI or locally; ad-hoc signed, not notarised; first run needs System Settings > Privacy & Security > "Open Anyway" with an administrator password [VERIFIED in stack-decision]. Updates are handed over manually or through a small in-game "new version available" check against a static JSON file. Cloudflare Pages is then only a download page, or unused. |
| **Tests** | Vitest in Node; Playwright screenshots in headless Chromium | Core: `dotnet test` (xUnit or NUnit) with the same scenarios, golden replays and save fixtures. Engine-side: GUT or gdUnit4 with `--headless`. Screenshots: `--headless` disables rendering [VERIFIED in stack-decision], so screenshot runs need a real or virtual display (on the developer's Mac by one command; on Linux CI through a virtual framebuffer with software Vulkan/GL [UNVERIFIED]). The agent loop is slower and partly local. |
| **Asset import** | `.glb` loaded at run time by `@babylonjs/loaders` | The same `.glb` files go through Godot's import step (generates `.import` files and cached resources); a post-import script assigns the shared palette material and builds `MultiMesh` resources. Asset lint and origin check stay in Node. |
| **Build/CI** | Vite, GitHub Actions, wrangler | Godot export templates in CI (headless export), `dotnet build/test`; Node kept for content compile, asset build, map tools, origin check. |
| **Map tools** | TypeScript, in-game dev edit mode | Generator and validator: either kept in TypeScript against the TypeScript core while it exists, or ported with the core (the validator's scripted settler needs the sim). Dev edit mode is rebuilt as a Godot tool scene. |
| **Audio** | Web Audio | Godot audio buses and players; same files (OGG also possible). |
| **Developer learning** | Babylon.js | Godot editor, scenes, C# bindings, a shader dialect. |

**What stays the same**

- All data files: goods, buildings, walkers, housing tiers, deities, monuments, missions, calendar, flood curves, trade partners.
- Text catalogues as the source of truth (`ru.json`, `en.json`).
- Map format (`map.json` + `layers.bin`) and all frozen maps.
- Asset recipes, kit code (TypeScript, build-time), built `.glb` files, palette, atlas, style guide, asset lint.
- Origin log schema, records and CI check.
- Design rules of the simulation and the SaveDoc logical schema; golden replays and scenario definitions (as data).
- The functional-core pattern: commands in, events and read-only view out; renderer and UI never mutate state.

**Cost estimate of the switch after M0** (rough, attention hours, unmeasured): core port small at M0 because only the kernel and two or three systems exist; this is why the decision is made at M0 and not later.

## M0 Spikes: definitions and pass/fail criteria

All spikes are throwaway code except what is explicitly kept (kernel of `sim-core`, asset-kit, origin-log tooling, CI skeleton). Results are written to `docs/m0-report.md` with numbers and screenshots. Target hardware: the player's Mac (model to be recorded), power adapter connected and on battery.

### S1 Render budget (both engines)

**Test scene (identical content in both engines, driven by the same JSON scene description):** 160x160 terrain in 25 chunks; a river with animated water level cycling over 60 s; 1,000 building instances of 20 distinct meshes (300-1,200 triangles each) from the S2 kit or grey-box stand-ins; 300 walkers moving along paths using VAT with at least 2 clips and random offsets; one sun; orthographic camera; a scripted 60 s camera path (pan, three zoom steps, four 90-degree rotations). A second "stress" scene has 2,000 buildings and 600 walkers; it is recorded as headroom above the contract and is not a pass condition (rev 2, D_population).

**Measured:** frame time median, p95 and p99 over the camera path; draw calls; GPU memory if available; load time; a 15-minute soak for thermal throttling; fan/heat noted.

| Criterion | Babylon.js (Chrome, installed PWA) | Babylon.js (Safari, Dock app) | Godot 4.8 (native export) |
|---|---|---|---|
| **Must**: base scene p95 frame time at most 33.3 ms at the display's default scaling (device pixel ratio cap of 1.5 allowed) | required | required for "Safari supported"; failure demotes Safari to "unsupported", it does not fail the engine | required |
| **Must**: no frame over 100 ms after the first 5 s | required | recorded | required |
| **Must**: 15-minute soak, p95 still at most 33.3 ms | required | recorded | required |
| **Must**: VAT walkers animate correctly on thin instances / MultiMesh with per-instance clip and offset | required | required | required |
| **Should**: stress scene p95 at most 33.3 ms (2x headroom) | recorded | recorded | recorded |
| **Should**: base scene median at most 16.7 ms | recorded | recorded | recorded |
| **Should**: cold load to first frame at most 8 s | recorded | recorded | recorded |
| Effort to build the spike (hours) and agent success rate (how many agent attempts ran without human fixes) | recorded | — | recorded |

**Engine decision rule (recommendation to the developer, who decides):**
1. If Babylon/Chrome passes all Must rows and S3 (Chrome) and S4 pass: **stay on Babylon.js**, whatever Godot's numbers are.
2. If Babylon/Chrome fails a Must row after one optimisation pass (instancing check, pixel-ratio cap, shadows off) and Godot passes: **switch to Godot**.
3. If both pass but S3 (Chrome) fails: prefer the native-shell fallback from the stack decision first; Godot second.
4. If both fail: reduce the scene (walker count, map size) and repeat once; then revisit scope.
5. A developer preference for the Godot editor may override rule 1; the costs are the "what changes" table above.

### S2 Art routine

**Do:** write style guide v0; implement at least 10 kit parts; build 3 buildings from recipes (one 1x1, one 2x2, one 3x3 with two tier variants); produce one restyled walker with 2 clips; run asset lint, contact sheet and origin-log check; load the results in the S1 scene in both engines.

| Criterion | Pass |
|---|---|
| Attended time for the **third** building, from empty recipe to visible in the running game, including lint pass, origin-log record and contact sheet | at most 60 minutes (stopwatch, recorded) |
| Asset lint | 0 errors on all 3 buildings |
| Origin check | 100% of built files covered; check fails when one record is deleted (negative test) |
| `.glb` written from Node | loads in Babylon.js and imports in Godot with correct scale, axes and colours, no manual fix-up |
| Style | the developer and the player both judge the contact sheet "one consistent set" (yes/no, recorded with the image) |
| Walker | restyled mesh + 2 clips bake to VAT and play in S1 |

### S3 Save persistence (Chrome and Safari)

**Do:** a minimal page with the real `save` package: write a 1-2 MB save, rotation, export/import, `persist()`, `estimate()`; deployed to Cloudflare Pages with the PWA plugin; installed on the player's Mac in Chrome ("Install") and in Safari ("Add to Dock").

| Check | Chrome installed (must pass) | Safari Dock app (pass = "supported", fail = "use Chrome", recorded) |
|---|---|---|
| `persist()` result recorded; `persisted()` stable across restarts | recorded; data must survive either way | recorded |
| Save survives: app quit and reopen; browser restart; macOS reboot | all three | all three |
| Save survives a new deploy picked up through the update prompt | yes | yes |
| Save written on `visibilitychange`/`pagehide` is complete when the window is closed mid-play (20 trials) | 20/20 loadable, or the previous autosave is intact and offered | same |
| Tab killed during a save transaction (10 trials) | never leaves an unreadable newest slot without an intact older one | same |
| Export -> clear site data -> import: state hash identical | yes | yes |
| `CompressionStream("gzip")` available | recorded (fallback to raw must work) | recorded |
| Backup folder through File System Access API: autosave file appears; behaviour after restart recorded | recorded (feature optional) | not applicable |
| 8 days without opening the app, with normal use of the same browser for other sites, then open: saves present | yes (long-running; does not block M0 exit, but blocks "release 1") | yes for "supported" |
| Godot variant (only if S1 points to Godot): file save under `user://`, atomic replace, survives app update by replacing the `.app` | yes | — |

### S4 Agent loop

**Do:** repository skeleton with CI; the agent (without human help) runs the full loop in its sandbox and CI runs it on GitHub Actions.

| Criterion | Pass |
|---|---|
| `pnpm test` runs kernel unit tests + one determinism test + one scenario headless in Node | green, under 60 s |
| `pnpm shot` starts the built game in headless Chromium, loads the S1 scene with a fixed camera and paused time, writes a PNG | PNG is non-blank (pixel variance above a threshold) and shows terrain, buildings and walkers; works in the agent sandbox **or**, if the sandbox has no usable WebGL, on GitHub Actions with the image returned as an artifact (recorded which) |
| Repeatability | 3 consecutive runs on the same machine differ by at most 0.5% of pixels |
| `pnpm build` + origin check + deploy to a Cloudflare Pages preview from CI | green; preview URL loads the S1 scene |
| Whole CI workflow duration | at most 10 minutes |
| Agent edit-verify cycle: change a building colour in a recipe -> rebuild asset -> screenshot shows the change | completed by the agent alone, time recorded |
| Godot variant (only measured if S1 keeps Godot in play): headless test run of the core; a screenshot produced by script on the developer's Mac or under a virtual display | recorded: possible or not, and cycle time |

## Key Architecture Decisions

| Decision | Choice | Rationale | Alternative |
|---|---|---|---|
| Overall pattern | Functional core + adapters, feature-sliced monorepo | Headless tests, replay, save safety, engine insurance | Engine-centric logic; full ECS; worker-first |
| Repository tooling | pnpm workspaces + TS project references | Hard package boundaries with little tooling | Single package with lint-only boundaries (acceptable fallback); Nx/Turborepo (unneeded) |
| Entity storage | Hand-written struct-of-arrays stores, stable ids | Few fixed kinds; trivial serialise/hash; deterministic order | ECS library; object graphs with classes |
| Core boundary | Sync API: commands in, `step()`, read-only view + events + dirty sets out | Zero-copy on one thread; Worker-ready shape | Message-passing only; UI mutating state |
| Tick | 10 Hz fixed, speed by steps per second, interpolation in renderer | Cheap, smooth, deterministic | Variable delta; 60 Hz sim |
| Arithmetic | 32-bit integers and fixed-point, lookup tables | Cross-engine and cross-language determinism | Floats with tolerance |
| Labour model | City-wide pool with priorities and road access | Readable for a casual player; cheap | Labour-seeking walkers (more fiddly) |
| Patrol coverage | Timers per house refilled by passing walkers | Genre-typical feel; player shapes it with roads | Pure radius coverage (simpler, less character) |
| Pathfinding | A* on a junction graph + cache + per-tick budget | Road networks are sparse; bounded cost | Flow fields everywhere; grid A* only |
| Missions | Declarative goals and trigger/effect events | Data-driven, testable, no script sandbox | Embedded scripting |
| Renderer structure | Mirrors updated from events/dirty sets | No full-state scans per frame | Rebuild scene from state each frame |
| Buildings | Thin instances per mesh | One draw call per kind | Regular instances; merged static meshes per chunk |
| Walkers | VAT on thin instances; rigid-part fallback | Hundreds of walkers without CPU skinning | Skinned meshes per walker |
| Water | Custom shader with level uniform and height texture | Cheap, flood-specific | Library water material with render targets |
| Picking | Ray to height field to tile | Exact, cheap, engine-independent | Mesh/GPU picking |
| UI | Preact + signals, CSS Modules, own tiny i18n | Small, fast, agent-friendly | React; Babylon GUI; i18n library |
| Save container | Binary sections + JSON header, gzip, id tables | Compact, migratable, content-reorder safe | Plain JSON (large); engine serialisation |
| Save store | IndexedDB, single transaction per save, rotation, persist(), export | Loss protection within browser limits | OPFS; localStorage |
| `.glb` writer | glTF-Transform in Node | Documented Node I/O; avoids NullEngine export issues | Babylon serializer under NullEngine; Blender |
| Maps | Generate -> validate -> curate -> freeze | Tunable campaign, reproducible | Hand-made only; run-time procedural |
| Deploy | GitHub Actions build + Cloudflare Pages Direct Upload | Tests gate deploys; private repo | Cloudflare Git integration; GitHub Pages (needs public repo on free plan) |
| PWA update | `prompt` mode, save then reload | Never swaps code mid-session | `autoUpdate` |
| Godot fallback core | C# class library checked by golden hashes | Typed, engine-free tests, verifiable port | GDScript port; GodotJS |

## Sources

Babylon.js
- Thin instance API (type declarations, 9.18): https://app.unpkg.com/@babylonjs/core@9.18.0/files/Meshes/thinInstanceMesh.types.d.ts
- Thin instance docs page (not reachable this session): https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/thinInstances
- Forum, thin instance buffer leak when re-setting buffers: https://forum.babylonjs.com/t/thin-instance-vertex-buffer-memory-leak-thininstancesetbuffer/59351 ; https://forum.babylonjs.com/t/dynamic-instance-buffer-memory-leak-when-streaming-real-time-coordinate-updates-in-babylon-js/63847
- Forum, removal and picking of thin instances: https://forum.babylonjs.com/t/thin-instance-remove-by-idx/19168
- Baked Texture Animations docs (excerpt via preview mirror): https://documentation-a5um7gq0g-babylonjs.vercel.app/features/featuresDeepDive/animation/baked_texture_animations ; canonical (not reachable): https://doc.babylonjs.com/features/featuresDeepDive/animation/baked_texture_animations
- Baker and manager sources: https://app.unpkg.com/@babylonjs/core@9.18.0/files/BakedVertexAnimation/vertexAnimationBaker.js ; https://app.unpkg.com/@babylonjs/core@9.18.0/files/BakedVertexAnimation/bakedVertexAnimationManager.d.ts
- Forum, VAT with thin instances (buffer name, first-pose pitfall, bounds): https://forum.babylonjs.com/t/merged-mesh-thin-instances-vat/58698 ; https://forum.babylonjs.com/t/baked-vat-wont-play/36982 ; https://forum.babylonjs.com/t/bounding-box-for-animated-thin-instances-are-not-updating/63540 ; https://forum.babylonjs.com/t/glb-vat-not-working-merge-needed/48560 ; https://forum.babylonjs.com/t/baked-animation-performance/32023
- Forum, orthographic ArcRotateCamera: https://forum.babylonjs.com/t/using-orthographic-camera-mode-with-arcrotatecamera/12319 ; https://forum.babylonjs.com/t/how-to-best-move-the-orthographic-camera/57745
- Forum, GLB export under NullEngine: https://forum.babylonjs.com/t/glb-export-broken-under-nullengine-in-v9-root-cause-and-fix/63231 ; https://forum.babylonjs.com/t/export-glb-with-nullegine/32459

glTF
- glTF-Transform NodeIO: https://gltf-transform.dev/modules/core/classes/NodeIO ; generating glTF in code: https://www.donmccurdy.com/2023/08/01/generating-gltf/

PWA and storage
- vite-plugin-pwa guide (prompt/auto update, periodic checks): https://vite-pwa-org.netlify.app/guide/auto-update ; https://vite-pwa-org.netlify.app/guide/faq ; https://vite-pwa-org.netlify.app/frameworks/react
- MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria ; Storage API: https://developer.mozilla.org/docs/Web/API/Storage_API
- WebKit, Updates to Storage Policy: https://webkit.org/?p=14403
- web.dev, Persistent storage (excerpt only): https://web.dev/articles/persistent-storage

Testing
- Chromium, Using Chromium with SwiftShader: https://chromium.googlesource.com/chromium/src/+/da170c2267b2201954efe1c8fa5d2d89ab09f7bf/docs/gpu/swiftshader.md
- End-to-end testing for web games with Playwright (blog): https://barthpaleologue.github.io/Blog/posts/webgl-webgpu-playwright-setup
- Chromium-dev, headless WebGL on ARM Mac: https://groups.google.com/a/chromium.org/g/chromium-dev/c/8eR2GctzGuw

Deploy
- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits
- Cloudflare, Use Direct Upload with continuous integration: https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration ; Direct Upload: https://developers.cloudflare.com/pages/get-started/direct-upload/
- Deprecated pages-action notice: https://github.com/cloudflare/pages-action

Godot
- GodotJS: https://github.com/godotjs/GodotJS
- GUT: https://github.com/bitwes/Gut ; gdUnit4: https://github.com/MikeSchulze/gdUnit4 ; gdUnit4 action: https://github.com/MikeSchulze/gdUnit4-action

## Not verified in this session (to settle in M0)

- Thin-instance culling behaviour and the exact layout of the VAT instance buffer (docs host unreachable).
- VAT float-texture support in Safari WebGL2; VAT serialisation helpers.
- Chrome's exact criteria for granting `persist()` to an installed app; File System Access handle persistence across restarts.
- `CompressionStream` in the player's Safari version.
- Whether direct uploads count against any Cloudflare Pages quota; Cloudflare Access free-tier terms.
- GitHub Actions free minutes for private repositories.
- Workbox default precache file-size limit.
- Godot 4.8: C#/.NET version requirement, plural-aware translation API, Metal renderer status, headless screenshot options.
- Font licences for the candidate families.
- Current versions of Vite, Vitest, Playwright, Preact, pnpm, glTF-Transform.
