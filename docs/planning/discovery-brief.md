# Discovery Brief: River-Valley City Builder for Mac (browser and/or native; working title TBD)

> Status: FINAL for Phase 0. Four of six questions were answered by the user (device, visuals, developer skills, tools). Scope and UI language remain assumptions.
> Labels: **[FACT]** = stated by the user or fixed by the orchestrator; **[RESEARCH]** = from web research, source cited; **[ASSUMPTION]** = not confirmed.

## Source Summary
- User input: one short request (Russian, translated), a set of fixed constraints from the orchestrator, and one round of interview answers relayed by the orchestrator.
- Documents analyzed: none.
- Codebase scanned: no (new project, no code exists).
- Web research (done before the interview answers, so it covers 2D browser engines and 2D sprite workflows; nothing was researched on Godot, 3D web engines or 3D asset generation): (1) existing open-source browser isometric city builders, (2) browser 2D rendering engines, (3) AI workflows for consistent isometric art, (4) current commercial games in the same genre. Four standard searches; no benchmarks were run and no engine was evaluated hands-on.

## Project/Task Description
The user wants an original historical city builder set in an invented river valley, playable in a browser with no install. In the interview the user added that the target device is a Mac and that a native macOS build (they named Godot) would also be acceptable.

The project is an **original** game in that genre: own name, own setting details, own art, own maps and missions, own music and text. It reuses genre mechanics only: seasonal river floods and floodplain farming, walkers who distribute services along roads, housing that evolves with access to goods and services, production chains, storage and distribution, trade routes, religion with deities, long multi-stage monument construction, and a mission-based campaign with goals.

The game is rendered in real-time 3D with an isometric-style camera, per the user's choice. The requested deliverable of this pipeline is a full plan and documentation set: engine choice, a way to produce 3D art, maps and audio, and an implementation plan. The game will be built by one developer working with an AI coding agent, with most code and most assets produced by the agent or by AI and procedural tools.

## Key Facts (confirmed)
- The player's device is a Mac (macOS). [source: interview answer]
- Delivery target is open: (a) web build playable in a Mac browser, (b) native macOS app, or both. "Browser only" is no longer a hard constraint. The choice belongs to the stack phase. [source: interview answer]
- The user named Godot as a candidate engine. This is a candidate, not a decision. [source: interview answer]
- Graphics are real-time 3D with an isometric-style camera, not 2D sprites. [source: interview answer]
- The developer is a professional programmer; TypeScript is fine. [source: interview answer]
- Asset generation will use AI models the user already has access to. They named "OpenAI astra 6.3" and "Opus 5.6" (names recorded verbatim as stated by the user; not verified, and their capabilities for 3D, image or audio output are unknown to this brief). No separate tool budget was stated. [source: interview answer]
- The primary player is a casual adult fan of the genre. [source: user input]
- Hobby project, no monetization. [source: orchestrator constraint]
- Builder is a solo developer working with an AI coding agent; most code and assets come from the agent or AI/procedural tools. [source: orchestrator constraint]
- The game must be an original work: no assets, names, maps, UI layouts, texts or code from any existing commercial game. Genre mechanics may be used. [source: orchestrator constraint]
- Required genre mechanics: seasonal floods and floodplain farming; road-bound service walkers; housing evolution; production chains; storage and distribution; trade routes; religion with deities; multi-stage monuments; mission campaign with goals. [source: orchestrator constraint]
- The game has to feel right to a fan of the genre. [source: user input]
- The user asked for: full plan and documentation, an engine decision, and an approach to generating assets, maps and graphics. [source: user input]
- All documentation artifacts are in English. [source: orchestrator constraint]
- The target device is a Mac. [source: interview answer]

## Assumptions (need validation)
- A1. Mouse and keyboard (or trackpad) input on a Mac laptop or desktop; no touch support. Confidence: high. The Mac model, chip and age are unknown, so the performance budget is unknown.
- A2. "Isometric-style camera" means a fixed-angle, orthographic or near-orthographic view over a tile grid, with zoom and possibly 90-degree rotation. Confidence: medium. Free camera rotation was not discussed.
- A3. Setting is a fictional river-valley civilization with invented names, gods and places, visually inspired by Bronze Age river cultures. Confidence: medium.
- A4. Game UI text is in Russian (the player is a Russian speaker), with text kept in resource files so English can be added. Confidence: medium. Not answered by the user.
- A5. No accounts and no server. Web build: static hosting, saves in browser storage with file export/import. Native build: saves as local files. Confidence: medium-high.
- A6. Scope is staged. Version 1 is a small vertical slice: one map, core loop (roads, housing evolution, food from flood farming, a few service walkers, 2-3 production chains, storage), save/load. Trade, religion, monuments and the campaign come in later milestones. Confidence: medium. Not answered by the user.
- A7. No money is planned for tools beyond the AI models the user already has. Confidence: medium. The user named models, not a budget.
- A8. The named models can produce code, text and images; whether they can produce usable 3D meshes, textures, rigs, animation or music is unknown. Confidence: low. Must be checked in the stack/patterns phases before the asset pipeline depends on it.
- A8b. The developer has no stated game-development or 3D-art background (Godot experience unknown; they named it but did not say they have used it). Confidence: low.
- A9. No deadline; work happens in spare time. Confidence: medium.
- A10. Military and combat are out of scope unless the user asks for them. Confidence: medium. They are not in the fixed mechanics list.
- A11. Single player only; no multiplayer, leaderboards or analytics. Confidence: high.

## Stakeholders & Users
- Primary users: casual adults who know the genre well.
- Secondary users: the developer (the user) as tester. [ASSUMPTION]
- Stakeholders: the user decides everything.

## Competitive / Market Context
The project is not commercial, so this section is about reference points and reusable prior art, not market share.

Similar products:
- **Modern commercial genre entries** exist on desktop, listed in a 2025-2026 roundup of retro-style city builders [RESEARCH: moddb.com roundup]. These are installed desktop games, not browser games. They show the genre mechanics are a shared convention used by several unrelated studios.
- **Nova Roma** (ancient Rome, Early Access January 2026): terrain and water simulation, dams, aqueducts, monuments; population is an aggregate count rather than individual walkers [RESEARCH: Epic Games Store interview].
- **IsoCity** (open source, Next.js + TypeScript + HTML5 Canvas): browser isometric city builder with pedestrians and vehicles; modern-city theme, not a walker-service economy [RESEARCH: github.com/amilich/isometric-city].
- **Cimulity** (open source, Next.js + TypeScript + PixiJS): isometric terrain, roads, zoning, basic growth; described as a learning project [RESEARCH: awesome.ecosyste.ms listing].
- **Traviso.js**: open-source isometric engine on top of PixiJS; an engine, not a game [RESEARCH: github.com/axaq/traviso.js].

Finding: no browser game was found that combines road-bound service walkers, housing evolution, flood farming and monuments. The search was shallow (four queries), so this is "none found", not "none exists".

Differentiators mentioned by the user: runs in a browser. None beyond that.

Technical approaches seen (input for the stack phase, not decisions). Note: the first two items were researched for a 2D sprite game before the user chose real-time 3D; they are kept as background and are now mostly superseded:
- PixiJS v8 is a rendering library with WebGL and WebGPU backends and no built-in tilemap or game framework; a separate official tilemap package exists. Phaser is a full game framework with built-in tilemap and Tiled support. One generic benchmark showed similar frame rates (47 vs 43 FPS); no isometric-specific or Phaser 4 benchmark was found [RESEARCH: pixijs.com v8 launch post; github.com/pixijs/tilemap; github.com/Shirajuki/js-game-rendering-benchmark; generalistprogrammer.com comparison].
- AI art consistency: vendor guides agree on a written style bible, a fixed palette, a fixed camera angle, image-to-image from a reference tile, reusing earlier outputs as references, and optionally training a small style model on 8-20 reference images. These are vendor claims with no independent comparison [RESEARCH: scenario.com; griddynamics.com tutorial; help.layer.ai; sider.ai guide].
- Candidates for real-time 3D, not researched in this phase: Godot (named by the user; exports to macOS and to the web; scripted in GDScript or C#, so TypeScript would not be the main language) and TypeScript-native web 3D engines such as Three.js or Babylon.js (web first; a native Mac app would need a wrapper). These are general-knowledge notes by the discovery agent with no sources; the stack phase must verify web-export limits, Safari behaviour and performance. [ASSUMPTION]

## Constraints Identified
- Budget: not stated. Hobby project, no revenue. [FACT: no monetization; amount unknown]
- Timeline: not stated.
- Team: one professional programmer (TypeScript is fine) plus an AI coding agent. [FACT]
- Technical:
  - Must run on macOS, as a web build in a Mac browser, a native app, or both. [FACT]
  - Real-time 3D with an isometric-style camera. [FACT]
  - Simulation with many moving walkers and a large tile map must run smoothly on the player's Mac. Model and chip unknown.
  - Saves must persist without a server (A5).
  - If a web build is chosen, Safari is the default Mac browser and its 3D graphics support must be checked for the chosen engine.
  - If a native macOS build is chosen, app signing/notarization or a manual "open anyway" step is needed to run it on the Mac.
- Legal/originality: nothing copied from any existing game: no art, names, maps, UI layouts, texts or code. The game needs its own name, setting, mission set and interface design. [FACT]
- Production: 3D models, textures, animation, maps, audio and text must be producible by AI or procedural tools with little manual art skill. The biggest production risk is now the 3D asset set: dozens of building models with evolution stages, multi-stage monument models, terrain and water (including a river that visibly floods and recedes), and rigged, animated walker characters. Keeping one consistent style, scale and polygon budget across AI-generated models is the second risk. Procedural or code-generated geometry (buildings assembled from modular parts, low-poly style) is a way to reduce both; not researched.
- Tooling: the AI models named by the user are unverified for 3D output (A8).
- Language: documentation in English [FACT]; game UI language unconfirmed (A4).

## Open Questions
Answered: device (Mac), visuals (real-time 3D), developer skills (professional, TypeScript fine), tools (user's own AI models).

Still open:
- O1. Delivery target: web build, native macOS app, or both. Open choice for the stack phase. Impacts: engine, language, hosting, save storage, distribution.
- O2. Engine: Godot (user's candidate) versus a TypeScript web 3D engine. Impacts: everything downstream. Trade-off to weigh: the developer's TypeScript skill versus Godot's built-in editor, 3D tooling and macOS export.
- O3. Can the named AI models produce usable 3D assets, and if not, what fills the gap (procedural geometry, other tools, free asset-free approaches)? Impacts: asset pipeline, art style.
- O4. Version 1 scope (assumed: vertical slice, A6). Impacts: roadmap.
- O5. Game UI language (assumed: Russian, English-ready, A4). Impacts: text pipeline, fonts.
- O6. Player's Mac model and age. Impacts: performance budget, graphics settings.
- Lower priority, safe to default: setting (A3), combat (A10), camera rotation (A2), who takes part in playtesting, deadline.

## Confidence Assessment
- Overall completeness: medium-high for problem definition; medium for stack selection. Genre, mechanics, audience, team, device and visual approach are confirmed. Delivery target and engine are deliberately open. Scope and UI language are assumed.
- Areas needing more data: O1-O3 for the stack phase; O4 for the roadmap; O6 for performance targets.
- Research depth: light, and partly outdated by the interview. The web research covered 2D browser engines and 2D sprite generation. Nothing was researched on Godot, web 3D engines, or AI generation of 3D models. The stack and patterns phases must do this research.

## Sources
- https://github.com/amilich/isometric-city
- https://flowingdata.com/2026/01/28/isocity-an-open-source-city-building-game/
- https://awesome.ecosyste.ms/projects/github.com%2Fzeikar%2Fcimulity
- https://github.com/axaq/traviso.js
- https://pixijs.com/blog/pixi-v8-launches
- https://www.github.com/pixijs/tilemap
- https://github.com/Shirajuki/js-game-rendering-benchmark
- https://generalistprogrammer.com/comparisons/phaser-vs-pixijs
- https://www.scenario.com/blog/build-isometric-game-tiles-with-ai
- https://www.griddynamics.com/?p=4090
- https://help.layer.ai/en/articles/12055377-how-to-forge-consistent-isometric-game-assets
- https://sider.ai/en/blog/ai-image/nano-banana-pro-isometric-game-asset-generation-guide
- https://store.epicgames.com/news/nova-roma-interview-ancient-rome-city-builder-stands-test-of-time
- https://www.moddb.com/games/citadelum
