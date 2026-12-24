# Playtest report: efficiency player, 2026-12-24 (browser round 2)

- Address and language: `https://game.mrciphersmith.com/?debug=1&lang=en`, English from the start, seed not shown (1)
- Version or start time: commit `b41ed1ef678e112fec67f6e5f8dfc5e2d3d8effa` (`version.txt`), started 2026-12-24 10:55 UTC
- Window: 1280x800, software rendering, zoomed out two steps for the whole session
- Session folder: `playtest-out/efficiency-2/` (main, 28 pictures), `playtest-out/efficiency-2b/` (money test, 4 minutes), `playtest-out/efficiency-2c/` (granary test, 1 minute). Step scripts are copied there.
- Real time and game time played: about 38 minutes with thinking. Main session: tick 2,880 to 20,463, that is 440 game days (1 year and 8 months; 29 minutes at 1x), nearly all of it at 4x.
- How it ended: time up. The main session's browser was closed after 30 minutes by the limit of the machine that ran it, not by the game; nothing was lost that the report needs, but the end picture and end hash are missing.

## 1. Summary

The player reached the barley goal on day 7 to 9 of Sickle in year 2 (game day 345) and 128 of 250 residents by Firstwater of year 3, and did not win. The most important problem is that the number of families that come each month (5 to 14 people, 7 or 8 on average, with more than 100 free places all the time) is the only thing that decides the length of the mission and the screen never says what sets it, so about 400 of 440 days had nothing to decide. He would come back once, to try the tricks he found (no stall at harvest, no watch post for the first year and a half), and not a third time unless the waiting gets shorter.

## 2. What worked

- Undo gives the full price back: a house lot placed for 10 and taken back, funds 730 before and after (tick 3025).
- The house panel is exact about water and food: "No well can reach this house: groundwater lies only near the floodplain. This house can only be fed." (tick 3025, `008-opening.png`).
- The well's panel gives its reach in tiles ("no more than 5 tiles away") and counts the houses reached (tick 4108, `013-well-panel.png`).
- The plot tool's hint says before paying whether this year's flood reaches the ground (tick 3025, `007-floodplain.png`), and the plot's panel gives expected yield, hands, fertility and "Residents fed for a year".
- The herald told me after one month that the stall had no road beside it and why (tick 4108, `012-month1.png`). The tool's hint had said so before I paid; I had not read it.
- The guide gives the fire risk as a number with its limit: "Highest risk now: 40 of 100; at 100 fires break out" (tick 13087).
- The demolish dialog says what is lost before it is lost: "Of them with goods or workers: 1 ... Nothing comes back to the treasury" (tick 16436).
- The watch post does what its card says: a house near it went from 60% to 0% within 33 days (ticks 17719 to 19034).
- No console error, exception or failed request in any of the three sessions.

## 3. Defects

### S1: loses progress

None.

### S2: blocks play

None.

### S3: wrong or unclear, with a way round

#### D-1: The barley goal is met most cheaply by feeding nobody, and its tick goes away when a stall is built
- Severity and why: S3. The best way to the goal is absurd, and a goal that showed its tick is taken back without a word. Between S3 and S4 I take S3: it decides how the mission is played.
- Address, language, seed: as above, en, seed not shown.
- Tick and hash: demolition at tick 16436, hash 784519296; goal met by tick 16648; lost by tick 17863 (hash at 17719: 3775705230).
- Steps: 1. Town with one granary (54,5), stalls at (54,2) and (54,16), plots of 16, 4 and 6 tiles, 101 residents. 2. On day 3 of Sickle, year 2, after the card "3 plots have been cut" and with 0 in store, demolish both stalls. 3. Run at 4x. 4. On day 11 of Thresh build one stall again at (54,2).
- Expected (and what led to it): the letter asks for "sixty measures of barley kept in the granary", and a year earlier a harvest left only 12 in the granary while the stall held 32. So I expected the whole harvest to stay in store without stalls; I did not know whether a goal once ticked would stay.
- Actual (exact text on screen): "In store: Barley 12 of 60" on day 6, "80 of 60" on day 9, "88 of 60" from day 20, with a tick in the pill (`027-after-harvest.png`). After the new stall: "48 of 60" within four days, no tick (`028-post-month.png`). No card said that the goal had been met or lost. The stall took 40 measures at once.
- Repeats: tried once.
- Screenshot: `025-stalls-gone.png`, `026-barley-60.png`, `027-after-harvest.png`, `028-post-month.png`.
- Possible cause (a guess): the goal counts the granary only, and a stall fills itself from the granary as far as it can.

#### D-2: The clock runs under the Council's letter, and the first Space does not pause
- Severity and why: S3. The persona pauses before anything else; the key did something else and the town lost three and a half days before he saw it.
- Address, language, seed: as above.
- Tick and hash: tick 2880 (key), 2901 (hash 3608872460, not paused), 3025 (paused by the button).
- Steps: 1. Open the address. 2. Press Space at once. 3. Look at the pause button.
- Expected (and what led to it): "Time stands still", as Space gives later in the session.
- Actual: the speed panel read "Now: 1×" and the day went on (`001-start.png`); no letter was on screen any more. In the second session I pressed nothing: the letter stood over the town and the tick went from 2960 to 3058 while it was open (`003-b-letter.png` in `efficiency-2b`).
- Repeats: Space without pause 1 of 1; clock running under the letter 2 of 2 sessions where I looked.
- Screenshot: `001-start.png`; `efficiency-2b/003-b-letter.png`.
- Possible cause (a guess): Space went to the letter's "To work" button.

#### D-3: The fire card says "The town has no watch post" while a post is working
- Severity and why: S3, a text that contradicts the town.
- Tick and hash: tick 19034, hash 4056453721.
- Steps: 1. Play 15 months without a post until the card "37 buildings show the fire mark." stands. 2. Build a watch post at (55,8), run 33 days.
- Expected: the card goes, or speaks of the houses the warden does not reach.
- Actual: "10 buildings show the fire mark. The town has no watch post. Put one by the road near these buildings ..." The post's panel at the same tick: "Working, Workers: 3 of 3, Out now: Warden".
- Repeats: tried once.
- Screenshot: `028-post-month.png`.

#### D-4: The treasury goes below zero with no refusal and no word
- Severity and why: S3, a rule (debt) that the player is not told. It may be meant; the screen does not say.
- Address: session `efficiency-2b`, tick 3062, hash 2172527988 after the steps.
- Steps: 1. New town, pause. 2. Spend on dirt road until 54 rings are left. 3. Drag one more road of 25 tiles (75 rings), (42,20) to (42,44).
- Expected: a refusal for lack of rings, or a warning about debt.
- Actual: the road was laid; funds −21. No text.
- Repeats: tried once. What debt costs later was not tested: the clock stood still.
- Screenshot: `efficiency-2b/007-b-broke.png`.

### S4: polish

#### D-5: An empty house lot gathers fire risk
- Vacant lot at (68,12), never lived in: "Fire risk 60%. No warden has called for a long time. When the bar is full, a fire can break out in any month." (tick 17719), 64% a month later. Nothing stands there to burn. Seen on two lots.

#### D-6: The largest plot is told only by the refusal
- Card: "2 rings per tile. A field on the floodplain: one harvest a year". A drag of 8 by 5 tiles was refused: "The plot is too large. Longest side: 6" (tick 3025). Tried once.

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3025 | Lay a row of house lots by dragging | One lot at the end of the drag, refused: "The ground here lies on two levels. Build on one level." | Clicked lot by lot; 37 placed in 43 clicks | `005-houses-row1.png` |
| 3025 | Know where a well may stand before building the quarter | The well tool says only yes or "No groundwater here". The distance ("within 8 tiles of the floodplain") came in the guide after the first family, a month and 280 rings later | Hovered tile by tile | `014-well-ghost.png` |
| 3203 | Understand why the store showed 20 of 60 on the first day | Granary panel: "Idle, No workers, In store: Barley, 20". No text says where it came from | Took it as a starting stock. Third session: two granaries, still 20 | `efficiency-2c/001-c-three-granaries.png` |
| 5156 | Keep the 20 measures for the goal | Store fell to 0; card "The granaries have run out of food." | Could not: the stall takes what is there | `015-sprout-end.png` |
| 6265 | Lay a street from (55,4) to (55,20) past the granary | Nothing was laid on that half and I saw no refusal (the next drag followed at once) | Found out three months later from "Food stall: no road beside it"; joined it from (56,9) | `022-street-gap.png` |
| 9955 | Mark out larger plots | 5 of 7 plot drags refused for two levels; the steps of the floodplain are hard to see from far | Kept 26 tiles of plots in all | `023-plots.png` |
| 9955, 19303 | Know what the yearly money is for | "+130 this month" at the turn of year 2 (55 residents), +100 at the turn of year 3 (123 residents). No source named | Not solved | `018-run2.png` |
| all | Know what makes more families come | Lot panel: "who comes is settled at the start of a month". Arrivals by month from Sprout of year 1, as the residents count rose: 9, 6, 14, 11, 6, 9, 6, 5, 5, 5, 9, 6, 10, 7, 10, 5, 5, then 7 left | Not solved | none |

## 5. What felt good

- Tick 3025: reading "Expected yield", "Fertility 69%", "Field hands 0 of 4" on a plot before the first day. A problem with numbers in it.
- Tick 4108: the well's "Houses and lots this water reaches: 4" showed at once that my quarter was in the wrong place.
- Ticks 16534 to 16648: the pill going from 12 to 80 of 60 after the stalls were gone. The trick worked as planned.

## 6. What felt slow or dull

Nothing useful to do, at 4x, a pause only to look:

| From tick | To tick | Game days | Minutes at 1x | Waiting for |
|---|---|---|---|---|
| 3025 | 3920 | 22 | 1.5 | the first family (none comes before the turn of the month) |
| 4108 | 6265 | 54 | 3.6 | families |
| 6265 | 9955 | 92 | 6.2 | families, the first harvest |
| 9955 | 13087 | 78 | 5.2 | families, the flood |
| 13087 | 16436 | 84 | 5.6 | families, the harvest |
| 17719 | 20463 | 69 | 4.6 | families |

About 400 of 440 days. Between year 1 and year 3 the town had 100 to 180 free places every month. At 7 or 8 people a month 250 residents would need about three and a half years (an estimate from my numbers, not a measurement).

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 20348 (last reading; the clock stood at 20463 when the browser closed) | day 5, second month of year 3 | 557 | 121 | 48 of 60 | 59 | not read | reject.building.uneven | not read; 4056453721 at tick 19034 |

- Goal population 250 met at tick: not met. 50 between ticks 8892 and 9151 (game day 151 to 158), 100 between 15629 and 15883 (day 320 to 326), highest 128 at tick 19560; 150, 200, 250 not reached.
- Goal 60 barley stored met at tick: between 16534 and 16648 (day 6 to 9 of Sickle, year 2); lost again between 17719 and 17863.
- Problems the runner recorded (count and text): none in all three sessions.

Table of days (game day 1 is day 1 of Mudfoot, year 1):

| Event | Date | Game day |
|---|---|---|
| Opening finished, clock started | day 4 of Mudfoot, year 1 | 4 |
| Granary holds 20 barley (no source named) | first seen day 9 of Mudfoot | 9 |
| First family | day 3 to 7 of Sprout | 27 to 31 |
| Store empty (stall took the 20) | day 3 to 9 of the month after Sprout | 51 to 57 |
| Harvest 1: 12 into the granary | day 2 to 9 of Sickle, year 1 | 98 to 105 |
| 50 residents | last month of year 1 | 151 to 158 |
| First house seen fed (a mud hut, "enough for 4 months") | day 16 of Mudfoot, year 2; first day unknown, a house at (56,7) had none on day 9 of Firstwater | at the latest 256 |
| Store empty again | day 5 of Sprout, year 2 | about 269 |
| 100 residents | day 7 to 14 of Ear, year 2 | 320 to 326 |
| Harvest 2 cut | by day 3 of Sickle, year 2 | 339 |
| Barley goal met (80, then 88) | day 6 to 9 of Sickle, year 2 | 342 to 345 |
| First watch post | day 11 of Thresh, year 2 | 372 |
| Barley goal lost (48) | day 11 to 15 of Thresh | 372 to 375 |
| Highest population, 128 | day 10 of Firstwater, year 3 | 418 |
| 7 residents leave (121) | day 5 of the next month | 437 |
| Fires | none in 440 days | |
| Victory | none; stopped on game day 440, time up | |

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. Opening | Done | 33+10+38+8 road tiles 267, 37 lots 370, well 20, granary 80, stall 25, plots of 16 and 4 tiles 40: 802 spent, 698 left. 28 of the lots stood where no well reaches. |
| 2. Race | Partly | 50 and 100 residents and 60 barley reached, see section 7. Bottleneck at every point: families per month. |
| 3. Minimum | Partly | No post: no house fell in 371 days. No stall: people with well water stayed ("There is water, so the people stay"), houses stay reed shelters of 5 instead of mud huts of 8. No well: 2 such houses were lived in by year 2, card "In 3 months its people will leave", 7 left. |
| 4. Plots | Partly | 16 tiles: 32 rings, 4 hands, expected 55 at fertility 59%. 4 tiles: 8 rings. 6 tiles: 12 rings. Longest side 6. Three plots, 26 tiles, gave 76 in year 2. Near and far from the river not compared. |
| 5. Refund and undo | Partly | Undo: full price back. Demolish a stall: nothing back, said before. Demolish 11 road tiles on the day they were laid: 33 back, the full price. No gain found. |
| 6. Too much, too soon | Partly | 47 lots against food for 20: no harm beyond empty lots. Out of money: the treasury went to −21 (D-4); what follows was not played. |
| 7. Dead time | Done | Section 6. |
| 8. After the goals | Partly | The barley goal alone can be met and lost again; the tick goes. Both goals together were not reached. |

Round 2 tasks:

1. **Earliest victory.** Not won. Stopped on game day 440 with 121 residents, barley 48 of 60, time up.
2. **Cheapest way.**
   - *No watch post:* 371 days, 0 fires, 30 rings and 3 workers saved. For a town that wants to win quickly this looks like a free lunch for the first year and a half, as the screen presents it (risk 60 of 100 on day 372).
   - *No stall at harvest:* cost one stall of 25 rings and the 0 it held; paid with the whole barley goal (D-1). A free lunch, tried once.
   - *Many houses early:* 28 lots, 280 rings, out of reach of any well. A trap: 2 were lived in after a year and a half, and those people were told to leave. The lot's panel says so, after the payment.
   - *Granary first:* it holds 20 barley from the first day. Two granaries also hold 20 together (third session), so it is no trick. With a stall the 20 leave the granary in the second month. Granary last: not tried.
   - *Debt early:* possible for a road (D-4); whether it pays was not played.
3. **Food and the barley goal.** See the table. The goal's wording ("kept in the granary" in the letter, "In store" on the pill) matched what counted, but not what I had to do: to keep 60 I had to stop feeding the town.
4. **Fire.** No post from day 1 to day 372: 0 fires, 0 buildings lost, 0 rings, 0 days. Risk on screen: 4% (day 31), 28% (day 177), 40 (day 256), 56 (day 339), 60 (day 372). With a post (30 rings, 3 workers) from day 372: 0 fires; a house 1 tile from it fell from 60% to 0%, a lot at (68,12) rose to 64%, so one post does not cover two streets. A second post was built on day 405 and not measured. Since no fire broke out, I cannot say what a fire costs, and so not whether a post is worth 30 rings; I can say that nothing made me need one in 440 days.
5. **Speed.** 4x from day 4 to the end, with nine pauses to build or read. About 400 of 440 game days had nothing useful to do.

## 9. What was not tried

- Victory, and what the game does when both goals are met: time.
- A fire, its cost and "Rebuild": none broke out. At the pace seen the risk would reach 100 near the end of year 3 (an estimate); next time I would run three years without a post.
- What debt costs over months, and whether a town with no money has a way on.
- Granary last, and a town with no stall from the first day.
- A plot near and one far from the river, and demolishing in the middle of a harvest.
- Wells, stalls and posts counted down to the minimum for a full town of 250.
- Reaching both goals for one moment and losing one.
- D-1, D-3 and D-4 were each tried once: they need a repeat before anyone calls them exploits.
