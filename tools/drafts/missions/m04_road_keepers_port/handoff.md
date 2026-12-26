# Mission 4, Dalmuth: handoff

## 1. Ready

| What | Where | State |
|---|---|---|
| Design | `design.md` | complete |
| Map | `map.json`, `layers.bin`, parameters in `packages/map-tools/data/missions/m04-dalmuth.json` | frozen, seed 37, hash `79c963de` |
| Mission data, own kinds, settler's plan | `mission.json`, `own.json`, `settler-plan.json` | playable, measured (`reasons.md`) |
| Texts, Russian and English | `text.ru.json`, `text.en.json` | complete, not recorded |
| Rules for the core | `core-needs.md` | complete |
| Recipes | `brewery`, `loom`, `caravan_rest`, `river_dock`, `footbridge`, `plaza`, `house_tier6` in `assets/recipes/buildings/` | built, 0 lint errors, sheet looked at |
| Origin records | `assets/origin-log/m04-dalmuth.jsonl`, `map-m04-dalmuth.jsonl` | `pnpm origin-check` 0 errors |

## 2. What is a stand-in

| Stand-in | For | Take away when |
|---|---|---|
| `wareOrder` (Naveth's yearly order) | the river route | routes exist |
| `visitors` (Naveth's caravan: sells lentils, buys beer and linen) | the land route to Upper Nabet and Karsh Heights | routes exist |
| the question `stock barley` with the letter of Orrin Marsh | the request and the Kept Word. Nothing is taken from the store today, the grain only has to lie there | requests exist |
| `flax_plot`, `lentil_plot`, `sesame_plot` | choosing the crop of a plot | `setCrop` exists |
| `plaza` in `own.json` | the plaza of the PRD (on a paved road) | the catalogue has it |
| trial goals 800 residents, 6,000 rings, 250 in painted houses, River 2 | 1,200 residents, 6,000 rings, River 3, two promises | the three rules above exist |
| overwritten strings `question.*`, `council.order.*`, `herald.caravan.*`, `book.treasury.caravan.naveth.*` | words that say who asks and what is sold here | they must **not** go into the catalogue: they would change mission 2 |

## 3. Open questions for the owner

1. **Is «Дальмут» approved?** (Marked "proposed" in the story bible.) I recommend yes: two syllables, easy to decline (Дальмута, Дальмуту, в Дальмуте).
2. **Does the opening letter name the goal «Двух хватит»?** It is in the arc's correction and I kept it. The bible allows goal figures in an opening letter; the README of drafts does not want them. I recommend keeping it: it is the only figure, and it is a word, not a sum.
3. **Trial goal of 800 instead of 1,200.** The land carries more: `ground` finds dozens of times the lots needed. The scripted settler builds one quarter around one main street and stops near eighty lots. I recommend 1,200 for the finished mission, unchanged, to be measured again when the bridge and routes exist.
4. **After the victory, and for a town that buys no lentils, the treasury fills by itself.** With the valley's share it would not (`reasons.md`, section 4). I recommend building FR-ECON-08 together with routes, not after them.
5. **Requests may be sent in parts** (`core-needs.md`, 2), unlike the PRD's "once enough stock is in storage". I recommend it.
6. **The share is forgiven when the purse is empty** (`core-needs.md`, 3). I recommend it: a tax that pushes a town into debt on the last day of the year would read as a fine.

## 4. Names

No new proper name was invented. Every person, town, partner and Keeper named here stands in the PRD or the story bible. New common nouns for the interface:
`flax_plot` «Надел льна», `lentil_plot` «Надел чечевицы», `sesame_plot` «Надел кунжута», only for the draft.
Dovar's emblem is proposed in words in `core-needs.md`, section 7.

## 5. Lines worth a voice (nothing is recorded)

- **Tavela:** `letter`, `turn.ask.letter`, `turn.met.letter`, `turn.missed.letter`, `turn.declined.letter`, `victory`; then `turn.early.letter`.
- **Tulven:** `turn.early.line`, `turn.season.line`, `turn.day.line`, `turn.met.line`, `turn.missed.line`, `turn.declined.line`; `route.first`, `boat.first`, `bridge.first`, `dovar.first`.
- **Nelimu:** none new; the lines of the year's turn that exist are enough until the share is built.

All keys begin with `mission.m04_road_keepers_port.`. None of these lines holds a number or a parameter.

## 6. Originality checklist, applied once to the whole batch

| # | Answer |
|---|---|
| 1 Made here | yes: recipes, map and data by this project's own code; texts written for it |
| 2 Origin record | yes: seven recipes, the parameters, the frozen map; `pnpm origin-check` 0 errors. The files of this folder are not shipped and get their records when they are joined |
| 3 Prompts | no generating tool was used; no prompt, no reference picture |
| 4 Names | no new proper name |
| 5 Numbers | data, each with a reason in `reasons.md`; from the PRD, from this project's own sums, or from its settler |
| 6 Interface words | the overwritten strings keep the form of the existing ones (PRD section 9) |
| 7 Style | asset lint 0 errors; the contact sheet was looked at beside the older houses; letters and lines counted by script (letters 52 to 67 Russian words, lines 14 to 21) |
| 8 Russian catalogue | all texts are in `text.ru.json`. No line needs a plural form; the existing parameters are kept |
| 9 Structure of the rules | routes, requests, share, bridge and feasts are the PRD's. What was added (promised units are kept back from export, sending in parts, a share that never makes a debt) follows from this game's own pillars |

## 7. How to join the draft into the game

1. **Core first:** the rules of `core-needs.md` in its order. Without 1 and 2 the mission has no real goals.
2. Copy `map.json` and `layers.bin` to `packages/content/data/missions/m04_road_keepers_port/`; change the path in `map-m04-dalmuth.jsonl`; the hash stays.
3. Copy `mission.json` there: `order` 4; put the real goals of `design.md`, section 6; replace `wareOrder`, `visitors` and `questions` by partners, quotas and requests; write a `_note` out of `reasons.md`.
4. Move `plaza` from `own.json` into a building set of the catalogue with `placeOn` paved road; drop the three plots; add `caravan_rest`, `river_dock`, `footbridge` with the PRD's costs.
5. Texts: into `packages/content/text/ru.json` and `en.json` only the keys `mission.m04_road_keepers_port.*`, `map.dalmuth.name` and `building.*` of kinds that are kept. Not the overwritten ones (section 2).
6. Models: rows for the new kinds in `packages/render-babylon/src/game/modelTable.ts` (`brewery`, `loom`, `river_dock`: idle and working; `caravan_rest`: empty and resting; `footbridge`: `end`, `span`, `end` turned by 180 degrees, or `lone`). Take `house_tier6` into `house_lot` as variant `tier6`, or point the sixth tier at it.
7. Records of origin for the copied mission and settler's plan, as `data.mission_m02` has them.
8. `settler-plan.json` beside the mission; `pnpm balance` over ten seeds; then the freeze M3-23.

## 8. Not done, not measured, only assumed

- **Trade boat prop: not made.** The brief puts it after the first six and `house_tier6`, and a prop lives in `assets/recipes/props/`, which the README does not list among the files a draft may add.
- **1,200 residents were never reached by the settler.** See question 3.
- **Brewery and loom are not in the settler's plan.** They can be built by hand and their numbers pass the closure table, but no measured town brewed or wove, so the caravan bought nothing in the measured runs, and it sold lentils only to towns whose granary ran short.
- The real turn (100 barley sent away) was not played, only its stand-in, which takes nothing out of the store. Its price for a town is a paper sum.
- Route costs, quotas, rewards and the other requests are paper numbers.
- The models of `caravan_rest`, `river_dock`, `footbridge` and `house_tier6` were seen on the contact sheet only, not in the game: no kind uses them yet.
- **Pink boxes in the game.** The three stand-in plots stand as flat pink slabs: a field is drawn tile by tile (`perTile: true`), and the draft's plugin writes `perTile: false` for every model of `own.json`. A flag there would cure it; the plugin is outside my files. The oil press, the tutor's porch and the fishing jetty are boxes too: they are shared later kinds, no recipe of theirs is in the repository, and they are not among this brief's buildings.
- Every finding about a player (what is seen, understood, enjoyed) is a guess. The styles in `playtest.md` were played by the script; nobody played the mission by hand.
- Times in minutes in `design.md` are derived from years and speeds, not from a person at the screen.

## 9. Acceptance, point by point

| # | State |
|---|---|
| 1 `draft check` | met: no FAIL |
| 2 Map | met: valid, frozen, hash in `mission.json`, level places far over twice the plan (`reasons.md`, section 6) |
| 3 Settler's table | met: 10 of 10 won, median year 11.4. Ten runs of one seed each, put together. The plan and three trial goals were tuned on these seeds; seeds 11 to 20 were kept for checking and give 10 of 10, median 11.65 |
| 4 Texts | met: 68 keys in both languages, no placeholder. One point is the owner's: «Двух хватит» in the opening letter (section 3, question 2) |
| 5 Changed files | met |
| 6 Checks | **not fully met**: `typecheck`, `lint`, `origin-check`, `assets` and `assets:lint` are green; `pnpm test` has 2 failures of 3,368, see below |
| 7 Pictures | met, described in `playtest.md`; no page error. Pink boxes stand in for kinds without a model (section 8) |
| 8 `design.md` | written for it; nobody else has read it yet |

**The two failing tests** are in `tools/origin-check/src/check.test.ts`: "covers 100% of the built files" and "fails when one record is deleted". Output:

```
assets/origin-log/map-m04-dalmuth.jsonl:1: record "map.dalmuth" path "tools/drafts/missions/m04_road_keepers_port/map.json" matches no file
assets/origin-log/map-m04-dalmuth.jsonl:1: record "map.dalmuth" path "tools/drafts/missions/m04_road_keepers_port/layers.bin" matches no file
```

The `freeze` command of the README writes a record with the draft's paths. The test copies the repository into a temporary folder without `tools/drafts`, so it does not find them; `pnpm origin-check` on the repository itself does.
Any draft with a frozen map will meet this. Cure: add `"tools/drafts/missions"` to the list of folders in `realRoot()` of that test. Tried here and taken back, because the file is outside a draft's reach: with it all 24 tests of the tool pass.
**Until that is done, the tests of this branch are red.** It also goes away by itself when the map is joined (section 7, step 2).
