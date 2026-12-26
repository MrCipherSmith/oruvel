# Mission 2, round 2: how hard is it, and why do towns fall into debt?

Date: 26 December 2026. Base: `main` with the test-only fast mode of this branch
(D_fast_mode_for_tests). Mission "Clay and Reed", map `soku_bend`, seed 1 unless a line says otherwise.
The owner says: the second mission is really hard, I just cannot win, I am in debt all
the time. The scripted settler wins 39 of 40 towns. It plans from the rules, so it does not answer this question, and
none of its numbers is used here.

**Checked** means: seen on the screen, or replayed from the recorded commands with the same final hash.
**Supposed** is marked as such. No rule and no data of the game were changed; what was tried was tried in a copy.

## 1. The verdict

1. For a person who follows the screen the mission is too hard in its first three years, and the difficulty is of the
   wrong kind: it is one purchase made too early and not a chain of decisions.
2. Of five towns one won (year 6), one was lost (year 5), and three reached year 8 without the crown. A town the owner
   sent had been below zero for 35 months, 28 of them at the limit, and the screen names no way out of it.
3. The cause is the Steward's Hall. The guide asks for it, on credit, when a town of 30 to 40 people can gather 7 to
   12 rings a month, and it takes the 300 rings of credit that the goods yard would have needed.
4. The money of the early years is not tax. It is baskets: 200 rings for the first 20 in the yard and 8 rings
   each from Naveth. The screen names the 200 rings among the Council's deeds, but not until it is the next deed, and nowhere
   as the way out of debt.
5. From year 4 on every town that still lives has more rings than it can use. Then the hard goal is the 150
   people in courtyard houses: three of the four towns that lived had none, one had 42.

## 2. How it was played

Five characters, one town each, through the interface in a browser, deciding from what the screen said:

- **a, eager**: builds all that is offered, workshops early, then lives with the debt;
- **b, careful**: follows the guide step by step;
- **c, new**: reads little, waits a lot;
- **d, beauty and homes**: gardens, healer, second stall; looks at the purse late;
- **e, understood**: baskets first, hall late, plays for the crown.

What limits these towns as evidence:

- One player played all five and had read planning documents before the first. Knowledge of the map carried over from
  town to town. A real first-time player does worse, not better.
- From town b on, plots were chosen with a printed table of the terrain steps, which the screen also shows as outlines.
- The first try of town e was thrown away: an own mistake with the order of hands left the fields unsown in year 1.
- The last 12 months of town e (from year 5, month 3) were given as the same commands without a picture, with the facts the
  house panels show.
- The commands of town c were rebuilt from the session log. Its purse and its residents agree with the diary written
  while playing; its hash cannot be compared. The other four replay to the recorded hash with no command refused.

| Town | End | Residents | In courtyard houses | Purse | Lowest | Months below 0 |
|---|---|---|---|---|---|---|
| a, eager | year 8, not won | 249 | 0 | 1,312 | -300 | 33 of 67 |
| b, careful | year 8, not won | 376 | 0 | 2,198 | -303 | 14 of 67 |
| c, new | **lost**, year 5 month 10 | 0 | 0 | -304 | -340 | 32 of 46 |
| d, beauty | year 8, not won | 428 | 42 | 2,557 | -670 | 23 of 67 |
| e, understood | **won**, year 6 month 4 | 663 | 182 | 2,445 | -174 | 3 of 51 |

Where the rings of the whole town came from and went:

| Town | Tax | Deeds | Naveth's orders | Wages | Building |
|---|---|---|---|---|---|
| a | 1,789 | 700 | 2,400 | 2,224 | 2,038 |
| b | 4,259 | 900 | 3,788 | 3,500 | 3,769 |
| c | 108 | 150 | 0 | 308 | 1,014 |
| d | 3,906 | 900 | 2,520 | 2,811 | 2,758 |
| e | 5,149 | 900 | 3,516 | 3,292 | 4,552 |

**Real time.** The victory came 48,960 ticks after the start: 82 minutes at 1x, 41 at 2x, 20 at 4x, without any pause.
Eight years are 107, 54 and 27 minutes. A person who pauses to build needs more; how much was not measured.

## 3. The first case: a town the owner sent

Read from the save and its annals (checked).

- Purse at the ends of months 4 to 7 of year 1: 397, 97, 30, -37. Then the hall for 300: -337 at the end of month 8, with 59 residents.
- The reckoner's office, 70 rings, came only in year 4, month 5. For 27 months the hall gathered nothing.
- Since year 2, month 4 the purse stands at the limit. There are 128 residents in 16 full huts, no free lot, and lots are not sold on credit.
  Tax is 24 to 25 a month against wages of 28 to 31.
- 24 baskets lie in the weaver's shop. There is no goods yard (80 rings) and it cannot be paid, so the deed for 20 baskets
  (200 rings) and Naveth's order (20 baskets, 160 rings) are out of reach.
- In the order of hands Administration stands above Stores and trade. The two workshop callings are switched off.

The owner asks: I have both the reckoner and the hall, but no tax comes in, how can one earn here at all? The tax does come in,
24 to 25 rings, and the wages take all of it before the purse is seen again. At the limit the purse shows -300
every month, whatever was earned. **A town of huts cannot earn from tax** (section 4.1). It earns from baskets.

Ways out, tried on the save for 20 months (checked):

| What is done | Purse after 1, 5, 10 and 20 months |
|---|---|
| nothing | -300, -300, -300, -300 |
| today's rules, usual order of hands, workshops on | -300, -300, -300, -300: the yard cannot be bought |
| the first yard is lent, nothing else | -355, -300, -300, -300: the yard gets no baskets, because the workshops are off |
| the first yard is lent, workshops on, usual order of hands | -26, -85, -51, 14 |
| the same, tax at 200 % and wages at 6 | 8, 49, 189, 517 |

With today's rules there is one way: tax 200 %, wages 6, three months of saving, the yard, then Stores and trade and
Workshops to the top. It takes about 70 days. No line on the screen points to it.

## 4. Why towns fall into debt

### 4.1 The arithmetic nobody is told (checked in the data and in five towns)

| 100 residents in | Hands | Wages if all work | Tax at 100 % | Left |
|---|---|---|---|---|
| reed shelters | 30 | 24 | 0 | **-24** |
| mud huts | 31 | 24 to 25 | 20 | **-5** |
| brick cottages | 32 | 25 to 26 | 50 | +24 |
| courtyard houses | 33 | 26 | 60 | +34 |

A town of huts loses money every month as soon as four of five hands work. Its tax doubles when baskets and a healer
reach the doors: town b went from 19 to 55 rings a month with 96 to 127 residents, town d from 22 to 51 with 112.
The note in `town-rules.json` says that "a town of huts can pay its way without" workshops. That is not so.

### 4.2 What each building costs a month and when it pays

Wages at the usual step, with a full crew. "Pays back" counts the price against what comes in after wages.

| Buildings | Price | Hands | Wages a month | Brings | Pays back |
|---|---|---|---|---|---|
| reed camp, weaver, yard | 170 | 16 | 13 | 200 rings once for 20 baskets; then up to 12 baskets a month, 96 rings while an order is open | with the 20th basket |
| hall and reckoner, 60 people in huts | 370 | 14 | 11 | 12 tax | never with a full crew, 42 months with the smallest |
| hall and reckoner, 128 people in huts | 370 | 14 | 11 | 25 tax | 26 months |
| hall and reckoner, 128 people in brick cottages | 370 | 14 | 11 | 55 to 65 tax | 7 to 8 months |
| clay pit, kiln | 110 | 12 | 10 | pots at 9.6 rings to Naveth; the way to courtyard houses | not measured alone |
| healer | 35 | 2 | 2 | half of the way to brick cottages | with the first brick street |
| trading court | 70 | 5 | 4 | the other half | with the first brick street |
| mender | 45 | 3 | 2 | nothing visible; without it the granary falls in year 3 or 4 | - |

The smallest crew of hall and reckoner (3 and 1) works ahead of the order of hands. It gathered the whole tax in town a.
In the town the owner sent one reckoner alone missed 10 of 16 houses in many months, and the tax was 9 instead of 25.

### 4.3 The causes by weight

1. **The hall before the baskets.** The guide's step "purse" follows as soon as reed camp, weaver and yard stand, at any size of
   the town, and "the Council lends for both". In town b that was at 30 residents with 9 hands: 41 jobs, -303 rings. The
   town the owner sent, a and b bought it in year 1 and stood at -337, -244 and -303 at once; c bought it in year 2 with 40 residents and slid to -300. Town e refused the
   step until 101 residents and was below zero for 3 months.
2. **The yard is not said to be the way to money, and it is not lent.** The guide says that baskets make brick cottages. It does not name
   the 200 rings or Naveth's 8 rings a basket; the line about the Council's next deed names the 200, after the town has 100 residents. "Keeps materials and the goods of the workshops" is all the yard says of itself.
   In town a more than 24 baskets lay in the workshop for a year while the purse stood at -300.
3. **The order of hands is turned the wrong way, on the game's own advice.** A hall without a reckoner stands idle; the guide
   and the Herald then say to raise Administration. That does not bring a ring (the reckoner is what is missing), and afterwards
   14 hands of 39 go to the hall ahead of yard and weaver. In town a, with a lent yard, this alone decided
   between -300 and 46 rings six months later.
4. **At the limit nothing leads out.** Lots are not on credit, so the town cannot grow; a lent building brings more jobs, not more
   hands.
5. **Nobody mends.** The mender is lent like the hall, but the guide never asks for one. In towns a, b and c the granary fell; in town
   c that meant hunger and the end. This is not debt, but debt makes it deadly.

### 4.4 Life at -300

| | |
|---|---|
| Works | tax and wage steps, the order of hands, sending an order, a first well, granary, stall, watch post, mender, hall and reckoner (lent beyond the limit) |
| Refused | lots, roads, gardens, clay pit, kiln, every second building, and the first yard, court, healer and carriers |
| Wages | paid as far as the purse goes; mood -12 while a month is not paid in full |
| By itself | does not recover: town a stood still for the 12 months it was left alone, the town the owner sent for 28 months and for 20 more when run on |

An oddity: below -300 no wages are paid and none are owed, and the card says "no disaster". Town d bought hall and reckoner at the limit,
stood at -670, and cleared 22 rings a month. At -300 the same town would have stood still. Deeper debt is the better place.

### 4.5 Does the player learn in time?

- The estimate on the page of the treasury is honest: over all months of five towns its median error is 0 rings. Larger misses, up to 57,
  come from houses that fall or rise that very month and from the hands of the sowing.
- But it stands on a page nobody is sent to. The Herald speaks when the purse goes below zero ("the purse is empty") and when a month could
  not be paid. No line says "you lose 6 rings a month" while there are 200 left.
- What it advises below zero is: raise the tax, lower the wages, or switch off what can wait. The third part does harm. In the town the owner sent the two
  workshop callings are switched off, and they are what earns. (Supposed: that the advice was the reason.)
- The preview of a building does say what the debt will be and how far the limit is. It does not say what the crew costs: 10 more hands are 8 rings a month.
- Misleading words: with no reckoner at all the page says that the reckoner does not reach 13 of 13 houses, and the Herald
  advises a *second* office. In town c the guide stood on "one house without water" for over a year and hid the step of the reckoner.

### 4.6 The guide's order is not affordable

800 rings pay the hamlet (about 420 with 12 lots) and the three basket buildings (170). Hall and reckoner cost 370 more. They are
affordable only with the deed for 20 baskets and one order in the purse, and those come 8 to 12 months later.

### 4.7 The hardest goal

- 600 residents: towns b and d came to 446 and 428; food was the limit in b (its fields fed about half), water and hands in d.
- Two knots of the Hearth: town e had both in year 5, lost one, and tied it again on the day it won.
- **150 in courtyard houses is the hard one.** It needs beauty, carried water, baskets, pots, food and healing in one street. Naveth's order
  takes the same baskets and pots, and "all" sends what the homes were waiting for. In town e no house rose until its order was sent
  and gardens stood beside the houses, in year 5.

## 5. The diaries

Every row is the first day of a month. The columns from "Tax" to the end are the sums since the row before. The sums
of each town agree with its purse to the ring.

### a, eager

Spent 724 of 800 rings on the first day, with a kiln and a clay pit nobody could staff. Hall on credit in year 1 month 10; raised Administration
because the game said so. Reckoner two months later. Then two years of -240 to -300. Tax at 200 % brought 20 rings a month and
the yard in year 3; 200 rings came within a month. One order a year fed the town from then on. In year 6 the tax was 0
for eight months: first the hall had no hands, then the only reckoner's office collapsed; the game's line spoke of houses out of reach.

| Year.month | Purse | Residents (in brick or better, in courtyard houses) | Hands at work | Tax / wages of the month before | Tax | Deeds | Orders | Wages | Building, repairs, grain |
|---|---|---|---|---|---|---|---|---|---|
| 1.6 | 31 | 39 (0) | 11 of 37 | 0 / 8 | 0 | 0 | 0 | 15 | 754 |
| 2.1 | -262 | 76 (0) | 23 of 39 | 0 / 18 | 0 | 150 | 0 | 68 | 375 |
| 2.6 | -251 | 120 (0) | 37 of 53 | 24 / 29 | 65 | 150 | 0 | 134 | 70 |
| 3.1 | -278 | 128 (0) | 39 of 43 | 25 / 31 | 125 | 0 | 0 | 152 | 0 |
| 3.6 | -300 | 128 (0) | 37 of 53 | 25 / 29 | 125 | 0 | 0 | 147 | 0 |
| 4.1 | -80 | 128 (0) | 39 of 43 | 51 / 31 | 253 | 200 | 0 | 153 | 80 |
| 4.6 | -9 | 128 (0) | 39 of 64 | 25 / 31 | 125 | 0 | 288 | 151 | 191 |
| 5.1 | -109 | 128 (0) | 39 of 53 | 25 / 31 | 125 | 0 | 0 | 155 | 70 |
| 5.6 | 151 | 128 (0) | 39 of 63 | 25 / 31 | 125 | 0 | 288 | 153 | 0 |
| 6.1 | 480 | 148 (0) | 45 of 53 | 25 / 36 | 125 | 0 | 448 | 162 | 82 |
| 6.6 | 371 | 176 (65) | 54 of 75 | 0 / 43 | 50 | 200 | 0 | 182 | 177 |
| 7.1 | 507 | 226 (99) | 62 of 72 | 0 / 50 | 0 | 0 | 608 | 258 | 214 |
| 7.6 | 455 | 243 (121) | 73 of 73 | 73 / 58 | 330 | 0 | 0 | 242 | 140 |
| 8.1 | 1312 | 249 (96) | 53 of 53 | 58 / 42 | 341 | 0 | 768 | 252 | 0 |

### b, careful

Did what the guide said, in its order. The yard had no road for two months (own mistake; the guide said it when looked at).
Hall and reckoner at 30 residents. In year 2 every month was a small loss. Moving the workshops up in the order of hands sold the first 12
baskets and ended the debt within three months. Brick cottages tripled the tax. From year 6 hunger, not money, held the town down.

| Year.month | Purse | Residents (in brick or better, in courtyard houses) | Hands at work | Tax / wages of the month before | Tax | Deeds | Orders | Wages | Building, repairs, grain |
|---|---|---|---|---|---|---|---|---|---|
| 1.6 | 221 | 30 (0) | 9 of 23 | 0 / 7 | 0 | 0 | 0 | 14 | 565 |
| 2.1 | -156 | 43 (0) | 13 of 41 | 7 / 10 | 7 | 150 | 0 | 38 | 496 |
| 2.6 | -267 | 89 (0) | 27 of 53 | 16 / 21 | 55 | 0 | 0 | 87 | 79 |
| 3.1 | -194 | 96 (0) | 29 of 43 | 19 / 23 | 88 | 0 | 96 | 111 | 0 |
| 3.6 | 63 | 106 (8) | 32 of 58 | 19 / 25 | 95 | 350 | 160 | 119 | 229 |
| 4.1 | 112 | 127 (111) | 40 of 64 | 55 / 32 | 169 | 200 | 320 | 141 | 499 |
| 4.6 | 67 | 209 (154) | 65 of 100 | 66 / 52 | 328 | 200 | 0 | 220 | 353 |
| 5.1 | 34 | 221 (66) | 68 of 83 | 55 / 54 | 303 | 0 | 96 | 282 | 150 |
| 5.6 | 317 | 298 (165) | 93 of 104 | 103 / 74 | 457 | 0 | 192 | 336 | 30 |
| 6.1 | 684 | 321 (209) | 83 of 98 | 118 / 66 | 560 | 0 | 921 | 361 | 753 |
| 6.6 | 805 | 380 (187) | 119 of 141 | 127 / 95 | 601 | 0 | 0 | 420 | 60 |
| 7.1 | 1169 | 365 (143) | 98 of 105 | 91 / 78 | 541 | 0 | 851 | 433 | 595 |
| 7.6 | 1085 | 446 (209) | 140 of 161 | 149 / 112 | 628 | 0 | 0 | 472 | 240 |
| 8.1 | 2198 | 376 (154) | 115 of 115 | 81 / 92 | 427 | 0 | 1152 | 466 | 0 |

### c, new

Six lots and long waits. Bought the hall with 40 residents and no reckoner for nine months. No basket was ever sold. The granary fell, people left, it was
rebuilt on a loan, more fell, and in year 5 the town was empty. The mender was on offer all the time, and this player did not know it mattered.

| Year.month | Purse | Residents (in brick or better, in courtyard houses) | Hands at work | Tax / wages of the month before | Tax | Deeds | Orders | Wages | Building, repairs, grain |
|---|---|---|---|---|---|---|---|---|---|
| 1.6 | 466 | 15 (0) | 4 of 12 | 0 / 3 | 0 | 0 | 0 | 3 | 331 |
| 2.1 | 297 | 25 (0) | 7 of 21 | 0 / 5 | 0 | 0 | 0 | 23 | 146 |
| 2.6 | 323 | 40 (0) | 12 of 31 | 0 / 9 | 0 | 150 | 0 | 41 | 83 |
| 3.1 | -114 | 59 (0) | 18 of 37 | 0 / 14 | 0 | 0 | 0 | 53 | 384 |
| 3.6 | -188 | 69 (0) | 21 of 35 | 0 / 16 | 0 | 0 | 0 | 74 | 0 |
| 4.1 | -290 | 69 (0) | 17 of 35 | 12 / 16 | 48 | 0 | 0 | 80 | 70 |
| 4.6 | -340 | 35 (0) | 10 of 45 | 0 / 8 | 24 | 0 | 0 | 34 | 40 |
| 5.1 | -313 | 55 (0) | 16 of 43 | 8 / 12 | 27 | 0 | 0 | 0 | 0 |
| 5.6 | -304 | 10 (0) | 4 of 43 | 0 / 3 | 9 | 0 | 0 | 0 | 0 |
| 5.10 | -304 | 2 (0) | 0 of 32 | 0 / 0 | 0 | 0 | 0 | 0 | 0 |

### d, beauty and homes

Grew to 112 residents fast and had no tax for two years. Took the hall at the very limit: -600, then -670. Gardens made the houses rise as soon as
baskets came: tax from 22 to 51 with the same people. The only town besides e with courtyard houses.

| Year.month | Purse | Residents (in brick or better, in courtyard houses) | Hands at work | Tax / wages of the month before | Tax | Deeds | Orders | Wages | Building, repairs, grain |
|---|---|---|---|---|---|---|---|---|---|
| 1.6 | 95 | 39 (0) | 11 of 25 | 0 / 8 | 0 | 0 | 0 | 15 | 690 |
| 2.1 | -38 | 70 (0) | 21 of 33 | 0 / 16 | 0 | 150 | 0 | 71 | 212 |
| 2.6 | -45 | 112 (0) | 34 of 43 | 0 / 27 | 0 | 150 | 0 | 125 | 32 |
| 3.1 | -260 | 112 (0) | 34 of 39 | 0 / 27 | 0 | 0 | 0 | 135 | 80 |
| 3.6 | -670 | 112 (0) | 34 of 63 | 0 / 27 | 0 | 0 | 0 | 40 | 370 |
| 4.1 | -263 | 112 (96) | 35 of 53 | 51 / 28 | 139 | 200 | 96 | 28 | 0 |
| 4.6 | -8 | 131 (72) | 40 of 63 | 22 / 32 | 194 | 200 | 128 | 155 | 112 |
| 5.1 | 295 | 179 (154) | 53 of 64 | 77 / 42 | 356 | 200 | 352 | 198 | 407 |
| 5.6 | 252 | 240 (154) | 75 of 96 | 83 / 60 | 397 | 0 | 0 | 267 | 173 |
| 6.1 | 393 | 264 (181) | 74 of 74 | 69 / 59 | 381 | 0 | 480 | 302 | 418 |
| 6.6 | 491 | 342 (182, 39) | 102 of 102 | 78 / 81 | 436 | 0 | 0 | 338 | 0 |
| 7.1 | 1062 | 385 (204, 75) | 78 of 78 | 127 / 62 | 561 | 0 | 640 | 366 | 264 |
| 7.6 | 1431 | 422 (216, 84) | 110 of 110 | 138 / 88 | 731 | 0 | 0 | 362 | 0 |
| 8.1 | 2557 | 428 (207, 42) | 93 of 93 | 148 / 74 | 711 | 0 | 824 | 409 | 0 |

### e, understood

Fields, reed camp, weaver and yard on the first day, 147 rings left. Did not take the hall although the guide asked for five months. Hall and reckoner at 101
residents, then 400 rings of deeds two months later. Out of debt for good in year 2, month 7.

| Year.month | Purse | Residents (in brick or better, in courtyard houses) | Hands at work | Tax / wages of the month before | Tax | Deeds | Orders | Wages | Building, repairs, grain |
|---|---|---|---|---|---|---|---|---|---|
| 1.6 | 87 | 39 (0) | 11 of 34 | 0 / 8 | 0 | 0 | 0 | 15 | 698 |
| 2.1 | 115 | 60 (0) | 18 of 29 | 0 / 14 | 0 | 150 | 0 | 63 | 59 |
| 2.6 | 26 | 103 (56) | 32 of 58 | 19 / 25 | 38 | 350 | 96 | 110 | 463 |
| 3.1 | 129 | 161 (143) | 51 of 71 | 73 / 40 | 291 | 200 | 416 | 165 | 639 |
| 3.6 | 53 | 233 (154) | 72 of 108 | 77 / 57 | 381 | 200 | 192 | 255 | 594 |
| 4.1 | -16 | 279 (137) | 76 of 83 | 70 / 60 | 367 | 0 | 211 | 311 | 336 |
| 4.6 | 399 | 363 (198) | 114 of 115 | 112 / 91 | 498 | 0 | 461 | 374 | 170 |
| 5.1 | 149 | 478 (209) | 99 of 99 | 152 / 79 | 654 | 0 | 128 | 433 | 599 |
| 5.6 | 880 | 542 (187, 66) | 149 of 149 | 156 / 119 | 752 | 0 | 896 | 465 | 452 |
| 6.1 | 1800 | 610 (434, 78) | 139 of 139 | 238 / 113 | 1032 | 0 | 1116 | 645 | 583 |
| 6.5 | 2445 | 663 (551, 182) | 177 of 177 | 279 / 141 | 1136 | 0 | 0 | 456 | 35 |

## 6. Proposals

Six, by value. "Tried" was tried in a copy of the packages, not in this branch.

| | What | Where | a | b | c | d | e | Risk | How to measure |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **The hall after the first baskets.** The guide's step "purse" opens when the deed for 20 baskets is paid or 100 people live here. Until then: more homes, 20 baskets into the yard, Naveth's order, healer | `apps/game/src/guide/townSteps.ts`; `noHallFromResidents` 60 to 100 in `herald/tunables.ts` | out of debt about a year sooner | 9 months below 0 instead of 14 (hall moved to 96 residents, other commands kept) | no debt in the first years | no hall for two years was its own choice | as it played | a player may forget the hall; the Herald still says it at 100 | tried: below |
| 2 | **The first goods yard is lent** like hall and reckoner | `lentWhenNone` in `town-rules.json` | +330 rings at the start of year 3 | - | only with hands for it | - | - | 80 rings deeper debt; useless with Administration on top, so not without 4 | tried: below |
| 3 | **Ten people in huts pay 3 rings**, not 2 | `tax.perTenResidents` in `town-rules.json` | -6 a month becomes +7 | +79 rings at the start of year 3 | small | small | - | less push towards brick (5 rings), still two thirds more | tried: below |
| 4 | **Words that send to the right place.** Without a reckoner: "the reckoner's office is missing", never "raise Administration" nor "a second office". The guide's step of the baskets names the 200 rings and Naveth's price | `guide/idleHall.ts`, `herald/townCards.ts`, page of the treasury, texts | keeps 14 hands out of the hall | the same | the same | - | - | none seen | nobody raises Administration before a reckoner stands |
| 5 | **A word before the debt.** The preview of a building adds what the crew costs a month. The Herald says once "the town loses 6 rings a month, that lasts 9 months". At the limit it names the nearest money: goods in a workshop without a yard, a deed close by | preview line, a new `own.deficit` card, `herald.fundsDebt.advice.town` ("switch off what can wait" must not mean the workshops), `own.unpaid` | warned at 56 rings | warned at 125 | warned at 305 | warned at 95 | - | one more card; only when two months in a row lose | share of towns that reach -300 |
| 6 | **Baskets for the homes first.** The answer "all" keeps a month's need of the houses back, and the guide names the mender and what a courtyard house needs | order rule and its card; a guide step | - | courtyard houses at all | mender | more of them | about a year sooner (supposed) | orders bring less | first courtyard house by year 4 |

### 6.1 Before and after

**The same decisions, other rules** (checked). Town a up to year 3 month 5: the hall in year 1 month 10, the yard as soon as the purse
allows, orders sent, Administration not raised except in the first row. Seed 1; in brackets the range of seeds 1 to 6.

| | Lowest | Start of year 3 | Year 3, month 5 |
|---|---|---|---|
| today, as played | -300 | -278 (-280 to -277) | -300 (-300 to -298) |
| today, reckoner at once, Administration not raised; the yard is refused (4) | -332 | -253 (seed 1) | -277 (seed 1) |
| hall early, yard lent (2, 4) | -394 | 51 (49 to 346) | 303 (301 to 598) |
| hall early, yard lent, huts pay 3 (2, 3, 4) | -385 | 169 (168 to 419) | 499 (498 to 749) |
| hall after 100 residents, **today's rules** (1, 4) | -193 | -13 (-13 to 283) | 251 (251 to 579) |
| hall after 100 residents, yard lent, huts pay 3 (1 to 4) | -148 | 86 (86 to 382) | 402 (402 to 730) |

**Played on** in the same character:

| | Before | After |
|---|---|---|
| a, year 4 month 5 (2, 3, 4) | 3 rings, 126 residents, no brick cottage | 1,261 rings, 203 residents, 154 of them in brick cottages |
| c, start of year 4 (1, today's rules: homes and baskets, no hall) | -290 rings, 69 residents | 545 rings, 136 residents |
| c, year 5 month 8 (the same town) | 10 residents, soon lost | 580 rings, 48 residents: stall and mender were neglected and it goes hungry |

The careless player gets out of debt and still loses people. That is proposal 6 (the mender) and not money. Neither town was
played to a victory with the new rules.

### 6.2 Judged and not proposed

- **Smallest crews for reed camp, weaver and yard ahead of the order of hands.** Tried. In the town the owner sent, with 2 and 3, the debt is gone on day 67 and the
  purse at 680 to 824 (two variants) after 20 months. In town c, with 21 hands, it took them from granary and stall: the town emptied with 506 rings in the purse and grain in the store. If it is
  wanted, only after food and only in a town of 100 or more.
- **A few lots on credit.** Ten more people in huts bring 2 rings and cost 2 to 3. More huts deepen the debt; and at -300 credit is used up.
- **Cheaper wages at the start.** Wages at 6 from year 2 in town a: -214 instead of -284 after a year. It slows the fall and leaves the town where it is. The step is there for the player already.
- **Hall and reckoner as one purchase.** Helps against the months without a reckoner (9 in town c, 27 in the town the owner sent). It does not help
  against buying both too early. Proposals 1 and 4 cover it; a good second step.
- **A larger start.** 200 rings more move the limit by the 30 months a town of huts takes to lose them, and town a spent 724 on the first day.
- **Difficulty presets** (M2-14). Worth having later. A "gentle" one would be huts at 3 or 4 rings and a limit of -500. A preset does not
  mend an order of steps that leads into debt.

A caravan that buys surplus baskets and pots is being built elsewhere and was not measured. The 24 to 48 baskets that lay idle in towns a and c would be
worth 190 to 380 rings at Naveth's price. If it buys out of a goods yard, a town at the limit cannot use it without proposal 2.

### 6.3 The target

"An attentive first-time player wins without debt at the third try of a month; a careless one can recover."
Proposals 1 and 4 change no rule and bring the first half close: the debt of town a shrinks to 10 months and -193. With 2 and 3 a town that made the
old mistake recovers by itself. Whether such a player then *wins* hangs on the courtyard houses and stays open.

## 7. The fast mode these towns were played with

`debug=1&fast=<n>` and `runUntil`, decision D_fast_mode_for_tests. The page lives n times as fast between two pictures; the rules, the
save and the hashes do not know it. Software renderer, 1280x800, four cores shared with other work (load 10 to 15), town at 4x. The number is how many times faster than 1x the town
ran; two or three runs.

| | 100 residents | 500 residents | Press on pause until the town stands |
|---|---|---|---|
| ordinary 4x | 4.1 | 2.9 | 0.4 to 1.1 s |
| `fast=8` | 23 to 27 | 16 | |
| **`fast=16`** | 32 to 45 | 27 to 32 | 0.5 to 1.4 s |
| `fast=32` | 35 to 55 | 19 to 23 | 0.7 to 1.3 s |
| `fast=64` | 28 to 36 | 22 | |
| **`fast=64&draw=0`** | 83 to 122 | 32 | 0.7 to 1.0 s |

`fast=16` is the choice while somebody looks: above it the picture costs more than the speed gives, and a large town gets slower. `fast=64&draw=0` is for waiting only.
The five towns were played at 32, before the measurement was complete. No error of the page and no hash failure in any run.

## 8. What was not checked

- A real first-time player. The five characters are played, not lived.
- Victory under the new rules, and b, d and e with proposals 1, 5 and 6. Proposals 4 to 6 are words and screens; nobody has read them.
- More than one seed for whole towns; the seeds 1 to 6 are for the start of town a only.
- The scripted settler with proposals 2 and 3; mission 1 does not read `town-rules.json`.
- Phones, and how long a person pauses.

## 9. After: the same towns with `D_mission_2_way_out`

26 December 2026, on `feat/mission-2-way-out`, with proposals 1, 2, 4, 5 and 6 and without 3. A script plays: it
reads what the game shows (the guide's line and page, the Herald's advice, the nearest rings, the plate of the hands) and does that, on
any free ground, one thing a day. It starts from the first commands of towns a, b and c and then has no plan of its own. "Follows the screen"
keeps rings back for repairs; "spends all it has" does not; "hall in year 1" buys the hall at 30 residents against the advice, as people did.
60 months, year 2 to the start of year 7. The second number is residents.

| Start and player | Seed | Lowest purse | Months below 0 of 60 | Months at the limit | Start of year 3 | Start of year 5 | Start of year 7 |
|---|---|---|---|---|---|---|---|
| a, follows the screen | 1 | -139 | 4 | 0 | 102 rings, 131 | 760 rings, 134 | 1747 rings, 146 |
| a, follows the screen | 2 | -67 | 2 | 0 | 212 rings, 128 | 1249 rings, 149 | 2664 rings, 143 |
| a, follows the screen | 3 | -84 | 3 | 0 | 27 rings, 143 | 1124 rings, 161 | 1176 rings, 128 |
| a, follows the screen | 4 | -74 | 3 | 0 | 89 rings, 125 | 651 rings, 137 | 476 rings, 128 |
| a, follows the screen | 5 | -91 | 4 | 0 | 41 rings, 131 | 1657 rings, 161 | 3882 rings, 146 |
| a, follows the screen | 6 | -67 | 1 | 0 | 34 rings, 140 | 604 rings, 128 | 524 rings, 128 |
| b, follows the screen | 1 | -130 | 9 | 0 | 0 rings, 125 | 483 rings, 237 | 1133 rings, 255 |
| b, follows the screen | 2 | -99 | 5 | 0 | 41 rings, 145 | 373 rings, 310 | 578 rings, 502 |
| b, follows the screen | 3 | -103 | 4 | 0 | 26 rings, 173 | 100 rings, 341 | 1662 rings, 438 |
| b, follows the screen | 4 | -97 | 4 | 0 | 35 rings, 148 | 1345 rings, 269 | 3452 rings, 266 |
| b, follows the screen | 5 | -105 | 1 | 0 | 16 rings, 165 | 633 rings, 379 | 2130 rings, 493 |
| b, follows the screen | 6 | -130 | 6 | 0 | 90 rings, 142 | 87 rings, 161 | 258 rings, 238 |
| b, spends all it has | 1 | -235 | 6 | 0 | 46 rings, 156 | 5 rings, 141 | 370 rings, 212 |
| b, spends all it has | 2 | -204 | 7 | 0 | 84 rings, 135 | 51 rings, 155 | 18 rings, 169 |
| b, spends all it has | 3 | -202 | 3 | 0 | 26 rings, 157 | 1159 rings, 150 | 883 rings, 208 |
| b, spends all it has | 4 | -167 | 7 | 0 | 123 rings, 149 | 24 rings, 138 | 617 rings, 284 |
| b, spends all it has | 5 | -175 | 8 | 0 | 15 rings, 159 | 123 rings, 316 | 120 rings, 447 |
| b, spends all it has | 6 | -235 | 9 | 0 | 189 rings, 170 | 85 rings, 185 | 96 rings, 233 |
| c, follows the screen | 1 | -7 | 0 | 0 | 627 rings, 155 | 1998 rings, 167 | 3512 rings, 161 |
| c, follows the screen | 2 | -12 | 0 | 0 | 528 rings, 147 | 1790 rings, 165 | 3299 rings, 167 |
| c, follows the screen | 3 | -5 | 0 | 0 | 485 rings, 148 | 1672 rings, 120 | 2884 rings, 193 |
| c, follows the screen | 4 | -12 | 0 | 0 | 582 rings, 158 | 1796 rings, 165 | 3736 rings, 161 |
| c, follows the screen | 5 | -7 | 0 | 0 | 507 rings, 163 | 2191 rings, 169 | 4107 rings, 139 |
| c, follows the screen | 6 | -5 | 0 | 0 | 252 rings, 121 | 1652 rings, 182 | 3174 rings, 179 |
| a, hall in year 1 at 30 residents | 1 | -194 | 17 | 0 | -99 rings, 95 | 387 rings, 142 | 227 rings, 136 |
| a, hall in year 1 at 30 residents | 2 | -184 | 9 | 0 | 10 rings, 127 | 1498 rings, 163 | 3100 rings, 172 |
| a, hall in year 1 at 30 residents | 3 | -179 | 13 | 0 | -154 rings, 137 | 706 rings, 158 | 562 rings, 128 |
| a, hall in year 1 at 30 residents | 4 | -194 | 14 | 0 | 69 rings, 114 | 1094 rings, 161 | 2617 rings, 134 |
| a, hall in year 1 at 30 residents | 5 | -172 | 12 | 0 | -13 rings, 107 | 1589 rings, 161 | 3195 rings, 137 |
| a, hall in year 1 at 30 residents | 6 | -179 | 8 | 0 | 115 rings, 112 | 516 rings, 149 | 827 rings, 131 |
| b, hall in year 1 at 30 residents | 1 | -296 | 55 | 1 | -227 rings, 77 | -218 rings, 71 | -265 rings, 71 |
| b, hall in year 1 at 30 residents | 2 | -192 | 43 | 0 | -6 rings, 69 | -152 rings, 80 | 20 rings, 121 |
| b, hall in year 1 at 30 residents | 3 | -199 | 18 | 0 | -93 rings, 80 | 23 rings, 155 | 138 rings, 162 |
| b, hall in year 1 at 30 residents | 4 | -300 | 56 | 22 | -148 rings, 61 | -273 rings, 52 | -300 rings, 26 |
| b, hall in year 1 at 30 residents | 5 | -234 | 23 | 0 | 75 rings, 61 | 27 rings, 91 | 401 rings, 160 |
| b, hall in year 1 at 30 residents | 6 | -300 | 55 | 7 | -256 rings, 68 | -281 rings, 77 | -300 rings, 41 |

Before (section 5): a had 33 of its 67 months below 0 and came to -300, b 14 of 67 and -303, c came to -340 and was lost in year 5.

- **Whoever follows the screen is never at the limit**: 0 of 18 runs, and 0 of 6 that spend all they have. Before, all three towns were, each played once.
- **A careless player can come back**: 12 of 12 towns live, 9 are out of debt by year 7. Three of start b are not (seeds 1, 4 and 6): they
  spent 1, 22 and 7 months at the limit, and seed 4 has 26 people left. Why these three and not the other three was not looked into.
- **It stays a task.** Money is no longer what stops a careful town; people are. No scripted run tied the knots or reached 600: town b, seed 5, played on
  to year 13, had 6,340 rings, 510 residents and no victory; town c, seed 1, 6,361 rings and 122 residents. The scripted settler, who knows the plan, wins as before.

**Seeds nobody had looked at.** The rules of the advice and the script were changed several times while the runs above were watched: an earlier
script lost one careless town, another borrowed for stalls until towns stood at the limit. So the finished state was run once more, on seeds 7 to 12:

| Start and player | Lowest purse | Months below 0, seeds 7 to 12 | Months at the limit | Purse at the start of year 7 |
|---|---|---|---|---|
| a, follows the screen | -149 to -73 | 2, 1, 5, 8, 4, 3 | 0, 0, 0, 0, 0, 0 | 2906, 848, 1094, 791, 1413, 2779 |
| b, follows the screen | -249 to -99 | 3, 9, 15, 6, 2, 2 | 0, 0, 0, 0, 0, 0 | 1421, 1166, 1352, 37, 1699, 969 |
| c, follows the screen | -19 to -5 | 0, 0, 0, 1, 0, 0 | 0, 0, 0, 0, 0, 0 | 3833, 3637, 3812, 3299, 3402, 3949 |
| a, hall in year 1 | -194 to -172 | 8, 30, 8, 16, 16, 8 | 0, 0, 0, 0, 0, 0 | 321, -104, 1684, 931, 1314, 83 |
| b, hall in year 1 | -269 to -171 | 25, 19, 25, 28, 20, 55 | 0, 0, 0, 0, 0, 0 | 383, 968, 278, 322, 190, -97 |

The same picture: nobody who follows the screen comes to the limit (0 of 18), though one b goes down to -249 and stays below 0 for 15 months. All 12 careless
towns live, and 10 are out of debt.

### 9.1 Towns in progress

The towns as they stood, without a new game; from there the script follows the screen.

| Town | Stood at | After | Below 0 | At the limit |
|---|---|---|---|---|
| the town the owner sent | year 5 month 2, -300, 128 residents, no yard | year 6: 55 rings, 128 residents; year 8: 24 rings, 181 residents; year 10: 398 rings, 282 residents | 7 of 50 months | 1 |
| a | year 3, -278, 128 residents, no yard | year 4: -60 rings, 138 residents; year 5: 205 rings, 155 residents; year 7: 385 rings, 164 residents | 13 of 50 | 1 |
| c | year 3, 59 residents, hall without a reckoner | year 4: -288 rings, 69 residents; year 5: -7 rings, 72 residents; year 7: 1060 rings, 158 residents | 21 of 50 | 7 |
| c | year 4, -290, 69 residents, no granary, hungry | lost in year 5 | 50 of 50 | 50 |

The first month of each stands at the loan for the yard (up to -380). The last town is not saved by these changes: its grain lies on the fields, the
granary is lent and built on the first day, and with 21 hands it fills too late. It starves; it is not the purse that ends it.

### 9.2 Huts at 3 rings, and the other prices

Laid over the same runs. "The parallel prices": baskets 7, pots 8, surplus barley 3 at Naveth's caravan, and the script sells what is spare.

| Rules | Player of start b | Lowest purse | Months below 0, seeds 1 to 6 | Months at the limit | Purse at the start of year 7 |
|---|---|---|---|---|---|
| as built | follows the screen | -130 to -97 | 9, 5, 4, 4, 1, 6 | 0, 0, 0, 0, 0, 0 | 1133, 578, 1662, 3452, 2130, 258 |
| huts pay 3 | follows the screen | -129 to -92 | 2, 1, 5, 1, 2, 6 | 0, 0, 0, 0, 0, 0 | 1307, 1674, 1482, 2245, 1113, 151 |
| the parallel prices, surplus sold | follows the screen | -130 to -97 | 7, 2, 2, 6, 3, 5 | 0, 0, 0, 0, 0, 0 | 62, 1941, 2512, 504, 855, 434 |
| as built | hall in year 1 | -300 to -192 | 55, 43, 18, 56, 23, 55 | 1, 0, 0, 22, 0, 7 | -265, 20, 138, -300, 401, -300 |
| huts pay 3 | hall in year 1 | -300 to -183 | 31, 31, 13, 56, 34, 27 | 0, 0, 0, 7, 0, 0 | 326, 257, 149, -300, 755, 841 |
| the parallel prices, surplus sold | hall in year 1 | -300 to -192 | 55, 54, 18, 18, 35, 55 | 0, 0, 0, 0, 0, 5 | -229, -16, 246, 31, 223, -300 |

Huts at 3 rings do not make a careful town safer (it is safe already), so by the rule set for this work they are not taken. They do help the careless: 5 of
6 instead of 3 of 6 are out of debt by year 7. The prices change little for either within the spread between seeds.

### 9.3 Other measures

- Recorded commands of a, b and c, with the lent yard and without it: no row differs, for they had bought their yard or never asked for one. The rest of the
  work is advice, so a town whose player does not read it plays as before. Against section 5, town a differs from year 6 month 6 on and b from year 4 on; that
  comes with the newer state of the game this branch stands on, not with this work.
- Scripted settler, 20 seeds: 18 won, median day 1,372, latest 1,545, with the lent yard and without it the same to the day.
- Budget: 153 buildings, 237 of at most 240 figures, as before.

### 9.4 What was not checked

- A person. The script never misses a line, never mistakes a word and builds on ground it knows to be free.
- Seeds differ much: a town at 100 rings may be at 2,000 with another seed. Read the rows as a range.
- Victory of a town that only follows the screen: none came by year 13.
