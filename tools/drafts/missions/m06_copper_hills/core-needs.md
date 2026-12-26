# Kurem-Dovar: what the core still needs

Sorted by what the mission cannot do without. "PRD" marks what is already specified and only not built; "new" is a proposal
of this draft. All values are starting values and belong in data. Reason codes and text keys follow the pattern of the present ones.

| # | Need | Roadmap | PRD or new | Without it the mission |
|---|---|---|---|---|
| 1 | Resources that run out and grow back | M4-06 | PRD FR-PROD-05; amounts new | works, but copper is endless: the "first diggings are empty" story is lost |
| 2 | Tools as a quarry's yearly upkeep | M4-06 | PRD 8.3; amounts new | works: the draft's quarry takes a tool for every two blocks |
| 3 | The Sun Needle, lodges, crews | monuments (M3) | PRD 7.8, 8.6 | has no crown and no trigger for the turn |
| 4 | A trade route that closes | M4 events | PRD FR-MISS-07, 8.7; the card new | has no turn |
| 5 | Trade routes with quotas and limits | M4 | PRD 7.6 | works on the caravan and the exchange yards, and feels poorer |
| 6 | School of cords that uses up cords | M4-07 | PRD 8.3; the rule new | tier 8 cannot be reached honestly |
| 7 | House of healing | M4-07 | PRD 8.3 | as 6 |
| 8 | Knot Many Crafts | M4 | PRD 7.9 | loses one goal |
| 9 | Black Ink and Year in Store as goals by name | new | new | works: the draft asks for a number of knots on a strand |

---

## 1. Resources that run out and grow back

**Rule.** A map tile with a resource of kind `copper_ore` or `timber` holds an amount. A site takes its cycle's output from the
tiles it touches, the nearest first (lowest tile index on a tie). At zero the tile's resource is gone. A resource with a `regrow`
value gains it on the first day of each month, up to its first amount, on tiles that no building covers.

| Value | Start | Reason |
|---|---|---|
| `copper_ore.perTile` | 60 | a bed of 16 tiles holds 960; one digging takes 120 a year at full staff, so a bed lasts 8 years: until about the turn |
| `copper_ore.regrow` | 0 | ore does not grow |
| `timber.perTile` | 12 | a thicket of 30 tiles holds 360, three years for one camp at 60 a year |
| `timber.regrow` | 1 per 5 months | 30 tiles give 60 a year back: one camp lives for ever, two do not |
| `lowNotice` | 1 year of the site's work | time to build the next digging (150 rings, and a road) |

Clay, reeds and stone never run out (PRD).

**Save state.** One 16-bit amount per resource tile that is no longer full, written as pairs of tile index and amount in tile order;
nothing for full tiles. A save of today loads as "all full".

**Reports.** `report.site.low` {years, months}; `report.site.empty` {good}; the idle reason of a producer gets `siteEmpty`. Placing a
site whose reach holds less than one cycle is refused with `reject.building.resourceEmpty`.
**Interface.** The inspector shows what is left in units and in years at the present pace; the resource lens shades by what is left.

**Tests.**
- Given diggings that touch 2 tiles with 1 ore each and a cycle of 2, when one cycle ends, then both tiles are empty, 2 ore lie in the shed and the producer reports `siteEmpty`.
- Given an empty thicket tile with regrow 1 per 5 months, when 5 months pass, then it holds 1; and when a house stands on it, then it holds 0.
- Given clay, when a pit has worked 30 years, then no amount has changed and the save holds no resource rows.
- Given a town saved with a half-used bed, when it is loaded and played 100 days, then its hash equals the hash of the unbroken run.
- Given two diggings on one bed, when both finish in the same tick, then the one with the lower slot takes first and no unit is made twice.

## 2. Tools as a quarry's yearly upkeep

**Rule.** A producer may name an `upkeep`: a good, an amount a year. The amount is not an input of a cycle: the site wears its set
down by `amount / 240` a day while it works and asks for the next tool when less than a month's worth is left. With none left it works
at `withoutPercent` of its speed. It never stops for good: a stone town without copper is slow, not dead.

| Value | Start | Reason |
|---|---|---|
| `granite_quarry.upkeep` | 10 tools a year | the draft's 12 a year (1 for 2 blocks) felt right in the runs; with 10, twenty blocks cost 8 or 9 tools |
| `chalk_quarry.upkeep` | 5 tools a year | softer stone; missions 3 to 5 have no smith, so there the value is 0 and the valley's borrowed tools are a story |
| `withoutPercent` | 40 | the quarry still gives 10 blocks a year; a player sees the loss and keeps the town |

**Save state.** The wear of each such site, one integer in 1/240 of a tool.
**Reports.** `report.upkeep.missing` {good}; the Herald's line `herald.quarryNoTools` at its first case in a year.
**Tests.**
- Given a fully staffed granite quarry with 10 tools, when a year passes, then 24 blocks are made and no tool is left.
- Given the same quarry without tools, when a year passes, then 9 blocks are made (40 % of 24, whole cycles) and the reason is shown.
- Given a quarry without workers, when a year passes, then no tool is worn.
- Given a mission whose upkeep is 0, when the quarry works, then it asks for no tools at all.

## 3. The Sun Needle in four stages

**Rule.** As PRD 7.8. What this mission adds is how the totals of 8.6 (30 chalk, 20 granite, 15 tools; labour 300/300/300) fall on the stages:

| Stage | Type | Chalk | Granite | Tools | Labour | What it asks of the town |
|---|---|---|---|---|---|---|
| 1 | earthwork | 0 | 0 | 3 | 300 Earth | hands after harvest: seasonal crews |
| 2 | lifting | 30 | 4 | 3 | 140 Lift | the first quarry; **its end is the trigger of the turn** |
| 3 | lifting | 0 | 16 | 4 | 160 Lift | two thirds of a quarry's year |
| 4 | finishing | 0 | 0 | 5 | 300 Finish | no seasonal hands: a steady lodge |

With two lodges this is about two years (PRD 8.10 E). Kurem-Dovar has no chalk in the data of its map's resources: chalk blocks come
from rock ground (`chalk_quarry` stands on terrain `rock`), or by the route from Tovu Quarries.

**Save state.** Per site: stage, delivered by good, labour done, paused or not; per crew: trade, retraining days left.
**Refusals.** `reject.monument.alreadyPlaced`, `reject.building.uneven`, `reject.building.occupied`.
**Messages.** Stage done (the four Herald lines are in the text files), `report.monument.waitsFor` {good or trade}.
**Models.** `assets/recipes/buildings/sun_needle.json` holds four builds, `stage1` to `stage4`. It is filed with the buildings because a draft may add no monument recipe; as a monument it can use slices and three times the height.
**Tests.**
- Given stage 2 with all blocks delivered and 139 of 140 labour, when one shift ends, then the stage is done and exactly one `monumentStageDone` event is raised.
- Given stage 4 and lodges with Earth and Lift crews only, when a year passes, then labour is 0 and the site names the missing trade.
- Given the end of stage 2 in Sprout, then the river closes in the next Firstwater and in no other year.

## 4. The closed route

**Rule.** A mission may name a closure: which route kind, which months, and what sets it off.

```json
{ "kind": "route_closed", "route": "river", "months": ["firstwater", "brim", "ebb", "mudfoot"],
  "after": { "monument": "sun_needle", "stage": 2 }, "earliestYear": 7, "latestYear": 14, "announce": "reading", "hint": "sickle" }
```

- It happens once. The trigger is checked on the first day of Dust, the day of the Reading: if stage 2 is done by then, the letter comes with the Reading and the route closes with the next Firstwater.
- `latestYear` starts it without the Needle, so that a player who puts the Needle off still meets the turn; `earliestYear` keeps it from a town that has just been founded.
- A boat on the way when the month begins arrives; none sets out. Quotas of the year are not reduced: what was not carried can still come later in the year.
- The land route, fishing jetties and water carriers are not touched.

**The card** under the letter has two lines: from which month to which month, and the month in which the food in stores ends at
the present pace (`foodInStore / eatenPerMonth`, larders not counted, rounded down; the sum of the town sheet, not a second one).

**Save state.** `closure`: waiting, announced (year), running, over.
**Messages.** `turn.before` on 1 Sickle if the trigger is already met; `turn.letter` and card on 1 Dust; `turn.day` or
`turn.day.ready` (four months or more in store) on 1 Firstwater; `turn.thin` once, when a tenth of the houses have had an empty
larder for 10 days; `turn.met` or `turn.notMet` with the first boat; `turn.after` 10 days later.
**Refusals.** Opening a river route while closed: `reject.trade.routeClosed` {month}.
**Tests.**
- Given stage 2 done on the last day of Thresh, when 1 Dust comes, then the letter is there and the route is open until 1 Firstwater.
- Given stage 2 done on 2 Dust, then nothing happens before Dust of the next year.
- Given a closed river and an open road, when the caravan's month comes, then it arrives with its usual load.
- Given a boat that entered on the last day of Dust, when Firstwater begins, then it docks, trades and leaves.
- Given a save in the middle of Brim, when it is loaded, then the route opens on 1 Sprout as in the unbroken run.

## 5. Trade routes: what the two must add

The draft's caravan sells one ware, up to its load, four times a year. The routes must add: a limit per good ("buy up to", "sell above"), several goods
in a visit, a second partner with other prices, and a visit without bread. Values used on paper: land 5 visits of 60 units; river 6 visits of 150; food 300 to 600 a year for each good.

The partners are the PRD's (8.8); the yearly amounts for this mission are a proposal:

| Partner | Way | Sells here | Buys here |
|---|---|---|---|
| Upper Nabet | river | barley 600, lentils 300, flax 120 | pottery 60, tools 60, tally cords 60 |
| Tovu Quarries | river | chalk blocks 30, granite blocks 20 | tools 60 |
| Onshel at the Sea-Mouth | river | blue stone 40 | name cords 60, linen 60, lamp oil 60 |
| Hollow of Imrel | land | dates 300: the food that still comes while the river is closed | baskets, pottery |
| Karsh Heights | land | copper ore 120, timber 60, for the years when the first bed is empty | beer, linen |

**Test that matters here:** given a limit "keep 20 tools", when four buyers call in one year, then the yard never falls below 20 through trade.

## 6. The School of cords uses up cords

**Rule.** A service post may name a `consumes`: a good and an amount for each round. Before a tutor sets out the school takes the
cords from its own store. Without them the round goes out as **plain learning** (service `learning`, as from the tutor's porch), not as `advanced_learning`.

| Value | Start | Reason |
|---|---|---|
| `consumes` | 1 tally cord a round | a round every 16 days is 15 a year; a cord maker makes 120: it serves eight schools or sells the rest |
| `inputRoom` | 12 | most of a year: one bad flax harvest is no lost street |

**Save state.** The school's stock (it uses the present stock columns) and the service of the round under way.
**Reports.** `report.service.withoutCords`; in the house: "the tutor comes, but without cords".
**Tests.**
- Given a school with 1 cord, when two rounds go out, then houses on the first get `advanced_learning` and on the second `learning`.
- Given a school with no cords, when a tier 8 house on its round is checked, then it falls only after the service's own duration of 72 days has passed.
- Given no road to the cord maker, then the school's reason names the good and not "no workers".

## 7. House of healing

**Rule.** A service post with two services on one round: `advanced_healing`, and `healing` with it, so that a good street needs no
healer's hut beside the house. Its round is longer (34 tiles, PRD: "wider"). It has beds: a sick house in reach is healed in half the time.

| Value | Start | Reason |
|---|---|---|
| `serves` | healing, advanced_healing | tier 8 asks for both |
| `stepBudget` / `intervalDays` | 34 / 18 | one tier 8 street and the streets beside it |
| `beds` | 6 houses at once | sickness comes to a few houses at a time |

**Tests.**
- Given a house on the round of a House of healing alone, when a healer passes, then both services are counted from that day.
- Given 7 sick houses in reach, when a day passes, then the 6 longest sick heal at double pace and the seventh as before.
- Given a House of healing that is switched off, then its beds help nobody from the next day on.

## 8. The knot Many Crafts

**Rule** (PRD 7.9): at least 5 different crafted goods were made in the town in the last 10 months. A good counts when a workshop
finished a cycle of it; category `crafted` or `luxury`; bought goods do not count. In this mission the likely five are baskets, pottery, tools, lamp oil and linen.
**Condition in `strands.json`.** `{ "kind": "crafts_made", "kinds": 5, "months": 10 }`; checked monthly like the others.
**Save state.** Per good the month of its last finished cycle, one integer; -1 for never.
**Interface.** The knot's line names the crafts that count and how many months each still counts.
**Tests.**
- Given 5 crafts made in month m, when two monthly checks have passed, then the knot is tied.
- Given that one of the five stopped, when 11 months and 4 failing checks have passed, then it is loose, not before.
- Given linen bought and never woven, then linen does not count.

---

## Found on the way, small, and not repaired here

- **A town at the debt limit has no way back on its own.** In runs without a rescue gift a young town that reached -600 stayed there: it can buy no bread, so houses empty, so no hands earn. The draft uses the existing `rescueGift`. A core rule would be better: tools in the yard can always be sold to the caravan, whatever the purse says, and the sheet should say so.
- **`draft check` counts a workshop's inputs from the ground alone.** Inputs that come from an exchange yard or by trade count as 0, so lines B6 and TIERS fail for goods that are made. They are accepted by reason in `own.json`.
- **A8 asks for jobs under both workforce shares.** That is right for a finished plan; a mission with a long chain runs at its limit all the time, and the figure would be more useful by season.
- **The scripted settler has no word for "send this good to the quarry first".** A reserve (`keep`) is the nearest thing.
- **Carter roads.** Yard to workshop over more than 80 steps is not served at all. The reason shown is "nowhere to deliver"; "too far: 95 steps" would tell the player what to do.
