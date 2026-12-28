# Orrin Marsh: what was played

> The scripts and the played styles named here as `measure/` were part of the draft. They stand in the history of the repository, at commit `d2c2cea`,
> in `tools/drafts/missions/m05_thin_water/measure/`.

By the scripted settler, not by a person: nobody has played this mission by hand yet, and nothing here says whether it is *pleasant*. The styles are plans laid over the settler's plan
(`measure/<style>.json`), run with `measure/run.ts`.

## 1. Five styles through the pair of thin years

Floods as the seed draws them, but **year 5 and 6 Meagre and year 7 Low**: the turn of the mission, unannounced, with today's rules. Seeds 1 and 2, 16 years.

| Steward | Seed | Year 4 | 5, Meagre | 6, Meagre | 7, Low | 8 | 10 | 12 | 16 | Won |
|---|---|---|---|---|---|---|---|---|---|---|
| Balanced (the kept plan) | 1 | 398 / 148 | 443 / 249 | 634 / 288 | 814 / 316 | 842 / 251 | 914 / 597 | 950 / 1,003 | 929 / 1,681 | 12.5 |
| | 2 | 391 / 161 | 403 / 248 | 526 / 268 | 744 / 235 | 862 / 330 | 986 / 1,007 | 992 / 1,245 | 991 / 1,751 | 10.5 |
| Careful (`careful`) | 1 | 380 / 0 | 507 / 0 | 501 / 0 | 659 / 202 | 810 / 246 | 828 / 342 | 1,032 / 370 | 1,065 / 288 | 19.5 |
| | 2 | 429 / 0 | 528 / 0 | 628 / 49 | 862 / 18 | 859 / 458 | 914 / 1,109 | 906 / 1,139 | 974 / 955 | 10.4 |
| Hasty (`hasty`) | 1 | 509 / 0 | 611 / 0 | 682 / 0 | 799 / 129 | 916 / 14 | 991 / 140 | 951 / 268 | 640 / 1,200 | 15.7 |
| | 2 | 495 / 0 | 537 / 0 | 664 / 0 | 814 / 0 | 849 / 177 | 885 / 702 | 926 / 547 | 1,019 / 1,088 | no (40 of 60 in painted houses) |
| Ignores the turn (`deaf`) | 1 | 461 / 0 | 587 / 0 | 751 / 16 | 787 / 9 | 805 / 0 | 751 / 0 | 772 / 0 | 766 / 0 | no, not within 20 years |
| | 2 | 428 / 136 | 452 / 56 | 627 / 50 | 820 / 0 | 841 / 168 | 835 / 472 | 862 / 277 | 823 / 312 | no, not within 16 years |

People / units in the stores on the last day of the year. The settler decided every second day in these runs, every day in the table of ten seeds; the trader and the planter are in `reasons.md`, 7.

**Balanced.** The pair passes almost unseen: about 250 units in store at the end of both years, nobody hungry for long, the town grows on.

**Careful.** More granaries do not fill themselves. In the first six years the stores of this town were as bare as the hasty one's, and the plan asks for more food from fields (75 %) than this plain can give; seed 1 then
needed until year 19 for the store. The lesson for the guide: a jetty first, then the granary. That is the order the guide's steps 3 and 9 now have.

**Hasty.** 500 people in year 4 against 390, and empty stores through five or six years. It is not punished with a lost town, it pays with time: the 900 in store come in year 14 to 16 instead of 10 to 12. This is the player the mission is written for.

**Ignores the turn.** No grove, no dried fish, no bought grain, one granary for 600 people. The town is never lost and never in debt for long, it stands at about 800 people and lives from hand to mouth: seed 1 ended thirteen years with
nothing in store. Set back, not beaten, as the ladder asks. But the reason is the whole way of building and not the two dry years themselves.

**What this says about the turn: it is too soft today.** In no style did the pair of thin years cost more than a few people. The jetties do not care about the river, a grove bears from its first day, and with today's
rules nobody halves the neighbour's grain. So these runs prove that the mission is safe and winnable, and they do **not** prove that its turn is felt. That has to be looked at again when the rules of `core-needs.md` 1, 2, 5 and 6 stand; if it is still soft then, the first number
to touch is the jetties' 57 fish a year, or how many jetties the bank carries.


## 2. What was changed because of the runs

| Seen | Changed |
|---|---|
| Towns that stood still at the founding families on many maps: the plain's edge was closed by a rim of rock at the bend | the pinch leaves 30 % of the plain, not 20 |
| End streets empty for good, though carriers passed | a bend that keeps the plain's edge within 4 columns; wells one per 32 people; the finding stands in `core-needs.md`, 11 |
| The first rings went into bought grain | the caravan waits for 600 residents and the third year |
| Four years at 300 to 450 people with an empty purse | a purse of 1,600, two more steps, pots and baskets for sale |
| Purse at zero from year 5 on, because every caravan was bought empty; towns stuck at 800 people | a load of 90 in place of 250 |
| A hall or a reed camp that fell in and was not raised, then debt to the limit | debt limit -300 in place of -800; the settler keeps 100 rings and builds the mender's yard from 170 people; a step of the guide names it |
| Towns that reached 1,000 to 1,100 and never more | trial goals of 900 (reasons.md, 1 and 9) |

## 3. Pictures

Taken with `pnpm draft shot` from the final data, looked at one by one, no page error in any. The files are in `assets/built/drafts/m05_thin_water/`, which is not kept in the repository.
The grown town is the settler's seed 5 at the end of year 11, saved with `settle --save`.

| Picture | What it shows |
|---|---|
| New town, 1280x800, letter open | The letter of the Council stands whole on its sheet, nothing cut, the three goals 900 / 60 / 900 beneath it. Behind it dry straw-coloured steps and the founding flag at the south edge. Only the small overview shows the river and the green strip. The sheet covers the lower half of the guide's first line behind it |
| New town, 1280x800, letter closed | Dry ground with a few bushes, the flag at the lower left, the first step of the guide: a road to the green plain. **No water in sight** |
| New town, 402x874, letter open | The letter fills the lower three fifths, whole, the button below it. The bar above shows the first goal and "0 / 3" |
| New town, 402x874, letter closed | Ground and bushes only, no overview, no river, no flag |
| Grown town, 1280x800 | 950 people, 922 in store, two goals ticked, the third open: no painted house on that day (it comes half a year later). Dense brick and courtyard houses with roof ladders and awnings, rows of pink garden beds, the white steward's hall with a green band, a granary with round towers, kiln and weaver, carriers in the streets, a caravan waiting. Warnings on screen: 22 empty lots without water, 6 houses about to drop a tier for want of clean water. The overview shows the town as a block of streets against the plain, the belt of green along the river |
| Grown town, 402x874 | The same street, readable at that size; bars and buttons do not overlap the notices; five messages in the bell |

**What the pictures say:**

- The camera of a new town looks at the entry road at the south edge, away from the plain. On a phone the player's first sight of a mission about a river is sand. It is the same rule for all missions; proposed in `handoff.md`.
- The letter speaks of garden residences, the trial's list says painted houses. The letter is written for the real goals; the difference goes with the trial goals.
- "22 empty lots without water" is the settler's limit of section 2 on the screen, and the game says it plainly and names the remedy. A person would not have drawn those lots.

