# Reasons for starting values that the data notes do not give

`FR-ORG-03` asks each data file to say in its header note how its starting values were chosen. The note
is part of the document that `ContentDb.dataVersion` hashes (`packages/content/src/compile.ts`), and
saves and replays record that hash. So a correction of wording alone is written here and moved into the
note with the next change of that file's values.

Written on 2026-12-25 (findings O-3 and O-4 of `docs/m1/originality-review-1.md`). The values are older
than this text. A reason below says what the value does in this game and why it is kept; it says so
where no balance run has tried another value. No other game's numbers were consulted.

## Building costs (`buildings/set-1.json`)

The costs are ordered by how often a thing is bought and how much it does, and the whole is closed by
the money line of PRD 8.10 (C3): mission 1's reference town, 910 rings of building with its roads, must
be covered by what the mission gives. The closure test checks it.

| Building | Rings | Reason |
|---|---|---|
| house lot | 10 | the unit of the others: bought by the dozen (32 lots, 320 rings, the largest share of the reference town) |
| well | 20 | two lots: one well serves many houses, so it is cheap beside what it serves |
| food stall | 25 | between the well and the watch post: a small stand with two workers |
| watch post | 30 | three lots: the price of safety is felt, and the town of mission 1 needs about two |
| granary | 80 | the dearest building of mission 1: bought once, holds more than two years of food (600 units) |
| flood plot | 2 a tile | a 4x4 plot costs 32 rings and yields a year's food for about 67 residents, so fields are never what holds a town back |

The balance runs of mission 1 play these costs (`D_council_pays_for_deeds`, `D_council_question`).

## Water, flood and repair (`flood.json`, `buildings/set-1.json`)

| Value | Reason |
|---|---|
| well radius 5 tiles (diagonals count as one) | an 11 by 11 square around a well: more than a walker's reach of 2, so one well covers a short street on both sides, and three serve the 32 lots of the reference town |
| groundwater distance 8 tiles | wider than the well's reach, so a town has a band of dry ground to grow on beside the plain; not the whole map, so the river stays the centre of the town (PIL-1). Ground farther out waits for the water carriers of a later mission |
| forecast accuracy 70 % | wrong three years in ten and then by one step: worth planning by, never worth trusting with the granary; leaves room for the Marker Stair (+15) and Ummelu's boon (+10) |
| repair after waterlogging 15 % of the cost | well under the 50 % of rebuilding after a fire: the flood is announced by the season and damages, a fire destroys. Not read by any rule before mission 3, so untried |

## Housing tiers (`housing-tiers.json`)

| Value | Reason |
|---|---|
| lowest desirability: none, -10, 0, 10, 20, 30, 42, 55 | the shelter asks nothing; a mud hut bears one poor neighbour; then even steps of 10, and steps of 12 and 13 for the two top tiers, so that the last houses need a district laid out for them. No building of the data carries a desirability stamp yet, so no run has tried these numbers |
| tax per 10 residents a month: 0, 2, 4, 6, 9, 12, 16, 22 | the shelter pays nothing; the steps grow (2 at first, 6 at the top), so a richer town is worth more per head while its share of workers falls. PRD 8.10 C1 checks the margin at tier 3 against wages; mission 1 has no tax |

## Correction to the note of `flood.json`

The note says that low water stands at height step 0 on every map. That is only the value of the table
(`lowWaterLevel`), used when no map says otherwise. A frozen map gives its own low-water level and the
game takes it (`contentForMap`, `packages/map-tools/src/sim-join.ts`): on the map of mission 1 it is
step 3. Floodplain bands are counted upward from the low-water level of the map.

## Mission 2 opens (D_m2_opens)

No price, tax, wage, need or yield of data set 2 was changed to open the mission. The numbers below belong to the guide and the
Herald. They decide when something is said, never what happens in the town.

| Value | Reason |
|---|---|
| people one field of 4 by 4 feeds, for the guide and the Herald: 55 (`FIELD_FEEDS`, `apps/game/src/guide/townSteps.ts`) | a fair year gives about 67 units on 16 tiles and a person eats one a year; one flood in five is low and gives about half. With 55 a town of 600 is asked for eleven; the texts say ten to twelve, from 60 and 50 people a field |
| the Herald speaks of too few fields from 40 residents (`fieldsFromResidents`) | the first two fields feed that many, and the next harvest is still ahead: the word comes a year before the bread is short |
| the Herald and the guide speak of a missing hall from 100 residents, or once the Council has paid for the first baskets (`HALL_FROM_PEOPLE`, `noHallFromResidents`; 60 before) | hall and reckoner cost 370 rings and their crews eat the tax of about 60 people in huts; told at 60, the advice put towns into debt for years (`docs/playtest/mission-2-round-2-difficulty.md`, section 9) |
| the Herald speaks of a purse that runs dry from 10 months before (`deficitMonths`) | one year: hall and reckoner pay back in two years, so a later word comes too late, and an earlier one would stand from the first day of every town |
| the only granary may rest from 3 months of bread in the stalls on, and is to be woken below 2; only in debt and below 100 residents (`STALL_FULL`, `STALL_LOW`, `REST_BELOW_PEOPLE`, `apps/game/src/guide/earnings.ts`) | bringing the ware to the yard takes about a month. A larger town has hands for all by the order alone; one of 155 people whose granary was forgotten emptied in three years |
| grain is plenty when it feeds everybody until the next harvest and a year beyond (`plentyMonths`, `apps/game/src/guide/plenty.ts`) | such a town has its bread though a harvest fails. With half a year a town of sixty was told to rest its plots a month before the harvest and went hungry |
| the Herald speaks of a tax that lets no house rise after 48 days (`taxHoldsDays`) | two months: a month of high tax to fill the purse is a choice, and the lever says its price |

## Wear, health and discontent (`risk-2.json`, D_m2_risks)

| Value | Reason |
|---|---|
| wear a month: 3, and 5 for the granary, the goods yard and the clay pit | the PRD's table. With 3 a house shows the sign after 20 months and may fall in after 34; what is loaded and dug at every day comes to it in 12 and 20. The first granary of a town shows the sign at the end of its second year and has eight months more; the yard is lent, so it can be built then, also with an empty purse |
| chance to fall in at full wear 8 % a month | that of fire: a year of waiting on average. More would make the full value a date, less a thing nobody meets |
| parts of the health: healer 40, water 25, food 15, room 20 | the healer weighs most, because he is what the player builds for it; without him a town with good water, food and room stands at 60 and is safe, so sickness comes to a town that lacks two things and not one |
| good water: level 2; food kinds: 2, or as many as the mission can give; room: 10 % of the places free | carried water is what the houses of tier 4 ask for anyway. A tenth free is what an even inflow of families leaves |
| sick below 45, after 2 months | the PRD's threshold; two month ends give a month and more between the word and the first bed |
| 4 % a month for a house without a healer | in a town of 40 homes without him one or two fall ill a month: a trouble with an address, not a wave |
| 36 days ill, 18 less with a visit, a quarter leave | the PRD's values. A healer's round takes 15 days, so a visit in time is likely where a hut stands |
| at most 10 % of the homes at once, passing on 5 in 1,000 a day to each house wall to wall | the cap is the PRD's. With 36 days one sick house passes it on to one touching house in six: it dies out by itself |
| families leave below a mood of 30, after 2 months, 10 % of the residents a month at mood 0 | the PRD's threshold, far under the mood at which families still come. At mood 20 that is 3 people in 100: one or two families, and time to change the tax |

**The mender's yard** (`buildings/set-2.json`, `missions/m02_clay_and_reed/settler-plan.json`): 3 workers instead of the PRD's 4,
because at 200 residents each pair of hands is missed in a workshop. The scripted settler builds the first at 200 residents and the
second beyond 400, beside the streets: with one for 300 or with a yard among the houses its towns had their crown months later
(runs of 12 to 20 seeds, D_m2_risks).

## The visiting caravan of mission 1 (D_visiting_caravan)

The values stand in `missions/m01_first_furrow/mission.json` (`visitors`) and `buildings/set-1.json` (`packAnimalHands`). All are
provisional. The measurements are in `visiting-caravan.md`, sections 3 and 9.

| Value | Reason |
|---|---|
| visits in Thresh and Sprout, from Thresh of year 2 | after the second harvest there is something to sell; the Sprout before it found next to nothing in the stores. Later one visit sells the harvest and one shows what is left before the next. The river is low in both |
| 24 days of waiting, 48 of staying | the Council looks for a town it can ask for 24 days as well; with a stay of 24 days the Council's letter was missed in play |
| 50 residents | as for the Council's questions: a second street and a store stand by then |
| barley bought at 3 | 80 % of the base price 4 is 3.2; whole rings, rounded against the town |
| purse 150, +50, at most 300 | the one limit of the trade. Two visits a year pay 600 rings at most, less than the 1,000 the Council pays for its eight deeds. If a rich town is too rich, 300 comes down first |
| a jar of dates at 10 | 140 % of the base price 7 is 9.8. A jar for 20 residents: thirteen treat a town of 250, about what one visit's barley brings |
| mood +10 for 48 days | up to one more family a month; as long as the visit itself. Only the settler has seen it |
| a pack donkey at 60 | six house lots, or twenty units of barley |
| two hands saved | a granary needs six; two hands are what six or seven residents bring. A modest help, and the text promises no more |
| the reserve: residents x (months to the next harvest + 1) / 10 | a resident eats one unit a year, a year has ten months, and the month in which the crop is brought in is counted too. The goal's barley and an accepted request of the Council come on top |
| buying is warned of below `lowFundsBelow` (100) | the line under which the Council calls the purse low anyway, so no second number. Settlers that spent their last rings on dates could not rebuild after a fire (`visiting-caravan.md`, section 9) |
| "all" stops at the reserve | the settler that sold its bread won later (median day 821 in place of 581) and lost 1 of 20 towns |
| the arrows repeat after 420 ms, every 130 ms, after ten steps every 45 ms (`packages/ui/src/shop.ts`) | a slow press must stay one step; 100 units then take about six seconds, and the tens arrow is there for more |

## The first years of mission 2 (D_m2_early_years)

`foundingFamilies` stands in `missions/m02_clay_and_reed/mission.json`. The two measures of the settler's tool are no rules of the
game (`tools/settler/src/idle.ts`, `src/cli/early.ts`).

| Value | Reason |
|---|---|
| 12 founding families | they bring the 40 residents of the Council's first step after some 55 days, and some 17 hands: enough for fields and a workshop, not for everything at once. With 8 the evening builder's town still waited 54 days; with 10 the first two years were worse than with 12 |
| none in a mission that does not name them (0) | mission 1 stays as it is |
| they wait through the first month (24 days), and longer while nobody has ever come | a player who reads first must not lose them; after that they are families like any others |
| `hallFrom.residents` 100 | the number from which the guide and the Herald ask for the hall (`HALL_FROM_PEOPLE`); a test holds the two together. A town that built it at 30 won 0 of 20, the same town at 100 won 16 of 20 (`D_hall_after_baskets`) |
| `hallFrom.deed` baskets | the Council's 200 rings for 20 baskets pay for two thirds of the hall's 300, and a town that has made them has something to sell besides its tax |
| the smallest crews for the tax: 3 in the hall, 1 at the reckoner's | no number of their own: `minEfficiencyPercent` (25) of each building's workers, rounded up, as for the harvest and the food |
| the tool: a chance counts for 15 days | one minute at speed 1: who has not taken it by then has put it aside |
| the tool: a stretch over 30 days is long | two minutes at speed 1, the longest wait the opening should have |

## The caravan from Naveth in mission 2 (D_naveth_caravan)

The values stand in `missions/m02_clay_and_reed/mission.json` (`visitors`). All are provisional. The runs are in `decisions.md`,
D_naveth_caravan, and in `caravans-of-own-towns.md`, section 5.

| Value | Reason |
|---|---|
| Sprout and Thresh, from Sprout of year 2 | Sprout is the thin end of the year, three months before the harvest; Thresh is the month after it, when a poor crop is known. In year 1 the first field is not cut yet and the town is a hamlet. The two leave Sickle free for a later guest |
| waits 24 days, stays 48 | as in mission 1: a month to put out a fire, two months so that nobody has to hurry |
| 50 residents | the number of mission 1; below it nobody would keep a granary |
| barley at 4 | the base price. Above the 3 at which the caravan of mission 1 buys it, so grain is never turned round for rings; a neighbour adds nothing |
| 60 units a visit | bread for 60 people for a year: a tenth of what the finished town eats. Help, not a supply to build on |
| 20 units as a gift, once | about two months of bread for the hundred people who live there at the first visit |
| the need: residents x (months to the next harvest + 1) / 10, less all food in stores, stalls, on the road and in larders | the reserve of the shop of mission 1, seen from the other side. All food counts, also what a house already holds, so that "what is needed" never sells what the town has |
| a hungry town is visited, a thirsty or burning one is not | bread helps against hunger; against thirst and fire it would only stand in the way |

What it buys since D_naveth_buys_wares, at the prices of D_fair_caravan_prices (`visitors.buys`, `visitors.purse`), provisional as well; the runs are in those entries:

| Value | Reason |
|---|---|
| baskets at 7, pottery at 8 | at first 5 and 6, half the base price (10 and 12). A hand grows about 24 barley a year, and one hand of a reed camp and its weaver makes about 12 baskets, so against barley at 4 a basket at 5 paid less for a hand's year than the field did. Now a basket is worth more than two sacks sold here. The yearly order pays 8 and 9.6, 80 % of the base price, and stays the better customer by a seventh and a fifth |
| barley at 3 | the price of the caravan in mission 1, and below the 4 at which this one sells: a sack that goes out and comes back costs a ring. The content refuses a caravan that pays as much as it asks |
| 200 rings a visit, 50 more after one that was paid out, 300 at the most (D_imrel_in_mission_2; 120 and no more before) | shared by all three goods: 28 baskets, 25 pots or 66 sacks at first. Two visits brought 240 a year before, less than one visit can bring in mission 1, and the owner had full stores and no buyer. 300 is the limit of the caravan of mission 1 |
| bread that "All" keeps beyond the next harvest: 15 months (`town-rules.json`, `saleReserveMonths`) | a year and a half. Bread to the next harvest alone, the reckoning of mission 1, starved towns: at 90 residents they sold 40 sacks after the second harvest, and had 230 residents a year later. Ten months still let one town sell 80 sacks before a Low flood and die of it. Months of hunger in 20 towns with the highest tax: 54 with nothing kept beyond, 26 with 10 months, 10 with 15, 21 with 20; 18 before. Towns won: 17, 19, 20, 17; 13 before. Mission 1 has no such town rules and keeps its reckoning |
| stays 36 days (48 before) | with 48 the caravan from the Hollow of Imrel was still there when Naveth's fell due in Thresh, and its grain came 10 to 15 days late |
| the homes' need: 4 months of what the residents use, less what their shelves hold | the shelves are full at four months (`larderMaxMonths`), so nothing beyond that would be taken into a home |

## The caravan from the Hollow of Imrel in mission 2 (D_imrel_in_mission_2)

The values stand in `missions/m02_clay_and_reed/mission.json` (`moreVisitors`). All are provisional. The runs are in `decisions.md`,
D_imrel_in_mission_2.

| Value | Reason |
|---|---|
| Ear and Ebb, from Ear of year 2 | the free months between the visits from Naveth (Sprout, Thresh), clear of the guests in Firstwater. In year 1 the town is a hamlet and has nothing to sell |
| waits 12 days, stays 24 | as the guests. A visit from Naveth, both ways on the road and this one have to fit between Sprout and Thresh |
| pottery at 9, baskets at 7, barley at 3 | pottery a ring above Naveth's caravan, so that it matters who gets the pots; still under the 9.6 and 8 of the yearly order. Barley as everywhere, under the 4 at which Naveth sells it |
| 200 rings, 50 more, 300 at the most | as the caravan from Naveth: one rule to remember. Four visits bring 800 rings a year at first and 1,200 at the most, against about 2,700 of tax in a finished town |
| dates at 10, a pack donkey at 60 | the terms of mission 1, unchanged: the player knows them |

## The caravan from Soku Bend in a won Naveth (D_soku_bend_caravan)

The values stand in `missions/m01_first_furrow/mission.json` (`laterVisitors`). All are provisional. The runs are in `decisions.md`,
D_soku_bend_caravan.

| Value | Reason |
|---|---|
| Sprout; Thresh stays with Imrel | a visit with its waiting and its way home takes up to four of the ten months, so there is no room for a third. Sprout is the month in which a town knows whether its grain lasts to the harvest |
| the first visit the morning after the command | nobody opens an old town to wait up to 16 minutes at speed 1 for the thing they came for. Once in a town's life, so it is nothing to come back for |
| waits 24 days, stays 48; 50 residents | as the other caravan: one habit for both |
| barley at 4, out of 150 rings that do not grow | the price Naveth asks of Soku Bend. With Imrel's 300 in Thresh a late town trades for 450 rings a year at most, where two visits of Imrel's came to 600 |
| pottery at 10 rings a crate for 20 residents, +10 mood for 48 days | the rule and the numbers of the dates, to the letter: a second treat with other numbers would be a sum to work out and not a choice |
| no gift | the gift of mission 2 helps a hamlet through its first year. A finished town needs none, and a gift would be a reason to come back that is not the town itself |

## The guests from far lands in mission 2 (D_far_guests)

The values stand in `missions/m02_clay_and_reed/mission.json` (`guests`). All are provisional. The runs are in `decisions.md`, D_far_guests.

| Value | Reason |
|---|---|
| Firstwater | the one free place in the year of a town with two caravans: they come when Naveth's has left after Thresh and are gone before it falls due in Sprout. In Sickle they made it 17 days late |
| first in year 3 or 4 | the first two years are full: twelve families, the hall, the first order. A town wins after about six years, so everybody meets one people before the victory |
| 3 to 5 years between visits | rare enough to be an event; all three have been seen after 9 to 14 years, which is for those who play on |
| waits 12 days | with 24 the worst case, a caravan and then the guests each waiting to the last day, ran 8 days into Sprout. A missed visit is tried again the next year |
| stays 24 days | half a caravan's stay. There is one press to make and nothing to bring together for it but 20 barley |
| 50 residents | as the caravans |
| fire risk rises 25 % more slowly, 240 days | one year, so that every season is in it. A quarter is felt in the marks of fire and does not take the place of a watch post |
| +5 mood, 96 days (door lamps, the tale) | half of what a full treat of the caravan gives, for twice as long. Felt on the panel, too little to hold a town together. Both peoples give the same, so there is nothing to compare |
| next harvest +5 %, 240 days | the window of a year holds exactly one harvest. 20 to 40 units in a town of mission 2, which is 80 to 160 rings at the price of barley, but it cannot be sold for more than the town has to spare |
| 20 barley for a sapling or for 80 rings | 4 rings a unit, the price Naveth asks for it, so nobody turns grain round for a gain. A town of 300 eats 20 units in sixteen days |
| sapling: 12, reach 5 | a garden bed gives 8 with a reach of 4 and may be built as often as one likes. The gift is to be seen as the better one, once in some nine years |

## Families and ages (D_families_and_ages)

The values stand in `families.json`; the offer of mission 2 in `missions/m02_clay_and_reed/mission.json` (`families`). All are provisional.
How they were weighed is in `families-and-ages.md`, sections 3 and 6; the runs are in its section 12.

| Value | Reason |
|---|---|
| offered after 12 years in a town not won | twice the time in which the settler wins. Before that the town has enough to learn. Measured on 20 poor towns: none is lost by it |
| grown at 6, old at 30, 48 years of life in the table | a childhood whose end is seen the same evening; four childhoods of work, so that a town is never mostly children. Very few reach the last year |
| children until 18; a home is looked for until 12 | twelve years in which a grown person may have children, six in which they move out. Later they stay where they are |
| births 8 in a thousand for each such person a month; healer +3, mood of 75 +3, a free place +2 | with births into free places only, a full town had none for 15 years and then grew old at once. The three additions are what a player can do |
| a quarter more people than places, 40 children for 100 places, one child for 8 places counts as at home | room for children in a full house; the grown ones who are then too many are those who look for a home |
| farewell 4 in a thousand a month for each year of old age, 3 where a healer calls | six to eight old years; the healer gives about one more |
| usual share of work 68, an old one with a child to mind frees 25 percent | the share in a standing town, so that the rule begins at today's hands |
| **a child eats 50 percent** | full rations made hunger 17 percent longer in towns that live from harvest to harvest, half made it 3. Tax stays by heads |
| hands between 85 and 110 percent | a wave of births is felt and takes one hand in seven at most |
| newcomers: five families by turns | if all were young the town would grow old in one year |
| a town that says yes: 19 children, 17 old in a hundred, the old over 9 years | dealt over houses and years by two strides; the hands of the day stay within 2 percent |
| a name is waited for 1 year | long enough to be found in play, short enough that the child is not a year of life without one. A guess |
| the cord grows every 7 years, 4 lengths | full after 22 years, a little before the towns that were played longest (27). More lengths cannot be told apart at the default zoom |
| nine names, three offered by turns | three fit in one row of a phone; nine so that three towns in a row are asked differently |

Picture only, in `street-life.json` and `figures.json`: an old person takes 16 ticks a tile where others take 10 (visibly slower, and still there and back in
one outing), goes to a garden (50), to a neighbour (25) or to talk (25), and is drawn at 94 percent of a grown person's height. All are guesses, looked at in pictures.

## The Keepers' day, offering and boons (`keepers.json`, D_keepers_day)

The note of the file names the reasons in short; the tables are in `keepers.md`, 2.9 to 2.11. Measured with `pnpm --filter @rc/settler keeper-ways`, twelve years, seeds 1 to 5.

| Value | Reason |
|---|---|
| `offering.perHundred` 2, `least` 6 | the PRD's. At 700 residents 14 baskets and 14 lentils: about 180 rings a year at what the goods would bring, a tenth of a year's gain |
| `offering.gatherPercent` 125 | with exactly today's amount a town that grew between the harvest and the notice missed Kesti's offering by one or two lentils it could no longer get. A quarter is a round number above what was missing; it was not tried against others |
| `offering.box` 12 | the offering of 600 residents. Two shrines at 700 hold 24, enough for the quarter more |
| `offering.fixedDaysBefore` 24 | one month, so that the notice falls on a month's turn like the day itself; the compiler refuses a part of a month |
| fish +30% from 3 cords | at 20% a town with shrines and without stood about 2% apart to the shrines' loss, together with the next line. The jetties of a town of 700 bring 43 units a year more together |
| harvest +15% from 3 cords | the same. At 15% a town of 700 needs one field in twelve less; that is where most of the gain lies, for its granaries are full |
| Reading 80, at 5 cords 100 | the PRD's ten points; always right in the place of the PRD's milder flood (`keepers.md`, 9). Not seen in the settler's sums: he does not plan by the Reading |
| sickness 50 | the PRD's half. Tested, but its worth to a town was not measured apart |
| `silentMood` −4 | the PRD's, once. No seed of the way *neglect* had fewer residents after ten years than without Keepers; on average 1.4% more |
## Mission 3, Tehal, and great works (D_works, D_mission_3)

The notes of `works.json`, `missions/m03_keepers_hill/own.json`, `mission.json` and `settler-plan.json` name the reasons in short. The sums on paper, the year of the hands and
what was tried on the draft are in `mission-3/reasons.md`. Measured with `pnpm --filter @rc/settler great`, thirteen years, seeds 1 to 10.

| Value | Reason |
|---|---|
| purse 1,200, debt to -500 | a kinder start than mission 2, which has 800 and -300. With 1,000 the draft was in debt in two of the first three years. Lowest purse measured on the real rules: -295 to -371 |
| flood weights 0 / 25 / 45 / 25 / 0 | Low is common enough to be known before the turn; the two ends of the ladder belong to later missions |
| goal 800 residents | it was 900, the owner's first number. With 900 the settler won 9 of 12 towns in 15 years, with 800 all 12 in 14 (`D_stair_gets_its_bricks`) |
| stair 30 bricks and 120 shifts, 24 blocks and 80, 30 bricks and 40 | the PRD's amounts; the bricks are parted so that the first stage is within reach before the quarry has cut a block (owner) |
| low year at the latest in year 6, two calm years before, at least Fair after | the turn comes for every town, once, and nobody meets two hard years in a row by script |
| 10 % of the people without food at a month's end | above it the year counts as not met. It takes nothing but the letter |
| silt yard 160 units for 100 tiles | the 40 open tiles that a yard finds here give 64 in a Fair year, the PRD's amount for its own bank |
| lentils 5 and sesame 4 a tile, barley 6; 60 % of the fertility kept after lentils | decided by the owner: with 35 a town grows one plot of lentils and no more |
| the first view on tile 33, 70 | the lip of the terrace above the cut bank. From the entry road one sees bare sand |
| the plan's limits: silt 30, bricks 30, reeds 60, clay 40 | one load of a stage and some to go on with. Without limits six materials fill the yards and baskets find no room |

## Mission 4, Dalmuth, and its trade (D_mission_4)

The notes of `buildings/routes.json`, `knots-routes.json`, `missions/m04_road_keepers_port/own.json` and `settler-plan.json` name the reasons in short. The sums on paper and
what was tried on the draft are in `mission-4/reasons.md`. Measured with the scripted settler, fifteen years, seeds 1 to 20.

| Value | Reason |
|---|---|
| goal 1,000 residents | the owner's, in place of 1,200. The settler reaches it in 19 of 20 towns, in year 8 to 13; the best town has about 1,250 |
| goal 6,000 rings | the PRD's. Met in year 10 to 15, mostly among the last: the share takes 40 % of the tax, so the chest fills only once most of the building is over |
| goal River 3 | the PRD's. Met by Busy Hands, Black Ink and Open Road; Year in Store is rare here, for the town lives by bought grain |
| goal of two promises | the PRD's. Met in year 3 to 7 by a town that takes every request and breaks about half of its words |
| Open Road: 2 routes in 10 months | the PRD's numbers. Ten months are a whole year, and every partner calls five or six times in it |
| share 40 % | the PRD's. In a grown town 2,000 to 3,000 rings a year. What the purse cannot pay is forgiven (owner) |
| routes 300, 450, 700, 900 rings | the draft's, inside the PRD's 300 to 1,200. By land they are cheaper and carry less (60 a visit against 150) |
| pottery at 9, 120 a year to each of two partners | 80 % of its price. The settler sells 240 a year from the tenth year on: some 2,100 rings, about a third of its tax |
| three pits, kilns, camps and weavers in the reference plan | 1,000 residents use 252 baskets and 252 pots a year, and two workshops of a kind make 240 |
| `accepted` B5 | as in mission 3: a press at full work takes more sesame than one field gives |

## Mission 5, Orrin Marsh, and its thrift (D_mission_5)

The notes of `missions/m05_thin_water/own.json`, `mission.json` and `settler-plan.json` name the reasons in short. Every number, what was tried and what was measured stand in
`mission-5/reasons.md`; the numbers taken over from missions 3 and 4 have their reasons in the sections above.

| Value | Reason |
|---|---|
| goals 1,100 residents, 60 in painted houses or better, 900 food in store | the owner's, after ten measured towns (`reasons.md`, 20): the PRD's 1,500 and 200 in garden residences were reached by none |
| no brickyard, quarry and block yard | no chalk on this ground, and no building here takes bricks |
| budget runs: seeds 1, 2 and 5 over 14 years | three towns that win in that time |

## The first view (`start.look` of missions 1 and 2, `D_first_view_on_the_river`)

| Value | Reason |
|---|---|
| zoom step 4 (24 pixels a unit) | the nearest step at which river, plain and dry ground fit into 1280x800 together; at step 2, where a town opened before, the plain alone fills the window |
| zoom step 5 for a phone held sideways | its window shows only 260 pixels of height between the bars |
| the tiles | set by eye on pictures at 1280x800, 402x874 and 826x378, so that no bar covers the river |
