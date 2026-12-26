# Orrin Marsh: handing over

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
| Trial goals 900 / 60 / 900 | 1,500 residents, 200 in garden residences or better, Year in Store, Memory 3 |
| A caravan with 90 of barley twice a year | the river route to Upper Nabet with a quota of 900 and orders in advance |
| No scripted pair of thin years: the draw brings them, unannounced | the turn, `core-needs.md` 5. **The texts of the turn are in the catalogues but nothing plays them yet** |
| Groves that bear at once, floors that dry all year, silt only for bricks | `core-needs.md` 1 to 3 |
| `sesame_bed` | a plot with the crop sesame |
| Carrier station within 10 tiles of the river | the rule says 6 |
| No share for the valley, no Keepers | `core-needs.md` 8 and 9 |

## Not done, or only assumed

- **Nobody has played it by hand.** All tables are the scripted settler's. The minutes in `design.md` are estimates from the calendar, not a clock.
- **The turn is too soft on today's rules.** Two Meagre floods set by hand cost no style more than a few people (`playtest.md`, 1); the announced pair with the halved quota could not be played at all. What the halved quota does is a sum on paper.
- **The trader and the planter do not get through alone** within 20 years in the trial (`reasons.md`, 7): the planter lacks a second granary, the trader cannot sell, because the scripted settler does not.
- With one silt yard a back pocket gives 24 to 34 silt in a Meagre year, the sum of PRD 8.10 G7 counts on 48 (`reasons.md`, 4).
- After the goals the settler's towns age badly: between year 17 and 20 eight of ten shrink to clay huts, because more workplaces than hands leave the reed cutters' camps empty and the baskets stop (`reasons.md`, 10). It is the settler's order of sectors, but the town should be watched there once a person plays it.
- **Buildings that fall in are the quiet danger of this mission.** Wear brings down a reed camp or the hall in years 4 to 6, exactly when the purse is thin; without baskets or tax the town slides into debt. The way back exists (the hall, the camp, the weaver and the yard may be built and raised on debt, and raising costs half), but the scripted settler did not always take it. The guide names the mender's yard before year 4 (step 5).
- **`pnpm test` has two failures from outside this draft**, both in `tools/origin-check/src/check.test.ts` ("covers 100% of the built files" and "fails when one record is deleted"): 3,366 of 3,368 pass. The test copies the origin log and nine other folders into a temporary root, but not `tools/drafts`; the record that the freeze writes names `tools/drafts/missions/m05_thin_water/map.json` and `layers.bin`, so the test finds a record without a file:
  `map-m05-orrin-marsh.jsonl:1: record "map.orrin_marsh" path "tools/drafts/missions/m05_thin_water/map.json" matches no file`.
  Every frozen draft must meet this. The real check, `pnpm origin-check`, is green (0 errors). Remedy, one word in a file that is read only here: add `"tools/drafts/missions"` to the list of folders in `realRoot()`. Tried here and taken back: all 12 tests of the file pass with it.
- `main` has moved since this branch was cut; the draft was measured on the older state. It was not rebased, because a pushed branch would need a forced push.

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

1. Build the rules of `core-needs.md` in this order: 3 silt, 2 dry season, 1 groves, 4 store policies, 7 months of food, 6 the route, 5 the pair, 8 Nehiru, 10 goals. After each, run the table of ten seeds again.
2. Copy `mission.json`, `map.json`, `layers.bin`, `settler-plan.json` to `packages/content/data/missions/m05_thin_water/`. Drop `sesame_bed` and the change of the carrier station from `own.json` or decide question 7.
3. Freeze the map anew into that folder with the same seed; the hash must stay `d7b32c7c`. Move the paths in its origin record.
4. Move the texts into `packages/content/text/ru.json` and `en.json`. The keys `herald.orrin.*`, `letter.orrin.*`, `count.orrin.*`, `guide.orrin.*`, `keeper.nehiru.*` are proposals; rename them to the catalogue's order.
5. Enter the five recipes in the renderer's table of models. `date_grove` needs its age for the choice of the three states, `house_tier7` the tier `terrace_residence`.
6. Replace the trial goals by the real ones, take out the caravan, write the partner Upper Nabet into the trade data.
7. Take the new numbers into the PRD (thin pair, `holdBack`, `silt.first`, `dry.keepFish`, share 25 %) and the names into the naming list.
8. A person plays it: the first question is whether the second thin year feels like weather.
