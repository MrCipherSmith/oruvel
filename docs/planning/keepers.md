# The Keepers: what a town holds in honour

Design of the next common mechanic: shrines, the yearly Reckoning, feasts, the founding vow. It arrives with
mission 3 and every later mission uses it. The rule is PRD 7.7; section 9 and the marks **[changed]** say where this
document departs from it and why. Nothing here is built. Every number is a provisional tunable, reckoned by hand from
the data of missions 1 and 2 and not yet measured. Text in quotation marks is a proposal.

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

**What it never does.** No Keeper takes anything away, sends anything bad or is angry. Who builds no shrine is not asked.
A Keeper with no cords left is silent, the town is a little quieter, and one good year ends the silence.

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
| Nehiru | first day of Dust, after the river is read | the whole year | lamp oil | nearest standing stone, building site of a monument or monument |

### 2.4 What the cords bring

A boon holds from the Reckoning that gives 3 cords or more until the next one, and it is looked up where the number is
used, as the guests' harvest gift is today.

| Keeper | 3 cords and more | 5 cords, in addition |
|---|---|---|
| Ummelu | fishing +20%; the river's Reading right 80 times in 100 instead of 70 | the Reading is always right **[changed]** |
| Kesti | flooded plots +10% | sickness lasts half as long |
| Dovar | workshops +10% speed | goods sent out pay +10% |
| Nehiru | crews of monuments +15% labour | a house waits 4 months instead of 3 before it falls a tier |

Kesti's day comes just before Sickle, so a third cord tied then already counts for the harvest of that year. **0 cords: silent.** No boon, and
the mood of the town is 4 lower, **once, however many are silent [changed]**.

### 2.5 One building, not two [changed]

The PRD gives every Keeper a small shrine and a large sanctuary. Here there is **the shrine alone**: 1x2, 2 hands, 50 rings, a round of 28
steps, a box for 12 units of the offering. Feasts start at the shrine nearest to the feast place. A shrine asks for its good
like a workshop asks for an input, from a season (72 days) before its Reckoning on, and stands **behind** workshops, stalls
and courts that ask for the same good. With several shrines each asks only until all of them together have the year's
amount. The steward can switch the gathering off for each Keeper; what lies in the box stays there.

Reasons: cost (a second building of 200 rings and 6 hands for each Keeper is 800 rings and 24 hands for a town that has about 40 hands to spare),
pictures (4 fewer large ones), and originality: "a small one, a large one, for each deity" is a structure known from elsewhere.
A town grows by a further corner with a mast, and what gets grander is the bond, which hangs on the mast for all to see.

### 2.6 The feast

- Ordered on the Keepers page. Paid at once: **20 rings and 5 food for every started hundred residents**, at least two
  hundreds. The food is any food in the stores, most plentiful kind first. It asks for no extra hands.
- 12 days of preparation, then the procession walks from the shrine to the feast place, stands there one day and goes home.
  "Feasted" is a yes when it arrives. If the road is cut under way it turns back and **counts all the same**: it was paid.
- +3 mood for 72 days. A second feast begins the 72 days anew and adds nothing on top **[changed]**.
- One feast at a time. Refused before payment, with the reason and a way to the spot: no shrine, no road to a feast place, too few rings, too little food,
  another feast running. The page names the last day on which a feast can still count for this Reckoning.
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
- A goal of the new kind "knot tied" lets mission 3 ask for *Memory 3 with Heard*.

### 2.9 The numbers and their reasons

| Tunable | Value | Reason, and what it was weighed against |
|---|---|---|
| `bondStart` | 2 | PRD. One good year from a boon, two empty years from silence. At 3 every town would begin with a gift |
| `tendedShare` | 60% | PRD. Healers with 28 steps: 3 reach 90% of 52 lots (mission 2, measured), so one reaches about 16: 60% of the lots at 300 residents, and two do it at 600. 70% would want a third there |
| `shrine.stepBudget` | 28 | the healer's measured round. PRD 26 and the draft's 40: 26 leaves two shrines just under 60% at 600; 40 is a round no other walker has |
| `shrine.price`, `.workers` | 50 rings, 2 | PRD. 1.6 rings of wages a month, two hands as at the healer's |
| `shrine.box` | 12 | the offering of 600 residents. One shrine is enough by goods where two are needed for the round |
| `offeringPer100`, `Min` | 2, 6 | PRD. 6 baskets are 48 rings at Naveth's price. 88 spare baskets a year at 600 in mission 2 |
| `offeringFixedDaysBefore` | 24 | so that the notice's number stays true while families arrive |
| `gatherDaysBefore` | 72 | goods do not lie idle all year; 12 units are one or two loads |
| `firstAskAfterDays` | 120 | Kesti's four months (96 days) and one month to find hands. The draft also wanted "or in year 4": dropped, a date on which something unprepared is judged is a trap |
| `silentMood` | −4, once | PRD's number. Four times −4 would push a town of mood 50 under 40, where families stop coming |
| `feast.ringsPer100`, `foodPer100` | 20, 5; at least 2 hundreds | PRD's 120 and 30 are exactly this at 600 residents. Flat, it would take nearly two months' surplus at 300 residents and mean nothing at 1,200 |
| `feast.mood`, `.moodDays` | +3, 72 | PRD. One tax step down gives +4 and costs a town of 600 about 135 rings a month; a feast gives +3 for three months at 120 rings and 30 food. Worth holding, and too small to pay for a step up (−7) |
| `feast.prepDays` | 12 **[changed]** | PRD: a month. The notice comes 24 days before the day, so with 24 days of preparation it would always be too late to act on it. 12 leaves about 9 days to think |
| boons | as 2.4 | PRD, but for Ummelu's fifth cord (section 9) |

## 3. What it costs and what it brings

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
  mission 2 leaves about 41 of 193 free, 8 are no matter. In mission 3 they are: from Thresh to Ebb 180 are wanted of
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
| Everything, two years from the start, or ten | silent: −4 mood, no boon | two yes in one year end the silence |

**Why there is no spiral.** Silence costs mood and nothing else, no goods, no rings, no hands, no families by itself. −4 is counted once.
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
feast. So each "tied" line has a second form for a year without offering (4 more lines for mission 3 with English).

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

**Data.** `packages/content/data/keepers.json`: the numbers of 2.9; a list of Keepers (id, name and text keys, the month whose first tick is the day,
months looked at, offering good, feast place kind, boon and strong boon as `{what, percent or points}` from a closed list); a list of feasts; a list of
vows (duty as an existing or new condition, benefit from the same closed list). `mission.json`: `keepers: { arrived: [{ keeper, fromYear }], vows: [ids], feasts: [ids] }`.
In data set 3 only: one service for each Keeper (`worship_ummelu` and so on, appended as set 2 appends its services), one building kind and one walker kind each. Sets 1 and
2 keep their tables, their widths and their data version.

**Boons need no effect engine now.** One reader `boonNow(state, what)` returns a percentage or points and 0 without Keepers; it is asked at the few places that
use it, in the same line as `giftNow`. A general list of effects should come when a third source of such numbers appears, not before.

**State.** A section `keepers` in a file of its own (start, encode, decode, hash together, as `guest-state.ts`):

| Field | Holds |
|---|---|
| for each arrived Keeper | bond; asks from tick; Reckonings held; residents served and all, summed; amount asked (0 until fixed); gathering on; feasted; answers of the last Reckoning as 3 bits |
| feast | size, Keeper, stage (none, preparing, walking, standing, home), next tick, start and place, walker id; last tick of its mood and the points |
| feasts of late | ticks of the last 4 arrivals (for *Feast Days*) |
| spending | rings of feasts this year and last |
| vow | id or none, held so far this year, kept, rested, benefit on |

Offerings lie in the building's ordinary stock. Not stored: the preview of the day, the reasons, the page.

**Commands.** `setOffering { keeper, on }`, `holdFeast { keeper, size }`, `tieVow { vow }` (first day only). Each has one check shared by command and view, so
that a button and a refusal say the same. Refusals: `reject.keepers.notHere`, `reject.feast.noShrine`, `.noPlace`, `.noRoute`, `.running`, `reject.funds.short`, `reject.food.short`, `reject.vow.late`.

**Events.** `keeperArrived`, `reckoningNotice`, `reckoningHeld { keeper, answers, before, after }`, `feastSet`, `feastSetOut`, `feastHeld`, `vowJudged`.

**Order of work in a tick.** `keepers.month` right after `trouble.month` (the month is written) and before discontent, knots and houses: sums, notice, Reckoning, vow. It
stands after `flood.reading`, so Nehiru looks at a river that has been read, and before `farm.grow`, so Kesti's boon meets the harvest. `keepers.day` after
`visitors.day`: the feast. The offering travels through the cartage that exists. No random draw anywhere.

**Hash and saves.** The section adds nothing to the hash while no Keeper has arrived, as the guests do; so missions 1 and 2 keep every recorded hash, and a test says so. The yearly
ledger is hashed with its length, so a new line there would change **every** town: feast rings are kept in the Keepers' section and joined to the treasury page by the view. A test holds the sum of both against the purse.
One new save version, the next free one (its number is handed out at the join): an old save gets an empty section, whichever mission it is of. A town of mission 1 or 2 in progress never gets Keepers. The section is
complete from the first delivery on (feast and vow empty), so that later deliveries need no second version.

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
| **F** | Dovar with great feast (mission 4), Nehiru (mission 5), strong boons | each with the mission that brings it |

**Side by side.** Pictures from the first day. After A: B and the page of C on made-up samples. After B: D and E, which share no file but the
state section and the letter. Texts of C and D at any time. F waits for its missions. Mission 3 can open to players with A to D; E can follow.

**Tests of the core.** All eight combinations of answers, on the day and on no other. 700 residents: 14 baskets; 200: 6. 13 of 14: no, and 13 remain. Amount fixed at
the notice while 50 people arrive. No shrine for three years: no Reckoning, 2 cords, *Heard* not tied. Shrine built 119 and 120 days before the day. Three years without a yes: 1, 0, 0, and mood −4 once with two silent.
Third cord at the end of Ear: this year's harvest +10%. Shrine gone after the first Reckoning: still asked. Route cut under way: counts. Purse one ring short: refused, nothing taken. Workshop
and shrine want the last basket: the workshop gets it. No Keeper, boon or vow in the data names anything that destroys, and none draws a random number.

**The settler's measurement.** The scripted town of mission 3 plays ten years on five seeds, in four ways: without Keepers, *steady* (shrines and offerings), *festive* (feasts as well), *neglect* (shrines built, then left without hands).

| Measured | Bound | If it fails, first |
|---|---|---|
| Hands in shrines at 300, 600 and 900 residents | at most 5% | longer round |
| Lowest purse, steady against without | at most 100 rings lower, never in debt because of a shrine | later advice |
| Steady: first boon | in the second Reckoning of that Keeper at the latest | `firstAskAfterDays` |
| Steady: years with "Tended" yes, from 300 residents on | at least 8 of 10 | longer round, then share 55% |
| Steady against without, from year 5: food and rings a year | better by 3 to 10% | below: boons up; above: down |
| Festive against steady | neither ahead in both purse and people by more than 5% | price of the feast |
| Neglect against without: residents after ten years | at most 5% fewer | silent mood −3 |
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
| Feast 120 rings and 30 food, a month of preparation, three count a year (PRD) | **changed**: by size, 12 days, no stacking and so no count of three | see 2.9; one limit less to explain |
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

## 11. Open questions

| | Question | Recommendation | Whose |
|---|---|---|---|
| 1 | Is the shrine alone enough, without a sanctuary? It departs from the PRD | yes; if a large building is wanted later, as a place for Memory in the late missions, not one for each Keeper | **owner** (story and picture of the town) |
| 2 | Names: «День ответа» for the Reckoning, «обет основания» for the vow, «святилище», «служитель», «узелок» for a cord on the page | take all; "Reckoning" can stay an inner word, the page says "the day" | **owner** |
| 3 | How hard is neglect? Two empty years to silence, −4 mood, no more | keep it that mild in every mission | **owner** |
| 4 | Do cords become a matter of course? At five cords the shrine alone holds them for ever | leave it: growth and hands threaten "Tended" by themselves. Look at years 8 to 12 of the settler | builder |
| 5 | May the last basket go to a shrine while a house waits for one? | no; needs a look at how courts ask, since they fetch and shrines are brought to | builder |
| 6 | Desirability of a shrine | small and positive, below a garden; set with the painted houses in delivery A | builder |
| 7 | Does mission 3 ask *Heard* of both Keepers when lentils come late? | yes: visits and a feast answer for Kesti without a single lentil | builder |
