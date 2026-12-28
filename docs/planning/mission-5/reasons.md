# Orrin Marsh: a reason for every number

> The scripts and the played styles named here as `measure/` were part of the draft. They stand in the history of the repository, at commit `d2c2cea`,
> in `tools/drafts/missions/m05_thin_water/measure/`.

Everything below was measured or reckoned with this project's own data, generator and scripted settler. "PRD" is `docs/planning/prd.md`.
**S** marks a stand-in of today's core, **R** the real rule asked for in `core-needs.md`. The two are never mixed in one sum.

## 1. The goals, and why the trial goals are lower than the real ones

| | Real (R) | Trial (S) | Reason |
|---|---|---|---|
| Residents | 1,500 | **900** | The settler builds one row of streets along the plain, and an empty lot fills only if a well reaches it. Wells need groundwater, which ends 8 tiles from the plain. So about 110 lots of its plan can ever be lived in, and with courtyard houses the town stands between 850 and 1,100, whatever else is changed (section 9). A person can go round the marsh pockets and further along the bank; the scripted one cannot. 900 is what it reaches while still having to solve the mission |
| Fine houses | 200 in garden residences or better | **60 in painted houses or better** | Painted houses need two kinds of food, oil and a porch: the same claim on hands and stores, one step lower. Garden residences want beer, music and a desirability of 30 on top; in the best run 124 people lived in one for a season, in most none. (The draft frame leaves out the worship both tiers ask for, because the core has no Keepers yet) |
| The store | the knot Year in Store | **900 units of all food** | One unit is a year's food of one person, so the two goals say one sentence: *for everybody who lives here, a year in the stores*. Two granaries hold 1,200, and the fields bring about 330 in a Meagre and 500 in a Low year, up to 950 in a Generous one, always less than the grown town eats: it is met by several years of keeping, not by one good one |
| Memory | three knots | none | Tales, standing stones as a feast place and Nehiru are not in today's core |

The parallel drafts lowered their trial goals for the same reason; the real goals stay as the PRD gives them.

## 2. The map

Every value has its reason in `_note` of `packages/map-tools/data/missions/m05-orrin-marsh.json`. The measurements behind them:

| Bend: reach / half length / share of plain left | Valid of 48 | Jetty places (mean) | Verdict |
|---|---|---|---|
| 8 / 56 / 30 | 35 | 0 | the river never comes within reach |
| 12 / 70 / 20 | not all | 27 | the pinch is 3 tiles, a rim of rock closes the way to the fields |
| 12 / 70 / 30 | - | 9 | too few |
| 14 / 70 / 30 | 44 | - | good |
| **14 / 60 / 30** | **48** | **22** | kept: the plain's edge wanders 3 to 4 columns over 65 rows |
| 16 / 70 / 30 | 32 | - | edge wanders 16 columns, end streets without groundwater |
| 16 / 64 / 34 | - | 17 | the same |

**Why seed 47.** All 48 seeds were measured for level ground and sites; the twelve best were then played by the settler for two years, and the six below, which had a town by then, for eight years with up to three plans:

| Seed | 47 | 28 | 3 | 37 | 38 | 8 |
|---|---|---|---|---|---|---|
| People after 8 years (best plan) | **867** | 256 | 212 | 515 | 77 | 762 |

Seeds where the field road met rock or marsh at the row of the main street stayed at the founding families: with this settler a map is as good as the ground at one spot, so its verdict is about
that spot and not about a person's chances there. Seed 47 has 40 level places for a jetty, 337 for a carrier station, 29 for a reed camp, 117 for a clay pit, 84 for a silt yard and 8,000 and more for everything that has no site rule; the reference plan needs 4, 5, 2, 2, 0.

**Flood weights 35 / 35 / 22 / 8 / 0.** Out of 1,000 floods the two lowest bands are wet in all, the third in 650, the fourth in 300, the fifth in 80. A town meets its first Meagre year early and, on average, more than one year in three. Wild is 0: this is the mission of too little; too much belongs to a later one.
Two Meagre floods in a row happen by the draw alone within ten years in 57 towns of 100.

## 3. Money at the start

| Value | Reason |
|---|---|
| start 1,600 rings | the chain a newcomer builds first: 8 lots 80, a road of 40 tiles, 2 wells 40, stall 25, granary 80, 2 plots 64, watch post 30, reed camp 35, weaver 55, goods yard 80, court 70, healer 35, hall 300, reckoner 70, a first jetty 55: about 1,150. The rest, 28 %, is one mistake. With the 1,200 first planned the same list would leave 50 rings |
| debt limit -300, for food, water, health, craft and the hall only | as in mission 2, and the second most important number of this mission. It began at -800, meant as kindness, and was a trap: a town whose reed camp had fallen in ran 800 rings into debt on wages, the settler raised the tax to climb out, no house rises under a raised tax, and the town stood at 320 to 400 people for the rest of the game (seeds 5 and 6). At -300 the wages stop earlier and the way out is two months of tax, not two years: of the six games then tried with the kept plan none stood still like this. A jetty (55), a well (20) and the raising of a hall (150) or a reed camp (17) fit under it; not one lot, not one garden does |
| no allowance, no gift | the Council says so in the letter: this town wants to stop being sent things |
| steps, 2,250 rings in all | each is paid for something the mission asks anyway: people 40 / 100 / 250 / 500 / 900 (150, 200, 250, 300, 400), 20 baskets (200) for the first chain, 50 in brick houses (200) and 150 in courtyards (300) for the first tax, 300 units of food (250) for the first store. They fall about one a year |
| founding 12 families, at most 12 a month | as in Dalmuth's row of the PRD; the settler was never held up by it |
| tax: only the default step | today's core lets no house rise above the default tax; a run with the step one higher stayed at 200 people for good and was empty in year 9 |

## 4. Food, hands, goods, rings a year

One resident eats 1 unit a year and uses a quarter unit of each household good. Fourteen plots are what the plain near the town takes; their harvest is **measured**: 330 in a Meagre year, 495 in a Low one (24 and 35 a plot on average, 47 on the lowest band).

### With today's stand-ins (S)

| Residents | 375 | 750 | 1,500 |
|---|---|---|---|
| Plots | 4: 120 Meagre, 170 Low | 14: 330 / 495 | 14: 330 / 495 |
| Jetties, 60 each | 3: 180 | 5: 300 | 8: 480 |
| Groves, 34 each | 1: 34 | 4: 136 | 8: 272 |
| Bought | 0 | 180 | 180 |
| **Sum, Meagre / Low** | 334 / 384 | 946 / 1,111 | 1,262 / 1,427 |
| Eaten | 375 | 750 | 1,500 |
| Hands there are | 116 | 240 | 480 |
| Hands on food (4 a plot, 5 a jetty, 3 a grove) | 34 | 93 | 120 |
| All jobs, as the settler staffs a town | about 115 | about 245 | about 470 |
| Baskets, pots, oil used | 94, 0, 0 | 188, 140, 0 | 375, 375, 50 to 100 |
| Workshops for it (120 a year each) | 1 weaver | 2 weavers, 2 kilns | 4 weavers, 4 kilns, 1 press |
| Tax | 1,500 | 3,750 | about 10,000 |
| Wages (8 rings a worker) | 930 | 1,920 | 3,760 |
| Left for building, wear and grain | 570 | 1,830, less up to 1,080 for grain | about 6,200, less up to 1,080 |

At a quarter the town lives on a knife's edge in a Meagre year: that is the first lesson, small enough to be mended by one jetty. At a half it is comfortable, and what is bought goes into the store. At the whole the fields bring a third at best, and a Meagre year takes some 240 out of the store: with the stand-ins 1,500 people need more jetties or a bigger caravan, which is one more reason for the lower trial goal.

### With the real rules (R): the thin year of PRD 8.10, G7, on this map

| Source, 1,500 residents | First Meagre year | Second Meagre year, half the grain | Second year, a town that did nothing before |
|---|---|---|---|
| 3 plots on the two lowest bands, 67 each | 201 | 201 | 201 |
| 3 plots above the water, one yard's silt, 45 each | 135 | 135 | 69 (carry-over only, 23 each at most) |
| 8 jetties, 57 each (4 floors dry 240 of it) | 456 | 456 | 456 |
| Groves, 36 each | 8: 288 | 8: 288 | 0 |
| Bought | 450 (Dust or Sprout) | 450 of the 450 that is left | 450 |
| **Sum** | **1,530** | **1,530** | **1,176** |
| Eaten | 1,500 | 1,500 | 1,500 |
| What must come from the store | 0 | 0, but nothing is added either | 324, a bit more than two months |

The first Meagre year can be ended with 1,980 by buying all 900: that is the 450 that lie in the store when the second begins. So the halved quota does not starve a town; it takes away the *easy* answer, and whoever used the first thin year sees nothing of the second.
The 48 doses are the open point of this table: a back pocket of this map holds 24 to 34 marsh tiles, so one yard gathers that much in a Meagre year and up to 96 in a good one. The 48 need a second yard, or silt kept in the goods yard from a better year, which is the same lesson once more.

**Labour (R):** 24 on the plots, 4 at the silt, 40 at the jetties, 8 at the floors, 24 in the groves: 100 of 465. Hands are not what a thin year lacks; time is.

**The valley's share (R)** at 25 % takes about 3,400 of 13,500 at the goal and leaves some 2,300 a year after wages (3,960), grain (5,040) and exports (+1,150), by the PRD's paper sum. At the 40 % of Dalmuth the same town would be 250 short: this is why the share is lower here.

## 5. The neighbour (S: the caravan)

| Value | Reason |
|---|---|
| Dust and Sprout | the two sides of the yearly decision: blind and early, or knowing and late |
| 6 rings a unit | PRD's import price, about 5.6 with the route's cost spread over it |
| load 90, twice a year | the settler always buys the whole load, needed or not. Tried on seeds 2, 5 and 6: with 250 or 125 its purse stood at 0 to 5 rings for years, and seeds 2 and 6 stopped at about 800 people with no painted house; with 60 the people came and the store was full only in year 14 to 16; without any caravan the store never held more than 700. 90 lies between, on purpose: grain is an answer that has to be weighed against the next street. 180 a year is a fifth of what the trial town eats; the real route offers 900 of 1,500, bought by choice |
| from 600 residents, third year at the earliest | with 50 residents the settler spent the first rings on grain in place of jetties and stood still for two years: 498 people in year 6 against 711 without any caravan |
| buys baskets at 6, pots at 7; 200, +100 a visit, at most 600 | the trading steward's income: some 90 pieces a visit at most, a workshop's work of nine months |
| stay 36 days, wait 24 | as in mission 2 |

## 6. Buildings of this mission

| | S, today | R |
|---|---|---|
| Date grove, 50 rings, 3 hands | 34 a year from the first | nothing for two years, then 36 |
| Drying floor, 35, 2 hands | 60 fish to 60 dried fish, Stalk to Dust (until 2026-12-28 all year) | built |
| Sesame bed, 32, 4 hands (own.json) | 48 sesame a year; a plot grows only barley today | gone: a plot with the crop sesame |
| Carrier station within 10 tiles of the river, not 6 (own.json) | the plain is 17 wide; with 6 all stations stand at the bend and the end streets stay with bare wells | "river or marsh" would be better (core-needs 11) |
| Silt yard | its silt goes to a brickyard only; the settler builds none | the heart of the second answer |

## 7. Three stewards

Played by the settler with the plans in `measure/`, the floods of years 5 and 6 set to Meagre and year 7 to Low, seeds 1 and 2, up to 20 years; the two figures are the two seeds. The runs are told in `playtest.md`.

| Steward (`measure/<style>.json`) | Residents 900 | Painted houses 60 | Store 900 | All three | Where it is weak |
|---|---|---|---|---|---|
| **Stores**: a granary per 220 people, few empty lots (`careful`) | year 9.9 / 9.1 | 8.1 / 8.5 | 19.5 / 10.4 | **19.5 / 10.4** | one of two stood years at 300 to 600 in store: granaries hold a surplus and do not make one |
| **Trades**: craft early, no grove, no floor (`trader`) | best 855 / 886 | none | 18.7 / 10.5 | - | a quarter of the tax goes into grain, and it never has a painted house, though rings lie idle from year 9 on; the cause was not looked into |
| **Plants**: groves from 200 people, floors, buys nothing (`planter`) | 9.4 / 8.8 | 9.3 / 8.5 | best 600 | - | most people and finest streets of all, one full granary, and the settler never came to build a second |
| All three in measure (the kept plan) | 9.7 / 9.5 | 9.0 / 10.3 | 12.5 / 10.5 | **12.5 / 10.5** | |

No town was lost, none of the three makes the others pointless, and each fails at another goal: that is what the brief asks for. What it asks for and what the trial does **not** show is that
the trader and the planter get through alone within 20 years. The planter lacks one granary, which a person would see on the Stores page and build. The trader is played at half strength:
the scripted settler buys from a caravan of this kind and never sells to it, so the pots and baskets that are the trader's income earn nothing.

## 8. The settler's plan

| Value | Reason |
|---|---|
| eleven streets of 14 tiles across the main street, 0, 6, 12, 18 up and down, then 24, -30, -36 | 14 is as far as wells reach from the groundwater's edge; longer streets end on dry ground. Thirteen and fifteen streets of 17 gave a few more people in one seed and fewer in the others |
| 14 plots at most, two at the start, 55 % of the food from fields | a fifteenth finds no wet ground; a higher share makes it wait for bread that can never come |
| granary per 330, stall per 125, court per 200, healer per 130, carriers per 150, post per 26 lots | from the walkers' ranges; healers closer than in mission 2 because one missed round costs a brick house |
| jetties one per 60 to the third, then one per 80 | they feed the years 2 to 5 alone |
| groves from 350, floors from 800 people | with the stand-ins neither has to be early; under the real rules the first grove belongs into year 2 |
| porch from 500, one per 180; oil and sesame from 400; gardens one per 14, standing stones one per 26 residents | what painted houses need, begun one tier early |
| wells one per 32 residents | so that end streets get a well at all |
| reserve of 100 rings | with 60 a month's wages pushed the purse under zero in 1 to 4 years of a game; with 120 the settler would not raise a fallen reed camp for 17 rings, and no baskets were made |
| mender's yard from 170 people, right after the carriers | wear brings down the first camps, yards and halls in years 4 to 6. From 220 people and behind the kilns it came too late; before healers and jetties it took their hands |
| labourSlack 6 | how many more jobs than hands it dares. 20 and 40 ruined the town in its second year |
| trade "load" | takes what the purse bears; "need" bought nothing at all, because full larders count as food until the harvest |

## 9. Tried and thrown away

- **1,500 residents for the settler:** 34 random plans on this map with 5 to 15 streets, 4 to 18 plots and every service rate changed: best 1,126 in year 10, median 812. The cause is the watered ground, not food or money: one plan ended with 13,500 idle rings.
- **More jobs than hands, early:** bankrupt by year 2 or 3 every time.
- **Learning first among the sectors:** in two of three plans the town stopped at about 760 people.
- **The other order, craft last:** in three plans of three the town was empty in year 5.
- **A wood of rock at the pinch, a wider bend, a longer one:** section 2.
- **The caravan from the second year and for 50 people:** section 5.
- **Learning, pools and new streets a step earlier** (porch from 400 people, pool from 450, 180 empty places): one seed grew faster and never got its painted houses, two were empty by year 5 and 8. The same town in the hands of the kept plan won. Growth ahead of food and rings is how this mission is lost.
- **A second goods yard and a second reed camp early**, against the loss of the only one: more hands without more food; three of six seeds stood at about 800 people.
- **A mender's yard first of all** (from 120 people, before healers and jetties): it did save the halls, and it took the hands and the rings the first jetties needed; three seeds of six had empty stores for six years and more.
- **Highest house in the trial "painted"** with fewer gardens: the settler lays its garden beds only beside houses one tier under the highest, and without the plan's own beds no courtyard house was ever built; the town stayed at 748 people.
- **A stock of 1,500 for the trial:** met in year 13.7 in one run, with the town starving itself of gardens for it.

## 10. Ten seeds, as printed

`pnpm draft settle --mission m05_thin_water --seeds … --years 15`, in three processes; the lines are joined.

| seed | won in year | most people | lowest purse at a year's end | years ended in debt | years ended with empty stores |
|---|---|---|---|---|---|
| 1 | 13.5 | 1068 | -300 | 1 | 2 |
| 2 | 10.5 | 1100 | -300 | 2 | 2 |
| 3 | 9.2 | 950 | 0 | 0 | 0 |
| 4 | 11.5 | 1063 | -163 | 3 | 1 |
| 5 | 11.5 | 970 | -104 | 1 | 1 |
| 6 | 13.8 | 989 | -37 | 2 | 0 |
| 7 | 11.3 | 946 | -107 | 1 | 4 |
| 8 | 13.1 | 1001 | -300 | 7 | 1 |
| 9 | 12.5 | 1102 | -55 | 2 | 1 |
| 10 | 11.0 | 1020 | -284 | 2 | 1 |

| Ladder, mission 5 | Asked | Measured |
|---|---|---|
| Median year of the victory | 11 to 14 | 11.5 |
| Seeds won within 20 years | at least 9 | 10 |
| Towns lost | 0 | 0 |
| Years ended in debt, median | at most 2 | 2 |
| Years ended with empty stores from year 2 on, median | 1 to 3 | 1 |

One of them year by year, seed 5, won in year 11.5 (`need` is what the town eats in a year, `stored` what lies in the stores on its last day):

| year | flood | people | rings | stored | harvested | need | tiers | mood | employed | jobs |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | low | 113 | 366 | 34 | 94 | 43 | 49/64/0/0/0/0/0 | 78 | 32/34 | 37 |
| 2 | low | 238 | -104 | 0 | 185 | 204 | 20/95/123/0/0/0/0 | 88 | 73/74 | 78 |
| 3 | fair | 352 | 82 | 24 | 200 | 325 | 0/0/352/0/0/0/0 | 90 | 112/112 | 115 |
| 4 | meagre | 423 | 33 | 6 | 207 | 392 | 5/77/341/0/0/0/0 | 90 | 133/134 | 139 |
| 5 | low | 495 | 139 | 161 | 305 | 471 | 0/0/341/154/0/0/0 | 90 | 159/159 | 163 |
| 6 | generous | 716 | 0 | 236 | 556 | 604 | 9/28/357/322/0/0/0 | 89 | 199/231 | 199 |
| 7 | low | 829 | 2 | 471 | 608 | 790 | 0/0/429/400/0/0/0 | 90 | 259/269 | 259 |
| 8 | low | 876 | 5 | 715 | 563 | 863 | 0/32/396/448/0/0/0 | 90 | 284/284 | 286 |
| 9 | meagre | 929 | 405 | 789 | 341 | 901 | 10/55/514/336/14/0/0 | 89 | 299/300 | 306 |
| 10 | meagre | 932 | 831 | 802 | 303 | 955 | 0/138/352/442/0/0/0 | 88 | 301/301 | 322 |
| 11 | low | 950 | 1405 | 922 | 506 | 967 | 0/136/352/462/0/0/0 | 89 | 307/307 | 328 |
| 12 | meagre | 970 | 2344 | 962 | 331 | 967 | 0/128/374/322/146/0/0 | 89 | 313/313 | 333 |
| 13 | low | 944 | 3630 | 1132 | 513 | 978 | 5/109/385/445/0/0/0 | 90 | 305/305 | 334 |
| 14 | generous | 950 | 4372 | 1709 | 856 | 950 | 0/152/308/490/0/0/0 | 90 | 307/307 | 350 |
| 15 | low | 923 | 5234 | 1800 | 601 | 932 | 5/61/541/316/0/0/0 | 90 | 297/297 | 350 |
| 16 | generous | 959 | 5637 | 1800 | 872 | 952 | 0/80/459/420/0/0/0 | 90 | 310/310 | 371 |
| 17 | low | 962 | 6363 | 1800 | 601 | 954 | 10/80/396/476/0/0/0 | 90 | 311/311 | 368 |
| 18 | low | 959 | 7292 | 1800 | 547 | 946 | 0/96/387/476/0/0/0 | 88 | 310/310 | 368 |
| 19 | meagre | 935 | 7480 | 1800 | 339 | 950 | 5/157/385/280/108/0/0 | 89 | 300/301 | 362 |
| 20 | meagre | 645 | 6076 | 1800 | 303 | 730 | 15/608/22/0/0/0/0 | 88 | 200/200 | 359 |

**After the victory** eight towns of ten shrink to 620 to 750 people, in clay huts, between year 17 and 20, with full stores and mostly with a full purse. The reason was looked up in seed 1: nine houses in ten miss baskets, because the settler goes on opening workplaces (380 for 220 hands) and serves the reed cutters' camps after the porches, so they stand without a hand. Four of seed 8's seven years in debt lie there. It is the settler's order of sectors and does not touch the goals, but a person who stays long will meet the same rule: *more workplaces than hands closes the first link of a chain first.*

## 11. The same ten seeds on `main` of 2026-12-26

Same plan and same data as section 10, with the core of `ba4be04` and still the stand-in groves, 15 years. The rule of the real groves is not in this table.

| seed | won in year | most people | lowest purse at a year's end | years ended in debt | years ended with empty stores |
|---|---|---|---|---|---|
| 1 | 13.4 | 998 | -110 | 1 | 2 |
| 2 | - | 795 | -5 | 1 | 0 |
| 3 | 10.5 | 968 | -125 | 2 | 2 |
| 4 | 11.7 | 1099 | -43 | 1 | 3 |
| 5 | 11.7 | 966 | -127 | 1 | 3 |
| 6 | 14.7 | 983 | -95 | 3 | 0 |
| 7 | 9.7 | 1098 | -44 | 1 | 2 |
| 8 | - | 873 | -69 | 4 | 0 |
| 9 | - | 817 | -158 | 2 | 2 |
| 10 | 9.7 | 1133 | -44 | 1 | 2 |

Seven won in 15 years where section 10 has ten. Whether the other three win by year 20, and what in the newer core slows them, is not known.

## 12. Real groves, and why towns stood still (2026-12-28)

`measure/run.ts`, 20 years, seeds 1 to 10, on `main` of `4c0e2db`. Every row is ten towns. "In 15" counts victories before the end of year 15.

| what was played | won in 15 years | won in 20 | median year of those won |
|---|---|---|---|
| stand-in groves, the plan of section 10 | 7 | 7 | 11.70 |
| real groves, the same plan | 7 | 8 | 12.80 |
| real groves, the first one in year 2 and paid for before the clay pit | 5 | 9 | 15.60 |
| real groves, grain bought only for what lacks until the harvest (`trade: button`) | 2 | 7 | 16.50 |
| the two above together | 1 | 7 | 17.50 |
| **real groves, porches and stages beside the homes that lack them (the kept plan)** | 10 | 10 | 13.05 |
| the same rule for healers, carriers and courts as well | 8 | 10 | 13.35 |
| the kept plan with the first grove in year 2 (style `early`) | 7 | 10 | 15.05 |

**The cause of the lost victories** was looked up in seed 9, house by house: no courtyard house ever had a tutor, so none became a painted house. The strip in the middle of the streets was full, and
the settler put five porches side by side at the nearest free path, out of reach of every house that wanted them, where they also took fifteen hands. That is the settler's mistake and not the mission's balance.
The plan's lines may now say `nearHomes`: the building goes beside the path from which most homes without its service are within half a round, and is not built where it would reach none. No other plan uses it.

**What it does not say.** Ten towns a row are few, and one town changes a lot with a small change of plan: differences of one or two victories between rows mean nothing. Only seed 9 was looked at house by house.
Buying less grain made towns win later, because the store is a goal and 180 units a year is all the caravan brings. An early grove brings no victory sooner here (the ten towns won about two years later); it is meant for the pair of thin years, which is not built.

The kept plan, town by town:

| seed | won in year | most people | lowest purse at a year's end | years ended in debt | years ended with empty stores |
|---|---|---|---|---|---|
| 1 | 13.5 | 1002 | -110 | 1 | 2 |
| 2 | 12.0 | 1018 | -5 | 1 | 0 |
| 3 | 15.5 | 1031 | -125 | 2 | 3 |
| 4 | 12.5 | 1194 | -43 | 1 | 3 |
| 5 | 14.4 | 1056 | -127 | 1 | 3 |
| 6 | 15.5 | 1029 | -300 | 5 | 0 |
| 7 | 10.5 | 1053 | -47 | 3 | 4 |
| 8 | 15.9 | 1011 | -85 | 4 | 0 |
| 9 | 12.6 | 1016 | -158 | 1 | 2 |
| 10 | 10.6 | 1066 | -44 | 1 | 3 |

The ladder of section 10 is met: median year 13.05 (asked 11 to 14), 10 of 10 won, median 1 year in debt. The largest town had 1,194 people. Section 13 shows that grain is not what holds it there.

## 13. The river route in place of the caravan (2026-12-28)

`main` with mission 4, 20 years, seeds 1 to 10. Upper Nabet comes by boat in Sprout and in Dust, by the rules of mission 4 (`D_trade_routes`): 900 barley a year at 5 rings, 200 lentils at 6, and it buys 120 pots at 7; opening it costs 200.

| Value | Reason |
|---|---|
| load 450 | half of the year's barley on each visit, as `core-needs.md`, 6 asks |
| dock's room 900, here only | two loads, the proportion of `buildings/routes.json`. The shared 300 would refuse a third of one visit |
| the settler opens it at 450 people, buys barley up to one unit a head and 100 more | the town of that size begins to eat more than the plain gives in a Low year. Provisional |

| seed | won in year | most people | lowest purse at a year's end | years ended in debt | years ended with empty stores |
|---|---|---|---|---|---|
| 1 | 13.4 | 1056 | -110 | 1 | 2 |
| 2 | 10.5 | 1067 | -19 | 2 | 0 |
| 3 | 10.6 | 1097 | -282 | 3 | 5 |
| 4 | 11.5 | 1055 | -43 | 1 | 5 |
| 5 | 10.6 | 1027 | -127 | 1 | 3 |
| 6 | 13.6 | 1071 | -116 | 3 | 1 |
| 7 | 10.5 | 1033 | -47 | 3 | 4 |
| 8 | 16.5 | 1074 | -85 | 5 | 0 |
| 9 | 12.4 | 1031 | -158 | 1 | 2 |
| 10 | 9.6 | 1033 | -44 | 1 | 3 |

All ten won, median year 11.05, with the caravan 13.05: at the quick end of the band 11 to 14.

- **Grain is not what holds the town at 1,000 to 1,100 people.** With 900 units on offer the towns are no larger than with 180, and from about year 12 on rings and stores pile up. The settler says `noStreetLeft`: its plan has eleven streets and
  they are full of lots. Section 14 shows that a quarter of those lots stand empty for want of water, and that this is the limit.
- **Found on the way:** in a first run two towns of ten stood still with a full purse. The stage of the musicians, which no home could use yet, held back every line of the plan behind it, wells among them. A line with `nearHomes` no longer does.
- The halved quota of the second thin year is not built.

## 14. What holds the town at 1,000 people (2026-12-28)

**Lots without water, not streets and not grain.** In seed 4 the settler marks out 110 lots, and from year 9 on 27 of them stand empty, all 27 without water. A carrier's round is not counted for a lot nobody lives in
(`core-needs.md`, "An empty lot counts only wells"), so a street beyond the wells never gets its first family.

- **More streets do not help.** Seven trials with four more streets or with longer ones (seed 4 five times, seed 7 twice, `--plan`): five towns had 805 to 865 people at most, two had 894 and 904. All seven stayed below the 1,027 to 1,097 of section 13. The ground kept for streets is lost to the rest of the town.
- **With the carrier counted for an empty lot** the same plan grows further. This was an experiment in a scratch copy of the core and is **not in the branch**: the owner has not answered that question yet. The only other changes were `lots.max` 190 and
  `lots.withRings.vacancyBelow` 400; without the rule they changed nothing much in seed 4 (1,037 people). Twelve years, seed 4 fourteen:

| seed | most people, section 13 (20 years) | most people with the rule | all three goals by the end of the run |
|---|---|---|---|
| 1 | 1056 | 1283 | no, 596 of 900 grain |
| 2 | 1067 | 1321 | year 10.6 |
| 3 | 1097 | 1150 | no, 819 of 900 grain |
| 4 | 1055 | 1183 | year 11.6 |
| 5 | 1027 | 1195 | no, 892 of 900 grain |
| 6 | 1071 | 1236 | no, 492 of 900 grain |
| 7 | 1033 | 1301 | year 10.6 |
| 8 | 1074 | 1236 | no, 561 of 900 grain |
| 9 | 1031 | 1188 | year 12.5 |
| 10 | 1033 | 1293 | year 10.6 |

- **The ground holds 1,200.** Six towns of ten passed it at some time, the smallest best was 1,150, on the same 110 lots. 1,500 was reached nowhere.
- **A larger town fills its store later.** Five of ten had all three goals (still 900 people) in these runs, against seven of ten by the end of year 12 in section 13. A goal of 1,200 has to be measured over 20 years together with the grain goal.

## 15. Carriers water empty lots, and what "won" means in these tables (2026-12-28)

**A correction.** Up to section 14 "won in year" is the year in which the last goal was met for the first time. The game asks for all goals at the same moment, and the painted houses or the store often slip again, so the victory comes later. From here on `measure/run.ts` prints the
mission's own victory. With it section 13 reads: ten of ten won, median year 12.05, not 11.05. The tables of sections 1 to 12 were not run again.

The owner chose the rule for this mission only (`D_water_for_empty_lots`). The shipped settler plan, up to 20 years, trial goals 900 / 60 / 900:

| seed | won, without the rule | won, with the rule | most people with the rule | all goals at once with 1,200 people |
|---|---|---|---|---|
| 1 | 13.6 | 13.5 | 1292 | 13.5 |
| 2 | 10.8 | 12.6 | 1345 | 13.6 |
| 3 | 10.9 | 15.5 | 1191 | never |
| 4 | 12.2 | 12.6 | 1297 | 12.6 |
| 5 | 11.9 | 13.7 | 1220 | 17.2 |
| 6 | 15.1 | 16.4 | 1241 | 18.5 |
| 7 | 10.5 | 13.5 | 1267 | 14.2 |
| 8 | 17.4 | 14.9 | 1236 | 15.8 |
| 9 | 16.1 | 13.4 | 1274 | 13.5 |
| 10 | 10.4 | 12.5 | 1212 | never |

All ten are won either way, median year 13.5 with the rule. The towns are larger, eat more and fill their store later.

- **A goal of 1,100 people** would be met by all ten, and on the same day as 900: when the other goals hold, the town is that large already.
- **A goal of 1,200** would be met by eight of ten, years 12.6 to 18.5.
- **1,500**, the number of the design, was reached nowhere; the best town had 1,345.
- The last column counts the end of each day, so it can miss a goal that held for some hours. The settler did not know of the higher goal.
- A person places buildings worse than the settler, so a goal at the settler's edge would be hard.

## 16. A reserve in the granaries and silt on the fields (2026-12-28)

Goals 1,100 / 60 / 900, 17 years. Both columns play with the rules of works of mission 3, which the draft now has for the sake of silt (hands of the season among them). "With": the settler builds up to three silt yards from 400 people on, sends silt to the fields first, keeps 200 units in every
granary and opens the reserves when a tenth of the people have less than a month at home. "Without": the same plan with neither. The harvest is what was cut in years 7 to 12 together.

| seed | won, without | won, with | years ended with empty stores, without | with | harvest, without | with | all goals at once with 1,200 people, without | with |
|---|---|---|---|---|---|---|---|---|
| 1 | 13.4 | 12.5 | 2 | 2 | 2504 | 2966 | 17.2 | 12.5 |
| 2 | 10.6 | 12.5 | 1 | 0 | 3082 | 3501 | 11.5 | 12.5 |
| 3 | 15.8 | 12.4 | 6 | 4 | 2866 | 3482 | never | 12.4 |
| 4 | 13.0 | 11.6 | 4 | 4 | 3713 | 3860 | 13.0 | never |
| 5 | 11.6 | 10.6 | 3 | 3 | 2674 | 3360 | never | 13.8 |
| 6 | 17.5 | 15.6 | 1 | 1 | 2339 | 2757 | never | 15.7 |
| 7 | 10.7 | 11.6 | 6 | 6 | 3549 | 4020 | 12.1 | 11.7 |
| 8 | 15.8 | 13.6 | 0 | 0 | 2666 | 3113 | 16.4 | 13.6 |
| 9 | 12.6 | 13.1 | 2 | 2 | 3036 | 3554 | 14.8 | 14.1 |
| 10 | 10.8 | 10.4 | 3 | 3 | 3074 | 3647 | never | 10.9 |

- **Ten of ten are won either way**, median year 12.8 without and 12.5 with. Seven towns are earlier, three later. Ten towns are too few to call that a gain.
- **The fields give more:** 16 % over all ten, and more in every one of them.
- **A town of 1,200** is reached at the moment of victory or later by nine of ten, against six of ten without.
- **The reserve is hardly tested by this.** The years with empty stores are almost the same: they lie early, before a granary has 300 units to begin a reserve with. The lean years this rule is for come with the scripted pair (`core-needs.md`, 5).
- Not tried: another size of the reserve, silt without a reserve, a person's choices.

## 17. The drying season (2026-12-28)

The plan and the goals of section 16, "before" being its column "with". Now the floors work from Stalk to Dust, at 4 days a cycle, so that a season still gives 60 dried fish, and ask for fish only while the stores have 20 to give.

| seed | won, all year | won, five months | all goals at once with 1,200 people, before | after |
|---|---|---|---|---|
| 1 | 12.5 | 12.4 | 12.5 | 12.7 |
| 2 | 12.5 | 10.6 | 12.5 | 11.6 |
| 3 | 12.4 | 10.6 | 12.4 | 10.6 |
| 4 | 11.6 | 13.0 | never | never |
| 5 | 10.6 | 11.6 | 13.8 | 14.0 |
| 6 | 15.6 | 14.0 | 15.7 | 14.1 |
| 7 | 11.6 | 11.7 | 11.7 | never |
| 8 | 13.6 | 12.6 | 13.6 | 14.6 |
| 9 | 13.1 | 12.5 | 14.1 | 15.2 |
| 10 | 10.4 | 10.5 | 10.9 | 15.9 |

- **Ten of ten are won**, median year 12.05 against 12.45. Four towns are earlier by a year or more, two later by as much: chance, not the rule.
- **1,200 people** with all goals: eight of ten against nine.
- The harvest of the fields is the same, as it should be.
- The settler builds its floors from 800 people on, so the thin early years do not test them. Tried and dropped: 8 days a cycle, which halves the dried fish of a floor; that run was stopped before it was read.

## 18. The pair of thin years (2026-12-28)

The plan and the goals of section 17, "before" being its towns. Now the pair comes as `core-needs.md` 5 says, with Upper Nabet selling half in the second year.

| seed | won, before | won, with the pair | thin years | the second one | all goals at once with 1,200 people, before | after |
|---|---|---|---|---|---|---|
| 1 | 12.4 | 13.7 | 6 and 7 | met | 12.7 | 13.8 |
| 2 | 10.6 | 10.6 | 6 and 7 | met | 11.6 | 11.6 |
| 3 | 10.6 | 11.6 | 7 and 8 | missed | 10.6 | 13.5 |
| 4 | 13.0 | 11.5 | 6 and 7 | missed | never | never |
| 5 | 11.6 | 11.6 | 7 and 8 | missed | 14.0 | 11.6 |
| 6 | 14.0 | 12.5 | 6 and 7 | met | 14.1 | 12.5 |
| 7 | 11.7 | 11.6 | 5 and 6 | met | never | 11.6 |
| 8 | 12.6 | 13.5 | 7 and 8 | missed | 14.6 | 14.8 |
| 9 | 12.5 | 11.4 | 7 and 8 | missed | 15.2 | 11.5 |
| 10 | 10.5 | 10.9 | 5 and 6 | met | 15.9 | 11.8 |

- **Ten of ten are won**, median year 11.6 against 12.05. Four towns are later by up to 1.3 years, four earlier by up to 1.5, two the same. The pair itself does not speed anybody up: the script also changes other floods, since two Meagre years in a row outside the pair are no longer possible.
- **Half of the towns come through the second year** with nine tenths of the people fed, half do not. All four towns whose pair ends in year 8, when they have 800 to 1,000 people, miss it, and one of the six earlier ones. Nobody loses the town by it.
- **The settler does nothing about the news.** It keeps its 200 units in a granary and puts silt on the fields as in any year; it neither stores more nor stops inviting neighbours. A person who listens should do better. This is a guess: nobody has played it.
- 1,200 people with all goals: nine of ten against eight.

## 19. Nehiru and all four Keepers (2026-12-28)

"Before" are the towns of section 18, which had no Keepers at all. Now four shrines may be built, homes from the painted house up ask for them, and the plan builds them, brings their offerings and holds feasts.

| seed | won, before | won, with the Keepers | the second thin year, before | after | all goals at once with 1,200 people |
|---|---|---|---|---|---|
| 1 | 13.7 | 13.4 | met | met | 14.2 |
| 2 | 10.6 | 11.6 | met | met | 11.6 |
| 3 | 11.6 | 15.1 | missed | missed | never |
| 4 | 11.5 | 15.5 | missed | met | never |
| 5 | 11.6 | 14.6 | missed | met | 14.6 |
| 6 | 12.5 | 13.0 | met | met | 13.0 |
| 7 | 11.6 | 13.5 | met | met | 14.3 |
| 8 | 13.5 | 17.4 | missed | met | 17.4 |
| 9 | 11.4 | 13.8 | missed | met | 15.2 |
| 10 | 10.9 | 12.2 | met | missed | never |

- **Ten of ten are won in 17 years, but later:** median year 13.65 against 11.6. Nine towns are later, by 0.5 to 4 years. The Keepers cost hands, rings and food, and what they give back does not make up for it in the settler's hands. Seed 8 wins only in year 17.
- 1,200 people with all goals: seven of ten against nine.
- **The second thin year** is met by eight of ten against five. One run a seed; it may be chance as well as the later growth.
- **When the shrines come matters.** A first plan built them from 200 people on, with a field of lentils from 330 and feasts from a purse of 150: eight of ten won. In seed 8 the lentils took the place of a grain field, the harvest of year 5 was 171 instead of 300, and the town stayed in debt with 440 people. Now Ummelu's comes at 400, Kesti's at 450, Dovar's at 550, Nehiru's at 650, the lentils at 700, and a feast needs 800 rings.
- Nehiru is the last and is often neglected: in most towns the first answers cost cords, up to silence. In four towns Nehiru ends with five cords, in one with four.

**A town that never reconciles its Keepers** (`--silent`: no cord at the start, no share of homes is enough, no feasts; the toll of 5 % and the mood last for the whole run). The bound of `keepers.md` 2.4 is that no such town is lost.

All ten towns live through 17 years, some ten of them with silent Keepers. From year 10 on none has fewer than 860 people. Six of the ten still win (years 12.4 to 17.5); in the other four the goals are not met in time. So the bound holds with 5 %, and the silence is felt.

## 20. Which goals can be reached (2026-12-28)

The towns of section 19 again, with other goals laid over the mission (`--mission`). The core knows every kind of goal the plan names; what is open is the numbers.

| goals | towns won in 17 years |
|---|---|
| 1,100 residents, 60 in painted houses or better, 900 food in store (today's) | 10 of 10, median year 13.65 |
| 1,100 residents, 100 in painted houses or better, the knot Year in Store tied | 6 of 10, in years 14.0 to 16.1 |
| 1,500 residents, 200 in garden residences or better, Year in Store, three knots of Memory (PRD) | none: see below |

- **1,500 residents:** the largest numbers of people in the towns of section 19 are 1,197 to 1,307, in one 1,134.
- **Garden residences:** seven towns of ten never have anybody in one; the best has 88 people. They ask for two Keepers since Nehiru came, but there was nobody in them before either.
- **Memory:** the mission has two knots of that strand, Heard and Feast Days, so three cannot be tied before more knots exist.
- **Year in Store** is tied in eight towns, between years 11.8 and 14.7, and never in seeds 5 and 8. In seed 4 it is tied but not at the same time as the other two, in seed 10 the painted houses stop at 94.
- The settler does not store on purpose for the knot. A person who does should reach it sooner; this is a guess.

## 21. The mission in the game (2026-12-28)

The same ten seeds and 17 years, with the mission joined into the game (`D_mission_5`). Three things differ from section 19: sesame is a crop of a plot (one plot from 400 people on) in place of the draft's bed,
lentils leave 60 % of the ground's strength as in missions 3 and 4, and there are no brickyard, quarry and block yard to build.

| seed | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| won on day | 2,983 | 3,229 | 3,033 | 2,793 | 3,001 | 3,556 | 2,744 | 3,817 | 3,245 | 2,506 |
| most residents | 1,249 | 1,232 | 1,257 | 1,232 | 1,240 | 1,192 | 1,236 | 1,282 | 1,257 | 1,179 |

- **Ten of ten are won**, between years 10.4 and 15.9, median 12.6 against 13.65. One run a seed; why it is a year sooner was not taken apart.
- No command was refused and no rule of the simulation broken. (Seed 1 was played to its victory, and over 14 years for the crowd.)
- **The crowd:** in seeds 1, 2 and 5, played for 14 years, the picture has 240 people at most, which is the bound (80 % of the cap of 300). The townspeople give way before it is passed.
