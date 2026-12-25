# Technical Best Practices & Constraints: River-Valley City Builder

> **Changelog**
> - **rev 2 (23 December 2026): consistency fixes.** Wording changes assigned by `consistency-report.md`: API-M1 (commands may also be applied while paused, finding M-02); TST-M2 and TST-M9 (two test tiers, finding M-05). SIM-S1 and REN-M13 only had their scene label aligned with the renamed "reference scene" of `architecture.md` (finding M-04). No constraint id was added, removed or renumbered.
> - rev 1 (23 December 2026): first version.

> Phase 3 artifact, companion to `architecture.md`. Research date: 23 December 2026.
> Source tags per constraint: **[ARCH]** = project decision in `architecture.md`; **[DOC]** = primary documentation or type declarations seen as excerpts this session; **[FORUM]** = community report; **[PRACTICE]** = established practice, not re-verified this session; **[SPIKE Sx]** = must be confirmed by that M0 spike. URLs are in the "Sources" section of `architecture.md` unless given here.
> `doc.babylonjs.com`, `developers.cloudflare.com` and `web.dev` were not reachable from this session; constraints that depend on them carry a spike tag.

## How to Use This Document

Every requirement in the PRD MUST be compatible with these constraints. The consistency-checker (Phase 5) validates the PRD against these rules. Category mapping for this game:

| Skill category | Here |
|---|---|
| Frontend | Rendering (Babylon.js, provisional) and UI (Preact) |
| Backend | Simulation core (`sim-core`) |
| Database | Save format and storage |
| API | Boundary between `sim-core` and renderer/UI |
| Auth | Not applicable (no server, no accounts) |
| Infrastructure | Build, PWA, CI, deploy, asset and map pipelines |

Project level is **pet**, with **saves** and **provenance** held to production standard. Constraints outside those two areas are kept light on purpose. Constraint ids (for example `SIM-M3`) are stable so that the PRD and the checker can cite them.

---

## Originality Constraints (apply to every section)

### MUST
- [ ] ORG-M1 All names (game, buildings, goods, walkers, deities, ratings, missions, places), numbers, rule tables, texts, maps, art, UI layouts and music are this project's own. [ARCH]
- [ ] ORG-M2 Every rule number lives in a data file under `packages/content/data/` and is marked as tunable; none is taken from another game's tables. [ARCH]
- [ ] ORG-M3 Prompts for AI image, mesh or audio tools never name an existing game, studio, artist or soundtrack. [ARCH]

### MUST NOT
- [ ] ORG-X1 Do not consult, copy or port code, data tables, text or assets from any commercial city-building game or from an open-source reimplementation of one.
- [ ] ORG-X2 Do not use another game's file formats, map files or save files as input.

---

## Simulation Core Constraints ("backend": plain TypeScript, `packages/sim-core`)

### MUST
- [ ] SIM-M1 `sim-core` imports only `content` types. No DOM, Babylon.js, Preact, Node built-ins, `Date`, `performance`, `Math.random`, timers or `fetch`. Enforced by ESLint `no-restricted-imports` / `no-restricted-globals` and by compiling the package with `lib: ["ES2022"]` (no `DOM`). [ARCH]
- [ ] SIM-M2 The only public surface is `sim-core/api`: `createSim`, `loadSim`, `enqueue`, `step`, `view`, `serialize`, `hash`. Other packages never import internal paths. [ARCH]
- [ ] SIM-M3 Time advances only by `step()`, one fixed tick per call. Tick length, calendar and season lengths come from `calendar.json`. [ARCH]
- [ ] SIM-M4 All state arithmetic uses integers that fit in signed 32 bits; fractions use the fixed-point helpers; multiplication that can exceed 2^31 uses `Math.imul` or a checked helper. [ARCH; needed for cross-engine and cross-language determinism]
- [ ] SIM-M5 Randomness comes only from the seeded generator stored in state, through named sub-streams (flood, events, walkers, migration, mission). [ARCH]
- [ ] SIM-M6 Rule code iterates arrays by ascending index. Sorting uses an explicit comparator with an id tie-break. [PRACTICE: deterministic lockstep simulations]
- [ ] SIM-M7 Entities live in struct-of-arrays stores (typed arrays) with generation counters; new ids take the lowest free index. [ARCH]
- [ ] SIM-M8 Systems run in one fixed order declared in a single file (`kernel/scheduler.ts`); each system declares its cadence; staggering uses `id % cadence`. [ARCH]
- [ ] SIM-M9 Every gameplay rule parameter (costs, rates, radii, capacities, thresholds, timers, curves) is read from `ContentDb`. Code contains mechanisms, data contains values. [ARCH]
- [ ] SIM-M10 Player mistakes are returned as rejection codes (text keys); `step()` throws only `SimInvariantError`. [ARCH]
- [ ] SIM-M11 The core emits text keys and parameters, never user-visible strings. [ARCH]
- [ ] SIM-M12 Pathfinding requests are queued and served within a per-tick budget in walker-id order. [ARCH]
- [ ] SIM-M13 Every new state field is added in the same change to: the store, `serialize`/`deserialize`, the hash input, and (if the shape changes) a migration and a bumped `saveVersion`. [ARCH]
- [ ] SIM-M14 Derived layers (flood, desirability, regions) have a "rebuild from scratch" function used by a debug check and by tests. [ARCH]
- [ ] SIM-M15 The core answers "why" questions for the UI (`canPlace` with reason, "missing for next housing tier", "why is this building idle") so that UI code never re-implements rules. [ARCH]

### MUST NOT
- [ ] SIM-X1 No floating-point transcendental functions (`Math.sin`, `cos`, `pow`, `exp`, `log`, `sqrt` on non-integers) in state-affecting code; use integer tables. [PRACTICE: results may differ between engines; UNVERIFIED for V8 vs JavaScriptCore, so banned outright]
- [ ] SIM-X2 No iteration over `Map`, `Set` or object keys in state-affecting code; no reliance on engine sort stability without a tie-break.
- [ ] SIM-X3 No wall-clock time, frame delta, or game-speed value inside the core.
- [ ] SIM-X4 No embedded scripting language or `eval` for missions or events; use the declarative trigger/effect vocabulary.
- [ ] SIM-X5 No ECS library and no class instances per tile or per walker.
- [ ] SIM-X6 No allocation of arrays or objects inside per-entity loops in the tick (reuse scratch buffers).
- [ ] SIM-X7 No combat, no multiplayer, no network code.

### SHOULD
- [ ] SIM-S1 Keep an average tick under 4 ms and a worst tick under 12 ms in the reference scene of `architecture.md` (up to 1,000 building instances, 300 rendered figures) on the target Mac; measure in `tools/settler` and in dev overlays. [SPIKE S1]
- [ ] SIM-S2 Keep the boundary Worker-ready: everything crossing it is plain data or typed arrays. Do not build the Worker until a measurement demands it.
- [ ] SIM-S3 Prefer simple, explainable rules (city-wide labour pool, timers with hysteresis) over emergent complexity; the audience is one casual player.
- [ ] SIM-S4 Give each system its own folder with `rules.ts`, `rules.test.ts` and a short `README.md` describing its data inputs.

---

## Core Boundary Constraints ("API")

### MUST
- [ ] API-M1 State changes happen only through `Command` objects. Commands are JSON-serialisable, versioned by `kind`, and validated inside the core when applied. They are applied at the start of a tick, or, while the game is paused, by `applyCommands()`, which applies the queue without advancing time. The command log records each command's tick and its sequence within the tick, and a replay applies them in that order. [ARCH, rev 2]
- [ ] API-M2 Accepted commands are appended to a command log with the tick of application; the log plus seed, map and content version reproduces the run. [ARCH]
- [ ] API-M3 Renderer and UI read state only through `SimView` (read-only types) and per-step events and dirty sets. `SimView` data is valid only until the next `step()`; adapters copy what they keep. [ARCH]
- [ ] API-M4 Pause and game speed are shell state (steps per real second), never commands. [ARCH]
- [ ] API-M5 Developer commands are a separate, flagged command group; using one marks the save (`devCommandsUsed`). [ARCH]
- [ ] API-M6 Adding a command or event kind requires a scenario test that uses it.

### MUST NOT
- [ ] API-X1 No adapter writes to sim typed arrays (TypeScript `Readonly` types plus a dev-mode freeze/hash check).
- [ ] API-X2 No callbacks from the core into adapters during `step()`; results are returned, then routed by the shell.
- [ ] API-X3 No engine types (vectors, meshes, colours) in commands, events or view.

---

## Rendering Constraints (Babylon.js 9.x, WebGL2 baseline; provisional engine)

### MUST
- [ ] REN-M1 Pin the exact Babylon.js version; import from deep module paths of `@babylonjs/core` (no barrel import) so tree-shaking works. Keep `docs/engine-api-notes.md` for the coding agent. [PRACTICE; stack decision]
- [ ] REN-M2 WebGL2 is the baseline and the only tested path in M0-M1. WebGPU is an opt-in setting later and never a requirement. [stack decision]
- [ ] REN-M3 Camera is orthographic with fixed tilt and four headings 90 degrees apart; zoom changes the orthographic bounds; built-in camera inputs are replaced by the project's input module. [ARCH; FORUM on ortho usage]
- [ ] REN-M4 Every repeated object (buildings, props, walkers) is drawn with thin instances: one source mesh per (kind, variant, stage), one draw call each. [ARCH; DOC thin instance API]
- [ ] REN-M5 Instance buffers are pre-sized `Float32Array`s owned by the project; updates use `thinInstanceBufferUpdated(kind)`; `thinInstanceSetBuffer` is called only at creation and on capacity growth. [DOC signatures; FORUM leak reports]
- [ ] REN-M6 After structural changes call `thinInstanceRefreshBoundingInfo`, or set `alwaysSelectAsActiveMesh` on map-wide instancers; walker instancers always use the latter. [DOC signature; FORUM]
- [ ] REN-M7 Walkers use one mesh + one skeleton baked to a vertex-animation texture; the per-instance buffer is named exactly `bakedVertexAnimationSettingsInstanced`; multi-part character meshes are merged before baking. [FORUM; SPIKE S1]
- [ ] REN-M8 Picking is done by intersecting the pointer ray with the terrain height field and reading sim layers; walkers are picked by screen-space distance. [ARCH]
- [ ] REN-M9 The renderer updates its mirrors only from sim events and dirty sets, plus a per-frame read of walker arrays with interpolation factor `alpha`. [ARCH]
- [ ] REN-M10 Flood, wetness, fertility, overlays and tile highlights reach the GPU as map-sized data textures updated by dirty rectangles; the water level is a uniform interpolated between ticks. [ARCH]
- [ ] REN-M11 At most these shared materials in the baseline: palette-lit, terrain, water, walker-VAT, ghost. A new material needs a written reason in the style guide. [ARCH]
- [ ] REN-M12 Device pixel ratio is capped through hardware scaling (default cap 1.5, user setting); the canvas resizes with the window. [PRACTICE; SPIKE S1]
- [ ] REN-M13 Meet the render budget in `architecture.md` (at least 30 fps, at most 200 draw calls, at most 600k triangles in the reference scene: up to 1,000 building instances including beautification and 300 rendered figures); a dev overlay shows the live numbers. [SPIKE S1]
- [ ] REN-M14 Handle WebGL context loss and restore by rebuilding GPU resources from sim state. [PRACTICE]
- [ ] REN-M15 All animation that affects screenshots is driven by a time value the test harness can set. [ARCH]

### MUST NOT
- [ ] REN-X1 No one-mesh-per-building or one-skeleton-per-walker in release builds.
- [ ] REN-X2 No mesh picking (`scene.pick` over instances) for gameplay selection.
- [ ] REN-X3 No post-processing pipeline (SSAO, bloom, depth of field), no reflection/refraction render targets, no real-time shadow cascades in the baseline.
- [ ] REN-X4 No per-frame allocations in the render loop; no per-frame `thinInstanceSetBuffer`.
- [ ] REN-X5 No game rules in the renderer (no "is this tile buildable" logic outside `view.canPlace`).
- [ ] REN-X6 No Babylon GUI for panels; no Babylon Inspector in the production bundle.
- [ ] REN-X7 No bone attachments for carried items (they do not exist with VAT); use instanced props positioned from walker data.

### SHOULD
- [ ] REN-S1 Terrain in 32x32-tile chunks; roads as chunked meshes rebuilt per dirty chunk.
- [ ] REN-S2 Reduce the frame rate when paused and idle to keep a fanless laptop cool.
- [ ] REN-S3 If VAT on thin instances cannot be made reliable in S1, switch to rigid-part walkers animated by instance matrices rather than to skinned meshes.
- [ ] REN-S4 Keep Safari as a smoke-tested second browser; a Safari-only defect does not block a release.

---

## UI Constraints (HTML/CSS overlay, Preact 10 + signals)

### MUST
- [ ] UI-M1 UI is DOM over the canvas. `#ui-root` has `pointer-events: none`; interactive elements set `pointer-events: auto`. [PRACTICE: standard overlay pattern]
- [ ] UI-M2 One `InputRouter` owns pointer, wheel and keyboard routing with the priority order in `architecture.md` (modal > text focus > pointer capture > tool > camera). Canvas drags use pointer capture. [ARCH]
- [ ] UI-M3 Hotkeys are defined in one table keyed by `KeyboardEvent.code` (physical key), so they work under a Russian layout; they are disabled while a text field has focus. [PRACTICE: MDN KeyboardEvent.code]
- [ ] UI-M4 Components read signals and call action functions. They never import `sim-core` internals, Babylon.js, or the save store directly. [ARCH]
- [ ] UI-M5 Sim values reach the UI through the `ui-bridge`, sampled at a low fixed rate (4-10 Hz) and on events, not every frame. [ARCH]
- [ ] UI-M6 No user-visible string literal in `.tsx`/`.ts` outside the catalogues. A lint rule (for example `eslint-plugin-i18next`'s `no-literal-string` or a custom rule) enforces it; CI checks that every key used exists in `ru.json`. [stack decision G8]
- [ ] UI-M7 `ru.json` is the source catalogue and is always complete. `en.json` always has the same key set (values may be untranslated). Keys are stable dotted ids. [ARCH]
- [ ] UI-M8 Plurals use `Intl.PluralRules("ru")` with all four categories `one`, `few`, `many`, `other` present for every countable message; numbers and money use `Intl.NumberFormat("ru")`. [PRACTICE: CLDR plural rules for Russian]
- [ ] UI-M9 Fonts are self-hosted WOFF2 with full Cyrillic coverage, under OFL, subset to Latin + Cyrillic, preloaded, with `font-display: swap`; each font has an origin-log record with its licence file. [ARCH]
- [ ] UI-M10 Every panel is wrapped in an error boundary; a failing panel shows a localised fallback and does not stop the game. [PRACTICE: Preact/React error boundaries]
- [ ] UI-M11 The game can always be paused, and all build/inspect actions work while paused. [ARCH; casual audience]
- [ ] UI-M12 Text contrast meets WCAG 2.1 AA; overlays never encode information by hue alone (ramp + legend). [PRACTICE]
- [ ] UI-M13 The UI layout is designed for this game; the panel list in `architecture.md` is a functional inventory only. [ORG-M1]

### MUST NOT
- [ ] UI-X1 No UI framework CSS kit, no component library, no runtime CSS-in-JS. Plain CSS with custom properties and CSS Modules.
- [ ] UI-X2 No fonts, scripts or styles from a CDN (offline play, privacy, CSP).
- [ ] UI-X3 No text baked into images.
- [ ] UI-X4 No per-frame Preact re-render of whole panels; fast-changing numbers bind to signals.
- [ ] UI-X5 No copying of another game's panel layout, iconography or wording.

### SHOULD
- [ ] UI-S1 Sizes in `rem` with a UI-scale setting; test at 1280x800 logical pixels (13-inch laptop) as the minimum.
- [ ] UI-S2 Every build-menu entry shows cost, one-line purpose and unmet placement requirements.
- [ ] UI-S3 Messages with a location offer "go to".
- [ ] UI-S4 Keep an i18n formatter of under about 100 lines instead of adding an i18n library.

---

## Save Constraints ("database": versioned documents in IndexedDB)

### MUST
- [ ] SAV-M1 Every save is an envelope with `format`, integer `saveVersion`, `gameVersion`, `contentVersion`, mission/map ids, seed, tick, timestamps, `payloadEncoding` and `payloadHash`. [ARCH]
- [ ] SAV-M2 The payload stores content references as indices plus id tables of string ids; load remaps indices to current content. [ARCH]
- [ ] SAV-M3 Each change to the SaveDoc shape increments `saveVersion` and adds one pure migration `vN -> vN+1`. Released migrations are never edited. [PRACTICE: forward-only migrations]
- [ ] SAV-M4 Every release adds a fixture save to `tests/save-fixtures/`; CI loads every fixture through the migration chain and steps it 1,000 ticks without invariant errors. [stack decision G6]
- [ ] SAV-M5 `serialize -> load -> run N ticks` must hash-equal an uninterrupted run (CI test). [ARCH]
- [ ] SAV-M6 A save is written in one IndexedDB readwrite transaction covering the slot record and the index; the payload is an `ArrayBuffer`/`Blob`, not a JSON string. [PRACTICE: MDN IndexedDB transactions]
- [ ] SAV-M7 Autosaves rotate over at least 3 slots, always overwriting the oldest; additionally a yearly checkpoint ring. A save is also attempted on `visibilitychange` (hidden) and `pagehide`, and before applying an app update. [ARCH; PRACTICE: Page Lifecycle guidance, `beforeunload` is unreliable]
- [ ] SAV-M8 Call `navigator.storage.persist()` after the first user gesture; record and display the result; show a one-time notice with the export option when it is `false`. [DOC: MDN Storage API; WebKit storage policy]
- [ ] SAV-M9 Export to file and import from file are always available from the main menu and in-game; import never overwrites an existing slot. [stack decision]
- [ ] SAV-M10 Loading verifies format, version range, hash, section bounds and core invariants. A failing save is kept, marked damaged, and the next older autosave/checkpoint is offered. [ARCH]
- [ ] SAV-M11 A save with a `saveVersion` higher than the running build is refused with a localised message and left untouched. [ARCH]
- [ ] SAV-M12 Imported files are untrusted: size cap, bounds checks, no `eval`, no prototype-polluting merges. [PRACTICE]
- [ ] SAV-M13 Storage errors are typed (`quota`, `blocked`, `corrupt`, `unsupported`) and shown to the player in Russian with a next step. [ARCH]
- [ ] SAV-M14 Compression uses `CompressionStream("gzip")` only when present, with a raw fallback recorded in the envelope. [SPIKE S3]

### MUST NOT
- [ ] SAV-X1 No `localStorage` for saves (size, synchronous, strings only). Settings may use IndexedDB `meta`.
- [ ] SAV-X2 Never delete or overwrite a save automatically because it failed to load.
- [ ] SAV-X3 Never autosave after a `SimInvariantError`.
- [ ] SAV-X4 No engine object serialisation (scene, meshes) in saves; saves contain sim state only.
- [ ] SAV-X5 No cloud sync, accounts or server storage.

### SHOULD
- [ ] SAV-S1 In Chromium, offer an optional backup folder through the File System Access API. [SPIKE S3]
- [ ] SAV-S2 Check `navigator.storage.estimate()` before saving and warn at low headroom.
- [ ] SAV-S3 Read back and verify the first save of each session and every manual save.
- [ ] SAV-S4 Recommend Chrome-installed as the default at first run; treat Safari as supported only if S3 passes there.

---

## Asset Pipeline Constraints

### MUST
- [ ] AST-M1 `.glb` (glTF 2.0 binary) is the only run-time mesh format. Sources are recipes and scripts in the repository. [stack decision]
- [ ] AST-M2 Buildings, props and monuments are generated from recipes by the TypeScript kit of parts and written with glTF-Transform in Node. [ARCH; DOC NodeIO]
- [ ] AST-M3 `asset-kit` is pure geometry code with no engine imports. [ARCH]
- [ ] AST-M4 Recipes reference palette slot names, never raw colours; the palette has 32-48 named colours and one file is its single source. [ARCH]
- [ ] AST-M5 Scale and orientation: 1 tile = 1 world unit, +Y up, origin at the footprint reference corner on the ground, default front side fixed. [ARCH]
- [ ] AST-M6 One texel density for the detail atlas (provisional 64 texels per unit, +/- 25%); one shared detail atlas with an index file. [ARCH; SPIKE S2]
- [ ] AST-M7 No baked lighting or ambient occlusion in textures; one sun and one ambient defined in the style guide. [ARCH]
- [ ] AST-M8 CI asset lint checks every `.glb`: triangle budget, bounds within footprint, origin/axes, approved material only, palette colours only, texel density, size limit. [ARCH]
- [ ] AST-M9 Housing tiers and monument stages are recipe variants/parameters, not hand-made separate models. [ARCH]
- [ ] AST-M10 Every shipped non-code file (mesh, texture, UI image, font, audio, music, text catalogue, map) has exactly one origin-log record that validates against the schema in `architecture.md`. [stack decision G7]
- [ ] AST-M11 CI fails when: a shipped file has no record; a record is invalid; a record's path does not exist; a licence is outside the allow-list (`own-work`, `CC0-1.0`, `OFL-1.1`, recorded AI terms); an AI or CC0 record lacks `licenceUrl` and `licenceReadOn`. [ARCH]
- [ ] AST-M12 AI outputs record tool/model name as stated by the vendor or user, prompt, seed if any, date, and human edits. [stack decision]
- [ ] AST-M13 The walker base (CC0 rig and clips) is restyled before release and logged with source URL and licence check date. [stack decision]
- [ ] AST-M14 A contact sheet per asset category is generated by script and reviewed before a release. [stack decision]

### MUST NOT
- [ ] AST-X1 No asset in a release build without an origin record; no placeholder third-party packs in a release.
- [ ] AST-X2 No asset derived from another game's art, screenshots or audio, including as an AI reference image.
- [ ] AST-X3 No AI text-to-3D output on the critical path.
- [ ] AST-X4 No Babylon.js glTF export under `NullEngine` in the pipeline. [FORUM: reported broken or empty in several versions]
- [ ] AST-X5 No per-asset materials or per-asset textures.
- [ ] AST-X6 No audio with non-CC0/non-own licences unless the AI service terms are recorded; no Ogg-only audio (Safari support unverified).

### SHOULD
- [ ] AST-S1 A new building should take under 1 hour of attention from recipe to in-game. [SPIKE S2]
- [ ] AST-S2 Built `.glb` files are reproducible from recipes (same input gives byte-identical output) so that they need not be committed.
- [ ] AST-S3 Blender Python is used only for walkers and for shapes the kit cannot express.

---

## Map Pipeline Constraints

### MUST
- [ ] MAP-M1 A map is `map.json` (versioned metadata, layer table, hash) + `layers.bin` (typed-array layers `height`, `terrain`, `fertility`, `resource`, optional `decor`). [ARCH]
- [ ] MAP-M2 Flood state is never stored in a map; it is derived by the sim. [stack decision]
- [ ] MAP-M3 The generator is seeded, staged, and uses the same integer/table arithmetic rules as the sim; the same seed and parameters give the same map on any machine. [ARCH]
- [ ] MAP-M4 Every campaign map is frozen: generated, validated, curated, committed; the mission file records its hash; frozen maps are never regenerated. [stack decision]
- [ ] MAP-M5 CI runs the static validator and the scripted-settler check on every frozen map with its mission rules. [ARCH]
- [ ] MAP-M6 The scripted settler plays only through the public command API. [ARCH]
- [ ] MAP-M7 The edit mode is developer-only and absent from the production bundle (dynamic import behind a build flag; verified by a bundle check in CI). [ARCH]

### MUST NOT
- [ ] MAP-X1 No run-time procedural maps in campaign missions.
- [ ] MAP-X2 No external 2D map editor and no second map format.
- [ ] MAP-X3 No maps traced or converted from another game's maps.

### SHOULD
- [ ] MAP-S1 Map sizes between 96x96 and 160x160 tiles.
- [ ] MAP-S2 The generator writes a preview image and a score sheet per candidate to speed curation.

---

## Infrastructure Constraints (build, PWA, CI, deploy)

### MUST
- [ ] INF-M1 pnpm workspaces monorepo; TypeScript `strict` with project references; package boundaries as in `architecture.md`, enforced by lint (`no-restricted-imports` or `eslint-plugin-boundaries`). [ARCH]
- [ ] INF-M2 Vite builds a static site; all dependency versions are pinned through the lockfile; Babylon.js is pinned to an exact version. [stack decision]
- [ ] INF-M3 PWA through `vite-plugin-pwa` with `registerType: "prompt"`; the game shows "new version ready", autosaves, then calls the update function with reload. [DOC: vite-pwa guide]
- [ ] INF-M4 The app never reloads or activates a new service worker during play without the player's confirmation. [DOC: `autoUpdate` forces `skipWaiting`/`clientsClaim`, so it is not used]
- [ ] INF-M5 Everything needed to play offline (code, `.glb`, atlas, fonts, catalogues, SFX) is precached; music may be runtime-cached. [ARCH]
- [ ] INF-M6 One GitHub Actions workflow runs: type-check, lint, content validation, all Node tests, asset build + lint, origin check, build, Playwright smoke + screenshots, deploy. A failing step blocks deploy. [stack decision]
- [ ] INF-M7 Deploy is Cloudflare Pages Direct Upload from the workflow (`wrangler pages deploy dist --project-name ...` via `cloudflare/wrangler-action`), with `CLOUDFLARE_API_TOKEN` (Pages write) and `CLOUDFLARE_ACCOUNT_ID` as repository secrets. [DOC: Cloudflare direct upload with CI]
- [ ] INF-M8 `main` deploys to production; other branches to preview deployments. [DOC]
- [ ] INF-M9 Site stays within Pages limits: under 20,000 files, each under 25 MiB. [DOC: Pages limits, free plan]
- [ ] INF-M10 `_headers`: hashed assets immutable long cache; `index.html`, service worker and manifest `no-cache`; Content-Security-Policy restricted to self. [PRACTICE]
- [ ] INF-M11 No secrets in the repository or the client bundle; the deploy token exists only in GitHub Actions secrets.

### MUST NOT
- [ ] INF-X1 No backend, serverless functions, analytics, crash-reporting service or third-party runtime requests.
- [ ] INF-X2 No Cloudflare Git-integration builds (tests would not gate the deploy); no deprecated `cloudflare/pages-action`. [DOC]
- [ ] INF-X3 No dev-only code (map editor, Inspector, dev commands UI) in the production bundle.
- [ ] INF-X4 No second CI system, no containers, no staging environment beyond Pages previews.

### SHOULD
- [ ] INF-S1 Keep the whole workflow under about 10 minutes with dependency and Playwright-browser caching. [SPIKE S4]
- [ ] INF-S2 Check for updates at start and hourly through `registration.update()`. [DOC: vite-pwa periodic update example]
- [ ] INF-S3 Tag every production deploy; the tag triggers the save-fixture generation step.

---

## Testing Constraints

### MUST
- [ ] TST-M1 Determinism test: same seed + same command log gives identical hashes at every checkpoint, run twice per CI job. [ARCH]
- [ ] TST-M2 Golden replays live in `tests/replays/`; a change that alters a golden hash must regenerate it in the same pull request with the reason in the commit message. Golden replays are short (a few thousand ticks) and belong to tier 1. Full-mission runs are not golden replays: they are played by the scripted settler, regenerated automatically, and belong to tier 2 (TST-M9). [ARCH, rev 2]
- [ ] TST-M3 Every system has unit tests for its rules and at least one headless scenario test through the public API. [ARCH]
- [ ] TST-M4 Save tests: round-trip equality, all fixtures through migrations, corrupted-payload handling, newer-version refusal. [stack decision G6]
- [ ] TST-M5 Content tests: schema validity, cross-references, every referenced text key exists in `ru.json`, `en.json` has the same key set. [ARCH]
- [ ] TST-M6 Map tests: static validator + scripted settler on every frozen map. [ARCH]
- [ ] TST-M7 Visual tests run in headless Chromium with a paused sim, fixed camera, fixed time value, fixed canvas size and device pixel ratio 1; baselines are generated only on the CI image. [DOC: Chromium SwiftShader flags; SECONDARY on baseline drift; SPIKE S4]
- [ ] TST-M8 One Playwright smoke test covers boot, place, save, reload, load in a real browser IndexedDB. [ARCH]
- [ ] TST-M9 Two tiers. Tier 1 (every change): all Node tests complete in under 60 s on CI at M0 and under 3 minutes at any later milestone. Tier 2 (on demand, nightly when the repository changed, and before a release): full-mission settler runs and balance runs; they are separate jobs and are not bound by the tier 1 limit. [rev 2]
- [ ] TST-M10 A bug found in play is first reproduced as a replay or scenario test, then fixed. [PRACTICE]

### MUST NOT
- [ ] TST-X1 No test depends on wall-clock time, real randomness or network access.
- [ ] TST-X2 No screenshot baselines generated on a developer machine and compared on CI.
- [ ] TST-X3 No unit tests for Babylon.js or Preact internals; test project code.

### Test Pyramid Target
- Unit (core rules, helpers, codecs, i18n formatter, kit parts): about 60%
- Headless integration (scenarios, replays, save fixtures, map validation, content): about 30%
- Browser (Playwright smoke + screenshots): about 10%

UI component tests are optional at pet level; panels are covered by the smoke test and screenshots.

---

## Security and Privacy Constraints

### MUST
- [ ] SEC-M1 Authentication: not applicable. No accounts, no server. [stack decision]
- [ ] SEC-M2 No personal data is collected, stored remotely or transmitted; no telemetry. [stack decision NG]
- [ ] SEC-M3 Imported saves and maps are parsed defensively (see SAV-M12).
- [ ] SEC-M4 Content-Security-Policy forbids remote scripts, styles, fonts and connections.
- [ ] SEC-M5 Dependencies are few, pinned and updated deliberately; a dependency needs a stated reason.

### MUST NOT
- [ ] SEC-X1 No `eval`, `new Function`, or `innerHTML` with catalogue or save content.
- [ ] SEC-X2 No API tokens in client code or in the repository.

---

## Engine-Portability Constraints (hold until the M0 decision, and after it)

### MUST
- [ ] POR-M1 Until the engine is fixed, only M0 spike code may depend on an engine; data files, map format, recipes, `.glb` outputs, origin log, text catalogues and sim rules stay engine-neutral. [ARCH]
- [ ] POR-M2 S1 runs the same scene description on Babylon.js (Chrome and Safari) and on Godot 4.8 native, with the pass/fail table in `architecture.md`. [ARCH]
- [ ] POR-M3 The engine decision is recorded as an ADR in `docs/` with the measured numbers before M1 starts.
- [ ] POR-M4 If Godot wins: the sim core is ported to an engine-free C# class library and must reproduce the TypeScript golden replay hashes before the TypeScript core is retired; saves keep the same envelope, SaveDoc sections, rotation and migration discipline on real files; text catalogues stay the source and are converted by script; Node tooling remains for content compile, asset build, map tools and origin check. [ARCH]
- [ ] POR-M5 If Godot wins, constraints REN-*, UI-M1..M5, UI-X1, SAV-M6, SAV-M8, SAV-M14, SAV-S1 and INF-M3..M10 are replaced by Godot equivalents in a revised version of this document; all SIM-*, API-*, AST-*, MAP-*, ORG-*, TST-M1..M6 and the remaining SAV-* stay in force.

### MUST NOT
- [ ] POR-X1 No Godot web export. [stack decision]
- [ ] POR-X2 No dependence on GodotJS for the shipping game without a separate, explicit decision. [DOC: its README calls it "still under testing"]
- [ ] POR-X3 No parallel maintenance of two engine front-ends after M0.

---

## Open items the PRD must not assume (settled by M0)

| Item | Spike |
|---|---|
| Final engine (Babylon.js web vs Godot native) | S1 (+S3, S4) |
| Safari as a supported browser | S1, S3 |
| VAT walkers vs rigid-part fallback | S1 |
| Static shadow map vs no shadows | S1 |
| Palette UVs vs vertex colours; texel density value | S2 |
| `CompressionStream`, `persist()` behaviour, backup folder | S3 |
| Screenshots in the agent sandbox vs only on CI | S4 |
| Committing built `.glb` files vs building them in CI | S2/S4 |
