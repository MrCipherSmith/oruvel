# Mission 4, Dalmuth: reasons for the numbers

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26). What was built, what changed and the measurement on the
> real rules are in `docs/planning/decisions.md`: `D_valley_share_and_requests`, `D_trade_routes`, `D_seen_routes`, `D_trade_pages`, `D_valley_map` and `D_mission_4`.
> The numbers of the footbridge, of Dovar and the great feast and of the changes of price stand with their reasons in the notes of their data files
> (`data/footbridge.json`, `data/keepers-dovar.json`, `data/services-dovar.json`, the mission's `trade`): `D_footbridge`, `D_dovar_and_great_feasts`, `D_prices_that_change`.
> The goal is 1,000 residents, not the 1,200 named here.

"PRD" and "8.10" are `docs/planning/prd.md`; "mechanics" is `docs/planning/campaign-mechanics.md`; "m2" is the shipped mission 2;
"run" is the draft's settler. Numbers not named here are mission 2's and are kept on purpose: a player should meet one new idea, not ten new values.

## 1. Mission data

| Number | Value | Why |
|---|---|---|
| start funds | 1,400 | the first town with its reed chain costs 846, the hall and its office 370 more (section 3); with the two steps that 40 and 100 people bring, over a quarter is left for one mistake |
| Council pays wages | no | the first cash must not depend on the port; the town pays its hands from day one |
| debt limit | -600 | twice m2's: the reed chain with yard, court and healer (275) and the hall with its office (370) can both stand on the loan, so an emptied purse can always build its way back to the first tax |
| debt only for | wells, fields, food, care, the first chain, hall and office | nobody can owe rings for gardens or workshops of luxury |
| low funds warning | 200 | PRD `trade.lowFundsWarn`; m2's is 150 |
| Council's steps | 150, 150, 200, 200, 200 = 900 | m2's form; each step is something the player does anyway in years 1 to 3, together under a fifth of one later year's income |
| founding families, ceiling a month | 12, 10 | m2's; a year brings at most 240 people, so 800 need well over three years and are not a matter of waiting |
| floods | meagre 5, low 25, fair 45, generous 25, wild 0 | mission 4 teaches trade, not water: a bad year is rare and never the worst kind; wild is mission 5's to bring |
| highest house | painted house | the next one asks for beer at home, and no core rule brings beer to a house yet. With the higher ceiling the settler saved its gardens for houses that could not rise |
| order: goods | baskets, pottery, linen, lamp oil | what clay, reeds and two field crops make |
| order: first year | 3 | the brief wants the first route after the town can pay itself; year 2 is spent on brick houses |
| order: 60, +30, 40 to 240 | units | 60 is half of one workshop's year; 240 is two workshops: beyond the houses' need that is a decision about hands |
| order: price | 80 % | PRD export price |
| caravan: first year, months | 2; Sprout and Thresh | before the harvest, when bread is short, and after it, when barrels are full |
| caravan: people, days | 50; waits 24, stays 48 | mission 1's |
| caravan: buys | beer at 9, linen at 14 | 80 % of 11 and of 18, rounded |
| caravan: sells | lentils at 7, 150 a visit | 140 % of 5. Lentils, not barley: they are the second food of a painted house, so the player can buy with rings what the short soil does not give. 150 is a boat's load; 300 a year feeds a third of the town |
| caravan: purse | 150, +50, up to 400 | m1's 150 to 300, one step further; a full purse buys 44 beer or 28 linen |
| question: first year | 5 | "a year after the first route": order from 3, a year of trading, asked on the first day of 5 |
| question: until Dust | ten months | the brief's ten months |
| question: the usual target | 35 % of a year's bread + 100, at most 900 | the 100 is Orrin Marsh's share; the rest is a third of a year's bread, what a careful town has in the last month of the year anyway. At 70 % even the careful style missed it in most years |
| question: the target of a rich year | 115 % of a year's bread + 100, at most 1,200; from 96 tiles of fields | the core does not ask for what already lies in the store, so a town with full granaries was never asked at all and never met the turn. 100 % still missed three careful towns of six. With 115 % eleven towns of twelve are asked in year 5 and the last in year 6. It is a heavy request, and declining it costs nothing |
| question: reward | 120 rings | a thank-you, not a trade: the grain is worth 400 |
| plaza | 15 rings, 18 within 6 tiles | cost from the PRD; "desirability ++" is read as a little over twice a garden bed (8 within 4). One plaza lifts a lot at its side by 15, enough for a courtyard house, not for a painted one |
| flax, lentil, sesame plots | 5, 5 and 4 a tile; 3x3 to 6x6 | the PRD's crops; the rest is the barley plot's. They exist because the core cannot be told what to sow |

## 2. The goals of the trial

| Goal | Value | Why |
|---|---|---|
| residents | 800, not 1,200 | the settler's one quarter has about 80 lots, some 65 of them with water. With the last plan its towns peak at 863 to 1,092 people, with earlier ones at 655 to 987; at 850 three seeds of ten stopped a handful short for ever. A second quarter is beyond the tool, not beyond the land: `ground` finds 7,357 places for a house, and 24 separate ones for a carriers' station where three are needed. In the finished mission the goal stays 1,200 |
| rings | 6,000, the real goal | section 4 |
| painted houses | 250 residents | a street of fourteen. The goal that makes ware wanted at home: baskets, pots, oil, a tutor and a second food, and the second food is what the caravan sells |
| River | 2 knots | the third, Open Road, needs routes; two come with a tended town, so this goal is met early and is only a reminder |

## 3. Sums on paper

**First money, in a newcomer's order** (costs of the catalogue):

| Step | Rings | Sum |
|---|---|---|
| 60 tiles of road, 12 lots for the founding families, 2 wells | 180 + 120 + 40 | 340 |
| 3 barley plots of 4x4, granary, stall, watch post | 96 + 80 + 25 + 30 | 571 |
| reed camp, weaver, goods yard, healer, trading court | 35 + 55 + 80 + 35 + 70 | 846 |
| steward's hall, reckoner's office | 300 + 70 | 1,216 |

The purse holds 1,400, and 40 and 100 residents bring 150 each before the hall is due: 1,700 - 1,216 = 484, a little over a quarter. The settler ends its first year with 260 to 330.
None of these steps needs the port, an order or the caravan.

**A year of the town**, at a quarter, at half and at the whole of 800:

| | 200 people | 400 people | 800 people |
|---|---|---|---|
| Houses | huts and first cottages | half cottages, half courtyards | courtyards and 15 painted houses |
| Food eaten | 200 | 400 | 800 |
| Barley plots of 4x4 (67 each) | 3 | 6 | 11, and 3 of lentils (56) |
| Baskets, pottery (0.25 a head) | 50, 0 | 100, 50 | 200, 200 |
| Lamp oil | 0 | 0 | 68 |
| Workshops of 120 a year | 1 weaver | 1 weaver, 1 kiln | 2 weavers, 2 kilns, 1 press |
| Workforce (31 to 33 %) | 62 | 128 | 273 |
| Jobs of the plan | 60 | 125 | 239 (68 in fields) |
| Tax (per 10 people a month: 2, 5, 6, 9) | 700 | 2,200 | 5,790 |
| Wages (8 per 10 hands a month) | 480 | 1,000 | 1,640 |
| Order | 0 | 90 units, 800 | 60 to 240 units, 550 to 2,200 |
| Lentils bought, two full loads of 150 at 7 | 0 to 2,100 | 2,100 | 2,100 |
| Left in the year | next to nothing: the load is bought as far as the purse goes | next to nothing, for the same reason | +2,600 to +4,250 |

The last column is the closure table's own reckoning (`draft check`, lines A7, A8, B6, C1) with the order and the lentils added. Measured: the chest stands near nothing until year 8 and then grows by about 3,000 a year.
**Soil:** 11 barley, 3 lentil and 3 sesame plots are 272 tiles on level ground beside a field road, and the settler found no more than about 18 such places. Flax for one loom takes two plots, barley for one brewery two: whoever wants both has to buy bread.

## 4. Where the rings come from, and why the chest is a choice only by half today

The goal is the real one, 6,000 rings. What makes it a choice on today's core is the caravan's bread: a settler that takes the whole load twice a year pays 2,100 rings for it, gets its painted street, and has the chest filled
only in year 10 to 13. The same settler without the lentils had 12,000 rings in year 9 to 11 and 40,000 to 60,000 in year 20, and 90 to 250 people in painted houses: the chest filled by waiting. Mechanics 1.4 says what a goal is worth that comes by itself.

It is half a choice, because the other prices of a thousand rings are still missing: there is no share for the valley, no route to open and no feast to pay. After the victory the chest grows without bound again, to between 15,000 and 36,000 in twenty years.
On paper, with the rules of `core-needs.md`, the same finished town looks like this:

| A year at 800 people | Rings |
|---|---|
| tax | +5,790 |
| wages | -1,640 |
| the valley's share, 40 % of the tax | -2,316 |
| routes, three opened over the mission, spread over six years | -300 |
| bread for one field given to flax or barley beer (67 units) | -375 |
| one great feast | -400 |
| **left before anything is sold** | **+759** |
| each workshop that works for export (120 pottery / 120 linen) | +1,150 / +1,730 |

Then the real goal of 6,000 rings is eight years of waiting or three years of selling, and each thousand has a price that can be named: a thousand rings are most of a kiln's year, and the pots it does not bring to the street.

## 5. Measured: the settler on seeds 1 to 10, twenty years

As printed by `pnpm -s draft settle --mission m04_road_keepers_port --seeds <n> --years 20`. The seeds were run one by one, four at a time; the ten tables of one row each are put together here and only the index is changed.

```
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 1    │ '11.1'      │ 873         │ 0                            │ 0                   │ 1                             │
│ 1       │ 2    │ '12.2'      │ 838         │ -41                          │ 1                   │ 0                             │
│ 2       │ 3    │ '11.0'      │ 946         │ -104                         │ 1                   │ 0                             │
│ 3       │ 4    │ '11.4'      │ 874         │ 2                            │ 0                   │ 0                             │
│ 4       │ 5    │ '11.0'      │ 963         │ -70                          │ 2                   │ 1                             │
│ 5       │ 6    │ '11.1'      │ 953         │ 0                            │ 0                   │ 0                             │
│ 6       │ 7    │ '11.9'      │ 819         │ 6                            │ 0                   │ 0                             │
│ 7       │ 8    │ '11.6'      │ 814         │ -5                           │ 1                   │ 1                             │
│ 8       │ 9    │ '11.7'      │ 891         │ -17                          │ 1                   │ 0                             │
│ 9       │ 10   │ '11.4'      │ 888         │ 2                            │ 0                   │ 0                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘
```

| Ladder, mission 4 | Wanted | Measured |
|---|---|---|
| median year of the victory | 10 to 12 | 11.4 |
| seeds won within twenty years | 9 of 10 | 10 of 10 |
| towns lost | 0 | 0 |
| years ended in debt, median | 2 at most | 0.5 |
| years ended with empty stores, median | 1 at most | 0 |
| decisions at once | 2 to 3 | 3, not measured but counted: the order, the caravan and the request can all stand open on the first days of a year (seen on the picture of year 11) |

**How far to trust it.** The settler's plan and three of the four goals were tuned on these same ten seeds, over seven full or nearly full tables (section 7), so this table alone would flatter the mission. Seeds 11 to 20
were not used for tuning. They were run with the finished plan, and nothing was changed after them:

```
┌─────────┬──────┬─────────────┬─────────────┬──────────────────────────────┬─────────────────────┬───────────────────────────────┐
│ (index) │ seed │ won in year │ most people │ lowest purse at a year's end │ years ended in debt │ years ended with empty stores │
├─────────┼──────┼─────────────┼─────────────┼──────────────────────────────┼─────────────────────┼───────────────────────────────┤
│ 0       │ 11   │ '11.0'      │ 842         │ 2                            │ 0                   │ 0                             │
│ 1       │ 12   │ '11.7'      │ 999         │ 3                            │ 0                   │ 1                             │
│ 2       │ 13   │ '10.0'      │ 971         │ 5                            │ 0                   │ 0                             │
│ 3       │ 14   │ '11.6'      │ 905         │ 2                            │ 0                   │ 1                             │
│ 4       │ 15   │ '11.7'      │ 822         │ -43                          │ 1                   │ 0                             │
│ 5       │ 16   │ '10.4'      │ 1028        │ -55                          │ 3                   │ 1                             │
│ 6       │ 17   │ '12.7'      │ 888         │ -163                         │ 1                   │ 0                             │
│ 7       │ 18   │ '11.1'      │ 817         │ 1                            │ 0                   │ 1                             │
│ 8       │ 19   │ '13.5'      │ 882         │ 2                            │ 0                   │ 0                             │
│ 9       │ 20   │ '11.7'      │ 873         │ -34                          │ 1                   │ 0                             │
└─────────┴──────┴─────────────┴─────────────┴──────────────────────────────┴─────────────────────┴───────────────────────────────┘
```

Ten of ten, median 11.65 (years 10.0 to 13.5). The rule for the last plan was found by its cause (what a yard is filled with, what a house waits for), not by its score alone.

No town of the twenty falls apart: the smallest at the end of year 20 has 766 people. That was not so with the earlier plans.

## 6. The map

| Value | Reason |
|---|---|
| 128x128, both banks, entry in the south, exit in the north, on the town's side | PRD 8.7, row 4; the land road passes the town, as its story says |
| river 6 wide, varying by 3; meander 4 | 3 to 9 tiles of water: narrows of four and less come by themselves |
| bend: 60 % of the way down, 18 tiles towards the town, 46 rows each way | the water lies against the town, for carriers, jetty and port; what the near plain loses, the far plain wins |
| plain in the bend 28 % of its width | five tiles: a strip of field in sight of the town, and still dry ground within 6 tiles of the river |
| river 36 off the middle | ten columns of dry ground on the far bank: a quarter, not a second town |
| plain 18 wide, a step every 3.6 tiles, steps 2 to 6 | the smallest that holds the bread of the goal on one bank; the steps are the flood table's |
| level shelf 20 wide | the settler's streets, five tiles apart, meet no terrace edge |
| fertility 235 to 140 by band | a tenth below mission 2: poor soil |
| six clay beds, nine reed pockets, seven backwaters | plentiful clay (PRD); two reed camps are the least a town of this size needs |

**The picture.** The river enters at the top, a third of the way across, runs south, leans east in one long bend that touches the town's bank a little below the middle, and swings back to leave at the bottom
where it came in. Green lies on both sides, narrow in the bend on the east, broad on the west. East of it a level brown shelf, then low terraces, dunes and two dark masses of rock in the corners. Red clay lies in four places on the east bank,
two on the west; yellow reeds in pockets along the edge of the plain. One long narrow lies below the town, one at the southern edge of the fields.

**Why seed 37.** 60 seeds looked at, 44 valid; 37 is 18th by score, two points below the first. Taken for what the score does not count: clay and reeds on both sides of the town within a walk, eleven places for carriers at the bend, about eighty watered
lots along the first streets, a narrow of four tiles beside the town. Seed 17 grew the largest single town of the trials (959 people) but has its only narrows in the far north; seed 71, taken first with another bend, had its water too far from the town for the carriers.

**Level places** (`pnpm draft ground --seed 37`; "places apart / all"): house lot 7,357 / 8,551; well 8,974; granary 6,952 / 8,408; carriers' station 24 / 65 (the plan needs 3); clay pit 288 / 315 (2); reed camp 60 / 74 (2); weaver, kiln, court, press, porch 7,357 / 8,551;
goods yard 5,072 / 7,890 (3); steward's hall 4,830 / 7,758 (1); jetty 24 / 65; plaza 8,974. Every one is far more than twice the plan's need.

## 7. Tried and thrown away

| Tried | What happened | What stayed |
|---|---|---|
| flood steps of my own, for a smaller plain | the core takes 2 to 6 and no others | a narrower plain instead |
| bend at 54 % and a shelf of 12 | terraces cut the streets; the town stopped at about 490 people | shelf 20 |
| no plaza | cottages stood at desirability under 10 and never became courtyard houses | plaza in `own.json` |
| highest house: garden residence | the settler plants gardens only for the house below the highest; painted houses did not come | painted house |
| more reed camps than weavers, more clay pits than kilns | the yards filled with reeds or clay, baskets found no room, brick houses fell to huts for good: with one yard in year 5, with four in years 12 to 18. The first full tables hid it, because these towns had won in year 10 or 11 and fell afterwards. I mended the reeds first and met the same with clay (1,556 units, seed 10) in the next table | never more pits and camps than the workshops they feed, a yard for every 240 people (`core-needs.md`, 8) |
| lamp oil and baskets also sent to Naveth | the houses went without | the settler sends pots and linen only |
| two or three columns between the lots | gardens and shops stood where wells should; the ninth street lies beyond the settler's reach for wells anyway. With three, 8 of seeds 1 to 10 won: seed 10 stopped at 774 people, seed 1 at 144 in painted houses | four columns |
| seven longer streets instead of nine | 620 to 710 people in year 10 on seeds 1, 2, 6 and 10 | nine streets |
| fields for 70, 78, 92 and 105 % of the bread, no lentils bought | 70 and 78: empty granaries at up to eleven turns of the year. 92 and 105: no hunger, but 90 to 250 people in painted houses, with a second food lacking | the caravan's whole load, and fields for 80 % |
| the whole load and fields for 92 % | granaries stood at 1,800 of 1,800: the town paid for bread twice; median victory in year 12.5 | 80 % |
| only grown lentils | 18 to 250 people in painted houses: the strip has no more room | the caravan's lentils: 320 to 640 people |
| caravan with barley and lentils | the core takes one good for sale | lentils |
| 1,200 residents as the trial goal | no seed came near it: about 80 lots of one quarter | 800 |
| 850 residents | seven of ten seeds won, three stopped at 834 to 847 | 800 |
| question for 70 % of a year's bread + 100 | the careful town missed it in 16 years of 19, whatever it did: a request nobody can keep is no choice | 35 % |
| 12,000 rings and 150 in painted houses as goals | a town that buys no lentils meets the first by waiting and the second by luck (142 and 144 people on two seeds) | 6,000 and 250 |
| one request with one target | careful towns had the grain already and were not asked: no turn for the player who prepared best | a second row for a rich year |
