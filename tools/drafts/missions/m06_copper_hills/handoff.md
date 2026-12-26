# Kurem-Dovar: handoff

## What is ready

| Part | State |
|---|---|
| `design.md` | the mission in words, the yearly decision, the turn, four ways to go wrong and back |
| Map | seed 85 of 120, frozen; parameters with a reason each in their own note |
| `mission.json`, `own.json`, `settler-plan.json` | playable today with trial goals; ten-seed table in `reasons.md` |
| `turn.ts` | the closed river on today's core, printed beside the same town with an open river |
| `text.ru.json`, `text.en.json` | letters, turn, Herald, guide, names; Russian first |
| Recipes | all eleven of the brief: the first eight, and `statue_large`, `house_tier8`, `sun_needle` in four stages |
| `core-needs.md` | nine rules with values, save state, refusals and tests |
| `playtest.md` | the styles that were played, what was changed after them, the pictures in words |

## What is a stand-in, and what is not done

- **Routes** are one caravan and four exchange yards; **upkeep** is an input of the quarry; **the Needle** is stone in store; **the turn** is a script outside the game.
- **Copper does not run out**, because the core has no such rule. The texts for it are written, nothing shows them.
- **Nobody has played it by hand.** Every figure comes from the scripted settler. The 135 minutes and the 20/45/80 minute marks are read off its years, not off a clock.
- **The scripted town stops at about 700 people** because its streets end where the wells end. 1,500 people, tier 8 and Hearth 4 are therefore argued on paper and not measured.
- **One acceptance target is missed: the median year of the victory.** Printed by `draft settle` it is 9.5, by the game's own rule 11.9, against 12 to 16 (`reasons.md`, section 4, for why no amount was raised to close the gap). The other lines of the ladder hold.
- **`draft settle` prints a kinder year than the game gives.** "Won in year" is the year in which the last goal was first met; the game wants all goals in one moment. Before this was noticed the draft was reported as won on 9 or 10 seeds, while the game gave 5. It now wins 9 of 10 by both readings, and 14 of 16. The command should print the settler's `wonDay` beside it (`tools/drafts/src/cli/settle.ts`, line 29); **the other drafts should be measured again that way**. Not changed here, the file is outside this task.
- **The goal of 15 tools was taken out** and the knot of a year in store put in, to reach that. If the owner wants the goal back, the victory needs a rule that a goal once met stays met.
- **`main` at `ba4be04` is merged into this branch.** Every figure of `reasons.md` section 3 and of `playtest.md` was measured with `main` at `45b3e56` and again with `955ca9e` and `ba4be04`: the tables of the ten seeds, the styles and the closed river were the same line for line, and so were the victories of seeds 11 to 16. The new rules of `main` do not reach this plan: they are switched on by a mission, or stand in cases that these runs do not meet.
- **What the newer `main` offers is not used yet.** Families and ages, and the Keepers Ummelu and Kesti, are switched on by a mission and Kurem-Dovar does not name them. The real mission 6 probably wants both; each changes hands, bread and the need of tier 5 and better, so switching them on means tuning and measuring anew.
- **The yearly order withers in the scripted town.** By year 11 of seed 2 it asks for the least, 30 tools, and none was sent of the 15 promised.
- **Two or three quarters were not played.** The map has the room for them and the brief asks for them; the script builds along one main street, so the long way of the carters is a claim of the design.
- **Some scripted towns decline late.** Two of ten stand at about 420 people in year 20, after their victory. The cause is traced: the basket weavers lose their hands at the first shortage while the stores are full of reeds (`reasons.md`, section 6). A notice "workshop has material and no hands" would show it to a player in time.
- **The careful style does not win** on either of its two seeds: it stops building too early. **The hasty one does not win on one of three**, and stays at the debt limit there (`playtest.md`).
- **From year 8 on the purse is full**, up to 12,700 rings in year 20. Without the Needle there is nothing large to spend it on.
- `turn.*`, `herald.*`, `full.*`, `guide.*` and `knot.many_crafts.name` have no place in the core or the interface yet; they wait in the text files.
- `house_tier8` and `sun_needle` are recipes only: the first belongs into `house_lot.json` as a variant, the second to the monuments. Neither is wired into `own.json`.
- The first picture of a new town shows the entry flag at the edge of the map and no river. Missions with a far entry need a first view on the shelf; there is no value for it in a draft.
- The card of the opening letter has six goals; at 1280x800 its button is cut by the edge and has to be scrolled to, on the phone all fits. Seven still fit there exactly, eight would be too many.

- The yearly order speaks of Naveth and household ware in the interface (`ui` texts of mission 2). Here it is the valley, and tools.

## One test fails, outside these files

`pnpm test`: 3,688 pass, 2 fail, both in `tools/origin-check/src/check.test.ts` ("covers 100% of the built files" and its negative twin):

```
assets/origin-log/map-m06-kurem-dovar.jsonl:1: record "map.kurem_dovar" path "tools/drafts/missions/m06_copper_hills/map.json" matches no file
assets/origin-log/map-m06-kurem-dovar.jsonl:1: record "map.kurem_dovar" path "tools/drafts/missions/m06_copper_hills/layers.bin" matches no file
```

The files are there, and `pnpm origin-check` itself is green. The test copies a list of folders into a temporary root and `tools/drafts/missions` is not on it, so **every** draft whose map is
frozen by the documented command will fail it. The repair is one more entry in that list (`check.test.ts`, `realRoot`). It is not made here, because the file is read only for this task; the record was kept, because the README asks for it.
`typecheck`, `lint`, `origin-check`, `assets:lint` and `draft check` are green.

## Open questions, with a recommendation

| Question | Recommendation |
|---|---|
| Does the closed season start by the Needle alone? | No: by the Needle, but in year 14 at the latest, else a player who never builds never meets it |
| Is a quarry without tools stopped or slow? | Slow (40 %): nobody should lose a stone town to one bad year of copper |
| Should tools be sold to a caravan while the purse is at the debt limit? | Yes, as D_naveth_buys_wares now decides for baskets and pottery on `main`; the same must hold for tools |
| 1,500 people as a goal, or none? | None in the real mission: the bread question grows with the town by itself |
| Do name cords ever earn? | No; let them cost. They are the one thing the town makes for itself |
| Does the empty bed get a building of its own? | Not now. Allow gardens and trees on it; the Herald's line does the rest |
| Ten families a month or fourteen (PRD)? | 9 for this trial; 14 when two routes bring the bread |

## Names proposed (none is in `docs/naming-list.json`)

Kurem-Dovar, the partners and all people are canon. New are plain words and no proper names:

| Russian | English | Meaning |
|---|---|---|
| Обмен: чечевица (лён, кунжут, синий камень) | Exchange yard: lentils (flax, sesame, blue stone) | a yard at which tools are exchanged; goes when routes come |
| Уступ над рекой, Двор у дыма, Лучшая улица | The shelf above the river, A yard by the smoke, The best street | names of guide steps, not of places |

The knot's name, Many Crafts (Много ремёсел), is the PRD's.

## Lines worth a voice

Nothing is recorded and nothing is asked for. If a few are chosen, these carry the mission:

1. Tavela, `letter` and `turn.letter`: the needle that is kind to old fingers; the one time she went through the narrows.
2. Tulven, `turn.day`, `turn.thin`, `turn.met`: the hungry season told by what he sees.
3. Tulven, `herald.needle1` and `herald.needle4`: "nothing flows in these hills, so let something rise", and the boatman who moves his boat out of the shadow.
4. Tulven, `herald.bedEmpty`: what the town is when the first copper is gone.

## Originality checklist (`docs/originality-checklist.md`), gone through once for the whole batch

| # | Answer |
|---|---|
| 1 Made here | yes: recipes, map, data and texts are written or generated by this project's own code |
| 2 Origin records | `assets/origin-log/m06-kurem-dovar.jsonl` (eleven recipes, map parameters) and `map-m06-kurem-dovar.jsonl`; `pnpm origin-check` finds no error |
| 3 Prompts | no picture, sound or text of another work was used as input; no generating service was asked for media |
| 4 Names | no new proper names; the two groups of plain words above are for the coordinator to add or change |
| 5 Numbers | all in data, each with its line in `reasons.md`; taken from the PRD or measured with this project's settler |
| 6 Interface | none added; the card of the turn is described in words from PRD section 9's parts |
| 7 Style | `assets:lint` 0 errors; the contact sheet was looked at; letters are within 40 to 70 words, Herald lines within 8 to 25 |
| 8 Text in the Russian catalogue | in the draft's own file; no line holds a counted noun, so no plural forms are needed. `{from}`, `{to}` and `{month}` take month names in the nominative |
| 9 Structure of the rules | from the pillars: a tool with four uses, a store against a closed river, records as knots. Nothing here was modelled on a particular game |

## Joining the draft to the game

1. Build the rules in the order of `core-needs.md`: 1 and 2 (M4-06), 6 to 8 (M4-07), 3, 5, then 4.
2. Copy `map.json` and `layers.bin` to `packages/content/data/missions/m06_copper_hills/` and move the origin record's paths. Do not freeze anew: the hash is in `mission.json`.
3. Take `mission.json` over; set the real goals (Needle, Hearth 4, Many Crafts, 100 in tier 8); replace `visitors` by the two routes; delete the four exchange yards from `allowedBuildings` and `own.json`; raise the ceiling of families to the PRD's 14 and measure again.
4. Put the kinds of `tools/drafts/shared/later-kinds.json` that this mission uses into the content, with `own.json`'s `models` as rows of `modelTable.ts`; drop `changes.granite_quarry` once upkeep exists.
5. Move `house_tier8.json` into `house_lot.json` as variant `tier8` (the yard wall, the gate and the hearth's place already match) and `sun_needle.json` to the monuments with four slices.
6. Merge the texts: `full.letter` and `full.victory` replace `letter` and `victory`; the `turn.*` keys go with the event, `herald.*` with their causes.
7. Move the settler plan to `tools/settler`, and teach it two quarters before the bands for M4-14 are set.
8. Run the acceptance of `core-needs.md`, then `pnpm check`, then ten seeds, and compare with section 3 of `reasons.md`, by the real victory and not by the printed year.
