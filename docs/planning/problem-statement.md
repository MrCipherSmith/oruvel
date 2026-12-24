# Problem Statement: River-Valley City Builder (working title TBD)

> Phase 1 artifact. Source: `discovery-brief.md` only.
> Labels: **[FACT]** = confirmed by the user or fixed by the orchestrator; **[ASSUMPTION]** = carried over from discovery, not confirmed.
> This document does not choose an engine, a language or a delivery target. Those belong to the stack phase.

## Summary

Casual fans of historical city builders have few games of that kind that open in a browser on a Mac with no setup. The developer, a professional programmer, wants to make an original game in that genre, in real-time 3D, built in spare time with an AI coding agent and AI or procedural tools for art and audio. The project succeeds when a player can start the game on a Mac with almost no setup, recognises the genre in how it plays, and keeps coming back to it. The hardest part is not the code but getting a consistent set of 3D art without an artist.

## Core Problems

### P1: The player has nothing to play
A casual adult fan of river-valley city builders who uses a Mac finds little of that kind to play there.
**Impact**: high. This is the reason the project exists.
**Evidence**: user request; the target device is a Mac [FACT].

### P2: Nothing found that gives this specific kind of play with no setup
The player cannot simply open something and get this combination (seasonal floods and floodplain farming, service walkers on roads, housing that evolves, production chains, monuments), because no low-setup game with that combination was found.
**Impact**: high.
**Evidence**: discovery found browser city builders with modern-city themes and no walker-service economy; modern genre entries are installed desktop games. The search was four queries, so this is "none found", not "none exists". Whether the modern desktop entries run on a Mac was not checked (see Low-Confidence Areas).

### P3: The genre has to be right in feel, not only on paper
A game that has the right features on paper but the wrong pace, readability or feedback will not satisfy a fan of the genre, and the effort is wasted.
**Impact**: high.
**Evidence**: discovery names the feel of play as the acceptance test [FACT].

### P4: The developer cannot make the art by hand
A solo programmer with no stated 3D-art or game-development background cannot hand-produce dozens of buildings with evolution stages, multi-stage monuments, animated walkers and a river that floods and recedes, so without a repeatable way to get these in one consistent style the game either never gets finished or looks like a patchwork.
**Impact**: high. Flagged by discovery as the top production risk.
**Evidence**: discovery "Production" constraint; assumption A8 (the user's named AI models are unverified for 3D meshes, rigs, animation and music; confidence low); A8b (no stated game-dev background; confidence low).

### P5: A full genre game is too large to wait for
The developer, working in spare time with no deadline, cannot deliver the whole genre feature set at once, so if nothing is playable until everything is done, the player waits indefinitely and the project is likely to stall.
**Impact**: medium-high.
**Evidence**: nine required mechanic groups [FACT]; hobby project, spare time [FACT/ASSUMPTION A9]; staged scope is assumed (A6), not confirmed.

### P6: The game must be the developer's own work
The game belongs to an established genre, but reuses nothing from any commercial game, so every name, map, mission, image, sound, text and interface layout must be created fresh while still feeling familiar to a genre fan.
**Impact**: medium (a hard constraint more than a pain point).
**Evidence**: orchestrator constraint [FACT].

## Goals

### G1: The player can play on a Mac with almost no setup
**Statement**: The player starts the game on a Mac without developer help after a one-time setup, and it runs smoothly.
**Success Metric**: (a) time from "wants to play" to "playing" on later sessions; (b) frame rate in a mid-sized city on the target Mac; (c) number of times the player needs the developer to get the game running.
**Target**: (a) under 1 minute; (b) 30 frames per second or better in a city of about 1,000 residents with a few hundred visible walkers, at normal game speed (provisional; the Mac model is unknown); (c) zero after first setup.
**Measured by**: developer observation on the target Mac at the first playable release and at each later milestone.

### G2: The core city loop is playable end to end (first release)
**Statement**: The first playable release lets the player build a working town on one map: roads, housing that evolves, food from floodplain farming tied to a seasonal flood, a few service walkers, two or three production chains, storage, and save/load.
**Success Metric**: (a) the player reaches the map's stated goal without the developer explaining the rules; (b) the flood visibly rises and recedes and farm output depends on it; (c) housing gains and loses levels as access to goods and services changes.
**Target**: (a) one full session of 60 minutes or more ending in the goal reached or a recoverable setback, no crash and no dead end; (b) and (c) each demonstrated in a scripted checklist of at least 10 behaviours, all passing.
**Measured by**: developer checklist run before each release; one observed or self-reported play session by the player.

### G3: The game feels like its genre
**Statement**: The player recognises the pace, readability and satisfaction of the classic genre in this game, and wants to keep playing.
**Success Metric**: (a) the player's rating of the feel on a 1-5 scale; (b) whether the player comes back without being asked; (c) count of "this feels wrong" items reported.
**Target**: (a) 4 or higher; (b) at least 3 separate sessions in the two weeks after a release; (c) every reported item is either fixed or explicitly declined before the next milestone.
**Measured by**: a short conversation after the first session with each release; the player's own account for session count.

### G4: Progress keeps earning — a long game, not a toy
**Statement**: After the first release, the remaining genre mechanics arrive in milestones, each one playable on its own: trade routes, religion with deities, multi-stage monuments, and a mission campaign with goals.
**Success Metric**: (a) number of the nine required mechanic groups present and working; (b) number of campaign missions; (c) hours of play the content supports.
**Target**: (a) 9 of 9 by the final milestone; (b) at least 6 missions with rising difficulty; (c) at least 15 hours for a first playthrough of the campaign (provisional).
**Measured by**: mechanic checklist per milestone; developer or player playthrough time.

### G5: The art holds together and can be produced without an artist
**Statement**: All buildings, walkers, terrain, water and monuments look like they belong to one game, and adding a new one is a repeatable routine, not a one-off struggle.
**Success Metric**: (a) share of in-game objects that follow the written style rules (scale, palette, level of detail); (b) developer time to add one new building from idea to in-game; (c) manual 3D-modelling skill required; (d) player reaction to the look.
**Target**: (a) 100% of shipped objects, zero placeholder art in a release; (b) under 1 hour of developer attention per ordinary building once the routine exists; (c) none beyond adjusting parameters and reviewing results; (d) no "this one looks out of place" reports left open at release.
**Measured by**: art review checklist per milestone; timing three sample buildings; player feedback from G3.

### G6: The player never loses a city
**Statement**: Saved cities survive closing the game, restarting the Mac and updating the game.
**Success Metric**: (a) save/load round-trip correctness; (b) saves from an earlier release still open in a later one; (c) lost-progress incidents.
**Target**: (a) 100% in automated round-trip checks; (b) every release opens saves from the previous release; (c) zero incidents reported by the player.
**Measured by**: automated checks before each release; player reports.

### G7: Everything in the game is original
**Statement**: The game has its own name, setting, deities, maps, missions, text, interface design, art and music, with nothing taken from any existing commercial game.
**Success Metric**: (a) count of items copied or traced from an existing game; (b) share of assets with a recorded origin (which tool, which prompt or script, which date).
**Target**: (a) zero; (b) 100%.
**Measured by**: an asset and text origin log reviewed at each milestone; a naming check of all in-game proper nouns before release.

### G8: The game is readable in Russian
**Statement**: All in-game text is in Russian [ASSUMPTION A4], stored so that English can be added later without touching game logic.
**Success Metric**: (a) share of visible text in Russian; (b) text strings written directly into game logic.
**Target**: (a) 100%; (b) zero.
**Measured by**: a text audit before each release.

## Non-Goals

### NG1: Recreating or porting an existing game
No remake, port, clone or "renamed copy" of any commercial game. No assets, names, characters, deities, maps, missions, interface layouts, text, music or code from one. Only genre conventions shared across many games are used.
**Why excluded**: hard constraint from the orchestrator; it is also what makes the project the developer's own.

### NG2: Commercial release
No sales, ads, store listing, marketing, accounts, analytics or user support.
**Why excluded**: hobby project [FACT].

### NG3: Multiplayer and online features
No multiplayer, leaderboards, cloud saves, logins or server.
**Why excluded**: single player [ASSUMPTION A11, high confidence]; a server adds cost and upkeep with no benefit for one player.

### NG4: Combat and military
No armies, enemies, walls-as-defence or battles.
**Why excluded**: not in the required mechanics list [ASSUMPTION A10]; large extra scope in art and simulation. Can be revisited if the player misses it.

### NG5: Other devices and inputs
No Windows or Linux testing, no phones or tablets, no touch or gamepad input. Target is one Mac with mouse or trackpad and keyboard.
**Why excluded**: the player's device is a Mac [FACT]; A1.

### NG6: High-end or realistic graphics
No photorealism, no free-flying camera, no cinematic effects. The view is a fixed-angle isometric-style camera over a grid, with zoom and at most 90-degree rotation [ASSUMPTION A2].
**Why excluded**: the genre look does not need it, and it multiplies the art risk in P4.

### NG7: Hand-crafted art and paid art production
No commissioned artists, no purchased asset packs as the main source, no plan that depends on the developer learning 3D modelling.
**Why excluded**: no budget stated beyond the AI models the user already has [ASSUMPTION A7]; no stated art background [A8b].

### NG8: Player-made content tools
No public map editor, mod support or scenario sharing. (Internal tools the developer needs to make maps are allowed.)
**Why excluded**: one player; no community.

### NG9: Historical accuracy
The setting is a fictional river-valley civilisation with invented names and gods [ASSUMPTION A3]. It is not an educational or historically exact depiction.
**Why excluded**: invention keeps the work original and avoids research overhead.

### NG10: Everything in the first release
Trade, religion, monuments and the campaign are not in the first playable release.
**Why excluded**: P5; they arrive in later milestones under G4 [ASSUMPTION A6].

## Target Users

### Primary Persona — the Player
- **Who**: a casual, Russian-speaking adult who likes historical city builders and plays on a Mac. Knows the genre; not a "gamer" in the wider sense.
- **Core need**: relaxed city building with a river that floods, walkers and monuments, available at any time, without technical fuss.
- **Current solution**: none that opens in a browser.
- **How the player judges**: by feel. Wrong pacing, unclear feedback and anything that looks out of place are noticed faster than missing features.

### Secondary Persona — the Developer
- **Who**: a professional programmer, comfortable with TypeScript, works with an AI coding agent, spare time only. No stated game-development or 3D-art background.
- **Core need**: a project that stays finishable: clear milestones, a repeatable way to get art and maps, and early proof that the result pleases the player.
- **Role**: builder, tester, and decision-maker for everything.

### Possible Tertiary: other players [ASSUMPTION]
May receive a copy or a link. No requirements are derived from them.

## Success Criteria

| Metric | Current State | Target | Measurement Method |
|--------|--------------|--------|--------------------|
| Player can play the genre on a Mac | Cannot | Yes, without help | Observation at first release |
| Time to start playing (after first setup) | N/A | Under 1 minute | Stopwatch on the target Mac |
| Frame rate, ~1,000-resident city, target Mac | N/A | 30 fps or better (provisional) | In-game counter during a test session |
| Core-loop behaviour checklist (first release) | 0 of 10+ | All pass | Developer checklist per release |
| Unaided first session | N/A | 60+ min, goal reached or recoverable, no crash | Observed or self-reported session |
| Rating of the feel | N/A | 4 of 5 or higher | Ask after the first session of each release |
| Voluntary return sessions | N/A | 3 or more in two weeks after a release | The player's account |
| Required mechanic groups present | 0 of 9 | 9 of 9 by final milestone | Milestone checklist |
| Campaign missions | 0 | 6 or more | Count |
| Objects following the style rules | N/A | 100%, no placeholders in a release | Art review checklist |
| Developer time per ordinary new building | Unknown | Under 1 hour | Time three samples |
| Save round-trip and cross-release loading | N/A | 100%; zero lost cities | Automated checks; player reports |
| Items copied from existing games | N/A | Zero; 100% of assets with recorded origin | Origin log review per milestone |
| Visible text in Russian | N/A | 100%; zero strings in game logic | Text audit |

There is no deadline, so targets are evaluated per milestone, not by date.

## Assumptions & Risks

| Assumption | Risk if Wrong | Mitigation |
|-----------|--------------|------------|
| The user's AI models can help produce usable 3D art (A8, low confidence) | No art pipeline; P4 unsolved; project stalls after the prototype | Prove the art routine on a small sample (a few buildings, one walker, the flooding river) before committing to the full asset list; keep a route that needs no generated meshes at all |
| A consistent style is achievable across dozens of objects | Patchwork look; fails G5 and hurts G3 | Written style rules agreed before mass production; a deliberately simple look; review every object against the rules |
| Staged scope with a small first release is acceptable (A6, unconfirmed) | User expected the full game first; disappointment or mis-planned roadmap | Confirm with the user (Q2) |
| The player takes part in feedback (unknown) | "Feels right" is guessed, not measured; G3 cannot be evaluated until the end | Confirm (Q1); otherwise the developer writes down the feel points and tests against them |
| The target Mac can run real-time 3D with many walkers smoothly (model unknown, O6) | G1 frame-rate target missed; visual plans must shrink | Get the Mac model and year; set the performance budget from it; test on the target machine early |
| Russian interface text (A4, unconfirmed) | Rework of text and fonts | Confirm (Q3); keep text separate from logic either way |
| No combat (A10) | The player misses it | Ask; treat as a possible late milestone, not a redesign |
| Local saves with no server (A5) | Saves lost if storage is cleared or the game moves between devices | Require export and import of save files; test across releases |
| Original work can still feel familiar | Over-caution makes the game feel alien; over-closeness breaks NG1 | Reuse genre conventions only; invent every name, layout and map; run the originality check in G7 |
| No deadline (A9) | A hidden target date makes the staged plan too slow | Confirm (Q4) |
| Developer has no game-dev background (A8b, low confidence) | Slow start; over-ambitious early milestones | Small first milestone; later phases should prefer well-documented, widely used approaches |
| Spare-time motivation holds | Project abandoned before anything is playable | Something playable as early as possible (G2 before G4) |

## Low-Confidence Areas (flagged, not resolved)

1. **Existing games.** Discovery did not check whether current desktop games in the same genre run on the target Mac. If one does, P1 and P2 are weaker than stated. This does not block the project.
2. **Art production capability (A8).** The single largest unknown. Nothing in discovery verifies that the named models can produce 3D meshes, rigs, animation or music.
3. **Model names.** "OpenAI astra 6.3" and "Opus 5.6" are recorded as the user said them and are unverified.
4. **Player hardware (O6).** All performance targets are provisional until the Mac model is known.
5. **Scope, language, deadline, playtesting (A6, A4, A9).** Assumed, not answered.
6. **Research gap.** Discovery research covered 2D browser engines and 2D sprite workflows. Nothing was researched for real-time 3D. The next phases start from zero there.
7. **"Browser" versus "Mac".** The original request said browser; the later answer allowed a native Mac app. This document treats "almost no setup on a Mac" as the real need (G1) and leaves the form of delivery open.

## Open Questions for the User (non-blocking; defaults in bold)

- **Q1. Is the player involved during development?** A) **Yes, at each milestone** B) Only at the end C) Occasionally, when the developer asks
- **Q2. First release scope?** A) **Small vertical slice: one map, core loop, save/load** B) Slice plus trade and religion C) Wait for the full game with campaign
- **Q3. Game text language?** A) **Russian, English-ready** B) English only C) Both from the start
- **Q4. Is there a target date?** A) **No deadline** B) Yes, a specific date C) Loose target (a season or a year)
- **Q5. Which Mac is the target?** A) Apple Silicon laptop B) Apple Silicon desktop C) Intel Mac D) **Unknown — assume a modest Apple Silicon laptop**

## Scope Boundary

**In scope**
- An original single-player city-building game in a fictional river-valley setting, real-time 3D, fixed isometric-style camera, playable on one Mac.
- First release: one map; roads; evolving housing; flood-dependent farming with a visibly flooding river; a few service walkers; two or three production chains; storage; save/load; Russian text.
- Later milestones: trade routes; religion with deities; multi-stage monuments; mission campaign with goals; more maps; music and sound.
- A repeatable way to produce consistent 3D art, maps, audio and text without an artist (the routine itself is designed in later phases).
- Original name, setting, interface design and content, with an origin log.

**Out of scope**
- Any reuse of an existing game's content or code (NG1); commercial release (NG2); multiplayer and online features (NG3); combat (NG4); non-Mac devices and touch (NG5); realistic or free-camera graphics (NG6); hand-made or commissioned art (NG7); public editors and mods (NG8); historical accuracy (NG9); the full feature set in the first release (NG10).

**Deliberately left open for the stack phase**
- Delivery form (web, native Mac app, or both), engine, programming language, save storage, and the concrete art and audio tools.
