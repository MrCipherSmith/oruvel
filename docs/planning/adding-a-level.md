# What it takes to add a level

Sections 1 to 10 describe the code at `45b3e56` (26 December 2026), read from imports, code and history, not from the planning documents, before
anything was changed. **What has been built since is in section 11.** What was only read and not tried is listed in section 10. Paths of the game's source
are shortened: `game/` is `apps/game/src/`, `core/` is `packages/sim-core/src/`, `content/` is `packages/content/`.

## Summary

**Do we have a core with common mechanics? Yes.** The rules of the town are a package of their own that knows no mission
and no town by name. Houses, wells, fields, workshops, stores, services, taxes, walkers, fire, wear, sickness, goals, letters, the
yearly order, caravans and guests all read their numbers from data files. The lint rules keep picture and interface out of it.

**Is a new level simple to throw in? Not yet.** Its content is a folder of data, but the wiring around it was written for
exactly two missions. A third level made only of what exists touches about 27 files in seven places, 7 of them wiring code and
9 of them tests copied from mission 2. Two of the forgotten places fail silently, in the finished build only.

**Three different costs hide in the word "level":**

| | Today | After the plan |
|---|---|---|
| A level out of existing mechanics | about 27 files | about 10, nearly all in its own folder |
| A new building, good or walker of a known sort | 8 to 13 files, mostly data and art | 6 to 10, almost no code |
| A new mechanic (Keepers, monuments, trade routes) | 80 to 160 files | about the same: this is real work, not wiring |

**The third row decides the calendar.** Missions 3 to 6 each bring new mechanics. The core reports "no Keeper serves this
house" as unmet for every house above tier 4 (`core/systems/housing/housing.ts:147`), so nobody can live better than in mission 2
until Keepers are built. Making levels cheap will not make mission 3 quick; it will keep missions 4 to 8 from paying the
wiring again, and four people from editing the same lines.

**What stands in the way:** a few places where the interface knows callers, guide steps and towns by name. A third town's
caravan would introduce itself as the drover from Imrel, and mission 3 would be told to build mission 2's workshops in mission 2's order.

**What to do:** ten steps, five of them before the four drafts are joined, roughly three to five days of agent work for those
five and less in calendar time, since some run side by side. No rewrite, no scripting system, no change to the save format.

## 1. Verdicts

| Topic | Verdict | Evidence |
|---|---|---|
| Layers | good | no import cycles; the core imports only the content package; `eslint.config.js` enforces it, and forbids clocks, floats and unordered loops there |
| Layers above the core | works, with a gap | nothing forbids the interface importing the renderer or the saves; none does today. `apps/game` imports the asset kit without declaring it |
| Rules read from data | good | no mission id or town in rule code; the only content ids are three site sentences with a general fallback (`core/systems/build/build.ts:360`) |
| A mission as data | works but costs | the folder is complete; the choice of set, map, texts and models is by hand (section 3) |
| Callers, guide, Almanac pages | in the way | `game/guide/visitors.ts:26`, `game/guide/townSteps.ts:26`, `game/refbook/book.ts:821` |
| Loading saves | good | kinds are found by name, not number; 16 migrations with fixtures |
| Refreshing a mission's terms in a running town | in the way later | one command, event and text per term (section 5) |
| Interface parts | works but costs | shared material, no shared window (section 6) |
| Tools per level | good | the settler's checks find a level by its folder |
| Tests per level | works but costs | about 650 lines were written for mission 2, with its names in them |
| Large files | works; collides with several at work | section 4 |

**Layers as they are.** Asset kit, audio and content import nothing of ours. Core reads content; saves read both; map tools read asset
kit, content and saves; renderer and interface read content and core; the game reads all.

**Closed lists, extended by code on purpose:** 10 building roles, 5 categories of goods, 2 walker behaviours, 6 goal kinds, 5 kinds of
Council step, 5 of question, 5 gifts of guests, 6 conditions for knots. Everything inside these lists is data.

**Written with one mission in mind, though driven by data:** one yearly order per mission, one wave of families, one visit at a time. The
`town` document (`town-rules.json`) switches a town from mission 1's manner to mission 2's. Mission 3 inherits all of it, which is what we want.

## 2. The test: what must be touched

"Caught" says what happens when the place is forgotten. **Silent** means: found only by a person looking.

### (a) A new level out of existing mechanics: about 27 files, 7 places

| Place | Sort | If forgotten |
|---|---|---|
| `content/data/missions/<id>/mission.json`, `settler-plan.json` | data | settler budget run |
| `packages/map-tools/data/missions/<spec>.json` | data | no map |
| `content/text/ru.json`, `en.json` (shared by all missions) | data | a test, but only for sets it is told of |
| `assets/origin-log/*.jsonl`: map, data | data | partly by the asset checks |
| `map.json`, `layers.bin`, `apps/game/build/shippedModels.json` | generated | map: hash test. Models: see below |
| `content/src/mission3.ts`, export in `content/package.json` | code | compile error |
| `content/src/forMission.ts:18` | code | **wrong set**: any unknown id gets mission 1's data; the settler then throws |
| `game/campaign.ts:34` | code | silent: never offered |
| `game/mission3Files.ts`, `game/mission.ts:30` | code | any id but mission 2's gets mission 1's **map**; stops at run time on the map's hash |
| `apps/game/vite.config.ts:50, 319` | code | **silent**: the new data goes into everybody's first download |
| `tests/shipped-models.test.ts:21` | test | **silent**: the new models are not shipped and stand as plain boxes, only in the build |
| `tests/campaign.test.ts` (states that nothing follows mission 2) | test | fails, good |
| frozen map, data set, sums, settler: four files, 657 lines for mission 2 | tests | silent |
| golden replay and its test, save fixture | tests | silent |

Mission 2's own opening (`8442769`) touched 108 files, but it also built the title, the way in and the second save path. The interface parts of
that (offered missions, "move on", title list) are now general and need nothing.

### (b) to (f)

| | Files | Data and art | Code | Caught or not |
|---|---|---|---|---|
| **(b) Building of a known role** | about 13 in 6 places | rule sheet in `content/data/buildings/`, recipe, 2 texts, allowed list, plan, origin, perhaps wear; generated: model list | `modelTable.ts:30`, contact sheet `tools/asset-build/src/sheet.ts` | no model: a test, for sets 1 and 2 only. No name: a test. **No purpose line: silent** (`contentTextKeys` does not ask). Dock place comes from the role by itself |
| **(c) Good** | 0 rule files for the 25 that exist, 3 for a picture; about 9 for a 26th | `goods/core.json`, 2 texts, recipe, origin | optional cart load `figure/carry.ts:193` (else jars) | only 6 of 25 goods have a picture. A 26th changes the shared document, so the content version in both golden replays moves; counts in `content.test.ts:132` fail |
| **(d) Walker of a known behaviour** | about 8; a caller about 14 | `walkers/*.json`, `figures.json`, `portraits.json`, `pack-animals.json`, 2 texts | none if existing clothes, gait and load serve; new ones in `render-babylon/src/game/figure/` | figure and portrait: tests, for set 1 and a list by hand. **A caller without a row in `CALLERS`: silent, speaks as Imrel's** |
| **(e) Goal kind** | about 13 in 5 places | 2 texts, mission | content: type and compiler. Core: list, code, `goalValue`. Interface: sign. Game: label, done figure, hold, letter, Almanac. Settler | see below |
| **(f) Mechanic** | 80 to 160 in all places | rule sheets, texts, letters | state, command, event, view, system order, save section, migration, window, Herald, Almanac, settler, picture walk | state and commands largely by compile errors and `docs/state-field-checklist.md`; texts, Herald and Almanac by nothing |

**(e) in detail.** Compile errors guard the sign, the label and the compiler. The core and the content package keep **two lists** of goal kinds
(`mission.ts:197`, `compile/missions.ts:39`); a kind missing in the core stops the founding with a clear error. Three places are silent: `goalValue`
answers 0, so the goal can never be met; the settler does the same (`run.ts:518`); the Almanac calls it "promises kept" (`book.ts:956`). The kind
`promises_kept` is itself such a trap: the data accepts it, and nothing can fulfil it today.

**(f) measured**, all files of the commit, documents included:

| Mechanic | Commit | Files | Lines added |
|---|---|---|---|
| Chains of goods | `c2b9a2c` | 70 | 2,600 |
| Good streets, crown, yearly order | `0fb5534` | 74 | 2,724 |
| Wear, sickness, discontent | `12ca1a5` | 105 | 3,503 |
| Caravan and its shop | `d2a6577` | 161 | 7,763 |
| A **second caller of the same mechanic** | `7d02cdc` | 86 | 2,072 |
| A third caller | `ebb34d0` | 82 | 1,728 |
| The caravan buys as well (one new term) | `f9f8578` | 45 | 1,008 |
| Guests from far lands | `2dbf62f` | 114 | 3,383 |

The three rows in the middle are the telling ones: repeating a mechanic should be data, and cost half as much as inventing it.

## 3. What the code knows by name

**Must become data or a general rule**

| Where | What it knows | Step |
|---|---|---|
| `content/src/forMission.ts:10,18`; `base.ts:20`; `mission2.ts:11` | which set belongs to which mission | 1, 2 |
| `game/campaign.ts:20,21,34`; `game/mission.ts:10-12,30`; `game/mission2Files.ts` | the list, the maps | 1 |
| `apps/game/vite.config.ts:50,214,275,319`; `tests/shipped-models.test.ts:21` | "later" means mission 2 | 1 |
| `packages/render-babylon/src/game/modelTable.ts:30` | the model of each building | 4 |
| `game/guide/townSteps.ts:26-31`; `guidance.ts:38,55` | ten buildings of mission 2 as the guide's steps | 6 |
| `game/guide/visitors.ts:26-37` | three callers: home, face, words, treat | 6 |
| `game/herald/homeLines.ts:30,42`; `game/herald/watch.ts:606-646` | what two towns say; the card of the open road is always Soku Bend's | 6 |
| `game/refbook/book.ts:804,821-834` | caravan pages by caller | 6 |
| `game/game.ts:490` | towns come in one pair: 1 and 2 | 6 |

**Watch, no work now.** Houses above tier 4 are drawn as tier 4 (`modelTable.ts:33-39`); warden, vendor and drover are fixed roles of the picture
(`peopleLayer.ts:592`, `posts.ts`); overlays name services (`game/overview/layers.ts`). Texts outside the letters name Naveth in shared keys, for
example `reject.order.none` and `council.order.*`: 29 shared keys name one of the two towns. A second giver of orders needs these with a gap for the name.

**Harmless.** Mission 1 as the default for a new game (`start.ts`, `saves/startPlan.ts`, `saves/revive.ts:27`); old migrations, which must
never change; fixtures, mock-ups and dev pages; `mission2-way-out.js` and its three files, which serve three old builds; the stand-in place of the drafts; the
scene scripts of the settler and the picture walks, which are about mission 2.

## 4. Large files and where four at work would collide

| File | Lines | Judgement |
|---|---|---|
| `game/game.ts` | 1,240 | one start function of about 1,000 lines; every mechanic adds a block |
| `game/refbook/book.ts`, `game/herald/watch.ts`, `game/loop/simBridge.ts` | 1,069, 1,075, 916 | every mechanic adds a page, cards, a sample |
| `core/api/view.ts`, `commands.ts`, `events.ts`, `serialize/decode.ts` | 1,265, 579, 628, 769 | lists by nature; additions rarely clash in meaning |
| `content/text/ru.json`, `en.json` | 2,900 each | everybody writes here; 351 and 255 KB, all in the first download |
| `core/kernel/scheduler.ts` | 193 | the order of 33 systems is a decision, not a merge |
| `packages/save/src/migrations/index.ts` | short | the worst: two branches cannot both be save version 18 |

The size itself is not the harm. `core/systems/mission/guest-state.ts` shows the better shape: one file holds how a mechanic's state starts, is
saved, read and hashed, and the shared files get one line each. As drafts, the four missions do not collide: each writes only in its own folder. They
collide on the day they are joined.

**The mechanics the four need** (briefs and first designs on their branches; none has a `core-needs.md` yet): Keepers, vow, monuments with crews,
silt and seasons, forecast, turn-back post (3); routes, dock, footbridge, requests and the Kept Word (4); groves that mature, store policies, spreading
silt (5); resources that run out, tools as upkeep, a closed route (6). Missions 4 to 6 build on the Keepers and requests of 3 and 4, so these come one after another.

## 5. Saves and changing data

**Good.** A town names its mission; every kind is found by its name. More buildings, goods or missions break no town. A kind that is removed
while a town has it closes that town ("unknown content"), so kinds are never removed or renamed.

**Two sorts of numbers behave differently,** and whoever tunes a mission has to know it:

| | Examples | In a running town |
|---|---|---|
| Rules | prices, recipes, tiers, services | change at once |
| Terms of the mission | goals, debt, allowance, steps, order, callers, guests, allowed buildings | copied at the founding, never refreshed |

New terms reach old towns by hand-made ways: `admitVisitors` and `letVisitorsBuy`, sent when a town is opened (`game/game.ts:847-855`), and two
migrations that carry mission 2's numbers inside them. **This does not scale:** one term cost 45 files. With eight missions, each tuned after its first
play, it would come back every week. One general rule can replace it: the mission names a number of its terms; on opening, the core takes over the parts that are
safe (allowed buildings, callers, wares) and leaves what was promised (goals, debt, days already running).

**Save versions** went from 14 to 17 within 17 hours. This is fine for one line of work and impossible for four.

**Missing check:** a save tells the two data sets apart only by "has town rules or not". Sets 2 and 3 look alike to it. Harmless as long as the set is chosen by
the mission's id, one more reason for step 1.

## 6. Interface parts

**There is a common set:** plate, button, lump, linen, cross and fault marks in one style file; the cord, building signs, glyphs, Council facts and
lines; colours and corners as variables. Nearly every component uses them.

**There is no common window.** Backdrop, head, close, focus and "last line" are written again in the shop, the guests' window, the letter, the question,
the confirmation and the victory card. The guests' window borrows the shop's and the letter's styles and doubles class names to win over them.

| | Own lines (parts and style) |
|---|---|
| Shop, the first of its kind | 912 |
| Guests' window, borrowing it | 149, plus a second pass for its look |

Beside its own files a new window is entered by hand in the three screen layouts of `App.tsx`, in `modalOpen` (`packages/ui/src/mount.ts:134`), in the key
that closes the top layer, and in pairs of "opening this closes that". Forgetting one leaves two windows over each other or keys that reach the map; nothing
catches it. The next mechanics need at least four (Keepers and vow, monument, routes, requests). With a frame each costs its contents and one entry.

## 7. What a new level gets for free

| Free, by its folder alone | Free, by a parameter | Written each time today |
|---|---|---|
| budget run by the settler (`plannedMissions`), data and map validation, sums of food, hands and money | balance, harvest and purse tables, map generation, freeze, places to build | tests of set, sums, map and settler; golden replay; save fixture; picture walk; title selector of the play test |

The drafts have already proved the target shape: a folder with `mission.json`, `own.json` (kinds, crops, changes, models), texts and plan is played, measured and
opened in the browser without touching the game (`tools/drafts/src/draft.ts`). The shipped form should be the same folder.

## 8. The plan

Sizes in agent work: S under half a day, M half a day to a day and a half, L more. "Same" means: both golden replays unchanged in hash **and** content
version, all save fixtures load, the settler's budget table is identical.

| # | Step | Files | Size | Risk | Proof | When |
|---|---|---|---|---|---|---|
| 1 | **One list of missions.** The game's list, set, map, later downloads and shipped models follow it; an unknown id is refused, not given mission 1. A build check fails if a later mission's file lies in the first download | `forMission.ts`, `campaign.ts`, `mission.ts`, `vite.config.ts`, shipped-models and campaign tests | S | low; keep today's file names, or kept copies are fetched again | same; list of first downloads identical before and after | before |
| 2 | **A mission is a folder.** A small manifest names its kind files and what it builds on; `mission2.ts` becomes its first user. Same shape as a draft's `own.json` | `content/src/`, `content/data/missions/*`, `tools/drafts/src/draft.ts` | M | order of kinds decides their numbers: keep it exactly | content version of sets 1 and 2 to the letter; same | before |
| 3 | **Texts in the folder.** Letters, turn, own lines move to the mission and are fetched with it; town and title names stay shared, the lists need them | `content/src/base.ts`, `content/text/`, mission folders, game start | M | a line missing offline or in the save list | every key of old files found once; walk without network | before |
| 4 | **Models as data.** The table of building models becomes a document of the picture, outside the content version | `modelTable.ts`, new data file, drafts' overlay | S | low | table equal entry by entry; shipped list identical | before |
| 5 | **Tests that run over the list.** Names, purpose lines, models, figures, sums, map hash, shipped files, settler and a fresh save, for every mission; numbers of one mission stay in its own short test | tests in content, map-tools, settler, render, `tests/` | M | a weaker test in place of an exact one: keep mission 2's exact values | break each point once on purpose and see it fail | before |
| 6 | **Callers and guide steps as data.** One row per caller: home, face, key ending, treat; "the other town" from the mission's callers. Guide steps from the mission's folder | `guide/visitors.ts`, `townSteps.ts`, `guidance.ts`, `watch.ts`, `homeLines.ts`, `book.ts`, `game.ts:490` | M to L | words change unnoticed | all texts said in both missions compared before and after; picture walks | with the first draft |
| 7 | **One window frame** and one list of open layers, which gives keys, closing and stopped time | `packages/ui`: new part, `App.tsx`, `mount.ts`, `actions.ts`, `guidance.ts` | M | focus and touch; move only guests and question first, the shop when next touched | component tests, pictures at three window sizes | with the first new window |
| 8 | **Mechanics one after another.** One coordinator gives out save versions and places in the system order; every new mechanic has its own state file like `guest-state.ts`, its own cards and Almanac page file | a page in `docs/`, then habit | S | waiting; so start with Keepers and monuments | one save version per join; fixtures | with the first draft |
| 9 | **Terms with a number.** One rule renews the safe terms of a running town | `core/systems/mission/`, `commands.ts`, `game.ts`, one migration | M | giving or taking what was promised | old towns of both missions play on; two old ways then retired from the page, not from the core | when a mission's terms next change, at the latest before mission 4 ships |
| 10 | **Split by mechanic where touched.** Caravan and guest blocks leave `game.ts`, `watch.ts`, `book.ts` when somebody works on them | those three | S each | noise in history: move only, change nothing | same; texts equal | later |

**Order and what runs side by side.** 1, then 2, then 3 and 5 (3 changes where texts are read, 5 reads the result: finish 3 first where they meet, in
`text-keys`). 4 touches none of the files of 1 to 3 except the drafts' overlay, and can run beside 1. 7 is all interface and can run beside anything. 6 needs 2
for the place of the guide steps; its callers part can go ahead alone. 6 and 10 share files and must not run together. 8 is an agreement and costs an hour.

If only two things are done, do 1 and 5: they remove the silent failures.

**After steps 1 to 6 a level is:** its folder (mission, plan, manifest, two texts, map and layers), the map's parameters, origin records, one line in the list, a
replay and a save fixture. About ten new files and one line of code.

**A small extra, any time:** one shared list of goal kinds, and a goal the core cannot measure refused at compile time. Mission 3 needs two new goal kinds at least
("monument complete", "knot tied").

## 9. What not to do

- **No scripting or plug-in system for mechanics.** Eight missions, each rule used by most later ones; typed code with tests is cheaper and stays deterministic.
- **No rewrite of the core or of the save format.** Both hold. Never edit an old migration.
- **Do not merge data sets 1 and 2 or renumber kinds.** It would change every hash and prove nothing.
- **Do not split large files for their size.** Only along a mechanic, when it is touched anyway.
- **Do not make every closed list open.** Roles and behaviours are few, and a compile error is the best reminder there is.
- **Do not join the four drafts at once.** Join mission 3 on the new path, learn, then the others in their order.
- **Do not wait for all ten steps.** The four drafts can go on as they are; steps 1 to 5 do not touch their folders.

## 10. Not verified

- The two silent failures of the build (first download, missing models) follow from reading `vite.config.ts` and the test; no build was made with a third mission.
- That a third set works beside set 2 rests on the drafts' own check in `D_draft_missions`, not on a trial here.
- File counts for (a) to (e) are counted from the code and from the places mission 2's kinds are named, not from doing it. Counts for (f) are exact.
- Sizes of the steps are estimates.
- Speed was not looked at: more kinds and larger maps (up to 160x160) may cost time in the core and the picture.

## 11. What is built

**Steps 1 and 4** (branch `feat/level-is-a-folder`). No rule, text, save or picture changed.

- **One list:** `packages/content/src/missions.ts`, one line per mission. The game's list, the data set, the map and the shipped models follow it. The
  map is found by the mission's folder; `mission2Files.ts` is gone.
- **An unknown mission is refused.** `loadContentFor` rejects an id that is not in the list, and a mission without a map does not open. **A kept town is another
  matter:** `loadContentOfSave` tries a town whose mission is in no list (a sandbox city, one of the first builds, one of a newer build) with data set 1, as before,
  and the core opens or refuses it. The game does the same on its own path (`saves/revive.ts`), which was not touched.
- **The first download** leaves out every file whose name begins with `mission` and a number. The build gives that name to whatever lies in a later mission's folder, and stops
  if something of a later mission lies in a file with another name (`apps/game/build/laterMissions.ts`).
- **The models** are a document, `packages/content/data/building-models.json`, in the short form a draft's `own.json` has. The drafts lay theirs over it.
- **A made-up third level** goes through the list in `tests/missions.test.ts` (a few seconds): a small real build shows its files named and left out, and the build
  stopping when its map or its data is imported too early; its new building is missed without a model and enters the shipped list with one. A folder that is not in the list,
  or an entry without a folder, fails too.

| First download, before and after | Before | After |
|---|---|---|
| Files | 232 | 232, the same names |
| Bytes | 6,022,963 | 6,025,840 (+0.05 %, the note and reader of the models document) |

Both golden replays, their content versions and all save fixtures are unchanged, and the settler's budget table is the same line by line. The build was
opened in a browser on both missions, and one of the drafts through its own frame.

**Step 2, a mission is a folder.**

- **`own.json`** in a mission's folder holds what the mission has beside the set it builds on: further buildings, walkers and crops, changes to kinds, accepted misses of the
  closure table. It is the draft's file with the draft's fields. `packages/content/src/missionSet.ts` lays it over the earlier set; the drafts use the same functions.
  Kinds that are there keep their places, new ones stand behind them, and an untouched document is handed on as it is.
- **What it refuses:** a change to a kind that does not exist, an unknown field, a file without its note, and `models`: those of a shipped mission stand in `building-models.json`.
- **Mission 2 is made by it** and has no `own.json`: its kinds stand in documents of their own (`set-2.json` and others), which are named in `mission2.ts`. Their
  text is part of its content version, so they were not moved. What a mission builds on is said by its module, not a second time in the data.
- **The first download, closed further:** the build also stops when a document outside the folders slips in (`town-rules.json`, `set-2.json`). It counts as a later mission's
  when that mission's module imports it and data set 1 does not. No list is kept by hand. Tried on the real build: it stopped.

**Step 3, texts in the folder.**

- **`text.ru.json`, `text.en.json`** in each mission's folder hold what only that mission says: briefing, letter, and the victory letter where there is one. Ten texts
  moved, word for word. Town and title stay in the shared texts, for the lists. Words that several missions use stay shared too: kinds, goods, callers, letters on the town's state.
- **They come in one file with the mission's data,** so there is no town with data and without words, and nothing new to fetch or to keep. The game makes them known
  before the town is shown (`start.ts`). Mission 1's are part of the first download as before.
- **Held by tests over the list:** each key stands in one place, the shared `mission.` keys are towns and titles only, and every key of a mission's data is there in both languages.
  The checks of plurals, gaps, alphabet and letter shapes read the texts of all missions (`loadAllTexts`).
- **Walked in the production build:** mission 2 opened online, then without network and server, in both languages, with its letter; the title names its town without
  fetching its data.

| First download, before and after steps 2 and 3 | Before | After |
|---|---|---|
| Files | 232 | 232, the same names |
| Bytes | 6,025,840 | 6,023,338 |
| Mission 2's own file (fetched later) | 32,168 | 36,789 |

**Step 5, tests that go through the list.**

- **`tests/every-mission.test.ts`** asks of every mission: the name of its map and a line for each building's and road's card in both languages (no test asked for that line before);
  its sums, but for the lines its `own.json` accepts with a reason, and none accepted that closes again; the map by the hash the mission names, against the rules and
  parameters of its file, joined with the data, with one origin record; a plan for the settler that names only what the mission allows; his first year with no order refused and nothing broken, the
  same after a save on the road; the town kept and opened again with the data its save names; and a save among the fixtures.
- **Beside their tables,** over the list as well: figures and portraits of all walkers, models of all buildings, roads and rubble, the budget test's missions.
- **Mission 2's own tests stay,** with their exact numbers. Each point was broken once on purpose and seen to fail.
- **What it found:** the water carrier, the healer, the mender and the reckoner of mission 2 have no figure of their own and no portrait (`M2-26`). They were named in
  `figures.test.ts` as the only ones allowed; since `D_mission_2_people` they have both, and the test allows none.
- **The settler asks less often** for sums over the whole town while nothing changes, and once for the ground a well may be dug in. He decides the same: the budget and balance tables are
  equal. The test of mission 2's crown takes half the processor time.

**To join a finished draft now:** move its folder to `data/missions/`; give `own.json` a note and copy into it the shared stand-ins it uses (`tools/drafts/shared/`); move `models` to
`building-models.json`; move town and title to the shared texts; write `src/mission<N>.ts` (its data and texts from the folder, laid over the set it builds on) and its line in `missions.ts`; add the
origin records, a replay and a save fixture. `tests/every-mission.test.ts` then says what is missing, but for the replay. Rules the core does not have yet are another matter (section 2, (b) to (f)).
