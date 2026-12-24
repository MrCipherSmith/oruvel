# Playtest report: efficiency player, 2026-12-24

- Address and language: `https://game.mrciphersmith.com/?debug=1&lang=en`, English from the start, seed not in the address (1)
- Version or start time: commit `5465890f50a31c0574273703757038466187e9df` (`version.txt`, read at 00:52 UTC); session 1 from 00:53 UTC, session 2 from 01:24 UTC
- Window: 1280x800, pixel ratio 1; two zoom steps farther than the start, no turns
- Session folder: `playtest-out/efficiency-1/` (54 pictures) and `playtest-out/efficiency-2/` (23 pictures)
- Real time and game time played: session 1: 29 minutes, tick 3,058 to 13,561 (day 5 of Mudfoot, year 1, to day 4 of Sprout, year 2; 263 game days). Session 2: 30 minutes, tick 2,967 to 33,227 (day 3 of Mudfoot, year 1, to day 15 of Sprout, year 4; 756 game days, a little over the three years of the protocol). Both sessions were paused for every look at a picture and ran at 4x otherwise.
- How it ended: session 1 was cut off when the command that held the browser was stopped by my own tool's time limit (not by the game); the brief allows a second session, and I used it for the race with debt from the first day and with no watch post. Session 2: time up; goals not met.

## 1. Summary

The player reached 201 of 250 residents (tick 26,588, year 3) and held the barley goal twice (227 and 252 of 60), never both goals at once, so no victory card was seen. The most important problem is that with no watch post the town went from 201 to 36 residents in about 86 days while the cards and the Herald's log spoke only of food and of houses "coming down a step" and never of fire; the second is that money is no constraint at all: one ring below zero brings 1,500 rings at once, no price for debt is shown and no limit was met down to -1,508. He would come back once more, to find what sets the number of families a month, because that number, not money or layout, decided the whole race and the screen does not explain it.

## 2. What worked

- The price is on every card and at the ghost, and the treasury matched it at every purchase (road 3 a tile, lot 10, well 20, plot 2 a tile, granary 80, stall 25, post 30). `017-house-ghost.png` (s1), tick 3,058.
- Panels state the number of workers ("Workers: 0 of 6", "0 of 2", "0 of 3") and why a building is idle ("No road: the building does not work.", "No workers."). s1 `025`..`029`, tick 3,058.
- The house panel names what is missing and how long there is left ("This house will soon come down a step. Missing: Food. Time left: 1 month. Months without it: 2 of 3."). s1 tick 13,561.
- The guide gave the reach of a well in tiles once lots stood: "Dig a well within 5 tiles of the houses." s1 `022-houses.png`.
- "room for" in the top bar let me measure a lot: 9 lots, room for 45; a mud hut holds 8. s1 tick 3,058 and 13,561.
- Take back gave the full 30 rings for a watch post; demolishing in the same pause gave the full price ("Back to the treasury: 25 rings"); after 24 days the hint said "Nothing comes back to the treasury". No rings could be gained by either. s1 `030-demolish-hint.png`, s2 tick 4,030.
- Demolishing an occupied lot asks first: "Demolish all of this? Buildings to demolish: 1 / Houses with residents among them: 1 / Nothing comes back to the treasury". s2 `011-confirm-demolish.png`.
- The low-funds card is exact and helpful: "Few rings are left in the purse: 32. ... At the turn of the year the Council will send more, rings: 130." 130 came on day 1 of Firstwater in years 2, 3 and 4. s1 `049-crossed-zero.png`.
- The harvest reached the store quickly: plots cut on day 1 of Sickle, 227 barley in the granary by day 11 (s2 tick 16,720).
- The runner recorded no console error, exception or failed request in either session.

## 3. Defects

### S1: loses progress

None.

### S2: blocks play

None.

### S3: wrong or unclear, with a way round

#### D-1: A town with no watch post loses four fifths of its people and neither the cards nor the Herald's log mention fire

- Severity and why: S3. Play goes on (rubble can be rebuilt for 5 rings, a post can be built), but the texts on screen named another cause, so the player could not tell what to fix. Taken at S3 and not S2 because the one-line guide had said once "Put a watch post near the houses" and the panels showed the risk.
- Address, language, seed: `https://game.mrciphersmith.com/?debug=1&lang=en`, en, seed 1, commit 5465890f.
- Tick and hash: peak at tick 26,888 (201 residents); tick 32,704 hash 780675629 (41 residents); tick 33,227 hash 403587663 (42 residents).
- Steps: 1. New game, pause. 2. Build the plan of session 2 (45 lots, 6 wells, 1 granary, 5 stalls, 6 plots, **no watch post**), run at 4x. 3. Do nothing but add 10 lots at tick 16,737. 4. Watch the residents from Sickle of year 3 on.
- Expected (and what led to it): task 3 of the brief asks what happens with no post. From the game: a card or a log entry at the first fire, since the log keeps every other event (families, harvest, flood, treasury).
- Actual: residents 201 (tick 26,888), 169, 142, 126, 92, 75, 43, 36 (tick 30,308). At tick 33,227 four of four inspected lots in the well quarter read "Rubble / Burnt down. The rubble can be rebuilt or cleared. / To rebuild: 5 rings"; other panels read "Fire risk 62% / No warden has called for a long time, and a fire may start." (one house 100%). The log, read in full from Sickle of year 3 to Sprout of year 4, has no entry about fire. Its entries for those months: "29 houses have come down a step, and some of their people had to leave.", "13 buildings have no workers. Working hands in town: 12; needed: 40.", "2 houses have neither water nor food." The three cards on screen were about water, food and "29 houses have come down a step". Meanwhile the granary held 232 barley and three stalls 22 to 40 each, all "Idle / No workers." I ran at 4x without a pause through these months, so a card shown for a few seconds and not kept in the log could have passed unseen.
- Repeats: tried once (session 1 had posts and ran only 263 days: fire risk 0 to 20%, no fire).
- Screenshot: s2 `019-pop-200.png` (every house carries a red mark), `021-collapse.png`, `022-log-collapse.png`, `023-collapse-north.png`.
- Possible cause (a guess): a burnt house is reported with the same text as a house that falls a step.

#### D-2: The treasury goes below zero with no word, the ghost keeps showing the plain price, and no limit was met down to -1,508

- Severity and why: S3: a cost or a limit that the player is not told before he pays (here: is not told at all).
- Address, language, seed: as D-1.
- Tick and hash: s1 tick 10,360 hash 1718008109 (-107), then -647; s2 tick 2,967 hash 3053181849 (-1,508).
- Steps: 1. Pause. 2. With 3 rings in the treasury choose "House lot" and hover: the hint reads "10 rings". 3. Click: treasury -7. 4. Drag roads of 20 or 30 tiles over open land, again and again.
- Expected (and what led to it): the low-funds card ("Keep what is left for what matters most") led me to expect a refusal or a warning at zero, or a text saying how far the treasury may go.
- Actual: every click was accepted. Session 1: 162 to -647 in one pause (lots, then 9 roads of 20 tiles). Session 2, on day 3 of year 1: 112 to -1,508 with 18 roads of 30 tiles; hint each time "3 rings", refusal none. The top bar showed "-1,508" and "-3,008 this month"; no card, no log entry, no change of the ghost. I stopped at -1,508 without finding a limit.
- Repeats: 2 of 2 sessions; more than 30 purchases below zero, none refused.
- Screenshot: s1 `049-crossed-zero.png`, `050-debt-state.png`; s2 `005-deep-debt.png`.

#### D-3: A plot's panel promises a yield and "Staffing 96%" while nobody lives in the town; the harvest was a tenth of it

- Severity and why: S3: the number meant for planning misleads; the player plans his food on it.
- Address, language, seed: as D-1.
- Tick and hash: s1 tick 3,058 hash 3868862024 (panels), tick 8,244 hash 3245410953 (after the harvest); s2 tick 2,967 hash 2932727647.
- Steps: 1. New game, pause, 0 residents. 2. Road into the floodplain, drag a plot (32,0)-(37,5). 3. Click the plot.
- Expected (and what led to it): the panel line "Residents fed for a year: 137".
- Actual: "Tiles: 36 / Expected yield: 137 / Fertility 66% / Staffing 96% / Flood reach 100% / Residents fed for a year: 137" with 0 residents (s2: 140 and 98%). Six plots promised 370 in all. On day 1 of Sickle the log said "The first harvest is in. Barley: 9.", "A plot has been cut. Barley: 31.", "A plot gave nothing. Times: 4 / A crop grows only in silt and only where there are workers." Real: 40 of 370 in session 1 (24 residents), 27 in session 2 (14 residents). A month before, the log had said "Working hands in town: 2; needed: 35." The plot panel never showed that shortage.
- Repeats: 2 of 2 sessions.
- Screenshot: s1 `033-panel-plot-large.png`, `042-fields-thresh.png`; s2 `003-plot-promise.png`.

#### D-4: The ghost offers a granary or a stall at the plain price where it will not work for want of a road beside it

- Severity and why: S3: the ghost says allowed, the building is paid for and idle.
- Address, language, seed: as D-1.
- Tick and hash: s1 tick 3,058 hash 1561354867 (stall); s1 tick 8,244 to 13,561 (granary).
- Steps: 1. Road along y=6. 2. "Food stall", hover (60,4), one tile away from the road: hint "25 rings". Click. 3. Or: "Granary" at (60,12), one tile east of the road on x=58: hint "80 rings". Click.
- Expected (and what led to it): lots and plots are refused with "Too far from a road."; I expected the same for these, or a note at the ghost.
- Actual: both were built. Stall panel: "Idle / No road: the building does not work." The granary stood idle from day 15 of Thresh, year 1; the log said one day later "Granary: no road beside it, so it does not work. Bring a road right up to the building." I found it 133 days later in its panel.
- Repeats: 2 of 2.
- Screenshot: s1 `026-panel-st.png`, `045-before-debt.png`.

#### D-5: The guide's count of houses without water does not follow the houses on the map

- Severity and why: S3: a number that disagrees with the panels.
- Address, language, seed: as D-1.
- Tick and hash: s1 tick 10,360 hash 1718008109; s2 tick 16,737 hash 2863168324.
- Steps: 1. Session 1: put 8 lots east of x=58, then 20 more, where each panel says "Water: none". 2. Read the guide line.
- Expected (and what led to it): the count of lots whose panel says "Water: none".
- Actual: "Water does not reach every house. Without it: 3 houses." with 8 such lots and still "3 houses" with 28 (all vacant at the time). In session 2 it said "2 houses" for 2 vacant lots, and "4 houses" after those two were demolished and 10 were added.
- Repeats: seen in both sessions.
- Screenshot: s1 `046-in-debt.png`, `050-debt-state.png`; s2 `019-pop-200.png`.

#### D-6: "N new families have arrived" in the log does not fit the residents in the top bar

- Severity and why: S3: two numbers that disagree; the player cannot use the log to measure growth.
- Address, language, seed: as D-1.
- Tick and hash: s2 tick 16,737 hash 2863168324.
- Steps: read the log after each month in session 2 and compare with the residents.
- Expected (and what led to it): in year 1 "3 new families have arrived." went with 9 more residents.
- Actual: "25 new families have arrived." (day 11 of Sickle, year 2): residents 81 to 85, 90 six days later, 96 a month later. "30 new families" (day 5 of Thresh, year 2): 90 to 96. "28 new families" (day 13 of Sickle, year 3): 189 to 201. "20 new families" (day 10 of Sprout, year 4): 41 to 41.
- Repeats: 4 entries in one session.
- Screenshot: s2 `013-harvest-y2.png`, `022-log-collapse.png`.

### S4: polish

#### D-7: After a demolition nothing can be taken back, and the button says nothing about it

- Severity and why: S4; costs one lot.
- Address, language, seed: as D-1. Tick 3,058, hash 3254211312.
- Steps: 1. Demolish a lot placed in the same pause (10 rings come back). 2. Ctrl+Z.
- Expected: the lot back, as "Take back" does for a placement.
- Actual: nothing; the "Take back" button was already gone; funds unchanged.
- Repeats: tried once.
- Screenshot: s1 `031-after-refunds.png`.

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3,058 (s1) | Know how far a well reaches and where it may stand before paying | Card: "Gives water to the houses around it"; the ghost shows only "20 rings" and no area; east of about x=52: "No groundwater here: a well is dug nearer the river." | The guide said "within 5 tiles" after the first lots stood. The limit of groundwater I found by moving the ghost over 11 tiles | s1 `018-well-ghost.png` |
| 3,058 (s1) | Find level ground for lots, a granary and plots | "The ground here lies on two levels. Build on one level." The steps are hard to see from above, on the floodplain almost not at all | Moved the ghost tile by tile. Session 1: 5 of 14 lot positions refused in the first street, 27 of 42 in the next three (most for two levels); 5 of 6 first plot drags refused; then a sweep of 76 ghost positions to find the bands. This was the largest cost of time in the opening | s1 `019-granary-ghost.png`, `032-plots.png` |
| 3,058 (s1) | Drag one large plot | "The plot is too large. Longest side: 6" only after the drag; the card says "2 rings per tile" and no size | Second try with 6x6 | s1 `033-panel-plot-large.png` |
| 3,058 (s1) | Know how many workers a plot needs and how many of my residents work | Plot: "Staffing 96%" and no head count; buildings: "Workers: 0 of 6". The ratio of hands to residents came only from the log (2 of 9, 9 of 30, 31 of 101) | Never learned the number per plot | s1 `033` |
| 6,130 (s1) | Find out why only 2 or 3 families come a month with 17 lots free and water at each | Lot panel: "who comes is settled at the start of a month". Nothing says by what | Never found out. Counts seen: 9, 6, 9, 6, 9 residents a month in year 1 in session 1 with 22 lots; 9, 1, 4 in session 2 with 45 lots; about 10 to 16 a month once food had been in store | s1 `037-m1.png` |
| 8,244 (s1) | Keep 60 barley "in store" | The goal fell from 40 to 0 nine days after the harvest; card "The granaries have run out of food." while a stall held 26 and a house "enough for 4 months" | Understood from the panels that the goal counts the granary only, and that the stalls empty it. Nothing lets the player hold barley back | s1 `043-town-thresh.png` |
| 8,244 (s1) | Feed houses on the side streets | "The town has food, but none has been brought here yet. A stall should stand on the same road, not far from the house." "Not far" has no number; the stall's ghost shows no reach | Put one stall on every street (5); never learned the reach | s1 `043` |
| 10,360 (s1) | Learn what debt costs | Nothing at the crossing; a click on the treasury does nothing (known limit) | The log said only after the clock ran: "The treasury ran dry, and the Council has sent help, rings: 1,500. It helps this way only once." | s1 `047-treasury-click.png`, `053-log-y2.png` |
| 27,146 (s2) | (Afterwards) understand why the town shrank | See D-1 | Found "Burnt down" by clicking houses at tick 33,227 | s2 `021-collapse.png` |

## 5. What felt good

- The opening under pause: prices exact, refunds exact, panels with worker counts. For ten minutes the game was the table this player wants.
- The house panel's countdown ("Months without it: 2 of 3") is the kind of number he plans with.
- Harvest of year 2 in session 2: 0 to 227 in the granary within ten days, and the goal pill lit with a tick mark (s2 `013-harvest-y2.png`).
- Finding the trick of section "Debt" below. He enjoyed it more than the town.

## 6. What felt slow or dull

Stretches with nothing to decide (task 7). One month is 960 ticks, 96 seconds at 1x.

| Session | From tick | To tick | Game days | Minutes at 1x | What I was waiting for |
|---|---|---|---|---|---|
| 1 | 3,058 | 6,130 | 77 | 5.1 | families: 24 residents came for 110 places; treasury untouched at 560 |
| 1 | 6,130 | 8,244 | 53 | 3.5 | the harvest month |
| 1 | 10,360 | 13,561 | 80 | 5.3 | families; granary empty, next harvest 4 months away, 853 rings and nothing to buy that helps |
| 2 | 2,967 | 8,261 | 132 | 8.8 | families and the first harvest; 802 rings unused |
| 2 | 8,261 | 16,737 | 212 | 14.1 | the second harvest; 20 to 85 residents; treasury 802 to 932, unused |
| 2 | 16,737 | 23,652 | 173 | 11.5 | families; 90 to 163 residents |
| 2 | 23,652 | 32,704 | 226 | 15.1 | the third harvest and 250; I did not pause, and in this stretch the town burnt (D-1) |

From the end of the opening the player never had a decision that money, layout or cleverness could turn into speed: the residents came at the game's own pace.

## 7. Numbers at the end

| Session | Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|---|
| 1 (last facts before the browser was stopped; the end of `session.md` says "no debug handle") | 13,561 | day 4, Sprout, year 2 | 853 | 101 | 0 of 60 | 80 | 5 | reject.building.tooFarFromRoad | 2766081305 |
| 2 | 33,227 | day 15, Sprout, year 4 | 1,092 | 42 | 232 of 60 | 71 | 1 | none | 403587663 |

Residents (first reading at or above the mark; I read every 240 to 300 ticks):

| Mark | Session 1 (22 lots at the start, 1 watch post, later 2, debt in year 2) | Session 2 (45 lots at the start, no post, debt on day 3) | Bottleneck |
|---|---|---|---|
| 50 | tick 9,039 | tick 13,018 | families a month; no food before the first harvest |
| 100 | tick 13,011 | tick 18,563 | families a month; the first harvest gave 27 to 40 barley for want of hands |
| 150 | not reached (session cut) | tick 23,598 | families a month; granary empty again from tick 23,335 |
| 200 | not reached | tick 26,588 (peak 201 until tick 26,888) | then fire |
| 250 | not reached | not reached | |

- Goal population 250 met at tick: never.
- Goal 60 barley stored met at tick: session 1 never (most: 40 at tick 7,182). Session 2: at tick 16,720 (227), lost by tick 18,862 (58), 0 at tick 23,335; again from tick 26,285 (212) to the end (232).
- Problems the runner recorded (count and text): 0 in both sessions. One note in session 1, "the script stopped: page.evaluate: Target page, context or browser has been closed", is the holder being stopped by my tool, not the game.

### Measured for planning

| Thing | Cost | Size | Needs | Gives | Where the number came from |
|---|---|---|---|---|---|
| Dirt path | 3 a tile | 1 tile | nothing; crosses steps of the ground | lots within 2 tiles | card, ghost, guide |
| House lot | 10 | 2x2, one level | a road within 2 tiles | 5 residents; mud hut 8 after water and food | "room for", panel |
| Well | 20 | 1 tile | ground near the floodplain (x up to about 52) | water to houses within 5 tiles | guide; the ghost shows no area |
| Flood plot | 2 a tile | up to 6x6, one level | a road within 2 tiles, workers (number not shown) | promised 3.3 barley a tile at 57% fertility, 3.8 at 66%, 4.5 at 79 to 81%; "Residents fed for a year" equals the yield | panel; size limit by refusal |
| Granary | 80 | 3x3 | 6 workers, a road beside it | what the barley goal counts | panel |
| Food stall | 25 | 1 tile | 2 workers, a road beside it, "the same road" as the house | reach not shown | panel |
| Watch post | 30 | 1 tile | 3 workers | reach not shown | panel |

Hidden from the player: what sets the families a month; workers per plot; share of residents who work; reach of a stall and of a post; the yield a plot really gave (the panel has no line for the last harvest, the log says "6 plots have been cut." with no amounts); that the stalls drain the granary the goal counts; any price or limit of debt; the help of 1,500 before it comes.

### Debt (the coordinator's question)

- Session 1, year 2: treasury 162, spent down to -647 in one pause. On the next tick: "The Council has sent help, rings: 1,500. It helps this way only once." Treasury 853. No interest, no change of mood (Joyful before and after), no slower arrivals seen in the 80 days after.
- Session 2, day 3 of year 1: spent 1,388 on the town, then roads to nowhere down to -1,508, demolished half of them in the same pause for the full price (-698), started the clock: 802 at the first reading. Treasury afterwards 802, 932, 962, 1,092: only the yearly 130 moved it. Nothing was ever charged.
- So: the help is a flat 1,500 for any dip below zero, however small (-7 would have done). The strongest opening is to spend 1,501 before the first day; the starting treasury is in effect 3,000. Nothing on screen tells this before, and nothing tells a cost, because none was observed.
- It did not make the race faster: in both sessions the treasury sat unused at 560 to 1,092 for most of the time. Session 2 grew more slowly in year 1 than session 1 (19 against 39 residents on day 15 of Thresh), but the two differ in more than debt (lots, watch post, two lots without water), so I cannot say why.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. Opening | Done | Session 1: 22 lots, 4 wells, granary, stall, post, 6 plots (92 tiles), 107 road tiles: 940 spent, 560 left. Session 2: 45 lots, 6 wells, granary, 5 stalls, 6 plots, 143 road tiles: 1,388 spent, 112 left, then debt |
| 2. Race | Failed | Peak 201 of 250 at tick 26,588; barley goal held twice; never both. Table in section 7 |
| 3. Minimum | Partly | No watch post at all: D-1. Wells: 6 for 45 lots, set by the 5 tiles and the stepped ground, not minimised. Stalls: one a street, not minimised. A house with food and no water stays and cannot rise ("There is food, so the people stay. With water the house can grow."); with neither it empties in 3 months |
| 4. Plots | Partly | Promised yields: 2x2 far from the river (57%, flood reach 0%) 13; 6x6 in the middle (66%) 137; 6x4 near the river (79%) 108; 5x2 (81%) 46. Cost 2 a tile for all; workers not shown; real yield per plot not shown anywhere, so the comparison stops at the promise |
| 5. Refund and undo | Partly | Place and undo: 30 back of 30. Place and demolish in the same pause: full. Undo after a demolition: not offered. After 24 days: nothing back. No gain found. Demolish in mid-harvest and undo after use: not tried |
| 6. Too much, too soon | Partly | 45 lots on day 3 with food for none: no harm seen from empty lots; watered houses wait without food and fall a step after 3 months; first warning "A house has neither water nor food. In 3 months its people will leave." on day 10 of Sprout, year 1. Out of money on purpose: see "Debt"; there was always a way on |
| 7. Dead time | Done | Section 6 |
| 8. After the goals | Partly | Both goals were never met together. The barley goal alone was reached and lost: the pill gets a tick mark and a full bar, then goes back to "0 of 60"; nothing else happens and nothing is remembered. The victory card and its choice were not seen |

## 9. What was not tried

- The victory card: not reached. Next try: the plan of session 2 with two watch posts; on the pace seen (about 12 residents a month, more after a harvest) 250 would fall near the end of year 3, with the third harvest already in store.
- The debt limit: no refusal down to -1,508; I stopped there. Whether a limit shows after the one-time help has been used was not tried either.
- Whether debt from the first day slows the arrivals: the two sessions differ in several things at once.
- The fewest stalls and wells; the reach of a stall and of a post; one post against two.
- Demolishing in the middle of a harvest; undo after residents had used a building; "Rebuild" after a fire (seen only as a button, "To rebuild: 5 rings").
- Twice as many houses as food in a town that has food (in both sessions there was no food at all at first, which is a harder case).
- Russian, reload, resize, the "new version" card.
- One reading at 4x gave population 103 in the debug facts and "106 of 250" in the goal pill a moment later (tick 19,650); I did not pause to check whether the two ever disagree at rest.
- Real time: two sessions of 29 and 30 minutes instead of one of 45; the first was cut by my own tool limit while I was testing refunds, so the demolition of roads built months earlier was read from the hint only ("Nothing comes back to the treasury").
