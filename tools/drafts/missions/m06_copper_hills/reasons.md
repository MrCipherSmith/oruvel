# Kurem-Dovar: reasons and measurements

Sources in short: **PRD** the specification, **CM** `docs/planning/campaign-mechanics.md`, **run** measured with the scripted settler
on this draft, **M2** kept from mission 2 because nothing here asks for another value.

## 1. The numbers

### mission.json

| Value | Number | Reason |
|---|---|---|
| start funds | 2,400 | CM row 6. First spend: 12 lots, 2 wells, 2 plots, granary, stall, street (about 600), then diggings and smith (260), yard (80): 940, and wages for a year (100). At 1,500 and 1,800 two seeds of ten died in debt (run): a third of the purse has to be left when the first tools leave the town |
| start day | 1 Mudfoot | M2: the first field work begins at once |
| debt limit | -600 | a third of the PRD's -900 for 1,800 people would be -325; twice that, because wages of a grown trial town are 140 a month |
| rescue gift | 600, once | fills the debt exactly. Without it a young town at the limit can buy no bread and never comes back (run, seed 1): the ladder's "way back" |
| debt only for | wells, food, care, baskets, stores, diggings, smith, jetty | what a town in debt needs to earn again; nothing that only makes it finer |
| deeds paid by the Council | 40 people 150; 10 tools in store 250; 150 people 200; 100 people in tier 3 250; 150 in tier 4 300 | 1,150 in all, half a purse, each at the moment when the next chain is to be paid. The tools are the one that teaches the mission: it pays the smith back at once |
| families a month | 9 at most | PRD ceiling for this mission is 14 for 1,800 people. 14 outran the food, 8 and 5 kept the town small while its fixed costs stayed, and it sank into debt in years 3 to 5 (run) |
| founding families | 12 | M2 |
| flood weights | 8/20/45/22/5 | M2; the fields matter less here, so the river's moods need no new values |
| valley's order | tools only, from year 2; 90, +10 to 120, not under 30; at 80 % | 80 % is the PRD's export price. 90 is three quarters of a smith's year. With pottery and baskets in the order as well the houses lost their mats (run) |
| caravan | Stalk of year 1, then Firstwater, Sprout, Ear, Thresh; 8 days' wait, 16 days' stay; from 30 people | a land route has 5 visits (PRD); 4 leave one gap a year in which the store counts. The first comes early, so that a player sees what bread costs before needing it |
| its barley | 6 rings, a load of 220, 20 as a gift | base price 4 at 140 % is 5.6. 4 x 220 = 880 a year: more than a town of 650 eats, so the purse is the limit and not the donkeys |
| what it buys | tools 22, pottery 9, baskets 8, linen 14 | 80 % of the base prices |
| its purse | 300, and it does not grow | with +100 a visit to 900 a town that sells its surplus is paid up to 3,600 rings a year and has nothing left to decide; 300 is about 13 tools a visit |
| goal: people | 650 | the scripted town reaches the end of its wells there (56 lots). The brief's 1,500 is right for a player with several quarters; see section 5 |
| goal: 100 in tier 5 | 100 | the brief's hundred, one street, in the best tier the script can keep up. Tier 8 needs the School and the House of healing as real rules |
| goal: granite 20 | | blocks for the Sun Needle (PRD 8.6). The 15 tools that stood beside it were taken out: every two blocks have already used up a tool, and all goals must hold at one moment, so the goal paid the player for keeping tools that the mission asks to spend (section 4) |
| goal: lentils 300 | | the closed season is four months: 650 people eat 260 in it; and a little to spare. A store is what the turn asks for |
| goal: Hearth 2 | | tended and full larders. Clean cups needs carried water for 90 %: out of the script's reach (its southern streets), not out of a player's |
| goal: River 2 | | two of three: black ink (two years in gain), busy hands, a year in store. The proof that the town lives by its hands and not by the first purse |
| knots of the mission | with year in store | it is easy at the start (ten months of food for a founding town are in one granary, so River 2 is first met in year 1), and that does no harm: the victory asks for all goals at one moment, with 650 people. With only two knots on the strand both had to hold at once, and one month of open jobs undid the victory |

### own.json

| Value | Number | Reason |
|---|---|---|
| exchange yards | 70 rings (blue stone 90), 3 hands, 2x2 | a landing is cheaper than a workshop and holds fewer hands; the price stands for the opening of a route |
| lentils | 1 tool for 8, every 8 days | a tool sells for 22, 8 lentils at 140 % cost 56 by route, but only 48 as barley at the caravan: about twice the caravan's rate, for 3 hands and a building. 240 a year for each yard. One for 5 every 4 days ate the smith's whole year (run) |
| flax, sesame | 1 tool for 4, every 8 days | 4 x 5 x 1.4 = 28, a tool's base price. 120 a year feed one loom or one press. Every 4 days the yards filled the goods yards to the roof and stopped the reeds: the town lost its mats (run) |
| blue stone | 5 tools for 2, every 8 days | 2 x 40 x 1.4 = 112 rings for tools worth 110 at 80 %. 60 a year is half of what the workshop could tie: names stay rare |
| granite quarry | 1 tool, 2 blocks, 20 days | the PRD's 24 blocks a year; 12 tools a year stand for the upkeep |

### settler-plan.json

| Value | Number | Reason |
|---|---|---|
| main street row | 103 | the only row from which all seven streets are level and three of them lie by the river's bend (run on rows 92, 97, 99 and 103) |
| streets | 7, 14 tiles long, 6 rows apart | wells reach 16 rows from the main street; a carter's road stays under 80 steps |
| lots | 56 | no further lot has a well |
| plots | 5 at most, for 60 % of the food | 3 fed too few in the first years; more than 5 have no level road |
| labour slack | 3 | with 10 the town built workshops for people who had not come and paid for them (run) |
| order of the sectors | water and food, stores, care, raw materials, workshops, learning, offices | when hands are short the last ones get nobody. With learning before the workshops the baskets stopped and the whole town fell to tier 2 (run) |
| copper and smith | from 50 people | they pay for everything after them |
| tools kept back | 30, half of the order promised | a quarter of a smith's year for the quarry and the yards; with 15 and the whole order the quarry waited |
| trade | `wares` | tools, pots and baskets that no one needs go to the caravan; without it the purse sat at zero beside full yards |

The map's numbers have their reasons in the note of `packages/map-tools/data/missions/m06-kurem-dovar.json`.

## 2. The sums on paper

A person eats 1 unit a year; a household good is 0.25 a year for each person; a job costs 8 rings a year; a 4x4 plot gives 67 in a typical year, a smith 120 tools.

| | A quarter, 160 | Half, 325 | Goal, 650 |
|---|---|---|---|
| Houses | tiers 2 and 3 | tiers 2 and 3 | 340 in tier 3, 240 in tier 4, 70 in tier 5 |
| **Food** eaten | 160 | 325 | 650 |
| from the fields | 3 plots, 200 | 4 plots, 268 | 5 plots, 335 (51 %) |
| lentils for tools | - | 240 (30 tools) | 480 (60 tools) |
| fish | - | - | 60 |
| from the caravan | 0 to 60 | 0 to 120 | 0 in a typical year, 200 in a meagre one |
| **Hands**: there are | 50 | 104 | 212 |
| food, water, stores | 28 | 44 | 72 |
| copper and stone | 17 | 17 | 35 |
| workshops and their pits | 5 | 27 | 45 |
| care, learning, offices | 5 | 16 | 48 |
| spare | -5 | 0 | 12 |
| **Goods**: baskets needed / made | 20 / 60 | 70 / 240 | 163 / 240 |
| pottery | - | - | 78 / 120 |
| lamp oil | - | - | 18 / 120 |
| **Tools** made | 120 | 120 | 120 |
| order and caravan | 90 | 75 | 18 to 30 |
| food and sesame | - | 30 | 90 |
| quarry | - | - | 12 |
| **Rings** in: taxes | 480 | 1,150 | 3,400 |
| order and caravan | 1,980 | 1,650 | 500, and 900 for spare baskets and pots |
| out: wages | 400 | 830 | 1,680 |
| bread | 200 | 500 | 0 to 1,200 |
| repairs, walls, trees | 100 | 200 | 400 |
| **left in the year** | +1,760 | +1,270 | +1,500 to +2,700 |

It closes with a margin at every size, but **each step costs its own year's gain**: from 160 to 325 the town builds for about 1,500, from 325 to 650 for about 2,600. That is
why years 3 and 4 end near zero in the table below, and why the third caravan is the tightest moment of the mission.

The same at the PRD's size of 1,800: taxes 16,200, exports 3,300, wages 4,320, food bought 6,300 for 900 units, 8,880 left (CM row 6). The order of things is the
same; what changes is that the smiths (three) no longer feed the town alone, and linen and names have to carry their part.

### The three uses of a tool

| Use | Gives | In rings |
|---|---|---|
| order or caravan | 22 rings, 3 to 4 barley | 22 |
| lentil yard | 8 lentils | 48 as bread saved, less the wages of 3 hands (a fifth) |
| quarry | 2 granite blocks | 88 at export price; nobody buys them: they become the Needle |
| name cords | 2 cords with 2 linen, 2 blue stone | 120 at export price, for materials worth 162 at import prices: **it is no trade, it is a town that knows its names** |

The steps of the long chain pay by themselves: ore and smith (260 rings) come back in the first order; pit and kiln (110) through the tax of tier 4 within a year;
loom with its flax yard (150) sells linen at 14; blue stone and names last, when the purse no longer asks.

## 3. Ten seeds

Measured on this branch with `main` at `45b3e56` merged in, and once more with `955ca9e`: the same to the last digit. `pnpm draft settle --mission m06_copper_hills --seeds 1,...,10 --years 20`, run seed by seed; the rows are as printed.

```
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 1    │ '-'         │ 720         │ -2                           │ 1                   │ 6                             │
│ 1       │ 2    │ '7.5'       │ 707         │ 1                            │ 0                   │ 1                             │
│ 2       │ 3    │ '12.2'      │ 645         │ -67                          │ 1                   │ 0                             │
│ 3       │ 4    │ '12.3'      │ 677         │ 7                            │ 0                   │ 1                             │
│ 4       │ 5    │ '15.8'      │ 722         │ -3                           │ 1                   │ 1                             │
│ 5       │ 6    │ '8.0'       │ 717         │ -42                          │ 2                   │ 6                             │
│ 6       │ 7    │ '9.5'       │ 705         │ -34                          │ 1                   │ 3                             │
│ 7       │ 8    │ '9.3'       │ 660         │ -60                          │ 1                   │ 3                             │
│ 8       │ 9    │ '9.5'       │ 715         │ -321                         │ 1                   │ 1                             │
│ 9       │ 10   │ '7.2'       │ 690         │ 0                            │ 0                   │ 2                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘
```

**"Won in year" is not the game's victory.** The command prints the year in which the last goal was met *for the first time*. The game (`checkMission` in `mission.ts`) asks that all goals
hold *in the same tick*. The two differ by years, so the real victory (`wonDay` of the settler's report) stands beside it:

| Seed | 650 people | 100 in tier 5 | 20 granite | 300 lentils | Hearth 2 | River 2 | Printed | Real victory |
|---|---|---|---|---|---|---|---|---|
| 1 | 6.6 | 7.1 | - | - | 5.9 | 1.6 | - | **-** |
| 2 | 6.2 | 6.5 | 7.4 | 7.5 | 5.8 | 1.6 | 7.5 | **12.9** |
| 3 | 12.2 | 12.2 | 6.1 | 7.4 | 6.7 | 1.6 | 12.2 | **12.2** |
| 4 | 6.7 | 7.0 | 12.3 | 10.4 | 7.3 | 1.6 | 12.3 | **14.1** |
| 5 | 7.1 | 6.8 | 15.8 | 9.1 | 6.7 | 1.6 | 15.8 | **15.8** |
| 6 | 6.0 | 6.0 | 6.2 | 8.0 | 5.9 | 1.6 | 8.0 | **8.0** |
| 7 | 6.5 | 8.4 | 9.5 | 8.6 | 6.2 | 1.6 | 9.5 | **10.0** |
| 8 | 6.7 | 9.1 | 6.9 | 9.3 | 6.6 | 1.8 | 9.3 | **11.6** |
| 9 | 9.5 | 8.2 | 7.2 | 8.2 | 7.8 | 1.6 | 9.5 | **9.5** |
| 10 | 7.2 | 6.9 | 6.3 | 6.6 | 5.7 | 1.6 | 7.2 | **7.0** |
| **median** | 6.7 | 7.1 | 7.3 | 8.4 | 6.4 | 1.6 | 9.5 | **11.9** |

| | Mission 6 of the ladder | As printed | Real victory |
|---|---|---|---|
| Median year of the victory | 12 to 16 | 9.5 | 11.9 |
| Won within 20 years | at least 8 of 10 | 9 of 10 | 9 of 10 |
| Towns lost | 0 | 0 | 0 |
| Years ended in debt, median | at most 3 | 1 | |
| Years ended with empty stores from year 2, median | at most 2 | 1.5 | |
| Decisions at once | 3 to 4 | 4: which goods the tools become, how much bread to buy, which workshop gets the hands, which street gets the oil | |

A seed without a victory counts as the latest. On seed 10 the real year is the earlier one because the table looks at the goals once a day and the game at every tick. Six more seeds, 11 to 16, on which this setting was not chosen: 11.3, 15.9, 8.8, 8.0, -, 8.2; 5 of 6. All sixteen: 14 won, median 11.4.

A town year by year (seed 4):

```
┌─────────┬──────┬────────────┬────────┬───────┬────────┬───────────┬──────┬──────────────────────────┬──────┬───────────┬──────┐
│ (index) │ year │ flood      │ people │ rings │ stored │ harvested │ need │ tiers                    │ mood │ employed  │ jobs │
├─────────┼──────┼────────────┼────────┼───────┼────────┼───────────┼──────┼──────────────────────────┼──────┼───────────┼──────┤
│ 0       │ 1    │ 'low'      │ 110    │ 402   │ 110    │ 124       │ 45   │ '30/80/0/0/0/0/0/0'      │ 82   │ '31/31'   │ 34   │
│ 1       │ 2    │ 'fair'     │ 293    │ 992   │ 13     │ 226       │ 206  │ '69/224/0/0/0/0/0/0'     │ 84   │ '87/90'   │ 87   │
│ 2       │ 3    │ 'fair'     │ 433    │ 7     │ 20     │ 212       │ 391  │ '35/162/236/0/0/0/0/0'   │ 87   │ '136/136' │ 139  │
│ 3       │ 4    │ 'low'      │ 532    │ 7     │ 12     │ 84        │ 509  │ '15/55/462/0/0/0/0/0'    │ 86   │ '167/169' │ 167  │
│ 4       │ 5    │ 'low'      │ 631    │ 353   │ 12     │ 63        │ 580  │ '0/16/363/252/0/0/0/0'   │ 88   │ '204/204' │ 204  │
│ 5       │ 6    │ 'fair'     │ 663    │ 728   │ 0      │ 176       │ 629  │ '0/0/319/308/36/0/0/0'   │ 89   │ '215/215' │ 217  │
│ 6       │ 7    │ 'fair'     │ 642    │ 1002  │ 56     │ 198       │ 657  │ '0/8/374/224/36/0/0/0'   │ 89   │ '207/207' │ 219  │
│ 7       │ 8    │ 'fair'     │ 638    │ 1550  │ 176    │ 200       │ 644  │ '0/8/374/238/18/0/0/0'   │ 89   │ '206/206' │ 219  │
│ 8       │ 9    │ 'generous' │ 640    │ 1981  │ 353    │ 344       │ 636  │ '0/0/418/154/68/0/0/0'   │ 89   │ '207/207' │ 219  │
│ 9       │ 10   │ 'fair'     │ 665    │ 2717  │ 453    │ 225       │ 663  │ '0/24/319/196/126/0/0/0' │ 89   │ '215/215' │ 222  │
│ 10      │ 11   │ 'generous' │ 644    │ 3379  │ 668    │ 348       │ 655  │ '0/0/396/176/72/0/0/0'   │ 89   │ '208/208' │ 222  │
│ 11      │ 12   │ 'generous' │ 607    │ 3467  │ 912    │ 368       │ 630  │ '0/40/371/196/0/0/0/0'   │ 89   │ '195/195' │ 222  │
│ 12      │ 13   │ 'wild'     │ 607    │ 3752  │ 1132   │ 430       │ 616  │ '0/24/429/154/0/0/0/0'   │ 89   │ '195/195' │ 222  │
│ 13      │ 14   │ 'fair'     │ 619    │ 4308  │ 1200   │ 239       │ 633  │ '0/24/374/221/0/0/0/0'   │ 90   │ '200/200' │ 232  │
│ 14      │ 15   │ 'fair'     │ 677    │ 4804  │ 1138   │ 207       │ 647  │ '0/0/341/210/126/0/0/0'  │ 89   │ '220/220' │ 222  │
└─────────┴──────┴────────────┴────────┴───────┴────────┴───────────┴──────┴──────────────────────────┴──────┴───────────┴──────┘
```

## 4. How the settings were found

**What was wrong before.** Earlier versions of this file gave 10 and 9 seeds of ten, medians 10.1 and 10.5. Those were the printed years. By the game's own rule the same draft on the same `main` won on
**5 of 10** (14.8, 12.9, 19.0, 15.2, 11.1): the ladder's "at least 8" was missed and this file said that it was met. Two goals undid each other: 15 tools in store held on 2 to 30 % of the days after year 7, because the
plan sells down to 15, and River 2 with only two knots on the strand held on 3 to 81 %.

| Tried, on the merged `main` | Seeds | Real victories |
|---|---|---|
| the old settings | 1 to 10 | 5 |
| year in store as a third knot, a second smith and digging early | 1, 3, 7, 10 | 0: tools in plenty, hands gone, no street of tier 5 |
| year in store, one lentil yard only | 1, 3, 7, 10 | 0: bread bought, purse empty |
| year in store, half the order, 30 tools kept | 1, 3, 7, 10 | 2 |
| the same, and the surplus sold | 1, 3, 7, 10 | 2; tools in store now 0 to 27 % of the days |
| **the same, without the goal of 15 tools** | 1 to 16 | **14** (9 of the first ten) |

The change was chosen on seeds 1, 3, 7 and 10 and then run on the other twelve; it won on eleven of them.
Other orders of labour (workshops before raw materials, workshops before care), more trading courts and fewer families a month were measured too, but only by the printed year, so they are not listed as results.

**What this costs.** One goal less, and the tools are asked for only through the quarry. The real mission gives them back with the Needle. The purse is not the difficulty after year 8: the towns end year 20 with 3,000 to 12,700 rings.

**The median.** The real one is 11.9 against 12 to 16, the printed one 9.5. I did not raise amounts to close the gap: the missing years are the Needle's. The real mission adds 900 shifts and 50 blocks (PRD 8.10 E), whose 36 workers
have to be taken from a town with hardly a spare hand. When the monuments are in the core, measure again and take the lentil goal out.

**Still weak.** Seeds 1 and 15 do not win. On seed 1 neither the granite nor the lentils ever come together; on seed 15 people and the good street fail.

## 5. What is not measured

- **1,500 people** (the brief's proposal). The scripted settler builds along one main street; its lots end where wells end. On paper it closes (section 2). By `draft ground` the map has 9,953 level places for a house, but water for a second quarter needs carriers at the bend's northern end.
- **Tier 8.** Of its two services the core has only stand-in rounds, and its name cords need three more workshops than the scripted town has hands for. With the chain in the plan (flax, loom, blue stone, names) no cord was made in 16 years: the loom waited for 6 workers.
- The feel of the pace in minutes.

## 6. Tried and thrown away

| What | What happened |
|---|---|
| Map with the bend at 46 %, rock 24 % (seed 80) | the southern streets had the water, the northern ones climbed; rows 92 and 97 both ended at 40 lots |
| Seed 105, row 99 | more level ground, but the carriers' round missed half the streets; fewer houses of tier 4 |
| First purse 1,500 or 1,800, no rescue gift | seeds 1 and 4 dead by year 10 and 8 |
| Diggings and smith from 90 people | the reserve for them was eaten by houses first: seed 4 never built them |
| 14 families a month | bread for people without work; debt in year 2 |
| 8 and 5 families a month | the same jobs with fewer taxpayers: seed 1 stayed under 360 people for 16 years |
| 3 plots | meagre years without any harvest to speak of; 5 plots halve the bread bill |
| Order for tools, pottery and baskets | the order took the mats out of the yards, houses fell to tier 2 |
| Two smiths from the start | 20,000 rings by year 11: nothing left to decide |
| Lentil yard 1 for 5 every 4 days, two of them | 120 tools a year, all of the smith's |
| 36 to 50 granite blocks, 2 or 3 block yards | a year or less won in length, hands lost for the store |
| Name cords in the scripted plan | see section 5; it also weakened the baskets from year 12 on |

**The late fall, traced** (seed 3, before the settings above). The stores hold plenty of raw material (432 reeds), but both basket weavers have no workers. Workshops stand fifth in the plan's order of labour, so the first shortage of hands
takes theirs. Without baskets the houses fall from tier 3 to tier 2, 56 lots of tier 2 are 424 people, fewer people are fewer hands, and the fall feeds itself. It is softer now and not gone: seeds 2 and 10 stand at about 420 people in year 20, after their victory.

## 7. Check

`pnpm draft check` prints no FAIL. Three lines are accepted in `own.json`: **A7** (half the food is bought, and that is the mission), **B6** for lamp oil (its sesame comes from
an exchange yard, which the line does not count) and **TIERS** (blue stone comes by trade alone).

`pnpm draft ground --spec m06-kurem-dovar --seed 85 --count 1`: level places / all places, against what the plan needs:

| Building | Needed | Level places |
|---|---|---|
| reed_camp | 2 | 4 |
| carrier_station | 3 | 33 |
| fishing_jetty | 1 | 33 |
| clay_pit | 2 | 190 |
| house_lot | 60 | 9,953 |
| granite_quarry | 1 | 200 |
| copper_diggings | 1 | 243 |
| statue_small | 12 | 12,762 |
| garden_bed | 10 | 12,762 |

All others have thousands. The reed camp is the scarce one, at exactly twice the need: a third camp fits, a fifth does not.
