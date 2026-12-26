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
| its purse | 300, +100 after a visit that emptied it, to 900 | 900 is the bread of a visit for the grown town (150 units) |
| goal: people | 650 | the scripted town reaches the end of its wells there (56 lots). The brief's 1,500 is right for a player with several quarters; see section 5 |
| goal: 100 in tier 5 | 100 | the brief's hundred, one street, in the best tier the script can keep up. Tier 8 needs the School and the House of healing as real rules |
| goal: tools 15, granite 20 | | what the Sun Needle takes (PRD 8.6) |
| goal: lentils 300 | | the closed season is four months: 650 people eat 260 in it; and a little to spare. A store is what the turn asks for |
| goal: Hearth 2 | | tended and full larders. Clean cups needs carried water for 90 %: out of the script's reach (its southern streets), not out of a player's |
| goal: River 2 | | black ink (two years in gain) and busy hands: the proof that the town lives by its hands and not by the first purse |
| knots of the mission | without year in store | ten months of food for a founding town of 60 are in one granary, so in the first run River 2 was met on day 144. The lentils ask for the store instead |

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
| tools kept back | 15 | the goal, and a year of the quarry |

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

`pnpm draft settle --mission m06_copper_hills --seeds 1,...,10 --years 20`, run in ten parts, three at a time; the rows are as printed.

```
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 1    │ '16.7'      │ 673         │ -41                          │ 2                   │ 5                             │
│ 1       │ 2    │ '10.5'      │ 665         │ -42                          │ 2                   │ 1                             │
│ 2       │ 3    │ '10.6'      │ 700         │ -166                         │ 3                   │ 1                             │
│ 3       │ 4    │ '10.5'      │ 684         │ -197                         │ 1                   │ 1                             │
│ 4       │ 5    │ '7.9'       │ 715         │ -250                         │ 2                   │ 2                             │
│ 5       │ 6    │ '19.4'      │ 707         │ -292                         │ 2                   │ 2                             │
│ 6       │ 7    │ '9.2'       │ 701         │ -4                           │ 1                   │ 1                             │
│ 7       │ 8    │ '8.9'       │ 660         │ 12                           │ 0                   │ 1                             │
│ 8       │ 9    │ '9.7'       │ 693         │ -430                         │ 4                   │ 1                             │
│ 9       │ 10   │ '9.5'       │ 657         │ -125                         │ 2                   │ 1                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘
```

| | Mission 6 of the ladder | Measured |
|---|---|---|
| Median year of the victory | 12 to 16 | 10.1 |
| Won within 20 years | at least 8 of 10 | 10 of 10 |
| Towns lost | 0 | 0 |
| Years ended in debt, median | at most 3 | 2 |
| Years ended with empty stores from year 2, median | at most 2 | 1 |
| Decisions at once | 3 to 4 | 4: which goods the tools become, how much bread to buy, which workshop gets the hands, which street gets the oil |

The year in which each goal was first met:

| Seed | 650 people | 100 in tier 5 | 15 tools | 20 granite | 300 lentils | Hearth 2 | River 2 |
|---|---|---|---|---|---|---|---|
| 1 | 7.1 | 8.0 | 2.4 | 6.4 | 16.7 | 7.0 | 5.8 |
| 2 | 7.1 | 9.1 | 2.5 | 6.3 | 10.5 | 5.9 | 5.8 |
| 3 | 5.9 | 6.2 | 2.5 | 5.8 | 10.6 | 6.0 | 5.8 |
| 4 | 6.4 | 6.7 | 2.4 | 6.2 | 10.5 | 5.6 | 5.8 |
| 5 | 7.9 | 7.8 | 2.5 | 6.8 | 7.8 | 6.5 | 5.8 |
| 6 | 5.8 | 6.3 | 2.5 | 6.5 | 19.4 | 6.5 | 6.8 |
| 7 | 7.1 | 7.8 | 2.4 | 7.2 | 9.2 | 6.7 | 5.8 |
| 8 | 6.0 | 6.1 | 2.5 | 6.2 | 8.9 | 5.7 | 5.8 |
| 9 | 9.7 | 8.0 | 2.5 | 7.5 | 8.2 | 7.3 | 7.8 |
| 10 | 6.1 | 5.8 | 2.5 | 5.9 | 9.5 | 5.4 | 5.8 |
| **median** | **6.8** | **7.2** | **2.5** | **6.3** | **10.0** | **6.2** | **5.8** |

A typical town, year by year (seed 3):

```
┌─────────┬──────┬────────────┬────────┬───────┬────────┬───────────┬──────┬───────────────────────────┬──────┬───────────┬──────┐
│ (index) │ year │ flood      │ people │ rings │ stored │ harvested │ need │ tiers                     │ mood │ employed  │ jobs │
├─────────┼──────┼────────────┼────────┼───────┼────────┼───────────┼──────┼───────────────────────────┼──────┼───────────┼──────┤
│ 0       │ 1    │ 'fair'     │ 105    │ 533   │ 110    │ 124       │ 44   │ '49/56/0/0/0/0/0/0'       │ 83   │ '27/29'   │ 27   │
│ 1       │ 2    │ 'generous' │ 291    │ 774   │ 61     │ 281       │ 205  │ '35/256/0/0/0/0/0/0'      │ 86   │ '89/89'   │ 92   │
│ 2       │ 3    │ 'wild'     │ 484    │ -166  │ 105    │ 445       │ 406  │ '49/72/363/0/0/0/0/0'     │ 87   │ '148/153' │ 148  │
│ 3       │ 4    │ 'meagre'   │ 616    │ -1    │ 0      │ 75        │ 556  │ '0/0/462/154/0/0/0/0'     │ 87   │ '167/198' │ 167  │
│ 4       │ 5    │ 'generous' │ 646    │ 529   │ 24     │ 323       │ 630  │ '0/0/352/294/0/0/0/0'     │ 89   │ '209/209' │ 212  │
│ 5       │ 6    │ 'low'      │ 700    │ 770   │ 103    │ 104       │ 672  │ '0/0/330/154/216/0/0/0'   │ 90   │ '227/227' │ 230  │
│ 6       │ 7    │ 'low'      │ 689    │ 1375  │ 176    │ 66        │ 711  │ '0/0/341/168/180/0/0/0'   │ 90   │ '223/223' │ 233  │
│ 7       │ 8    │ 'fair'     │ 677    │ 1208  │ 232    │ 176       │ 679  │ '0/0/341/168/168/0/0/0'   │ 90   │ '220/220' │ 233  │
│ 8       │ 9    │ 'fair'     │ 699    │ 633   │ 321    │ 198       │ 717  │ '0/8/297/142/198/54/0/0'  │ 89   │ '226/226' │ 239  │
│ 9       │ 10   │ 'low'      │ 684    │ 604   │ 296    │ 83        │ 696  │ '0/0/330/84/216/54/0/0'   │ 90   │ '221/221' │ 239  │
│ 10      │ 11   │ 'fair'     │ 680    │ 45    │ 248    │ 180       │ 710  │ '0/0/308/204/150/18/0/0'  │ 89   │ '220/220' │ 234  │
└─────────┴──────┴────────────┴────────┴───────┴────────┴───────────┴──────┴───────────────────────────┴──────┴───────────┴──────┘
```

## 4. Why the earlier year is meant to stand

The victory comes about two years before the column. It could be pushed there today only by raising amounts, and I decided against it:

- **More of the same is no decision.** Eight of the ten towns wait for the store at the end. Read off the store column of the same runs, 400 or 500 lentils instead of 300 move the middle by about a year, and towns with thin floods fall out (seed 6 at 400, seed 1 as well at 500): luck, not difficulty.
- **Slower growth makes the town weaker, not the mission longer.** With 5 families a month one seed of three won in year 13, one in 8, and one sank.
- **The missing years are the Needle's.** The real mission adds 900 shifts and 50 blocks, about two years with two lodges (PRD 8.10 E), whose 36 workers have to be taken from a town that has 12 hands to spare; then the closed season, and the street of tier 8. Two to four years on top of 10 give 12 to 14.

When the monuments are in the core, this table has to be measured again with them, and the lentil goal taken out.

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
| River 2 with the knot of a year in store | met on day 144 by a village with one full granary |

In the last years of a run the scripted town falls: most seeds lose up to a sixth of their people, seed 3 went down to 433. What I believe happens is that full yards stop the workshops, and the script has no answer to that; I did not trace it.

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

## 8. The same draft on the newer `main`

The table of section 3 was measured on this branch, which starts from `dd3adbb`. While it was made, `main` went on by eight commits (to `45b3e56`), some of them in the
core's walkers, caravans and fields. The draft was merged with that `main` in a throw-away copy and the ten seeds were run again:

```
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 1    │ '17.1'      │ 690         │ -600                         │ 5                   │ 10                            │
│ 1       │ 2    │ '11.1'      │ 677         │ -201                         │ 2                   │ 3                             │
│ 2       │ 3    │ '-'         │ 604         │ -600                         │ 5                   │ 1                             │
│ 3       │ 4    │ '11.5'      │ 702         │ -472                         │ 3                   │ 3                             │
│ 4       │ 5    │ '8.3'       │ 700         │ -195                         │ 2                   │ 0                             │
│ 5       │ 6    │ '8.4'       │ 677         │ -231                         │ 2                   │ 3                             │
│ 6       │ 7    │ '8.7'       │ 725         │ -477                         │ 2                   │ 2                             │
│ 7       │ 8    │ '9.6'       │ 672         │ -108                         │ 1                   │ 0                             │
│ 8       │ 9    │ '9.8'       │ 662         │ -461                         │ 3                   │ 1                             │
│ 9       │ 10   │ '11.3'      │ 662         │ -600                         │ 10                  │ 2                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘
```

| | Mission 6 of the ladder | This branch | Newer `main` |
|---|---|---|---|
| Median year of the victory | 12 to 16 | 10.1 | 10.5 (the seed without a victory counted as latest) |
| Won within 20 years | at least 8 of 10 | 10 | 9 |
| Towns lost | 0 | 0 | 0 |
| Years ended in debt, median | at most 3 | 2 | 2.5 |
| Years ended with empty stores, median | at most 2 | 1 | 2 |

The ladder's other lines still hold, but with hardly a margin left, and three towns touch the debt limit where none did. Seed 3 stops at 604 people and never gets a street of tier 5; four towns stand at 424 people in year 20.
**One cause was tested:** with the old `walkers.ts` put back alone, seed 3 has 653 people in year 6 instead of 604, and 72 of them in tier 5. So the new rounds of the trading courts (decision
D_breaker_mission_2, D-2) carry a good part of it on this seed, and not all. The rest was not traced; the caravan's new reserve for the homes is the first place to look.
`typecheck`, `draft check` and the tests of the drafts and the map tools are green in the merged copy. The settler's plan was not tuned again.
