---
type: agent-entrypoint-rule
priority: high
source: "CLAUDE.md"
version: "1.0.0"
generated_by: keryx
---

# Imported Rules: CLAUDE.md

Source: `CLAUDE.md`
Priority: `high`
Version: `1.0.0`

This file is generated from the repository root agent entrypoint. Edit `CLAUDE.md`, then rerun `keryx rules sync`.

---

# Silt and Sun («Ил и Солнце»): instructions for coding agents

An original real-time 3D river-valley city-building game. Planning documents live in
`docs/planning/` (`decisions.md` is append-only: later sections supersede earlier ones).

## Originality rules (FR-ORG-01, FR-ORG-05, FR-ORG-08)

- Nothing is copied, traced, converted or ported from any existing game: no names, numbers,
  rule tables, texts, interface layouts, icons, art, audio, maps, file formats or code. This
  includes open-source reimplementations of commercial games and fan wikis.
- Do not consult other games' data or code, and do not reproduce a rule structure from memory
  of one particular game. Genre conventions are used as ideas only, in this project's own
  rules, terms and values.
- Prompts to any generating tool never name a game, studio, artist, composer or soundtrack,
  and no image of another game is used as a reference.
- Every shipped non-code file needs one record in `assets/origin-log/`.
- Apply `docs/originality-checklist.md` to every content batch before it is committed.

## Engineering rules

- `packages/sim-core` is deterministic and engine-independent: integers and fixed-point only,
  seeded random streams, no wall clock, no DOM, no Node APIs, no float transcendental
  functions, no iteration over `Map`, `Set` or object keys in rule code. ESLint enforces this.
- Other packages import `@rc/sim-core` through its public entry point only.
- Every rule number is a tunable in `packages/content/data`, with a header note on how the
  starting value was chosen. No hard-coded user-facing text: use text keys.
- Tests: no wall clock, no real randomness, no network, no tests of engine internals.
- Constraint ids (SIM-*, REN-*, AST-*, ...) refer to `docs/planning/tech-bestpractices.md`.

## Commands

- `pnpm check`: type-check, lint and tests. Must be green before a commit.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`: the same steps one by one.
