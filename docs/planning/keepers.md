# The Keepers: what a town holds in honour

Design of the next common mechanic: shrines, the yearly Reckoning, feasts, the founding vow. It arrives with
mission 3 and every later mission uses it. The rule is PRD 7.7; section 9 and the marks **[changed]** say where this
document departs from it and why. The owner has taken the design (`D_keepers`; section 11). Deliveries A and B of section 8 are built, with
their numbers measured (2.10, 2.11), and so are C, the page and the messages (2.12), and D, the feast (2.13). Dovar and the
great feast came with mission 4 (`D_dovar_and_great_feasts`). Nehiru and the toll are built for mission 5 (`D_nehiru`). The vow is not built. Every number is a provisional tunable, reckoned by hand from the data of missions 1
and 2 where 2.10, 2.11 and 2.13 do not name it. Text in quotation marks is a proposal.

Mission 3 uses them since `D_mission_3`; the boons were not measured apart in its town yet.

## 1. In plain words

**What you see.** A small house with a tall mast stands at a street corner. On the mast hangs a sign: three waves for
Ummelu of the rising water, a sheaf in a basket for Kesti of the full baskets. A figure in white walks out of it from
door to door. Under the sign hang knotted cords, up to five, and you can count them from the map: that is how close
the town and this Keeper are.

**What happens.** Once a year, on a day everybody knows, each Keeper asks the town three questions, always the same:

1. *Did somebody come to the houses?* A shrine with its two hands sees to that.
2. *Was the offering ready?* A few baskets for Ummelu, some lentils for Kesti.
3. *Was there a feast?* Rings and food, and an evening on which the town walks to the river or to the granary.

Two times yes ties a cord. One yes holds what there is. No yes at all loosens one. From three cords on, the town has
something of it for the whole next year: fuller fields, better fishing, a river that is easier to read.

**What you decide.** Two answers are enough, so there is always one you can leave out. In a year with full stores the
baskets are cheap and the feast is not. In a year when Naveth pays eight rings a basket it may be the other way
round. In a year when every hand is in the fields, you let the feast speak for the empty shrine. And in a lean year you
do nothing beyond the shrine that stands already, lose nothing by it, and do better next year.

**Why it is fun.** The day is known, the three answers stand open all year, and nothing is ever drawn by lot: you
play it like a harvest, not like a lottery. A feast is the one moment when the whole town goes somewhere together, and it
goes to the place that Keeper is about. And the cords on the mast are a thing you tied yourself, year by year.

**What it never does.** No Keeper takes anything the town has: no store, no ring, no house, nobody's life. None sends anything bad
or is angry, and who builds no shrine is not asked. A Keeper with no cords left is silent. In missions 3 and 4 the town is then a little
quieter, and that is all. From mission 5 on, for as long as the silence lasts, a little less grows, or swims into the net, of what that
Keeper is about. One good year ends the silence and everything with it.

## 2. The rule

### 2.1 Arrival and the first question

- Mission data says who has arrived: Ummelu and Kesti in mission 3, Dovar in 4, Nehiru in 5, all four from then on.
  One who has not arrived is on no page, has no building and is in no count.
- A new town starts with 2 cords for each. **Nobody asks before there is a shrine:** a Keeper's first Reckoning is the
  first of its days that comes at least 120 days after the town's first shrine of that Keeper was built. Until then
  the page says so in one line, and the two cords hang untied.
- Once a Keeper has asked, it asks every year, shrine or no shrine. So pulling the shrine down saves nothing.

### 2.2 The three questions

| Question | Yes when | What is counted |
|---|---|---|
| **Tended** | `served x 100 >= 60 x all`, both summed over the Keeper's months | residents in houses the Keeper's walker reached in the last 72 days, read on the first tick of each month |
| **Offered** | the shrines of that Keeper together hold the offering | `max(6, floor(residents x 2 / 100))` units; **the amount is fixed one month before the day** and does not grow after that |
| **Feasted** | a feast of that Keeper reached its place since its last Reckoning | one flag |

An answered offering is taken, exactly the amount. One that is short is **not** taken: 13 of 14 baskets is a no, and
the 13 stay for next year. Three yes or two: +1 cord. One: 0. None: −1. Always within 0 to 5.

### 2.3 The four days

All four fall on the first tick of a month, when the month before is over and written down, so that "the last day of Ebb"
has been lived to its end. No two fall together.

| Keeper | The day | Months looked at | Offering | Feast place |
|---|---|---|---|---|
| Ummelu | end of Ebb | Firstwater to Ebb | reed baskets | nearest road tile on a river bank |
| Kesti | end of Ear | Mudfoot to Ear | lentils | nearest granary |
| Dovar | end of Dust | Sickle to Dust | pottery | nearest trading court |
| Nehiru | first day of Dust, after the river is read; the first time not before 192 days after the first shrine, where the others wait 120 | Dust to Thresh, ten months | lamp oil | nearest standing stone, within 2 tiles of a road. A monument or its site as a place is not built |

### 2.4 What the cords bring

A boon holds from the Reckoning that gives 3 cords or more until the next one, and it is looked up where the number is
used, as the guests' harvest gift is today.

| Keeper | 3 cords and more | 5 cords, in addition |
|---|---|---|
| Ummelu | fishing +30% **[changed]**; the river's Reading right 80 times in 100 instead of 70 | the Reading is always right **[changed]** |
| Kesti | flooded plots +15% **[changed]** | sickness lasts half as long |
| Dovar | workshops +10% speed | goods sent out pay +10% |
| Nehiru | crews of monuments +15% labour; a house waits 4 months instead of 3 before it falls a tier **[changed]** | it waits 5 months |

The amounts of the third cord were 20 and 10 at first and went up by half, because at that the shrines did not earn what they cost (2.11).
Kesti's day comes just before Sickle, so a third cord tied then already counts for the harvest of that year. **0 cords: silent.** No boon, and
the mood of the town is 4 lower, **once, however many are silent [changed]**.

**The toll of silence [owner's choice, `D_keepers`].** `silentToll`, a number of the mission: percent that a silent Keeper's own work (the column "3
cords and more", without the Reading) yields less until the silence is mended. **0 in missions 3 and 4**, so there the mood is all. From mission 5
on more than 0; 5 is where delivery F begins to measure, a third of Kesti's boon and a sixth of Ummelu's. Three bounds, whatever the number:

- It is taken from what is **made**, when it is made: a smaller catch, a thinner cut. Never from a store, a purse or a house.
- **One good year ends it**: with the first cord tied the toll is 0, on the day itself. It does not grow with the years of silence.
- **No town is lost by it alone.** The settler's town that neglects all four Keepers from mission 5 on must live through ten years on every seed (section 8). If it
  does not, the number goes down, not the bound. Who never built a shrine is not asked, so never silent, so pays no toll.

### 2.5 One building, not two [changed]

The PRD gives every Keeper a small shrine and a large sanctuary. Here there is **the shrine alone**: 1x2, 2 hands, 50 rings, a round of 28
steps, a box for 12 units of the offering. Feasts start at the shrine nearest to the feast place. A shrine asks for its good
like a workshop asks for an input, **all year round [changed]**, and stands **behind** workshops, stalls
and courts that ask for the same good. With several shrines each asks only until all of them together have the year's
amount; until the notice fixes it they lay by a quarter more than the town of that day owes. The steward can switch the gathering off for each Keeper;
what lies in the box stays there.

As built: carters bring it from granaries and goods yards, never from a workshop's own shelf. A store that keeps no carter sends one hand, one at a time and
only for this. A shrine takes a load without hands of its own, a road is enough, so an empty shrine can still answer with its offering. Of a stall or court with a
bare shelf only the next load is kept free, not a whole shelf: kept to the full, two bare shelves held a year's lentils back for a shrine that asked for six.

Reasons: cost (a second building of 200 rings and 6 hands for each Keeper is 800 rings and 24 hands for a town that has about 40 hands to spare),
pictures (4 fewer large ones), and originality: "a small one, a large one, for each deity" is a structure known from elsewhere.
A town grows by a further corner with a mast, and what gets grander is the bond, which hangs on the mast for all to see.

### 2.6 The feast

- Ordered on the Keepers page. Paid at once: **20 rings and 5 food for every started hundred residents**, at least two
  hundreds. The food is any food in the stores, most plentiful kind first. It asks for no extra hands.
- 12 days of preparation, then the procession walks from the shrine to the feast place, stands there three days **[changed]** and goes home.
  "Feasted" is a yes when it arrives. If the road is cut under way it turns back and **counts all the same**: it was paid.
- +3 mood for 72 days. A second feast begins the 72 days anew and adds nothing on top **[changed]**.
- One feast at a time. Refused before payment, with the reason and a way to the spot: no shrine, no road to a feast place, too few rings, too little food,
  another feast running. The page says how many days are left to order one that still counts for this Reckoning.
- A feast may never be paid from debt: the purse must hold the whole price.
- Great feast, from mission 4, as in the PRD: 400 rings, 60 food, 15 beer, 4 resin; +7 mood for 120 days; 24 days of
  preparation, so it must be set before the notice. It is a second row of the same table, not a second rule.

### 2.7 The founding vow

The letter of a mission offers three vows; the steward ties one or none, in the first day of the town, and cannot change it. One duty,
looked at on the first day of each year, one benefit for the year that follows. Broken: the benefit rests for one year,
nothing else, no cord lost. The first year is not judged; the benefit runs from the founding. Own count of years kept and rested, apart from the Kept Word.

| Vow | Duty | Benefit |
|---|---|---|
| Open Granaries | on Reading day, food in store for half a year | families arriving +20% (percent of the monthly limit, rounded down) |
| Lit Lamps | every shrine had at least one of its two hands at each month's start | shrine rounds +6 steps |
| Clean Bank | no workshop within 4 tiles of the river on the first day of any month | fishing +15% |

A year that the mission itself makes lean by script is not judged for Open Granaries ("not this year").

### 2.8 The knots

- **Heard** (Memory): every arrived Keeper **has asked at least once in this town** and has 2 cords or more. **[changed]**
  Without the first half a town with no shrine at all would keep its 2 starting cords and tie the knot for nothing.
- **Feast Days** (Memory): two feasts reached their place in the last 10 months.
- As built, *Heard* asks for both halves of every arrived Keeper, so a Keeper who has asked and stands at one cord unties it again, as other knots of a state do.
- A goal of the new kind "knot tied" lets mission 3 ask for *Memory 3 with Heard*.

### 2.9 The numbers and their reasons

| Tunable | Value | Reason, and what it was weighed against |
|---|---|---|
| `bondStart` | 2 | PRD. One good year from a boon, two empty years from silence. At 3 every town would begin with a gift |
| `tendedPercent` | 60% | PRD. Measured (2.10): one shrine gives it at 300 residents, two at 600. 70% would fail one year in four there |
| `shrine.stepBudget` | 28 | the healer's round; it holds (2.10). PRD 26, the draft's 40: a round no other walker has |
| `shrine.desirability` | 4 as far as 3 tiles | small and positive: half of a garden bed, which costs 8 rings, so nobody builds a shrine for the looks |
| `shrine.price`, `.workers` | 50 rings, 2 | PRD. 1.6 rings of wages a month, two hands as at the healer's |
| `shrine.box` | 12 | the offering of 600 residents. One shrine is enough by goods where two are needed for the round |
| `offering.perHundred`, `.least` | 2, 6 | PRD. 6 baskets are 48 rings at Naveth's price. 88 spare baskets a year at 600 in mission 2 |
| `offering.fixedDaysBefore` | 24 | so that the notice's number stays true while families arrive |
| `offering.gatherPercent` | 125% | until the notice, percent of what the town of that day owes. Takes the place of "from 72 days before" (2.11). A town of 300 that grew after the harvest missed by one or two lentils it could no longer get. What is over stays for next year |
| `offering.carter` | one hand of the store | a granary keeps no carter, and the shrine's two hands may be missing |
| `firstAskAfterDays` | 120 | Kesti's four months (96 days) and one month to find hands. The draft also wanted "or in year 4": dropped, a date on which something unprepared is judged is a trap |
| `silentToll` | 0 in missions 3 and 4; from 5 on 5%, to be measured in F | 2.4 |
| `silentMood` | −4, once | PRD's number. Four times −4 would push a town of mood 50 under 40, where families stop coming |
| `feast.ringsPer100`, `foodPer100` | 20, 5; at least 2 hundreds | PRD's 120 and 30 are exactly this at 600 residents. Flat, it would take nearly two months' surplus at 300 residents and mean nothing at 1,200 |
| `feast.standDays` | 3 **[changed]** | one day is four seconds at the usual pace, gone before a player has found it. It decides nothing: the feast counts from its arrival |
| `feast.mood`, `.moodDays` | +3, 72 | PRD. One tax step down gives +4 and costs a town of 600 about 135 rings a month; a feast gives +3 for three months at 120 rings and 30 food. Worth holding, and too small to pay for a step up (−7) |
| `feast.prepDays` | 12 **[changed]** | PRD: a month. The notice comes 24 days before the day, so with 24 days of preparation it would always be too late to act on it. 12 leaves about 9 days to think |
| boons: fish, harvest | +30%, +15% | measured (2.11). PRD 20 and 10, with which a town with shrines stayed 2% behind one without |
| boons: Reading | 80 in 100, always | 70 without. PRD's +10 points; the fifth cord is section 9's |
| boons: sickness | half as long | PRD |

### 2.10 Measured in delivery A

`pnpm --filter @rc/settler keepers`: mission 2's town with the two shrines laid over it, nine years, seeds 1 to 5, a round of 28 steps every 15 days.
A line is a Keeper's months in one year taken together, as "Tended" is judged. Counted are the shrines that stood the whole time.

| Residents | Shrines of the Keeper | Years judged | Lowest | Middle (Ummelu, Kesti) | Tended |
|---|---|---|---|---|---|
| 250 to 349 | 1 | 9 | 60% | 85%, 75% | 9 of 9 |
| 350 to 549 | 2 | 12 | 75% | 90 to 93%, 79 to 82% | 12 of 12 |
| 550 to 649 | 2 | 8 | 68% | 90%, 88% | 8 of 8 |
| 650 to 800 | 3 | 22 | 59% | 89%, 86% | 21 of 22 |

- **The round stays as it is.** One shrine is enough at 300 residents and two at 600. At 300 there is little to spare: one of nine years stood just on the line. With a bound of
  70% five of 56 years would have failed instead of one.
- **What decides is the hands, not the round.** The runs above put worship right behind food and watch in the order of work. Left where the data has it, behind nearly all
  else, the shrines stand empty from sowing to harvest, and those are Kesti's months: she was tended in 7 of 19 years, Ummelu in 15 of 18 (seeds 1 to 3). This is the
  mission's own question, but the player must be able to see it: the shrine's window has to say that it has no hands *because fields come first*, with a way to
  the order of work, and the page has to say so before Kesti's months begin, not after them (delivery C).
- **What the shrines cost, with nothing yet coming back:** the lowest purse is the same; after nine years, with three shrines for each Keeper, the purse holds about 1,650 rings
  less (6,200 against 7,850 on average of the five seeds), and mission 2's goals are met about 150 days later. Price and wages explain less than half of it; the rest is
  probably the hands the workshops lack, which was not measured apart. The boons of delivery B have to be weighed against this figure; the sums of section 3 leave it out.
- **The table of hands of mission 3** (its draft, `design.md`) does not count shrines, as far as can be seen: its draft allows no shrine, names none in its table of kinds and builds none in its plan, and says beside the table
  only that the stair is left out. The full table it refers to was never put into the branch, so this is inferred. Add 4 hands at 300 residents, 8 at 600 and 12 at 900.

### 2.11 Measured in delivery B

`pnpm --filter @rc/settler keeper-ways`: mission 2's town with the two shrines over it, a lentil plot and a jetty as test data, twelve years, seeds 1 to 5, played in three ways.
*Without*: no shrine. *Steady*: shrines with hands, offerings gathered. *Neglect*: the same shrines, nobody in them, gathering off. The fourth, *festive*, came with the feast (2.13).
A year is the average from year 5 on. **Food** is what was made, at base price. **Fields** are how many were sown.

| Average of five seeds | Residents, year 10 | Lowest purse | Purse at the end | Rings a year | Food a year | Fish, units | Fields | Rings and food | The same, rested fields counted |
|---|---|---|---|---|---|---|---|---|---|
| without | 703 | −272 | 14,694 | 1,901 | 3,092 | 169 | 7.4 | 4,993 | 5,192 |
| steady | 719 | −272 | 13,277 | 1,722 | 3,218 | 212 | 6.8 | 4,940 (−1.1%) | 5,340 (+2.9%) |
| neglect | 713 | −272 | 15,025 | 1,946 | 3,041 | 164 | 7.3 | 4,987 (−0.1%) | 5,189 (−0.1%) |
| steady, boons switched off | 712 | −272 | 12,682 | 1,648 | 3,062 | 165 | 7.3 | 4,710 (−5.7%) | 4,908 (−5.5%) |

The last column adds what a sown field brought for every field the settler left to rest because his granaries were full: a town that needs fewer fields has the hands and the land free. The settler
does nothing else with them, so this gain is a reckoning, not something he played out.

| Bound of section 8 | Measured | Met |
|---|---|---|
| Hands in shrines at most 5% | 4.2% at 300 residents (3.0 to 4.4), 4.2% at 600. With the third shrine, at about 700, 5.1 to 5.4%. 900 was not reached: the map of mission 2 has no room | at 300 and 600 yes, at 700 just over |
| Lowest purse at most 100 rings lower, no debt because of a shrine | the same to the ring on every seed | yes |
| First boon by the second day of that Keeper | ten seeds: Ummelu 10 of 10, Kesti 7 of 10. In seeds 1 to 5 one shrine of Kesti's stood badly and another town never got three cords | Ummelu yes, Kesti in 7 of 10 |
| "Tended" in 8 of 10 years from 300 residents | 68 of 78 (87%); one seed 10 of 16 | on average yes, on one seed no |
| Food and rings 3 to 10% better from year 5 | +2.9% with rested fields counted, −1.1% without. Seeds 1 to 5: +7, +2, −2, +8, −1% | **no**, just below at best |
| Neglect: at most 5% fewer residents after ten years | 1.4% more | yes |
| *Heard* by the end of year 5 | ten seeds: seven by then, one just after it (5.2), two in years 7 and 9 | in 7 of 10 |
| Toll: towns lost, famine | not built (F) | – |
| Festive | measured with D | 2.13 |

- **What the shrines cost and what the boons give back.** Without the boons a town with shrines is 5.5% behind. With +20% fish and +10% harvest it stayed about 2% behind (nine seeds), with +30% and
  +15% it draws level. So a town lives as well with Keepers as without, it is paid in food and in free fields and pays in rings (−9%), and neither way is the only sensible one.
- **Why the boons did not go up further**, though the bound says so. The larger gain, houses that rise to painted because a Keeper is visited (section 3), is not in this town, where no house rises so far.
  In mission 3's own town the figure has to be taken again. And the five seeds lie between −2 and +8%, so five towns cannot tell 2.9 from 3.
- **Gathering all year.** With gathering from 72 days before the day, there was often nothing left for Kesti: lentils are cut once, in Sickle, and are eaten long before Ear. Now "Offered" was
  yes in 59 of 78 years.
- **Cords do become a matter of course** (question 4). Years 8 to 12: Ummelu stands at five cords at the end on every seed, Kesti on seven of ten. A kept shrine and a gathered offering are two yes, and
  they repeat themselves. That is quiet rather than wrong, but the day then decides nothing any more. First remedy, if a person finds it dull: section 10, "five cords need two yes to hold".
- **From one cord there is no way up on visits alone.** One yes holds. A town that cannot bring its offering stays where it is until it can hold a feast (D).
- **The settler's towns are not mission 3.** Of the ten seeds one (8) runs into debt early in the way *without*, which has nothing to do with Keepers. With it the ten seeds give steady
  8% more, without it about 3%, as the five above.

### 2.12 Built in delivery C

The page, the shrine's panel, the preview in the tray, the notices, the guide's step and the pages of the Almanac (`D_keepers_page`). Where the built thing differs from section 5:

| Section 5 | Built | Why |
|---|---|---|
| Three questions, with a feast to order | two questions; the feast is not mentioned anywhere | it does not exist before D, and a page must not promise it. D adds the third line, the button and the words |
| "71 of 100 residents" | a share, "87%", with a bar | the rule compares shares over several months, so a number of heads would be true for one day only |
| The page all year | also says since when the count runs and which month is its last | the share of today is not yet the share of the day |
| – | "Visits are enough now, but were few in the months before" | without it a full bar beside a "no" looks like a fault |
| – | a warning 24 days before the fields take the hands of the shrines, with the way to the order of work | 2.10: hands decide, not the round |
| Four more lines for "tied" without an offering | not written | two yes without an offering are not possible before D |
| "+10%, Kesti" at a plot or jetty; "Feasts" in the treasury; the vow | the first is built, with the percent of the data; the other two are not | they come with D and E |

Measured by tests and not by play: the page, the core and the day say the same in all combinations of the two answers (`tests/scenarios/keepers-told.test.ts`); at most two cards for each Keeper and year.
`pnpm shot --keepers` goes through it with real presses at 1280x800, 402x874 and 826x378, in both languages. The bound "played by hand" of section 8 is still open.

### 2.13 Built in delivery D

The feast as 2.6 describes it, its line and button on the page, the procession, the mood, the knot *Feast Days* and the words (`D_keepers_feast`). Where the built thing differs from
sections 2, 5 and 7:

| Design | Built | Why |
|---|---|---|
| "In time if set by 8 Ebb" | the days left to order it | a number of days is what every other line of the page says; the date would have to be reckoned against the clock |
| – | a feast ordered too late says so, and counts for the next Reckoning | it is paid either way, and nothing paid for is lost |
| – | a town that cannot pay is told the reason and never a time limit | section 4: nobody is hurried into a feast |
| The feast place: "nearest road tile on a river bank" | a road tile within 2 tiles of the river or of ground under flood | Ummelu's day comes when the river is high and the lowest streets are under it |
| Baskets afloat, a table with bowls | not drawn; the eight people of the procession are all there is to see | models of their own; the lines of the Herald speak of them |
| – | the procession counts too when its shrine is gone or the road is cut before it sets out | the rule "it was paid" has no exceptions |
| The page shows food promised elsewhere (section 9, mission 4) | not shown | mission 3 has no requests |
| – | the notice and the reasons name a feast only where there was one | a steward who left it out on purpose is not reminded of it every year |
| "Feasts" in the treasury | a line of its own beside the yearly ledger; the lines still sum to what the purse changed by | as section 6 planned it, so no other town's hash changes |
| "Show me" at the procession | the view goes along with it until its panel is closed | it is out of sight a moment later |

**Knot *Feast Days*.** Two feasts of the town, whichever Keeper's, in the last 10 months. It joins the knots of mission 3, whose goal of three knots of Memory it can serve; the goal itself is unchanged.

**Measured** in mission 3's own town, `pnpm --filter @rc/settler keeper-ways --mission m03_keepers_hill --ways steady,festive --years 10`, seeds 1 to 5. *Festive* orders a feast in
the 24 days before each Keeper's day, whenever it still counts and leaves the purse a reserve.

| Average of five seeds | Residents | Purse at the end | Feasts held | Rings for feasts | Mood |
|---|---|---|---|---|---|
| steady | 878 (870, 868, 831, 891, 928) | 3,661 | – | – | 89 |
| festive | 856 (852, 898, 900, 798, 834) | 1,864 | 49 in all (11, 8, 8, 9, 13) | 1,172 | 90 |

- **The bound holds**: neither is ahead in both purse and people by more than 5%. Festive has 2.5% fewer residents and half the purse, and no lower lowest purse. So the price stays.
- **What a feast buys is cords.** Kesti's rise sooner (seed 1, year by year: 2222234 steady, 3455555 festive); her lentils come late and her months fall into the field work. The mood gains a point, because this town is content already.
- The purses differ by more than the feasts cost (1,797 against 1,172). The rest is spread over five towns that grow differently and was not taken apart.
- Every one of the 49 processions reached its place, and none was refused for want of a place or a road. At the notice, 24 days before the day, 6 to 9 days are left to order.
- **Feasts cost time.** The three towns of the budget test win mission 3 on day 2,352, 2,544 and 2,520 without feasts, and on day 2,472, 2,921 and 3,004 with every feast held: 120 to 480 days later.
  Three towns do not settle how much, but a feast every time is not the quick way; it is for the year in which an answer is missing. The ceiling of 240 figures holds in these towns, since passers-by make room.
- In the trial town of B (mission 2's map), 20 feasts in ten years: residents 704 against 693, purse 7,824 against 6,595. There food was often short, and the feast refused.

**Not verified:** no person has played it; no voice for the new lines; no real phone.

## 3. What it costs and what it brings

**The amounts of the boons in this table are the first ones, 10 and 20%, and the costs leave out what 2.10 and 2.11 found. Take the measured figures; the table shows how it was reasoned.**

By hand, from the data and the measured towns of mission 2. Wages 0.8 rings a hand and month; goods at what Naveth pays (basket 8) or at
base price (lentils 5, barley 4, fish 5). Two Keepers, as in mission 3.

| | 150 residents | 300 residents | 600 residents |
|---|---|---|---|
| Hands in town | about 47 | about 96 | about 193 |
| Tax and wages a month | 45 and 37 (huts and brick mixed) | 150 and 77 | 270 and 120 (152 of the hands have work) |
| Shrines for "Tended" | 1 (one Keeper) | 2 (one each) | 4 (two each) |
| **Rings once** | 50 | 100 | 200 |
| **Hands** | 2 (4%) | 4 (4%) | 8 (4%) |
| **Wages a year** | 16 | 32 | 64 |
| **Offerings a year** | 6 lentils (30) or 6 baskets (48) | 6 and 6 (78) | 12 and 12 (156) |
| **Land** | 2 tiles | 4 tiles | 8 tiles |
| A small feast | 40 rings, 10 food | 60 rings, 15 food | 120 rings, 30 food |
| **Cost a year without feast** | 46 to 64 | 110 | 220 |
| **Kesti's boon** (grain +10%) | +15 barley (60) | +30 (120) | +60 (240) |
| **Ummelu's boon** (jetty +11 fish each) | 1 jetty: 55 | 1 to 2: 55 to 110 | 2 to 5: 110 to 275 |
| **Brought a year, both** | about 60 (one Keeper) | 175 to 230 | 350 to 515 |

- **At 150 a shrine does not pay.** It is a wish, not a source. The month there ends about 8 rings up, and 1.6 of them
  would go to the shrine for next to nothing. So the game does not advise one yet (section 5.4).
- **At 300 it pays for itself in one to two years after the first good answer**, by goods and not by rings: the town eats the grain
  or sells it. A purse that lives on tax alone feels the 3.2 rings a month and the 100 once.
- **At 600 the goods are there** (88 spare baskets a year), the rings are there, and what is short is hands. The plan of
  mission 2 leaves about 41 of 193 free, so 8 looked like no matter; played, they are felt (2.10). In mission 3 all the more: from Thresh to Ebb 180 are wanted of
  190, and 198 with the works lodge open. Eight more is what the lodge or two workshops then lack. That is the mission's
  own question, and a shrine with one hand of two still walks, only less often.
- **The larger gain is the houses.** The painted house needs one Keeper's visit. It holds 18 instead of 14 and pays 9
  instead of 6 for ten residents: a lot goes from 8.4 to 16.2 rings a month at full tax. It needs much else too, so this gain is not booked to the Keepers.
- **900 residents:** 6 shrines, 12 hands of 292, 18 and 18 units, a feast 180 rings and 45 food.
- The PRD's form at 600 with two Keepers: 2 shrines and 2 sanctuaries, 500 rings, 16 hands, 128 rings of wages a year.

## 4. Bad years, and the way back

| What went wrong | What it costs | The way back |
|---|---|---|
| No hands for the shrine all season | "Tended" is no | offering and feast alone still tie a cord |
| Fields failed, no lentils | "Offered" is no; what was gathered stays | shrine alone holds the cords |
| Purse near empty | no feast; the page does not offer one it cannot pay | the shrine alone holds the cords |
| Everything at once, one year | one cord; from 3 to 2 the boon ends | two yes next year, and it is back |
| Everything, two years from the start, or ten | silent: −4 mood, no boon; from mission 5 also the toll of 2.4 | two yes in one year end the silence and the toll |

**Why there is no spiral.** In missions 3 and 4 silence costs mood and nothing else, no goods, no rings, no hands, no families by itself. −4 is counted once.
The toll from mission 5 on is a fixed small share of one kind of work and does not grow; a town with 180% of the food it eats in its plan does not go hungry by 5% of it.
Nothing the town needs to live (water, bread, health) hangs on a Keeper; a boon that ends takes away an addition, never the base.
And the answer that costs nothing beyond the shrine, "Tended", is by itself enough to keep every cord. A town in debt can switch its
shrines off by their kind of work, save 1.6 rings a month for each, lose one cord a year and take them up again when it is well.

**What must not happen.** A steward in debt who is told to hold a feast. No advice, card or guide step ever speaks of a feast or a further
shrine while the month ends in the red or the purse is below zero.

## 5. Interface

### 5.1 Where it lives

One new page, **Keepers**, in the town's existing sheet beside Crown; shown only where a Keeper has arrived. No new window. Parts reused: the sheet with
its row of pages, fact lines, the "show me" button, the drawn cord of the Crown page, the inspector, the bell and the journal, the Almanac.
The town strip gets no fifth sign: with "Knots" and "Order" it is full.

**Phone, 402x874, upright.** The sheet comes from the lower edge. Eight pages of 44 pixels are 352 wide and fit.

```
| Хранители                          x |   heading 48
| (waves)  Уммелу   o-o-o-.-.   18 дней |   one row a Keeper, 68 high, whole row is the button
|          дома ✓  корзины 4/6  праздник –|
| (sheaf)  Кести    o-o-.-.-.   114 дней|
|          дома ✓  чечевица 0/6 праздник –|
| [ pages: 8 signs ]                     |   52
```

Two Keepers are 236 pixels, four are 372; the map stays in sight above. A press opens that Keeper in the same place: three lines
(question, state in numbers, one button), one line for what the cords bring, one line for what the day will do. No
scrolling with two Keepers; with four the list still fits, the opened one takes its place.

**Full window.** Same page in the sheet at the side, the opened Keeper below its row, nothing hidden behind a hover.

### 5.2 The main lines

Numbers stand in the interface lines. The voiced lines have none, are 8 to 25 Russian words long, and threaten nothing.

| Where | Russian | English |
|---|---|---|
| Page | «Хранители» | "Keepers" |
| Tended | «Служитель бывает в домах: у 71 из 100 жителей. Нужно 60» | "The shrine-keeper visits: 71 of 100 residents. 60 are needed" |
| Offered | «Приношение: 4 корзины из 6. Привезут сами, если корзины есть на складе» | "Offering: 4 of 6 baskets. Carters bring the rest if the stores have it" |
| Offered, off | «Приношение не собираем. [Собирать]» | "Not gathering an offering. [Gather]" |
| Feasted | «Праздник: 60 колец и 15 еды. Успеет, если назначить до 8 Спада. [Назначить]» | "A feast: 60 rings and 15 food. In time if set by 8 Ebb. [Hold a feast]" |
| What the day will do | «Как сейчас: два "да", узелок завяжется» / «одно "да", всё останется как есть» / «ни одного "да", узелок распустится» | "As it stands: two yes, a cord is tied" / "one yes, all stays as it is" / "no yes, a cord comes loose" |
| Boon | «С третьим узелком: рыбы на пятую часть больше, и река читается вернее» | "At the third cord: a fifth more fish, and the river is easier to read" |
| No shrine | «Пока нет святилища, Уммелу ни о чём не спрашивает» | "While there is no shrine, Ummelu asks nothing" |
| Before building | «50 колец, 2 работника, около 2 колец в месяц. В год просит 6 корзин» | "50 rings, 2 workers, about 2 rings a month. Asks for 6 baskets a year" |
| Silent | «Кести молчит. Один добрый год, и она заговорит снова» | "Kesti is silent. One good year and she will speak again" |

Voiced by the herald, on the day:

| | Russian | English |
|---|---|---|
| Ummelu, tied | «На воде качаются корзинки. Уммелу взяла их все, ни одна не вернулась к берегу.» | "Little baskets rock on the water. Ummelu has taken every one; none came back to the bank." |
| Ummelu, held | «Река отошла тихо. Уммелу задала свои вопросы, выслушала нас и пошла дальше по воде.» | "The river drew back quietly. Ummelu asked her questions, heard us out and went on along the water." |
| Ummelu, loosened | «Вода ушла, а корзинок никто не пустил. Уммелу подождёт до следующей весны. Терпения у реки много.» | "The water has gone and nobody set a basket afloat. Ummelu will wait until next spring. A river has patience." |
| Kesti, tied | «У житницы пахнет чечевицей. Кести накрыли стол, и соседи пришли со своими мисками.» | "The granary smells of lentils. A table was laid for Kesti, and the neighbours came with their own bowls." |
| Kesti, held | «Колос налился. Кести заглянула в дома, кивнула хозяйкам и ушла в поле.» | "The ears are full. Kesti looked in at the houses, gave a nod and went out to the field." |
| Kesti, loosened | «Колос налился, а о Кести в этот год забыли. Горсть чечевицы у порога всё поправит.» | "The ears are full, and this year Kesti was forgotten. A handful of lentils at the door will mend it." |

A line must be true in every case it is spoken in: the "tied" lines name an offering, but two yes can also be house visits and a
feast. So each "tied" line has a second form for a year without offering (built with D).

### 5.3 Messages: few

Each arrival costs a card of five seconds, so a card must be worth it. Everything else goes straight to the bell and the journal.

- **A card a month before the day** only if, as it stands, a cord would come loose. Otherwise no card: the bell has the notice with the three answers.
- **A card on the day** only if a boon begins or ends, a Keeper falls silent or speaks again, or it is that Keeper's first Reckoning.
- **A card when a procession sets out**, with "show me". The player ordered it and wants to see it.
- A town in its stride with four Keepers gets no card in a year. Bound: at most 2 for each Keeper and year, feasts apart.
- One open line in the bell under "Now" while a cord is about to come loose; it goes when it is no longer so. Never among the pressing dangers.

### 5.4 When the game speaks of a shrine at all

The guide's step comes only when **all** hold: 200 residents, a purse of 200 rings (four times the price), and a last month that ended at least 8 rings
up (five times the wages of one shrine). It names the Keeper whose good the town already makes. Before that the page says one quiet line and nobody
advises. Mission 3's goal *Heard* stands in the goals from the start, with the note "there is time: when the town has its brick houses".

### 5.5 Elsewhere

Inspector of a shrine: hands, homes reached, offering, days left, a link to the page. Inspector of a plot or jetty: "+10%, Kesti" as a reason line. Mood on the
overview: "feast +3", "a silent Keeper −4". Treasury: a line "Feasts". Almanac: one page for each arrived Keeper, one for feasts, one for the vow.
Vow: three rows in the mission letter with duty and benefit and "none"; later one line at the foot of the Keepers page.

## 6. Shape in the code

**Data.** Built: `packages/content/data/keepers.json` with the two Keepers of mission 3, their months, offering and boons, their shrines, services and walker beside it, the knot *Heard* in `knots-keepers.json`, their words
in `text/keepers.*.json` (`keeperTexts`), all laid over a set by `@rc/content/keepers`. A draft mission gets them by naming who has arrived (`tools/drafts/README.md`). In the end: the numbers of 2.9; a list of Keepers (id, name and text keys, the month whose first tick is the day,
months looked at, offering good, feast place kind, boon and strong boon as `{what, percent or points}` from a closed list); a list of feasts; a list of
vows (duty as an existing or new condition, benefit from the same closed list). `mission.json`: `keepers: { arrived: [{ keeper, fromYear }], vows: [ids], feasts: [ids] }`.
From mission 3 on only: one service for each Keeper (`worship_ummelu` and so on, appended as set 2 appends its services), one building kind and one walker kind each. Sets 1 and
2 keep their tables, their widths and their data version.

**Boons need no effect engine now.** Built (`systems/keepers/boons.ts`): one reader `boonNow(ctx, what, good)` returns a percentage or points and 0 without Keepers; it is asked at the few places that
use it, in the same line as `giftNow`. A general list of effects should come when a third source of such numbers appears, not before.

**State.** A section `keepers` in a file of its own (start, encode, decode, hash together, as `guest-state.ts`). Built: all but the vow (`KEEPER_NUMBERS`), with the day of the first shrine
instead of "asks from tick"; the feast stands in the row of its Keeper, and *Feast Days* needs only the last two feasts of each. What a town has of boons is not stored, it follows from the cords:

| Field | Holds |
|---|---|
| for each arrived Keeper | bond; asks from tick; Reckonings held; residents served and all, summed; amount asked (0 until fixed); gathering on; feasted; answers of the last Reckoning as 3 bits |
| feast | size, Keeper, stage (none, preparing, walking, standing, home), next tick, start and place, walker id; last tick of its mood and the points |
| feasts of late | ticks of the last 4 arrivals (for *Feast Days*) |
| spending | rings of feasts this year and last |
| vow | id or none, held so far this year, kept, rested, benefit on |

Offerings lie in the building's ordinary stock. Not stored: the preview of the day, the reasons, the page.

**Commands.** `setOffering { keeper, on }` (built), `holdFeast { keeper }` (built; `size` comes with the great feast), `tieVow { vow }` (first day only). Each has one check shared by command and view, so
that a button and a refusal say the same. Refusals: `reject.keepers.notHere`, `reject.feast.noShrine`, `.noPlace`, `.noRoute`, `.running`, `reject.funds.short`, `reject.feast.food`, `reject.vow.late`.

**Events.** `keeperArrived`, `reckoningNotice { keeper, day, amount }` and `reckoningHeld { keeper, tended, offered, feasted, taken, before, after }` (both built), `feastSet`, `feastSetOut`, `feastHeld` (built with D), `vowJudged`.

**Order of work in a tick.** `keepers.month` right after `trouble.month` (the month is written) and before discontent, knots and houses: sums, notice, Reckoning, vow. It
stands after `flood.reading`, so Nehiru looks at a river that has been read, and before `farm.grow`, so Kesti's boon meets the harvest. `keepers.day` after
`visitors.day`: the feast. The offering travels through the cartage that exists. No random draw anywhere.

**Hash and saves.** The section adds nothing to the hash while no Keeper has arrived, as the guests do; so missions 1 and 2 keep every recorded hash, and a test says so. The yearly
ledger is hashed with its length, so a new line there would change **every** town: feast rings are kept in the Keepers' section and joined to the treasury page by the view. A test holds the sum of both against the purse.
Save version 18: an old save gets an empty section, whichever mission it is of. A town of mission 1 or 2 in progress never gets Keepers. A Keeper's
numbers are saved **with their names**: a missing one is 0, an unknown one is refused unless it is 0. So B to F add numbers without a second version, as long as 0 means "never heard of it".

**Beside births and ages.** A study of families, growing up and old age is under way and nothing in it is decided. No rule here rests on hands for each house: all are counted
by heads, whoever they are. The two could meet at four points: a feast for the names of the newborn; Nehiru's day as remembrance of the dead of
the year; a vow; and the mood, if it should ever weigh on births, where a feast then counts twice and must be measured again.

## 7. Pictures

| | For mission 3 | Later | Note |
|---|---|---|---|
| Buildings | 1 shrine body | 0 | a recipe is drawn on the mission 3 branch; needs a mast with a hook for sign and cords |
| Signs on the mast | 2 (waves, sheaf) | 2 (open hand over a jar; notched stone with a lamp) | must be told apart from the shape alone at 16 pixels a tile |
| Cords on the mast | 1 cord, drawn 0 to 5 times | 0 | shows the bond |
| Offering in the box | 2 goods heaps | 2 | the goods' own pictures if they fit |
| Figures | 2 (shrine-keeper in white, musician) | 0 | mast in the hand with the same sign; six townspeople exist |
| At the feast place | 2 (baskets afloat, table with bowls) | 2 (row of jars, circle of lamps) | shown one day |
| Interface signs | 2 Keepers, 1 page, 3 questions | 2 | the cord exists |

In all 16 for mission 3 and 8 later, against 4 more large buildings in the PRD's form.

## 8. Building it

Each delivery can be merged alone and leaves a game that works. Until mission 3 is open to players, A to E are seen only in its trial town.

| | Delivery | Done when |
|---|---|---|
| **A** | Data, state, save version, shrines, one service each, the houses' need for visits, "Tended" counted | hashes of missions 1 and 2 unchanged; a house rises to painted with one Keeper and not without; save and load in every month |
| **B** | Offering, Reckoning, cords, the boons of Ummelu and Kesti, silence, knot *Heard*, goal "knot tied" | the tests below |
| **C** | Page, inspector, preview before building, notices, bell, guide step, Almanac, voiced lines | played by hand at 402x874 and in a full window; the page and the core say the same numbers |
| **D** | Feast, procession, mood, knot *Feast Days* | a feast ordered on the day of the notice counts; each refusal comes before payment |
| **E** | Founding vow | kept, rested, not judged; Kept Word untouched |
| **F** | Dovar with great feast (mission 4, **built**: `D_dovar_and_great_feasts`), Nehiru with the toll (mission 5, **built**: `D_nehiru`), strong boons | each with the mission that brings it |

**Side by side.** Pictures from the first day. After A: B and the page of C on made-up samples. After B: D and E, which share no file but the
state section and the letter. Texts of C and D at any time. F waits for its missions. Mission 3 can open to players with A to D; E can follow.

**Tests of the core.** All eight combinations of answers, on the day and on no other. 700 residents: 14 baskets; 200: 6. 13 of 14: no, and 13 remain. Amount fixed at
the notice while 50 people arrive. No shrine for three years: no Reckoning, 2 cords, *Heard* not tied. Shrine built 119 and 120 days before the day. Three years without a yes: 1, 0, 0, and mood −4 once with two silent.
Toll 5 and Kesti silent: the cut is 5% thinner; one good year, and it is whole again; toll 0: no difference to the unit. Third cord at the end of Ear: this year's harvest +10%. Shrine gone after the first Reckoning: still asked. Route cut under way: counts. Purse one ring short: refused, nothing taken. Workshop
and shrine want the last basket: the workshop gets it. No Keeper, boon, toll or vow in the data names anything that takes from a store, a purse or a house, and none draws a random number.

Built with B, in `tests/scenarios/keepers-day.test.ts` and beside the rules, all but the toll (F); the feast's route and purse are in `tests/scenarios/keepers-feast.test.ts` (D). "This year's harvest +10%" reads +15% there. The workshop that wants the last basket gets it, and so does a stall.

**The settler's measurement.** The scripted town of mission 3 plays ten years on five seeds, in four ways: without Keepers, *steady* (shrines and offerings), *festive* (feasts as well), *neglect* (shrines built, then left without hands).

| Measured | Bound | If it fails, first |
|---|---|---|
| Hands in shrines at 300, 600 and 900 residents | at most 5% | longer round |
| Lowest purse, steady against without | at most 100 rings lower, never in debt because of a shrine | later advice |
| Steady: first boon | in the second Reckoning of that Keeper at the latest | `firstAskAfterDays` |
| Steady: years with "Tended" yes, from 300 residents on | at least 8 of 10 | longer round, then share 55% |
| Steady against without, from year 5: food and rings a year | better by 3 to 10% | below: boons up; above: down |
| Festive against steady | neither ahead in both purse and people by more than 5% (met, 2.13) | price of the feast |
| Neglect against without: residents after ten years | at most 5% fewer | silent mood −3 |
| Neglect of all four with the toll of mission 5: towns lost, months of famine more than without | none, none | `silentToll` down |
| *Heard* tied, steady | by the end of year 5 | – |
| Cards | at most 2 for each Keeper and year | fewer reasons for a card |

By hand, once: a player who has not read this should be able to say after one Reckoning why the cord was tied. If not, the page is wrong and not the player.

## 9. What the PRD and the four drafts asked for

| Asked | Answer | Reason |
|---|---|---|
| Yearly day, three questions, 0 to 5 cords, no loss, no chance (PRD) | **taken** | it is the rule |
| Shrine and sanctuary for each Keeper (PRD) | **changed**: shrine only, holds the offering, feasts start there | cost, pictures, structure; see 2.5. PRD FR-RELG-06 and Appendix A row A7 would need a line |
| Ummelu's fifth cord moves a Meagre or Wild flood towards Fair (PRD) | **changed**: the Reading is always right | a river deity who improves the flood is a structure known from elsewhere, and "the river is the clock" bends for nobody. Knowing is this game's own answer. Mission 3 asked to leave this boon out for its low year; it no longer touches it |
| −4 for a silent Keeper (PRD) | **changed**: once for the town | four of them would be −16 and start a spiral |
| No loss of any kind (PRD) | **changed by the owner** from mission 5 on: the toll of 2.4 | by then the player knows the day, and neglect should be felt. PRD 7.7 needs a line |
| Feast 120 rings and 30 food, a month of preparation, three count a year (PRD) | **changed**: by size, 12 days, no stacking and so no count of three | see 2.9; one limit less to explain |
| Fishing +20%, plots +10% (PRD) | **changed**: +30% and +15% | measured (2.11): with less the shrines do not earn what they cost |
| The offering is asked for like a workshop's input (PRD) | **taken**, all year round and a quarter more until the notice | lentils are cut once a year; 2.11 |
| Mission 3: no asking before a shrine; "or in year 4" | **taken**; the year 4 clause **refused** | with *Heard* closed (2.8) it has no use |
| Mission 3: shrine box of 12 units; sanctuary round of 40 | box **taken** for every town; round **refused** | the box makes the sanctuary unneeded; shrines have 28 |
| Mission 3: at most two herald lines a year | **taken** as two cards for each Keeper, most years none | bell and journal carry the rest |
| Mission 3: broken vow costs no cord; scripted low year is not judged | **taken** | |
| Mission 4: Dovar in year 2, great feast, boon on price and never on a buyer's amount | **taken**, delivery F | price rounds down |
| Mission 4: the card shows goods promised to requests and caravans | **taken**, for beer and resin, and in small for food | a feast must not break a promise unseen |
| Mission 5: Nehiru after the Reading, crews +15%, one month's grace, standing stone as place | **taken**, delivery F | |
| Mission 6: no Keepers, their weight only in the sums | **refused** for good, accepted for the trial | all four are in every town from 5 on; its sums already carry the hands |
| Roadmap: duty of the vow "counts as a promise" | **refused** | PRD: a record of its own; the roadmap's line is older |

## 10. Weighed and dropped

- **One common court for all Keepers**, where offerings lie and feasts start. Cheaper than four sanctuaries, but a separate building for feasts is just what Appendix A row A7 avoids.
- **A feast that takes hands off work for a day.** True to life, but it hits the harvest and the lesson is that hands are short already.
- **Cords that also loosen by the month.** A chore, and it hides the one day that matters.
- **Five cords need two yes to hold.** Keeps old towns busy, but is an exception to a rule of one sentence. Kept as the first remedy if question 4 goes badly.
- **Gathering off until switched on.** Protects the last baskets, but the commonest mistake would then be an unseen switch. Standing last in line protects them too.

## 11. Questions

The owner answered 1 to 3 on 26 December 2026 (`D_keepers`).

| | Question | Recommendation | Whose |
|---|---|---|---|
| 1 | Is the shrine alone enough, without a sanctuary? It departs from the PRD | **answered: yes, the shrine alone.** If a large building is wanted later, as a place for Memory in the late missions, not one for each Keeper | **owner** (story and picture of the town) |
| 2 | Names: «День ответа» for the Reckoning, «обет основания» for the vow, «святилище», «служитель», «узелок» for a cord on the page | **answered: all stay.** "Reckoning" stays an inner word, the page says "the day" | **owner** |
| 3 | How hard is neglect? Two empty years to silence, −4 mood, no more | **answered, stricter than recommended:** that mild in missions 3 and 4; from 5 on also the toll of 2.4. The number is delivery F's | **owner** |
| 4 | Do cords become a matter of course? At five cords the shrine alone holds them for ever | **answered by the settler: yes**, from about year 8 on (2.11). Left as it is until a person has played it; the remedy stands in section 10 | builder, then **owner** |
| 5 | May the last basket go to a shrine while a house waits for one? | **answered: no.** What stalls and courts with a bare shelf would fetch next is left for them (2.5) | builder |
| 6 | Desirability of a shrine | **set:** 4 as far as 3 tiles (2.9); to be looked at again with painted streets in mission 3 | builder |
| 7 | Does mission 3 ask *Heard* of both Keepers when lentils come late? | yes: visits and a feast answer for Kesti without a single lentil | builder |
