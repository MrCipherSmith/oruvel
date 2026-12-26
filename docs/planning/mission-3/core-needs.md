# Mission 3, Tehal: what the core still needs

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26). What was built, what changed and the measurement on the
> real rules are in `docs/planning/decisions.md`, `D_works` and `D_mission_3`.

For the builder of the simulation. Each part gives the rule with its values, the state to save, the
refusals and messages, and tests. Values are tunables in data files, never in code. "PRD" marks what
`docs/planning/prd.md` already says; **new** marks what this mission adds or makes exact. Where the PRD
is complete this file repeats only the numbers the tests need.

| # | Part | PRD | Without it | Size |
|---|---|---|---|---|
| 1 | Seasonal hands offered in an order | FR-LABR-06, FR-FARM-03 | the idea of the mission is gone | S |
| 2 | Marker Stair, works lodge, crews | FR-MONU-01 to 10 | no goal | L |
| 3 | Keepers: bonds, Reckoning, offering, small feast | FR-RELG-01 to 12 | no goal, no name of the mission | L |
| 4 | Founding vow | FR-RELG-10 | **can wait** | S |
| 5 | The scripted Low flood with a true Reading | 8.7 script table, FR-FLOD-03 | no turn | S |
| 6 | Forecast that can be wrong | FR-FLOD-03 | the turn still works; the stair has no benefit | S |
| 7 | A crop is chosen on the plot | FR-FARM-01 | lentils and oil only as stand-in kinds | S |
| 8 | Silt with working seasons | FR-FLOD-09, FR-FARM-08, FR-PROD-06 | bricks from clay only | M |
| 9 | Two recipes in the brickyard | FR-PROD-07 | either 8 or 9 must exist | S |
| 10 | Turn-back post | FR-ROAD-06 | **can wait** | S |
| 11 | Blocks and block yard | FR-MONU-03 | part of 2 | S |
| 12 | A settled start | new | **can wait** | S |
| 13 | Knot Heard and the goal "Memory with a named knot" | 7.9 | no goal | S |
| 14 | "Keep at most" for each good | FR-STOR-02, 03; **built** on this branch (roadmap M3-44) | full yards push the baskets out, whole streets fall | S |

Order to build: 7, 1, 8 with 9, 11 with 2, 6, 5, 3, 13, 14, and then 4, 10, 12. After 7, 1 and 5 the draft can
already be played with its true question, the stair replaced by goods in store.

---

## 1. Seasonal hands

**Rule (PRD).** Hands of a plot are busy from sowing until its harvest is carted away, at the latest
the end of Sickle. From then to the next sowing they are *seasonal hands*. They are offered first to
works lodges, then to the sectors in the player's order.

**New, made exact.**
- A lodge takes seasonal hands only for whole crews of 6, at most `monu.seasonalCrewsPerLodge` = 3.
- On the first day of Mudfoot every plot that will be sown calls its hands back. A crew on its way
  finishes its shift (3 days at most) and then dissolves. Plots come before lodges in Mudfoot **whatever
  the order of the sectors**, unless the player has switched "fields first" off in the lodge. This is
  the one mercy of the mission: forgetting costs nothing, choosing does.
- Seasonal hands with no work are not counted as unemployed for mood or for the knot Busy Hands.

**State.** Per plot: hands and the day they became free. Per lodge: number of seasonal crews, switch
`fieldsFirst` (default on). **Messages.** `voice.m03.hands.1` on the first day with 20 or more seasonal
hands without work and a site or silt yard short of hands (once a year); `voice.m03.hands.2` when plots stand
unsown on the 6th day of Mudfoot because a lodge holds their hands (once a year).

**Tests.**
- Given 10 plots with 40 hands, a lodge and an open earthwork, when the last cart of Sickle is unloaded,
  then 18 of the 40 form three extra crews and 22 are offered to the other sectors.
- Given the same town, when Mudfoot begins with "fields first" on, then after 3 days no seasonal crew
  is left and every plot has its hands.
- Given "fields first" off, when Mudfoot begins, then the crews stay, the plots report the reason
  "no hands: they are at the site", and the message comes on the 6th day.
- Given no lodge, the same hands are never reported as unemployed in the mood sum.

## 2. The Marker Stair

**Rule (PRD).** Site of 3x5 on a river bank; three stages; progress of a stage is the lower of materials
and labour; only the matching trade works on a stage; the site can be paused and loses nothing.

| Stage | Type | Material | Labour (crew-shifts) | Seasonal crews |
|---|---|---|---|---|
| 1 | earthwork | 30 bricks | 120 | yes, Earth |
| 2 | lifting | 24 chalk blocks | 80 | yes, Lift |
| 3 | finishing | 30 bricks | 40 | no |

The division of the 60 bricks into 30 and 30 is **new** and decided by the project owner: the first stage must be within reach before the
quarry has cut a block, so that the turn can come early in the mission. One lodge has 18 workers, 3
crews and costs 160 rings; a crew gives about 60 shifts in a year; the whole stair takes one lodge about 1.2
years and two harvests of seasonal hands about 0.7.

**New: where it may stand.** All 15 tiles land or plain, the lower short side at most 4 tiles from the river.
The map marks the rectangle it was made for (37:61, turned to the west); the player is not bound to it.

**State.** Site: position, turn, stage, delivered amounts, labour, paused, day each stage was done. Lodge: trade
of each crew, or "follow the site"; days of retraining left. **Refusals.** `reject.site.bank` (too far from
the river), `reject.site.uneven`, `reject.site.second` (one stair in a town), `reject.site.notAllowed`.
**Reasons shown on the site.** no bricks, no blocks, no crew of this trade, no block yard, paused, crews gone to
the fields.

**Tests.** The PRD's, and:
- Given 30 bricks delivered and 60 labour, the first stage stands at 50 per cent and names the crews as
  the limit.
- Given the first stage done in Thresh, then the letter `letter.m03.stair.first` arrives once, and the next
  Reading is the scripted one (part 5).
- Given a site paused for a year, all amounts are the same when it goes on.
- Given the finished stair, forecast accuracy is 85 per cent from the next Reading on, and not before.

## 3. Keepers

**Rule (PRD), with this mission's values.** A bond is 0 to 5 cords and starts at 2. It changes on one day a
year only.

| | Ummelu | Kesti |
|---|---|---|
| Reckoning, in the letters "День ответа" (Day of Answer) | last day of Ebb | last day of Ear |
| Offering | baskets | lentils |
| How much | 2 for 100 residents, at least 6 | the same |
| Feast place | nearest road tile on a river bank | nearest granary |
| At 3 or 4 cords, until the next Reckoning | forecast +10 points, fishing +20 % | plots +10 % |
| At 5 cords, as well | not in this mission | sickness lasts half as long |

Questions: **Tended** (60 % of residents lived in homes with this Keeper's service, average over the
season), **Offered** (the sanctuary holds the offering; it is used up that day), **Feasted** (a feast since the last
Reckoning). Three or two "yes": +1 cord. One: no change. None: −1. At 0 cords: mood −4, and nothing else
ever.

**New, made exact.**
- **Before a shrine stands nobody asks.** The first Reckoning of a Keeper is the first one that falls at
  least 120 days after the town's first shrine or sanctuary of that Keeper, or in year 4, whichever is
  earlier. A town of year 1 must not lose a cord for a building it could not know about.
- A shrine: 1x2, 50 rings, 2 workers, step budget 26. A sanctuary: 4x3, 200 rings, 6 workers, step budget
  40, one per Keeper. A shrine alone can answer Tended only. In this mission **a shrine keeps a small offering
  box of 12 units**, so a town under 600 people can answer Offered without a sanctuary. From mission 4 on
  the PRD's rule holds alone. (Decided by the project owner: a sanctuary of 200 rings in year 3 would come too early.)
- Small feast: 120 rings and 30 food; 1 month of preparation; +3 mood for 3 months; at most 3 feasts a year count for
  mood. It asks for **no hands**, but in the working months half as many people come to look, which is
  only seen and not counted.
- The notice comes one month before, with the three answers as they stand and what is missing.

**State.** Per Keeper: arrived, bond, last Reckoning and its three answers, day of the last feast, boon until;
per house: Keeper services met in this season; per sanctuary or shrine: offering in store. City: feasts
this year, feast mood until.
**Refusals.** `reject.feast.noPlace`, `reject.feast.noRoute`, `reject.feast.running`, `reject.funds.short`,
`reject.food.short`. A refusal comes before payment.
**Messages.** Notice a month before; the answer on the day: `voice.m03.ummelu.yes / .no`,
`voice.m03.kesti.yes / .no` ("no" only when a cord was lost). Two lines a year at most.

**Tests.**
- All eight combinations of answers give the stated change on the last day of Ebb and on no other day.
- Given 700 residents, the offering is 14 baskets; given 200 residents, it is 6.
- Given 13 of 14 baskets on the day, Offered is no, and the 13 stay in store.
- Given a town without a shrine in year 2, no Reckoning takes place and the bond stays 2.
- Given three years without any "yes", the bond goes 2, 1, 0 and stays 0; mood is 4 lower; no building,
  good, resident or shift of labour is lost by it.
- Given bond 3 with Kesti at the Reckoning, a plot's expected yield is 10 per cent higher from that day until
  the next one; the inspector names the reason.

## 4. The founding vow (can wait)

**Rule (PRD).** One of three or none, chosen on the briefing, checked on the first day of each year.

| Vow | Duty | Benefit while kept | Why it is small enough |
|---|---|---|---|
| Open Granaries (Открытые житницы) | half a year of food in store at the Reading | families arrive 20 % faster | helps exactly where it asks for care |
| Lit Lamps (Негасимые лампы) | every shrine above half staff all year | shrine-keepers walk 6 tiles further | saves about one shrine |
| Clean Bank (Чистый берег) | no workshop within 4 tiles of the river | fishing +15 % | 9 fish a jetty and year |

**New.** A year that is the scripted low year does not break Open Granaries: the vow is asked about, the answer is
shown as "not this year", and the benefit simply rests. A vow must not punish the one year the mission
takes away. (`design.md` first said a broken vow costs a cord with both Keepers. That is withdrawn: the PRD's rule
is kinder and has one consequence instead of two.)

**State.** Vow id or none, kept and broken years, benefit on. **Tests.** The PRD's, and: given Open Granaries
and the scripted low year, neither the kept nor the broken count changes.

## 5. The low year

**Rule.** The mission has one scripted flood.
- **Trigger:** the first Reading (first day of Dust) after the first stage of the stair was completed. If no
  stage is complete by the Reading of year 6, that Reading is the trigger. **New:** the PRD says "the first Swell
  after the first stage"; a stage finished in Dust or in the Swell would then bring a flood nobody announced.
- At the trigger the coming flood is set to Low and **the Reading is true**, whatever the accuracy. Interface and
  Herald do not say that it is scripted.
- It happens once. The flood after it is at least Fair, so that nobody meets two hard years in a row by script.
- No drawn Low flood may come in the two years before the trigger year if the draw can still be changed:
  the lesson needs to be the first of its kind the player prepares for. The weights are 0 / 25 / 45 / 25 / 0
  (Meagre to Wild).

**The announcements.** (a) stage 1 done: `letter.m03.stair.first`, Herald `announced.1` or `.2`;
(b) first day of Sickle before the Reading: `season.1` or `.2`. The trigger is not known then if the stage
is finished later than Sickle; the line is left out in that case; (c) the Reading: `letter.m03.low.reading`,
`reading.1` or `.2`; (d) the day the water stands highest: `day.1` or `.2`; (e) the last day of Sickle after it: met or
not met.

**Met** means: from the peak to the end of that Sickle no month ended with more than 10 % of homes without food.
**Not met** otherwise. Met ties nothing and pays nothing except the letter; not met takes nothing. The year is its own
reward and its own price.

**State.** Script: waiting, armed (year), done; the worst share of homes without food since the peak.
**Tests.**
- Given the first stage done on day 200, the Reading on day 217 says Low and the flood of the next
  Swell is Low, with every seed.
- Given the first stage done on day 230 of year 5, the Reading of year 5 is drawn as usual and that of
  year 6 is the scripted one.
- Given no stage by the Reading of year 6, that Reading is scripted.
- The scripted flood comes once in 20 years of any run. The year after it is never Low.
- Given homes without food at 9 % and 11 % in two runs, the letters are "met" and "not met".
- A save made between the Reading and the peak continues to the same flood.

## 6. The Reading that can be wrong

**Rule (PRD).** Right with 70 per cent, else one step off. +15 points with the stair, +10 with Ummelu's boon; at most
95. **New.** The error goes up or down with equal chance; at an end of the ladder of the mission's
possible strengths it goes inwards. The draw of the flood and the draw of the error come from two streams,
so that building the stair never changes the river. The panel of the Reading shows its accuracy in words and in
per cent: this mission is the first in which it matters.
**State.** Announced strength, true strength (never shown by the interface before the peak), accuracy used.
**Tests.** Over 2,000 seeded readings the share of right ones is within 3 points of the stated value; the
floods of a seed are the same with and without the stair.

## 7. The crop of a plot

**Rule (PRD).** The player picks a plot's crop in its inspector; the choice counts from the next sowing. This
draft had to use two extra kinds of building (`lentil_plot`, `sesame_plot` in `own.json`); **they go away with this
rule.** Yields per tile and year at a full crew on good ground: barley 6, lentils 5, sesame 4.

**New: what makes lentils worth a narrow plain.**
1. A second kind of food for painted houses (tier 5 needs two). Fish does this too, but binds hands all year.
2. Kesti's offering.
3. **Lentils rest the soil:** a plot that grew lentils keeps 60 per cent of its fertility to the next year instead of
   35. On the upper two steps, which a low flood misses, barley after lentils brings about 40 per cent more than
   barley after barley. So the good answer to the low year is prepared two years ahead by whoever cares to.
   Decided by the project owner; the 60 is a tunable. Without point 3 a player grows exactly one plot of lentils.

**State.** Crop now, crop of the next sowing. **Tests.** Given a change in Stalk, this year's harvest is the old crop; given
lentils in year 1 and a missed plot in year 2, fertility at sowing is 60 per cent of the first year's.

## 8. Silt

**Rule (PRD).** Yard 2x2, 30 rings, 4 workers, only in Mudfoot and Sprout, tiles within 6 that the flood covered and that
carry nothing; about 32 / 48 / 64 / 80 / 96 units by strength.
**New.** Its four workers are the only ones in the mission whose work falls into the **same** months as the sowing.
That is intended: silt is the half of the winter's work that the fields contest. In months without work the yard shows
"out of season, begins in Mudfoot" and holds nobody. The stand-in of this draft works all year at a third
of the pace.
**Tests.** Given a yard whose reach holds 40 free covered tiles, a Fair flood gives 64 units by the end of Sprout and none
after; given a plot marked on 10 of them, those give none; a yard out of season holds no workers and raises no
notice.

## 9. Two recipes for the brickyard

PRD FR-PROD-07: 2 silt + 1 reeds → 4 bricks, or 2 clay + 2 reeds → 2 bricks. The stand-in works as in the table.
**Test.** Given no silt and 10 clay in store, the yard says "no silt" and names the clay recipe in the same line.

## 10. Turn-back post (can wait)

**Rule.** 1x1, stands **on** a road tile, 12 rings, no workers. A walker on a round treats it as the end of the road;
carts, buyers, families and crews pass. The step budget is not refunded: the round just goes another way.
**Refusals.** `reject.post.noRoad`, `reject.post.crossing` (on a crossing it would be unclear which arm it closes).
**State.** Position only. **Tests.** A healer beside a road with a post three tiles east never serves a home beyond it; a
carter with grain passes; with the post removed the next round goes through.
In Tehal it earns its place: the road down to the plain swallows a third of every round that turns into it.

## 11. Blocks

Chalk block: only in a block yard (24 units; 4x2; 90 rings; 4 workers), never in a goods yard. Moved by Lift crews with a
sledge, one at a time. Quarry: 8 days a block at 12 workers, within 1 tile of rock. **New:** the quarry stops
without a block yard and says so: "nowhere to put the blocks". In every played town the quarry was
the first thing opened too early.

## 12. A settled start (can wait)

**Proposed.** The mission file may list buildings and roads that stand on day 1: a street of 14 tiles, 6 lots of
tier 1 with 32 people, 1 well, 1 granary with 40 barley, a path to the plain; purse 700 instead of 1,200.
**Decided by the project owner: not now; this mission starts on empty ground. Worth having, not worth waiting for.** It saves about eight minutes and shows a player at once
where this town wants to live: at the lip of the terrace. It costs a loader for placed buildings, a check
that they are legal on the frozen map, and a second set of settler runs. Build it when mission 7 or 8 needs a
town that is there already.
**Test.** Loading the start gives the same state as placing the same list by command on day 0 with free rings.

## 13. Goals

`population 900`, `monument marker_stair complete`, `strand memory 3 with knot heard`. The third is **new** as a
goal form: a strand with a count **and** a named knot. Heard: no Keeper who has arrived stands below 2 cords.
**Test.** Memory 3 without Heard does not win; with Heard it wins on the same day.

## 14. "Keep at most"

**Decided by the project owner: this mission is the first to use it, not mission 5.** The rule itself is **already in the core** (PRD
FR-STOR-02, roadmap M2-09: command `setGoodPolicy`, tested in `tests/scenarios/chains.test.ts`). No rule, state or save field is missing.

**The interface is built on this branch** (roadmap M3-44, PRD FR-STOR-03): the panel of a goods yard has a row for each good with its amount
and a list of limits, and one button that gives all yards the same limits (`apps/game/src/loop/storeLimits.ts`, tests in
`tests/scenarios/store-limits.test.ts`). It works in mission 2 as well.
- For this mission "take" and "keep at most" are enough; "refuse" and "empty out" can wait for mission 5.
- What lies above a lowered limit is carried away to another yard, as the core does today.
- The guide step `guide.m03.stores` names the limit, and another yard beside it.

**Test still to be written when the mission joins the game.**
- Given limits on silt, clay, reeds and bricks, baskets still find room after ten years with three yards for 750 people. (Not
  measured yet: the settler cannot set limits.)

## What the played draft showed about today's core

Not changed here (read only); each is a proposal.

1. **One full goods yard ruins a street.** Silt, clay, reeds and bricks fill the yard, the weaver cannot
   deliver, and all houses fall from tier 3 to 2 within a year. In this mission six new materials go through
   one yard. Part 14 is the answer. The guide of this draft warns of it (`guide.m03.stores`).
2. **The scripted settler cannot farm this plain well.** It sows only from its field roads, blocks its own
   way to the next one with stalls, digs wells only within 16 rows of the main street, and puts plots of its
   chains on the nearest ground, wet or not. With a crop choice (part 7) and a look at the flood lens for every
   plot its towns would be larger; see `reasons.md`.
3. The closure table counts food from plots only. This mission feeds a part of its people from fish.
4. Trouble: a street without carried water says "water" as its missing need, but not that a carrier must stand within 6
   tiles of the river. On a map with one cut bank that is the whole difficulty.
5. **The first view.** The game opens at the map's entrance. Here that is bare sand, and the river is out of sight. Proposal: an optional tile `start.look` in the
   mission file; for Tehal column 40, row 70, the lip of the terrace above the cut bank.
6. **Fields of an own kind have no picture.** The draft tool writes `perTile: false` for every model, so a stand-in plot is drawn as a pink
   box. One optional flag in `own.json` would do. Moot once the crop can be chosen (part 7).
