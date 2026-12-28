# Roadmap: "Silt and Sun" («Ил и Солнце», working title)

> Phase 6 artifact. Inputs: `prd.md` (rev 2), `architecture.md` (rev 2), `decisions.md` (later sections supersede earlier ones), and, for constraint ids and finding n-05 only, `tech-bestpractices.md` and `consistency-report.md`.
> This document makes no product or architecture decision. Where something is missing it is listed in section 13 "Open decisions for the owner". Planning choices made here (milestone cuts, task order, sizes, the Godot time-box that PRD 16.1 delegates to the planner, playtest protocol parameters) are marked "plan parameter" and may be changed without touching the PRD.
> The game is an original work. No task may consult, copy or port anything from an existing game (FR-ORG-01, ORG-X1, ORG-X2).

## 1. Overview

- **Milestones**: 8. M0 Spikes and engine decision gate; M1 to M5 are the five internal stages of PRD 16.1; M6 Release candidate and release 1.0; M7 Post-1.0.
- **Total tasks**: 253 (247 up to release 1.0, 6 after it). Before D_campaign_arc: 247 (241 and 6).
- **Rough effort up to release 1.0** (focused sessions, see section 2): optimistic 381, realistic 496, pessimistic 687 (before D_campaign_arc: 372 / 484 / 670). At two to three hours a session the realistic value is roughly 1,000 to 1,500 hours of the developer's attention. No calendar dates are given: the developer works in spare time.
- **Who sees what**: the player sees only release 1.0 (D_first_reveal). M0 to M5 and the release candidate are tested by the developer, by automated runs and by agent playtests (D_agent_playtests).
- **Critical path** (one line): S2 art routine (third building in at most 60 minutes) -> style guide v1 freeze -> asset batches A1 to A5 (about 96 recipes, 88 rendered icons, about 90 glyphs) -> contact-sheet sign-off -> release-candidate exit checklist -> release 1.0.
- **Second-longest chain**: kernel with `applyCommands()` -> systems -> scripted settler -> tier 2 runs -> balance of eight missions -> developer playthroughs.
- **Biggest scheduling risk**: the asset count. If the per-building routine takes two hours and not one, the asset track roughly doubles and decides the release moment on its own.

### How the planner skill's rules are applied here

| Skill rule | Application |
|---|---|
| Every task traces to a user story | Every task row cites requirement ids (which belong to US-001..US-019, section 9, NFR, TR or EX) or constraint ids. Pure tooling tasks trace to TR-xx, NFR-TEST-01 or INF-xx. |
| Dependencies form a DAG | Tasks depend on tasks of the same or an earlier milestone only, and the graph has no cycle (checked by script when this file was written). A few tasks depend on higher-numbered ones: M0-21 needs the installable page of M0-25, and M2-20, M2-27, M3-22, M3-23, M3-40 and M4-33 need tasks that D_campaign_arc added at the end of their lists. |
| Estimates are ranges | Each milestone has an optimistic / realistic / pessimistic range. The per-task column "S" is the realistic number of focused sessions. |
| P0 stories in "Milestone 1" | All 19 user stories are P0 for the player's first release, which is 1.0 (D_first_reveal). The internal order is the one PRD 16.1 prescribes; the vertical slice comes first. |
| Each milestone is demonstrable | Every milestone from M1 on ends with a tagged build on a Cloudflare Pages preview, a save fixture, and an agent playtest round. |
| Setup before features | M0 holds repository, CI, kernel, pipelines and deploy; features start in M1. |

## 2. Assumptions and sizing rules

1. **One focused session** is about two to three hours of the developer's attention, in which the AI coding agent completes about one task and the developer reviews, decides and measures. A task is cut so that one agent session can finish it; "S = 2" or more means the task needs that many sessions (measurement on the Mac, a long playthrough, an asset batch).
2. **Solo developer with an AI coding agent.** The agent writes code, data, recipes, tests and reports. The developer owns decisions, anything on the player's Mac, licence checks, style verdicts, long play sessions and triage.
3. **Milestone effort range**: optimistic = sum of S; realistic = sum x 1.3 (review, rework after playtest triage); pessimistic = sum x 1.8 (a spike fails once, the art routine is slower, balance needs extra rounds).
4. **Relative size** from the realistic value: S up to 15 sessions, M 16 to 35, L 36 to 70, XL above 70.
5. **Asset attention** follows NFR-ART-02: an ordinary building takes under one hour from empty recipe to in-game. Monument stage sets, walker looks and icon passes are counted separately. If S2 shows a different number, the asset schedule in section 5 is re-computed before M1 starts.
6. **Provisional engine route**: Babylon.js 9 with TypeScript in Chrome as an installed web app (D_engine PROVISIONAL). Task wording follows that route. Section 12 lists what changes if Godot wins the gate.
7. **The target Mac** is the Mac named by the owner (PRD Q1 default), otherwise a Mac of the same type. Its model is still unknown (Q9); all performance numbers stay provisional until M0-01 and M0-27 record it.
8. **No server, no accounts, no combat, no multiplayer.** Private GitHub repository; Cloudflare Pages by Direct Upload from one GitHub Actions workflow.
9. **Owners in the task tables**: **CA** = coding agent; **DEV** = developer; **AP** = asset pipeline (recipe authoring -> bake -> lint -> origin record -> contact sheet; run by the coding agent, accepted by the developer with the stopwatch rule); **PA** = playtest agents (subagents following section 6).

## 3. Milestone summary

| # | Milestone | PRD stage | Goal in one line | Missions playable | Size | Sessions (opt / real / pess) | Tasks |
|---|---|---|---|---|---|---|---|
| M0 | Spikes and engine decision gate | M0 | Prove render budget, art routine, save safety and the agent loop; choose the engine | none | L | 47 / 61 / 85 | 32 |
| M1 | Vertical slice | Internal 1 | Mission 1 playable end to end; **first playable build**; playtest tooling in place | 1 | XL | 81 / 105 / 146 | 57 |
| M2 | Town economy | Internal 2 | Walker services, labour, production chains, economy, risks, lenses, Council | 1-2 | XL | 59 / 77 / 106 | 40 |
| M3 | Keepers, trade, first monument | Internal 3 | Keepers and feasts, trade, the Marker Stair, requests and the Kept Word | 1-4 | XL | 66 / 86 / 119 | 42 |
| M4 | Full systems | Internal 4 | Thin and wild floods, craft and luxury chains, all four monuments, year limits | 1-8 | XL | 60 / 78 / 108 | 34 |
| M5 | Content complete | Internal 5 | All art, icons, text, sound and music on style and logged | 1-8 | L | 42 / 55 / 76 | 26 |
| M6 | Release candidate and release 1.0 | Release candidate | Tuning, exit checklist EX-01..12, installation on the target Mac; **first public look** | 1-8 | M | 26 / 34 / 47 | 16 |
| M7 | Post-1.0 (1.x) | 16.4 | Player feedback (G3); P2 items such as irrigation | 1-8 | not sized | open-ended | 6 |
| | **Total up to 1.0** | | | | | **381 / 496 / 687** | **247** |

"Lean full game" (D_scope_1_0; goods and kinds as changed by D_goods_own_chains) at 1.0 means: 8 missions, all nine mechanic areas, 59 building kinds, 8 housing tiers, 25 goods, 20 walker types, 4 Keepers, 4 monuments with 21 stages, 18 knots, 6 trade partners (EX-03).

**Where the three own chains are built (D_goods_own_chains, 24 December 2026).** The decision changed documents and the goods list only (`packages/content/data/goods/core.json` holds the 25 goods since then; no building and no rule). Each chain is built with the first mission that needs it:

| Chain | PRD | Built in | First mission | Tasks | Assets |
|---|---|---|---|---|---|
| Silt, part 1: the silt the flood leaves, the silt yard, bricks from silt with clay as the second recipe; working seasons and the "out of season" reason; a choice of recipe | FR-FLOD-09, FR-FARM-08, FR-PROD-06, FR-PROD-07; 8.10 G1, G4, G5 | M3 | 3 (Tehal: bricks for the Marker Stair) | M3-02 (data), M3-03 (closure lines), M3-14 (rules), M3-22 (mission file) | silt yard in M3-25 (batch A3a) |
| Silt, part 2: spreading silt on plots the flood missed; marsh silt in thin years | FR-FARM-09; 8.10 G2, G3, G7 | M4 | 5 (Orrin Marsh) | M4-05 (rule), M4-13 (map with marsh pockets inside a yard's reach) | none new |
| Sun-drying: the drying floor and dried fish | FR-FARM-10, FR-PROD-06; 8.10 G6, G7 | M4 | 5 (Orrin Marsh) | M4-02 (data), M4-05 (rule) | drying floor in M4-18 (batch A4a), in the place of the fowler's hide |
| Name cords: the name-cord workshop; tier 8; the Crown's twelve; Onshel's purchase | 8.2 chain 11, 8.4, 8.6, 8.8; 8.10 G8, G10 | M4 | 6 (Kurem-Dovar); the Crown in 8 | M4-02 (data), M4-07 (chain), M4-10 (Crown materials) | name-cord workshop in M4-20 (batch A4c), in the place of the jeweller |

Not sized yet: see R-21 in section 11.

## 4. Dependency graph and critical path

Thick arrows are the critical path. Rounded nodes are agent playtest rounds; nothing in the next milestone starts until the round is triaged.

```mermaid
flowchart TD
  K["M0: kernel, applyCommands, CI, S4 agent loop"] --> G{"ENGINE DECISION GATE"}
  S1["M0: S1 render budget, Babylon + Godot (time-boxed)"] --> G
  S2["M0: S2 art routine, third building in at most 60 min"] ==> G
  S3["M0: S3 save persistence, 8-day idle clock starts"] --> G
  N1["M0: naming check round 1"] --> G
  G ==> SG["M1: style guide v1 freeze"]
  G --> C1["M1: sim systems, saves, renderer, UI, mission 1"]
  SG ==> A1["A1: mission 1 set, 8 recipes, 7 walker looks"]
  A1 ==> B1["M1 build: first playable"]
  C1 --> B1
  B1 ==> P1(["Playtest round 1 + triage"])
  P1 ==> A2["A2: mission 2 set, 16 recipes"]
  P1 --> C2["M2: economy systems, lenses, Council, mission 2"]
  A2 ==> B2["M2 build"]
  C2 --> B2
  B2 ==> P2(["Playtest round 2 + triage"])
  P2 ==> A3["A3: missions 3-4 sets, 27 recipes + props"]
  P2 --> C3["M3: Keepers, trade, monument core, missions 3-4"]
  A3 ==> B3["M3 build"]
  C3 --> B3
  B3 ==> P3(["Playtest round 3 + triage"])
  P3 ==> A4["A4: missions 5-6 sets, Sun Needle, first-pass Gate and Crown, 38 recipes"]
  P3 --> C4["M4: late systems, missions 5-8, settler v3"]
  A4 ==> B4["M4 build: whole campaign playable"]
  C4 --> B4
  B4 ==> P4(["Playtest round 4 + triage"])
  P4 ==> A5["A5: monument detail pass, 88 icons, ~90 glyphs, contact sheets"]
  P4 --> C5["M5: text, sound, music, Almanac, accessibility"]
  A5 ==> B5["M5 build: content complete"]
  C5 --> B5
  B5 ==> P5(["Playtest round 5 + triage"])
  P5 ==> RC["M6: tuning, developer playthroughs, EX-01..12, installation rehearsal"]
  S3 -.-> RC
  N1 -.-> RC
  RC ==> P6(["Playtest round 6 on the production bundle"])
  P6 ==> R10["RELEASE 1.0: the player's first look"]
  R10 --> M7["M7: player feedback, P2 items"]
```

**Critical path as tasks:** M0-10 -> M0-11 -> M0-12 -> M0-13 -> M0-15 -> M0-23 -> M0-31 -> M0-32 -> M1-02 -> M1-41..44 -> M1-54 -> M1-56 -> M1-57 -> M2-01 -> M2-24..26 -> M2-34 -> M2-36 -> M2-37 -> M3-01 -> M3-25..29 -> M3-37 -> M3-39 -> M3-40 -> M4-01 -> M4-18..23 -> M4-30 -> M4-32 -> M4-33 -> M5-01 -> M5-03..08 -> M5-19 -> M5-21 -> M5-25 -> M5-26 -> M6-01 -> M6-02 -> M6-03..05 -> M6-13 -> M6-14 -> M6-15 -> M6-16.

**Near-critical chains** (each can become critical):

| Chain | Tasks | Why it matters |
|---|---|---|
| Rules and winnability | M0-05..09 -> M1 systems -> M1-45 (settler) -> M1-46 (tier 2) -> M2..M4 mission tasks -> M6-02 | Eight missions must be winnable by the settler and stay so (EX-02, TR-02, R7, R15). |
| Save safety | M0-24 -> M0-26 (8-day clock) -> M1-24..26 -> fixtures at every tag -> M6-07 | EX-08 needs the 8-day idle result and a fixture from every internal milestone. |
| Engine gate | M0-17..22 -> M0-32 | A Godot win re-plans M1 (section 12). |
| Originality | M0-30 -> M3-31 -> M5-21 -> M6-10 | A late name collision forces renames across text and art (R6). |

## 5. Asset production schedule and cut order

Counts come from PRD 8.3 to 8.6 and 8.9. The split into batches is a plan parameter. "Recipe items" counts building kind recipes, extra house tiers, monument stage slices and named variants.

| Batch | Due for | Needed by | Recipe items | Walker types (20 in all) | Icons and glyphs | Sessions (sum of task S) |
|---|---|---|---|---|---|---|
| A0 (spike S2) | M0 | S1 scene, the routine itself | 3 buildings (1x1, 2x2, 3x3 with two tier variants), at least 10 kit parts | 1 restyled CC0 figure, 2 clips | none | 4 (M0-15, M0-16) |
| A1 | M1 | mission 1 | 8: dirt path pieces, house tiers 1-2, well, flood plot, granary, food stall, watch post; plus rubble and decor props | 7: vendor, warden, carter, buyer, migrant family, leaving family, field hand | icons for 7 kinds and 1 good; glyph sheet v1 (status, severity, controls) | 7 (M1-41..44) |
| A2 | M2 | mission 2 | 16: paved road, carrier station, clay pit, reed camp, basket weaver, kiln, goods yard, trading court, mender's yard, healer's hut, Steward's Hall, reckoner's office, garden bed, palm row, house tiers 3-4 | 4: water carrier, healer, mender, reckoner | icons for 14 kinds and 4 goods; lens and Council glyphs | 6 (M2-24..26) |
| A3 | M3 | missions 3-4 | 28: mission 3 (13 kinds, the silt yard among them, tier 5, Marker Stair 3 stages, 2 emblem variants), mission 4 (6 kinds, tier 6, 2 emblem variants); plus rigid props (trade boat, skiff, pack donkeys, sledge) | 8: tutor, musician, shrine-keeper, caravan, trade boat, fishing skiff, work crew, procession | icons for 18 kinds, 1 monument, about 10 goods; Keeper emblems, trades, knots | 11 (M3-25..29) |
| A4 | M4 | missions 5-8 | 38: mission 5 (4 kinds, tier 7, 2 emblem variants), mission 6 (9 kinds, tier 8, 3 statue variants, Sun Needle 4 stages), **first-pass** Great Water Gate (6 stages) and Crown (8 stages) | 1: storyteller | icons for 13 kinds, 3 monuments, remaining goods | 12 (M4-18..23) |
| A5 | M5 | release | detail pass on the 14 Gate and Crown stages; scaffolds, ramps, block stacks; any gap | none new | all 88 icons re-rendered; about 90 glyphs complete; 5 tutorial pictures; all contact sheets | 12 (M5-03..08) |
| **Total** | | | **about 96** with props (8 + 16 + 28 + 38 = 90 items, plus rigid props and the figure) | **20** | **88 icons, about 90 glyphs** | **52 (realistic about 68, pessimistic about 94)** |

Rules for every batch (they are in each asset task's definition of done):

1. The style guide v1 is frozen first (M1-02). No batch starts before it.
2. Every item: recipe -> `.glb` -> asset lint clean -> origin record -> contact sheet -> seen in the running game.
3. Three items per milestone are timed with a stopwatch (NFR-ART-02). If the median passes 60 minutes, stop and fix the kit or the routine before continuing.
4. The originality review checklist (section 10, REC-ORG) is applied before merge.
5. Icons are rendered from the recipes by the pipeline; glyphs are code-drawn from one sheet. No AI image is shipped unless it passes the same style test and origin record (PRD 5.5).

**Planning assumption to confirm (section 13, O-09):** the Great Water Gate and the Crown are playable in M4 with *first-pass* recipes (all stage slices present, lint-clean, logged, made by the same kit) and get their detail pass in M5. They are not third-party placeholders, but G5 asks for "no placeholders" at each internal milestone.

### Cut order that keeps the "full game" definition

The definition that must survive any cut: all nine mechanic areas, at least 6 missions, about 15 hours, saves that are never lost, 100% origin records, 100% Russian text (EX-01, EX-03, EX-05, EX-06, EX-08). Every cut below is a recorded decision in `decisions.md` (EX-03); the order is a recommendation.

| Order | Cut | Saves | Effect on the definition |
|---|---|---|---|
| 1 | P1 items: Open Valley (FR-MISS-09), calm picture (FR-A11Y-05), turn-back post (FR-ROAD-06, Q6) | 3 to 4 sessions, 1 recipe | none: P1 is outside EX-01 |
| 2 | Music (FR-AUD-04, FR-AUD-05), by the entry EX-12 allows | 3 to 5 sessions and the licence risk R12 | none if recorded (Q4) |
| 3 | Named variants: one Keeper's statue look in place of four; simpler emblem masts | 2 to 3 sessions | none: kinds are unchanged |
| 4 | Detail pass on monument stages kept minimal (first-pass slices plus kit scaffolds) | 4 to 6 sessions | none on counts; G5 style verdict must still be "one set" |
| 5 | Beautification kinds reduced, or late workshops sharing one recipe with a variant | 3 to 6 sessions | EX-03 count of 59 changes: recorded decision |
| 6 | **Reserve option from EX-03: six longer missions in place of eight** | 2 maps, 2 settler plans, their texts and balance: 12 to 18 sessions | allowed by EX-03; which two missions merge is an owner decision (O-12) |
| never | Any of the nine mechanics; fewer than 6 missions; save safety; origin log; Russian text; the originality review | | breaks the definition |

## 6. Agent playtest protocol (D_agent_playtests, mandatory)

**Rule.** From the first playable build (end of M1) onward, every milestone ends with one agent playtest round: a headless part and a browser part. Its findings are triaged into the backlog before any task of the next milestone starts. The round is three tasks at the end of each milestone (headless run, browser personas, triage). Agent playtests add to, and do not replace, the developer playtests and the feel sheet of PRD 16.3.

**Limits.** Agents cannot judge "feel" for the player (G3) and cannot measure frame rate: headless Chromium renders in software, so any performance number from a playtest is ignored. Performance is measured only on the target Mac.

### 6a. Headless runs (Node, no browser)

| Run | Command (to be built in M1) | Checks | Output |
|---|---|---|---|
| Scripted settler, every available mission, Steady | `pnpm settler --mission <id> --seed <n> --preset steady --report <file>` | all goals reached; game years used (against the year limit in missions 7-8); no `SimInvariantError`; no dead end (NFR-REL-01) | JSON report per mission |
| Budget | same run | peak building instances and peak rendered figures at most 80% of the caps (TR-10, NFR-PERF-06) | in the report |
| Closure | `pnpm test:closure` | every line of PRD 8.10 that the current data can express closes (TR-09) | pass or the failing line |
| Goal reachability | content test + settler | each goal uses only listed predicates, enabled knots and buildings unlocked in that mission; the settler's plan reaches each goal | pass or the unreachable goal |
| Determinism and saves | `pnpm replay <log>`; mid-run `serialize -> load -> continue` | same seed and commands give the same hash twice; a save taken at a random tick continues hash-equal | hashes |
| Balance sweep | `pnpm balance --mission <id> --seeds 20 --preset <p>` (20 seeds is a plan parameter; all three presets from M4) | bands of PRD 16.3: food surplus, funds, tier mix, time to each goal and monument stage, peak instances and figures, beautification per lot, warnings per hour, flood strength shares, cords gained per year, knots tied | CSV and a list of runs outside a band |
| Sim cost | `pnpm balance --timing` | average and worst tick time in the largest available city (NFR-PERF-02; indicative on CI hardware) | numbers |

Headless runs never use developer commands; a save marked `devCommandsUsed` is rejected by these tools (FR-SAVE-16).

### 6b. Browser play sessions (Playwright, headless Chromium)

- **Build under test**: the "playtest build" on a Cloudflare Pages preview or a local `vite preview`. It is the release bundle plus the test bridge (M1-49). At the release candidate the personas also run once against the **production bundle**, without the bridge.
- **Browser**: headless Chromium with the SwiftShader flags proven in spike S4, fixed window 1280x800, device pixel ratio 1. A second pass at interface scale 130% for the text reviewer.
- **Input rule**: a persona acts only through real pointer and keyboard events on the DOM and the canvas, as a player would. The bridge may be used to (1) read state for evidence, (2) fast-forward time, (3) convert a tile to screen coordinates, (4) export a save. Any use of a developer command is stated in the report and marks the save.
- **Evidence**: a screenshot at every step that matters (before and after), the DOM text of open panels, the state summary, and at the end an exported save and the command log.
- **Session length**: each persona gets a budget of game years per mission (plan parameter: 3 years for early missions, up to the settler's years-to-goal for late ones) and stops at the first "blocks play" defect.

### 6c. Personas

| Persona | Brief | Plays | Looks for | May use the bridge for |
|---|---|---|---|---|
| **Returning genre fan** | Loves classic historical city builders, reads Russian, has never seen this game. Follows only what the screen says: briefing, goal pills, hints, inspectors, the Council. | Each available mission from the title screen, in order, starting with "Continue" or "New game" | Any moment where the next step is unclear; any idle building, falling house or refusal that does not explain itself in one click (NFR-USE-01, PIL-3); dead ends; goals that cannot be read; minutes of game time to the first tier rise | fast-forward only |
| **Breaker** | Tries to corrupt state and saves. | Any mission; hostile sequences | Commands spammed while paused and running; placement on edges, overlaps, water, flood tiles; demolish under moving walkers; undo edge cases (FR-ROAD-08); saving during flood changes and mid-drag; importing truncated, bit-flipped, oversized and "newer version" files; closing or killing the page during a save; storage errors; hotkeys while typing; window resize; context loss. Expected: no invariant error, no silent failure, damaged saves labelled and kept (FR-SAVE-07, 08, 10, 13; NFR-SEC-01), round-trip hash equal | everything, including developer commands (declared) |
| **Balance and pacing reviewer** | Reads the headless reports first, then plays chosen seeds at mixed speeds. | The seeds flagged by the balance sweep, plus one median seed per mission | Runs outside bands; idle stretches longer than 3 minutes of play at 1x; more warnings per hour than the band; goals reached too early or too late against PRD 8.7 estimates; monument stages that stall; missions near the 80% budget line | state reads and fast-forward |
| **Russian text and interface reviewer** | Native-level Russian reader with an eye for interface. | Every screen, panel, lens legend, message and Council page reachable in the build; counts forced to 1, 2, 5, 21 for plural forms | Any non-Russian or missing string; wrong plural form; an inserted name that is not in the nominative (FR-I18N-04); clipped or overlapping text at 100% and 130% on 1280x800 and with the pseudo-long catalogue (FR-I18N-06); tone against PRD 5.3; any mention of another game (FR-TUTR-06); lenses or previews that rely on hue alone; unreachable controls by keyboard | state reads; language and scale switches |

### 6d. Report template

One file per finding set: `playtests/<milestone>/<persona>/report.md`, plus screenshots and saves beside it.

```markdown
# Playtest report: <milestone> / <persona> / <date> / build <git sha>

## Summary
- Missions and seeds played: ...
- Game time covered: ...
- Verdict: no blocking defect | blocking defect found
- Counts: S1 n, S2 n, S3 n, S4 n

## What was attempted
1. <step, in player terms> -> <what happened>

## Findings
### F-<n>: <one-line title>
- Severity: S1 loses progress | S2 blocks play | S3 wrong or unclear (rule, text, interface) with a workaround | S4 polish
- Area: requirement id(s) or pillar (for example FR-HOUS-05, PIL-3)
- Expected / Actual: ...
- Evidence: screenshots (paths), panel text, state summary, hash
- Repro: command (`pnpm settler ...` or `pnpm replay ...`), mission id, seed, preset, save file path, tick, bridge calls used
- Developer commands used: no | yes (which)
- Suggested test: replay or scenario name that would catch it (TR-08)

## Not tested and why
## Questions for the developer
```

**Triage (the last task of every milestone, DEV).** Each finding gets one outcome: *fix before the next milestone* (always for S1 and S2), *backlog for a named milestone*, or *declined with a reason*. Each confirmed defect first becomes a replay or scenario test, then is fixed (TR-08, TST-M10). Feel-related findings also go on the feel sheet. The triage list is committed as `playtests/<milestone>/triage.md`.

### 6e. What the game must expose (each is a task in the earliest milestone that needs it)

| Need | What | Task |
|---|---|---|
| Deterministic seed | `createSim(..., seed)`; seed, mission and preset recorded in the save envelope and replay header | M0-07, M0-08 |
| Replay | command log with tick and sequence; `pnpm replay` prints checkpoint hashes | M0-07, M0-09 |
| Start parameters in the build | URL parameters `mission`, `seed`, `preset`, `save`, `lang`, `scale` in the playtest build | M1-49 |
| Debug command API | the flagged developer command group (grant funds, set next flood strength, fill a storage, set date by fast-forward); every use sets `devCommandsUsed` | M1-48 |
| Test hooks | a test bridge loaded by dynamic import behind a build flag, absent from the production bundle (CI bundle check): enqueue, `applyCommands`, step N ticks, pause and speed, state summary, hash, last rejections with reason codes, recent events, tile-to-screen, set camera, set the render time value; stable `data-testid` on every control | M1-49 |
| Save export | export and import of `.rcsave` files from the menu and through the bridge; bug bundle (save + command log tail + local message log) | M0-24, M1-25 |
| Headless tools | `pnpm settler`, `pnpm balance`, `pnpm test:closure`, tier 1 and tier 2 CI jobs with reports as artifacts | M1-05, M1-45, M1-46, M1-47 |
| Screenshots | `pnpm shot` with fixed camera, paused sim, fixed time value | M0-28, M1-50 |
| Playtest kit | protocol, persona briefs, report template, runner that collects evidence folders | M1-51 |

## 7. Milestones and task breakdown

Task table columns: **Depends on** lists task ids; **Ids** lists requirement, constraint and state-field ids (SF-xx is a row of the state-field checklist in section 8); **S** is realistic focused sessions. Every task that adds a command or event kind needs a scenario test that uses it (API-M6), and every system task includes unit tests for its rules and at least one headless scenario through the public API (TST-M3); this is part of each definition of done and is not repeated in every row.

### M0. Spikes and engine decision gate

**Goal.** Settle the four unknowns before any feature work, keep the code that is meant to be kept (kernel of `sim-core`, asset kit, origin-log tooling, CI skeleton), and choose the engine with measured numbers.

**Scope.** Spikes S1 (render budget on Babylon.js and on Godot 4.8, Godot time-boxed), S2 (art routine), S3 (save persistence), S4 (agent loop). Kernel with `applyCommands()` and the per-tick command sequence. Naming check round 1. Installation rehearsal 0. Requirement ids: NFR-PORT-01, NFR-PERF-01 (first measurement), NFR-ART-01..03, NFR-ORG-01, NFR-REL-03, NFR-TEST-01, TR-03, FR-ORG-01..08, FR-TIME-02 (core half), EX-08 and EX-11 (first evidence). Constraints: SIM-M1..M8, SIM-M10, SIM-M11, SIM-M13, API-M1, API-M2, API-X2, AST-M1..M14 (pipeline half), INF-M1..M11, POR-M1..M3, TST-M1..M3, TST-M7, TST-M9.

**Deliverables.** Private repository with CI; `sim-core` kernel; asset kit, asset build, lint, contact sheet; origin log and its CI check; `save` package; an installable page on Cloudflare Pages; S1 scenes on both engines; `docs/style-guide.md` v0; `docs/m0-report.md`; `docs/naming-check.md`; ADR `docs/adr/0001-engine.md`; final D_engine in `decisions.md`.

**Exit criteria (all measured, from `architecture.md` "M0 Spikes").**

| Spike | Pass condition |
|---|---|
| S1 Babylon.js in Chrome (installed) | **Must**: base scene (1,000 building instances of 20 meshes, 300 walkers, 160x160 terrain, 60 s camera path) p95 frame time at most 33.3 ms at default display scaling (pixel-ratio cap 1.5 allowed); no frame over 100 ms after the first 5 s; p95 still at most 33.3 ms after a 15-minute soak; walkers animate correctly with per-instance clip and offset. **Recorded, not a pass condition**: stress scene (2,000 and 600), median at most 16.7 ms, cold load at most 8 s, effort hours, agent success rate. |
| S1 Safari Dock app | Measured only if Chrome passes. Failure demotes Safari to "unsupported"; it does not fail the engine. |
| S1 Godot 4.8 native | Same Must rows, inside the time-box of 4 focused sessions (plan parameter, PRD 16.1). If the box ends first, the column is recorded "not measured" with the reason. |
| S2 | Third building in at most 60 minutes of attention including lint, origin record and contact sheet; asset lint 0 errors on all three; origin check 100% and it fails when one record is deleted; `.glb` written from Node loads with correct scale, axes and colours without manual fix-up; contact sheet judged "one consistent set"; the walker bakes and plays in S1. |
| S3 Chrome installed | Save survives app quit, browser restart, macOS reboot and a new deploy through the update prompt; 20 of 20 window-close trials leave a loadable newest save or an intact previous one; 10 tab-kill trials never leave an unreadable newest slot without an intact older one; export -> clear site data -> import gives an identical state hash; raw fallback works when compression is absent. The 8-day idle check is **started** here; it blocks release 1.0 (EX-08), not M0. |
| S4 | `pnpm test` (kernel unit tests, one determinism test, one scenario) green in under 60 s; `pnpm shot` writes a non-blank PNG showing terrain, buildings and walkers, in the agent sandbox or on CI (recorded which); 3 runs differ by at most 0.5% of pixels; build + origin check + preview deploy green; whole workflow at most 10 minutes; the agent completes the recipe-colour edit-verify cycle alone. |

**ENGINE DECISION GATE (task M0-32; the developer decides, the rule recommends).**

1. Babylon/Chrome passes all Must rows, and S3 (Chrome) and S4 pass: **stay on Babylon.js**, whatever Godot's numbers are.
2. Babylon/Chrome fails a Must row after one optimisation pass (instancing check, pixel-ratio cap, shadows off) and Godot passes: **switch to Godot** (section 12).
3. Both pass but S3 (Chrome) fails: prefer the native-shell fallback of the stack decision first, Godot second.
4. Both fail: reduce the scene (walker count, map size), repeat once, then revisit scope (the fallback of PRD Q8 option B: scale populations down).
5. A developer preference for the Godot editor may override rule 1; the cost is section 12.

The gate also closes these open items in the ADR: Safari supported or not; baked-animation walkers or rigid parts; static shadow map or none; palette UVs or vertex colours and the texel density; `CompressionStream`, `persist()` and backup-folder behaviour; screenshots in the sandbox or only on CI; built `.glb` files committed or built in CI. If Godot wins, D_godot_language is decided here.

**Dependencies.** Owner actions: private GitHub repository, Cloudflare account with a Pages token, access to the target Mac (O-05).

**Risks.** Unverified Babylon.js facts (instance culling, animation buffer layout) cost extra sessions (R-02); the Godot box runs out before numbers exist (R-03); headless WebGL does not work in the agent sandbox, so the screenshot loop runs on CI only and is slower (R-04); the art routine misses 60 minutes (R-01, the critical path).

**Size.** L; sessions optimistic 47, realistic 61, pessimistic 85.

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M0-01 | Owner answers for M0 | Ask Q1 (measure and rehearse on the target Mac?), Q9 (Mac model, macOS version, mouse or trackpad) and Q3 (title). Create the private repository and the Cloudflare Pages project | none | Q1, Q3, Q9, D_repo, D_deploy, EX-11 | Answers appended to `decisions.md`; the target Mac for all M0 measurements is named | DEV | 1 |
| M0-02 | Repository skeleton | pnpm workspaces; TypeScript `strict` with project references; empty packages and tools as in the architecture tree; ESLint import boundaries; `sim-core` compiled with `lib: ["ES2022"]` and restricted imports and globals; versions pinned by the lockfile, each dependency with a stated reason | M0-01 | INF-M1, INF-M2, SIM-M1, SEC-M5 | `pnpm i`, type-check and lint are green; a deliberate import of a DOM type or of `ui` inside `sim-core` fails lint (negative test) | CA | 1 |
| M0-03 | Agent instructions and originality rules | Instruction file for the coding agent repeating FR-ORG-01 and FR-ORG-05 and "do not consult other games' data or code"; `docs/originality-checklist.md` with the nine questions of PRD section 15; pull-request template linking it; test policy (no wall clock, no real randomness, no network, no tests of engine internals) | M0-02 | FR-ORG-01, FR-ORG-02, FR-ORG-05, FR-ORG-08, ORG-M1, ORG-M3, ORG-X1, ORG-X2, TST-X1, TST-X3 | Files exist; the PR template shows the nine questions; a repository search finds no reference to another game | CA | 1 |
| M0-04 | CI skeleton (tier 1) | One GitHub Actions workflow: install (cached) -> type-check -> lint -> tests -> build. No second CI system, no containers | M0-02 | INF-M6, INF-X4, INF-S1, TST-M9, NFR-TEST-01 | Workflow green on push and on pull request; duration recorded | CA | 1 |
| M0-05 | Kernel 1: numbers, random streams, hash | `fixed.ts` (32-bit integer and fixed-point helpers, `Math.imul`); seeded generator with named sub-streams (walkers, flood, events, migration, mission), its state in sim state; 32-bit `hash()` over the canonical serialisation; lint bans on float transcendental functions and on `Map`, `Set` and object-key iteration in rule code | M0-02 | SIM-M4, SIM-M5, SIM-M6, SIM-X1, SIM-X2, NFR-REL-03, SF-12 | Unit tests green; a test shows that an extra random call in one stream leaves the other streams unchanged | CA | 1 |
| M0-06 | Kernel 2: tick, calendar, scheduler | Integer tick counter; calendar read from `calendar.json` (40 ticks a day, 24 days a month, ten months, seasons of 3, 4 and 3 months as data); `kernel/scheduler.ts` with one fixed system order, cadences (tick, daily, monthly, yearly) and `id % cadence` staggering | M0-05 | SIM-M3, SIM-M8, SIM-M9, SIM-X3, FR-ORG-03 | Tests: one year is 9,600 ticks; changing season lengths in data changes the calendar with no code change; the file header says how the values were derived | CA | 1 |
| M0-07 | Kernel 3: public API, `applyCommands()`, command log | `sim-core/api` is the only surface: `createSim`, `loadSim`, `enqueue`, `applyCommands`, `step`, `view`, `serialize`, `hash`. One apply routine serves both `step()` (start of the tick) and `applyCommands()` (no tick advance, no system runs). The command log stores each command's tick **and its sequence number within the tick**; the replay runner applies all commands of tick T in sequence order before stepping to T+1. Player mistakes return reason codes (text keys); results are returned, never called back | M0-06 | API-M1, API-M2, API-M4, API-X2, SIM-M2, SIM-M10, SIM-M11, FR-TIME-02 | Test: the same commands applied through `applyCommands()` while not stepping, and at tick start while running, give identical hashes live and in replay; `applyCommands()` leaves the tick unchanged; a rejected command returns a text-key code and does not throw | CA | 2 |
| M0-08 | Grid, stores, serialisation | Row-major grid with `terrain`, `height`, `road`, `occupant` layers; `BuildingStore` and `WalkerStore` as struct-of-arrays with generation counters and lowest-free-index reuse; commands "place road along a path", "place building", "demolish area"; `serialize` and `loadSim` with id tables; `docs/state-field-checklist.md` with the four SIM-M13 points | M0-07 | SIM-M7, SIM-M13, SIM-X5, SIM-X6, SAV-M2, SAV-X4, API-X3, API-M6 | `serialize -> load -> N ticks` hash-equals an uninterrupted run; no class instance per tile or walker; one scenario test per command kind | CA | 2 |
| M0-09 | Determinism test, first scenario, first golden replay | Scenario DSL (given map, commands at ticks, expected predicates); determinism test run twice per job; one golden replay in `tests/replays/`; `pnpm test` and `pnpm replay` | M0-08, M0-04 | TST-M1, TST-M2, TST-M3, TST-M9, TST-X1, TR-03, SAV-M5, API-M2 | `pnpm test` green in under 60 s locally and on CI; changing one rule constant breaks the golden hash (negative test) | CA | 1 |
| M0-10 | Style guide v0 | `docs/style-guide.md` from PRD 5.5 and the architecture's rule categories: scale, proportions, palette of 32 to 48 named slots, texel density, shading, geometry budgets, the shared materials (palette-lit, terrain, water, walker, ghost) | M0-02 | AST-M4, AST-M5, AST-M6, AST-M7, REN-M11 | Document committed; one palette file is the single colour source; open choices listed for the S2 verdict | DEV + CA | 1 |
| M0-11 | Asset kit: parts and recipe schema | At least 10 parts as pure geometry functions (battered wall, flat roof with parapet, doorway, awning on poles, outside stair, storage jar, dome, column, palm, reed clump); recipe schema with variants and `progress` slices | M0-10 | AST-M2, AST-M3, AST-M9 | Unit tests per part; `asset-kit` has no engine import (lint) | CA | 2 |
| M0-12 | Asset build: recipes to `.glb` | `tools/asset-build` evaluates recipes and writes `.glb` with glTF-Transform in Node; palette texture; the same input gives byte-identical output | M0-11 | AST-M1, AST-M2, AST-S2, AST-X4, AST-X5 | A recipe builds from Node; two builds are byte-identical; no engine exporter is used | CA | 1 |
| M0-13 | Asset lint and contact sheet | Lint per `.glb`: triangle budget, bounds inside the footprint, origin and axes, approved material only, palette colours only, texel density, size limit. Contact-sheet script per category | M0-12 | AST-M8, AST-M14, NFR-ART-01, NFR-ART-03 | Lint fails on a deliberately off-palette asset; a contact sheet PNG is produced | CA | 1 |
| M0-14 | Origin log and CI origin check | JSONL schema of the architecture; `tools/origin-check` with its five rules; CI step | M0-12, M0-04 | AST-M10, AST-M11, AST-M12, AST-X1, FR-ORG-04, NFR-ORG-01 | 100% of built files covered; CI fails when one record is deleted (negative test) | CA | 1 |
| M0-15 | S2: three buildings, the third timed | Three recipes (one 1x1, one 2x2, one 3x3 with two tier variants) taken from the mission 1-2 list so that they can be kept; stopwatch on the third from empty recipe to visible in the running scene, including lint, origin record and contact sheet | M0-13, M0-14 | AST-S1, NFR-ART-02 | Third building in at most 60 minutes of attention (recorded); lint 0 errors on all three; each `.glb` loads with correct scale, axes and colours and no manual fix-up | AP + DEV | 2 |
| M0-16 | S2: walker base | Choose a CC0 rig and two clips; log source address and licence check date; restyle by a headless Blender Python script; export `.glb`; clip list JSON | M0-12 | AST-M13, AST-S3, FR-ORG-07 | Restyled mesh with 2 clips exported and logged; at most 500 triangles and one material | AP + DEV | 2 |
| M0-17 | S1: shared scene description | JSON scene description and its generator: base scene and stress scene as defined in S1 | M0-02 | POR-M1, POR-M2 | Both engines can load the same file; nothing engine-specific in it | CA | 1 |
| M0-18 | S1 Babylon.js: static scene | Exact pinned Babylon.js version, deep imports; terrain in 25 chunks; water with a level uniform; thin-instanced buildings with pre-sized buffers (kit meshes, or grey-box stand-ins until M0-12 is done); orthographic camera with four headings and own input; `docs/engine-api-notes.md` for the agent | M0-17 | REN-M1, REN-M2, REN-M3, REN-M4, REN-M5, REN-M6, REN-X3, REN-X4, INF-M2 | The base description renders; one draw call per source mesh; `thinInstanceSetBuffer` is called only at creation and on growth | CA | 2 |
| M0-19 | S1 Babylon.js: walkers | Baked vertex animation on thin instances with per-instance clip and time offset (instance buffer named `bakedVertexAnimationSettingsInstanced`); multi-part mesh merged before baking; walker instancer always active. If it cannot be made reliable: rigid-part walkers | M0-18, M0-16 | REN-M6, REN-M7, REN-S3, REN-X1 | 300 walkers animate with at least 2 clips and random offsets; the result (baked animation or fallback) is recorded | CA | 2 |
| M0-20 | S1: measurement harness | Scripted 60 s camera path; frame time median, p95, p99; draw calls; load time; 15-minute soak; JSON output; dev statistics overlay | M0-18 | REN-M12, REN-M13 | One command writes the numbers file for a scene | CA | 1 |
| M0-21 | S1: Babylon.js measurements on the target Mac | Base and stress scenes in Chrome as an installed app, on power and on battery; one optimisation pass if a Must row fails. Safari Dock app only if Chrome passes | M0-19, M0-20, M0-25, M0-01 | NFR-PERF-01, REN-M13, REN-S4, POR-M2 | Every Chrome row of the S1 table is filled in `docs/m0-report.md`; Safari rows are filled or marked "not measured" with the reason | DEV | 2 |
| M0-22 | S1: Godot 4.8 spike, **time-boxed to 4 sessions** | The same scene file in Godot 4.8 native: `MultiMeshInstance3D` per mesh, vertex-animation shader with per-instance data, orthogonal camera, native macOS export, the same metrics; effort hours and agent success rate recorded. No Godot web export | M0-17, M0-15, M0-16, M0-20 | POR-M2, POR-X1, NFR-PORT-01 | The Godot column of the S1 table is filled, or marked "not measured: time-box used up" | CA + DEV | 4 |
| M0-23 | S2 verdict | The developer judges the contact sheet "one consistent set" (yes or no, with the image); settles palette UVs or vertex colours, the texel density and "commit built `.glb` or build in CI"; records what the owner's named AI tools were used for and what they could do | M0-15, M0-16, M0-19 | AST-M6, AST-M14, AST-S2, NFR-ART-03 | The S2 table is complete in the report; the three open items are closed | DEV | 1 |
| M0-24 | S3: `save` package | Envelope; binary container (JSON header plus typed-array bytes); gzip when `CompressionStream` exists, else raw, recorded in the envelope; one IndexedDB transaction per save; 3-slot rotation; export and import (import never overwrites, size caps and bounds checks); `persist()` and `estimate()`; typed results | M0-08 | SAV-M1, SAV-M6, SAV-M7, SAV-M8, SAV-M9, SAV-M12, SAV-M13, SAV-M14, SAV-X1, SAV-X5, SEC-M3 | Node tests green; a 1-2 MB save writes and reads back hash-equal; a truncated file is refused with a typed result | CA | 2 |
| M0-25 | S3 and S4: installable page and Cloudflare Pages deploy | Vite app with `vite-plugin-pwa` in prompt mode; Direct Upload from the workflow through `cloudflare/wrangler-action`; `main` to production, other branches to previews; `_headers` (immutable hashed assets, no-cache entry files, Content-Security-Policy self only); the token only in GitHub Actions secrets | M0-04, M0-24 | INF-M3, INF-M4, INF-M7, INF-M8, INF-M9, INF-M10, INF-M11, INF-X1, INF-X2, SEC-M4, SEC-X2, NFR-PRIV-01 | A preview address loads; the network panel shows requests to the game's own origin only; a search finds no token in the repository or the bundle | CA + DEV | 2 |
| M0-26 | S3: persistence checklist in Chrome | Run the S3 table on the target Mac with the installed app; record `persist()`, `CompressionStream` and backup-folder behaviour; **start the 8-day idle clock**. Safari Dock app only if S1 kept Safari | M0-25, M0-01 | EX-08, SAV-M8, SAV-S1, SAV-S4, FR-SAVE-11 | Every Chrome "must pass" row passes; the start date of the 8-day check is in the report | DEV | 2 |
| M0-27 | Installation rehearsal 0 | On the target Mac: clean Chrome profile -> open the address -> install -> first save, timed. Note Mac model, macOS, Chrome version and pointing device. Set the provisional default of the scroll gesture: "move view" for the built-in trackpad, "zoom" for a mouse | M0-26 | EX-11, FR-UI-16, FR-OFF-03, Q9 | Times and device recorded in the report; the default is written to the settings defaults file | DEV | 1 |
| M0-28 | S4: `pnpm shot` | Playwright in headless Chromium with the SwiftShader flags; loads the S1 scene with fixed camera, paused time, fixed canvas size and device pixel ratio 1; the render time value is set by the harness; writes a PNG | M0-18, M0-04 | TST-M7, TST-X2, REN-M15 | PNG is non-blank and shows terrain, buildings and walkers; 3 runs differ by at most 0.5% of pixels; recorded whether it works in the agent sandbox or only on CI | CA | 1 |
| M0-29 | S4: agent edit-verify loop and CI budget | The agent alone changes a colour in a recipe, rebuilds, and shows the change in a screenshot. The full workflow runs build, origin check and preview deploy | M0-28, M0-14, M0-25 | INF-M6, INF-S1 | Cycle time recorded; the whole workflow takes at most 10 minutes | CA | 1 |
| M0-30 | Naming check, round 1 | A script lists every proper noun in the PRD tables (title and its alternates, river, people, Keepers, months, seasons, towns, partners, strands, knots, monuments, building, goods and walker names, Russian and English). Each is searched once for collisions with existing games and with real deities or places, starting with the names the review listed (Kesh, Oruma, Wayfinder, Silt, Orrin) and the leading «Ил» of the Russian title | M0-03 | FR-ORG-06, NFR-ORG-02, ORG-M1, Q3, Q10 | `docs/naming-check.md` lists every name with its result; every collision has a rename proposal for the owner | DEV + CA | 2 |
| M0-31 | M0 report | `docs/m0-report.md`: tables S1 to S4 with numbers, screenshots, effort hours, agent success rate, and each "unverified" fact of the architecture now settled or still open | M0-21, M0-22, M0-23, M0-26, M0-27, M0-29 | POR-M2, NFR-PORT-01 | Every row of every spike table has a value or a stated reason | CA + DEV | 1 |
| M0-32 | **Engine decision gate** | Apply rules 1 to 5; write the ADR with the measured numbers; append the final D_engine to `decisions.md`; close the open items listed above; remove the losing engine's spike code so that one front-end remains; if Godot wins, decide D_godot_language and re-plan by section 12 | M0-31, M0-30 | POR-M3, POR-M4, POR-M5, POR-X2, POR-X3, FR-OFF-04 | ADR merged before any M1 task starts; `decisions.md` updated; one engine front-end in the repository | DEV | 1 |

### M1. Internal 1: vertical slice (mission 1, "First Furrow")

**Goal.** Mission 1 is playable end to end on the chosen engine with real art, Russian text and safe saves. This is the **first playable build**, so everything agent playtests need is built here and the first playtest round closes the milestone.

**Scope.** Roads, house lots (tiers 1-2 shown; all 8 tiers are data), wells, the flood, flood plots (barley), granary, food stall, watch post and fire, the Year Ring, pause and speeds, saves, Russian text, mission 1 goals (population 250; 60 barley in store), the Council pays wages.
Requirement ids: FR-ROAD-01, 03, 04, 07, 08; FR-HOUS-01..08, FR-HOUS-10 (first version); FR-WALK-01, 02, 03, 04 (state), 05, 07, 08; FR-WATR-01; FR-FLOD-01..04, 06, 07; FR-FARM-01..03, 07; FR-LABR-01, 02, 04; FR-PROD-02, 03 (flood plot to granary only); FR-STOR-01 (granary), 04, 06; FR-RISK-01..03, 05 (fire); FR-ECON-01 (first lines), 04, 05; FR-MISS-02, 03 (population, stock), 05; FR-TIME-01..05; FR-TUTR-01, 05; FR-UI-01..05, 08, 09, 10, 12, 13, 15, 16; FR-I18N-01..06; FR-A11Y-01, 04; FR-SAVE-01..11, 13..16; FR-SET-01 (first pages), 02, 03; FR-UPD-01, 03; FR-OFF-01..03; FR-ORG-01..08. NFR-PERF-01, 03, 04, 05, 06; NFR-REL-02, 03; NFR-SAVE-01; NFR-ART-01..03; NFR-ORG-01; NFR-USE-01, 02; NFR-PRIV-01; NFR-SEC-01; NFR-TEST-01. TR-01..05, TR-06 (main layout), TR-07, TR-08, TR-09 (v1), TR-10.

**Deliverables.** A tagged build on Cloudflare Pages (production bundle and playtest preview); mission 1 frozen map; content data set 1; asset batch A1 and seven walker looks; `ru.json` and `en.json`; settler v1; tier 1 and tier 2 CI jobs; balance tool v1; test bridge; playtest kit; feel sheet v1; save fixture "internal-1"; playtest round 1 reports and triage list.

**Exit criteria.**
- The developer's 10-item behaviour checklist passes and one uninterrupted 60-minute self-session ends in the goal or a recoverable setback, with no crash and no dead end (the former G2; PRD 16.1).
- Tier 1 green in under 3 minutes of headless tests and about 10 minutes for the whole workflow (NFR-TEST-01, TST-M9). Tier 2: the settler completes mission 1 on Steady; TR-10 green (peaks at most 80% of both caps); TR-09 v1 green and failing on a deliberately broken value.
- Acceptance criteria of PRD 7.1, 7.2, 7.3, 7.14 and section 10 that are simulation facts and belong to this scope are headless scenario tests (TR-01); the coverage audit lists no gap in scope.
- Saves: round-trip exact (NFR-SAVE-01); corrupted save is labelled and kept; newer-version save refused; fixture "internal-1" committed (EX-08 evidence).
- On the target Mac: at least 30 fps in the mission 1 city and in the synthetic reference scene (1,000 instances, 300 figures); Dock click to a loaded city in under 60 s; title screen and Continue each within 5 s (NFR-PERF-01, 03; G1).
- 100% of visible text in scope comes from `ru.json`; zero string literals (lint); `en.json` has the same keys (NFR-TXT-01 for this scope, UI-M6, UI-M7).
- Asset lint clean; origin check 100%; three timed assets each under 60 minutes; contact sheets reviewed with no open "out of place" item (NFR-ART-01..03, NFR-ORG-01).
- The production bundle contains no dev-only code (bundle check; INF-X3, MAP-M7).
- Agent playtest round 1 done; every finding triaged; no open S1 or S2 finding.

**Dependencies.** M0-32 (engine fixed), M0-23 (art routine proven).

**Risks.** The widest milestone: almost every package gets its first real code (R-05). The settler must be good enough to win mission 1 (R-08). The asset routine meets its first real batch (R-01).

**Size.** XL; sessions optimistic 81, realistic 105, pessimistic 146.

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M1-01 | Feel sheet v1 and the slice checklist | Written list of what the player is known to enjoy and dislike in the genre, as checks mapped to pillars PIL-1..5; the 10-item behaviour checklist for the vertical slice; pacing metrics to note after each session | M0-32 | G2, G3; PRD 16.3 | `docs/feel-sheet.md` and `docs/slice-checklist.md` committed | DEV | 1 |
| M1-02 | **Style guide v1 freeze** (gate for all asset batches) | Fold the S2 verdict into `docs/style-guide.md`: final palette slots, kit module size and footprints, texel density, sun and ambient, triangle budgets, category silhouette cues, icon view, glyph grid and stroke | M0-32, M0-23 | AST-M4, AST-M5, AST-M6, AST-M7, REN-M11, NFR-ART-03 | Version 1 tagged; lint thresholds updated to it; no asset batch task starts before this | DEV + CA | 1 |
| M1-03 | Content schemas and compile step | Schemas and validators for goods, buildings, walkers, housing tiers, calendar, flood, economy, missions; `compile.ts` to `ContentDb` with id tables and cross-reference checks; every data file carries a header on how its starting values were chosen | M0-32 | SIM-M9, ORG-M2, FR-ORG-03, TST-M5, TR-04 | Content tests fail on a broken reference and on a missing header | CA | 2 |
| M1-04 | Content data set 1 | `flood.json`, `economy.json`, all 24 goods, all 8 housing tiers, building and walker kinds of mission 1, service durations; values from PRD sections 6 to 8 as tunables | M1-03 | SIM-M9, ORG-M2, FR-HOUS-03, FR-ORG-03 | Compiles; no rule number in code (review item) | CA | 1 |
| M1-05 | **TR-09 economy closure test v1** | Tier 1 content test that recomputes PRD 8.10 from the data files: A1..A8 (a staffed 4x4 flood plot at 70% fertility feeds at least 3 times the residents needed to staff it; mission 1 food plan covers its goal population; mission 1 jobs fit its workforce; every tier a goal names is unlocked in that mission). Written so that later lines (B to F) are added as data arrives. `pnpm test:closure` | M1-04 | TR-09, TST-M5, SIM-M9 | Green on the data; fails when one value is deliberately broken (negative test); runs on every change of content data | CA | 1 |
| M1-06 | Text runtime, catalogues and lint | `ru.json` (source) and `en.json` (same keys); formatter with `{name}` parameters, the four Russian plural forms and number formatting, under about 100 lines; lint rule against string literals; CI check that every used key exists; pseudo-long test catalogue | M0-32 | FR-I18N-01, FR-I18N-02, FR-I18N-03, FR-I18N-06, UI-M6, UI-M7, UI-M8, UI-S4, TR-04 | A literal string in a component fails lint; a missing key fails CI; language switches without restart | CA | 1 |
| M1-07 | Fonts | Choose one or two OFL families with full Cyrillic; read and record the licence; subset to Latin and Cyrillic WOFF2; self-host, preload, `font-display: swap`; origin record | M1-06, M0-14 | FR-I18N-05, UI-M9, UI-X2, FR-ORG-07 | Fonts load offline; origin check passes for them | DEV + CA | 1 |
| M1-08 | Map format and codec | `map.json` (versioned metadata, layer table, hash) and `layers.bin` (`height`, `terrain`, `fertility`, `resource`, optional `decor`); flood never stored; codec reuses the save container | M0-24, M0-32 | MAP-M1, MAP-M2, MAP-X2 | Round-trip test; hash check at load | CA | 1 |
| M1-09 | Map generator | Eight seeded stages with their own random sub-streams, integer or table arithmetic only; `pnpm map:gen` writes candidates with a preview image and a score sheet | M1-08 | MAP-M3, MAP-S2, MAP-X1, MAP-X3 | The same seed and parameters give the same map hash on two runs | CA | 2 |
| M1-10 | Static map validator | Buildable region size, floodplain tile range, required resources reachable from the entry point, river continuous, monument rectangle, entry and exit connected | M1-08 | MAP-M5, TST-M6, TR-05 | Fails on a hand-broken map (negative test) | CA | 1 |
| M1-11 | Mission 1 map, frozen | Generate candidates for Naveth (96x96, one bank, wide gentle floodplain), validate, pick one, freeze it; record its hash in `mission.json`; origin record | M1-09, M1-10, M1-04 | MAP-M4, FR-MISS-01, AST-M10 | Frozen map committed; mission file validates; the map is never regenerated | DEV + CA | 1 |
| M1-12 | Grid layers, regions and derived-layer checks | Remaining layers (`resource`, `flood`, `fertility`, `desirability`, `region`, `overlayScratch`); connected-region recompute; "rebuild from scratch" functions and a debug check for each derived layer | M0-08 | SIM-M14, MAP-M2 | Debug check passes in all scenarios; derived layers are not in the hash | CA | 1 |
| M1-13 | Road graph and pathfinding | Junction graph; integer A*; path cache keyed by road version; nearest-taker search; request queue with a per-tick budget served in walker-id order; off-road search inside a region | M1-12 | SIM-M12, SIM-M6, FR-WALK-07 | A burst of 500 requests never exceeds the budget in one tick; results identical across runs | CA | 2 |
| M1-14 | Roads, placement, demolish, undo | Road drag with the shorter L-shape and a flip; road-access rule as data (touching, or within N tiles for lots and plots, none for wells); `canPlace` with reason codes; demolish area with refund window in game days; "undo last placement" by the state rule | M1-13, M1-04 | FR-ROAD-01, FR-ROAD-03, FR-ROAD-07, FR-ROAD-08, FR-ECON-04, FR-ECON-05, SIM-M10, SIM-M15, SF-01 | PRD 7.1 criteria for preview, road distance and undo are scenario tests; undo result is the same whatever real time passed (replay test); SF-01 undo record checked | CA | 2 |
| M1-15 | Flood system | Yearly level curve as an integer table; five strengths with per-mission weights; derived `flood` layer; fertility refill by days under water and carry-over; forecast on the first day of Dust with accuracy; flooded road tiles unusable with a reason | M1-12, M1-04 | FR-FLOD-01, FR-FLOD-02, FR-FLOD-03, FR-FLOD-04, FR-FLOD-06, FR-ROAD-04, SIM-X1, SF-03 | PRD 7.3 criteria in scope are scenario tests; flood stream only; SF-03 checklist ticked for strength, forecast, fertility | CA | 2 |
| M1-16 | Flood plots | Drawn rectangle from the minimum to the maximum side, one building instance; idle under water, sown when dry, grows if staffed, harvested once in Sickle; yield from tiles, fertility and staffing; field-hand job span; expected-yield query with its three factors | M1-15, M1-14 | FR-FARM-01, FR-FARM-02, FR-FARM-03, FR-FARM-07, SF-03 | Yield scenario matches the formula; SF-03 checklist ticked for rectangle, crop, sown flag, staffed-day count | CA | 1 |
| M1-17 | Housing | House lots by rectangle; tiers from data; monthly staggered evaluation with rise and fall counters; larder; warning state; "missing for next tier" query; residents leave on a fall; vacant lot kept | M1-14 | FR-HOUS-01, FR-HOUS-03, FR-HOUS-04, FR-HOUS-05, FR-HOUS-06, FR-HOUS-07, FR-HOUS-08, SIM-M15, SF-01 | Rise and fall scenarios of PRD 7.1 pass with exact month counts; SF-01 checklist ticked | CA | 2 |
| M1-18 | Migration, mood v1, labour pool v1 | Migrant families from the entry point by mood and vacancy; mood from the inputs that exist; workforce from tiers; staffing by building age; efficiency and the idle threshold | M1-17 | FR-HOUS-02, FR-HOUS-10, FR-LABR-01, FR-LABR-02, FR-LABR-04, SIM-M5, SF-04 | Mood parts sum to the mood; a building without road access gets no workers | CA | 1 |
| M1-19 | Walkers | Walker columns; patrol walkers (random branch with recent-tile bias, step budget, shortest return); per-house service timers; destination walkers; patrol route traces as a ring buffer in state; fixed walker count per building | M1-13, M1-17 | FR-WALK-01, FR-WALK-02, FR-WALK-04, FR-WALK-07, FR-WALK-08, SIM-M5, SF-02 | Dead-end and T-junction scenarios of PRD 7.2 pass with a fixed seed; traces are saved and hashed (SF-02) | CA | 2 |
| M1-20 | Well, granary, cartage, food stall | Well reach on groundwater tiles; granary storage by total room; harvest carter to the nearest taker, never losing goods; stall buyer fetches from storage; vendor tops up larders | M1-19, M1-16 | FR-WATR-01, FR-STOR-01, FR-STOR-04, FR-STOR-06, FR-PROD-02, FR-PROD-03, FR-WALK-03, SF-05 | A house with a well and barley rises to tier 2 within the delay plus one month (scenario) | CA | 2 |
| M1-21 | Fire and the warden | Fire risk per building kind, reset by a passing warden; marker at 60; fire at 100 by monthly chance; spread to touching buildings above 60; rubble keeps the footprint; rebuild command | M1-19 | FR-RISK-01, FR-RISK-02, FR-RISK-03, FR-RISK-05, SF-11 | Fire scenario with a fixed seed; monuments, roads and plots never burn | CA | 1 |
| M1-22 | Treasury v1 and mission v1 | Funds, costs, ledger lines, "the Council pays wages" start value; `mission.json` with start values and allowed buildings; goal predicates population and stock; goal progress; victory with "move on" or "stay and govern"; start parameters in the save envelope | M1-18, M1-20 | FR-ECON-01, FR-MISS-02, FR-MISS-03, FR-MISS-05, SIM-X4, SF-09, SF-10 | The victory event fires in the tick all goals hold; mission file validates | CA | 2 |
| M1-23 | Golden replays and acceptance coverage audit | One short golden replay per system group and one for the mission 1 start; a script that maps every PRD section 7 acceptance criterion to a scenario test id and lists the gaps | M1-22, M1-21 | TR-01, TR-02, TST-M2, TST-M3, API-M6 | Audit report committed; no gap for the criteria in M1 scope | CA | 1 |
| M1-24 | Saves in the game | Full state through `serialize`; envelope with the non-hashed interface section (camera, Herald log, last lens) and the profile store (settings, hint history, campaign progress); autosave every 5 minutes of unpaused play, at year start, on hide and close, before loading; 3 autosaves and 3 yearly checkpoints per city; manual, quick save and load | M0-24, M1-22 | FR-SAVE-02, FR-SAVE-03, FR-SAVE-04, FR-SAVE-14, FR-SAVE-15, SAV-M1, SAV-M2, SAV-M6, SAV-M7, SAV-X4, NFR-SAVE-01, NFR-PERF-04 | Changing the camera does not change the state hash; a save without the interface section loads; no visible pause when saving | CA | 2 |
| M1-25 | Load safety, errors, bug bundle | Verify format, version range, hash, bounds and core invariants on load; "damaged" label, older save offered, damaged one exportable; newer-version refusal; typed storage errors with Russian text and a next step; read-back check; top-level error handler (pause, no autosave after an invariant error, "reload last save", "save a report file") | M1-24 | FR-SAVE-07, FR-SAVE-08, FR-SAVE-10, FR-SAVE-13, SAV-M10, SAV-M11, SAV-M12, SAV-M13, SAV-X2, SAV-X3, SAV-S2, SAV-S3, NFR-SEC-01, SEC-M3, SEC-X1, TST-M4 | Corrupted-payload and newer-version tests pass; a forced invariant error leaves the last autosave untouched | CA | 2 |
| M1-26 | Migrations and fixtures | `migrations/vN_to_vN+1.ts` chain; fixture generator from a scripted city; CI loads every fixture and steps it 1,000 ticks; fixture and replay tools reject saves marked `devCommandsUsed` | M1-24 | FR-SAVE-09, FR-SAVE-16, SAV-M3, SAV-M4, SAV-M5, TST-M4, TR-03, INF-S3, SF-13 | A dummy shape change with its migration loads the old fixture; a flagged save is rejected by the tools | CA | 1 |
| M1-27 | Renderer core | Scene on the chosen engine; camera with fixed tilt, four headings, four zoom steps; terrain chunks; map-sized data textures updated by dirty rectangles; water with an interpolated level uniform; mirrors updated only from events and dirty sets; `SimView` types read-only with a dev-mode hash check that no adapter wrote to state | M0-32, M1-12 | REN-M3, REN-M9, REN-M10, REN-M11, REN-S1, API-M3, API-X1, API-X3, FR-UI-08, FR-FLOD-01 | The flood visibly rises and falls smoothly; dev check proves no write through the view; no engine type in commands, events or view | CA | 2 |
| M1-28 | Instancers, picking, ghost | One source mesh per (kind, variant, stage) as thin instances; chunked road meshes; props; pointer ray to the height field to a tile; walker picking by screen distance; ghost tinted by `view.canPlace` with a pattern and a reason | M1-27, M1-14 | REN-M4, REN-M5, REN-M6, REN-M8, REN-X1, REN-X2, REN-X5, FR-UI-03 | No mesh picking and no rule logic in the renderer (review items); ghost validity always equals the core's answer | CA | 2 |
| M1-29 | Walker rendering | Figures by the method the gate chose; carried props as instanced meshes placed from walker data; interpolation between ticks | M1-28, M1-19 | REN-M7, REN-X7, FR-WALK-05 | 300 figures move smoothly at 1x, 2x and 4x; no bone attachment | CA | 1 |
| M1-30 | Render robustness | Picture presets (sharp, balanced, fast) through the pixel-ratio cap; "suggest fast once" rule; lower drawing rate when paused and idle; context loss and restore from sim state; dev statistics overlay; test-settable time value | M1-27 | REN-M12, REN-M13, REN-M14, REN-M15, REN-S2, REN-X4, FR-TIME-05, FR-SET-03, NFR-PERF-05, NFR-REL-02 | A forced context loss recovers the same city; the idle title screen draws at the reduced rate | CA | 1 |
| M1-31 | Game loop and bridge to the interface | Accumulator loop; pause, 1x, 2x, 4x; slow-down with the effective speed shown when steps hit the cap; `applyCommands()` while paused; event routing; `ui-bridge` sampling at 4 to 10 Hz and on events | M0-07, M1-27 | FR-TIME-01, FR-TIME-02, FR-TIME-04, API-M4, UI-M5, SIM-X3, FR-UI-10, FR-A11Y-04 | Building while paused takes effect at once and the date does not move (browser test) | CA | 1 |
| M1-32 | Input router, hotkeys, camera input | One router with the fixed priority order and pointer capture; hotkey table on physical keys, off in text fields, with a test (no Tab, no letter twice in one context); pan; zoom by accumulated deltas into four steps; pinch (wheel with the control flag) always zooms; the scroll-gesture setting | M1-31 | FR-UI-01, FR-UI-02, FR-UI-16, UI-M2, UI-M3, FR-A11Y-06 | Hotkeys work under a Russian layout; one inertial flick moves one zoom step; a drag begun on the map continues over panels | CA | 2 |
| M1-33 | Interface shell | `#ui-root` with the pointer-events pattern; signals store; action functions that enqueue commands; error boundary per panel with a localised fallback; theme as CSS custom properties; sizes in `rem` with the interface scale; plain CSS Modules, no kit | M1-06 | UI-M1, UI-M4, UI-M10, UI-M13, UI-X1, UI-X4, REN-X6, FR-UI-09, FR-A11Y-01, NFR-USE-02 | A panel that throws shows its fallback and the game goes on; no component imports the core's internals, the engine or the save store (lint) | CA | 1 |
| M1-34 | Status cluster, Year Ring, time control, goal pills | Funds with trend, population with vacancy, mood word; the Year Ring as a DOM or vector element with unequal season arcs, level curve, today's hand and the forecast band; time control with effective speed; goal pills with live progress | M1-33, M1-31, M1-15 | FR-FLOD-07, FR-MISS-03, FR-TIME-01, FR-UI-10, UI-M12 | Goal pill values equal the core's goal progress at every sample; the ring shows the forecast after the Reading | CA | 2 |
| M1-35 | Build dock, tray and tools | Nine category buttons with only unlocked entries shown in missions 1 to 3; cards with cost, purpose and unmet requirements; tool state machine for road drag, lot rectangle, plot rectangle, single building, demolish drag with confirmation; undo chip; refusal message at the pointer | M1-32, M1-33, M1-28 | FR-UI-03, FR-UI-04, FR-UI-12, FR-ROAD-07, FR-ROAD-08, FR-TUTR-01, FR-TUTR-05, UI-S2, UI-X5 | Every refusal shows a reason; nothing fails silently; layout follows PRD section 9 | CA | 2 |
| M1-36 | Inspector drawer v1 | House (tier, needs met and failing, next tier list with "show me"), building (reason first when idle), flood plot (yield bars), walker (generated name, role, load, target), tile | M1-35, M1-17 | FR-HOUS-05, FR-HOUS-06, FR-FARM-07, FR-WALK-05, FR-UI-05, NFR-USE-01, SIM-M15 | The "next tier" list equals the core's answer for any house (test) | CA | 1 |
| M1-37 | Herald v1 | Cards by severity with "go to"; merged repeats with a count; log of the last 300 messages kept in the save's interface section | M1-33, M1-31 | FR-UI-13, FR-UI-15, UI-S3, SIM-M11 | Changing the log does not change the state hash | CA | 1 |
| M1-38 | Title, saves screens, settings v1, briefing, victory | Title with Continue first; load screen grouped by city with kind labels and the "developer commands used" mark; keep a copy and bring a copy back; storage-protection result and one-time notice; settings pages Game, Picture, Interface with scale and scroll gesture; briefing letter; victory panel | M1-33, M1-25 | FR-SAVE-01, FR-SAVE-05, FR-SAVE-06, FR-SAVE-11, FR-SET-01, FR-SET-02, FR-TIME-03, FR-MISS-02, FR-MISS-05 | Export, clear all data, import: state hash equal, camera and log restored | CA | 2 |
| M1-39 | Installed app, updates, offline | The game app with the service worker in prompt mode; update card that saves, reloads and returns to the title; check at start and hourly; full offline play after first load | M0-25, M1-38 | FR-UPD-01, FR-UPD-03, FR-OFF-01, FR-OFF-02, FR-OFF-03, INF-M3, INF-M4, INF-M5, INF-S2, NFR-PRIV-01 | With the network off a full session works; a new deploy arrives only through the card; requests go to the own origin only | CA | 1 |
| M1-40 | Russian text, batch 1 | Interface strings, mission 1 letter, Herald templates and reason codes for this scope, first name lists; plain modern Russian, nominative-only templates; English drafts | M1-06, M1-04 | FR-I18N-01, FR-I18N-04, FR-ORG-01, UI-X3 | All keys present in both catalogues; plural forms complete for countable messages | CA + DEV | 1 |
| M1-41 | Asset batch A1a | Dirt path pieces, well, watch post, food stall; rubble; decor props (palm, reed clump, rock) | M1-02 | NFR-ART-01, NFR-ART-02, AST-M8, AST-M9, AST-M10, AST-X3 | Lint clean; origin records; contact sheet; seen in game; one item timed | AP | 2 |
| M1-42 | Asset batch A1b | House lot tiers 1 and 2 as variants of one recipe, granary, flood plot visuals (bare, sown, growing, ripe) | M1-41 | NFR-ART-01, NFR-ART-02, AST-M9, PIL-5 | As M1-41; two items timed; tier readable from roof colour and height | AP | 2 |
| M1-43 | Walker looks W1 | Final restyled figure; role cues and props for vendor, warden, carter, buyer, migrant family, leaving family, field hand | M1-02, M0-16 | AST-M13, REN-X7, FR-WALK-05 | Seven roles are told apart at the far zoom on the contact sheet | AP | 2 |
| M1-44 | Icon rendering and glyph sheet v1 | Pipeline step that renders building and goods icons from recipes in one fixed view; code-drawn glyph sheet (status, severity, controls) with one stroke and grid; icon contact sheet; origin records | M1-41 | NFR-ART-03, UI-X3, AST-M10, FR-ORG-04 | Icons for the 7 kinds and barley exist; no text in any image | AP + CA | 1 |
| M1-45 | **Scripted settler v1** | A fixed list of placement heuristics driven by a per-mission build plan in data; plays only through the public command API; `pnpm settler` writes a report (goals reached, game years, peak building instances, peak rendered figures) | M1-22, M1-11 | MAP-M5, MAP-M6, TR-02, TR-05, TST-M6, NFR-PERF-06 | The settler reaches both mission 1 goals on Steady; the report has both peaks | CA | 2 |
| M1-46 | **Test tiers in CI, with TR-10** | Tier 1 job on every change: unit, determinism, short golden replays, scenarios, save fixtures, content tests, static map validation, a two-game-year settler run per map. Tier 2 job on demand and nightly when the repository changed: full settler runs, the budget test (a mission fails above 80% of either cap), balance runs; reports stored as artifacts | M1-45, M1-23 | TR-02, TR-03, TR-05, TR-10, TST-M9, NFR-TEST-01, NFR-PERF-06, INF-M6 | Tier 1 headless tests under 3 minutes; tier 2 runs from a manual trigger and writes the report | CA | 1 |
| M1-47 | Balance tool v1 | `pnpm balance`: many seeds per mission; CSV and JSON; bands for food surplus, funds, tier mix, time to goal, peak instances and figures, warnings per hour, flood strength shares; tick timing table | M1-45 | NFR-PERF-02, SIM-S1; PRD 16.3 | A run outside a band is flagged in the summary | CA | 1 |
| M1-48 | Developer command group | Flagged commands for testing (grant funds, set next flood strength, fill a storage); any use sets `devCommandsUsed`, which cannot be cleared; not reachable from the release interface | M1-22 | API-M5, FR-SAVE-16, INF-X3, SF-13 | A scenario test per command; the load screen shows the mark | CA | 1 |
| M1-49 | **Test bridge and playtest build** | Module loaded by dynamic import behind a build flag: enqueue, `applyCommands`, step N ticks, pause and speed, state summary, hash, last rejections, recent events, tile-to-screen, set camera, set render time value, export and import a save; URL start parameters; stable `data-testid` on every control; CI bundle check that the production bundle contains neither the bridge nor the map editor | M1-35, M1-48 | INF-X3, MAP-M7, REN-M15, TST-M7, REN-X6 | The preview build exposes the bridge; the production bundle check passes and fails when the flag is forced on (negative test) | CA | 2 |
| M1-50 | Browser smoke test and first screenshot baseline | Playwright on the production bundle: start, place a road and a house, save, reload, load. Screenshot baseline of the main layout at 1280x800, generated on the CI image only | M1-49, M1-38 | TR-06, TR-07, TST-M7, TST-M8, TST-X2 | Smoke green in real browser storage; baseline stable over 3 runs | CA | 1 |
| M1-51 | Playtest kit | `docs/playtest/protocol.md` (section 6 of this roadmap), four persona briefs, report template, a runner that starts the build, gives a persona its mission and collects evidence into `playtests/<milestone>/<persona>/`, triage file format | M1-49 | D_agent_playtests, TR-08 | A dry run by one persona produces a report with screenshots, a save and a repro command | CA | 1 |
| M1-52 | Originality review of batch 1, and the audits | Apply the nine-question checklist to data set 1, map 1, text batch 1, A1, W1, icons; update the naming list; run the state-field audit (section 8) and the carried-constraint audit (section 9) for this milestone | M1-40, M1-42, M1-43, M1-44, M1-11 | FR-ORG-01..07, NFR-ORG-01, SIM-M13, ORG-M1 | Checklist results committed; no open item; every SF row in scope ticked | DEV + CA | 1 |
| M1-53 | Performance on the target Mac | Frame time in the mission 1 city and in the synthetic reference scene (1,000 instances, 300 figures) at "balanced"; tick cost; load times; idle behaviour | M1-29, M1-30, M1-45 | NFR-PERF-01, NFR-PERF-02, NFR-PERF-03, NFR-PERF-05, REN-M13, SIM-S1 | Numbers recorded in `docs/perf/internal-1.md`; any miss becomes a backlog item | DEV | 1 |
| M1-54 | Developer playtest and installation rehearsal 1 | 60-minute uninterrupted session on mission 1 from the installed app on the target Mac; slice checklist; pacing metrics; feel sheet review; time from clean profile to playing and from Dock to city; confirm the scroll default | M1-39, M1-36, M1-37, M1-42, M1-43, M1-44 | G1, G2, EX-11, FR-UI-16, NFR-PERF-03 | Checklist 10 of 10; notes committed; times recorded | DEV | 2 |
| M1-55 | Agent playtest round 1: headless | Section 6a on mission 1: settler on Steady, budget, closure, reachability, determinism and save round-trip, a 20-seed balance sweep | M1-46, M1-47 | D_agent_playtests, TR-02, TR-09, TR-10 | Report and CSV in `playtests/internal-1/headless/` | PA | 1 |
| M1-56 | Agent playtest round 1: browser personas | The four personas of section 6c on the playtest build, 1280x800, with screenshots and reports by the template | M1-51, M1-50, M1-54 | D_agent_playtests, NFR-USE-01, FR-I18N-04, FR-SAVE-07 | Four reports with evidence and repro lines | PA | 2 |
| M1-57 | Triage, tag, fixture | Triage every finding (fix now, backlog for a named milestone, declined with reason); turn confirmed defects into replays or scenarios; tag "internal-1"; commit the save fixture | M1-55, M1-56, M1-52, M1-53, M1-26 | TR-08, TST-M10, SAV-M4, EX-08, EX-10 | `playtests/internal-1/triage.md` committed; no open S1 or S2; fixture loads in CI | DEV | 1 |

### M2. Internal 2: town economy (missions 1-2)

**Goal.** A town that pays its way: service walkers, one labour pool with priorities, production chains with storage and cartage, taxes and wages, city risks, lenses and the Council. Mission 2 ("Clay and Reed") is playable; mission 1 still passes.

**Scope.** Mechanics (b), (d), (e); economy; risks; lenses; Council; the reed crown and its first knots; difficulty presets; first sounds.
Requirement ids: FR-ROAD-02; FR-HOUS-09, 10; FR-WALK-04 (display), 05 (follow), 06, 09; FR-WATR-02, 04; FR-LABR-03, 05, 06 (seasonal hands counted), 07, 08, 09; FR-PROD-01..04; FR-STOR-01 (goods yard), 02, 03, 05; FR-ECON-01..03, 06, 07; FR-TRAD-09; FR-HOUS-02 and 04 (ceiling by mission, rises by tax step); FR-RISK-01, 02, 04, 06..09; FR-MISS-03 (strand, knot, tier share, funds), 06, 07 (the wave of families only), 10; FR-OVER-01..07; FR-COUN-01..06 (six of nine pages); FR-TUTR-03, 06; FR-UI-06, 07, 11, 14; FR-A11Y-02, 03, 06; FR-AUD-01, 03 (interface effects), 06, 07. NFR-PERF-02; NFR-USE-01. TR-06 (one lens), TR-09 (v2).

**Deliverables.** Mission 2 frozen map; content data set 2; asset batch A2 and four walker looks; Council sheet with six pages; lens wheel; `strands.json` with the knots of missions 1-2; audio package with interface effects; save fixture "internal-2"; playtest round 2.

**Exit criteria.**
- Acceptance criteria of PRD 7.2, 7.4, 7.5, 7.10, 7.11, 7.12, 7.13 in scope are scenario tests; coverage audit shows no gap in scope (TR-01).
- Tier 2: the settler completes missions 1 and 2 on Steady; TR-10 green for both; TR-09 v2 green (one workshop supplies at least 300 residents with its good; each steady food source feeds at least 8 residents per worker where present; mission 2 lines).
- Balance bands for missions 1-2 hold over the seed sweep, including "warnings per hour"; flagged runs are explained or become backlog items.
- Fixture "internal-1" loads through the migration chain and runs 1,000 ticks; fixture "internal-2" committed.
- Average tick under 4 ms and worst under 12 ms in the mission 2 city (NFR-PERF-02); at least 30 fps on the target Mac.
- Every lens has a legend and never relies on hue alone; each ramp stays ordered in greyscale (FR-A11Y-03); the lens screenshot baseline exists (TR-06).
- Asset lint clean, origin check 100%, three timed assets, contact sheets reviewed; originality checklist applied to batch 2.
- Two developer playtests of at least 60 minutes; feel sheet reviewed; agent playtest round 2 triaged with no open S1 or S2.

**Dependencies.** M1-57.

**Two deliveries (D_campaign_arc).** The planned tasks stay and three join them (M2-38 to M2-40); the new order lets mission 2 be played before the milestone is complete. The playtest round, its triage and the tag close M2 as before, after delivery B.

| Delivery | Tasks | Sessions (opt / real) |
|---|---|---|
| **A. Mission 2 can be played and won** | M2-01 to M2-10, M2-12, M2-13, M2-21, M2-24 to M2-28, M2-30, M2-31, M2-38 to M2-40; from M2-19 the frame and the crown (1); from M2-20 the Treasury and Hands pages (1) | 37 / 48 |
| **B. The rest** | M2-11, M2-14 to M2-18, M2-22, M2-23, M2-29, M2-32 to M2-37; the rest of M2-19 (1) and of M2-20 (1) | 22 / 29 |

Order inside A: (1) data and the closure test; (2) labour order, wages, tax, purse; (3) chains, goods yard, court, tier 3, then a settler check that a town of tier 3 pays for itself; (4) carried water, desirability, tier 4; (5) knots and goals; (6) the order and the ten families; (7) map, texts, inspectors, balance. Until B the mender is not offered (nothing wears yet), the knot Tended counts healer coverage only, and the inspectors show no route traces. Five models of batch A2 exist already (water-carriers' station, clay pit, reed camp, basket weaver, kiln); that saves about 1.5 sessions of M2-24, which the sums do not yet take off. Specification for the builder: `campaign-mechanics.md`, section 6. M2-02, M2-03 and the map of M2-27 are done; the rest of A in lines that can be started: `m2-build-plan.md`.

**Risks.** Economy numbers that close on paper may not play well (R-07); random patrols may frustrate (PRD R11), so route traces and lenses land here; the Council and lenses are a large interface surface (R-05).

**Size.** XL; sessions optimistic 59, realistic 77, pessimistic 106 (before D_campaign_arc: 54, 70, 97).

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M2-01 | Open the milestone | Confirm round 1 triage is closed; schedule the "fix now" items first; review the feel sheet and the asset schedule against the measured routine time | M1-57 | D_agent_playtests, TR-08 | No open S1 or S2 from round 1; backlog ordered | DEV | 1 |
| M2-02 | Content data set 2 | Mission 2 building and walker kinds; service durations and step budgets; sectors and default priority order; wage and tax steps; risk rates; desirability stamps; `strands.json` with the knots of missions 1-2; advice-rule and hint schemas | M2-01 | SIM-M9, ORG-M2, FR-ORG-03, FR-MISS-06 | Compiles; headers explain the values | CA | 1 |
| M2-03 | TR-09 v2 | Add the lines B1..B4 (a workshop supplies at least 300 residents), steady food sources per worker, mission 2 food and tier-unlock lines; report the money sanity lines C without failing on them | M2-02 | TR-09 | Green; negative test on one broken workshop value | CA | 1 |
| M2-04 | Desirability and paving | Per-tile sum of building stamps with rebuild-from-scratch; preview of the stamp when placing; paved road as an upgrade over a dirt path with the neighbourhood rule, speed bonus and stamp | M2-02 | FR-HOUS-09, FR-ROAD-02, SIM-M14, SF-01 | Paving refused with a reason below the tier rule; desirability equals the rebuilt layer | CA | 1 |
| M2-05 | Service catalogue and walkers, set 2 | Services as data (duration, step budget); water carrier (station near the river, water level 2), healer, mender, reckoner with the visit month per house | M2-02 | FR-WALK-01, FR-WALK-02, FR-WALK-09, FR-WATR-02, SF-02 | Timer reaches zero exactly the duration after the last pass; an unvisited house pays no tax | CA | 2 |
| M2-06 | Housing tiers 3 and 4 | Household goods in the larder (baskets, pottery), healing, water level 2, desirability thresholds; trading court sells goods | M2-05, M2-04 | FR-HOUS-03, FR-HOUS-07, FR-WALK-03 | The tier 3 fall-and-recover scenario of PRD 7.1 passes | CA | 1 |
| M2-07 | Labour, complete | Sectors; priority order set by command; building and sector on/off; wage steps; unemployment and shortage notices; seasonal hands counted as available labour outside their job span | M2-02 | FR-LABR-03, FR-LABR-05, FR-LABR-06, FR-LABR-07, FR-LABR-08, SIM-S3, SF-04 | Priority scenarios of PRD 7.4 pass; SF-04 checklist ticked | CA | 2 |
| M2-08 | Production chains | Producer block as data (inputs, outputs, cycle, buffers, site rule); cycle runs with staff, inputs and output room; exactly one main idle reason; carter to the nearest taker (requesting workshop first, then storage); workshop input requests | M2-07 | FR-PROD-01, FR-PROD-02, FR-PROD-03, FR-PROD-04, SF-05 | Reed-craft and pottery chains run from data only; each idle reason has a scenario | CA | 2 |
| M2-09 | Storage and policies | Goods yard; storage by total room; per-good policy (accept, refuse, keep at most N, empty out) and "copy to all of this kind"; goods never lost in transit; the court's goods selection | M2-08 | FR-STOR-01, FR-STOR-02, FR-STOR-03, FR-STOR-04, FR-STOR-06, SF-05 | Policy scenarios of PRD 7.5 pass; a carter whose target vanished returns or redirects | CA | 2 |
| M2-10 | Economy and taxes | Tax steps; monthly tax from visited houses per 10 residents by tier; Steward's Hall required; wages; debt down to the limit with notice, import stop and one rescue gift, wages stop at the limit (D_town_lost: debt ends no mission); yearly ledger lines | M2-05, M2-07 | FR-ECON-01, FR-ECON-02, FR-ECON-03, FR-ECON-06, FR-ECON-07, SF-10 | PRD 7.10 criteria are scenarios; ledger lines sum to the balance change | CA | 2 |
| M2-11 | Risks | Wear and collapse with the mender; city health from healer coverage, water, food variety and crowding; sickness that spreads only to touching uncovered houses, with a cap; discontent that makes families leave; events and yearly counts | M2-05 | FR-RISK-01, FR-RISK-02, FR-RISK-04, FR-RISK-06, FR-RISK-07, FR-RISK-08, FR-RISK-09, SIM-X7, SF-11 | PRD 7.11 criteria are scenarios; nothing is permanently lost except goods in a fire | CA | 2 |
| M2-12 | Mood, complete | Mood from employment, food, tax, wage, services and feasts (the feast input stays zero until M3) with a signed breakdown query; the healer's line joins when M2-11 lands | M2-10 | FR-HOUS-10, SIM-M15 | Contributions sum to the shown mood (scenario) | CA | 1 |
| M2-13 | Strands, knots and goal predicates | Knot conditions from the predicate vocabulary; tie and loose counters; frayed state; strand value; goal predicates "strand has N knots", "named knot", "tier T or better for N residents", "funds at least N"; content test that goals ask only for enabled knots | M2-10, M2-06 | FR-MISS-03, FR-MISS-06, SIM-X4, SF-09 | A knot ties after exactly the tie months and loosens after exactly the loose months | CA | 2 |
| M2-14 | Difficulty presets | Gentle, Steady, Demanding as a start parameter that scales a fixed list of tunables; "lower difficulty" command; preset in the envelope | M2-13 | FR-MISS-10, SF-09 | The preset can be lowered and never raised (scenario) | CA | 1 |
| M2-15 | Lens values in the core | `view.overlay(kind)`: per-tile (desirability, fertility, flood reach by strength, water bands, buildable land) and per-building (each service, fire, wear, health, staffing, problems, tier, tax visited, larder) | M2-11, M2-04 | FR-OVER-02, FR-OVER-03, FR-WATR-04, SIM-M14, SIM-M15 | The interface never recomputes coverage (review item) | CA | 1 |
| M2-16 | Lens rendering | Per-tile lenses as a data texture blended in the terrain shader; per-building tints; unrelated buildings flattened to footprints; three coverage steps with patterns | M2-15 | FR-OVER-04, FR-WALK-06, FR-A11Y-03, REN-M10 | Lens works while paused and during a build tool | CA | 2 |
| M2-17 | Lens wheel, legends, ramp check | Wheel under the pointer; legend with ramp, labels and one sentence; exact value on hover; recall of the last three; matching lens offered when a service building is picked; greyscale check of every ramp | M2-16 | FR-OVER-01, FR-OVER-05, FR-OVER-06, FR-OVER-07, UI-M12 | The active lens is not in the city state; every ramp passes the greyscale order check | CA | 1 |
| M2-18 | Route traces and follow | Draw the last patrol routes of a selected service building and the houses reached; camera follows a selected walker | M2-05 | FR-WALK-04, FR-WALK-05 | Drawn traces equal the recorded positions (scenario plus screenshot) | CA | 1 |
| M2-19 | Council: frame, advice rules, Overview, People | Full-height sheet with nine tabs (three still empty), opening on the most urgent issue; advice lines from rule data (condition, text key, link); Overview (goals, crown with every knot, year summary card); People (population, tiers, mood breakdown) | M2-13, M2-12 | FR-COUN-01, FR-COUN-02, FR-COUN-03, FR-COUN-05, FR-COUN-06, FR-TIME-03 | Strand values equal the number of tied knots reported by the core | CA | 2 |
| M2-20 | Council: Hands, Stores, Treasury, Health and Safety | Pages with their controls: sector priority list by drag, sector on/off, tax and wage steps; stock, production, consumption, trend and months of supply per good; ledger and charts; risk counts and coverage gaps | M2-19, M2-09, M2-40 | FR-COUN-03, FR-COUN-04, FR-LABR-09, FR-STOR-05, FR-ECON-07, FR-RISK-08 | Unvisited houses are listed on the Treasury page; clicking a good highlights its chain on the map | CA | 2 |
| M2-21 | Inspectors, set 2 | Producer (progress, buffers, one reason), storage (one stacked bar, rows with policy, incoming carters), service building (staffing; traces join with M2-18), Steward's Hall; on/off, rebuild | M2-09 | FR-PROD-02, FR-STOR-03, FR-LABR-05, FR-UI-05, NFR-USE-01 | Any idle building explains itself in one click | CA | 1 |
| M2-22 | Hints, tooltips, keyboard, reflow, topics | Hints once per profile that never block input; two-level tooltips; every panel reachable by keyboard with a focus ring; reflow from 1280x800 to a 16-inch full screen; per-topic message settings; contrast check | M2-19 | FR-TUTR-03, FR-TUTR-06, FR-UI-06, FR-UI-07, FR-UI-11, FR-UI-14, FR-A11Y-02, FR-A11Y-06, UI-M11, UI-M12 | Keyboard-only walk through all panels succeeds (browser test); no hint names another game | CA | 2 |
| M2-23 | Audio v1 | `audio` package: one context resumed on the first click, three buses, master mute, per-sound rate limit; interface effects from CC0 sources with origin records; every cue has a visual twin; no Ogg-only file | M2-01 | FR-AUD-01, FR-AUD-03, FR-AUD-06, FR-AUD-07, AST-X6 | Game fully playable muted; origin check passes for audio | CA | 1 |
| M2-24 | Asset batch A2a | Water-carriers' station, clay pit, reed cutters' camp, basket weaver, potter's kiln | M2-01, M1-02 | NFR-ART-01, NFR-ART-02, AST-M8, AST-M9, AST-M10 | Lint, origin, contact sheet, in game; one item timed | AP | 2 |
| M2-25 | Asset batch A2b | Goods yard, trading court, mender's yard, healer's hut, Steward's Hall, reckoner's office | M2-24 | NFR-ART-01, NFR-ART-02, AST-M8, AST-M10 | As M2-24; one item timed | AP | 2 |
| M2-26 | Asset batch A2c, walker looks W2, icons | Paved road, garden bed, palm row, house tiers 3-4; looks for water carrier, healer, mender, reckoner; icons for the 14 kinds and 4 goods; lens and Council glyphs | M2-25 | NFR-ART-01, NFR-ART-02, NFR-ART-03, AST-M9, REN-X7 | As M2-24; one item timed; icon and glyph contact sheets | AP | 2 |
| M2-27 | Mission 2: map, mission file, settler plan | Soku Bend (112x112, river bend, clay and reed beds, medium floodplain): generate, validate, curate, freeze; goals population 600, 150 residents in tier 4 or better, Hearth 2; settler build plan | M2-13, M2-09, M2-38, M2-39, M2-40 | MAP-M4, MAP-M5, MAP-M6, FR-MISS-01, FR-MISS-02, TR-05 | The settler reaches all goals on Steady; map hash in the mission file | DEV + CA | 2 |
| M2-28 | Russian text, batch 2 | Mission 2 letter, Council pages, advice lines, lens legends and hints (these two with M2-17 and M2-22), new Herald templates and reason codes; English drafts | M2-20 | FR-I18N-01, FR-I18N-03, FR-I18N-04, FR-TUTR-06 | Keys complete in both catalogues; plural forms present | CA + DEV | 1 |
| M2-29 | Scenarios, golden replays, lens baseline | Golden replays for the new system groups and the mission 2 start; coverage audit rerun; screenshot baseline of one lens | M2-27 | TR-01, TR-02, TR-06, TST-M2 | No coverage gap in M2 scope; baseline stable | CA | 1 |
| M2-30 | Save migrations and fixtures | Migrations for every shape change since "internal-1"; state-field audit for M2 rows; a task of delivery B that changes a shape brings its own migration (section 8) | M2-13 | SAV-M3, SAV-M4, SIM-M13, FR-SAVE-09 | Fixture "internal-1" loads and steps 1,000 ticks | CA | 1 |
| M2-31 | Balance bands, missions 1-2 | Seed sweeps; bands for food surplus, funds, tier mix, time to goals, warnings per hour; tier 2 run with TR-10 | M2-27 | TR-10, NFR-PERF-06; PRD 16.3 | Bands recorded; flagged runs explained or filed | CA + DEV | 1 |
| M2-32 | Originality review of batch 2, and the audits | Checklist on data set 2, map 2, text batch 2, A2, W2, sounds, the Council and lens layouts; naming list update; carried-constraint audit | M2-26, M2-28, M2-23 | FR-ORG-01..07, UI-X5, NFR-ORG-01 | Results committed; no open item | DEV + CA | 1 |
| M2-33 | Performance check | Tick cost with all economy systems; frame time in a mission 2 city on the target Mac | M2-31 | NFR-PERF-01, NFR-PERF-02, SIM-S1 | Numbers in `docs/perf/internal-2.md` | DEV | 1 |
| M2-34 | Developer playtests | Two sessions of at least 60 minutes (mission 2, and mission 1 again); pacing metrics; feel sheet review | M2-29, M2-26, M2-14, M2-17, M2-18 | G3; PRD 16.3 | Notes committed; feel sheet updated | DEV | 2 |
| M2-35 | Agent playtest round 2: headless | Section 6a on missions 1-2 | M2-31 | D_agent_playtests, TR-02, TR-09, TR-10 | Report in `playtests/internal-2/headless/` | PA | 1 |
| M2-36 | Agent playtest round 2: browser personas | Four personas on the playtest build, missions 1-2 | M2-34, M2-32 | D_agent_playtests, NFR-USE-01 | Four reports with evidence | PA | 2 |
| M2-37 | Triage, tag, fixture | As M1-57, tag "internal-2" | M2-35, M2-36, M2-30, M2-33 | TR-08, SAV-M4, EX-08 | Triage committed; no open S1 or S2; fixture loads in CI | DEV | 1 |
| M2-38 | Naveth's order | The yearly order of mission 2: size of the next from what was sent, the answers all, half and none, "send now" from the goods yard until the last day of Dust, export price, a ledger line; the card and its texts | M2-09, M2-10 | FR-TRAD-09, SF-06 | The order criteria of PRD 7.6 are scenarios | CA | 2 |
| M2-39 | Ten families from Naveth | One trigger (a condition with a delay) and one effect (a wave of migrants, only as many as find a free place) of the event list, taken early from M3-18; the notice one season ahead | M2-02 | FR-MISS-07, SF-09 | A wave with four free places brings four families and breaks nothing | CA | 1 |
| M2-40 | Tax and rises, arrivals by mission, mission 2's purse | Rise delay by tax step with its reason in the inspector; ceiling of arriving families as a mission value; the mission's own purse floor and Council steps with one new step kind (residents in a tier or better); what happens to wages at the floor | M2-10, M2-06 | FR-HOUS-02, FR-HOUS-04, FR-ECON-06 | The tax criterion of PRD 7.1 passes; mission 1's replay hash is unchanged | CA | 2 |

### M3. Internal 3: Keepers, trade, first monument (missions 3-4)

**Goal.** The three systems that give the campaign its middle: the four Keepers with yearly Reckonings, feasts and the founding vow; trade with the valley; multi-stage monument work with one works lodge. Missions 3 ("The Keepers' Hill") and 4 ("The Road-Keeper's Port") are playable.

**Scope.** Mechanics (f), (g), (h); events, requests and the Kept Word; the Valley Map; footbridge; more crops and chains; figure budget.
Requirement ids: FR-ROAD-05, 06 (P1); FR-FARM-06 (fishing jetty); FR-FLOD-08; FR-LABR-06 (lodges take seasonal hands first); FR-STOR-01 (block yard); FR-TRAD-01..08 (FR-TRAD-10 to 13, the caravans and guests that come by themselves, are built with missions 1 and 2); FR-RELG-01..12; FR-MONU-01..10 (Marker Stair); FR-MISS-01, 03 (monument complete, promises kept), 07, 08, 11; FR-ECON-08; FR-COUN-03 (Keepers, Trade, Works pages); FR-TUTR-05 (locked entries from mission 4); NFR-PERF-07 (figure limiting). TR-06 (one monument stage), TR-09 (v3).

**Deliverables.** Missions 3 and 4 frozen maps; content data set 3 (Keepers, partners, monuments, effects, vows); asset batch A3 with the Marker Stair; eight walker types; Valley Map; all nine Council pages; settler v2; naming check round 2; save fixture "internal-3"; playtest round 3.

**Exit criteria.**
- Acceptance criteria of PRD 7.6, 7.7, 7.8, 7.9 in scope are scenario tests (TR-01).
- Tier 2: the settler completes missions 1 to 4 on Steady, including the Marker Stair and "2 promises kept"; TR-10 green; TR-09 v3 green (trade capacity, Marker Stair buildable with three lodges in at most 10 years, missions 3-4 food plus imports cover the goal population).
- Every effect type has a test and none is destructive (TR-04); no scripting language (SIM-X4).
- Balance bands for missions 3-4 hold, including cords gained per year, knots tied per mission and time to each monument stage.
- Fixtures "internal-1" and "internal-2" load; "internal-3" committed.
- The monument-stage screenshot baseline exists (TR-06).
- Rendered figures stay at or under 300 in the settler runs; the core reduces figures per group before anything else (NFR-PERF-07).
- Naming check round 2 on the catalogues has no open collision.
- Developer playtests of missions 3 and 4; agent playtest round 3 triaged, no open S1 or S2.

**Dependencies.** M2-37.

**Risks.** The redesigned systems (Reckonings, knots, lodge trades) are untested ideas (PRD R14); monuments may drag (PRD R13); the settler must learn trade, feasts and monument work (R-08).

**Size.** XL; sessions optimistic 66, realistic 86, pessimistic 119 (before D_campaign_arc: 63, 82, 113).

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M3-01 | Open the milestone | Confirm round 2 triage is closed; decide on a proxy tester (Q2); re-check the asset schedule | M2-37 | D_agent_playtests, Q2 | No open S1 or S2 from round 2 | DEV | 1 |
| M3-02 | Content data set 3 | Kinds of missions 3-4; `deities/*.json` for the four Keepers (span, Reckoning day, offering good, feast place rule, boon, strong boon); `trade/partners.json` (6 partners); `monuments/*.json` (all four, stages with type, materials, labour, slice); vows; knots of missions 3-4; effect schema; the silt yard, the brickyard's two recipes and the silt tunables (D_goods_own_chains) | M3-01 | SIM-M9, ORG-M1, ORG-M2, FR-ORG-03, FR-RELG-01, FR-MONU-02 | Compiles; headers explain the values; names added to the naming list | CA | 2 |
| M3-03 | TR-09 v3 | Lines D1..D3 (route capacity), E for the Marker Stair, G1, G4 and G5 (silt by flood strength, bricks from silt and from clay), missions 3-4 food plus import capacity against goal population, tier-unlock lines | M3-02 | TR-09 | Green; negative test on a monument labour value | CA | 1 |
| M3-04 | Shared effect vocabulary, part A | Effect engine with start, end and source; types: walker speed factor, patrol step budget change, production speed by sector, yield factor, fishing factor, crew labour factor, forecast accuracy change, forecast shift toward Fair, flood strength shift by one step | M3-02 | SIM-X4, FR-FLOD-08, TR-04 | One test per effect type; a content test rejects any destructive effect | CA | 2 |
| M3-05 | Shared effect vocabulary, part B | Trade quota factor, price factor, sickness duration factor, house fall grace change, mood change for a time, migrant arrival factor, feast mood duration change; grant funds; message | M3-04 | SIM-X4, TR-04 | One test per effect type | CA | 1 |
| M3-06 | Keepers: bonds and Reckonings | Bond of 0 to 5 cords per arrived Keeper; one Reckoning day each; three yes/no questions (Tended from the accumulated monthly share, Offered, Feasted); boons and strong boons through effects; silence at zero; Keepers arrive by mission | M3-05 | FR-RELG-01, FR-RELG-02, FR-RELG-03, FR-RELG-04, FR-RELG-12, SIM-M13, SF-07 | A bond changes only on the Reckoning day; nothing is random; SF-07 checklist ticked | CA | 2 |
| M3-07 | Worship buildings and coverage | Shrine and sanctuary per Keeper (one sanctuary per Keeper per city, holds the offering); shrine-keeper patrols; houses count distinct Keepers | M3-06 | FR-RELG-06, FR-RELG-09 | A second sanctuary of one Keeper is refused with a reason | CA | 1 |
| M3-08 | Feasts and processions | Schedule command (Keeper, small or great); pay rings and goods; preparation time; procession walkers from the sanctuary to the Keeper's feast place; mood for a time; the yearly cap on feasts that count | M3-07 | FR-RELG-07, FR-RELG-08, FR-WALK-07, SF-07 | Feast scenario: goods and rings leave at once, "Feasted" is answered, mood ends on time | CA | 2 |
| M3-09 | Founding vow | Three vows offered at the briefing from mission 3; tie one or none; a yearly duty predicate; a benefit effect; duty kept or broken counts as a promise | M3-06 | FR-RELG-10, SF-07, SF-09 | A vow cannot be changed during the mission (scenario) | CA | 1 |
| M3-10 | Keepers page, sanctuary inspector, Reckoning notice | Bonds as cords; three questions with live status and shortfalls in numbers; days to the Reckoning; boon in force; feast button; vow status; Herald notice one month ahead | M3-08, M3-09 | FR-RELG-05, FR-RELG-11, FR-COUN-03, FR-COUN-04 | The notice numbers equal the core's Reckoning preview | CA | 1 |
| M3-11 | Trade core | Route opening for rings; caravan rest for land routes and river dock for river routes; visit schedule (no boats in Brim); per-good policy (do not trade, import up to N, export above N); yearly quotas; imports paid on delivery into the trade building's store; fixed prices with event overrides; imports pause below zero funds | M3-05 | FR-TRAD-02, FR-TRAD-03, FR-TRAD-04, FR-TRAD-05, FR-TRAD-06, FR-TRAD-08, SF-06 | PRD 7.6 criteria are scenarios; SF-06 checklist ticked | CA | 2 |
| M3-12 | Caravans, boats, bridges | Caravan and boat as destination walkers from the entry point; water routes for boats and the fishing skiff; footbridge over up to four water tiles with boats passing under; turn-back post (P1) | M3-11 | FR-TRAD-03, FR-ROAD-05, FR-ROAD-06, FR-WALK-07 | A patrol walker reverses at the post and a carter passes it; a boat does not travel in Brim | CA | 2 |
| M3-13 | Valley Map and Trade page | Full-window river ribbon with campaign towns and partner stops; route kind, cost, goods, quotas, prices and "what is missing"; Trade page with income, spending, quota use and the low-funds warning | M3-11 | FR-TRAD-01, FR-TRAD-07, FR-MISS-01, FR-COUN-03, UI-X5 | Opening a route from the screen works; the screen states the missing building | CA | 2 |
| M3-14 | Crops, river foods, chains and services of missions 3-4 | Crop choice per plot (barley, lentils, sesame, flax); fishing jetty with a lower catch in Brim; oil, brick, beer and linen chains; the silt the flood leaves and the silt yard that gathers it in the wet months; working seasons with the "out of season" reason and its still sign; a choice of recipe (bricks from silt, or from clay at a higher cost); tutor and music services; housing tiers 5 and 6 | M3-02 | FR-FARM-06, FR-FARM-08, FR-FLOD-09, FR-PROD-01, FR-PROD-06, FR-PROD-07, FR-HOUS-03, FR-WALK-02, SF-03, SF-05 | Each chain has a scenario from raw good to house; the silt yard gathers the amounts of PRD 8.10 G1; a brickyard without silt goes on with clay; the silt yard's gathered amount and the chosen recipe are saved and hashed | CA | 2 |
| M3-15 | Monument core | Site on the full footprint with flat, dry, free checks and a per-mission limit; ordered stages with a type; materials delivered by carters; progress as the lower of materials and labour; stage and final completion; pause and resume; lasting bonus; typed confirmation to demolish | M3-05 | FR-MONU-01, FR-MONU-02, FR-MONU-05, FR-MONU-08, FR-MONU-09, SF-08 | A stage completes exactly when both bars are full (scenario); SF-08 checklist ticked | CA | 2 |
| M3-16 | Works lodge and crews | Three crews per lodge with trades Earth, Lift, Finish; retrain countdown; "follow the site"; Lift crews haul one block per trip from the block yard by sledge; seasonal hands offered to lodges first as extra Earth and Lift crews | M3-15 | FR-MONU-03, FR-MONU-04, FR-MONU-10, FR-LABR-06, FR-STOR-01, SF-08 | Only matching trades add labour; seasonal crews never become Finish crews | CA | 2 |
| M3-17 | Monument interface and site view | Inspector and Works page: stage list, two bars, limiting factor in words, time estimate, crew trades; the site shows stage slice, stockpile, scaffolds and crews | M3-16 | FR-MONU-06, FR-MONU-07, FR-COUN-03, SIM-M15 | The limiting factor shown equals the core's answer | CA | 2 |
| M3-18 | Mission events and requests | Triggers by date, condition or a random window on the mission stream; effects from the vocabulary; Council requests with accept, decline, countdown and "send now"; gifts, price changes, route openings, migrant waves (the wave exists since M2-39); the turns of missions 3 to 7 as data (PRD 8.7) | M3-05, M3-11 | FR-MISS-07, SIM-M5, SIM-X4, SF-09 | PRD 7.9 request criteria are scenarios | CA | 2 |
| M3-19 | The Kept Word and campaign order | Kept and broken counts as beads; occasional gift above the margin; rescue gift withheld when broken exceeds kept; goal predicate "N promises kept" (Council requests only; the vow has its own record); campaign sequence with unlocks and replay; progress in the profile | M3-18, M3-09 | FR-MISS-01, FR-MISS-03, FR-MISS-08, FR-ECON-06, SF-09 | Mission 4's goal file passes the content test | CA | 1 |
| M3-20 | Council pages Keepers, Trade, Works; year summary | The last three pages wired; year summary card with harvest, population, balance, bonds, knots, monument progress and forecast; build-dock entries shown locked from mission 4 | M3-10, M3-13, M3-17 | FR-COUN-03, FR-COUN-05, FR-TUTR-05 | All nine pages open on real data | CA | 1 |
| M3-21 | Figure budget | Count of rendered figures in the core; near the cap, draw fewer figures per group (a crew as three, a shorter procession, field hands not drawn) and never skip a service, delivery or rule; "cap passed" event | M3-16, M3-08 | NFR-PERF-07, NFR-PERF-06, SIM-M12 | A stress scenario stays at 300 figures with every service timer unchanged against an uncapped run | CA | 1 |
| M3-22 | Mission 3: map, file, settler plan | Tehal (112x112, narrow floodplain under a terrace, chalkstone outcrop, clay and reed beds, a bank rectangle for the Marker Stair); goals population 800, Memory 3 and the knot Heard, Marker Stair complete; vows; events | M3-19, M3-14, M3-41, M3-44 | MAP-M4, MAP-M5, FR-MISS-02, TR-05 | Map frozen; mission file validates | DEV + CA | 2 |
| M3-23 | Mission 4: map, file, settler plan | Dalmuth (128x128, both banks, two footbridge narrows, land and river entry); goals population 1,000 (owner, D_mission_4), funds 6,000, River 3, 2 promises kept; requests from named towns | M3-19, M3-12, M3-42 | MAP-M4, MAP-M5, FR-MISS-02, TR-05 | Map frozen; mission file validates | DEV + CA | 2 |
| M3-24 | Settler v2 | Plan steps for trade policies, routes, feasts, vows, requests, lodges and monument sites, all data-driven and through the command API | M3-22, M3-23 | MAP-M6, TR-02 | The settler wins missions 3 and 4 on Steady | CA | 2 |
| M3-25 | Asset batch A3a | Fishing jetty, chalkstone quarry, silt yard, brickyard, oil press, block yard | M3-01, M1-02 | NFR-ART-01, NFR-ART-02, AST-M8, AST-M10 | Lint, origin, contact sheet, in game; one item timed | AP | 2 |
| M3-26 | Asset batch A3b | Tutor's porch, music stage, works lodge, standing stone, turn-back post, house tier 5 | M3-25 | NFR-ART-01, NFR-ART-02, AST-M9 | As M3-25; one item timed | AP | 2 |
| M3-27 | Asset batch A3c | Shrine and sanctuary recipes with emblem mast variants for Ummelu and Kesti; Marker Stair as one recipe with three stage slices, scaffold and block-stack parts | M3-26 | NFR-ART-01, AST-M9, FR-MONU-06 | Stage slices switch with the `progress` parameter; lint clean | AP | 2 |
| M3-28 | Asset batch A3d | Footbridge, brewery, linen loom, caravan rest, river dock, plaza, house tier 6, Dovar's emblem variants; rigid props: trade boat, skiff, pack donkeys, sledge | M3-27 | NFR-ART-01, NFR-ART-02, AST-X3, REN-X7 | As M3-25; one item timed | AP | 3 |
| M3-29 | Walker looks W3 and glyph sheet v2 | Tutor, musician, shrine-keeper with emblem mast, work crew with three trade props, caravan drover, procession make-up; glyphs for Keeper emblems, trades, knots, counsellor emblems; icons of the batch | M3-28 | NFR-ART-03, UI-X3, AST-M10 | Roles told apart at the far zoom; glyph contact sheet reviewed | AP | 2 |
| M3-30 | Russian text, batch 3 | Keepers, Reckoning notices, vows, knots, feasts, trade, monument and request texts; letters of missions 3-4 | M3-20 | FR-I18N-01, FR-I18N-03, FR-I18N-04 | Keys complete; shortfall messages read correctly with 1, 2, 5 and 21 | CA + DEV | 1 |
| M3-31 | Naming check, round 2 | The script now reads the catalogues and data files and lists every proper noun; new names searched; collisions renamed | M3-30 | FR-ORG-06, NFR-ORG-02, Q10 | `docs/naming-check.md` updated; no open collision | DEV + CA | 1 |
| M3-32 | Scenarios, golden replays, monument baseline | Golden replays for trade, Keepers, monuments, events and the starts of missions 3-4; coverage audit; screenshot baseline of one monument stage | M3-24 | TR-01, TR-02, TR-06 | No coverage gap in M3 scope | CA | 1 |
| M3-33 | Save migrations and fixtures | Migrations since "internal-2"; state-field audit for M3 rows | M3-21 | SAV-M3, SAV-M4, SIM-M13, FR-SAVE-09 | Both older fixtures load and step 1,000 ticks | CA | 1 |
| M3-34 | Balance bands, missions 3-4 | Sweeps with bands for cords per year, knots per mission, time to each stage of the Marker Stair, trade income; tier 2 with TR-10 | M3-24 | TR-10; PRD 16.3 | Bands recorded; flagged runs explained or filed | CA + DEV | 1 |
| M3-35 | Originality review of batch 3, and the audits | Checklist on data set 3, maps 3-4, text batch 3, A3, W3, the Valley Map and Keepers layouts; question 9 (rule structure) for Keepers, trade and monuments; Appendix A kept up to date | M3-29, M3-31 | FR-ORG-01..07, FR-ORG-02, UI-X5 | Results committed; no open item | DEV + CA | 1 |
| M3-36 | Performance check | Tick cost and frame time in a mission 4 city on the target Mac; figures at the cap | M3-34 | NFR-PERF-01, NFR-PERF-02 | Numbers in `docs/perf/internal-3.md` | DEV | 1 |
| M3-37 | Developer playtests | Missions 3 and 4, at least 60 minutes each; cold replay of mission 1; feel sheet items for Reckonings, knots and lodge trades | M3-32, M3-29 | G3; PRD 16.3, R14 | Notes committed | DEV | 2 |
| M3-38 | Agent playtest round 3: headless | Section 6a on missions 1-4 | M3-34 | D_agent_playtests, TR-02, TR-09, TR-10 | Report in `playtests/internal-3/headless/` | PA | 1 |
| M3-39 | Agent playtest round 3: browser personas | Four personas, weight on missions 3-4 | M3-37, M3-35 | D_agent_playtests, NFR-USE-01 | Four reports with evidence | PA | 2 |
| M3-40 | Triage, tag, fixture | As M1-57, tag "internal-3" | M3-38, M3-39, M3-33, M3-36, M3-41 | TR-08, SAV-M4, EX-08 | Triage committed; no open S1 or S2; fixture loads in CI | DEV | 1 |
| M3-41 | A bundle for the road and the campaign cord | Three bundles on the victory panel as a start parameter of the next mission; the cord on the Valley Map from the profile (name, years, residents, kept promises); the same three on a replay | M3-19, M3-13 | FR-MISS-11, FR-MISS-05, SF-09 | The settler wins missions 1 to 4 with no bundle; no bundle moves a median victory by more than 5% | CA | 2 |
| M3-44 | The store's limits in its panel | **Built** (26 December 2026; the guide step comes with M3-22). The rest of M2-21: the command `setGoodPolicy` is in the core since M2-09, but nothing in the interface sent it. A limit is chosen from a list in steps of `limitStep` (`town-sheet.json`), because a phone reaches any value in two presses. In the panel of a goods yard a row per good with its amount and its policy, "take" or "keep at most N"; one button copies the limits to all goods yards; the refusals of the core in words; texts in both languages; the guide step on stores of mission 3 names the limit. "Refuse" and "empty out" may wait for mission 5 (M4-08). Mission 3 is the first to need it: silt and bricks fill the yards and baskets find no room (owner, 26 December 2026; `campaign-mechanics.md` 2.1 and 2.2). Not in the session sums of section 3 | M2-21, M2-09 | FR-STOR-02, FR-STOR-03, FR-UI-05 | A limit set in the panel is the core's answer for that yard and good; after the copy every goods yard has the same limits; usable at 402x874 and 1280x800 | CA | 1 |
| M3-42 | The valley's share | A share of the year's tax by mission, one ledger line on the last day of the year, the amount due on the Treasury page | M2-10, M3-01 | FR-ECON-08, SF-10 | The share criterion of PRD 7.10 passes | CA | 1 |
| M3-43 | Caravans of the player's own towns, and far guests | A wish of the owner (D_caravans_of_own_towns): completed towns as trade partners, with goods taken from their state at the victory; rarely a caravan from a far country with its own look, goods and a small choice. The visiting caravan of mission 1 is built ahead of its milestone (D_visiting_caravan, FR-TRAD-10): its walker, its state, the shop and the ledger line are reused here and by M3-11 and M3-12. Approved as D_own_caravans (`caravans-of-own-towns.md`) in three deliveries. **Delivery 1 is built** (D_naveth_caravan, FR-TRAD-11): Naveth's caravan calls on Soku Bend; the finished town is remembered in words, not in goods. **Delivery 2 is built** (D_soku_bend_caravan, FR-TRAD-12): Soku Bend's caravan calls on a won Naveth, and a town may have several callers. **Delivery 3 is built** (D_far_guests, FR-TRAD-14): the Ilmeshta, the Dorruvan and the Berrolum come to a town of mission 2 once in some years with a choice of two; their figures are placeholders until they are drawn after `docs/design/far-guests.md` | the visiting caravan; M3-11 and M3-12 for routes | FR-TRAD-01, FR-TRAD-03, FR-TRAD-10, FR-WALK-07 | Design approved; a replay of a town with such a partner repeats; looks and names pass the originality and naming checks | CA + AP | 3 |

### M4. Internal 4: full systems (missions 5-8 playable)

**Goal.** Every rule of the full game exists and the whole campaign can be played from mission 1 to mission 8 by the settler and by the developer.

**Scope.** Thin floods and reserves; wild floods and waterlogging; date groves, drying floors and silt for the plots a thin flood missed; depleting and regrowing resources; craft and luxury chains; housing tiers 7 and 8; Keeper Nehiru; the Sun Needle, the Great Water Gate and the Crown; year limits and overtime; the Almanac; behaviour above the cap; Open Valley (P1).
Requirement ids: FR-FLOD-05; FR-FARM-05, 09, 10 (spreading silt, drying floor); FR-PROD-05; FR-STOR-05 (reserves use); FR-HOUS-03 (tiers 7-8); FR-RELG-12 (Nehiru arrives); FR-MONU-01..10 (three more monuments); FR-MISS-01, 04, 09 (P1); FR-TUTR-04; NFR-PERF-02, 06, 07; NFR-REL-01; NFR-SAVE-02; NFR-CONT-01. TR-09 (complete), TR-10 (all missions).

**Deliverables.** Missions 5 to 8 frozen maps and mission files; content data set 4 (all 59 kinds in data); asset batch A4; settler v3; Almanac; tier 2 campaign run; save fixture "internal-4"; playtest round 4.

**Exit criteria.**
- All acceptance criteria of PRD 7.1 to 7.15 that are simulation facts are scenario tests; the coverage audit lists no gap (TR-01; tracking EX-01).
- Tier 2 campaign run: the settler completes all 8 missions on Steady back to back with no error; missions 7 and 8 inside their year limits; TR-10 green for all eight; TR-09 complete and green (all lines of PRD 8.10, including each monument finished with three lodges in at most a third of the year limit).
- Mission 8 reference city (3,500 residents, about 610 instances): average tick under 4 ms, worst under 12 ms; the same in a synthetic city at the full instance cap (NFR-PERF-02). A late-game save is under 3 MB and writes without a visible pause (NFR-SAVE-02).
- On the target Mac: at least 30 fps in the mission 8 reference city at "balanced".
- Balance bands hold for missions 5-8 on Steady; Gentle and Demanding runs complete without dead ends.
- Estimated first-playthrough total from settler runs and developer sessions lies between 13 and 18 hours (tracking EX-02, NFR-CONT-01).
- Fixtures "internal-1" to "internal-3" load; "internal-4" committed.
- Developer playtest of at least 60 minutes on each of missions 5 to 8; agent playtest round 4 over the whole campaign triaged, no open S1 or S2.

**Dependencies.** M3-40.

**Risks.** The largest content load (four maps, four settler plans, 38 recipe items); late-city performance (PRD R4); balance across eight missions (PRD R7); the settler's late-game plans (PRD R15).

**Size.** XL; sessions optimistic 60, realistic 78, pessimistic 108 (before D_campaign_arc: 59, 77, 106).

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M4-01 | Open the milestone | Confirm round 3 triage is closed; re-compute the asset schedule from measured routine times; decide whether first-pass monument recipes are acceptable in M4 (O-09) | M3-40 | D_agent_playtests, NFR-ART-02 | No open S1 or S2 from round 3; O-09 answered | DEV | 1 |
| M4-02 | Content data set 4 | Remaining kinds of missions 5-6; flood weights per mission; Nehiru's arrival; stage data of the three later monuments; knots from mission 5; skeleton files of missions 5-8 | M4-01 | SIM-M9, ORG-M2, FR-ORG-03, FR-RELG-12 | All 59 kinds, 25 goods, 20 walker kinds, 18 knots compile | CA | 2 |
| M4-03 | TR-09 v4, complete | Every line of PRD 8.10: food and imports against goal population for all 8 missions, monuments within a third of the year limit with three lodges, quarry checks, instance budget F as a report, tier-unlock lines for every goal | M4-02 | TR-09, NFR-PERF-06 | Green; one negative test per group A to G | CA | 1 |
| M4-04 | Wild flood and waterlogging | Low-bank tiles covered in a Wild year; buildings there waterlogged and idle until the water falls, then repaired by payment or a mender's visit; the Wild line in the flood lens; knot "Dry Feet" | M4-02 | FR-FLOD-05, FR-OVER-02, FR-RISK-08, SF-03 | Nothing is destroyed; SF-03 waterlogged flag ticked; scenario with a forced Wild year | CA | 2 |
| M4-05 | Date groves, drying floors, spreading silt, pool | Grove on groundwater land that matures over years and yields in Sickle; drying floor that makes dried fish in the five dry months and is out of season in the others; the plot's "spread silt" switch, the dose per tile and its one crop of fertility, marsh silt in every year; reflecting pool needs water level 2 nearby | M4-02 | FR-FARM-05, FR-FARM-09, FR-FARM-10, FR-PROD-06, SF-03 | Grove age, the plot's switch and its doses are saved and hashed; yield scenarios pass, the silted plot of PRD 8.10 G2 among them | CA | 1 |
| M4-06 | Depleting and regrowing resources | Copper diggings with a remaining amount shown; thicket that depletes and regrows slowly; yearly tools upkeep for quarries | M4-02 | FR-PROD-05, SF-05 | A depleted site reports its reason; clay, reeds and stone never deplete | CA | 1 |
| M4-07 | Late chains, services and tiers 7-8 | Coppersmith, name-cord workshop (linen, blue stone and tools into name cords), cord maker; School of cords that consumes tally cords; House of healing; story court; worship from three and four Keepers; tiers 7 and 8 | M4-06 | FR-PROD-01, FR-HOUS-03, FR-RELG-09, FR-WALK-02 | A tier 8 house is reachable in a scenario using mission 6 buildings only | CA | 2 |
| M4-08 | Reserves | Advice lines and Stores page support for the mission 5 lesson: months of supply, trend, "keep at most" and "empty out" across several granaries, grain imports before a thin year; knot "Year in Store" | M4-02 | FR-STOR-05, FR-COUN-06, FR-MISS-06 | A Meagre forecast produces the matching advice line (scenario) | CA | 1 |
| M4-09 | Year limits, failure flow, overtime | Limits in missions 7 and 8 with warnings at 5, 2 and 1 years; after a failure: load the last yearly checkpoint, restart, or keep playing in overtime; overtime recorded in progress | M4-02 | FR-MISS-04, FR-ECON-06, SF-09 | "Keep playing" continues the same city and records "finished in overtime" (scenario) | CA | 2 |
| M4-10 | Monuments 2 to 4 | Sun Needle, Great Water Gate, Crown of the Oruvel: stage sequences, materials (tools, timber, resin, name cords), bonuses (feast mood, river quotas, finale), bank footprints, several lodges on one site | M4-07 | FR-MONU-01, FR-MONU-02, FR-MONU-03, FR-MONU-05, FR-MONU-09, SF-08 | Each monument completes in a headless scenario with a forced supply | CA | 2 |
| M4-11 | Above the cap; Open Valley (P1) | One calm Herald notice per city when a cap is passed, nothing refused; Open Valley on any finished map with chosen funds and no goals; goal pills hidden | M4-09 | NFR-PERF-07, FR-MISS-09, FR-MISS-05 | A city pushed past the cap stays playable and every service still runs | CA | 1 |
| M4-12 | Almanac | Searchable reference generated from content data: every building, good, walker, tier, Keeper, knot and monument with rules and current numbers; link from every inspector | M4-02 | FR-TUTR-04, UI-M6, FR-TUTR-06 | A changed tunable shows in the Almanac without a text edit | CA | 2 |
| M4-13 | Mission 5: map, file, plan | Orrin Marsh (128x128, marsh pockets with room for a silt yard beside them, river bank for jetties, groundwater belts, small floodplain, weights toward Meagre and Low, one river partner selling grain); goals population 1,100, 60 residents in painted houses or better, 900 food in store (`D_orrin_marsh_goals`) | M4-05, M4-08 | MAP-M4, MAP-M5, FR-MISS-02, TR-05 | Map frozen; mission file validates; plan written | DEV + CA | 2 |
| M4-14 | Mission 6: map, file, plan | Kurem-Dovar (144x144, copper and granite hills, thicket, tiny floodplain, about half the food imported); goals Sun Needle, Hearth 4, "Many Crafts", 100 residents in tier 8 | M4-07, M4-10 | MAP-M4, MAP-M5, FR-MISS-02, TR-05 | As M4-13 | DEV + CA | 2 |
| M4-15 | Mission 7: map, file, plan | Ummel Narrows (144x144, gorge, both banks, large low-bank areas, weights toward Generous and Wild; limit 30 years); goals Great Water Gate, population 2,400, "Dry Feet", Memory 4 | M4-04, M4-10 | MAP-M4, MAP-M5, FR-MISS-02, FR-MISS-04, TR-05 | As M4-13 | DEV + CA | 2 |
| M4-16 | Mission 8: map, file, plan | Sarhavel (160x160, broad valley, every resource in modest amounts, all partners; limit 40 years); goals Crown complete, population 3,500, Hearth 5, River 5, Memory 5 | M4-10, M4-09 | MAP-M4, MAP-M5, MAP-S1, FR-MISS-02, FR-MISS-04, TR-05 | As M4-13; the goal run stays under 80% of both caps | DEV + CA | 2 |
| M4-17 | Settler v3 | Late-game plan steps: reserves and imports, several lodges, tier 8 districts with about one beautification piece per lot, wild-flood placement rules | M4-13, M4-14, M4-15, M4-16 | MAP-M6, TR-02, NFR-PERF-06 | The settler wins missions 5 to 8 on Steady | CA | 2 |
| M4-18 | Asset batch A4a | Date grove, drying floor, story court, reflecting pool, house tier 7, Nehiru's emblem variants | M4-01, M1-02 | NFR-ART-01, NFR-ART-02, AST-M8, AST-M10 | Lint, origin, contact sheet, in game; one item timed | AP | 2 |
| M4-19 | Asset batch A4b | Woodcutters' camp, granite quarry, copper diggings, cord maker, coppersmith | M4-18 | NFR-ART-01, NFR-ART-02 | As M4-18; one item timed | AP | 2 |
| M4-20 | Asset batch A4c | Name-cord workshop, House of healing, School of cords, Keeper's statue with its variants, house tier 8 | M4-19 | NFR-ART-01, NFR-ART-02, AST-M9 | As M4-18; one item timed | AP | 2 |
| M4-21 | Asset batch A4d | Sun Needle: one recipe with four stage slices, final quality | M4-20 | NFR-ART-01, AST-M9, FR-MONU-06 | Slices switch with `progress`; within the monument triangle budget | AP | 2 |
| M4-22 | Asset batch A4e | First-pass recipes of the Great Water Gate (6 slices) and the Crown of the Oruvel (8 slices): all slices present, lint clean, logged | M4-21 | NFR-ART-01, AST-M9, AST-X3 | Both monuments show every stage in game | AP | 3 |
| M4-23 | Walker look W4 and icons | Storyteller; icons for the 13 kinds, 3 monuments and remaining goods | M4-20 | NFR-ART-03, UI-X3 | All 20 walker types exist; icon contact sheet updated | AP | 1 |
| M4-24 | Russian text, batch 4 | Letters, events and vows of missions 5-8; Almanac templates; late Herald templates and reason codes | M4-12, M4-16 | FR-I18N-01, FR-I18N-03, FR-I18N-04 | Keys complete in both catalogues | CA + DEV | 2 |
| M4-25 | Scenarios, golden replays, full coverage audit | Golden replays for the new groups and the starts of missions 5-8; audit of every section 7 criterion against scenario ids | M4-17 | TR-01, TR-02, EX-01 | The audit lists zero uncovered simulation criteria | CA | 2 |
| M4-26 | Save migrations, fixtures, late-save size | Migrations since "internal-3"; state-field audit of every row of section 8; size and write time of a mission 8 save | M4-11 | SAV-M3, SAV-M4, SIM-M13, NFR-SAVE-02, FR-SAVE-09 | Three older fixtures load; a mission 8 save is under 3 MB | CA | 1 |
| M4-27 | Balance: missions 5-8, three presets, campaign run | Sweeps and bands for the late missions; Gentle and Demanding sanity; the tier 2 campaign run of all eight settler runs back to back; playthrough-time estimate | M4-17, M4-03 | TR-02, TR-10, NFR-REL-01, NFR-CONT-01, EX-02, EX-09 | Campaign run completes with no error; estimate between 13 and 18 hours or a tuning item is filed | CA + DEV | 2 |
| M4-28 | Performance: mission 8 reference city | Tick cost in the mission 8 city and in a synthetic full-cap city; frame time on the target Mac; no allocation in per-entity loops (profile) | M4-27 | NFR-PERF-01, NFR-PERF-02, SIM-S1, SIM-X6, REN-X4 | Numbers in `docs/perf/internal-4.md`; any miss is a "fix now" item | DEV + CA | 2 |
| M4-29 | Originality review of batch 4, and the audits | Checklist on data set 4, maps 5-8, text batch 4, A4, W4, the Almanac; naming list update | M4-23, M4-24 | FR-ORG-01..07, NFR-ORG-01 | Results committed; no open item | DEV + CA | 1 |
| M4-30 | Developer playtests, missions 5-8 | At least 60 minutes on each of the four missions; cold replays of missions 2 and 3; feel sheet | M4-25, M4-22 | G3, G4; PRD 16.3 | Notes committed | DEV | 4 |
| M4-31 | Agent playtest round 4: headless | Section 6a on all eight missions, all three presets | M4-27 | D_agent_playtests, TR-02, TR-09, TR-10 | Report in `playtests/internal-4/headless/` | PA | 1 |
| M4-32 | Agent playtest round 4: browser personas | Four personas across the whole campaign | M4-30, M4-29 | D_agent_playtests, NFR-USE-01 | Four reports with evidence | PA | 3 |
| M4-33 | Triage, tag, fixture | As M1-57, tag "internal-4" | M4-31, M4-32, M4-26, M4-28, M4-34 | TR-08, SAV-M4, EX-08 | Triage committed; no open S1 or S2; fixture loads in CI | DEV | 1 |
| M4-34 | Mission 8: seven requests and seven cords | After the Crown's fourth stage the seven earlier towns ask one after another, each repaid with one name cord for the Crown; every request can be declined and the cord made in the town | M4-16, M4-10 | FR-MISS-07, FR-MISS-08 | The settler completes the Crown with all seven accepted and with all seven declined | CA | 1 |

### M5. Internal 5: content complete

**Goal.** Nothing is a placeholder: every model, icon, glyph, text, sound and (if kept) music track is final, on style and logged.

**Scope.** Art and icon completion; text completion and read-through; sound and music; onboarding card; About page; accessibility basics; settings; complete origin and naming checks.
Requirement ids: FR-TUTR-02, 06; FR-AUD-02, 03, 04, 05; FR-I18N-04, 06; FR-A11Y-01, 02, 05 (P1); FR-SET-01; FR-UPD-02; FR-ORG-04, 06, 09; NFR-ART-01..03; NFR-ORG-01; NFR-TXT-01; NFR-USE-02. TR-04, TR-06 (130% baseline). Tracking EX-03, EX-04, EX-05, EX-06, EX-12.

**Deliverables.** Asset batch A5; 88 rendered icons; about 90 glyphs; complete `ru.json` and key-complete `en.json`; ambience, effects, music or a recorded cut; "How this valley works" card with five in-engine pictures; About page; naming check round 3; save fixture "internal-5"; playtest round 5.

**Exit criteria.**
- Content count test green: 59 building kinds, 8 housing tiers, 25 goods, 20 walker types, 4 Keepers, 4 monuments with 21 stages, 18 knots, 6 trade partners, 8 missions (EX-03).
- Zero placeholder art, text or sound; asset lint clean; every contact sheet reviewed with no open "out of place" item (EX-04, NFR-ART-01, NFR-ART-03).
- Origin check 100% on the build and failing when one record is removed; naming check round 3 lists every proper noun with no open collision; originality checklist applied to all content (EX-05).
- 100% of visible text Russian; plural forms complete; every inserted name in the nominative; no clipped text at interface scale 130% on 1280x800 and with the pseudo-long catalogue; `en.json` key-complete (EX-06, NFR-TXT-01).
- Sound: interface effects, flood ambience and volume controls present; music present, or its cut recorded in `decisions.md` (EX-12).
- Text contrast at least WCAG 2.1 AA (FR-A11Y-02).
- Fixtures "internal-1" to "internal-4" load; "internal-5" committed; tier 2 campaign run still green.
- Agent playtest round 5 triaged, no open S1 or S2.

**Dependencies.** M4-33; owner decision on music (O-01) before M5-16; owner decision on the title (O-02) before M5-20.

**Risks.** The asset track ends here and is the critical path (R-01); Russian text may read stiff with nominative-only templates (PRD R10); music licence terms (PRD R12).

**Size.** L; sessions optimistic 42, realistic 55, pessimistic 76.

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M5-01 | Open the milestone | Confirm round 4 triage is closed; list every remaining placeholder and first-pass item; confirm the answers on music and title | M4-33 | D_agent_playtests, EX-04, Q3, Q4 | Placeholder list committed; no open S1 or S2 | DEV | 1 |
| M5-02 | Content count test | Content test that counts kinds, tiers, goods, walker types, Keepers, monuments and stages, knots, partners and missions against EX-03 | M5-01 | EX-03, TR-04, TST-M5 | Green; fails when one kind is removed (negative test) | CA | 1 |
| M5-03 | Asset batch A5a | Great Water Gate: detail pass on the six stage slices; scaffold, ramp and block-stack parts | M5-01, M4-22 | NFR-ART-01, AST-M9, FR-MONU-06 | Lint clean; contact sheet; origin records updated | AP | 2 |
| M5-04 | Asset batch A5b | Crown of the Oruvel: detail pass on the eight stage slices | M5-03 | NFR-ART-01, AST-M9, FR-MONU-06 | As M5-03 | AP | 3 |
| M5-05 | Asset batch A5c | Sweep of every gap on the placeholder list: variants, decor, rubble, props; three items timed | M5-04 | NFR-ART-01, NFR-ART-02, AST-X1 | Zero placeholder meshes in the build | AP | 2 |
| M5-06 | Icons, final | Re-render all 88 icons (59 buildings, 4 monuments, 25 goods) from the final recipes; icon contact sheet | M5-05 | NFR-ART-03, UI-X3, FR-ORG-04 | 88 icons with origin records; none drawn by hand or by an AI tool | AP | 1 |
| M5-07 | Glyphs, final | Complete the glyph sheet to about 90: lenses, status and severity, 18 knots, 4 Keeper emblems, 3 trades, 9 counsellor emblems, controls | M5-01 | NFR-ART-03, UI-X3, UI-X5 | One stroke and grid throughout; glyph contact sheet | AP + CA | 2 |
| M5-08 | Contact-sheet review | The developer reviews one sheet per category (buildings by group, house tiers, monuments by stage, walkers, props, icons, glyphs); "out of place" items are fixed and re-reviewed | M5-06, M5-07 | NFR-ART-03, AST-M14, EX-04, G5 | Every sheet signed off in `docs/art-review.md` | DEV + AP | 2 |
| M5-09 | Text: interface and Herald | Complete about 800 interface keys and about 130 Herald templates with parameters and plural forms; nominative-only templates | M5-01 | FR-I18N-01, FR-I18N-03, FR-I18N-04, NFR-TXT-01 | No missing key; no draft marker left in `ru.json` | CA + DEV | 2 |
| M5-10 | Text: letters, events, hints | About 110 mission letters and event texts and about 40 hints, written fresh in the tone of PRD 5.3 | M5-09 | FR-I18N-01, FR-TUTR-03, FR-TUTR-06, FR-ORG-01 | Every text read by the developer once | CA + DEV | 2 |
| M5-11 | Text: resident names | 120 given names and 60 bynames in the setting's sound; added to the naming list | M5-01 | FR-WALK-05, FR-ORG-06 | Lists in data; generator test | CA + DEV | 1 |
| M5-12 | Text read-through and clipping check | Full read of the Russian catalogue in the running game; pseudo-long catalogue run; interface scale 130% on 1280x800; screenshot baseline at 130% | M5-10, M5-11 | FR-I18N-06, FR-A11Y-01, NFR-USE-02, TR-06, EX-06 | No clipped or overlapping text; baseline stable | DEV + CA | 2 |
| M5-13 | First-start card, "What is new", About | "How this valley works" with five in-engine captures; the note after an update; About page with the plain-language origin summary | M5-08 | FR-TUTR-02, FR-UPD-02, FR-ORG-09 | The card appears once per profile and from the menu | CA | 1 |
| M5-14 | Ambience | Beds that follow the view: housing, workshops, fields, river by level; sound bindings in data; origin records | M5-01 | FR-AUD-02, FR-AUD-07, AST-X6 | River sound changes with the flood level | CA | 1 |
| M5-15 | Effects, full set | Placement, demolish, refusal, house rising and falling, messages by severity, stage complete, feast, caravan arrival; repeat limit | M5-14 | FR-AUD-03, FR-AUD-06, FR-AUD-07 | Each cue has a visual twin; no Ogg-only file | CA | 1 |
| M5-16 | Music and stingers (by decision O-01) | If kept: at least 6 tracks and 20 minutes plus four stingers, generated with prompts that name no game, studio, composer or soundtrack, terms logged per file, runtime-cached. If cut: the entry in `decisions.md` | M5-01 | FR-AUD-04, FR-AUD-05, FR-AUD-07, ORG-M3, AST-M12, AST-X6, EX-12 | Tracks play with origin records, or the cut is recorded | DEV + CA | 3 |
| M5-17 | Accessibility basics | Contrast check of every text style; focus order; no timed input, double-click or long chord; "calm picture" setting (P1) | M5-09 | FR-A11Y-02, FR-A11Y-05, FR-A11Y-06, UI-M12 | Contrast report committed with no failure | CA | 1 |
| M5-18 | Settings, complete | All pages of FR-SET-01 with "reset this page"; the hotkey list shown from the table; sound page | M5-15 | FR-SET-01, FR-SET-02, FR-UI-02 | Every setting takes effect at once and survives a restart | CA | 1 |
| M5-19 | Origin check at 100% | Run the check on the release build; refresh licence check dates for CC0, OFL and AI-terms records; negative test | M5-08, M5-16 | NFR-ORG-01, FR-ORG-04, FR-ORG-07, AST-M11, EX-05 | Check green; removing one record fails the build | CA | 1 |
| M5-20 | Naming check, round 3 | Every proper noun in the catalogues, including resident names, the title and its final Russian form; collisions renamed in text and art | M5-11, M5-10 | FR-ORG-06, NFR-ORG-02, Q3, Q10, EX-05 | Report lists every name; no open collision | DEV + CA | 2 |
| M5-21 | Originality review sweep | The nine-question checklist over all content; Appendix A of the PRD current; repository search for any file or data reference from another game | M5-19, M5-20 | FR-ORG-01..08, ORG-X1, ORG-X2, EX-05 | Sweep report committed; search finds nothing | DEV + CA | 1 |
| M5-22 | Fixtures, migrations, tier 2 | Migrations since "internal-4"; tier 2 campaign run on the content-complete build | M5-05, M5-18 | SAV-M3, SAV-M4, TR-02, TR-10 | Four older fixtures load; campaign run green | CA | 1 |
| M5-23 | Developer playtests and cold replays | Sessions on missions chosen from the feel sheet; cold replays of missions not played for two weeks | M5-13, M5-18 | G3; PRD 16.3 | Notes committed; feel sheet items updated | DEV | 3 |
| M5-24 | Agent playtest round 5: headless | Section 6a on all eight missions | M5-22 | D_agent_playtests, TR-02, TR-09, TR-10 | Report in `playtests/internal-5/headless/` | PA | 1 |
| M5-25 | Agent playtest round 5: browser personas | Four personas; the text and interface reviewer does a full sweep at 100% and 130% | M5-23, M5-21, M5-12 | D_agent_playtests, EX-06, NFR-TXT-01 | Four reports with evidence | PA | 3 |
| M5-26 | Triage, tag, fixture | As M1-57, tag "internal-5" | M5-24, M5-25 | TR-08, SAV-M4, EX-08 | Triage committed; no open S1 or S2; fixture loads in CI | DEV | 1 |

### M6. Release candidate and release 1.0

**Goal.** Prove every "full game" exit criterion (EX-01 to EX-12) with evidence, install the game on the target Mac, and release it.

**Scope.** Tuning only; no new features or content. Requirement ids: EX-01..EX-12; NFR-PERF-01..07; NFR-REL-01..03; NFR-SAVE-01, 02; NFR-CONT-01; NFR-ORG-02; NFR-TXT-01; FR-OFF-03; FR-UI-16; FR-SAVE-09; TR-02, TR-09, TR-10.

**Deliverables.** Release-candidate tags; `docs/release/exit-checklist.md` with a link to evidence per criterion; recorded developer playthroughs of all eight missions; the 8-day idle result; final measurements on the player's Mac; playtest round 6 on the production bundle; release 1.0 tag, production deploy and release save fixture.

**Exit criteria (PRD 16.2, all required).**

| Id | Criterion | Evidence task |
|---|---|---|
| EX-01 | All nine mechanic areas (7.1 to 7.9) and 7.10 to 7.15 meet their acceptance criteria (P1, P2 and removed items excluded) | M4-25, M6-15 |
| EX-02 | All 8 missions completed on Steady by the settler (tier 2) and by one recorded developer playthrough each; first-playthrough estimate between 13 and 18 hours | M6-03, M6-04, M6-05, M6-06 |
| EX-03 | Content counts met | M5-02 |
| EX-04 | Zero placeholder art, text or sound; contact sheets reviewed; asset lint clean | M5-08, M6-15 |
| EX-05 | Origin check 100%; naming check complete; review checklist applied to all content | M5-19, M5-21, M6-10 |
| EX-06 | 100% Russian text; plural forms complete; nominative-only; no clipped text at 130% on 1280x800 | M5-12, M6-12 |
| EX-07 | NFR-PERF-01 measured on the player's Mac in the reference scene (1,000 instances, 300 figures); NFR-PERF-02 to 05 in the mission 8 reference city; TR-10 green for all missions | M6-06, M6-08 |
| EX-08 | All save tests green; the 8-day idle check passed; fixtures from every internal milestone load | M6-09 |
| EX-09 | Tier 2 campaign run with no error; TR-09 green; 1-hour soak at 4x on the mission 8 city without slowdown or memory growth beyond the budget | M6-06, M6-07 |
| EX-10 | No open defect of severity "blocks play" or "loses progress"; every feel-sheet item fixed or declined | M6-13, M6-15 |
| EX-11 | Installation rehearsal: clean browser profile to a playing city in under 5 minutes once, under 1 minute thereafter; pointing device noted and the scroll default set | M6-14 |
| EX-12 | Interface effects, flood ambience and volume controls present; music present or its cut recorded | M5-16, M6-15 |

**Dependencies.** M5-26; the 8-day idle clock started in M0-26; access to the target Mac (O-05).

**Risks.** No player feedback exists until this point (R-11); a late balance change can break a settler run (R-07, R-08).

**Size.** M; sessions optimistic 26, realistic 34, pessimistic 47.

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M6-01 | Open the release candidate | Content freeze: only fixes and tuning of data values; confirm round 5 triage is closed; create the exit checklist file | M5-26 | EX-10, D_first_reveal | Freeze noted in the repository; checklist file with 12 empty rows | DEV | 1 |
| M6-02 | Tuning pass | Tune data values from the balance bands on all eight missions (Steady first, then Gentle and Demanding); re-derive closure lines; regenerate golden hashes that change, with the reason in the commit | M6-01 | TR-02, TR-09, TST-M2, FR-ORG-03 | Bands hold on all missions; TR-09 green; no rule number moved into code | CA + DEV | 3 |
| M6-03 | Developer playthrough, missions 1-4 | One complete playthrough of each mission on Steady, recorded once (time, notes, pacing metrics) | M6-02 | EX-02, G4 | Four records in `docs/release/playthroughs/` | DEV | 3 |
| M6-04 | Developer playthrough, missions 5-6 | As M6-03 | M6-03 | EX-02, G4 | Two records | DEV | 2 |
| M6-05 | Developer playthrough, missions 7-8 | As M6-03; sum of times against the 13 to 18 hour window | M6-04 | EX-02, NFR-CONT-01 | Two records; total stated | DEV | 3 |
| M6-06 | Tier 2 campaign run, closure, budget | All eight settler runs back to back on the candidate; TR-09; TR-10 | M6-02 | EX-02, EX-07, EX-09, TR-02, TR-09, TR-10, NFR-REL-01 | Reports attached to the checklist; all green | CA | 1 |
| M6-07 | Soak test | One hour at 4x on the mission 8 city; frame time and memory sampled | M6-06 | EX-09, NFR-PERF-04 | No slowdown; heap inside the 300 MB budget of the architecture | DEV + CA | 1 |
| M6-08 | Performance on the player's Mac | Reference scene (1,000 instances, 300 figures) at "balanced"; mission 8 reference city: tick cost, launch and Continue times, longest frame, idle behaviour | M6-06 | EX-07, NFR-PERF-01, NFR-PERF-02, NFR-PERF-03, NFR-PERF-04, NFR-PERF-05 | At least 30 fps at all times in the reference scene; numbers in the checklist | DEV | 1 |
| M6-09 | Save gate | All save tests; fixtures "internal-1" to "internal-5" load; record the result of the 8-day idle check started in M0 (repeat it on the candidate if the save code changed since) | M6-02 | EX-08, NFR-SAVE-01, FR-SAVE-09, SAV-M4 | Checklist row EX-08 has all three pieces of evidence | DEV + CA | 1 |
| M6-10 | Naming sign-off and title | Final pass of the naming check; apply the owner's title decision to catalogue, manifest and About page | M6-01 | EX-05, FR-ORG-06, NFR-ORG-02, Q3 | Report signed; no open collision | DEV | 1 |
| M6-11 | Offline and update rehearsal | With the network off: start, play 10 minutes, save, quit, restart, Continue. Then a new deploy arrives through the update card and the earlier save loads | M6-02 | FR-OFF-01, FR-UPD-01, FR-UPD-02, INF-M4 | Both acceptance criteria of US-018 pass on the installed app | DEV | 1 |
| M6-12 | Agent playtest round 6 | Section 6a on the candidate; section 6b with all four personas on the playtest build and once on the production bundle without the bridge | M6-06 | D_agent_playtests, EX-06, EX-10 | Reports in `playtests/rc/` | PA | 3 |
| M6-13 | Triage and fixes | Triage round 6 and the developer playthrough notes; fix every S1 and S2; rerun the affected headless and browser checks | M6-12, M6-05 | EX-10, TR-08 | No open S1 or S2; feel-sheet items all fixed or declined | DEV + CA | 2 |
| M6-14 | Installation rehearsal on the target Mac | Clean browser profile -> open the address in Chrome -> install -> confirm storage protection -> playing city, timed; then Dock to city, timed; note the pointing device and set the scroll-gesture default | M6-13, M6-08 | EX-11, FR-UI-16, FR-OFF-03, FR-SAVE-11, G1 | Under 5 minutes once and under 1 minute thereafter; default set | DEV | 1 |
| M6-15 | Exit checklist audit | Fill all 12 rows with evidence links; any miss reopens the matching task | M6-07, M6-09, M6-10, M6-11, M6-14 | EX-01..EX-12 | 12 of 12 with evidence | DEV | 1 |
| M6-16 | **Release 1.0** | Tag; production deploy; release save fixture (tag-triggered); first-time setup stays on the target Mac | M6-15 | FR-SAVE-09, SAV-M4, INF-S3, D_first_reveal | Production address serves 1.0; fixture "release-1.0" in the repository | DEV | 1 |

### M7. Post-1.0 (1.x)

**Goal.** Measure G3 as written (rating, return sessions, "feels wrong" list) and add the P2 items the lean scope moved out. Not sized: its content depends on player feedback. Every 1.x update must load existing saves (FR-SAVE-09) and keeps the same rules: originality review, origin log, agent playtest round before each release.

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| M7-01 | Player feedback (G3) | Collect ratings from 1 to 5, count return sessions in two weeks, keep the "feels wrong" list; each item fixed or declined in a 1.x update | M6-16 | G3; PRD 16.4 | List kept in the repository with an outcome per item | DEV | 2 |
| M7-02 | Update routine | For each 1.x release: tier 1 and tier 2, an agent playtest round, a release fixture, and a load test of the previous release's fixture | M6-16 | FR-SAVE-09, SAV-M4, D_agent_playtests | Every release reads all earlier releases' saves | CA + DEV | 1 |
| M7-03 | P2: irrigation | Water lift, ditches and meadow fields as one feature: design, data, systems, assets, texts, scenarios; mission use decided then | M7-01 | FR-WATR-03, FR-FARM-04; PRD 16.4 | Own acceptance criteria written first; closure test extended | CA + AP | 8 |
| M7-04 | P2: two more monuments | House of Echoes and Terrace of the Rememberer as recipes with stage slices and data | M7-01 | PRD 16.4, AST-M9 | Lint, origin, contact sheet; scenario per monument | AP + CA | 6 |
| M7-05 | P2: comfort items | Key rebinding; a second lens ramp set; more screenshot baselines; housing tiers above 8 | M7-01 | FR-UI-02; PRD 16.4 | Each item behind its own acceptance check | CA | 5 |
| M7-06 | P2: backup folder | Only if spike S3 confirmed it: a folder picked once into which every autosave is also written | M7-01 | FR-SAVE-12, SAV-S1 | Autosave file appears in the folder after a restart | CA | 2 |

## 8. State-field checklist (PRD section 12, SIM-M13)

Each row is a checklist item of the tasks named. For **every** field the task's change must touch, in one change: (1) the store, (2) `serialize` and `deserialize`, (3) the hash input, (4) a migration and a bumped `saveVersion` when the shape changes. Derived fields get a "rebuild from scratch" function and are neither saved nor hashed (SIM-M14). The audits in M1-52, M2-30, M3-33 and M4-26 tick the rows.

| SF id | Feature (PRD) | Saved and hashed state fields | Derived, not saved | Tasks |
|---|---|---|---|---|
| SF-01 | Roads and housing (7.1) | per house: tier, residents, larder per good, rise counter, fall counter, failing-need code; per lot: vacant-months counter; last placement record for undo (command sequence, piece ids) | desirability layer; city mood breakdown | M1-14, M1-17, M2-04 |
| SF-02 | Walkers (7.2) | walker columns (kind, position, path cursor, load, home building, step count, recent-tile memory); per house service timers; per service building patrol route traces (ring buffer of `walker.traceCount`); reckoner-visit month per house | coverage lens values | M1-19, M2-05 |
| SF-03 | Flood and farming (7.3) | year's flood strength, forecast and whether it was right; tile fertility; per building waterlogged flag; per plot: rectangle, crop choice, sown flag, staffed-day count, spread-silt switch, silt doses taken this year; per silt yard: units gathered this year; grove age | flooded-tile layer; expected yield; this year's silt ground and its yard | M1-15, M1-16, M3-14, M4-04, M4-05 |
| SF-04 | Labour (7.4) | sector priority order, wage step, per building on/off, staffed count, per sector on/off | seasonal-hands count; unemployment | M1-18, M2-07 |
| SF-05 | Production and storage (7.5) | per building input and output buffers, cycle progress, idle-reason code ("out of season" among them), chosen recipe; per storage: stock per good, policy per good; carter loads and destinations | Stores page totals | M1-20, M2-08, M2-09, M3-14, M4-06 |
| SF-06 | Trade (7.6) | open routes, policy per good, quota used per partner and good, visit schedule cursor, price overrides; Naveth's order: amount asked, taken, sent, size of the next; the visiting caravan: its terms, stage, days, purses, the treat, and a donkey per granary | Trade page totals; what a deal comes to | M2-38, M3-11, D_visiting_caravan |
| SF-07 | Keepers (7.7) | per Keeper: bond, tended-share accumulator, offering stock, feasted flag; scheduled feasts; feast count this year; founding vow id, this year's status, years kept and broken | notice preview | M3-06, M3-08, M3-09 |
| SF-08 | Monuments (7.8) | per site: stage index, materials delivered, labour applied by trade, paused flag; per lodge: trade per crew, retrain countdown, follow-the-site flag | limiting factor; time estimate | M3-15, M3-16, M4-10 |
| SF-09 | Missions (7.9) | goal progress, event cursor and timers, open requests with accepted flag and deadline, kept and broken promise counts, per knot: tied flag and streak counter, difficulty preset, overtime flag, rescue-gift-used flag | strand values | M1-22, M2-13, M2-14, M2-39, M3-09, M3-18, M3-19, M3-41, M4-09 |
| SF-10 | Economy (7.10) | funds, tax step, yearly ledger lines (this year and last) | balance trend; the share due so far | M1-22, M2-10, M2-40, M3-42 |
| SF-11 | Risks (7.11) | per building fire risk and wear; burning countdown; rubble record with the original kind; per house sick countdown; city health | risk lens | M1-21, M2-11 |
| SF-12 | Random streams | one generator state per stream (walkers, flood, events, mission; SIM-M5 also names migration) | none | M0-05 |
| SF-13 | Developer mark | `devCommandsUsed` in the envelope (FR-SAVE-16) | none | M1-26, M1-48 |

The interface section (camera, Herald log, last lens) and the profile (settings, hint history, campaign progress) are **not** state fields: they are never hashed (FR-SAVE-14; M1-24).

## 9. Constraints the PRD does not cite (consistency finding n-05)

The 41 MUST and MUST NOT constraints of `tech-bestpractices.md` that the PRD does not cite, each carried into a task. "Check" says how the task's definition of done proves it.

| Constraint | Rule in short | Task | Check |
|---|---|---|---|
| SIM-M1 | `sim-core` imports only `content` types; no DOM, engine, Node built-ins, `Date`, `Math.random`, timers, `fetch` | M0-02 | lint rules and `lib: ["ES2022"]`; negative test |
| SIM-M2 | The only public surface is `sim-core/api` | M0-07 | lint on internal import paths |
| SIM-M7 | Struct-of-arrays stores with generation counters; lowest free index | M0-08 | unit test of id reuse order |
| SIM-M8 | One fixed system order in `kernel/scheduler.ts`; declared cadences; `id % cadence` | M0-06 | scheduler test |
| SIM-X5 | No ECS library; no class instance per tile or walker | M0-08 | dependency list and code review item |
| API-M2 | Accepted commands logged with tick; log + seed + map + content version reproduces the run | M0-07, M0-09 | replay test |
| API-M3 | Adapters read only through `SimView`, events and dirty sets; view valid until the next `step()` | M1-27 | read-only types; dev-mode check |
| API-X1 | No adapter writes to sim typed arrays | M1-27 | dev-mode hash check before and after a frame |
| API-X2 | No callbacks from the core into adapters during `step()` | M0-07 | API shape; code review item |
| REN-M1 | Exact Babylon.js version pinned; deep imports; `docs/engine-api-notes.md` | M0-18 | lockfile; lint on barrel imports; file exists |
| REN-M5 | Project-owned pre-sized instance buffers; `thinInstanceSetBuffer` only at creation and growth | M0-18, M1-28 | code review item; leak check in the S1 soak |
| REN-M6 | Refresh bounding info after structural changes, or always-active for map-wide and walker instancers | M0-18, M0-19, M1-28 | no instancer disappears on the S1 camera path |
| REN-M7 | One mesh and skeleton baked to a vertex-animation texture; exact instance buffer name; merged mesh | M0-19, M1-29 | S1 Must row 4 |
| REN-M9 | Renderer mirrors updated only from events and dirty sets, plus walker arrays per frame | M1-27 | profile shows no full-state scan per frame |
| REN-M11 | Shared materials only: palette-lit, terrain, water, walker, ghost; a new one needs a written reason | M0-10, M1-02, M1-27 | style guide section; material count in the dev overlay |
| REN-X1 | No one-mesh-per-building or one-skeleton-per-walker in release builds | M0-19, M1-28 | draw-call count in the dev overlay |
| REN-X2 | No mesh picking for gameplay selection | M1-28 | code review item |
| REN-X6 | No engine GUI for panels; no engine Inspector in the production bundle | M1-33, M1-49 | bundle check |
| AST-M1 | `.glb` is the only run-time mesh format | M0-12 | asset build output; origin check file kinds |
| AST-M3 | `asset-kit` is pure geometry with no engine imports | M0-11 | lint |
| MAP-M1 | Map = `map.json` + `layers.bin` with the named layers | M1-08 | codec round-trip test |
| MAP-M3 | Seeded, staged generator with the sim's integer rules; same seed gives the same map | M1-09 | hash test on two runs |
| INF-M1 | pnpm workspaces, strict TypeScript, lint-enforced package boundaries | M0-02 | negative lint test |
| INF-M2 | Vite static build; lockfile pins; exact engine version | M0-02, M0-18 | lockfile review |
| INF-M6 | One workflow in the fixed order; a failing step blocks deploy | M0-04, M0-29, M1-46 | a red test stops the deploy job |
| INF-M7 | Cloudflare Pages Direct Upload from the workflow with two repository secrets | M0-25 | preview deploy from CI |
| INF-M8 | `main` to production, other branches to previews | M0-25 | two deploys observed |
| INF-M9 | Under 20,000 files, each under 25 MiB | M0-25 | size check step in CI |
| INF-M10 | `_headers`: immutable hashed assets, no-cache entry files, CSP self only | M0-25 | response headers checked in the smoke test |
| INF-X2 | No Cloudflare Git-integration builds; no deprecated `pages-action` | M0-25 | workflow review |
| INF-X3 | No dev-only code in the production bundle | M1-48, M1-49 | bundle check with a negative test |
| INF-X4 | No second CI system, no containers, no staging beyond previews | M0-04 | repository review |
| TST-X1 | No test depends on wall clock, real randomness or network | M0-03, M0-09 | lint on `Date`, `Math.random`, `fetch` in tests |
| TST-X2 | No screenshot baseline made on a developer machine and compared on CI | M0-28, M1-50 | baselines are written only by the CI job |
| TST-X3 | No unit tests of engine or Preact internals | M0-03 | test policy in the agent instructions |
| SEC-M5 | Few, pinned dependencies, each with a stated reason | M0-02 | `docs/dependencies.md` kept with the lockfile |
| POR-M2 | S1 runs the same scene description on Babylon.js (Chrome, Safari) and Godot 4.8 native | M0-17, M0-21, M0-22 | one scene file, three result columns |
| POR-M3 | Engine decision recorded as an ADR with numbers before M1 starts | M0-32 | ADR merged |
| POR-X1 | No Godot web export | M0-22 | spike is a native export only |
| POR-X2 | No dependence on GodotJS without a separate, explicit decision | M0-32 | ADR states the core language |
| POR-X3 | No two engine front-ends after M0 | M0-32 | losing spike code removed |

The remaining MUST and MUST NOT constraints are cited by the PRD and appear in the "Ids" column of the feature tasks.

## 10. Recurring tasks

| Id | When | What | Owner |
|---|---|---|---|
| REC-ORG | Every content batch, before merge (explicit tasks M1-52, M2-32, M3-35, M4-29, M5-21) | **Originality review checklist** (PRD section 15): 1. Made in this project, or by a logged tool or allowed licence? 2. Origin record present and valid? 3. If generated: the prompt names no game, studio, artist or soundtrack, and no other game's material was an input? 4. Every name invented here and on the naming-check list? 5. Numbers are tunables in data with a note on how they were chosen? 6. If interface: layout and wording come from PRD section 9? 7. Passes the style rules and looks or reads like the rest of the set? 8. All text in the Russian catalogue with plural forms? 9. Does the rule's **structure** come from this game's pillars and not from memory of one particular game? If unsure, redesign and add a row to PRD Appendix A. | DEV + CA |
| REC-ART | Every asset batch | Three items timed (NFR-ART-02); lint; origin record; contact sheet reviewed before the milestone closes (NFR-ART-03) | AP + DEV |
| REC-SF | Every task that adds state | The four SIM-M13 points of section 8 | CA |
| REC-API | Every new command or event kind | A scenario test that uses it (API-M6) | CA |
| REC-TR09 | Every change of content data | Closure test runs in tier 1 (TR-09) | CI |
| REC-T2 | On demand, nightly when the repository changed, before each milestone closes | Tier 2: full settler runs, TR-10, balance runs (TR-02) | CI |
| REC-FIX | Every milestone tag and release tag | Save fixture generated and committed; all older fixtures load (SAV-M4, EX-08) | CA |
| REC-NAME | Every batch that adds a proper noun | Add it to the naming list; rounds at M0-30, M3-31, M5-20, sign-off M6-10 (FR-ORG-06) | DEV + CA |
| REC-PT | End of every milestone from M1 | Agent playtest round and triage (section 6) | PA + DEV |
| REC-DEV | Every milestone from M1 | Developer playtest of at least 60 minutes per new mission, feel sheet review, pacing metrics; a cold replay after two weeks away (PRD 16.3) | DEV |
| REC-BUG | Every confirmed defect | Replay or scenario first, then the fix (TR-08) | CA |

## 11. Risk register

Likelihood / impact: H high, M medium, L low. "PRD" gives the matching PRD risk number.

| Id | Risk | L / I | Early signal | Mitigation in this plan | PRD |
|---|---|---|---|---|---|
| R-01 | The asset routine takes more than one hour per building, or the set does not read as one hand | M / H | M0-15 stopwatch; timed items in every batch; contact sheets | S2 gate before any batch; style guide v1 freeze (M1-02); deliberately simple kit style; re-compute the schedule at M2-01 and M4-01; cut order of section 5; no generated meshes on the critical path | R2, R3 |
| R-02 | Engine facts marked "unverified" in the architecture turn out different (instance culling, animation buffer layout, Safari float textures) | M / M | M0-18, M0-19 | They are the content of S1; rigid-part walker fallback; `docs/engine-api-notes.md` | — |
| R-03 | The Godot time-box ends before the Must rows can be measured | M / M | M0-22 after session 2 | The gate still works: rule 1 does not need Godot's numbers; an extension is an owner decision (O-07) | R9 |
| R-04 | Headless WebGL does not run in the agent sandbox | M / M | M0-28 | Screenshots and browser playtests run on GitHub Actions and return artifacts; slower loop accepted and recorded | — |
| R-05 | Breadth: M1 opens every package at once; the whole scope is large for spare time | H / H | M1 sum of sessions against the range | Tasks sized to one session; the vertical slice is the first thing built; internal milestones are stopping points; cut order | R2 |
| R-06 | A name or a rule structure collides with an existing game or a real tradition, found late | M / M | naming rounds M0-30, M3-31, M5-20 | Names are catalogue values; checklist question 9 at every batch; Appendix A kept current | R6 |
| R-07 | Numbers were reasoned on paper only; balance across eight missions needs many rounds | H / M | TR-09, balance bands, settler years-to-goal | Closure test from M1; balance tool from M1; three presets; tuning pass M6-02; all numbers are data | R7 |
| R-08 | The scripted settler cannot win a late mission | M / M | tier 2 reports from M1 | Per-mission build plans in data; a mission it cannot win is a defect of the plan or the balance and is reported, never skipped | R15 |
| R-09 | Late-campaign cities miss 30 fps or 4x speed | M / H | M1-53, M2-33, M3-36, M4-28 | Contract in instances and figures; TR-10 at 80%; figure limiting (M3-21); picture presets; fallback: scale populations down (PRD Q8 option B) | R4 |
| R-10 | Saves lost through browser storage eviction; the 8-day check fails late | L / H | M0-26 result | Clock started in M0; storage protection, installed app, export; fixtures at every tag; the backup folder is P2 | R8 |
| R-11 | No player feedback before 1.0; motivation fades | H / H | feel sheet items piling up | Feel sheet, developer playtests, cold replays, agent playtests every milestone; optional proxy tester from M3 (O-06) | R1, R5 |
| R-12 | The redesigned systems (Reckonings, knots, lodge trades) play worse than expected; monuments drag; random patrols frustrate | M / M | M3-37 notes; bands on cords, knots, time to stage | Each is data over existing predicates; route traces and lenses in M2; estimates in the monument inspector | R11, R13, R14 |
| R-13 | The engine decision changes the delivery form | M / M | M0-32 | Decided when little is built; section 12 lists the delta | R9 |
| R-14 | Russian text reads stiff with nominative-only templates | M / L | text reviewer persona from M1 | Label-and-value phrasing as a style; read-through M5-12 | R10 |
| R-15 | Generated music or sound has unclear licence terms | M / L | M5-16 | Terms recorded per file; CC0 fallback; music is P1 and may be cut by a recorded decision (O-01) | R12 |
| R-16 | The player's Mac is unknown or cannot be used for measurements | M / M | M0-01 | A Mac of the same type as substitute; numbers stay provisional until M6-08 and M6-14 on the target machine | — |
| R-17 | Agent playtests produce noise: duplicates, low-value findings, false alarms from software rendering | M / L | size of the first triage | Severity scale and report template; performance findings from headless runs are ignored; one triage task per round with three outcomes | — |
| R-18 | CI minutes of a private repository run short with nightly tier 2 and screenshot jobs (amount unverified in the architecture) | L / M | M0-29 duration | Tier 2 only "when the repository changed"; caching; tier 2 can run on the developer's machine | — |
| R-19 | The 25 goods icons "rendered from recipes" need 25 small recipes not counted in "about 96" | M / L | M1-44 | Decide at M1-44 (O-10); goods props are small and share parts | — |
| R-20 | The owner's named AI tools are unverified | M / L | M0-23 | They are not on the critical path: meshes come from the kit, shipped interface art is rendered or code-drawn; AI images are concept and reference only | — |
| R-21 | The three own chains (D_goods_own_chains) add rules that the tasks they joined were not sized for: the silt yard with working seasons and a choice of recipe in M3-14, spreading silt and the drying floor in M4-05, one more recipe in batch A3a. About 3 sessions (2 in M3, 1 in M4), not yet in the session sums of section 3 | H / L | M3-01 and M4-01, which re-check the schedule | Re-size M3-14, M3-25 and M4-05 when their milestones open; the name-cord workshop and the drying floor take the places of the jeweller and the fowler's hide at no extra cost; if M3 runs long, the silt yard can move to mission 5 and the brickyard start on its clay recipe | R2 |
| R-22 | The numbers of D_campaign_arc (share, ceilings, rise delays, the order, sizes of the turns) were reasoned on paper; the pace of later towns is extrapolated from mission 1 | H / M | the settler runs of M2-31, M3-34 and M4-27 | Every one is a tunable or a mission value; what the runs of mission 2 must show is listed in `campaign-mechanics.md`, 6.6; the ceiling and the share are the first two to move | R7 |

## 12. If Godot wins: re-plan delta

Applies only if the gate ends with Godot 4.8 native (rule 2, the second choice of rule 3, or rule 5). Source: `architecture.md` "If Godot wins", POR-M4, POR-M5, FR-OFF-04. Nothing in content, maps, recipes, catalogues, origin log, scenarios as data, TR-09 or TR-10 changes.

**New tasks (inserted at the start of M1).**

| Id | Task | Note |
|---|---|---|
| GD-01 | Decide D_godot_language (owner) | Default candidate: an engine-free C# class library. Alternatives in the architecture: GDScript port; GodotJS (needs a separate explicit decision, POR-X2) |
| GD-02 | Revise `tech-bestpractices.md` | Replace REN-*, UI-M1..M5, UI-X1, SAV-M6, SAV-M8, SAV-M14, SAV-S1 and INF-M3..M10 by Godot equivalents (POR-M5); all SIM-*, API-*, AST-*, MAP-*, ORG-*, TST-M1..M6 and the other SAV-* stay |
| GD-03 | Port the kernel to the chosen language | Must reproduce the TypeScript golden replay hashes (POR-M4); the TypeScript core stays as the reference until every golden replay passes, then is retired |
| GD-04 | Core tests without the engine, and engine-side tests | `dotnet test` with the same scenarios, replays and fixtures; GUT or gdUnit4 headless for engine code |
| GD-05 | Content pipeline bridge | The TypeScript compile step stays in Node; its JSON output is loaded by the ported core |
| GD-06 | Text catalogue converter | Script from `ru.json` and `en.json` to Godot's translation format with plural forms; catalogues stay the source |
| GD-07 | Asset import step | The same `.glb` files through Godot's import with a post-import script (shared palette material, `MultiMesh` resources); lint and origin check stay in Node |
| GD-08 | Delivery | CI export of a zipped `.app`, ad-hoc signed and not notarised; first run needs "Open Anyway"; update notice against a static file; Cloudflare Pages becomes a download page or is unused |
| GD-09 | Screenshot and playtest route | Headless mode disables rendering, so screenshots need a real or virtual display: one command on the developer's Mac, or a virtual framebuffer on CI (unverified) |

**Tasks that change.**

| Task(s) | Change |
|---|---|
| M0-24, M0-26, M1-24, M1-25, M1-38 (saves) | Real files under `user://saves/`, written to a temporary file and renamed; same envelope, sections, rotation and migration chain; `persist()`, quota checks and the storage notice disappear; export becomes "reveal in Finder" and a file picker. The S3 Godot row replaces the Chrome checklist; the 8-day idle check no longer applies to browser storage |
| M0-25, M1-39 (installed web app, updates, offline) | Dropped. FR-OFF-04 applies in place of FR-SAVE-11, FR-UPD-03 and FR-OFF-01..03; FR-UPD-01, 02 keep their intent |
| M1-27..M1-30 (renderer) | Godot scenes and scripts: `MultiMeshInstance3D`, vertex-animation shader fed by a texture baked in `tools/asset-build`, `ArrayMesh` terrain chunks, water shader, orthogonal camera |
| M1-31..M1-38, M2-16..M2-22, M3-10, M3-13, M3-17, M3-20, M4-12 (interface) | Rebuilt with `Control` nodes and one `Theme`; the panel inventory, tool state machine, hotkey table and the "interface never changes state" rule stay |
| M1-06, M1-07 (text runtime, fonts) | Godot translation calls and a bundled font file; the no-literal-text rule needs its own check |
| M1-09..M1-11, M1-45, M1-47 (map tools, settler, balance) | Either stay in TypeScript against the TypeScript core while it exists, or are ported with the core; decided in GD-01 |
| M1-49, M1-50, M1-51 and every browser playtest task | The test bridge becomes debug-build hooks in Godot; Playwright is replaced by a scripted run that needs a display (GD-09); section 6a is unchanged, section 6b runs on the developer's Mac or under a virtual display and is slower |
| M2-23, M5-14..M5-16 (audio) | Godot audio buses and players; same files |
| M6-14 (installation rehearsal) | App in the Applications folder; first-run approval step timed; EX-11 timings measured on that route |
| Dev map editor | Rebuilt as a Godot tool scene |

**Effect on effort (rough, unmeasured).** The core port is small at M0 because only the kernel and two or three systems exist. Expect M1 to grow by roughly 10 to 20 sessions (GD-01..GD-09, a new editor and shader dialect to learn) and every later interface or renderer task to carry the slower screenshot loop.

## 13. Open decisions for the owner

None blocks M0-02 to M0-20. Defaults (in bold) are the PRD's own where it gives one.

| Id | Decision | Options | Needed by | Source |
|---|---|---|---|---|
| O-01 | **Music source and whether music ships** | **Ship 6 tracks, 20 minutes, from AI generation with terms logged, if generation and its terms work out; otherwise cut by an entry in `decisions.md`** / required, with CC0 music as fallback / dropped now | M5-16 | PRD Q4, D_audio, EX-12 |
| O-02 | **Russian title** | **«Ил и Солнце», pending the naming check** / «Солнце и ил» (avoids the aircraft-designation reading of a leading «Ил») / "The Reed Crown" / "Oruvel Rising" / other | M0-30 for the check; M5-20 at the latest | PRD Q3 |
| O-03 | **Naming check for all invented names** | Who performs the searches (the developer, or the agent with web search and the developer confirming), and who approves renames. Rounds are planned at M0-30, M3-31, M5-20, M6-10 | M0-30 | PRD Q10, FR-ORG-06 |
| O-04 | **Godot core language** | Only if Godot wins the gate: **engine-free C# class library checked against the TypeScript golden hashes** / GDScript port / GodotJS (separate explicit decision) | M0-32 | D_godot_language |
| O-05 | **Use of the target Mac for measurement and rehearsal**; which Mac, and with a mouse or the trackpad | **Yes, measurements only** / no, use the developer's machine and accept the risk / the installation step only | M0-01 | PRD Q1, Q9 |
| O-06 | Proxy tester before release | **None; rely on the substitutes of PRD 16.3 (plus agent playtests)** / one trusted person from M3 / general questions without showing the project | M3-01 | PRD Q2 |
| O-07 | Length of the Godot time-box in S1 | 4 focused sessions (plan parameter; PRD 16.1 leaves the number to the planner); may be changed or extended once | M0-22 | PRD 16.1 |
| O-08 | Who judges the S2 contact sheet | The architecture names "the developer and the player"; D_first_reveal releases only the full game. Plan default: the developer alone | M0-23 | architecture S2; finding n-04 |
| O-09 | First-pass monument recipes in M4 | Accept first-pass slices for the Great Water Gate and the Crown in M4 with the detail pass in M5 (plan default) / finish them in M4 and accept a longer M4 | M4-01 | G5, NFR-ART-01 |
| O-10 | Goods icons | The 25 goods icons are "rendered from the recipes": confirm that each good gets a small prop recipe, and whether these are inside the "about 96" | M1-44 | PRD 5.5, 8.9 |
| O-11 | Test bridge in a separate playtest build | Confirm that a dev-flag-only bridge on preview deployments, absent from the production bundle and proven by a bundle check, is acceptable for agent playtests | M1-49 | D_agent_playtests, INF-X3 |
| O-12 | Reserve cut | Only if invoked: which two missions merge into the others for "six longer missions" | when cut 6 of section 5 is considered | EX-03 |
| O-13 | Which generating tool makes which asset class | The owner's named tools are recorded verbatim and unverified; the plan uses them for concept and reference images only. Confirm, or name a use for music and sound | M0-23, M5-16 | D_asset_tools; finding n-06 |
| O-14 | PRD defaults adopted by this plan | Failure conditions as specified (Q5 A); turn-back post included as P1 (Q6 A). Say so if either should change | M3-12, M4-09 | PRD Q5, Q6 |
| O-15 | Access control in front of the site | The address is unlisted; Cloudflare Access is optional in the architecture (free-tier terms unverified) | M0-25 | architecture "Build and Deploy" |
| O-16 | A small settled street at the start of mission 3 | Not yet asked. Start on empty land, as the plan has it / one street with a well and a granary already standing, so that the same first minutes are not played eight times (about 1 session, not in the sums; the author of the proposal suggests trying it) | M3-22 | D_campaign_arc |
| O-17 | Money and labour details of mission 2 and later, not asked with the choices of D_campaign_arc | The proposals are in `campaign-mechanics.md`, sections 5 and 7: a purse floor and a rescue gift by mission in place of -2,000 and 1,500; what happens to unpaid wages; wages for filled jobs only; seasonal hands not counted as unemployed; mood weights from mission 2; one more family a month for a store of eight months. **Settled for mission 2** (25 December 2026, D_m2_data_and_map; the owner left the choices of mission 2 to the project). Open for later missions: the floor and the gift of each | M2-07, M2-10, M2-12, M2-40 | D_campaign_arc |

## 14. Start here: the first 10 tasks, in order

| # | Task | Exact inputs | Output |
|---|---|---|---|
| 1 | **M0-01** Owner answers | PRD section 18 (Q1, Q3, Q9); section 13 of this roadmap (O-02, O-05); a GitHub account for the private repository; a Cloudflare account | Lines appended to `decisions.md`; the target Mac named; empty private repository; Pages project name |
| 2 | **M0-02** Repository skeleton | `architecture.md` "Module Structure" and "Dependency direction"; `tech-bestpractices.md` INF-M1, INF-M2, SIM-M1, SEC-M5; the repository from task 1 | Workspace that installs, type-checks and lints; boundary lint with a negative test |
| 3 | **M0-03** Agent instructions and originality rules | PRD section 15 (FR-ORG-01, 05, 08 and the nine-question checklist); ORG-X1, ORG-X2; TST-X1, TST-X3 | Agent instruction file; `docs/originality-checklist.md`; pull-request template |
| 4 | **M0-04** CI skeleton | `architecture.md` "Build and Deploy" (workflow order); INF-M6, INF-X4, TST-M9 | One green workflow on push and pull request |
| 5 | **M0-05** Kernel 1 | `architecture.md` "Kernel" (arithmetic, RNG, order stability, hashing); SIM-M4, SIM-M5, SIM-M6, SIM-X1, SIM-X2 | `fixed.ts`, `rng.ts`, `hash.ts` with unit tests |
| 6 | **M0-06** Kernel 2 | PRD 6.2 (calendar table and month list); `architecture.md` "Kernel" (tick, scheduler); SIM-M3, SIM-M8 | `calendar.json` with its header; `calendar.ts`, `scheduler.ts` with tests |
| 7 | **M0-07** Kernel 3 with `applyCommands()` | `architecture.md` "Component Interaction" (the `Sim` interface, the direction table, the game loop); API-M1, API-M2; PRD FR-TIME-02 and section 13 "Shell call" | `sim-core/api`; command log with tick and sequence; replay runner; the pause-equals-running test |
| 8 | **M0-08** Grid, stores, serialisation | `architecture.md` "Tile grid and layers", "Entity storage", "Saves: Document model" (`SaveDoc`); SIM-M7, SIM-M13, SAV-M2 | Grid, two stores, three commands, `serialize` and `loadSim`, `docs/state-field-checklist.md` |
| 9 | **M0-09** Determinism, scenario, golden replay | `architecture.md` "Determinism and Testing" table; spike S4 row 1; TST-M1, TST-M2, TST-M3 | `pnpm test` green in under 60 s; `tests/replays/` with one golden replay |
| 10 | **M0-10** Style guide v0 | PRD 5.5 "Art direction in words"; `architecture.md` "Asset Pipeline" (style guide rule categories, one material rule) and "Render budget"; spike S2 definition | `docs/style-guide.md` v0 and one palette file |

After these ten, three tracks can run side by side: the art routine (M0-11 to M0-16, the critical path), the render spike (M0-17 to M0-22) and the save spike (M0-24 to M0-27).

## 15. Parallelization opportunities

| Where | Tracks that can run side by side | Join point |
|---|---|---|
| M0 | Kernel (M0-05..09); art routine (M0-10..16); render spike (M0-17..22); save and deploy (M0-24..27); naming check (M0-30) | M0-31 report |
| M1 | Sim systems (M1-12..23); renderer (M1-27..30); interface shell and text (M1-06, M1-33); map tools (M1-08..11); asset batch (M1-41..44); saves (M1-24..26) | M1-35 tools need systems and renderer; M1-54 needs everything |
| M2 to M4 | Asset batches and walker looks; systems; interface pages; map, mission file and settler plan; Russian text | the milestone's tier 2 run and developer playtests |
| M5 | Art completion; text completion; audio | M5-19 origin check |
| Every round | The headless run and the four personas are independent agents | triage |

Limits: the developer is one person. Tasks owned by DEV (measurements on the Mac, style verdicts, long play sessions, triage) do not parallelize, and each agent track still needs review time. Two agent tracks at once is a realistic ceiling.

## 16. Integration with job-orchestrator

- **One orchestrator run per milestone.** The milestone's task table is the work list; "Depends on" gives the wave order (tasks whose dependencies are done form the next wave).
- **Task format.** Each row maps to one issue: title, description, the ids as acceptance references into `prd.md` and `tech-bestpractices.md`, the definition of done as the acceptance criteria, the owner as the executor (CA and AP to a coding agent; PA to playtest subagents; DEV rows become human checkpoints the run waits for).
- **Gates the run must not pass on its own.** M0-32 (engine decision); M1-02 (style guide freeze); every triage task; every owner decision of section 13; anything on the player's Mac.
- **Standing instructions for every agent.** Read the agent instruction file from M0-03 first; apply REC-ORG, REC-SF and REC-API; never consult another game's data, code or wiki; never put a rule number or a visible string in code.
- **Evidence.** Each task leaves its proof where its definition of done says (test, report file, contact sheet, screenshot), so that the exit checklist of M6 can link to it.
