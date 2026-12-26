# Mechanics and balance along the campaign

Status: **decided by the owner on 2026-12-24** in its main points (`D_campaign_arc`), and carried into the PRD and
the roadmap; where a rule stands there, the PRD is right and this page explains it. No code and no data was
changed. The story it serves is `docs/story/campaign-arc.md`; what the owner was asked is in
`docs/story/campaign-summary-ru.md`.

**Decided:** the valley's share (1.1), the ceiling by mission (1.2), no rise above the default tax (1.3), the
goals of missions 3 and 4 (1.4), the turns (2.3), Naveth's order and the ten families (6.2), two deliveries of
mission 2 (6.5), the bundle and the cord. **Not asked, still a proposal:** the small settled street of mission 3
(section 8, roadmap O-16); purse floors, rescue gifts, unpaid wages, wages for filled jobs only, seasonal hands
in Busy Hands, mood weights, the reward for a full store, mission 2's start money and steps (sections 5, 6.3 and 7;
roadmap O-17); crews eating at the site. **Every number is a starting value from paper sums that settler runs
must confirm.**

| Mark | Means |
|---|---|
| **E** | exists in the code or the data today |
| **W** | in work by another builder today ("the Council pays for deeds"); taken as given |
| **P** | fixed in the PRD, not built |
| **N** | new here, every number a tunable; decided or not as listed above |

"Paper" means a sum on paper. Only a settler run can confirm it.

## 1. Four findings that shape everything below

The PRD's sums (8.10) check whether a town *can* live. Read against the owner's report that "one can do
nothing", they show four places where a town has nothing left to decide.

### 1.1 Money stops mattering after mission 3

A year's result of a finished town. Taxes as in PRD 8.4, wages of 8 rings a month per 10 workers for all of
them (as in PRD C1), food imports at
5 x 140 % (mission 6, PRD C2) or 4 x 140 % (elsewhere). **The average tax per 10 residents, the exports and the
food imports outside mission 6 are assumptions of this table.**

| Mission | Residents | Average tax | Tax | Wages | Imports | Exports | Left over | Share (N, 1.1) | Left with the share |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 600 | 4.5 | 2,700 | 1,544 | 0 | see 6 | 1,156 | 0 % | 1,156 |
| 3 | 900 | 6.5 | 5,850 | 2,376 | 0 | 0 | 3,474 | 0 % | 3,474 |
| 4 | 1,200 | 7 | 8,400 | 3,168 | 2,688 | 2,500 | 5,044 | 40 % | 1,684 |
| 5 | 1,500 | 9 | 13,500 | 3,960 | 5,040 | 1,150 | 5,650 | 25 % | 2,275 |
| 6 | 1,800 (P, C2) | 9 | 16,200 | 4,320 | 6,300 | 3,300 | 8,880 | 40 % | 2,400 |
| 7 | 2,400 | 10 | 24,000 | 6,144 | 1,800 | 3,000 | 19,056 | 50 % | 7,056 |
| 8 | 3,500 | 12 | 42,000 | 7,840 | 2,520 | 4,000 | 35,640 | 60 % | 10,440 |

Mission 2's whole town costs about 3,660 rings (section 6), three years of its result: money matters there. A
mission 8 town earns 35,640 a year with little to spend it on: monuments take goods and hands, not rings (P 8.6).
Mission 4's goal of 6,000 rings is little more than one good year.

**Decided, "the valley's share" (N; PRD FR-ECON-08).** From mission 4 on, on the last day of the year, a
mission-set percentage of the tax gathered that year goes to the Council, which starts new towns with it. It is one
number per mission (`treasury.valleySharePercent`) and one ledger line, the mirror of mission 1's yearly allowance.
A percentage never pushes a poor town under. Starting values were chosen so that a finished town keeps 1,700 to
2,400 rings a year in missions 4 to 6, and in 7 and 8 between a quarter and a third of its tax. Mission 5 pays
less, because its thin years must be bought through. The alternative, not taken, is lower tax for tiers 5 to 8. It
gives the same sums, but makes a fine house feel worthless and says nothing.

### 1.2 The number of arriving families decides how long a mission lasts

`migration.maxFamiliesPerMonth` is 6 in every mission (E, P). The settler's median town in mission 1 reached
250 residents on day 582 (`D_fire_milder_and_council_grain`), which is 103 a year, or 43 % of that ceiling.

| Mission | Goal | Years in the PRD's time, at 1x | Years at a ceiling of 6, at mission 1's pace | Ceiling that fits | Decided (N) |
|---|---|---|---|---|---|
| 1 | 250 | 2.8 | 2.4 | 5.2 | 6 (unchanged) |
| 2 | 600 | 4.7 | 5.8 | 7.4 | 8 |
| 3 | 900 | 5.6 | 8.7 | 9.3 | 10 |
| 4 | 1,200 | 7.5 | 11.6 | 9.3 | 10 |
| 5 | 1,500 | 7.5 | 14.5 | 11.6 | 12 |
| 6 | 1,800 (P, C2) | 8.4 | 17.4 | 12.4 | 14 |
| 7 | 2,400 | 9.4 | 23.3 of a limit of 30 | 14.9 | 16 |
| 8 | 3,500 | 11.3 | 33.9 of a limit of 40 | 18.1 | 20 |

Sum: years = goal / (ceiling x 4 people x 10 months x 0.43). The formula gives 5.2 for mission 1, where the data
has 6, so it agrees with the one mission that was measured. The pace of later towns is an extrapolation. **Decided
(N; PRD FR-HOUS-02):** the ceiling is a value of the mission. In the story, each finished town makes the steward's
name better known.

### 1.3 The highest tax is always the best tax

Mood changes how many families come, and below 30 makes them leave (P). At 85 mood, two steps of extra tax (-14)
cost about two families a month and double the income. Once a town is full they cost nothing. **Decided (N; PRD
FR-HOUS-04), "a house saves for its next wall":** with tax above the default no house rises a tier (it keeps the
one it has); at the default a rise takes 2 months (E); below it, 1 month. High tax becomes a tool for a hard year,
low tax a way to a finer street. It needs one table (`housing.riseDelayByTaxStep`: 1, 1, 2, never, never) and one
line in the house inspector.

### 1.4 Three goals come free

| Goal | Why it asks nothing | Decided (N) |
|---|---|---|
| Mission 3, Memory 2 | a finished Marker Stair ties First Stone and Standing Work by itself (P 7.9), so a town without a single shrine wins the mission about Keepers | Memory 3 and the named knot Heard. Heard loosens by itself, since a year with no "yes" takes a cord from the starting 2 |
| Mission 4, 2 promises kept | the founding vow adds a kept promise every year (P FR-RELG-10), so two quiet years are enough and no request need be accepted | the goal counts Council requests only; the vow is shown beside them and is paid by its own benefit |
| Mission 4, 6,000 rings | see 1.1 | keep the figure, with the share |

## 2. The missions

Buildings, goods and people are the PRD's (8.7) unless marked N.

### 2.1 What is learned and what presses

| # | The one new idea | New things (P unless marked) | The decision that repeats through the year | Why waiting is a bad plan |
|---|---|---|---|---|
| 1 | Food comes once a year, eaters come every month | E: road, lots, well, plot, granary, stall, watch post. W: Council pays for deeds | W and the page of ideas by the other builder | eaters grow, the harvest does not; each deed is paid once |
| 2 | A house pays only when it is cared for | hall, reckoner, tax, wages, carried water, clay and pots, reeds and baskets, goods yard, court, healer, mender, paving, gardens, knots. **N: Naveth's order, the ten families** | at the turn of the year: how many pots and baskets go to Naveth for rings now, how many to one's own houses, which then pay more tax | a town of huts cannot pay for its next street: 2 rings of tax against 2.48 of wages per 10 residents a month; the Council's steps are paid once, and an order not filled is gone at the year's end |
| 3 | The same hands can be asked for twice | Ummelu, Kesti, vow, small feasts, fish, lentils, oil, tutor, music, quarry, silt yard, brickyard, block yard, lodge, Marker Stair; "keep at most" for a good in a goods yard (brought forward from mission 5, owner, 2026-12-26) | after harvest: seasonal hands to the stair; before it: which plots grow barley, lentils (Kesti's offering) or sesame | hands are free from Thresh to the end of the Swell only (P FR-MONU-10): a missed half-year is lost; a Reckoning with no "yes" takes a cord |
| 4 | Others need what you have | Valley Map, rest, dock, routes, flax, linen, beer, bridge, Dovar, great feasts, requests, Kept Word. **N: the share** | at each visit: sell, hold for the houses, or hold for a request | a year's quota not used is gone (P); requests have a date; the share leaves at the year's end |
| 5 | A store is a plan for a year you have not seen | groves, drying floor, spreading silt, "empty out" and reserves across several granaries, Nehiru, story court, pool | in Dust, after the Reading: buy grain now, or trust the river; silt to the fields or to bricks | groves need 2 years; silt can be gathered on 48 days only; the store shrinks each month |
| 6 | A town can live by its hands | copper, tools, name cords, cord school, healing house, granite, wood, Sun Needle | what the workshops make for the next caravan, and which tools stay for the quarries | half the food is bought: 6,300 rings a year (P C2); the copper runs down in sight |
| 7 | The river has a line of its own | Great Water Gate, wild floods, timber and resin, a 30-year limit | in Dust: move what stands low, pay for repairs, or crews to the gate | the limit; each Wild year costs 15 % of every waterlogged building (P) |
| 8 | Everything leans on everything | the Crown, all partners, a 40-year limit. **N: seven cords** | which town's request to honour, which strand to mend | the limit, and 15 knots that come loose after 4 months (P) |

### 2.2 Goals, trouble and the way back

| # | Goals (P unless N) | How it goes wrong | How it is mended |
|---|---|---|---|
| 1 | 250 residents, 60 barley | food runs out before Sickle | wells and a second field; families return (E) |
| 2 | 600 residents; 150 in tier 4 or better; Hearth 2 | the purse reaches its floor before baskets reach the houses | switch buildings off (their wages stop), send an order, raise tax for a season (1.3), lower wages |
| 3 | 900; Marker Stair; **N: Memory 3 with Heard** | crews take hands from the harvest; a cord is lost; silt and bricks fill the goods yards and baskets find no room | pause the site, nothing is lost (P); one "yes" stops the fall, two win a cord back; "keep at most" for silt and bricks, or another yard |
| 4 | 1,200; 6,000 rings; River 3; 2 promises kept (**N: requests only**) | everything sold, nothing left for a request | decline early at no cost; one broken word is outweighed by later ones |
| 5 | 1,500; 200 in tier 6 or better; Year in Store; Memory 3 | two empty years, no money for grain | silt, drying floors, "keep at most"; houses fall one tier at a time, with 3 months' warning (E) |
| 6 | Sun Needle; Hearth 4; Many Crafts; 100 in tier 8 | a closed route in a hungry season | the land route (300 units a year, P D1), stores, fewer exports of tools |
| 7 | Great Water Gate; 2,400; Dry Feet; Memory 4; 30 years | a low quarter is under water again | repair by payment or mender (P); rebuild above the line; "keep playing" after the limit |
| 8 | Crown; 3,500; Hearth 5, River 5, Memory 5; 40 years | one neglected chain loosens several knots | a frayed knot shows its months (P); only five of six are needed |

### 2.3 The turn of each mission as a rule

All use the event list of FR-MISS-07 or a flood shift (FR-FLOD-08). First values are N.

| # | Event | When | Announced | Size and reason |
|---|---|---|---|---|
| 2 | wave of migrants, only as many as find a free place | first day of a month, 3 months after 300 residents | one season before | 10 families, 40 people: two to three months' arrivals at once (paper: 14 a month). Food +40 a year is less than one 4x4 plot |
| 3 | flood set to Low | first Swell after the stair's first stage | by a true Reading | with Low floods every year a plot gave a median of 24 units, with Fair ones 66 (headless round 1) |
| 4 | request: grain for Orrin Marsh | after the first route has traded for a year | on arrival, 10 months to answer it in full | 100 barley: about 560 rings at import price, a third of the year's result with the share |
| 5 | Meagre again, and the partner's grain quota halved | the year after the first Meagre flood | with the Reading | imports fall from 900 to 450, exactly what PRD G7 needs in a Meagre year with every other source running |
| 6 | river route closed | the Swell after the Needle's second stage | with the Reading | closed for the Swell and Mudfoot, 4 months: 2 of the 6 visits, about 300 units, a little under two months of the town's food |
| 7 | flood set to Wild | the Swell after the Gate's second stage | by a true Reading | once by script; later years by the map's weights |
| 8 | seven requests, each repaid with one name cord | one every 4 months after the Crown's fourth stage, which spreads seven over the 3 years that the second half takes (P 8.10 E) | on arrival | about 100 rings' worth each for a cord worth 75: honour costs a little more than making it, but saves blue stone and a workshop's time |

Mission 8's cords: the Crown needs 12 (P). At most 7 come from towns; Sarhavel makes its own and the four for the
Keepers. Declining everything means 12 from one workshop, which makes 120 a year (P B2). So the choice changes
effort and story, never whether the Crown can be built.

## 3. How the systems push on each other

| Link | What happens | Status | From |
|---|---|---|---|
| Water (flood) -> fertility -> food | 5 points per flooded day, cap 255, 35 % carried over | E | 1 |
| Water -> roads, trade | flooded roads stop carters (E); no boats in Brim (P) | E / P | 1 / 4 |
| Water -> silt -> bricks, thin fields | 32 to 96 units a yard and year by strength | P | 3, fields 5 |
| Water supply -> housing, mood | a dry house stays a shelter; all houses dry: -45 mood | E | 1 |
| Food -> larders -> tier, mood | no food for 3 months: the house falls; hungry town -10 mood | E | 1 |
| Mood -> arrivals -> labour | none under 40, all at 100 | E | 1 |
| Labour -> everything | idle under 25 % staff; sectors filled in order | E | 1; the player's order 2 |
| Labour -> money | wages for hands at work | P | 2 |
| Housing -> money | tax by tier, from houses the reckoner passed | P | 2 |
| Money -> housing | tax above the default stops rises | N | 2 |
| Goods -> housing | baskets, pots, oil, beer, linen, name cords | P | 2 to 6 |
| Goods -> money | Naveth's order (N, 2); routes (P, 4) | N / P | 2 |
| Workshops, stores -> desirability -> housing | noise lowers, gardens raise | P | 2 |
| Fire -> housing, goods | risk by kind; kilns rise twice as fast as houses (8 against 4) | E / P | 1 |
| Health -> labour | a sick house does not work for 36 days | P | 2 |
| Keepers -> food, forecast, crafts, crews | boons of +10 to +20 % | P | 3 |
| Food, crafts -> Keepers | 2 units of the good per 100 residents a year | P | 3 |
| Field hands -> monument | up to 3 extra crews a lodge for half a year | P | 3 |
| Promises -> money | gifts; a broken record withholds the rescue | P | 4 |
| Money -> the valley | the share | N | 4 |

Which links are the subject of a mission (**X**), and which run in the background (o):

| | Flood and food | Water and housing | Labour | Fire, wear, health | Crafts | Money | Mood | Silt | Keepers | Monument | Trade | Promises |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **X** | **X** | o | o | | o | o | | | | | |
| 2 | o | **X** | **X** | o | **X** | **X** | o | | | | o (N) | |
| 3 | o | o | **X** | o | o | o | o | o | **X** | **X** | | o (vow) |
| 4 | o | o | o | o | **X** | **X** | o | o | o | | **X** | **X** |
| 5 | **X** | o | o | o | o | o | o | **X** | o | | **X** | o |
| 6 | o | **X** | o | o | **X** | o | o | o | o | **X** | **X** | o |
| 7 | **X** | o | **X** | **X** | o | o | o | o | o | **X** | o | o |
| 8 | o | **X** | o | o | **X** | o | o | o | **X** | **X** | o | **X** |

No mission has more than four subjects, except mission 8, whose task is to join them.

## 4. What the building groups give and take

Hands, rings and output from PRD 8.3 and 8.10; wages at 0.8 rings a hand a month.

| Group | Gives | Hands | Rings | Goods it eats | Ground and risk | Figure it moves |
|---|---|---|---|---|---|---|
| House lots | 5 to 30 places, 24 to 33 % of them workers | 0 | 10 | food, then up to 6 goods | near a road; fire +4 a month | residents, tax |
| Wells, carriers | water level 1 or 2 | 0 / 5 | 20 / 60 | none | groundwater / river bank | housing steps, mood |
| Flood plot 4x4 | 67 food in a Fair year | 4 for half the year | 32 | silt, if the water missed it | floodplain; flood strength | stores |
| Jetty, grove, drying floor | 57 fish; 36 dates; 60 dried fish | 5 / 3 / 2 | 55 / 50 / 35 | fish, for the floor | bank, groundwater; grove waits 2 years | stores, food kinds |
| Granary, stall, court | holds 600; feeds streets | 6 / 2 / 5 | 80 / 25 / 70 | none | lowers the street a little (P) | stores, larders |
| Clay, reeds, silt | 120 a year; silt by the flood | 6 / 5 / 4 | 40 / 35 / 30 | none | fixed places | crafts, bricks |
| Workshops | 120 units a year for 480 residents | 5 to 7 | 55 to 120 | 1 to 2 inputs per unit | lowers the street; kilns burn sooner | housing steps, rings by sale |
| Watch, mender, healer | risk back to 0; fewer sick | 3 / 4 / 2 | 30 / 45 / 35 | none | their round has a length | fire, wear, health |
| Hall, reckoner | tax at all | 10 / 4 | 300 / 70 | none | the round must pass the house | treasury |
| Tutor, music, tales, school | tiers 5 to 8 | 3 to 8 | 60 to 180 | tally cords, for the school | good neighbours | housing steps, Memory |
| Shrine, sanctuary | worship; a yearly question | 2 / 6 | 50 / 200 | one good a year | sanctuary is large | Memory, boons |
| Lodge, quarries, block yard | a monument | 18 / 12 to 14 / 4 | 160 / 120 to 180 / 90 | bricks, blocks, tools | rock; quarry lowers the street | Memory; takes the most labour |
| Rest, dock | 300 or 900 units a year | 6 / 8 | 150 / 200 and the route | what is sold | bank, map entry | stores, treasury |
| Gardens, paving, plaza, pool | desirability | 0 | 8 to 60 | none | place beside houses | housing steps |

## 5. What the town's figures change

| Figure | Line | What happens there | Status | Why this value |
|---|---|---|---|---|
| Residents | each 10 | 1 food a month; about 3 hands | E | PRD 8.10 A1, A4 |
| | each 480 | one more workshop per household good | P | B3 |
| Housing steps | tier 2 to 3 | the margin per 10 residents a month turns from -0.48 to +1.44 rings (all hands employed) | P | 2 - 2.48; 4 - 2.56 |
| | tier 4 / 5 / 6 / 7 / 8 | margin 3.36 / 6.36 / 9.52 / 13.76 / 20.08 | P | tax less share of workers x 0.8 |
| Mood | under 40 | nobody comes | E | a hungry, idle hamlet stands at 45 |
| | under 30 | families leave each month | P | below the line where nobody comes, so the town first stops growing |
| Mood, weights from mission 2 | best 90 | base 65; work -10 to +10; food -10 to +10; dry -45 to 0; healer 0 to +5; tax +8, +4, 0, -7, -14; wage 6 a step; feasts +3, +7 | N (tax, wage, feasts P) | today work +15 and food +20 reach 100 (E), so a fed town would not feel a tax step. The worst values stay, so a first hamlet still starts at 45 |
| Food in store at the Reading | 8 months | one family a month more, all next year | N | from the Reading in Dust to the next Sickle there are 8 months: such a town is sure of its bread |
| | under 8 months | the Reading's card names the month in which the store ends; no penalty | N | PIL-3 |
| | 1 year | knot Year in Store | P | |
| Debt | floor, by mission | the purse goes no lower: -300, -500, -600, -800, -900, -1,200, -1,600 in missions 2 to 8 | N | two months of the finished town's wages (table 1.1), rounded; replaces -2,000 |
| | rescue gift, from mission 3 | the same amount, once; withheld for a broken record (P) | N size | with 1,500 and -2,000, mission 2 would have the hole that was found in mission 1 today |
| | three years at the floor | nothing by itself: debt ends no mission (D_town_lost; the switch `treasury.failsByDebt` is gone) | decided | at the floor wages stop, and a town without hands empties like any other in trouble |
| | at the floor | hands get what is there; until a month is paid in full, mood counts the lowest wage step | N | settled as proposed (D_m2_data_and_map): with the hands at home the hall and the reckoner would stop too, and the debt could never end |
| Fertility | share of 255 | yield in proportion; harvest takes half | E | |
| | missed by the water | 35 % carried over; 120 points with silt (from 5) | E / P | |
| Watch coverage | 40 days without a warden | risk grows; mark at 60; from 100 a fire at 8 % a month | E | `risk.json`; no change proposed |
| Idle hands | above 12 % | notice, less mood, no Busy Hands | P | needs a definition, see section 7, row 8 |
| Short hands | above 10 % | the last sectors stand empty | E / P | |

### Sums checked against PRD 8.10

| Check | Result | Sure? |
|---|---|---|
| Mission 2 food: 9 plots x 67 | 605 against 600 eaten: closes with nothing over; plan 10 plots or a second granary | paper |
| Mission 2 goods: 150 x 0.25 pots, 600 x 0.25 baskets | 38 pots (one kiln makes 120), 150 baskets (**two** weavers, from about 480 residents) | follows from B1 to B3 |
| C1: tax 2,400, wages 1,490 | all in tier 3. With 150 people in tier 4: 2,700 and 1,544. If only filled jobs are paid: 1,168 | paper |
| Mission 3 food: 900 | 8 plots of 4x4 (536) and 7 jetties (399) = 935; 67 hands of about 297 | needs the map |
| Mission 5, Year in Store: 1,500 | a surplus of 30 a year with 450 imported (G7), 480 with 900: about three years of buying, 3 granaries | paper; worst case, every year Meagre |
| Mission 8 population in 40 years | 34 years at a ceiling of 6; about 10 at 20 | extrapolated (1.2) |

**Optional, not needed for the above (N): crews eat at the site**, 1 food per 2 crew-shifts. It would take 9 to
14 % of a town's yearly food while a monument is built (Stair 100 a year, Gate 324) and tie the granary to the
stone. Try it in mission 3 once the stair works; drop it if the settler starves.

## 6. Mission 2, for the builder

### 6.1 The year

| Months | What the player decides |
|---|---|
| Firstwater, Brim, Ebb | first day: answer Naveth's order (none, half, all). Field hands are free: build, dig clay, cut reeds |
| Mudfoot | sowing takes hands back: which workshop goes short? |
| Sprout to Ear | carried water and healers to the next street; gardens; purse at its lowest before the harvest |
| Sickle, Thresh | harvest and cartage; new lots while the granary is full |
| Dust | Reading; the order's last month: send the pots or keep them for the houses; tax step for next year |

### 6.2 Rules

| Rule | Source | Note |
|---|---|---|
| Wages: monthly, for **hands at work** only; field hands in their months | P, clarified N | gives "switch off" a price; PRD C1 paid every worker, about 380 rings a year more |
| Tax, hall, reckoner's visits | P 7.10 | |
| Tax above the default stops rises | N 1.3 | |
| Purse floor -300, for food, water, hall, reckoner, healer, reeds and baskets; arrears as in section 5 | W fields `debtLimit`, `debtOnlyFor`; N values | `rescueGift` 0, as in mission 1 |
| Council steps end the help | W | one new step kind: residents in a tier or better (the goal list already has that predicate) |
| Carried water, healer, mender; desirability; paving; court; goods yard; chains; policies; the player's labour order | P | roadmap M2-04 to M2-09 |
| Knots Clean Cups, Tended, Full Larders, Busy Hands, Black Ink, Year in Store | P | the goal needs 2 of the 3 of Hearth |
| **Naveth's order** | N | below |
| **Ten families** | N, event kind P | needs one trigger and one effect of M3-18 early |
| Arrivals: ceiling 8 | N 1.2 | mission value |

**Naveth's order.** From the second year on, on the first day of the year, Naveth asks for an amount of
household ware. The player takes all, half or none, and may fill it with pots, baskets or both. "Send now" works
from the goods yard until the last day of Dust. Each unit pays 80 % of the base price (P `trade.importMarkup`):
8 rings a basket, 9.6 a pot. First order 40 units; filled in full, the next is 20 larger, up to 120, one
workshop's year; filled in part, the next equals what was sent, at least 20. Refusing changes nothing. It is
no promise and does not touch the Kept Word. Why 40: 320 to 384 rings, about a third of the finished town's
yearly result, so it matters and does not decide. **Why at all:** the owner expects trade in mission 2, while
the PRD brings routes in mission 4. The order gives the choice "sell or keep" without a route, an import, a dock
or the Valley Map, and mission 4's requests reuse it.

### 6.3 Money on paper

Start 800 rings, then five steps, 900 in all, and nothing after them:

| Step | Rings | Why here |
|---|---|---|
| 40 residents | 150 | the hall and the reckoner cost 370 before the first tax |
| 100 residents | 150 | their food and water |
| 20 baskets in store | 200 | the chain works: 35 + 55 + 80 + 70 rings |
| 50 residents in tier 3 or better | 200 | the first houses that pay for themselves |
| 150 residents in tier 3 or better | 200 | the last help |

| Month | 0 | 6 | 12 | 18 | 24 | 30 | 36 | 44 |
|---|---|---|---|---|---|---|---|---|
| Residents | 0 | 82 | 165 | 248 | 330 | 412 | 495 | 600 |
| Tax / wages a month | 0 / 0 | 12 / 20 | 54 / 41 | 99 / 61 | 136 / 82 | 180 / 102 | 223 / 123 | 270 / 130 |
| Purse, with the order | 289 | **-256** | -157 | 158 | -218 | 289 | 888 | 1,857 |

Assumed: 13.75 people a month (43 % of a ceiling of 8), tier 3 from month 8, tier 4 from month 22, a building
bill of 3,640 spread over 32 months, orders filled in full. Results: the lowest purse is -256, hence the floor
of -300. Without the order the same building pace would need -935, so the town must build more slowly but is
not lost. The first six months of building alone cost 1,156 rings against 800 at the start: **not everything can be
built at once.**

**How hard waiting is punished, honestly.** A hundred people in huts lose about 5 rings a month when everyone
has work, and break even when fewer than 81 % have. Without a hall they lose about 25. So a town of huts is not
ruined, it stands still: it earns nothing back of a bill of 3,640 rings, and the last three Council steps never
come. If the settler shows that this is too soft, the first number to change is the tax of tier 2.

Finished town, paper: 52 lots (11 in tier 4, 41 in tier 3), 9 to 10 plots, 164 jobs for 193 workers. That leaves
15 % idle in season, above the 12 % of Busy Hands; a second clay pit and kiln for the order bring it to 9 %.

### 6.4 Data

`missions/m02_*` with a frozen map (112x112; reed, clay and level ground inside a well's reach of the plain,
the lesson of `D_food_and_fields`); 14 building kinds; walker kinds water carrier, healer, mender, reckoner;
producer blocks; stamps; `strands.json`; mood weights of section 5; the tax and rise table; steps and order;
migration ceiling; settler plan; texts with the turn letter.

### 6.5 Order of work: two deliveries

The roadmap builds all of M2 (37 tasks, 54 sessions at best) before mission 2 is played. To reach mission 2
sooner, the same tasks are cut in two.

| Delivery | Tasks | Sessions, best case |
|---|---|---|
| **A. Mission 2 can be played and won** | M2-01 to 10, 12, 13, 21, 27, 28, 30, 31; from M2-19 the crown; from M2-20 Treasury and Hands; art M2-24 to 26 | 32 |
| New rules of this page | M2-38 order 2; M2-39 ten families 1; M2-40 arrears, tax and rise, new step, ceiling 2 | 5 |
| **A in all** | | **37; realistic (x 1.3) 48** |
| **B. The rest of M2** | M2-11 (wear, sickness), 14 to 18 (presets, lenses, traces), 22, 23, 29, 32 to 37; rest of 19 and 20 | 22; realistic 29 |

These are the roadmap's sums. The first version of this table, which the owner read, had 34 (44) and 23 (30): it left
the opening task M2-01 in B, counted the ceiling as half a session, and took off about 1.5 sessions for five
models that exist (station, clay pit, reed camp, weaver, kiln). That saving is real but not yet in the sums.

What is left of A, in lines with files, tests and checks: `m2-build-plan.md`. Inside A: (1) data and the closure test; (2) labour order, wages, tax, purse; (3) chains, yard, court, tier 3;
**check with the settler: a town of tier 3 pays for itself**; (4) carried water, desirability, tier 4; (5) knots
and goals; (6) order and ten families; (7) map, texts, inspectors, balance. Until B the mender is not offered
(nothing wears yet), and Tended counts healer coverage only. **What differs from the roadmap:** only the order,
the 5 new sessions, and one trigger taken from M3-18. The playtest round and its triage still close M2.

### 6.6 What the settler must show

20 seeds, Steady. The bands are first guesses from the paper flow.

| Plan | Expected |
|---|---|
| Normal, with orders | 20 of 20 win; median between 3.5 and 6 years; purse never below -300 |
| No order ever taken | 20 of 20 win, later |
| Huts only, no baskets | does not win; its purse stays at or near the floor and growth stops; the town is still alive |
| All 800 rings on lots on the first day | recovers and wins, clearly later |
| Highest tax from the start | wins later than the normal plan, because no house rises |
| Two Low floods in a row | no lost town; at most a tier lost |
| Ten families with no free place | nobody comes, nothing breaks |
| Longest stretch with money, hands and nothing useful to build | under 24 days; the player's report of 400 idle days in 440 is what this guards against |

## 7. Contradictions found, and where they stand

| # | Between | Contradiction | Resolution | State |
|---|---|---|---|---|
| 1 | owner's wish of today / PRD 8.7 | trade is expected in mission 2; the PRD has it in 4 | Naveth's order in 2, routes in 4 | settled (D_campaign_arc) |
| 2 | today's money rule / PRD FR-ECON-06, `economy.json`, line C3 | -2,000 debt, 1,500 gift and 1,500 at the start are still the defaults and would return in mission 2 | values per mission (section 5) | settled for mission 2: -300, no gift, 800 at the start (D_m2_data_and_map); later missions open (O-17). The defaults stay in the PRD and in `economy.json` |
| 3 | today's money rule / recorded lines | `m01.funds.low` says that new rings come only at the turn of the year; `m01.letter.debt.1`, `m01.letter.debt.2`, `m01.letter.year.first.1` and `m01.allowance.2` say the same or call the allowance the only income. With payments for deeds that is untrue. Checked by reading, not every line of the batch | hold these back or record them anew; for the builder of that rule | **open**, with the builder of that rule |
| 4 | PRD 7.7 / 8.7 | the vow (mission 3) adds to the Kept Word, which begins in mission 4 | show the vow by itself; requests make the Word (1.4) | settled in the PRD |
| 5 | PRD 7.9 / 8.7 | Memory 2 in mission 3 comes with the stair | Memory 3 with Heard | settled in the PRD |
| 6 | PRD 7.1 / 7.9 | one ceiling of arrivals against goals and year limits that need three times as many people | ceiling per mission | settled in the PRD; the data keeps 6 until M2-40 |
| 7 | PRD 8.10 C1 / 7.10 | wages of all workers, or of filled jobs? | filled jobs | settled (D_m2_data_and_map) |
| 8 | PRD FR-LABR-06 / knot Busy Hands | seasonal hands are "available labour"; if they count as unemployed, a mission 2 town stands at 34 % idle for half the year and the knot can never hold | seasonal hands are not unemployed | settled (D_m2_data_and_map) |
| 9 | PRD 8.7 / bible, drafts 3 and 8 | "Tehal's people ask" and "the capital", on empty maps | the families who are coming ask; the far bank | settled in the PRD and the bible; drafts by the arc's appendix |
| 10 | PRD 8.7, map of mission 3 | names no clay and no reeds, but tier 4 needs pots, Ummelu baskets, bricks reeds | add both to the map brief | settled in the PRD and the roadmap |
| 11 | draft 5 / PRD 8.7 | "neighbours" who sell grain; the map has one | singular | settled; draft by the arc's appendix |
| 12 | draft 6 / PRD 7.9 | "a new knot"; Many Crafts exists from mission 4 | reword | draft by the arc's appendix |
| 13 | bible 3 / `D_voice_single` | three speaking voices; there is one | the bible's table stays as "whose words", with a note | settled by a note in the bible |
| 14 | bible 5, draft 8 / the spine | the crown's fate is left open, and Tavela hands over at the very end | the crown is passed on; she hands over at the turn (arc, section 3) | settled in the bible; draft by the arc's appendix |

## 8. Cost of what is new

| Proposal | Sessions (estimate by analogy with roadmap tasks) | With |
|---|---|---|
| Mission 2 rules | 5 | M2-38 to M2-40 |
| Bundle and campaign cord | 2 | M3-41 |
| The share | 1 | M3-42 |
| Goals of missions 3 and 4 | none of their own | M3-19, 22, 23, which are not built yet |
| Turns of missions 3 to 7 | in M3-18 and the mission tasks | M3, M4 |
| Seven cords | 1 | M4-34 |
| Crews eat (optional) | 1 | M3-16 |
| **Total without the optional one** | **9** | 372 before, 381 now, in the best case for the whole plan |

**Open, not asked (roadmap O-16):** a trial worth 1 session in mission 3, not in the sums. It would start with a
small settled core (one street, a well, a granary) laid by ordinary commands on the first tick, so that the same
first ten minutes are not played eight times.

## 9. Originality checklist, self-check

For the three files of this batch (this one, `campaign-arc.md`, `campaign-summary-ru.md`). Answered by their
author, so not an independent review. Only this repository was read.

| # | Answer |
|---|---|
| 1 | Written here with an AI coding assistant, from the setting, the pillars and the PRD of this project. |
| 2 | Not applicable: documents, not shipped files. Letters need records when they enter the catalogues. |
| 3 | No generating tool was prompted, and no other work was used as input. |
| 4 | One new place name (Far Bank of Sarhavel) and four terms, listed in the arc, section 7. In `docs/naming-list.json` (`storyNames`) as not yet checked; **not searched yet**. |
| 5 | Every new number has its reason beside it or in section 6.3, and is to be a tunable. |
| 6 | No screen is laid out. The order's card, the bundle on the victory card and the cord on the Valley Map need places in PRD section 9; so far only the cord has one. |
| 7 | Checked against the bible's sections 4 and 6: no enemy, no threat, no words for the steward, no figure in a spoken event line. |
| 8 | Not yet: no catalogue text was written. |
| 9 | The spine, the order, the share, "a house saves for its next wall" and the ceiling per mission come from this game's own ideas: the lent crown, knots that must come out exactly, the allowance turned round, rings worn on a cord, a steward's good name. The author was not working from any particular game; the owner should say if they see a resemblance. Accepted; PRD Appendix A, rows A24 to A28. |
