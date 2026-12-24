# Testing Context

generatedAt: 2026-12-23T17:20:54.037Z
status: complete

## Frameworks

- vitest

## Scripts

- `check`: `pnpm typecheck && pnpm lint && pnpm test`
- `replay`: `vitest run tests/replays`
- `test`: `vitest run`

## Configs

- apps/game/tsconfig.json
- packages/asset-kit/tsconfig.json
- packages/audio/tsconfig.json
- packages/content/tsconfig.json
- packages/map-tools/tsconfig.json
- packages/render-babylon/tsconfig.json
- packages/save/tsconfig.json
- packages/sim-core/tsconfig.json
- packages/ui/tsconfig.json
- tools/asset-build/tsconfig.json
- tools/balance/tsconfig.json
- tools/origin-check/tsconfig.json
- tools/shots/tsconfig.json
- tsconfig.base.json
- tsconfig.json
- vitest.config.ts

## Test Files

- packages/asset-kit/src/geometry.test.ts
- packages/asset-kit/src/palette.test.ts
- packages/asset-kit/src/parts.test.ts
- packages/asset-kit/src/recipe.test.ts
- packages/content/src/content.test.ts
- packages/render-babylon/src/spike/generateScene.test.ts
- packages/render-babylon/src/spike/kitGlb.test.ts
- packages/save/src/browser-storage.test.ts
- packages/save/src/container.test.ts
- packages/save/src/envelope.test.ts
- packages/save/src/file.test.ts
- packages/save/src/migrations/registry.test.ts
- packages/save/src/service.test.ts
- packages/save/src/storage-indexeddb.test.ts
- packages/sim-core/src/entities/stores.test.ts
- packages/sim-core/src/kernel/calendar.test.ts
- packages/sim-core/src/kernel/fixed.test.ts
- packages/sim-core/src/kernel/hash.test.ts
- packages/sim-core/src/kernel/rng.test.ts
- packages/sim-core/src/kernel/scheduler.test.ts
- packages/sim-core/src/serialize/canonical.test.ts
- tests/replays/golden.test.ts
- tests/scenarios/apply-commands.test.ts
- tests/scenarios/commands.test.ts
- tests/scenarios/determinism.test.ts
- tests/scenarios/dsl.ts
- tests/scenarios/first-streets.ts
- tests/scenarios/patrol.test.ts
- tests/scenarios/save-roundtrip.test.ts
- tests/scenarios/text-keys.test.ts
- tools/asset-build/src/build.test.ts
- tools/asset-build/src/lint.test.ts
- tools/asset-build/src/sheet.test.ts
- tools/asset-build/src/style-guide.test.ts
- tools/origin-check/src/check.test.ts
- tools/origin-check/src/list-names.test.ts
- tools/shots/src/png.test.ts


## CI

- .github/workflows/ci.yml
- .github/workflows/deploy.yml

## Conventions

- CLAUDE.md: Tests: no wall clock, no real randomness, no network, no tests of engine internals.
- CLAUDE.md: `pnpm check`: type-check, lint and tests. Must be green before a commit.
- CLAUDE.md: `pnpm typecheck`, `pnpm lint`, `pnpm test`: the same steps one by one.
- docs/engine-api-notes.md: Playwright is not a dependency of the repository. The tools load the machine's global
- docs/engine-api-notes.md: then be recomputed from the new aspect ratio (the camera does not do it).
- docs/engine-api-notes.md: tested). `@babylonjs/loaders` was **not** added: it brings the PBR material and one material
- docs/engine-api-notes.md: test). The result goes through the same `VertexData` and `ThinInstancer` path as the
- docs/engine-api-notes.md: Playwright's element screenshot of the canvas works without `preserveDrawingBuffer`.
- docs/engine-api-notes.md: Kit models: a file with more than one primitive or with integer colours (unit test only);
- docs/m0/status.md: | M0-05..M0-09 kernel | done | 109 tests; golden replay hash `0x191daddb` |
- docs/m0/status.md: | M0-24 save package | done in Node | 74 tests; a 1.9 MB document round-trips hash-equal (103 kB gzipped); real-browser IndexedDB behaviour not verified |
- docs/naming-check.md: and the fixture of `tools/origin-check/src/list-names.test.ts`. The old names remain, as quotations
- docs/planning/architecture.md: | Engine-centric (game logic in scene objects/components) | Simplest start, but rules become untestable without a GPU, saves depend on engine objects, and the Godot option would mean a full rewrite. |
- docs/planning/architecture.md: map-tools (generator, validator; validator also used by tests)
- docs/planning/architecture.md: │  └─ shots/                   Playwright screenshot runner (agent loop, visual tests)
- docs/planning/architecture.md: │  └─ e2e/                     Playwright: boot, save/load, screenshots
- docs/planning/architecture.md: Hashing.** `hash()` runs a 32-bit hash (FNV-1a or xxHash32) over the canonical serialisation. Tests compare hashes; dev builds can hash every N ticks to catch divergence early.
- docs/planning/architecture.md: Stage progress = `min(materialDelivered / needed, labourApplied / needed)`; a stage completes when both are full; the last stage flips the building to "complete", which mission goals can test.
- docs/planning/architecture.md: No embedded scripting language. If a mission needs something new, add an effect type in code with a test.
- docs/planning/architecture.md: Determinism and Testing
- docs/planning/architecture.md: | Unit | fixed-point helpers, RNG, grid ops, pathfinding, each system's rules | Vitest in Node |
- docs/planning/architecture.md: | Determinism | same seed + same command log gives the same hash at every checkpoint; run twice in one process and once per CI Node version | Vitest in Node |
- docs/planning/architecture.md: | Replay | golden command logs in `tests/replays/` with expected hashes; an intended rule change regenerates them in the same pull request, with the reason in the commit | Vitest in Node |
- docs/planning/architecture.md: | Map validation | static checks and the scripted settler on every frozen map | Vitest in Node |
- docs/planning/architecture.md: | Content | schema validation, cross-references, every text key present in `ru.json` | Vitest in Node |
- docs/planning/architecture.md: | Visual | Playwright in headless Chromium: boot a fixed save, fixed camera, paused sim, fixed time uniform; `toHaveScreenshot` with tolerance; baselines made on the CI image | CI and agent sandbox |
- docs/planning/architecture.md: | Smoke e2e | boot, place a road and a house, save, reload, load | Playwright |
- docs/planning/architecture.md: Screenshot tests need a deterministic render: no wall-clock animation (time uniform set by the test), fixed canvas size and device pixel ratio 1.
- docs/planning/architecture.md: Every release tag adds a fixture to `tests/save-fixtures/` produced by a scripted city of that release. CI loads all fixtures with the current build.
- docs/planning/architecture.md: "originalityCheck": { "by": "…", "on": "2027-01-15", "note": "not modelled on a specific existing work" }

## Recommendations

- none
