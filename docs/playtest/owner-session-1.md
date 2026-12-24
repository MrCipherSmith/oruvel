# The owner's first session: "what is the marked tile?" and "residents do not stay"

Date: 23 December 2026. Base: `main` at the start of branch `feat/player-guidance`.
Source: the owner's report after playing the live build of mission 1, "First Furrow", with one
picture: a town of 24 residents with granaries, food stalls and watch posts, no well and no
flood plot in view, 0 of 60 barley in store, mood "Content", and the notice "People arrive by
the road from the edge of the valley. Lay a road from the marked tile." still on screen. The
marked tile was a faint pale square at the map's edge; the owner's road reached the edge
twelve tiles away from it.

Nothing in `packages/sim-core` was changed for this note. Everything below was reproduced
headless with a town laid out like the owner's.

| What | Command, from the repository root |
|---|---|
| All scenarios and probes (sections 1 to 4) | `pnpm --filter @rc/settler owner-session` |
| The same with every event of town A | `pnpm --filter @rc/settler owner-session --events` |
| Another seed or length | `pnpm --filter @rc/settler owner-session --seed 3 --years 4` |
| The same story in the game itself (section 6) | `pnpm shot --play` |

Seed 1, map `naveth` (96x96, entry tile 72,0), two game years. Day 0 is tick 2880, the first
day of Mudfoot, when the mission starts; a day is 40 ticks, a month 24 days, a year 240 days.
The scripted town: a road from the edge at 60,0 to 60,8 and a street beyond it, 20 house lots,
2 granaries, 5 food stalls, 2 watch posts, all placed at tick 2880.

## 1. Do families need a road from the marked tile? No.

- A family appears on the entry tile and walks **over open ground** to a free lot. Probe G:
  from the entry 72,0 to the road end 60,8 there is a way of 20 steps across open ground, and
  no way at all along roads (`route.notOnRoad`); the families come all the same.
- Towns D, E and F differ only in the road: D reaches the edge at 60,0, E reaches no edge at
  all, F adds a road from the entry tile itself. Their two years are **identical month by
  month** (133 residents at the end, the same 51 families, the same day for every event).
- A road matters for other things: a lot must be within 2 tiles of one, and carts and service
  walkers go by road.

So the notice was false, and it could never be satisfied by a player who believed it: it went
away only when a road touched one exact tile. It is removed (section 5).

## 2. Why residents leave

**A house that has neither water nor food is abandoned at the third monthly check.** These
are the rules as they stand (`packages/content/data/housing-tiers.json`: `abandonMonths` 3):

- The lowest tier of house asks for nothing, so its inspector shows no failing need. But the
  monthly check counts every month in which a lived-in house has no water (no well within 5
  tiles) **and** no food. At the third such check its people leave (`houseAbandoned`, then a
  negative `residentsChanged`). One of the two is enough to keep them.
- The lot stays, and stays free, so a new family comes the next month, and leaves again two
  months later. That is the churn the owner saw.

Town A (the owner's: no well, no plot), `owner-session`, scenario A:

| | |
|---|---|
| Residents at the end of each month | 9, 15, 24, 20, 24, 20, 24, 20 ... for two years |
| First family settles | day 10 (tick 3311) |
| First house abandoned | day 72 (tick 5761), the first day of the fourth month |
| Days from settling to abandonment | 60 to 63, median 61 |
| In two years | 60 families settled (150 people), 26 houses abandoned (130 people) |
| Mood all that time | 70, "Content" |

The owner's 24 residents is the peak of that wave.

What keeps them:

| Town | Change | Result after two years |
|---|---|---|
| B | one well that reaches 12 of the 20 lots | those 12 keep their people (50 residents); the other 8 churn |
| C | wells for every lot | no departure at all; 100 residents by month 14, though there is no food |
| D | C and four 4x4 flood plots | 133 residents, mood 92, 20 houses rise a tier in days 384 to 408 |

**The cheapest cure is a well (20 rings) within 5 tiles of the houses.** A well can be dug
only near groundwater, which lies near the floodplain: houses far from the plain can never
have one (finding F-8 of `headless-round-1.md`). Food needs a flood plot, a granary and a
stall, and one whole season.

## 3. Why the logic was unclear

Nothing on screen said any of the above:

- The house's inspector shows `warning false, failingNeed null, needs []` one month before the
  house is abandoned (probe H, ticks 3311, 4271 and 5231; the house is abandoned at tick 5761).
- The departure has no reason attached and no message; the number of residents just drops.
- Mood reads 70, "Content", while every house lacks water and food.
- The only advice on screen was the false notice about the marked tile.

## 4. Rule defects found (not changed here; for the owner of `sim-core`)

| # | Defect | Evidence | Proposed fix |
|---|---|---|---|
| D-1 | **The first harvest can lie on the plots for a year.** Fields take workers before granaries, so at harvest the granaries have no staff; the cut barley waits on the plot (`report.cart.nowhere`). When the granaries get staff later, the plots are out of season and have no staff, and nothing carts the barley until the next season. | Scenario D, probe J: harvest on day 96; at day 100 plots hold 51, 19 and 3, granaries 0/6 staff; at day 200 granaries 6/6 and still empty, plots still hold 73; first goods in a store on day 340. | A plot that holds goods keeps a carter while it holds them; or storage is staffed before fields once a harvest is near. |
| D-2 | **Families set out only on the first day of a month.** Lots marked on day 1 wait 23 days for the first family; lots marked on day 0 wait none. To a new player the town looks dead for most of a month. | Probe I: placed at tick 2880, first family sets out at tick 2881; placed at tick 2920 or 3360, at tick 3841. | Count arrivals again when free places appear in an empty town, or spread the month's families over its days. |
| D-3 | **Abandonment has no warning in the view.** The months a house has gone without water and food are not exposed, and `residentsChanged` carries no reason. The interface has to rebuild both from what it watched (it does now, section 5), and after loading a save its count of days starts again. | Probe H. | `HouseAnswer.abandonChecksLeft` (or `vacantMonths`), and a reason on the departure event. |
| D-4 | **Mood does not see thirst.** A town in which every house is two months from being abandoned reads "Content", and migration keeps sending families into it. | Scenario A: mood 70 for two years (base 65, work 15, food -10), 60 families sent in, 26 houses abandoned. | A part of mood for houses without water, and for recent departures. |

**Later (branch `fix/harvest-mood-treasury`): D-1 and D-4 are fixed in the rules.** The
numbers above are those of the build that was played; the same script
(`pnpm --filter @rc/settler owner-session`, seed 1) now gives:

- D-1: while a crop waits on a plot, every store that can take it gets its smallest working
  crew before the fields are staffed, and a crop left on a plot is carted whenever a store
  can take it (`sim-core` `systems/city/labour.ts`, `systems/goods/cartage.ts`). Scenario D:
  harvest on day 96, the first barley is in a granary on day 102 (before: never in two
  years), all 67 units by day 119. The script's two granaries had also been refused since
  the level-ground rule; they now stand at 61,21 and 61,24.
- D-4: mood has a part for houses without water, by the share of residents in them
  (`economy.json` `mood.dryPenalty`, -45). Scenario A reads 25 ("Uneasy") instead of 70;
  15 families are sent in two years instead of 60, and 10 houses are abandoned instead of
  26. What remains: an emptied town stands at the base mood again (65), so three families
  come every fourth month and leave again. A part for recent departures would close that;
  it is not built.

Related findings of `headless-round-1.md`, still open: F-3 (a building placed far from any
road is accepted and never gets staff), F-4 (a flooded field says "no road"), F-8 (homes far
from the plain can never have a well).

## 5. What the game says now (branch `feat/player-guidance`)

No rule was changed; all of it is read from simulation events and the read-only view.

- **The valley's entry** is a waymark: a post with a banner on a stone base, inside a pale
  ring on the ground. It keeps a least size on screen at every zoom step and turns its banner
  to the view. Under the pointer it is named: "Valley entry. Families walk in from here. They
  need no road, only a free house lot." The faint marked tile and the notice are gone.
- **The Council's letter** opens a new city: four sentences and the two goals. It closes at
  its button, at any key, or at a press on the map, and can be read again from the button
  beside the Bell.
- **The guide**, one line under the goals: road, house lots, well, flood plot, granary and
  stall, watch post. Each step is checked off from the town's state, in any order; the line
  can be put away and called back. Where the houses stand too far from groundwater it says so
  instead of asking for a well that cannot be dug.
- **The Herald**: cards at the lower left, each saying what happened and why, each with "Show
  me". A house with neither water nor food is announced the day it is seen ("In 3 months its
  people will leave"), and a family that leaves is announced with the reason. Repeats merge
  into one card with a count; a topic rests after it is told; warnings stay until dismissed or
  until the trouble is over; the Bell opens the log. Limits are tunables with notes in
  `apps/game/src/herald/tunables.ts`.
- **The house inspector** opens with the answer: "Neither water nor food. In about 3 months
  these people will leave", then water and food one by one with what would mend each.

The months left are an estimate: the interface counts the days it has seen the house dry,
because the rules do not expose their own count (D-3).

## 6. The same story played in the game

`pnpm shot --play` now ends with the steps of `tools/shots/src/playGuidance.ts`: a new city,
a road of eight tiles from 72,2, one house lot at 73,4 (too far from the plain for any well),
speed 4x.

| Tick | Day | What happens | Picture in `shots-out/` |
|---|---|---|---|
| 2880 | Mudfoot 1 | the letter is open | `play-letter.png` |
| 2880 | Mudfoot 1 | the entry is named under the pointer | `play-entry-marker.png`, `play-entry-far.png` |
| 2880 | Mudfoot 1 | road and lot are checked off; the guide goes on to water | `play-guide.png` |
| about 3900 | Sprout 3 | the first family has settled; the Herald warns; the inspector says why | `play-house-needs.png` |
| about 6730 | Sickle 1 | the family leaves; the card gives the reason and leads to the house | `play-herald-left.png`, `play-herald-log.png` |

The same pictures in English carry `-en` in their names.
