# Consistency Report: River-Valley City Builder ("Silt and Sun", working title)

> Phase 5 artifact. Checked: `prd.md` against `decisions.md`, `problem-statement.md`, `stack-decision.md`, `architecture.md`, `tech-bestpractices.md`. Date: 23 December 2026.
> The checker edited nothing. Each finding names the artifact that should change.
> Severity: **CRITICAL** = violates a MUST constraint or a hard project requirement, blocks approval until patched. **MAJOR** = should be fixed before planning. **MINOR** = fix in the same PRD patch if cheap. **NOTE** = information, including "superseded, note only" items.

## Verdict: PASS_WITH_FIXES

No rollback to an earlier phase is needed. One critical item and seven major items can be fixed by a patch to the PRD and five small amendments to `architecture.md`.

## Summary

- Checks executed: 208 (see Audit Trail)
- CRITICAL: 1
- MAJOR: 7
- MINOR: 14
- NOTE: 10

What is sound: every constraint id the PRD cites exists (142 of 142); all 8 goals are covered; no non-goal is implemented; no technology outside the approved stack appears; engine-open items are treated as conditional; all internal counts add up (74 buildings, 24 goods, 22 walkers, 31 monument stages, 915 minutes, 9 Council pages); D_first_reveal is applied correctly throughout.

---

## Findings

### CRITICAL

#### C-01: The calendar numbers of the draft are too close to an existing game
- **Check**: Originality; ORG-M2 ("no rule number is taken from another game's tables"); G7 target "zero copied items".
- **Found in**: PRD draft 6.2 (`calendar.ticksPerDay`, `calendar.daysPerMonth`, `calendar.monthsPerYear`), and the service durations in 7.2 built on the same month.
- **Suggested fix**: Derive the calendar from this game's own pacing target, rescale the day-based tunables, and record the reasoning in the `calendar.json` header (FR-ORG-03).
- **Outcome**: replaced (D_originality_fix). The current values and how they were derived are in `packages/content/data/calendar.json`.

### MAJOR

#### M-01: Several rule structures of the draft are too close to one existing game
- **Check**: Originality; ORG-M1, UI-X5, NG1; FR-ORG-02 (the PRD's own rule).
- **Found in**: PRD draft 7.5, 7.7, 7.8, 7.9, 8.3, 8.4.
- **Details**: Each item alone is arguably genre or history; the combination is not acceptable under this project's own rule and is re-designed.

| # | PRD item | Replacement direction |
|---|---|---|
| a | Building crafts for monuments (7.8, 8.3) | One "works lodge" with crews defined by stage type, or two own-named crafts |
| b | City measures and standing (7.9, PD-07) | Re-cut around the pillars; make standing a count of kept promises, not a score |
| c | Number, domains and patronage of deities (FR-RELG-03) | Change the count, split domains differently, replace patronage with an own idea (a founding vow chosen by the player) |
| d | Footprints and storage slots (7.5, 8.3) | Derive footprints from the kit module and the art; fields as drag-sized plots; a different slot model |
| e | Order of household goods (8.4) | Reorder and lead with own goods (baskets, lamp oil) |
| f | Goods list | Add three or four chains that are this valley's own |

- **Suggested fix**: Change at least a, b, c and d. See user decision 1.
- **Outcome**: accepted as mandatory (D_originality_fix); the replacements are listed in PRD Appendix A.

#### M-02: "Build while paused" cannot work with the approved command timing
- **Check**: Architecture <-> PRD; API-M1, UI-M11.
- **Found in**: PRD FR-TIME-02 ("they take effect when time resumes, and previews are correct while paused"), 7.14 acceptance ("applied on the first tick after resume"), FR-A11Y-04.
- **Conflicts with**: `architecture.md` "Component Interaction": commands are applied at the start of the next tick; no tick runs while paused.
- **Details**: A road laid while paused does not exist until time resumes. A house lot placed next to it is then rejected by the placement check (no road within 2 tiles), so the preview is wrong. Genre players plan whole districts while paused. The two PRD sentences contradict each other.
- **Suggested fix**: Amend the architecture: let the shell apply queued commands without advancing time (for example `sim.applyCommands()`, logged with the current tick and order). Determinism holds because the log records tick and order. Then change FR-TIME-02 to "take effect at once, also while paused".
- **Fix target**: `architecture.md` (boundary), `tech-bestpractices.md` API-M1 wording, `prd.md` 7.14.

#### M-03: The starting numbers of the food economy do not close
- **Check**: Internal consistency.
- **Found in**: PRD 7.3 (`farm.baseYield.floodField` 24 units per year), 8.3 (8 workers per field), 8.4 (1 food unit per 8 residents per month; workforce share about 30%).
- **Details**: One field feeds 16 residents a year and needs 8 workers; 16 residents supply about 5 workers. Mission 1 (250 residents) would need about 16 fields and 128 field hands from a workforce of about 78. At 3,500 residents the city would need about 220 fields. Fishing, fowl and dates have the same problem. Trade has it too: a caravan route moves 96 units a year while mission 6 ("food partly imported") needs over 2,000. The Crown needs 360 blocks at about 16 per quarry per year. All values are tunables, but they are off by about ten times, and the performance reasoning (M-04) depends on them.
- **Suggested fix**: Re-derive yields, consumption, trade capacity and monument throughput from one written chain of reasoning. Add a content test that checks closure ("one fully staffed field feeds at least N residents"; "mission goal reachable within the cap").
- **Fix target**: `prd.md` 7.3, 7.6, 7.8, 8.4; add a requirement to section 14.

#### M-04: Performance budget: residents, building instances and walker figures are mixed up
- **Check**: Requested check; G1, REN-M13, SIM-S1, NFR-PERF-01/02/06, PRD Q8.
- **Details**:
  - The architecture calls its scene "the 1,000-resident mark" but gives it 1,000 building instances and 300 walkers. With PRD house capacities (6 to 36), 1,000 residents is only about 150 to 250 instances. The scene is really a late-campaign city. The label is wrong, not the scene.
  - The PRD already tightened the budget to "at the design cap" (NFR-PERF-01/02). That is coherent with the S1 base scene.
  - A 3,500-resident city can fit: about 175 to 250 house lots and 250 to 350 other buildings, once M-03 is fixed.
  - Three gaps remain. (1) Beautification pieces are 1x1 instances and count toward the cap; tier 10 needs desirability 60, so hundreds are likely. (2) "300 visible walkers" counts walker entities, but gangs, sledge crews and processions draw 2 to 4 figures each plus props. (3) Nothing says what happens above the cap in "stay and govern" or Open Valley.
- **Recommended resolution (one)**: Keep the population goals. Make the instance budget the contract and drop the resident label:
  1. Budget = 1,000 building instances including beautification, 300 rendered walker **figures**, 160x160 map; this is "the mission 8 reference city".
  2. G1's "about 1,000 residents" becomes a floor that this budget exceeds (note only).
  3. S1's existing stress scene (2,000 / 600) stays "recorded" and gives the headroom figure.
  4. The balance tool reports peak instances and figures per mission; a content test fails a mission whose goal run exceeds 80% of the cap.
  5. Above the cap the game warns once and stays playable; the core limits figure spawns per group before it limits service.
  6. If S1 fails, fall back to PRD Q8 option B (scale populations down).
- **Fix target**: `prd.md` 6.2, section 11, Q8; `architecture.md` render-budget labels and S1 text (one line each).

#### M-05: Full-mission golden replays do not fit the test-time limit
- **Check**: Best practices <-> PRD; TST-M9, TST-M2, NFR-TEST-01.
- **Found in**: PRD TR-02, TR-05, EX-02.
- **Details**: Eight replays that each reach the mission goals are about a million ticks in total: tens of minutes, against "all Node tests under 3 minutes". A recorded human playthrough also stops reaching its goals after any balance change, so eight recordings of about 15 hours would be redone again and again.
- **Suggested fix**: Two tiers. In CI: short golden replays (a few thousand ticks) and a shortened settler run. On demand and before release: full-mission runs played by the scripted settler, regenerated automatically. Human playthroughs only at the release candidate.
- **Fix target**: `prd.md` section 14 and EX-02; `tech-bestpractices.md` TST-M2/TST-M9 (clarify tiers).

#### M-06: Undo is specified with wall-clock time and hidden state
- **Check**: SIM-X3, SIM-M13, API-M6.
- **Found in**: PRD FR-ROAD-07 ("for `ui.undoSeconds` seconds of real time"), section 13 ("undo last placement").
- **Details**: The core has no wall clock, so the window must be a shell rule and the core's validity rule must be tick-based. Undoing a demolish means restoring buildings with residents and stock: a snapshot that must be stored, serialised and hashed. The refund window (FR-ECON-05) already forgives slips.
- **Suggested fix**: Undo covers the last placement only; the timer lives in the UI; the core accepts the command while "nothing depends on it" holds. Drop undo of demolish.
- **Fix target**: `prd.md` 7.1, 9.1, section 13.

#### M-07: Scope is far above "pet" level for one spare-time developer
- **Check**: D_level (pet), D_developer, P5, PRD risk R2.
- **Largest cost drivers, in rough order**:
  1. About 130 mesh recipes, 22 walker looks with props, 31 monument stages. The one-hour target is attention time for an "ordinary" building only.
  2. Eight maps and missions, each curated, balanced on three presets and kept winnable.
  3. Seventeen simulation systems with a scenario test per acceptance criterion, plus about 25 lenses and 9 Council pages with tested advice rules.
  4. About 1,400 Russian text items with plural forms and grammatical cases, plus a key-complete English catalogue.
  5. Interface art that the PRD does not count (see m-10): roughly 200 icons, portraits, five tutorial pictures.
  6. Extras beyond the nine mechanics: irrigation (lift, ditches, meadow fields), undo, three difficulty presets, Open Valley, backup folder, rebindable keys, three colour-blind checks with a second ramp set, four interface scales, about 70 screenshot baselines, a 4-hour soak test.
  7. M0 runs the render spike on two engines and two browsers.
  8. Music: 9 tracks, 30 minutes, from tools whose ability is unverified.
- **Cuts that keep the "full game" definition (9 mechanics, at least 6 missions, about 15 hours)**:
  - Irrigation set to P2 (PD-06 goes back to the architecture's "later"); mission 5 keeps its weak floods and leans on trade, dates and fowl.
  - Monuments 6 -> 4 (drop the optional Terrace and the House of Echoes): 31 -> 21 stages.
  - Deities 5 -> 4 and housing tiers 10 -> 8 (also helps M-01).
  - Walker looks merged: guild crew with labour gang, procession from existing figures.
  - Accessibility kept to scale, contrast, pattern-coded lenses and pause; drop the second ramp set and key rebinding.
  - Screenshot baselines only for layout, one lens and one monument.
  - Godot spike time-boxed; Safari measured only if Chrome passes.
  - Missions stay at 8 if content is cut as above; cutting to 6 longer missions is the reserve option.
- **Fix target**: `prd.md` priorities in sections 7, 8 and 16 (user decision 3).

### MINOR

| Id | Finding | Conflicts with | Fix target |
|---|---|---|---|
| m-01 | Section 13 omits commands the requirements imply: decline a request (FR-MISS-08), pay a waterlog repair (FR-FLOD-05), keep playing in overtime (FR-MISS-04), stay or move on (FR-MISS-05), start parameters for difficulty and Open Valley. New effect types (walker speed, quota, favour decay, larder loss) and goal predicates are not listed either. | API-M6 | `prd.md` 13 |
| m-02 | Camera position, the Herald log and campaign progress are saved "with the city" or in exports, but they are not simulation state and the envelope has no place for them. | SAV-X4, SAV-M1; hash scope | `prd.md` 10, 12; `architecture.md` envelope (add a non-hashed `ui` / `profile` section) |
| m-03 | SIM-M13 is covered by one sentence. The PRD adds many state fields (fire risk, wear, waterlogged, rubble with original kind, sickness, Standing, measures, cooldowns, crop choice, on/off, difficulty, overtime flag, rescue-gift flag, reckoner visit, grove age, patrol traces). | SIM-M13 | `prd.md` 12: add a state-field column per feature; say whether patrol traces are saved |
| m-04 | Road access rules disagree: FR-ROAD-03 (all buildings except decorations and fields must touch a road), FR-HOUS-01 (lots within 2 tiles), FR-LABR-02 (no road, no workers; fields have 8), and harvest carters need a route. | internal | `prd.md` 7.1, 7.4 |
| m-05 | Mission 4 goal "fulfil 2 of 3 requests" is not in the predicate list of FR-MISS-03, so the PRD's own content test would fail. | internal; architecture goal vocabulary | `prd.md` 7.9 |
| m-06 | Trackpad. The PRD default (two-finger scroll zooms) matches the architecture's input rule 4, so there is no contradiction. But panning by "two-finger click-drag" is awkward, one-finger drag pans only in the inspect tool, and macOS map and canvas apps pan on two-finger scroll and zoom on pinch. Stepped zoom also needs wheel-delta accumulation for inertial scrolling. Recommendation: a setting "scroll gesture: zoom / move view"; pinch (wheel with the control flag) always zooms; the default is set at the installation rehearsal from the device in use. | architecture input rule 4 (one-line change) | `prd.md` 9.3, Q7; `architecture.md` UI input rule 4 |
| m-07 | Zoom is continuous in FR-UI-08 but "three or four fixed zoom steps" in the architecture and S1. | REN-M3, architecture "Camera" | `prd.md` 9.3 |
| m-08 | Keyboard conflicts: Tab cycles problem buildings but FR-UI-07 needs Tab for focus; typing in the dock filters by name but cards also have letter hotkeys. | internal; UI-M3 | `prd.md` 9.3 |
| m-09 | FR-I18N-04 needs grammatical cases per name; the approved formatter handles parameters and plurals only, in about 100 lines. | UI-S4, architecture "Text" | `prd.md` 9.5: prefer nominative-only templates |
| m-10 | Interface art has no count, style test or production route (icons for 74 buildings and 24 goods, lens glyphs, counsellor portraits, five tutorial pictures). D_asset_pipeline says "AI images for UI", which risks an inconsistent set. Suggest building icons rendered from the recipes and code-drawn glyphs. | D_asset_pipeline, G5 | `prd.md` 5.5, 8.9, section 11 |
| m-11 | Music is P1 and may be cut, while D_audio and the problem statement's scope include music. | D_audio | user decision (PRD Q4), then `decisions.md` |
| m-12 | Russian title «Ил и Солнце»: «Ил» also reads as the aircraft designation and recalls the well-known flight-simulator series «Ил-2 Штурмовик». Low risk, but it is the first word of the title. | FR-ORG-06 | `prd.md` 5.1, Q3 |
| m-13 | Developer commands are cited (API-M5) but no requirement shows the "developer commands used" mark on a save. | API-M5 | `prd.md` 10 |
| m-14 | FR-MISS-06 gives each measure "a page", but the Council has nine pages and none is a measure page. FR-FARM-03 and FR-LABR-06 disagree on when field hands are free (after harvest cartage, or only during High Water). | internal | `prd.md` 7.3, 7.4, 7.9, 7.13 |

### NOTES

| Id | Note |
|---|---|
| n-01 | **Superseded, note only** (`problem-statement.md`): G2/G3 timing, NG10, scope boundary "first release: one map", risk mitigation "something playable as early as possible", defaults of Q1 and Q2. All replaced by D_first_reveal. The PRD handles this correctly. |
| n-02 | **Superseded, note only** (`stack-decision.md`): GitHub Pages as default host and its Q4; "acceptable for the first release (one map)". Replaced by D_repo, D_deploy and D_first_reveal. |
| n-03 | **Superseded, note only** (`decisions.md`, Phase 2 block): D_engine and D_deploy lines are replaced by the Phase 2 gate answers. The registry is append-only, so this is expected. |
| n-04 | **Stale in `architecture.md`**: title "TBD"; rating working names; "builders' guild", "teacher, priest"; dry-land farms as "a later feature flag" (PD-06 pulls them into 1.0); spike S2 asks "the developer and the player" to judge the contact sheet and S1/S3 run on the player's Mac, which touches D_first_reveal (PRD Q1 and Q2 cover it). |
| n-05 | 41 MUST and MUST NOT constraints are not cited in the PRD (for example SIM-M1, M2, M7, M8; API-M2, M3, X1, X2; REN-M1, M5..M7, M9, M11; INF-M1, M2, M6..M10; MAP-M1, M3; POR-M2, M3, X1..X3; TST-X1..X3). None is violated. They are implementation rules; the planner must carry them into tasks. |
| n-06 | D_asset_tools (the user's named AI models, unverified) is not referenced. The PRD does not say which tool makes which asset class; the origin log covers it at record level. |
| n-07 | Lower-risk parallels that are acceptable as genre convention if kept in own words: the patrol-blocking road piece, storage orders (accept, refuse, keep at most, empty), debt with a single rescue gift, an administration building required for tax, buyer plus vendor distribution. |
| n-08 | Names for the naming check (low risk): Kesh (a real ancient city and a name used in fiction), Oruma (close to Orumiyeh, a real city and lake), Wayfinder (a 2023 game title; here a role), Silt (a 2022 game title), Orrin. The checker knows no game called "Silt and Sun", "The Reed Crown" or "Oruma Rising". |
| n-09 | G5 and G8 have no user story of their own; they are covered by NFR-ART-*, section 5.5 and section 9.5. Section 9 has requirements but no story id. Acceptable. |
| n-10 | The interface layout (bottom build dock with tray, right inspector drawer, top status, radial lens wheel) is common to many modern builders and does not follow the classic right-hand command panel. No UI-X5 concern. |

---

## Requested checks: short answers

| Check | Result |
|---|---|
| Sections 7, 10, 11, 13 against API-M6 | Rule is stated (section 13, TR-01). Gaps: m-01. Conflicts with command timing: M-02, M-06. |
| Same sections against SIM-M13 | Stated once (section 12). Not broken down: m-03. Non-sim data in saves: m-02. |
| Section 20 against the registry | PD-01..PD-12 contradict no decision. PD-06 widens scope (M-07). PD-07 and PD-12 are flagged for originality (M-01). Unlisted product choices: calendar values, design cap, undo, music as P1. |
| Performance budget | Coherent after relabelling; one resolution in M-04. |
| Trackpad scroll | Consistent with the architecture; usability recommendation in m-06. |
| Append-only decisions | Stale statements listed as n-01..n-04; none counted against the PRD. |
| Originality | C-01, M-01, m-12, n-07, n-08, n-10. |
| Constraint ids | 142 cited, 0 undefined. |
| Scope realism | M-07. |

## Audit Trail

| Check category | Items checked | Passed | Failed or flagged |
|---|---|---|---|
| Goals <-> user stories (8 goals, 10 non-goals, 19 stories) | 37 | 37 | 0 |
| Decisions registry <-> PRD (every D_ line, both gates) | 44 | 41 | 3 (m-10, m-11, n-06) |
| Stack <-> PRD | 12 | 12 | 0 |
| Architecture <-> PRD (boundary, sim sections, render budget, input, saves, spikes) | 28 | 21 | 7 (M-02, M-04, M-06, m-02, m-06, m-07, m-09) |
| Best practices <-> PRD (all MUST and MUST NOT; cited ids exist) | 55 | 50 | 5 (C-01, M-05, m-01, m-03, m-13) |
| Internal consistency (counts, unlock order, tier needs per mission, numbers) | 22 | 17 | 5 (M-03, m-04, m-05, m-08, m-14) |
| Originality (names, number sets, rule tables, layout) | 10 | 6 | 4 (C-01, M-01, m-12, n-08) |
| Completeness (sections, traceability, open questions) | — | pass | scope: M-07 |

## Rollback Recommendations

None. C-01 and the major items are fixed by a Phase 4 patch of `prd.md` plus these amendments to `architecture.md`: calendar values; applying commands while paused; input rule 4; render-budget label; a non-hashed section in the save envelope. `tech-bestpractices.md` needs two wording changes (API-M1, TST-M2/M9).

## User Decisions Needed

1. **Distance from the reference structure (M-01).** A) Change the flagged number sets and re-cut guilds, measures and the deity count and patron rule (recommended). B) Change numbers and footprints only. C) Keep as written and rely on the naming check.
2. **Population against the budget (M-04, PRD Q8).** A) Keep goals up to 3,500 residents; make the instance and figure cap the contract, with the stress scene as headroom (recommended). B) Scale all populations down by about three. C) Raise the S1 base scene to 1,500 buildings.
3. **Scope of release 1.0 (M-07).** A) Lean full game: 8 missions, 9 mechanics, with the cuts listed (recommended). B) PRD as written. C) Minimal full game: 6 longer missions and the same cuts.
4. **Trackpad scroll (m-06, PRD Q7).** A) A setting, default chosen from the device at the rehearsal; pinch always zooms (recommended). B) Scroll always zooms. C) Scroll always moves the view.
