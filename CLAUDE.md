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

## Git flow

- Every change reaches `main` through a pull request from a topic branch
  (`<type>/<topic>`, for example `feat/fire-and-treasury`). No direct pushes to `main`.
- One pull request per line of work, filled in from `.github/pull_request_template.md`.
- A pull request is merged only when CI is green; it is merged by fast-forward so that the
  commits keep their author. Rebase the branch on `main` first if it is behind.
- Commit messages and pull request descriptions carry no tool attribution lines.
- The browser tier of CI takes about 25 minutes and is for big updates of the mechanics or the
  interface: it runs on a pull request with the label `full-check`. Several updates that follow
  one another are checked together, on the last one. An intermediate version needs `pnpm check`
  and the browser walks (`pnpm shot --game`, `pnpm shot --play`, the walk of the part that
  changed) run locally before the push, and the cheap tier green; the owner then tries it on the
  live site. Push a branch when it is ready, not commit by commit.

## Work journal

- `docs/journal/status.md` says where the work stands: the lines in progress, their branches,
  what is left, what waits for the owner, and how to pick the work up. Read it first.
- `docs/journal/handoff.md`, while it exists, says where the last person stopped and in which order
  to go on. Read it right after `status.md`.
- `docs/journal/worklog.md` is the dated history. Add an entry and bring `status.md` up to
  date whenever a line of work is merged, started, stopped or changes direction.
- Push unfinished topic branches (a branch without a pull request starts no checks), so that
  the work can be continued from the repository alone.
- The repository is public: the journal holds facts about the work only. Nothing about real
  people, no secrets, no names of tools or services beyond what the work itself needs.

## Commands

- `pnpm check`: type-check, lint and tests. Must be green before a commit.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`: the same steps one by one.
