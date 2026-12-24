# Headless playtest, round 1: mission 1, "First Furrow"

Date: 23 December 2026. Base: commit `ab9743b` plus the uncommitted package `tools/settler`.
Roadmap tasks M1-45, M1-47, M1-55. Played: the scripted settler on the frozen map `naveth`,
seeds 1 to 20, 6 game years each (57,600 ticks). The base has no fire, treasury or mission-goal
rules yet, so goals are checked by the tool, and nothing here says anything about those rules.

Commands, from the repository root:

| What | Command |
|---|---|
| Sweep (sections 1, 2, 4) | `pnpm balance` |
| One seed with its decision log | `pnpm --filter @rc/settler settler --seed 3` |
| Forced floods, altered plans, direct questions (sections 2, 3) | `pnpm --filter @rc/settler probes` |
| Determinism and save round trip (section 5) | `pnpm --filter @rc/settler verify` |

Days are counted from 0 at the start of play; a year is 240 days, a day 40 ticks.

## 1. Can the goals be reached?

**Yes: 20 of 20 seeds meet both goals at once, on day 586 to 652 (median 589), in the third year (2.45 to 2.72 years).**

| | min | median | max |
|---|---|---|---|
| Day of 60 barley in store | 172 | 173 | 173 |
| Day of 250 residents | 586 | 589 | 611 |
| Day of both at once | 586 | 589 | 652 |
| Residents at the end of years 1 / 2 / 3 | 76 / 191 / 295 | 83 / 196 / 301 | 83 / 204 / 309 |
| Residents at the end of year 6 | 305 | 320 | 320 |
| Food stored at the end of years 2 / 4 / 6 | 112 / 11 / 106 | 214 / 411 / 536 | 273 / 533 / 600 |
| Food surplus in years 2 / 4 / 6 (harvest less need) | 39 / -157 / -97 | 148 / 91 / 79 | 175 / 179 / 173 |
| Purse at the end of year 6 | 89 | 137 | 204 |
| Peak buildings (cap 1,000) / walkers (cap 300) | 56 / 30 | 57 / 32 | 59 / 35 |

- The four late seeds (2, 14, 15, 17; day 651 or 652) are exactly the four whose year 2 flood was
  Low. They had 250 residents in time, but under 60 barley until the third harvest.
- The store goal is met by the first harvest and is no test on its own; the population goal decides.
- The pace is set by migration, not by the settler's caution: with lots built far ahead (48 free
  places instead of 12) the median day over seeds 1 to 5 moves only from 589 to 586. The note in
  `housing-tiers.json` expects "a little over one year of full inflow"; full inflow is never
  reached (seeds 1 and 5: mood 70 until the first harvest, then 80 to 93, which is 3 to 5 families
  a month out of 6).

## 2. Flood strengths

Same flood every year, seeds 1 to 5, the settler not warned of it:

| Flood | In this mission? | Both goals | Residents, year 6 (median) | Stored, year 6 | House falls, all seeds | Median 4x4 harvest, fully staffed, from year 2 |
|---|---|---|---|---|---|---|
| Meagre | no | **0 of 5** | 200 | 0 | 264 | 1 |
| Low | yes | 5 of 5, median day 653 | 233 | 0 | 389 | 24 |
| Fair | yes | 5 of 5, day 607 | 320 | 471 | 2 | 66 |
| Generous | yes | 5 of 5, day 589 | 320 | 600 | 1 | 85 |
| Wild | no | 5 of 5, day 589 | 320 | 600 | 2 | 92 |

- **Meagre fails** because the water reaches only the two lowest bands of the plain, 12 or more
  tiles from dry land, and the settler's plots stand higher. Untouched ground keeps 35 percent of
  its fertility a year, so harvests fall to almost nothing. The mission never draws Meagre.
- **Low every year** still wins, on the food of the early years, but the town then starves back
  under 250. In the real sweep two Low years in a row, or two in three years, bring this close:
  seed 3 (years 3 and 4) ends year 4 with 11 food and has 10 house falls; seed 13 (years 3 and 5)
  ends year 5 with 7 food and has 7 falls. Both had already won.
- Partly the settler's doing: it never reads the forecast, counts on 67 units a plot, and
  does not add plots after a bad year. Placing plots lower was not tried.

## 3. Findings

Class: **G** the game, **S** the settler, **D** a design question. Severity as in roadmap 6d.

| # | Class | Severity | Finding | Reproduce |
|---|---|---|---|---|
| F-1 | G | S3 | **The start date is ignored.** The mission says day 1 of Mudfoot; the city opens on day 1 of Firstwater, with the river rising. The first harvest comes after 7 months, not 4, and the "first flood" the player should meet with a full granary is the one the town is founded in. | any seed, tick 0: `view.date()` |
| F-2 | G/D | S2 | **The purse can be emptied for good.** Purchases are accepted down to -2,000 rings, and nothing in this mission brings in a ring. 43 granaries leave -1,940; four years later it is still -1,940. After the 6 refund days there is no way back. A treasury rule may cure this. | seed 1, tick 0, probe C |
| F-3 | G/D | S3 | **A building that never gets staff.** A food stall five tiles from any road is accepted without a word; a year later it has 0 workers and reports "no road". House lots and plots are refused in the same case (`tooFarFromRoad`), so the rule is uneven. A warning on placement would do. | seed 1, stall at 60,26 from tick 0 |
| F-4 | G | S3 | **A flooded field says "no road".** While water covers the field road, plots report `report.noRoad`, though `report.route.flooded` exists. It lasts up to 43 days every Swell. | seed 2, plot at 28,8, tick 19,800 |
| F-5 | D | S3 | **Most of the town is idle.** At the end of year 6 seed 1 has 21 jobs for 96 workers. Even in the growing season it is about 45 (24 more on six plots). The data's own warning threshold is 12 percent; the PRD's plan already means 36 jobs for 76 workers. The notice would be lit for the whole mission, with nothing the player can build to answer it. | seed 1, tick 57,600 |
| F-6 | D | S4 | **The first stall and granary stand empty in the first growing season**, because fields come first in the labour order. The stall has no worker for 109 days, the granary for 12, then too few to work for up to 22. Harmless here, as there is no food before Sickle, but a new player sees two dead buildings. | seed 5, stall at 50,17 and granary at 50,13, tick 2,960 |
| F-7 | G | S4 | **No plot is ever fully staffed.** Hands are given out the day after sowing, so the best staffing is 989 per mille (95 of 96 days). | seed 1, tick 2,920 |
| F-8 | D | S4 | **Homes beyond about 13 tiles from the plain can never reach tier 2**: a well needs ground within 8 tiles of it and reaches 5 more. On row 20 the plain ends at column 45 and water at column 59. The entry road leads a new player to build further east than that. | any seed, tick 0, probe C |
| F-9 | S | - | **A harvest that waits because the granary is full.** The settler builds one granary (600 units) and no second. Up to 95 days of `report.cart.nowhere`; 5 harvests in the sweep still lay in part on their plots when the season closed. Nothing is lost. | seed 10, plot at 29,13, tick 50,960; seed 19, plot at 31,17, tick 48,007 |
| F-10 | S | - | **Stalls with nothing to sell**, up to 165 days: the store ran out after two Low years. | seed 3, stall at 51,19, tick 38,680 |

No good was found that never moves, and no walker or building was stuck for good apart from F-3.
Drawing 4, 6 or 8 plots on the first day was tried to starve the granary of hands during the
harvest; it did not work, the harvest got in every time. The road from the entry to the street is
not needed: families walk over open ground, and seeds 1 to 5 win on the same median day without it.

### Refusals

Places the view refused while the settler looked for one, all seeds, each place counted once per
kind and reason. **Only three reasons occurred, not five:**

| Count | Reason |
|---|---|
| 720 | `reject.building.occupied` |
| 655 | `reject.building.terrain` |
| 2 | `reject.place.outOfBounds` |

These describe the settler's search more than a player's mistakes: it proposes only places beside
its own roads, tests groundwater itself and never spends its last 40 rings, so
`tooFarFromRoad`, `groundwater` and `funds.short` cannot show up. The simulation refused none of
the commands the view had allowed. Wishes that stayed blocked: a post for want of hands (20, once
per seed), a plot for want of hands (6), lots on bad ground (3) or off the map (2).

## 4. Do the numbers match PRD 8.10?

| Line | PRD | Measured | Verdict |
|---|---|---|---|
| A1 | 1 unit per resident a year | Used, not measured: "need" in the tables is computed with it | not tested |
| A2 | 67 units from a 4x4 plot in a Fair year at 70 percent fertility | 66 at 700 per mille (Fair every year); mean 69 after Fair floods in the sweep, from year 2 | matches |
| A7 | 5 plots, 336 a year, surplus 86 for 250 residents | Means of 41 / 69 / 84 (Low / Fair / Generous), weighted 20 : 40 : 22, give 66 a plot: 331 a year, surplus 81 | matches on average; **in a Low year 5 plots give about 205, 45 short** |
| A8 | 36 jobs, workforce about 76 | The settler's larger town (40 lots, 6 plots): 45 jobs in season, workforce about 96 | same proportion |
| C3 | about 910 rings of building | About 1,360 spent (1,500 less a median of 137), for 40 lots and the longer roads | within the purse; the reference plan itself was not played |

The plot means are of fully staffed plots where this settler puts them; other ground gives other numbers.

## 5. Determinism, saves, cost

- Seeds 1 to 5: the same run twice gives equal final hashes and equal whole reports.
- The same seeds saved and loaded at ticks 14,400, 28,817 (in the middle of a day) and 55,205, then
  played on: all 15 final hashes equal those of the unbroken runs. The save is the simulation's own
  document; the file format of `@rc/save` was not part of this. The settler's own memory carries over.
- Two runs of `pnpm balance` give byte-identical `m01.csv` and `m01.json`.
- The monthly debug check reported no problem in 20 runs.
- Mean step time 0.001 to 0.004 ms per seed on the build machine: indicative only, for a town of 320.

## 6. Faults of the settler, in short

F-9 and F-10; no use of the forecast; no answer to a Low year; a fixed yield per plot; no attempt at
lower ground. It also builds past the goal, to 40 lots, which is why its town eats more than the PRD's.
None of these kept it from winning. An earlier version failed seed 14 because it had put a building
on the line of a planned street; that was fixed before the sweep reported here.

## 7. Not tested

Difficulty presets, fire, treasury and goal rules (not in this base); demolition and undo; warnings
per hour; the reference plan of the mission file as written; more than 6 years.

## 8. After the level-ground, fire and treasury rules

Added on 23 December 2026. Sections 1 to 7 describe the base before these rules and stay as they
were. Same map, seeds 1 to 20, 6 years each, `pnpm balance`. Days are now counted from the
mission's start date, the first day of Mudfoot (finding F-1 is fixed), so they are not the days of
section 1. Victory is the simulation's own `missionWon` event, no longer the tool's check.

**Yes, still: 20 of 20 seeds win, on day 580 to 821 (median 615; 2.42 to 3.42 years).** At first none
did: every building needs its footprint on one height, the old settler looked for lots right beside
the plain, where the ground rises every one to three columns, and it ran out of places. The rules
were not touched. The settler now asks the view which lots are level, moves the homes up to 10
columns away from the plain and plans seven streets instead of four.

| | min | median | max |
|---|---|---|---|
| Day of 60 barley in store | 110 | 113 | 113 |
| Day of 250 residents | 558 | 615 | 730 |
| Day of victory (`missionWon`) | 580 | 615 | 821 |
| Residents at the end of year 6 | 195 | 282 | 312 |
| Food stored at the end of year 6 | 0 | 198 | 600 |
| Food surplus in year 6 (harvest less need) | -151 | -30 | 127 |
| Purse at the end of years 1 / 2 / 3 | 733 / 306 / 41 | 759 / 335 / 54 | 850 / 472 / 96 |
| Purse at the end of years 4 to 6 | 41 | 51 | 70 |
| Lowest purse on any day | 41 | 51 | 70 |
| Ledger, all years: construction | -1,459 | -1,449 | -1,430 |
| Houses that fell a tier / were abandoned | 2 / 0 | 23 / 0 | 90 / 5 |

- **Food is tighter than before.** The median town ends smaller (282 residents instead of 320) and
  still eats more than it harvests in year 6 (-30, was +79). Plots were refused as uneven 39 times;
  whether level ground is the whole reason was not examined.
- **The purse only goes down.** The ledger has no line with income in this mission: construction is
  the only entry in a watched town, repairs and gifts are 0.
- **No fire in any seed.** Marks, fires, burnt and rebuilt buildings are all 0, because the watch
  posts of the plan reach every building. In a probe without any post (seeds 1 to 5) 1 of 5 seeds
  wins; each has 50 to 65 marks and 45 to 50 fires in six years, 19 to 23 of them spread from a
  neighbour, none is put out, 45 to 50 buildings burn down, 8 to 29 are rebuilt for 40 to 145 rings,
  and the median town ends with 70 residents. One post thus decides between no fire and a lost town;
  there is little in between.
- **Funds can still go far below zero.** The settler never does it, but 43 granaries ordered on the
  first day are all accepted, down to -1,940 rings (the limit is -2,000), and after four years the
  purse still stands at -1,940 with no residents. Nothing in this mission brings rings back.
- By the forced flood of the probes (seeds 1 to 5): Meagre 0 of 5 win, Low 2, Fair, Generous and Wild 5.
- Refused places: 776 `reject.building.uneven`, 716 `occupied`, 96 `terrain`. The simulation refused no
  command the view had allowed. `verify`: all hashes of seeds 1 to 5 equal, saved and loaded or not.
