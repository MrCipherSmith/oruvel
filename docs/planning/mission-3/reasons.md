# Tehal: the reason of every number

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26). What was built, what changed and the measurement on the
> real rules are in `docs/planning/decisions.md`, `D_works` and `D_mission_3`.

Files: `mission.json` (M), `own.json` (O), `settler-plan.json` (S),
`packages/map-tools/data/missions/m03-tehal.json` (its `_note` has a reason for every map value).
None of the numbers comes from another game. "Settler" is the scripted settler of this repository.

## 1. Values

| Value | Where | Reason |
|---|---|---|
| start purse 1,200 | M | Mission 2 starts with 800 and its players waited for rings in years 1 and 2. The brief wants a kinder start. 1,000 was tried first: the settler fell into debt in two of the first three years. 1,200 leaves one small debt at the end of year 2, when the hall has just been paid for |
| debt down to −500 | M | mission 2: −300. A first street of tier 3 needs five buildings of 275 rings together, so an empty purse can still finish one. Lowest purse seen: see the table |
| debt only for food, water, health, reeds, baskets, court, hall, reckoner | M | everything that leads out of debt; nothing that belongs to the stair |
| low purse notice at 150 | M | one month and a half of wages of a town of 200 |
| no gift, no council grain, wages paid by the town | M | taxes were learnt in mission 2 |
| payment 40 residents: 150 | M | comes in the first summer; the first payment is for people, not for a chain |
| 120 residents: 200 | M | falls due when the hall (300) is wanted |
| 60 in brick cottages: 200 | M | pays about for the goods yard, the court and the healer that made them possible |
| 6 chalk blocks: 200 | M | the quarry and its yard cost 210: the Council pays them back when the first blocks lie there |
| 60 in courtyard houses: 250 | M | carriers, pit and kiln cost 170 to 230 |
| 30 bricks: 250 | M | the first stage's bricks, half of the stair |
| flood weights 0 / 25 / 45 / 25 / 0 | M | Low is common enough to be known before the turn; Meagre and Wild belong to missions 5 and later. The first flood is Fair: nobody learns a map in a bad year |
| 12 founding families, at most 10 a month | M | as in mission 2 |
| goal 750 residents (real: 900) | M | section 4 |
| goal 60 in painted houses (brief: 100) | M | 4 lots of 18: the first painted street, which needs all three chains at once. With 100 the settler won between year 10 and 12 or not at all, because its carriers miss a third of the houses |
| goals 60 bricks, 24 chalk blocks | M | the stair's own amounts (PRD 8.6) |
| goal two Hearth knots | M | the brief's. Clean Cups and Tended come by themselves in a cared-for town; the goal is there to be kept, not to be waited for |
| plots of 3x6 | M, S | the strips of one height on this plain are three tiles wide, so a 4x4 seldom fits |
| own kinds `lentil_plot`, `sesame_plot` | O | the core sows a plot's first crop only. They are the flood plot with another first crop, and go when the crop can be chosen (`core-needs.md` 7) |
| settler sows own plots within 8 tiles of the river | O | without it the settler puts them on dry ground beside a road, where they bring nothing |
| 180 % of the food needed, 5 plots at the start | S | on this narrow plain one or two of the first plots lie too high for a Fair flood and bring almost nothing: with 3 plots and 130 % the towns played starved in year 3 |
| at most 11 barley plots | S | more plots took the hands of the reckoners, and tax collection broke down. 9 left the larders empty from year 8, 16 slowed the town by a year |
| main street on row 75 | S | the lip nearest to both the southern fields and the cut bank. Rows 80 to 86 gave better fields and 616 people in year 5, and then stopped at 575 to 715: no level river place within a carrier's round |
| one jetty at 230 residents, a second later | S | before the pots, so that the second food is there when it is needed |
| a goods yard for every 200 residents, one silt yard | S | section 5, "the full yard" |
| spare rings of 150 and lots only below 18 free places | S | a larger offer of homes in year 1 brought people who found no food |

The later kinds (`tools/drafts/shared/later-kinds.json`) were used as they are. No value of the core was changed.

## 2. Sums on paper

A year has 10 months. One resident eats 1 food and uses 0.25 of each household good a year. A plot of 3x6
on good ground gives 76 barley at 70 % fertility (measured on the best places: 95 to 108), lentils 63,
sesame 50. A jetty gives 60 fish. Wages: 8 rings for ten workers and month. Tax at the middle step, 85 % collected.

| | 225 residents | 450 | 900 |
|---|---|---|---|
| Homes | 125 in tier 2, 100 in tier 3 | 40 / 330 / 80 in tiers 2 to 4 | 480 / 300 / 120 in tiers 3 to 5 |
| Plots (barley, lentils, sesame) | 4 / 0 / 0 | 7 / 1 / 0 | 9 / 3 / 1 |
| Jetties | 1 | 2 | 3 |
| **Food** made / eaten | 364 / 225 | 715 / 450 | 1,053 / 900 |
| **Hands** there / wanted in summer / in winter | 70 / 89 / 69 | 144 / 166 / 126 | 292 / 307 / 242 |
| **Baskets** wanted / made at most | 25 / 120 | 102 / 120 | 225 / 225 |
| **Pots** wanted / made | 0 / 0 | 20 / 120 | 105 / 120 |
| **Lamp oil** wanted / made (from sesame) | 0 | 0 | 30 / 50 |
| **Rings** a year: tax, wages, left | 637, 632, 5 | 1,878, 1,168, 710 | 4,488, 2,196, 2,292 |

What the table says: at 225 people the town just carries itself, so the payments of the Council build the second
quarter; at 450 the year has room for one new chain; at 900 the reeds are the narrow place, because the
brickyard and the weavers share them. A third camp or bricks from clay with fewer baskets is the choice.
A Low year at 900 takes the two upper steps: about 40 % of the barley, 270 food, four months for everybody without a store.

### The year of the hands

Hands wanted, month by month, with the works of the stair that today's core knows (quarry, block yard,
brickyard) but without a lodge. Shrines counted with two workers, silt yards with four in their two months.

| Hands wanted | Firstwater | Brim | Ebb | Mudfoot | Sprout | Stalk | Ear | Sickle | Thresh | Dust |
|---|---|---|---|---|---|---|---|---|---|---|
| 300 residents, 93 hands | 77 | 77 | 77 | 102 | 102 | 102 | 102 | 102 | 77 | 77 |
| … left for the stair | 16 | 16 | 16 | **-9** | **-9** | **-9** | **-9** | **-9** | 16 | 16 |
| 600 residents, 190 hands | 180 | 180 | 180 | 229 | 229 | 225 | 225 | 225 | 180 | 180 |
| … left for the stair | 10 | 10 | 10 | **-39** | **-39** | **-35** | **-35** | **-35** | 10 | 10 |
| 900 residents, 292 hands | 246 | 246 | 246 | 319 | 319 | 311 | 311 | 311 | 246 | 246 |
| … left for the stair | 46 | 46 | 46 | **-27** | **-27** | **-19** | **-19** | **-19** | 46 | 46 |

Where they work, at 300 / 600 / 900 residents:

| Work | 300 | 600 | 900 |
|---|---|---|---|
| Fields (Mudfoot to Sickle) | 25 | 45 | 65 |
| Jetties | 5 | 10 | 15 |
| Carriers | 5 | 15 | 25 |
| Healers, watch, menders | 13 | 25 | 34 |
| Hall and reckoners | 18 | 26 | 34 |
| Granaries, yards, stalls, courts | 26 | 46 | 65 |
| Reeds and baskets | 10 | 20 | 20 |
| Clay and pots | 0 | 12 | 12 |
| Oil and tutors | 0 | 0 | 11 |
| Quarry and block yard | 0 | 16 | 16 |
| Brickyard | 0 | 6 | 6 |
| Shrines | 0 | 4 | 8 |
| Silt (Mudfoot, Sprout) | 0 | 4 | 8 |

One lodge wants 18 hands of its own. At 300 it lacks 2, at 600 it lacks 8, at 900 it is filled and 28 are left, who are
one and a half extra crews. So the stair is slow for a small town and quick for a large one, but the goal of 900 people
wants the same summer hands. The squeeze sits in **Mudfoot and Sprout**, where silt and sowing meet.

### The first money

Road 40 tiles 120, five plots 180, granary 80, well 20, six lots 60, stall 25, watch post 30: **515** rings to feed a first street.
Reeds, weaver, goods yard, court, healer: 275. Together **790 of 1,200, a third is left.** Then come the payments of 150 and
200, and the hall with one reckoner takes 370. Wages of the first year are about 90. So the hall is bought from 670
rings, and about a quarter of the first purse (300) is left if the player does not build a second street at the same time. The
settler does, and that is its small debt of year 2.

## 3. Measured: the settler over seeds 1 to 10

`pnpm draft settle --mission m03_keepers_hill --seeds … --years 12`, in three processes, tables as printed:

```
--seeds 1,2,3,4
all seeds
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 1    │ '9.9'       │ 847         │ -172                         │ 2                   │ 0                             │
│ 1       │ 2    │ '10.8'      │ 825         │ -108                         │ 2                   │ 1                             │
│ 2       │ 3    │ '9.4'       │ 840         │ -73                          │ 1                   │ 3                             │
│ 3       │ 4    │ '10.9'      │ 811         │ -114                         │ 1                   │ 0                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘

--seeds 5,6,7
all seeds
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 5    │ '10.2'      │ 858         │ -52                          │ 1                   │ 2                             │
│ 1       │ 6    │ '8.3'       │ 784         │ 8                            │ 0                   │ 0                             │
│ 2       │ 7    │ '10.5'      │ 828         │ -121                         │ 1                   │ 0                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘

--seeds 8,9,10
all seeds
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 8    │ '10.0'      │ 844         │ -156                         │ 1                   │ 0                             │
│ 1       │ 9    │ '9.5'       │ 801         │ -19                          │ 2                   │ 0                             │
│ 2       │ 10   │ '10.3'      │ 852         │ -119                         │ 2                   │ 0                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘

m03_keepers_hill, seed 1
┌─────────┬──────┬────────────┬────────┬───────┬────────┬───────────┬──────┬────────────────────┬──────┬───────────┬──────┐
│ (index) │ year │ flood      │ people │ rings │ stored │ harvested │ need │ tiers              │ mood │ employed  │ jobs │
├─────────┼──────┼────────────┼────────┼───────┼────────┼───────────┼──────┼────────────────────┼──────┼───────────┼──────┤
│ 0       │ 1    │ 'fair'     │ 101    │ 127   │ 110    │ 170       │ 41   │ '39/62/0/0/0'      │ 80   │ '30/30'   │ 32   │
│ 1       │ 2    │ 'fair'     │ 203    │ -172  │ 139    │ 299       │ 172  │ '0/93/110/0/0'     │ 90   │ '62/64'   │ 62   │
│ 2       │ 3    │ 'fair'     │ 242    │ 21    │ 191    │ 291       │ 225  │ '0/0/242/0/0'      │ 89   │ '76/77'   │ 76   │
│ 3       │ 4    │ 'fair'     │ 332    │ -29   │ 247    │ 336       │ 270  │ '20/48/264/0/0'    │ 90   │ '99/105'  │ 99   │
│ 4       │ 5    │ 'generous' │ 413    │ 168   │ 481    │ 614       │ 395  │ '0/8/405/0/0'      │ 90   │ '132/132' │ 137  │
│ 5       │ 6    │ 'low'      │ 519    │ 169   │ 580    │ 564       │ 462  │ '35/8/286/190/0'   │ 89   │ '165/167' │ 167  │
│ 6       │ 7    │ 'low'      │ 640    │ 649   │ 560    │ 529       │ 592  │ '20/101/239/280/0' │ 89   │ '206/206' │ 208  │
│ 7       │ 8    │ 'fair'     │ 765    │ 1755  │ 420    │ 636       │ 719  │ '0/104/418/207/36' │ 90   │ '226/246' │ 226  │
│ 8       │ 9    │ 'generous' │ 826    │ 3697  │ 420    │ 769       │ 808  │ '0/0/451/375/0'    │ 90   │ '237/268' │ 237  │
│ 9       │ 10   │ 'generous' │ 847    │ 5975  │ 372    │ 792       │ 841  │ '0/0/385/408/54'   │ 90   │ '237/275' │ 237  │
│ 10      │ 11   │ 'low'      │ 790    │ 8480  │ 187    │ 562       │ 837  │ '0/80/374/336/0'   │ 89   │ '237/255' │ 237  │
│ 11      │ 12   │ 'fair'     │ 828    │ 10417 │ 121    │ 642       │ 792  │ '0/0/528/210/90'   │ 89   │ '237/267' │ 237  │
└─────────┴──────┴────────────┴────────┴───────┴────────┴───────────┴──────┴────────────────────┴──────┴───────────┴──────┘
┌─────────┬────────────────┬─────────┬──────┬──────────┐
│ (index) │ goal           │ atLeast │ best │ metOnDay │
├─────────┼────────────────┼─────────┼──────┼──────────┤
│ 0       │ 'population'   │ 750     │ 868  │ 1820     │
│ 1       │ 'housing_tier' │ 60      │ 108  │ 2140     │
│ 2       │ 'stock'        │ 60      │ 600  │ 1667     │
│ 3       │ 'stock'        │ 24      │ 24   │ 1669     │
│ 4       │ 'strand'       │ 2       │ 2    │ 600      │
└─────────┴────────────────┴─────────┴──────┴──────────┘
```

| Ladder, mission 3 | Wanted | Measured |
|---|---|---|
| median victory | year 8 to 10 | 10.1 (the first day of the game is 1.0, so: early in year 10) |
| won within 20 years | 10 of 10 | 10 of 10 within 12 years |
| towns lost | 0 | 0 |
| years ended in debt, median | at most 1 | 1 |
| years ended with empty stores from year 2, median | at most 1 | 0 |
| decisions at once | 2 | 2 by design: the hands and one new building |

"won in year" is the day on which the last goal was met **for the first time**. The simulation itself declares victory when all
goals hold on the same day. A second run over 14 years gave that day for
all ten seeds: 9.9, 10.8, 9.4, 8.6, 10.2, 8.3, 10.5, 10.0, 9.5, 10.3, median 9.95. Nine are the same as in the table; seed 4 won earlier, in
year 8.6, although the table's daily look first saw 60 people in painted houses in year 10.9. The
two look at different moments of a day; that is the probable reason, it was not followed up.

The lowest purse at any year's end is −172. The median is at the slow edge of the ladder: the settler has less wit than
a player with water (section 5), so a person should be faster, not slower. This is a judgement; nobody has played it yet.

## 4. Why the trial goal is 750 and not 900

In all seeds the settler fills up at 784 to 858 people at a year's end, with 877 as the best single day in fourteen years, whatever the seed or plan. What the homes lacked in seed 6, year 9 (an earlier run),
out of 68 inhabited lots: carried water 42, second food 14, a finer street 14, baskets 11, pots 4. The ground is not the limit:

- places for the carriers' station at the river: 43, and the town uses 4;
- food on paper for 900: 9 barley plots, 3 lentil, 1 sesame, 3 jetties, all on the plain of 1,119 tiles;
- level ground for lots: more than 6,000 tiles.

The settler's own habits are: it lays all streets round one main row, digs wells only within 16 rows of it, puts carriers where the
round does not reach the far street, goes down to the plain by one or two roads, and never moves anything. 900 therefore stays the
real goal, 750 is what this measure can vouch for. **That a person reaches 900 is not proven here.**

`pnpm draft ground` on seed 229 against the reference plan (places wanted at least twice; free / level places):

| Building | Plan | Level places |
|---|---|---|
| fishing jetty, carriers' station (share the bank) | 2 + 4 | 43 |
| clay pit | 1 | 137 |
| reed camp | 2 | 12 |
| silt yard | 1 | 76 |
| chalk quarry | 1 | 129 |
| goods yard | 5 | 4,746 |
| hall | 1 | 4,578 |
| lots, workshops, others | 63 and less | over 5,800 |

## 5. Tried and thrown away

**Maps.** 24 and more candidates for each set of parameters; seeds 163, 245 and 95 were frozen and dropped.

| Tried | What happened |
|---|---|
| a terrace that climbs a step a tile all the way | lots and streets find no level ground |
| a plain falling a step every two tiles | plots at most 3 tiles wide |
| the bend in the middle of the map (50 %) | no field within the settler's reach of the town |
| the bend at 27 % | a broad southern plain, 781 people by year 7, but the carriers 20 tiles away: no tier 4 |
| the bend at 38 % | 273 of 330 seeds valid, 11 with at least 20 level river places and chalk within 19 to 34 tiles. All 11 were played five years (people): 89: 627, **229: 621**, 177: 595, 31: 593, 236: 579, 82: 554, 67: 525, 241: 523, 289: 511, 63: 495, 224: 492 |
| the bend at 43 % | 269 of 330 valid, 13 through the filter, 8 played for eight years, the best 777 people: nothing gained |

Of 89, 229 and 31 the pictures were looked at. 229 was taken for one reason of play: its chalk hill lies straight east of the
stair's place, so the stone comes through the town and everybody sees it.

**Numbers.**

| Tried | What happened |
|---|---|
| purse 1,000 | debt in two of the first three years |
| 3 first plots, 130 % of the food | two of them on dry ground: hunger in year 3 |
| main street on rows 80 to 86 | 616 people in year 5, then stuck at 575 to 715 |
| up to 24 or 16 barley plots | the field hands are missing in the reckoners' offices, or the town grows a year slower |
| at most 9 plots, no jetty before 400 people | larders empty from year 7 to 10 |
| jetties last in the chain | second food too late, no painted house |
| **the full yard:** three goods yards, two silt yards | from year 9 on 450 bricks, 250 silt and 400 reeds filled all yards. The weaver could not deliver, whole streets fell from tier 3 to tier 2, and 770 people became 544. Four of ten seeds did not win. Five yards and one silt yard: no fall in any seed |
| 100 residents in painted houses | victory in year 10.6 to 12.2 in the slow seeds |
| roads to the map's entrance | 250 rings for nothing: families walk over open ground |

"The full yard" is the most useful find for players: hence the guide step `guide.m03.stores`, the purpose text of the yards, and a
proposal in `core-needs.md`.
