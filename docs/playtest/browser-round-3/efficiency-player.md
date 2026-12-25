# Playtest report: efficiency player, 25 December 2026

- Address and language: https://game.mrciphersmith.com/?debug=1&lang=en, English
- Version or start time: `7043d70bca4fca619be69d03e2bb36d9bb78f282` at the start and at the end
- Window: 1280x800, pixel ratio 1
- Session folder: `playtest-out/r3-efficiency` (town 1) and `playtest-out/r3-efficiency-2` (town 2); picture names below are marked T1 or T2
- Real time and game time played: about 75 minutes in two sessions (07:46 to 09:00 UTC). Town 1: ticks 2,880 to 13,217. Town 2: ticks 2,880 to 55,533 (year 6, Sickle)
- How it ended: goals met (town 2, tick 43,463), then the other tasks, then closed

Town 1 was lost at tick 13,217: the tester's own runner was started with a 30-minute limit and was stopped. This is not a fault of the game. Town 2 began from the start with what town 1 had taught.

## 1. Summary

He met both goals in town 2 at tick 43,463 (year 5, 7th of Stalk), about 68 minutes of game time at 1x, after a hungry second year and two unmet requests that cost him nothing. The weightiest problem is that the Council's yearly request is a free option: neither declining nor failing costs anything, so there is no reason ever to decline. He would come back, because the game's numbers mostly keep their word and it says why a house, a field or a family is waiting.

## 2. What worked

- **The plot's promise comes true.** Four 24-tile plots showed 122 + 142 + 142 + 142 = 548 expected (T2 `026-y3-plot-expected.png`). After the cut the granary reached 487 at tick 28,247, while people went on eating and stalls took their loads.
- **The arithmetic of a plot is clean.** 1 field hand to 4 tiles, 6 measures a tile at 100% fertility, 2 rings a tile: 4 tiles showed 24, 12 showed 72, 24 showed 116 at 81% and 142 at 100% (T2 `048` to `051`).
- **The note under the number of residents keeps its promise.** At tick 20,079 (129 residents) it said 4 families would set out at the next month; 142 residents stood at tick 21,083, 13 more, with "13 came" in the note (T2 `022-y3-popnote.png`). At tick 38,507 it said no families would come because the free places had no water, and none came that month. At tick 42,622 (247) it said 2 families; 250 was reached at tick 43,463.
- **Reasons for waiting are concrete.** A house: "The town has food, but none has been brought here yet. A stall should stand on the same road, not far from the house." (T2 `032-house-hungry.png`). A stall: "It hands out what it holds. The stores have nothing more for it to fetch." (T1 `041-stall-flood.png`). A plot: "the granary has no road beside it" (T2 `052-harvest-big.png`). The note also named work as what holds the mood down ("Hands at work: 8 of 39").
- **The Food and Water layers** showed at once which homes one stall did not reach and which free lots had no water (T2 `033-food-layer.png`, `038-water-layer.png`).
- **The plot tool warns before the money is spent**: how often the flood covers the ground, and "Too late to sow this year. A whole season on this ground as it is now: up to 17."
- **Deed money arrives as the Almanac says**: +100 for water, +100 at 25 residents, +150 at 50 and at 100, +100 at 200.
- **A failed request is explained**: "There was grain enough, but too many had no food at home, so the request does not count as met. The town loses nothing." (T2 `029-y4-log.png`).
- **Debt is stated before the click**: "On debt: the town would owe 20; left to the limit: 80" (T2 `059-debt2.png`).

## 3. Defects

### S1: loses progress

None.

### S2: blocks play

None.

### S3: wrong or unclear, with a way round

#### D-1: Accepting the Council's request is never worse than declining it

- Severity and why: S3. A decision is put to the player that has only one sensible answer.
- Address, language, seed: the address above, en, seed 1.
- Tick and hash: 9,601, hash 1047541086 (T1).
- Steps: 1. Play to the first day of year 2. 2. Open the letter.
- Expected (and what led to it): taking a request on should carry some risk or cost, or else there is nothing to decide.
- Actual: "Declining costs nothing, nor does falling short: only the rings do not come." He took all three letters that he read (year 2 in T1 and T2, year 3 in T2). In T2 both ended unmet; rings, residents and mood showed no penalty.
- Repeats: 3 of 3 letters say so; 2 of 2 failures cost nothing.
- Screenshot: T1 `035-request-letter.png`, T2 `012-s2-request.png`, `020-y3-request.png`.
- Possible cause (a guess): intended mercy. If so, "Decline" has no use. The year-3 letter (180 barley and only 60% of residents fed) might also be gamed by taking the stalls away for the last months while larders, which last 4 months, stay full. **Guess, not tried.**

#### D-2: An empty lot without water holds the advice line and leads the worker warning astray

- Severity and why: S3. The advice names the wrong remedy and stays for months.
- Address, language, seed: as above.
- Tick and hash: 5,962, hash 4280941822 (T1).
- Steps: 1. In the pause lay one lot just beyond the well's reach and others inside it. 2. Run until a building lacks workers.
- Expected: an empty lot is a small matter; a warning about workers names workers.
- Actual: the advice line read "Water does not reach every house. Without it: 1 house, lived in among them: 0. Dig another well closer to them…" from tick 3,388 until the fire advice replaced it (between ticks 11,141 and 11,689). The card "2 buildings have no workers" said: "Working hands in town: 4; needed: 14. There are free house lots, but water does not reach every house, and without water and food families leave. Dig a well near the houses without water." There was room for 31 more residents, almost all of it with water, so a new well would have brought no hands sooner.
- Repeats: the line in both towns; the card seen once.
- Screenshot: T1 `021-opening.png`, `023-run-stalk.png`.

#### D-3: The question before demolishing does not say what will be lost

- Severity and why: S3. 580 measures of barley, or a whole harvest on a plot, go with one click and no number is given.
- Address, language, seed: as above.
- Tick and hash: 47,399, hash 1165803203 (granary); 54,759 (plot).
- Steps: 1. Select a full granary, press Demolish. 2. At the start of Sickle select a plot whose crop lies on it, press Demolish.
- Expected: "580 barley will be lost".
- Actual: "Buildings to demolish: 1 / Of them with goods or workers: 1 / Granary: 1 / Nothing comes back to the treasury". The same for the plot (expected yield 115); after "Demolish" the crop was gone.
- Repeats: 2 of 2.
- Screenshot: T2 `046-granary-confirm.png`, `053-harvest-demolish.png`.

### S4: polish

#### D-4: A plot's panel says the same warning twice

- Tick and hash: 52,134, hash 2260857475.
- Steps: select any plot; scroll to the foot of its panel.
- Actual: "This year's flood (Fair) does not reach this ground: no fresh silt here." and the paragraphs after it stand in the panel's text and again in the boxed warning below. On a good plot "Every flood covers this ground…" is repeated too.
- Repeats: on each of the plot panels read in full (under water, after sowing, after the cut). Screenshot: T2 `051-sown-high2x6.png`.

#### D-5: "Without it: 1 house, lived in among them: 0"

- The sentence is hard to read; "1 empty house lot has no water" says it. Seen in both towns (T1 `021-opening.png`; 8 houses in T2 `040-y5-well.png`).

#### D-6: "Few rings are left in the purse: 60" while the top bar shows 25

- Tick and hash: 3,388, hash 1332704448 (T1). The card keeps the figure from the moment it fired (also "92" while the purse held 22).

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3,388 | Lay rows of 2x2 lots along the road | "The ground here lies on two levels" on most positions near the floodplain | Probed tile by tile; a second and third street on flatter ground | T1 `017-lot-ghost.png` |
| 3,388 | Lay a 6x6 plot | Steps of the floodplain allow strips of 2 to 4 tiles; no 6x6 fitted anywhere he tried | Narrow plots along the river; 4x6 was the largest | T1 `020-plot-marks.png`, `031-plot6.png` |
| 8,039 | Read why the first plots promised 0 | Placed on ground that only a generous flood covers. The drag went through with no question; the warning is in the hint under the pointer, which he had not read | Later built on lower steps by laying a road onto the floodplain | T1 `026-plot-panel.png` |
| 30,320 | Find why houses went hungry beside 447 barley | Card "houses have come down" | House panel and Food layer: the one stall did not reach the far street | T2 `033-food-layer.png` |

## 5. What felt good

- Tick 3,388: pausing and spending the whole purse on a plan; every price is on the tool before the click.
- Ticks 8,039 to 9,045: finding that lower steps are flooded every year, and building a road down to them.
- Tick 38,507: the note said exactly why nobody came; one house traded for a well fixed it.
- Tick 43,463: the game stopped itself with "Mission complete" at the moment of the 250th resident (T2 `042-script-stopped.png`).

## 6. What felt slow or dull

| From tick to tick | Game days | Minutes at 1x | Waiting for |
|---|---|---|---|
| 3,388 to 5,962 (T1) | 64 | 4.3 | families; no rings until deeds |
| 16,691 to 19,464 (T2) | 69 | 4.6 | after the hungry year nothing could be sown until the next Greening |
| 22,092 to 25,667 (T2) | 89 | 6.0 | families and the harvest |
| 38,507 to 42,622 (T2) | 103 | 6.9 | the last 24 families' places to fill |
| 47,399 to 52,134 (T2, after the goals) | 118 | 7.9 | the sowing |

He made no decision in these stretches. He also ran ticks 26,217 to 30,274 and 33,393 to 38,457 without stopping; warnings (fire, hungry houses, lots without water) were waiting then, so those are not counted as empty.

Families came at about 4 a month (some 12 people), capped by the mood. That rate, more than rings, set the length of the race.

**The treasury stops mattering.** After the opening it stood between 363 and 838 rings for most of town 2 with nothing worth buying; a watch post is 30. After the goals the yearly 130 stops (none came at year 6, funds 752 before and after), which the Almanac says.

**A watch post can wait a long time.** The advice line asked for one from year 1 (15 residents in T2). With none at all, the first fire broke out in Dust of year 3, about 29 months after the start: one house to rubble, rebuild 50%. Danger signs stood on 18 buildings before the second post. For this player that makes "no watch" the best opening.

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 55,533 | year 6, 21st of Sickle | -20 (spent on purpose) | 245 | 580 | 57 | 27 | reject.building.road | 1839293462 |

- Goal population 250 met at tick: 43,463
- Goal 60 barley stored met at tick: first between 17,751 and 18,310
- Problems the runner recorded: none in town 2; none seen in town 1 up to its stop

### The race

Ticks are bounded by the two readings around the event.

| Mark | Town 1 | Town 2 | What held it back |
|---|---|---|---|
| 50 residents | 8,545 to 9,045 | 5,542 to 8,237 | families, then rings for lots |
| 100 residents | 12,689 to 13,185 | 10,427 to 14,443 | families (about 4 a month) |
| 150 residents | not reached | 21,585 to 22,092 | food: 0 barley in year 2 |
| 200 residents | not reached | 32,342 to 33,353 | food reaching the far street (one stall), fire |
| 250 residents | not reached | 43,463 | free lots with water |
| 60 barley | not reached (Council's 20 only, then first loads) | 17,751 to 18,310; lost by 19,464; back by 26,724 | one plot of 24 tiles was too little |

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. Opening | done | T1: road 64 tiles, well, 2 plots of 12, granary, stall, 11 lots; 475 spent, 25 left. T2: road to the every-flood step, one plot of 24, granary, stall, well, 8 lots; 7 left. Town 1's plots sat on ground most floods miss |
| 2. Race | done | Table above. Town 1 is unfinished |
| 3. Minimum | partly | Town 2 ran on 3 wells to 226; a 4th was needed only because lots were badly placed. One stall was not enough for three streets; two were. No watch post for 29 months: first fire then. The true minimum was not searched |
| 4. Plots | partly | 4 tiles: 8 rings, 1 hand, 24. 12: 24 rings, 3 hands, 72. 24: 48 rings, 6 hands, 116 to 142. High ground, 12 tiles: 24 rings, 3 hands, 0 at 0% fertility. Real yield measured only for four large plots together (548 expected, 487 in the granary plus what was eaten). No large square fitted; no gain from size beyond road saved |
| 5. Refund and undo | done, no gain found | Road undone: 419 to 500. Lot demolished at once: 409 to 419. Road demolished after 9 days: 419 to 419. Granary undone 3 days later: 672 to 752; a second Ctrl+Z: "There is nothing to take back". Demolish at harvest: crop lost, 0 rings |
| 6. Too much, too soon | partly | Year 2 of T2: 125 residents, 0 barley; "There is food for 0% of the residents… In 3 months people will begin to leave". Lowest 113, recovered after the next cut. Money emptied: a well was allowed on debt (-20). A lot or a path with an empty purse was not tested cleanly |
| 7. Dead time | done | Section 6 |
| 8. After the goals | done | "Stay and govern"; the goal pills read "Complete"; no more allowance. A goal met for a while and lost does not count: barley passed 60 at about tick 18,000 and fell again, and the mission ended only when both stood together |

## 9. What was not tried

- Outcome of the year-2 request in town 1 (session stopped) and reading the letters of years 4 to 6.
- Gaming the year-3 request by taking stalls away (see D-1): the next thing to try, with the same letter once declined and once taken.
- Demolishing a lot within 6 days after a family had settled.
- Whether 250 touched for one moment and lost would still count.
- Building twice as many houses as there is food for, as a deliberate test.
- Whether the two posts stopped all later fires.
