# Tehal: handoff

Branch `feat/m03-tehal`. Map frozen: seed 229, hash `d4079cae`.

## Ready and stand-in

| Part | State |
|---|---|
| Map | ready, frozen, valid; places for the stair (rectangle marked), jetties, quarry, clay and reeds |
| Numbers (`mission.json`) | ready for today's core; the goals are **trial goals** |
| Texts, both languages | ready; briefing, 6 letters, 18 herald lines, names, purposes, 10 guide steps. The keys of letters, herald lines, guide steps and of the kinds the core does not know are not read by anything yet |
| Recipes | 13 new, all of the brief's list except `chalk_quarry`, whose recipe already stood in the repository and was left as it is |
| Origin records | ready: `m03-tehal.jsonl`, `map-m03-tehal.jsonl` |
| Keepers, stair, lodge, vow, low year, forecast, turn-back post | **described only**, in `core-needs.md`, with tests |
| Silt yard | stand-in that works all year; in the game it works two months |
| Lentil and sesame plots | own kinds, **shown as pink boxes** (the draft tool draws own kinds without a model per tile). Both go when a plot's crop can be chosen |
| Stair in the goals | replaced by 60 bricks and 24 chalk blocks in store |

## Honest gaps

1. **900 residents is not shown to be reachable.** The settler stops at 784 to 858. The trial goals are 750 people and 60 in painted
   houses, not 900 and 100. Reasons and sums: `reasons.md`, sections 2 and 4.
2. **Nobody played the mission by hand** from start to end. The 90 minutes are an estimate.
3. The settler never grew lentils in the runs looked at closely: it found no wet ground beside its roads that it would take. The third food is
   checked on paper only.
4. The low year is milder than `design.md` hoped: growth stops, but few people leave.
5. Median victory 10.1 in the settler's table (9.95 by the simulation's own win), at the slow edge of "year 8 to 10".
6. **`pnpm test` has 2 failures of 3,368**, both in `tools/origin-check/src/check.test.ts`, a file this branch may not change:

   ```
   × covers 100% of the built files
     map-m03-tehal.jsonl:1: record "map.tehal" path "tools/drafts/missions/m03_keepers_hill/map.json" matches no file
     map-m03-tehal.jsonl:1: record "map.tehal" path "tools/drafts/missions/m03_keepers_hill/layers.bin" matches no file
   × fails when one record is deleted (negative test)
   ```

   The freeze writes that record as the README orders, and `pnpm origin-check` itself is green. The test copies a list of folders into
   a temporary root and `tools/drafts` is not among them. Adding `"tools/drafts/missions"` to the list in `realRoot()` makes all 24 tests of the
   package pass (tried in a separate copy, not committed). Every draft with a frozen map will meet it. It also goes away when the map
   moves to `packages/content` and the record's paths with it.

## Decided by the project owner

All seven open questions were answered as recommended.

1. **Real goal: 900 residents.** Looked at again after two people have played it: if both need longer than 100 minutes, 800.
2. **The start is empty ground.** The settled street (`core-needs.md` 12) waits until mission 7 or 8 needs a town that is there already.
3. **A shrine holds a small offering of 12 units**, in this mission only (`core-needs.md` 3).
4. **Ground under lentils keeps 60 instead of 35 per cent of its fertility** (`core-needs.md` 7). The guide step `guide.m03.lentils` stays as it is.
5. **The stair's first stage takes 30 bricks and no chalk** (`core-needs.md` 2).
6. **"Keep at most" for each good comes forward to this mission** (`core-needs.md` 14). The question named mission 4 as its place; that was a
   mistake, the plan had it in mission 5. The rule is in the core already; its control in the yard's panel is built on
   this branch at the owner's request (roadmap M3-44: game code, texts and tests, in commits of their own). Carried into
   `docs/planning/campaign-mechanics.md` (2.1, 2.2), `prd.md` (8.7) and `roadmap.md` (M3-44) at the owner's request. These and the code of M3-44 are the only files of this branch outside the draft's limits.
7. **The victory letter goes on naming Dalmuth.** It follows if the order of missions ever changes.

## Names

No new proper name was invented. Tehal, Ummelu, Kesti, Tavela and Dalmuth stand in the project's lists already. New **common** names, to be
looked at with the next naming round (`docs/naming-list.json` was not changed):

| RU / EN | For | Sound and meaning |
|---|---|---|
| Дом артелей / Works lodge | the crews' house | "артель" is a plain old word for people who work together; EN is the PRD's |
| Поворотный столб / Turn-back post | road piece | says what happens there |
| Чечевичный надел, Кунжутный надел / Lentil plot, Sesame plot | own kinds of the draft | not needed once a crop can be chosen |
| Памятный камень / Standing stone | `statue_small` | from the shared list; drawn as a stone with a cord, without notches, because the notched stone is Nehiru's sign |
| Скупой год / the sparing year | the low year in letters and guide | the flood's name stays "Low" in the interface |

## Lines worth a voice (nothing was recorded, none is asked for)

First: `reading.1`, `reading.2`, `day.1`, `met.1`, `notMet.1`. Then `announced.2`, `season.1`, `hands.1`, `hands.2`. Last, if there is room:
`ummelu.yes`, `kesti.yes`. All are 13 to 20 Russian words, without numbers or words of the interface.

## Originality checklist, once for the whole batch

| # | Question | Answer |
|---|---|---|
| 1 | Made here? | Yes: 13 recipes from the parts of `packages/asset-kit`, the map by the project's generator, own texts |
| 2 | Origin records valid? | Yes: `pnpm origin-check` 575 files, 250 records, 100 %, 0 errors |
| 3 | Prompts | No generating service was used for pictures, sound or models |
| 4 | Names | No new proper names; the common names above wait for the naming check |
| 5 | Numbers tunables with a reason? | Yes: data files and `reasons.md`; found by sums and by the settler; none from another game |
| 6 | Interface | None made. Proposed messages follow PRD section 9 |
| 7 | Style | `pnpm assets:lint` 0 errors; contact sheets looked at beside the existing buildings |
| 8 | Russian catalogue | Complete; no text needs a plural form, since none holds a number |
| 9 | Structure of the rules from this game's pillars? | Yes: the hands' year and the cords come from PRD 7.4 and 7.7. New rules (resting soil, offering box, plots before lodges, the vow's rest in the low year) follow from the river's year. Resting soil under pulses is farming knowledge, not a game's rule. A row in Appendix A is suggested when it is accepted |

## Report on M3-44: the limits in a goods yard's panel

Built on this branch at the owner's request, commit `34cbc7d`. It is game code, not draft, and works in mission 2 as well.

- **For the player:** a row for each good with its amount and a list "keep at most" (no limit, or 20 to 400 in steps of 20); a button that gives all
  yards the same limits; a line on what becomes of goods over a limit; a line in the Almanac.
- **Where:** `apps/game/src/loop/storeLimits.ts` (reading and commands), `apps/game/src/tools/simPorts.ts` (orders and refusals),
  `packages/ui/src/components/Inspector.tsx` (panel), `limitStep` in `packages/content/data/town-sheet.json`. The core is unchanged.
- **Checked:** type-check and lint are clean; 3373 of 3375 tests pass, the two failures are those of `origin-check` described in this file. The
  panel walk of `pnpm shot --mission2 --panels` passes at 1280x800, 402x874 and 826x378. A trial merge with `main` of 26 December 2026 had no
  conflicts; type-check and 1659 tests of interface, game and content passed on it.
- **Not checked:** the copy button in a running town with several yards (its look was seen in the browser, its work is held by tests only);
  whether limits leave room for baskets over ten years of mission 3, because the settler sets none; `pnpm shot --game` and `--play` were not run.

## Joining the mission

1. Core work in the order at the top of `core-needs.md`; at least parts 1, 2, 3, 5, 7, 8 or 9, 11 and 13 (14 is built).
2. Take the building sheets used here from `tools/drafts/shared/later-kinds.json` into `packages/content/data/buildings/`, give the silt yard its season; drop
   `lentil_plot` and `sesame_plot` and put lentils and sesame among the crops of `flood_plot`.
3. Copy `mission.json`, `settler-plan.json`, `map.json`, `layers.bin` to `packages/content/data/missions/m03_keepers_hill/`; set the real goals; name
   the mission in the list of missions. **Do not freeze anew**: the hash stays `d4079cae`.
4. Change the two paths in `assets/origin-log/map-m03-tehal.jsonl` to the new place.
5. Put the texts of `text.ru.json` and `text.en.json` into the catalogues; connect letters, herald lines and guide steps.
6. Add the models of `own.json` to the model table; add the 13 recipes to the shipped list. `house_tier5.json` is a recipe by itself only because
   `house_lot.json` was closed to this branch: move it in as the variant `tier5`. `shrine` has the variants `ummelu` and `kesti`; `marker_stair` three
   progress slices.
7. Replace the stand-in goals and the reference plan, run `pnpm draft settle` again over ten seeds, then two people play it.
8. Remove the draft folder and the draft rows of `own.json` `accepted` once `pnpm check` is green.
