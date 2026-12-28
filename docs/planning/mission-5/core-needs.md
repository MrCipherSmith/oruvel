# What Orrin Marsh needs from the core

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26 to 28). What was built, what changed and the owner's choices are in
> `docs/planning/decisions.md`: `D_groves`, `D_granary_reserve`, `D_silt_on_the_fields`, `D_dry_season`, `D_thin_pair`, `D_nehiru`, `D_orrin_marsh_goals` and `D_mission_5`.
> The goals are 1,100 residents, 60 of them in painted houses or better, and 900 food in store, not those named here.

**Who builds what (2026-12-26).** With mission 3: gathering silt, the working months of a kind (`producer.months`, for part 2 as well), the crop of a plot, the scripted flood on which part 5
is laid. With mission 4: trade routes with fixed months, a quota for this year and next and a cap for a visit (part 6), requests, the valley's share (part 9). Here: part 1, spreading silt, `holdBack`, and part 5 on top of
mission 3's script.

For the builder of the rules. Each part gives the rule with its values, what is saved, what is refused or said, and acceptance tests.
**Known** = the requirement is in `prd.md` and its numbers are taken from there; **new** = proposed here, to be added to the PRD first.
All numbers are tunables. "Must" = without it the mission is not the mission of the brief. "Can wait" = the draft shows how to do without.

| | Rule | Known or new | Need |
|---|---|---|---|
| 1 | Groves that mature | FR-FARM-05 | **built** |
| 2 | The dry season of the drying floor | known (FR-FARM-10, FR-PROD-06) | **built** |
| 3 | Gathering and spreading silt | FR-FLOD-09, FR-FARM-08, FR-FARM-09 | **built** |
| 4 | Store policies | FR-STOR-02, -03; the reserve new | **built**, but for one good a granary |
| 5 | The pair of thin years and the halved quota (**built**, `D_thin_pair`) | the turn known (PRD 8.7), its schedule and guards new | must |
| 6 | The neighbour who sells grain | known (FR-TRAD-01 to -08); two fixed months new | must |
| 7 | Months of food, and early signs | page **built** (FR-STOR-05); signs new | must |
| 8 | Nehiru | known (FR-RELG-01 to -09, -12); emblem new | must for the real goals |
| 9 | The lower valley share | known (FR-ECON-08); 25 % new | can wait |
| 10 | Goals: tier *or better*, a knot, Memory | known (FR-MISS-03) | must for the real goals |
| 11 | Small faults and gaps found on the way | new | can wait, one of them soon |

## 1. Groves that mature (**built**)

In the core since this branch: `producer.grove` in a kind's sheet (`packages/content/src/schema/town.ts`, `GroveDef`), the rule in
`packages/sim-core/src/systems/goods/grove.ts`, its tests in `tests/scenarios/groves.test.ts`. This draft's values stand in `own.json`,
`changes.date_grove`; the shared stand-in of the other drafts is as it was.

**Rule.** A grove is a year older on the first day of Mudfoot if it has stood for 8 months by then. From age 2 it gives 36 dates once a year, times the share of the full crew it had
over the year. It asks for 1 hand while it is young and for 3 once it bears, and the flood has no part in it. It stands only where groundwater lies under all six tiles.

**What differs from the first text of this section**
- **Picked in Sickle, not in Thresh.** The PRD (FR-FARM-05) says Sickle, and it stands above this draft. The month is data (`picksInMonth`).
- **No saved state.** The age follows from the day the grove was planted, and the year's work uses a number that every producer has. So there is no new save version. A grove that burnt
  down and was rebuilt is young again.
- **The hand of a young grove counts as a full crew**, so the first picking is a whole one.
- **No wear.** A grove has no walls, like a plot or a garden. In the first picture the sign "the walls are cracked" hung over the palms. It can still burn.
- **All of a year's fruit is carted**, also the last basket; without a store it waits in the grove and nothing is lost.

**Shown.** The panel names the month and year of the first picking, later of the next one, and the share of the year's care that is done. The model is young, grown, or full of fruit from Ear to the picking.
The Almanac has a page for it.

**Not built.** The question before a young grove is pulled down.

## 2. The dry season (**built**)

> Built 2026-12-28 as `D_dry_season`. Not built: the month beside the price in the list of buildings. Granaries send nothing to workshops, so the fish of a floor comes straight from the jetties, while the stores have enough of it.

**Rule.** `drying_floor` works only in `dry.months` = Stalk, Ear, Sickle, Thresh, Dust. Outside them it is *out of season*: it takes in no fish, makes nothing, asks for no
hands and pays no wages; what lies on the floor stays. In season: 2 fish to 2 dried fish a cycle, 60 units a floor and season at 2 hands. **Dried fish** is a kind of
food of its own in a larder.

**New here:** fish is taken for drying only above a floor the player sets, `dry.keepFish` = 20 units in the town's granaries, so that floors never empty the stalls in a thin year.

**State.** None for the season (it follows from the date). `keepFish` per building, one integer.

**Says.** "Out of season: starts in Stalk" (never drawn as a fault; no red sign). In the building list the month stands beside the price.

**Tests**
- Given a staffed floor with fish in Sprout, when the month passes, then no dried fish is made and its hands count as free.
- Given the first day of Stalk, then the floor asks for 2 hands and for fish the same day.
- Given 15 fish in the granaries and `keepFish` 20, when a carter is free, then none is sent to the floor.
- Given a house with fish and dried fish only, then its larder counts two kinds of food.

## 3. Gathering and spreading silt (**built**)

> Built 2026-12-28 as `D_silt_on_the_fields`. Otherwise than below: the choice of the town also decides for the fields (with "fields first" every field asks; at a field one may say always or never), no tile keeps a bit (the units
> spread this year say which tiles are done, in their order), and the yard gathers by the rule of mission 3. Not built: silt ground in the water lens.

**Rule, gathering.** In Mudfoot and Sprout a `silt_yard` (4 hands, touches floodplain or marsh) gathers 1 unit from each silt-holding tile within `silt.reach` = 6, at most `silt.gatherPerDay` = 2 a day,
so 96 a year. A floodplain tile holds silt if this year's flood covered it and nothing stands on it; a marsh tile always. What is not gathered by the end of Sprout is gone. A tile in
reach of two yards belongs to the older one.

**Rule, spreading.** A plot has the switch `spreadSilt` (off). While it is on, the plot asks for `silt.dosePerTile` = 1 for each of its tiles the flood missed; a tile that gets its dose by the end of Sprout gains
`silt.spreadFertility` = 120, up to 255. Covered tiles take none. Priority between takers of silt is one choice for the town, `silt.first` = `fields` or `bricks` (**new**: the yearly decision deserves one button, not a visit to every plot).

**State.** Per map tile one bit "holds silt" and one bit "got its dose", both cleared on the first day of Stalk; per plot the switch; per yard the units gathered this year; per town `silt.first`.

**Says.** Plot: "The water did not reach 12 of 16 tiles. Silt can help until the end of Sprout" with the switch in the line. If the yards hold too little: "12 doses asked, 5 in store". From Stalk on: "Too late this year".
The water lens shows silt ground of this year and whose yard it is.

**Tests**
- Given a Meagre flood and a 4x4 plot wholly above it with fertility 60 on every tile, when 16 silt are delivered by the last day of Sprout, then each tile stands at 180, and the harvest is 16 x 6 x 180/255, rounded down as today's harvest rounds.
- Given 5 doses for 12 dry tiles, then exactly 5 tiles gain, in tile order, and a second run of the same seed picks the same five.
- Given a dose that arrives on the first day of Stalk, then it is refused and goes back to the yard's store.
- Given a yard beside a marsh pocket of 20 tiles within reach and nothing else, when the flood is Meagre, then it gathers 20.
- Given `silt.first` = `bricks` and silt for only one of them, then the brickyard is served first.
- Given a harvest after spreading, then the next year keeps 35 % of what is left, as for flood silt.

## 4. Store policies (**built**)

> The rules per good came with mission 3. `holdBack` was built 2026-12-28 as `D_granary_reserve`, simpler than below: one number of units for all the food of a granary, not one for each good. The reserves close again when a harvest has filled them.

**Rule.** Per granary and goods yard and per good: `accept`, `refuse`, `keepAtMost n`, `emptyOut`.
- `keepAtMost n`: carters bring no more once stock plus what is on the way reaches n; what is above n stays until eaten.
- `emptyOut`: takes nothing in; whenever a carter of the building is free it carries a load to the nearest store that accepts the good and has room.
- **New, "for the thin year":** `holdBack n`: buyers of stalls may take the good only while more than n is in this building. One switch on the Stores page opens every held store at once. This is what makes a reserve
  a *decision*: without it the stalls eat the reserve in the good year. It replaces the need for a separate reserve building.

**State.** Per store and good one enum and one integer; one flag per town, "reserves open", with the day it was set.

**Says.** A stall that finds only held grain says "The grain here is held back", with the switch as its "show me", never "no food". When a tenth of the residents has less than one month in the larder and grain is held, the Herald asks once whether to open.
Refused: `n` above the building's room (`reject.store.overRoom`).

**Tests**
- Given `keepAtMost 100` with 90 in store and a carter on the way with 12, when another load looks for a store, then it goes elsewhere.
- Given `emptyOut` and no other store with room, then the grain stays and the inspector names the reason.
- Given `holdBack 200` with 210 in store, when a buyer wants 24, then it gets 10.
- Given reserves opened, then the next buyer may take from held stock the same day; given a harvest since then that fills the store above n, then the flag closes by itself and the Herald says so.
- Given a store that burns, then policies are kept for the rebuilt one.

## 5. The pair of thin years (**built**)

> Built 2026-12-28 as `D_thin_pair`. The names of the numbers in `mission.json` are others than below, and the day is set by them. Everything the partner sells is halved, not the grain alone. The state stands in the section of the works, not in a block of the mission. `herald.orrin.after` comes in Ebb of the first better flood, not with its first covered tile.

**Rule.** The mission file holds one scripted pair:

```json
"thinPair": { "notBeforeYear": 4, "latestYear": 7, "residentsAtLeast": 400, "second": "meagre", "quotaPercent": 50, "after": "atLeastLow", "neverThree": true }
```

1. Until the pair starts, two Meagre floods never follow each other: a Meagre draw after a Meagre year becomes Low.
2. The first Meagre flood in or after `notBeforeYear` with `residentsAtLeast` people is the *first thin year*. If none was drawn by `latestYear`, that year's flood is Meagre.
3. In Dust of that year the Reading says Meagre and is certain; the partner's grain quota for the next year becomes `quotaPercent` of its value: 900 to 450. The letter of the neighbour comes on the same day, and the Council's a week later.
4. The next flood is Meagre. The one after is at least Low. From then on three Meagre floods never follow each other.
5. *Met* on the last day of Sickle of the second thin year: in no month of it had fewer than 90 % of the residents food. Met: the letter `letter.orrin.met`, and the quota is 900 from then on, even in thin years. Not met: `letter.orrin.notMet`, quota 900 again from the next year.

The draw itself stays on its own random stream: one number a year is always consumed, whether or not the script overrules it, so that later years do not depend on the script.

**State.** Stage (`waiting`, `first`, `second`, `done`), the year of the first, the lowest monthly share fed, met or not. All in the mission's own block, versioned.

**Signs and their days.** The texts are in `text.ru.json`:

| Day | Key |
|---|---|
| first day of Ebb, first thin year | `herald.orrin.firstThin`, `.advice` |
| first day of Dust | `herald.orrin.told`, `.advice`; `letter.orrin.half` |
| day 7 of Dust | `letter.orrin.council` |
| first day of Firstwater, i.e. a season before the harvest is known | `herald.orrin.season` |
| first day of Ebb, second year | `herald.orrin.day` |
| last day of Sickle | `herald.orrin.met` or `.notMet`, and the letter |
| first covered tile of the middle band, first better flood | `herald.orrin.after` |

**Tests**
- Given draws Meagre, Meagre in years 1 and 2, then the floods are Meagre, Low.
- Given a Meagre flood in year 4 with 399 residents, then the stage stays `waiting`; with 400 it becomes `first`.
- Given no Meagre draw in years 4 to 6, then year 7 is Meagre and is the first of the pair.
- Given stage `first`, when Dust comes, then the forecast shown is Meagre with "certain", and the quota on the Valley Map reads 450 for next year on the same day.
- Given two runs of one seed, one with the script and one without, then the draws from the third year after the pair on are the same.
- Given a save made between the letter and the second flood, when it is loaded, then the second flood is Meagre and no letter comes twice.

*Without it:* the ordinary draw at 35 % Meagre brings such a pair by itself within ten years in 57 towns of 100 (from the odds; the reading then says so only seven times in ten). The settler's seeds show how that plays.

## 6. The neighbour who sells grain (**built** with mission 4, in the draft since 2026-12-28; the halved quota with section 5)

FR-TRAD-01 to -08 with one river partner, **Upper Nabet**: sells barley 900 a year at 5 rings (the PRD's import price with the river route), lentils 200 at 6; buys pottery 120 at 7 (partners and goods from the PRD's table; quotas and prices are proposals). Route: river dock, opening 200.

**New:** the visits have *fixed months*: Dust, right after the Reading, and Sprout, when the flood is known; at most half of the year's quota on each. That is the heart of the yearly decision: in Dust one buys blind, in Sprout late. An import order "up to N" is a standing order
as in FR-TRAD-04; a line under it says what the next boat would bring and cost.

**State.** As for all routes, plus per partner a quota for this year and next.

**Tests**
- Given a quota of 900 and an order "up to 2,000" with 0 in stock, when the boat comes in Dust, then it brings 450.
- Given 1,000 rings and grain at 5, then 200 units are bought, not refused as a whole.
- Given 450 already bought this year of 900 and the quota for *next* year halved, then the Sprout boat of this calendar year still brings its 450.
- Given a full granary, then the rest stays on the dock and counts as bought, and the Trade page says so.

*Without it:* the draft uses the caravan block of mission 2 with a load of grain. It asks for a pack-animal yard at a granary, is limited by the rings in the purse, and knows no order in advance.

## 7. Months of food, and early signs (the count is **built**, the signs are not)

The Stores page of the town's sheet has answered this since `D_stores_and_overview`, which this draft did not know: food in the granaries, the same with stalls and
larders, the time to the harvest, and one sentence that says whether it lasts. Nothing more is needed in the core.

What is left belongs to the mission and comes when it joins the game:

| Sign | When | Where |
|---|---|---|
| talk in the yards, `herald.orrin.larder` | food runs out before the harvest, once a year | Herald |
| the count, `count.orrin.shortStore` | in Dust, if both fish and stores do not reach | Herald |

**State.** One "said this year" flag per line.

**Test.** Given food for 4 months in Dust and 8 months to the harvest, then the line comes once, and not again in Firstwater.

## 8. Nehiru (**built**)

*Built as `D_nehiru`.* It differs from the text below in three points: houses wait one month longer from three cords and two from five; the first day of answer comes 192 days after the shrine at the earliest; a feast goes to a standing stone only, not to a monument.

As FR-RELG-01 to -12. The values that touch this mission: Reckoning on the first day of Dust, *after* the marker is read; offering lamp oil, `relg.offeringPer100` a year; feast place the nearest standing stone (`statue_small`) or monument.
Boon: work crews +15 % labour. Strong boon: houses wait one month longer before they fall (3 to 4). In this town the strong boon is worth more than anywhere else, and it is earned *before* the thin pair, not in it.

**Emblem for the shared shrine's mast (words only):** a plain upright slab of pale stone, taller than wide, its top cut slantwise; on its left edge seven short notches one above another, the lowest worn smooth, the topmost fresh and light; a small oil lamp stands at its foot. No face, no hand, no sign of
writing. In one colour: the slanted slab with seven teeth on one side. It must differ from the measuring post of the river, which has marks across its whole width and stands in water.

**Tests**
- Given a town that starts mission 5, then all four Keepers have a bond at `relg.bondStart`; given mission 4, then Nehiru is absent from every list.
- Given all three answers "yes" on the first day of Dust, then the bond rises by one that day and not in any other month.
- Given a bond of 5, when a house lacks a need, then it falls after 4 monthly checks and not after 3.
- Given no standing stone and no monument, when a feast is asked for, then it is refused before anything is paid (`reject.feast.noPlace`).

## 9. The lower valley share (can wait)

FR-ECON-08 with `treasury.valleySharePercent` = 25 in this mission against 40 in Dalmuth, taken on the last day of Dust from the tax of the year. At 1,500 residents that is about 3,400 of 13,500. The line at the turn of the year, `herald.orrin.share`, names what it did elsewhere.
**Test.** Given 1,000 rings of tax and 500 of exports, then 250 are taken; given a purse of 100, then it goes to -150 and no further payment is asked.
*Without it:* the draft's town is richer than the real one. `reasons.md` counts it by hand.

## 10. Goals (**settled**)

*Settled (`D_orrin_marsh_goals`): the owner keeps 1,100 residents, 60 in painted houses or better and 900 food. The core has every kind of goal named below.*

- `housing_tier` with **or better**: garden residence, terrace residence and higher count together. Today's core does this already.
- `knot`: Year in Store tied (food for 10 months in store) at the moment of victory. Today a strand can be asked for, not one knot. `{ "kind": "knot", "knot": "year_in_store" }`.
- `strand memory 3`: needs the Memory knots (story court, standing stones, Nehiru).

**Test.** Given the knot tied and then loosened before the last goal is met, then the mission is not yet won and the goal line says "slipped", not "done".

## 11. Found on the way

- **An empty lot counts only wells.** *Settled (`D_water_for_empty_lots`): in this mission the carrier's visit counts for an empty lot too.* Before, a street beyond the wells' reach stayed empty for good although carriers passed it.
- **A plot grows its kind's first crop.** Sesame needed a stand-in building (`sesame_bed`) although `allowedCrops` names it.
- **The settler opens end streets that wells cannot reach** (`well` looks 16 rows up and down) and spends the whole purse on the caravan's load (`trade: "load"` ignores `tradeKeep`).
- **The carrier station** *Settled (`D_station_by_the_marsh`): it stands by the river or a marsh, in every mission.*
- **Emergency quests.** Not needed. The mission is complete without any.
