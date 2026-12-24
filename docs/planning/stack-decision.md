# Stack Decision: River-Valley City Builder (working title TBD)

> Phase 2 artifact. Input: `problem-statement.md` only. Research date: 23 December 2026.
> Labels: **[VERIFIED]** = confirmed in this session by a search result quoting a primary or near-primary source (URL in "Sources"); **[SECONDARY]** = only news coverage or a vendor blog found; **[UNVERIFIED]** = from general knowledge, not confirmed in this session; must be checked in a spike before it is relied on.
> Research limit: `docs.godotengine.org` and `godotengine.org` could not be opened directly from this session (host not in the session's allowed network domains). Godot facts below come from search-result excerpts of those pages, not from reading the full pages.

## Decision in one paragraph

Build the game as a **TypeScript web application** rendered with **Babylon.js 9.x** (WebGL2 baseline, WebGPU optional), with the interface in **HTML/CSS (Preact)** over the 3D canvas, and deliver it as an **installable, offline-capable web app from a URL**. The simulation is a **separate, deterministic, engine-independent TypeScript package** tested headless in Node. Saves go to **IndexedDB as versioned documents**, with rotating autosaves and file export/import. Art comes from a **code-generated modular low-poly kit** (style-consistent by construction), with AI image models for concepts, textures and UI art, Blender scripts for walkers, and CC0 material as a base for rig and animation. **Godot 4.8 (GDScript, native macOS)** is the runner-up, and the engine-independent simulation core keeps a later switch affordable.

The largest trade-off: the web route gives the player zero-install delivery and updates, and gives the AI coding agent its strongest workflow, but it gives up a real engine editor and puts saves inside browser storage, which needs deliberate protection (see "Save-game storage").

---

## Project Level: PET (with two concerns held to a higher standard)

**Rationale** (skill matrix): one player, one developer, indefinite lifespan, zero budget, no uptime target, no sensitive data, no compliance. That is "Pet/Learning": developer experience and finishability come first; no server, no accounts, no analytics, no paid infrastructure.

Two goals are stricter than a typical pet project and get production-style care:

| Concern | Why it is promoted | What it costs |
|---|---|---|
| Saves (G6: zero lost cities, cross-release loading) | Losing a city once can end the project's purpose | Versioned format, migrations, fixtures from every release, automated round-trip tests |
| Provenance (G7: 100% origin log) | Hard constraint | A machine-checked origin log; the build fails if a shipped asset has no entry |

Everything else stays at pet level. No Kubernetes, no backend, no database server, no CI farm beyond one free workflow.

**Hardware assumption**: the player's Mac model is unknown. This document assumes a **mid-range Apple Silicon laptop** (for example an M1/M2 MacBook Air class machine: integrated GPU, 8 GB memory, high-density display, passive cooling). If it turns out to be an Intel Mac, the render budget shrinks and the WebGPU option disappears in practice; the WebGL2 baseline still applies.

---

## 1. Engine comparison

### Candidates

| Candidate | Version found | Licence | Language |
|---|---|---|---|
| Godot (native macOS export) | 4.8 stable, reported 10 Dec 2026 [SECONDARY] | MIT | GDScript, or C# (.NET 10 required in 4.8 [SECONDARY]) |
| Godot (web export) | same | MIT | GDScript only in stable (see below) |
| Babylon.js | 9.0 announced 26 Mar 2026 [VERIFIED, Microsoft blog]; 9.29.0 seen 1 Oct 2026 [SECONDARY] | Apache-2.0 [UNVERIFIED] | TypeScript (engine is written in TypeScript) |
| Three.js | r186, 8 Sep 2026 [SECONDARY] | MIT | JavaScript with community type definitions |
| PlayCanvas engine | 2.23.0, 15 Oct 2026 (forum); 2.25.0 seen [SECONDARY] | MIT [VERIFIED, README] | JavaScript/TypeScript; editor is a hosted web service |
| Others considered | Unity (web export), Bevy, raw WebGPU, 2D engines | — | rejected early, see end of section |

### Facts that drive the comparison

**Godot web export**
- Godot 4 on the web runs only the Compatibility renderer on WebGL 2.0; Forward+ and Mobile renderers are not available on the web; no WebGPU backend. [VERIFIED via excerpts of the 4.7 and stable docs]
- Single-threaded web export is the default and preferred mode since 4.3-4.5; it removed the earlier Apple-device blockers (no cross-origin isolation needed). [VERIFIED via excerpts]
- The 4.7 docs still say Safari has several WebGL 2.0 issues that other browsers do not have and recommend a Chromium-based browser or Firefox. [VERIFIED via excerpt]
- C# projects cannot be exported to the web in stable Godot 4 (stated in the 4.5 docs; a .NET web prototype exists; maintainers gave no timeline). Whether the 4.8 docs changed this was not confirmed. [VERIFIED up to 4.5; 4.8 UNVERIFIED]
- 4.8 reportedly adds decals to the Compatibility renderer and HTTPS serving of web builds. [SECONDARY]
- A Godot web build ships the whole engine as WebAssembly, so the first download is large (tens of megabytes). [UNVERIFIED size]

**Godot native macOS**
- macOS runs only signed and notarized apps by default. Godot exports are ad-hoc signed, not notarized, unless an Apple Developer Program identity is configured. [VERIFIED via excerpts of "Running Godot apps on macOS"]
- Since macOS Sequoia the Control-click override is gone. The player must try to open the app, then go to System Settings > Privacy & Security > "Open Anyway", and enter an administrator password. The app is then remembered as an exception. [VERIFIED, Apple developer news and Apple support]
- A rebuilt app delivered as a new download is a new quarantined file; whether the exception carries over to each update is [UNVERIFIED]. Removing the quarantine attribute by Terminal (`xattr -dr com.apple.quarantine`) or copying the app by a route that does not set the attribute avoids the prompt [UNVERIFIED on current macOS]. Notarization needs a paid Apple Developer Program membership [UNVERIFIED price].
- `--headless` disables all rendering (dummy rendering server), so screenshots need a real window or a virtual display. [VERIFIED via excerpt of RenderingServer docs]

**Browsers on macOS**
- WebGL2 is available in Safari and Chrome on all current macOS versions. [UNVERIFIED, long-standing]
- WebGPU is on by default in Safari 26, but only on macOS Tahoe 26 and later; `navigator.gpu` is not usable on older macOS in Safari. Chrome and Edge ship WebGPU on macOS independent of the OS version; Firefox 145 enabled it on macOS Tahoe 26 for Apple Silicon. [VERIFIED, gpuweb implementation status, web.dev, WebKit bug 299237]
- Babylon.js 9 runs on both WebGL2 and WebGPU from one code base (9.0's new clustered lighting is stated to work on both). [VERIFIED, 9.0 announcement]
- Three.js `WebGPURenderer` is the direction of the project and is improved every release; one 2026 forum report measured it about 2x slower on CPU than `WebGLRenderer` for many-mesh scenes in r183. That is a single user benchmark. [SECONDARY]
- PlayCanvas 2.x has WebGPU with automatic WebGL2 fallback. [SECONDARY]

### Criteria matrix

Scale: ++ strong, + good, o acceptable, - weak, -- blocking or close to it. Scores are this advisor's judgment from the facts above.

| Criterion | Godot native (GDScript) | Godot web export | Babylon.js | Three.js | PlayCanvas |
|---|---|---|---|---|---|
| Hundreds of animated walkers | ++ native CPU/GPU; skeletal meshes are affordable; MultiMesh for crowds needs a custom vertex-animation shader | o single-threaded WebAssembly; same custom shader needed | ++ thin instances plus built-in baked vertex animation (`VertexAnimationBaker`, `BakedVertexAnimationManager`) | + `InstancedMesh`/`BatchedMesh`; vertex-animation shader is do-it-yourself | + hardware instancing; vertex animation do-it-yourself [UNVERIFIED] |
| ~1,000+ buildings | ++ MultiMesh | + | ++ thin instances, one draw call per building type | ++ | + |
| Water and flood rendering | ++ shader language, depth textures | o Compatibility renderer limits | + water material in the materials library, Node Material editor, custom shaders | + all custom | + |
| UI toolkit for many panels | ++ Control nodes, themes, containers: one of Godot's best parts | ++ same | ++ if the UI is HTML/CSS over the canvas (browser layout engine); o if Babylon GUI is used | ++ with HTML/CSS; nothing built in | ++ with HTML/CSS |
| Cyrillic text | + bundle a font with Cyrillic glyphs | + | ++ browser text shaping, any WOFF2 font | ++ | ++ |
| Save system | ++ real files in `user://` | - browser storage through the engine's virtual file system | o IndexedDB (needs protection, see saves) | o | o |
| Fit to developer skills (TypeScript) | - new language (GDScript) or C# | - GDScript only | ++ engine and game in TypeScript | + | + |
| AI agent, headless workflow | + text scene files (`.tscn`, `.tres`), CLI export, test add-ons (GUT, gdUnit4 [UNVERIFIED this session]); screenshots need a display; scene files reference node paths and resource IDs that an agent can break | o plus a browser step | ++ everything is code in one language; unit tests in Node; screenshots from headless Chromium with Playwright [UNVERIFIED for WebGL in the agent's sandbox: spike]; `NullEngine` for GPU-less runs [UNVERIFIED: spike] | ++ same; largest body of public examples; frequent breaking API changes between releases | o editor-centric workflow lives in a hosted service; engine-only use is possible but less documented |
| Safari / WebGL2 / WebGPU on macOS | n/a (Metal/Vulkan via MoltenVK natively [UNVERIFIED]) | - docs warn about Safari; WebGL2 only | + WebGL2 everywhere, WebGPU where present | + WebGL2 mature; WebGPU maturing | + |
| Distribution friction on the Mac | - Gatekeeper prompt with admin password; each update is a new file to hand over | ++ URL | ++ URL, installable, offline | ++ | ++ |
| Update friction | - manual | ++ | ++ reload | ++ | ++ |
| First-load size | n/a | - whole engine as WebAssembly | + tree-shaken modules | ++ smallest | + |
| Maturity and maintenance | ++ | + | ++ Microsoft-backed, frequent releases, strong backward-compatibility habit [UNVERIFIED policy] | ++ | + smaller community |
| Scene/level editor for humans | ++ | ++ | o Inspector and web editor tools, not a game editor | - none | + hosted editor |

### Reading the matrix

1. **Rendering load is not the deciding factor.** A fixed-angle orthographic view over about 1,000 buildings and a few hundred walkers is modest for any candidate if buildings are instanced per type and walkers do not each run a CPU skeleton. All four can do it on an Apple Silicon laptop [UNVERIFIED until spike S1].
2. **Godot web export is the weakest option for this player.** It combines Godot's unfamiliar language with the web's limits, adds a documented Safari warning, and blocks C#. If Godot is chosen, it should be native only.
3. **Godot native versus a TypeScript web engine is a real choice.** Godot wins on editor, UI nodes, native speed and file saves. The web wins on developer skill match, agent workflow, delivery and updates. The project's stated risks are finishability (P5), the developer's lack of game-development background, and "almost no setup" for the player (G1); all three point to the web.
4. **Among web engines, Babylon.js fits best.** It is written in TypeScript, includes the specific pieces this game needs (thin instances, baked vertex animation, glTF loader, orthographic arc camera, picking, water material, shader tooling, audio), and changes its API conservatively, which matters when an AI agent writes code from training knowledge. Three.js is the fallback: larger community, but more to build and more API churn. PlayCanvas is rejected because its strength is a hosted editor that an agent cannot drive from files.

### Recommendation: Babylon.js 9.x. Runner-up: Godot 4.8 native with GDScript

**When to switch to the runner-up** (decide at the end of the first spike round, not later):
- Spike S1 misses 30 fps on the player's Mac in both Chrome and Safari after the planned optimisations.
- Save persistence in the installed web app proves unreliable on the Mac (spike S3).
- The developer finds that he wants a visual scene editor more than a code-only workflow.

Because the simulation core is engine-independent TypeScript, a switch to Godot would mean rewriting rendering, UI and input, plus either porting the core to GDScript or running it through a TypeScript binding for Godot (GodotJS exists and describes itself as usable but still under testing; not evaluated further [SECONDARY]).

**Rejected early**: Unity (heavy editor, binary-leaning project files, large web builds, licence history; poor agent fit [UNVERIFIED]); Bevy (Rust, no editor, young web story); raw WebGPU/WebGL (too much to build); 2D engines (contradict the "real 3D" decision).

---

## 2. Delivery target

**Recommendation: web as primary, delivered as an installable offline web app (PWA). Native macOS is a deferred fallback, not a parallel target.**

| Option | For | Against |
|---|---|---|
| **Web (PWA) — primary** | Matches the original request ("for the browser"). A link, then one click on a Dock icon: meets G1 "under 1 minute, zero help". Updates arrive by themselves, which suits a milestone-by-milestone project with the player testing each release. No Gatekeeper. The agent tests the same thing the player runs. | Saves live in browser storage (must be protected). Performance ceiling below native. The URL is reachable by anyone who has it. |
| Native macOS (Godot) | File saves, native performance, no browser. | Gatekeeper prompt and admin password on first run, manual hand-over of every update, new language for the developer. |
| Both from day one | — | Doubles testing for one player. Rejected. |
| **Fallback**: wrap the same web build in a desktop shell (Tauri or Electron) | Real files for saves; no engine rewrite. | Gatekeeper returns. Tauri on macOS uses the system WKWebView: WebGL2 reported working (one anecdote), WebGPU only where the system enables it, frame cap behaviour differs by macOS version [SECONDARY]. Use only if S3 fails. |

**Browser on the player's Mac.** Support both; designate one at first setup:
- **Chrome (or another Chromium browser), installed as an app — recommended default.** Reasons: it is the same engine the agent's automated screenshots use; WebGPU does not depend on the macOS version; it offers the File System Access API for writing save backups to a real folder [UNVERIFIED current behaviour]; installed apps are favoured for persistent storage [UNVERIFIED].
- **Safari with "Add to Dock" — supported second.** WebGL2 path only unless the Mac runs macOS Tahoe 26 or later. Safari's storage rules are the main risk (next section).

**Hosting**: static files on a free static host (see "Infrastructure & Deploy"). No backend.

---

## Technology Stack

### Frontend (engine/renderer + UI): TypeScript + Babylon.js + HTML/CSS UI with Preact

**Version**: Babylon.js 9.x (pin the exact latest 9.x at project start; 9.29.0 was the newest seen). TypeScript current stable, `strict` on [version UNVERIFIED]. Preact 10.x with signals [version UNVERIFIED].

**Rationale tied to constraints**
- *Developer skill (Iron Law 6)*: TypeScript is the one language the developer named. Engine, game, tools and tests share it.
- *Agent workflow*: no binary project files; everything reviewable as diffs; fast unit tests; screenshots by script.
- *G1*: WebGL2 baseline runs in Safari and Chrome on any supported macOS; WebGPU is an opt-in switch later, never a requirement.
- *Hundreds of walkers, 1,000+ buildings*: thin instances per building type; walkers as baked vertex animation on thin instances (section 4).
- *Camera*: `ArcRotateCamera` in orthographic mode with locked tilt, zoom by orthographic size, rotation in 90-degree steps [UNVERIFIED API details; standard usage].
- *Water/flood*: terrain mesh from the heightmap; a water surface whose level follows the simulation's flood value; per-cell wetness and fertility sent to the terrain shader as a small data texture so the floodplain darkens and greens as the water recedes. Start with a simple custom shader; the library water material is optional polish.
- *UI (many panels, G8)*: HTML/CSS over the canvas. The browser gives layout, scrolling, focus, text shaping and Cyrillic for free, and AI agents are at their strongest in HTML/CSS/TypeScript. Preact keeps React-style components at a few kilobytes; signals let HUD counters update without re-rendering panels.
- *Russian text*: typed message catalogues (`ru.json`, later `en.json`), built-in `Intl.PluralRules` for Russian plural forms, a lint rule that forbids string literals in UI and simulation code. One bundled WOFF2 font family with Cyrillic glyphs under the SIL Open Font License, recorded in the origin log.

**Alternatives considered**
- *Godot 4.8 native, GDScript* — runner-up; rejected for delivery friction, skill mismatch and weaker agent loop (section 1).
- *Three.js r186* — rejected as primary: instanced vertex animation, glTF pipeline pieces, camera and picking helpers are do-it-yourself, and release-to-release API changes make agent-written code go stale faster. Second choice among web engines.
- *PlayCanvas 2.x* — rejected: editor-centric and hosted.
- *UI in Babylon GUI (canvas-drawn)* — rejected: weaker text and layout than the DOM for a panel-heavy game; kept only for in-world labels if needed.
- *React* — acceptable; Preact chosen for size and signals. *No framework* — rejected: dozens of panels need components.

**Key libraries**: `@babylonjs/core`, `@babylonjs/loaders` (glTF), `@babylonjs/materials` (optional), `preact`, `@preact/signals`. Build and test: Vite, Vitest, Playwright, ESLint [versions UNVERIFIED; pin at start].

### Backend: none

**Rationale**: single player, no accounts, no multiplayer, no cloud saves, no analytics (NG2, NG3), zero server budget. Everything runs in the browser. A static host serves files and nothing else.
**Alternative considered**: a small sync service for cloud saves. Rejected: adds cost, upkeep and a login for one player; file export/import covers moving a save between machines.

### Database (save-game storage): IndexedDB, versioned save documents, export/import files

**Design at stack level**
- **Store**: IndexedDB, one record per save slot plus a small index record. Payload is a versioned document: envelope (`format`, `saveVersion`, `gameVersion`, `mapId`, `seed`, `tick`, timestamps) plus the simulation state; grid layers as typed arrays; compressed with the built-in `CompressionStream` [UNVERIFIED availability in the installed Safari version].
- **Cross-release loading (G6b)**: every release with a format change adds one migration step `vN -> vN+1`. A fixture save from every released version stays in the repository and is loaded in automated tests.
- **Loss protection (G6c)**:
  1. Call `navigator.storage.persist()` at first run. WebKit states it grants this by heuristics such as being opened as a Home Screen web app [VERIFIED, WebKit "Updates to Storage Policy"]. One bug report says Safari 17 always answered `false` [VERIFIED report, resolution unknown].
  2. Rotating autosaves (for example 3 slots) and a save on tab hide/close.
  3. "Export save" and "Import save" as ordinary files, always available.
  4. In Chromium, an optional "backup folder" using the File System Access API, so each autosave is also written as a real file [UNVERIFIED: spike S3].
- **Known risk**: Safari deletes script-writable storage (IndexedDB, localStorage, service worker caches) for a site after seven days of Safari use without interaction with that site [VERIFIED, WebKit bug 209501 and contemporary coverage]. Reports say web apps added to the Home Screen/Dock keep their own usage counter and are not part of Safari's [SECONDARY, 2020]. Whether a Dock web app on current macOS is fully exempt was **not confirmed**. This is why Chrome-installed is the recommended default and why export/backup is mandatory.

**Alternatives considered**: `localStorage` (rejected: about 5 MB, synchronous, strings only [UNVERIFIED limit]); Origin Private File System (viable; same eviction rules, fewer debugging tools; runner-up); files on disk through a native shell (the fallback in section 2); a server database (rejected with the backend).

### Infrastructure & Deploy (how the player gets and updates the game)

- **Get**: the developer opens the URL on the Mac once, installs it as an app (Chrome "Install", or Safari "Add to Dock"), and confirms persistent storage. After that the player clicks a Dock icon.
- **Offline**: a service worker precaches the build (`vite-plugin-pwa`/Workbox [UNVERIFIED versions]).
- **Update**: a new deploy is picked up in the background; the game shows "new version ready" and reloads only at a safe point after saving. Never reload mid-session without asking.
- **Host**: any free static host. Default **GitHub Pages** from a GitHub Actions workflow if the repository is public; **Cloudflare Pages** if the developer wants a private repository [plan limits UNVERIFIED]. The URL is unlisted, not secret.
- **CI (one workflow)**: type-check, lint, unit tests, save-fixture tests, origin-log check, build, deploy.
- **Alternative considered**: handing over a native `.app` (rejected as primary: Gatekeeper and manual updates); running from a local folder (rejected: service workers and storage need an HTTPS origin [UNVERIFIED]).

### Additional services
- Cache, queue, search, auth: none. No use case.

---

## 3. Simulation architecture (stack-level hint)

**Yes: the simulation core should be engine-independent and deterministic.**

- A plain TypeScript package with no imports from Babylon.js, the DOM or Preact. It owns the grid, buildings, walkers, goods, flood cycle, housing levels, and later trade, religion, monuments and mission goals.
- Interface: `commands in -> step(fixed tick) -> state + events out`. Rendering and UI read state and send commands; they never change state directly.
- Deterministic: fixed tick, one seeded random generator inside the state, stable iteration order, integer or fixed-step quantities for money, goods and timers. Avoid `Math.sin`-class functions in the core, whose last-bit results may differ between JavaScript engines [UNVERIFIED]; use tables or integers.
- Why it pays for this project:
  - **G2/G6 tests without a GPU**: "same seed + same commands = same state hash", save -> load -> continue equals uninterrupted run, the 10+ behaviour checklist as scripted scenarios, all in Node in seconds.
  - **The agent can verify its own work** before any pixel is drawn.
  - **Map validation** can run a scripted settler on a generated map (section 5).
  - **Engine insurance**: the runner-up switch keeps the most valuable code.
- Optional later: run the core in a Web Worker if a tick ever exceeds the frame budget. Not needed at about 1,000 residents [UNVERIFIED until measured].

The detailed pattern (entity storage, pathfinding, tick rate, interpolation) belongs to the patterns phase.

---

## 4. 3D asset pipeline

### User-stated AI models (recorded verbatim, not verified)

The user said art will be generated with **"OpenAI astra 6.3"** or **"Opus 5.6"**. Neither name's capabilities were verified in this session. "Opus 5.6" matches the name of an Anthropic Claude model; Claude models are, to this advisor's knowledge, text-and-code models that can read images and do not output images, meshes or audio [UNVERIFIED]. Nothing is assumed about "OpenAI astra 6.3".

The pipeline therefore names **capabilities per step**, not models:

| Step | Capability needed | Required? |
|---|---|---|
| Style guide, building recipes, generator code, Blender scripts, lint | **text/code** | yes |
| Review of rendered contact sheets against the style guide | **image understanding** (or the developer's eyes) | helpful |
| Concept sheets, UI icons and panels, portraits, tiling textures | **image generation** | yes for UI art; optional for 3D |
| Hero props from a prompt or picture | **3D mesh generation** | no (optional path c) |
| Music, ambience, sound effects | **audio generation** | no (CC0 and procedural cover it) |

If either named model lacks image generation, UI art falls back to code-drawn SVG icons (text/code capability only). The game stays buildable with a text/code model alone.

### Options

| Option | Strengths | Weaknesses | Role |
|---|---|---|---|
| (a) Procedural/modular low-poly generated by code | Style-consistent by construction; variants, housing levels and monument build stages are parameters; tiny files; text diffs; needs only text/code capability; origin is the script itself | Looks simple; organic shapes are hard; the kit must be written first | **Primary for buildings, terrain, props, monuments** |
| (b) AI image models | Fast concepts; UI icons and panels; tiling textures | Not 3D; style drifts between runs; text in images unreliable | **Primary for UI art and concepts; optional textures** |
| (c) AI text-to-3D / image-to-3D services | A mesh from a prompt | Inconsistent style and scale, dense irregular topology, baked lighting in textures, no dependable rig; licences vary by service and tier: free tiers reported as attribution-required or non-commercial, and one open-weights licence excludes the EU, UK and South Korea [SECONDARY, mostly one vendor's blog] | **Optional, experimental**: one-off statues or ornaments, only after decimation and palette remap; never on the critical path |
| (d) Permissive packs (CC0: Kenney, Quaternius, KayKit) | Free, legal, game-ready, glTF; rigged and animated characters exist [SECONDARY; confirm on the authors' own pages] | Not this game's style or setting; G5 forbids placeholders in a release | **Base for walker skeleton and animation clips; placeholders during development only** |
| (e) Blender driven by Python scripts (`blender --background --python`) | Real modelling operations, rigging, animation baking, official glTF export, preview renders; the agent can run it [UNVERIFIED in the agent's sandbox] | Second language; scripting API shifts between Blender versions; slower loop | **Walkers (rig, clips, export); fallback for shapes the code kit cannot express** |

### Recommendation

**Buildings, terrain, props, monuments: (a) a TypeScript kit of parts.**
- A building is a *recipe*: a small data file listing parts (wall block, flat roof, parapet, column, awning, stair, door, storage jars, palm, and so on), dimensions in grid units, palette slots and a seed. The generator turns recipes into meshes.
- River-valley architecture (mud-brick blocks, flat roofs, columns, pylons, obelisks, stepped and pyramidal monuments) is box-and-prism friendly, which is why this route is realistic here.
- Housing evolution levels are recipe variants. Monument stages are the same recipe with a "progress" parameter. No extra modelling.
- Output: baked to `.glb` at build time (cacheable, inspectable in any viewer, lintable), then loaded and thin-instanced. Writing `.glb` from Node (for example with glTF-Transform, or Babylon's serializer under `NullEngine`) needs a short spike [UNVERIFIED].
- One shared material and one small palette texture (or vertex colours) for almost everything. This is both the style rule and the batching rule.

**Concepts, UI, textures: (b) AI image generation**, with a fixed style preamble and reference sheet; generated textures are quantised to the game palette by script.

**Fallback (already inside the plan)**: if image generation is unavailable or off-style, the game ships with (a) plus code-drawn SVG UI art. If the kit cannot express a needed shape, use (e). Option (c) is never required.

### Animated walkers

| Approach | Cost at a few hundred walkers | Verdict |
|---|---|---|
| Individual skinned meshes, one skeleton instance each | CPU bone evaluation and one draw call or more per walker; workable natively, risky in a browser | Development only |
| **Shared skeleton, clips baked to a vertex-animation texture (VAT), drawn as thin instances** | One draw call per walker mesh; animation runs in the vertex shader; per-instance clip and time offset | **Recommended**. Babylon.js has built-in baking and playback; forum reports show set-up pitfalls with thin instances (exact instance-buffer name) [VERIFIED docs/API existence; pitfalls from forum] |
| Rigid-part figures (head, torso, limbs as separate boxes) animated by code, no skin | Cheapest; needs no rig, no Blender, no external asset | **Fallback**; readable at isometric zoom |

**Source of the walker**
- One low-poly humanoid mesh, one shared skeleton, about six clips (idle, walk, carry, work, plus two spare).
- Variety by palette slots (clothing, skin, hair) and attachable props (basket, jar, tool, staff) per walker role, not by separate models.
- **Rig and clips**: start from a CC0 base character and animation library (for example Quaternius "Universal Base Characters" and "Universal Animation Library", listed as CC0 with glTF [SECONDARY]), restyle or replace the mesh to the style guide in a Blender script, bake clips to the VAT. Rigging and animating from nothing is the part AI and code generation do worst, so a CC0 base is the pragmatic choice; it is not content from a commercial game and it is logged.
- If the user wants no third-party base at all, use the rigid-part fallback (question Q3).

### Style consistency

1. A written **style guide** before mass production: grid unit and wall heights, allowed part list, polygon budget per footprint size, a fixed palette (for example 32-48 colours), shading model (flat or soft toon, one sun, one ambient), no baked lighting, silhouette rules.
2. **One kit, one material, one palette**: an off-style object is hard to produce by accident.
3. **Asset lint** in CI for every `.glb`: triangle count, bounds fit the declared footprint, origin at the tile corner, only approved materials, colours inside the palette.
4. **Contact sheet**: a script renders every asset from the game camera under the game light onto one image per category; the developer (or an image-understanding model) reviews it against the guide. The same script is the G5 art-review checklist.
5. For image generation: fixed prompt preamble, fixed reference images, palette quantisation, and a recorded prompt and seed per kept image.

### Interchange and licence tracking

- **glTF 2.0 binary (`.glb`)** is the only runtime mesh format. Blender, the CC0 packs and Babylon.js all read or write it. Source files (recipes, Blender scripts) live in the repository; `.glb` files are build outputs.
- **Origin log (G7)**: one machine-readable record per shipped asset, text catalogue and audio file:
  `id, path, kind, method (code | blender-script | ai-image | ai-3d | ai-audio | cc0 | font), tool and model name as stated by the user or vendor, version/date, prompt or script path with commit, seed, source URL, licence name, date the licence was read, human edits, reviewer, originality check date`.
  CI fails if a file in the release bundle has no record or a record has a licence outside the allowed list (own work, CC0, OFL for fonts, and AI output under terms that were read and recorded).

---

## 5. Maps

### Data format
- A map is a versioned document: metadata (id, name key, size, seed, generator version, entry/exit points, river path) plus per-cell layers as typed arrays: `height`, `terrain` (land, floodplain, water, rock, dune, ...), `fertility`, `resource` (clay, reeds, stone, ore, game, ...), and optional `decor`. Typical size 96x96 to 160x160 cells.
- Stored as JSON metadata with compact binary layers; the same serialisation code as saves. A mission file references a map and adds goals, allowed buildings, starting funds and scripted events.
- Flood levels are **not** stored: the simulation derives the flooded cells each season from `height` relative to the river and the year's flood strength.

### Procedural generation versus hand-authoring

| Approach | For | Against |
|---|---|---|
| Fully hand-authored | Total control of difficulty and pacing | Needs an editor and many hours; the developer is not a level designer |
| Fully procedural at run time | Endless maps | Campaign difficulty cannot be tuned; a bad seed can be unwinnable; harder to keep saves reproducible |
| **Generate, validate, curate, freeze** | The generator does the bulk; missions stay fixed and tunable; maps are files in the repository; the agent can produce and check candidates in bulk | The generator and validator must be written |

**Generator outline (stack-level)**: seeded noise for the height field -> carve a river along a meandering spline from one edge to another -> derive the floodplain from height above river level within a distance band -> terrain classes -> resources by constrained scatter (Poisson-disc style, with per-mission quotas and distance rules) -> entry and exit points.

**Validation that a map is playable** (all headless, in the simulation package):
- Static checks: connected buildable land above a minimum area; floodplain cell count in range; every required resource present and reachable by land from the entry point; river continuous; room for the mission's monument footprint.
- Dynamic check: a scripted "settler" plays a fixed opening for a few simulated years and must reach a food surplus. Maps that fail are discarded.

### Editor: in-game developer mode, not an external tool
- **Recommended**: a small developer-only editing mode inside the game (behind a flag): paint height, terrain, fertility, resources; move the river control points; re-run validation; save the map file. The renderer, camera and picking already exist, and the developer sees the real result, including the flood preview.
- **External tool (Tiled or similar)**: rejected. It is 2D, has no height or flood preview, and adds a format conversion step.
- **No editor, generator parameters only**: acceptable for the first release (one map); the editor mode arrives with the campaign milestone.
- Not shipped as a player feature (NG8).

### Recommendation for the mission campaign
**Frozen, curated maps produced by the seeded generator, touched up in the developer-only editing mode, one per mission**, with mission rules in data files. A "random map" free-play mode is a cheap optional extra later because the generator and validator already exist.

---

## 6. Audio

| Source | Use | Licence caveats |
|---|---|---|
| **CC0 libraries** (Kenney audio packs, Freesound filtered to CC0, OpenGameArt CC0) | **Primary for sound effects and ambience** (construction, water, market, animals, UI) | Check the licence per file, not per site: Freesound and OpenGameArt also host attribution and non-commercial files. Some "free" libraries use their own licence, not CC0. Log each file. |
| **Procedural (Web Audio)** | UI clicks, notifications, simple ambience layers (wind, water noise) | Own work; no licence issue. Procedural *music* is possible but quality is a risk. |
| **AI music generation** | **Primary for music** (a small set of calm looping tracks per season or mood), because it gives the game its own music (G7) | Terms differ by service and tier and have changed during 2026. One service's help page says free-plan output stays owned by the service and may be used non-commercially; paid plans grant commercial rights, and later upgrading does not cover earlier free-plan tracks [VERIFIED for that one page; other claims SECONDARY]. Label litigation is reported as ongoing [SECONDARY]. For a non-commercial hobby game this is workable, but record service, plan, date and terms per track, and avoid prompts that name real artists or existing game soundtracks. |
| CC0 music | **Fallback for music** | Same per-file check. |

**Capability note**: music and sound need an **audio generation** capability. Nothing verified says either user-named model has it, so the plan does not depend on it.

**Technical notes**: use the audio support in Babylon.js or plain Web Audio (choose in the patterns phase; no extra library by default). Browsers start audio only after a user gesture, so start music from the "Play" click. Ship a format both Safari and Chrome decode (AAC in `.m4a` or MP3 is the safe choice; Ogg/Opus support in Safari is [UNVERIFIED]). Music arrives in a later milestone per the scope; the first release needs only a handful of effects.

---

## Stack Compatibility Matrix

| Component | Integrates With | Integration Quality |
|---|---|---|
| Babylon.js 9 | TypeScript, Vite | proven |
| Babylon.js thin instances | Baked vertex animation | good (documented; known set-up pitfalls; spike S1) |
| Babylon.js | glTF 2.0 from Blender and CC0 packs | proven |
| Preact DOM UI | Babylon.js canvas (overlay) | proven pattern; pointer-event routing between UI and canvas needs care |
| Simulation core (plain TypeScript) | Vitest in Node | proven |
| Simulation core | Babylon.js view layer | good (by design: one-way state read, command queue) |
| IndexedDB saves | Installed web app in Chrome | good [persistence heuristics UNVERIFIED] |
| IndexedDB saves | Safari / Dock web app | experimental until spike S3 |
| Service worker (PWA) | Static host over HTTPS | proven |
| Playwright screenshots | WebGL2 in headless Chromium | experimental until spike S4 (software rendering in the agent's sandbox) |
| Code kit -> `.glb` at build time | Node | experimental until spike S2 |
| Blender headless scripts | Agent sandbox | experimental until spike S2 |

## Trade-offs Accepted

| Trade-off | What We Gain | What We Give Up |
|---|---|---|
| Web engine instead of Godot | Developer's own language, best agent loop, URL delivery, automatic updates | Visual scene editor, Godot's UI nodes, native performance headroom, file-based saves |
| WebGL2 baseline, WebGPU optional | Runs in Safari and Chrome on any supported macOS | Newer GPU features; some future engine features target WebGPU first |
| HTML/CSS UI | Best layout and text, Cyrillic for free, fastest to build | UI is not drawn in the 3D scene; careful input routing; a second rendering layer |
| Browser storage for saves | No install, no native shell | Must build persistence protection, export and backup; a residual Safari risk |
| Code-generated art kit | Consistency, speed per building, no modelling skill, tiny files | A deliberately simple look; up-front work on the kit and style guide |
| CC0 base for walker rig and clips | Removes the hardest art task | Walkers are not 100% self-made; must be restyled to pass G5 |
| Frozen generated maps | Tunable campaign, reproducible missions | No endless variety in the campaign |
| Engine-independent deterministic core | Headless tests, replayable bugs, engine insurance | Discipline: no engine types in the core; a little boilerplate at the boundary |

## Complexity Budget

**Core runtime technologies (3)**: TypeScript, Babylon.js, Preact (HTML/CSS UI).
**Tooling**: Vite, Vitest, Playwright, ESLint, one CI workflow, a static host, PWA plugin.
**Asset tooling**: Blender (walkers and exceptions only), an image-generation model (UI art and concepts), a `.glb` writer.
**Team learning required**: Babylon.js scene, instancing and shader basics; baked vertex animation; game-loop and fixed-tick simulation patterns; IndexedDB and service-worker behaviour; minimal Blender scripting. TypeScript, web tooling and HTML/CSS are assumed known.
**Estimated ramp-up**: about 2-4 spare-time weeks to finish the four spikes below with the agent doing most of the typing [estimate, not measured].

**Spikes before committing (hand to the planning phase)**
- **S1 Render budget**: 1,000 instanced buildings, 300 VAT walkers, terrain, water, on a mid-range Apple Silicon laptop, in Chrome and Safari. Pass: 30 fps or better at the display's default scaling, with a render-scale cap if needed.
- **S2 Art routine**: style guide draft, 3 buildings from recipes, 1 walker with 2 clips, the river flooding and receding, lint and contact sheet. Pass: under 1 hour of attention for the third building.
- **S3 Save persistence**: installed app on a Mac in Chrome and in Safari; `persist()` result; survive browser restart, reboot and a new deploy; export/import; folder backup in Chrome.
- **S4 Agent loop**: headless unit tests, a headless screenshot of the 3D scene, and a build, all run by the agent without a human.

## Risk Assessment

| Risk | Probability | Impact | Mitigation |
|---|---|---|---|
| Browser storage cleared; a city is lost (G6) | M (Safari), L (Chrome installed) | H | `persist()`, rotating autosaves, export/import, Chromium folder backup, Chrome as default, spike S3; native shell fallback |
| 30 fps not reached on the target Mac | L-M (model unknown) | H | Spike S1 early on that machine; instancing and VAT from the start; render-scale cap; static shadows or none; Godot native as runner-up |
| Art looks like a patchwork or too plain (G5, G3) | M | H | Style guide first; one kit and palette; contact-sheet review; show the S2 sample to the owner before mass production |
| User-named AI models cannot do image, mesh or audio | M (unverified) | M | Pipeline needs only text/code as a hard requirement; SVG UI art, CC0 audio and procedural audio as fallbacks |
| Baked vertex animation with thin instances is fiddly | M | M | Spike S1; fallback to rigid-part walkers animated in code |
| Agent writes outdated engine API calls | M | L-M | Pin the Babylon.js version; type-check catches most; keep a short "engine API notes" file for the agent |
| Headless WebGL screenshots do not work in the agent's sandbox | M | M | Spike S4; otherwise screenshots run on the developer's Mac by one command |
| The developer wants an editor after all | L-M | M | Decide after spikes; the simulation core survives a move to Godot |
| Licence of a generated or downloaded asset turns out unsuitable | L-M | M | Origin log with terms and date; CI allow-list; prefer own code and CC0 |
| Safari-only rendering or audio bugs | M | L-M | Chrome as default; Safari smoke test per release |
| Public URL found by others | L | L | Unlisted; nothing sensitive; no server cost that scales with visitors on a free static tier [UNVERIFIED limits] |
| The user expected Godot | M | M | Raised as question Q1 below with the trade-off; runner-up is fully specified |

## Open Questions for the User (non-blocking; defaults in bold)

- **Q1. Engine and delivery.** A) **TypeScript + Babylon.js, played from a link as an installed web app** B) Godot 4.8 native macOS app in GDScript (editor and file saves, but a Gatekeeper approval step and manual updates) C) Decide after the four spikes D) Web first, wrap in a native shell later if saves prove unreliable
- **Q2. The target Mac and browser.** Model/year and macOS version? A) **Chrome is acceptable as "the game's app"** B) Safari only C) Unknown
- **Q3. Walker base.** A) **Start from a CC0 rig and animation set, restyled** B) No third-party base; simple rigid-part figures animated by code
- **Q4. Repository.** A) **Public repository, GitHub Pages** B) Private repository, Cloudflare Pages
- **Q5. AI tools.** What can "OpenAI astra 6.3" and "Opus 5.6" each produce: images, 3D meshes, audio? (The plan works with text/code only, but UI art and music routes depend on the answer.)

## Sources

Godot
- Godot docs, Exporting for the Web (4.7 / stable): https://docs.godotengine.org/en/4.7/tutorials/export/exporting_for_web.html , https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html (excerpts only; host not directly reachable)
- Godot docs 4.5, same page (C# web statement; single-threaded default): https://docs.godotengine.org/en/4.5/tutorials/export/exporting_for_web.html
- Godot web export progress report (4.3): https://godotengine.org/article/progress-report-web-export-in-4-3/
- Godot .NET web prototype: https://godotengine.org/article/live-from-godotcon-boston-web-dotnet-prototype/ ; forum status thread: https://forum.godotengine.org/t/is-there-an-update-on-exporting-c-projects-to-web/128821
- Godot docs, Running Godot apps on macOS: https://docs.godotengine.org/en/stable/tutorials/export/running_on_macos.html
- Godot docs, RenderingServer (headless disables rendering): https://docs.godotengine.org/en/4.3/classes/class_renderingserver.html
- Godot 4.8 release coverage: https://www.gamingonlinux.com/2026/12/godot-4-8-is-out-with-built-in-3d-trails-and-texture-streaming-to-save-vram/ ; https://phoronix.com/news/Godot-4.8-Released ; release candidate: https://godotengine.org/article/release-candidate-godot-4-8-rc-3
- GodotJS: https://github.com/godotjs/GodotJS

macOS and browsers
- Apple, Updates to runtime protection in macOS Sequoia: https://developer.apple.com/news/?id=saqachfa
- Apple, Open a Mac app from an unknown developer: https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/mac
- WebGPU implementation status: https://github.com/gpuweb/gpuweb/wiki/Implementation-Status
- web.dev, WebGPU is now supported in major browsers: https://web.dev/blog/webgpu-supported-major-browsers
- WebKit bug 299237 (WebGPU needs macOS Tahoe): https://bugs.webkit.org/show_bug.cgi?id=299237
- WebKit, Updates to Storage Policy: https://webkit.org/?p=14403
- WebKit bug 209501 (seven-day cap): https://bugs.webkit.org/show_bug.cgi?id=209501 ; coverage: https://www.theregister.com/2020/03/26/apple_relax_were_not_totally/
- WebKit bug 266559 (`persist()` returning false in Safari 17): https://bugs.webkit.org/show_bug.cgi?id=266559
- MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- Tauri webview versions: https://v2.tauri.app/reference/webview-versions/ ; WKWebView WebGPU thread: https://developer.apple.com/forums/thread/770862

Web engines
- Announcing Babylon.js 9.0: https://blogs.windows.com/windowsdeveloper/2026/03/26/announcing-babylon-js-9-0
- Babylon.js 9.29.0 note: https://gamedev.net/news/5796-babylonjs-9270-released/ (secondary listing)
- Babylon.js baked vertex animation API: https://app.unpkg.com/@babylonjs/core@9.18.0/files/BakedVertexAnimation/vertexAnimationBaker.d.ts ; forum threads: https://forum.babylonjs.com/t/merged-mesh-thin-instances-vat/58698 , https://forum.babylonjs.com/t/instance-skinned-geometry/63515
- Three.js releases: https://www.github.com/mrdoob/three.js/releases ; WebGPURenderer manual: https://threejs.org/manual/en/webgpurenderer.html ; r186 note: https://cgworld.jp/flashnews/01-202610-Threejs-r186.html
- PlayCanvas engine: https://playcanvas.com/products/engine ; announcements: https://forum.playcanvas.com/c/announcements/3

Assets and audio
- Quaternius Universal Base Characters: https://quaternius.com/packs/universalbasecharacters.html ; CC0 uploads: https://opengameart.org/content/all-cc0-uploader-quaternius
- Kenney packs on OpenGameArt (CC0): https://opengameart.org/content/blocky-characters , https://opengameart.org/content/animated-characters-1
- KayKit character animations: https://opengameart.org/content/kaykit-character-animations
- Tencent Hunyuan 3D 2.0 community licence: https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE
- AI 3D licence overviews (vendor blog, treat as biased): https://www.tripo3d.ai/blog/commercial-use-ai-3d-models
- Suno help, ownership by plan: https://help.suno.com/en/articles/2416769

## Not verified in this session (summary)

- Exact current versions of TypeScript, Vite, Vitest, Playwright, Preact, Blender; Babylon.js licence text and latest patch number.
- Godot 4.8 official release notes and whether its docs still exclude C# from web export.
- Whether a Safari "Add to Dock" web app on current macOS is exempt from the seven-day storage rule; behaviour of `persist()` in current Safari.
- File System Access API behaviour for installed Chrome apps on macOS.
- Headless WebGL screenshots and Blender in the coding agent's sandbox.
- Free-tier limits of GitHub Pages and Cloudflare Pages.
- Capabilities of the user-named models "OpenAI astra 6.3" and "Opus 5.6".
- Current licence pages of Kenney and Quaternius (only mirrors and one pack page were seen).
- Safari audio codec support beyond AAC/MP3.
