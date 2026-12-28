# Orrin Marsh: handing over

## Where it stands on 2026-12-28

The owner took mission 5 up again. Branch `fix-/project-thread-cipn09`, on `main` of `4c0e2db` (mission 3, easier missions 2 and 3, feasts) when it was measured, and with mission 4 (`bf37838`) since.

- **Done:** groves (FR-FARM-05, `D_groves`) in core, data, panel, looks and Almanac, without a new save version; the panel was seen at 1280x800 and 390x844, in English at both sizes, in Russian on the small one and, before a last change of its layout, on the large one. The mission opens on the river (`start.look`).
- **The river route** to Upper Nabet stands in place of the caravan, by the rules of mission 4.
- **Measured before the next point:** ten seeds, 10 of 10 won, median year 11.05 (`reasons.md`, 13; without the route and before mission 4, section 12).
- **Carriers water empty lots** in this mission (the owner, 2026-12-28; `D_water_for_empty_lots`). Before, a quarter of the lots stood empty and the towns stopped at 1,000 people.
- **Measured with it:** 10 of 10 won, median year 13.5 (the real victory; older tables count each goal once, `reasons.md`, 15). A goal of 1,100 people would be met by all ten, 1,200 by eight.
- **The goal is 1,100 residents** (the owner, 2026-12-28, after these numbers).
- **The station** stands by the river or a marsh in every mission (`D_station_by_the_marsh`); this mission needs no distance of its own any more.
- **A reserve in the granaries and silt on the fields** (the owner, 2026-12-28; `D_granary_reserve`, `D_silt_on_the_fields`), no save version. With them, and with the rules of works of mission 3 that silt brings along (hands of the season), 10 of 10 won, median year 12.5 (`reasons.md`, 16).
- **The drying season** (`D_dry_season`): the floor works from Stalk to Dust and leaves the stalls their fish. Measured: `reasons.md`, 17.
- **The pair of thin years** (`D_thin_pair`): from year 4, told a season before, with half of the neighbour's goods in the second. 10 of 10 won, median year 11.6; five towns of ten keep nine tenths of their people fed (`reasons.md`, 18). The words of the Herald and the letters play in the draft, without a voice; the letters of Upper Nabet carry the heading of the Council's.
- **Nehiru and all four Keepers** (`D_nehiru`): 10 of 10 won in 17 years, median year 13.65 (`reasons.md`, 19).
- **The goals are final** (`D_orrin_marsh_goals`, the owner, 2026-12-28): 1,100 residents, 60 in painted houses or better, 900 food in store.
- **Next:** joining the draft into the game, as below.
- **With the owner:** nothing. All questions below are answered (`D_orrin_marsh_answers`, `D_water_for_empty_lots`, `D_station_by_the_marsh`).

## Ready

| | |
|---|---|
| The mission on paper | `design.md`, sums and measurements in `reasons.md`, rules for the core in `core-needs.md`, played styles in `playtest.md` |
| Map | parameters with reasons, frozen from seed 47, hash `d7b32c7c` |
| Playable draft | `mission.json`, `own.json`, `settler-plan.json`; opens with `pnpm draft open --mission m05_thin_water` |
| Texts, Russian and English | both letters, briefing, the turn (five letters, fourteen Herald lines, two of the count), Nehiru, ten steps of the guide, purposes of the new buildings. **Written, not recorded** |
| Models | `date_grove` (young, grown, bearing), `drying_floor`, `story_court` (each idle and working), `pool`, `house_tier7` |

## Stand-ins

| Today | Instead of |
|---|---|
| `sesame_bed` | a plot with the crop sesame |
| No share for the valley | `core-needs.md` 9 |

## Not done, or only assumed

- **Nobody has played it by hand.** All tables are the scripted settler's. The minutes in `design.md` are estimates from the calendar, not a clock.
- **What a person will do with the reserve is not known.** The settler keeps 200 units in each granary and opens them when a tenth of the people run short; a person may forget either.
- **The turn is too soft on today's rules.** Two Meagre floods set by hand cost no style more than a few people (`playtest.md`, 1). With the announced pair and the halved quota half of the settler's towns run short for a month or more, and all still win (`reasons.md`, 18).
- **The trader and the planter do not get through alone** within 20 years in the trial (`reasons.md`, 7): the planter lacks a second granary, the trader cannot sell, because the scripted settler does not.
- With one silt yard a back pocket gives 24 to 34 silt in a Meagre year, the sum of PRD 8.10 G7 counts on 48 (`reasons.md`, 4).
- After the goals the settler's towns age badly: between year 17 and 20 eight of ten shrink to clay huts, because more workplaces than hands leave the reed cutters' camps empty and the baskets stop (`reasons.md`, 10). It is the settler's order of sectors, but the town should be watched there once a person plays it.
- **Buildings that fall in are the quiet danger of this mission.** Wear brings down a reed camp or the hall in years 4 to 6, exactly when the purse is thin; without baskets or tax the town slides into debt. The way back exists (the hall, the camp, the weaver and the yard may be built and raised on debt, and raising costs half), but the scripted settler did not always take it. The guide names the mender's yard before year 4 (step 5).
- **One file outside the draft's limits was changed, at the owner's word:** `tools/origin-check/src/check.test.ts`, one folder (`"tools/drafts/missions"`) added to the list in `realRoot()`. The test copies the origin log and the folders it names into a temporary root; without the drafts' folder the record that the freeze writes for `map.json` and `layers.bin` had no file there, and two tests failed. Every branch with a frozen draft map needs the same line, so the same change may come from more than one of them. With it `pnpm test` is green, all 3,368 tests.
- The draft stands on `main` of 2026-12-26 again (families, Keepers, the way out of debt). Measured there, without the real groves: `reasons.md`, 11.

## Questions for the owner, with a recommendation

1. **Trial goals below the real ones?** Recommended: yes, until the river route and the Keepers exist. Raise them to 1,200 as soon as a person has reached that by hand.
2. **An empty lot does not count the water carrier.** Is that meant? Recommended: count it, or say so on the lot. It affects every town with streets away from the river.
3. **`holdBack`, a reserve the stalls may not touch** (`core-needs.md` 4). New rule. Recommended: yes; without it a store is eaten in the good year and the mission's idea cannot be acted on.
4. **One switch "silt first to the fields / to the bricks"** instead of one per plot only. Recommended: yes, both.
5. **«Орринская топь», «управитель Орринской топи»**: still marked "proposed" in the story bible. Recommended: approve.
6. **Tavela's one personal sentence** was added to the opening letter ("Моя мать говорила так о погребе"). Recommended: keep; it is the only change besides the figures taken out and one neighbour instead of several.
7. **The carrier's distance**: 10 in this mission only, or "river or marsh" for all? Recommended: the second.
8. **The first view.** A new town opens on the entry road; the river is out of sight, on a phone there is not even the overview. Recommended: let a mission name the tile the camera looks at first, here the plain beside the bend.

## Proposed names

| Name | Meaning and sound | Where |
|---|---|---|
| Sesame bed, Кунжутная грядка | plain description of the stand-in | goes with the stand-in |

No new proper names. Upper Nabet (Верхний Набет), Tehal, Kurem-Dovar and Orrin Marsh are the PRD's and the story bible's.

## Lines worth a voice, once recordings are asked for

The opening and the victory letter; `letter.orrin.half`; `herald.orrin.told`, `.day`, `.met`, `.notMet`, `.after`; `count.orrin.yearInStore`. The letter `.notMet` most of all: it has to sound like a neighbour and not like a verdict.

## Nehiru's emblem, for the exchangeable mast of the shrine

In words only, `core-needs.md` 8: a pale upright slab with a slanted top and seven notches down its left edge, the lowest worn, the topmost fresh; a small lamp at its foot.

## Originality checklist, once for the whole batch (`docs/originality-checklist.md`)

| | Result |
|---|---|
| 1 Made in this project | yes: recipes from the project's kit parts, map by its generator, texts written here |
| 2 Origin records | yes, `pnpm origin-check` without errors: `m05-orrin-marsh.jsonl` (five models, map parameters), `map-m05-orrin-marsh.jsonl` |
| 3 Generated with prompts | nothing was |
| 4 Names | no new proper name; `docs/naming-list.json` was not touched |
| 5 Numbers | all in data, with reasons in `reasons.md` and in the parameter file |
| 6 Interface | none was designed; signs and lines only, on pages the PRD already has |
| 7 Style | asset lint without errors; letters and event lines within the lengths of the story bible, the speakers' limits checked line by line |
| 8 Russian catalogue | complete, English beside it; no plural forms are needed because no line carries a number |
| 9 Structure of the rules | from this game's own pillars: the river's year, the store as a plan. `holdBack` and the scripted pair are new here and were derived from the mission's lesson. The owner may want a row in PRD Appendix A for both |

## Joining the draft into the game

1. The rules of `core-needs.md` this mission needs are built (1 to 6, the count of 7, and 8); 9 can wait. After any further one, run the table of ten seeds again.
2. Copy `mission.json`, `map.json`, `layers.bin`, `settler-plan.json` to `packages/content/data/missions/m05_thin_water/`. Drop `sesame_bed` and the change of the carrier station from `own.json` or decide question 7.
3. Freeze the map anew into that folder with the same seed; the hash must stay `d7b32c7c`. Move the paths in its origin record.
4. Move `voice` of `own.json` into `data/voice.json`, the ids of its lines with `m05.` before them (`own.json` of a shipped mission has no such part).
   Move the texts into `packages/content/text/ru.json` and `en.json`. The keys `herald.orrin.*`, `letter.orrin.*`, `count.orrin.*`, `guide.orrin.*`, `keeper.nehiru.*` are proposals; rename them to the catalogue's order.
5. Enter the five recipes in the renderer's table of models. `date_grove` needs its age for the choice of the three states, `house_tier7` the tier `terrace_residence`.
6. The goals of `mission.json` are the real ones (`D_orrin_marsh_goals`).
7. Take the new numbers into the PRD (thin pair, `holdBack`, `silt.first`, `dry.keepFish`, share 25 %) and the names into the naming list.
8. A person plays it: the first question is whether the second thin year feels like weather.
