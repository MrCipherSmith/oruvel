# Families and ages: people born, grown and grown old in the town

Status, 26 December 2026: **taken (`D_families_and_ages`); deliveries A and B are built as far as sections 12 and 13 say, C to E are not.** Sections 0 to
11 are the proposal as it was taken; where the build departs from it, sections 12 and 13 say so. The owner asked for it after 27 years of play in one town: families
made in the town itself, more children where life is good, children who grow up and found families, the old who die, and perhaps
buildings such as a school.

**Measured** means runs of the scripted settler or of a trial of the rule in a throwaway copy of the simulation. **Calculated** means a
small separate calculation of the same age rules, 40 random series, medians. **Guess** means nobody has run it. The settler compares
rules; it does not predict players. All numbers are starting values for a data file.

## 0. In plain words
Today everybody in the town came by the road, nobody is born, nobody grows up. A town that is full stays as it is for ever. That is the
reason why year 27 feels like year 9.

**The proposal: every house knows how many children, grown people and old people live in it.**

- Children are born in houses that have water and food. More are born when a healer calls, the mood is good and there is room.
- When the year turns, everybody is a year older. After six years a child is grown and works. The page says a year ahead how many that
  will be.
- Two young people look for a home of their own. If there is a free place in the town they take it, before any newcomer. If there is
  none within a year, they go down the river to a town that needs hands. That is no defeat: this is how the valley was settled, and how
  the player's own towns were founded.
- The old work no more, but where there are children they mind them, and so free some hands. Later they teach.
- An old person dies in peace. The Chronicler ties the name into the town's cord. There is no scene, no grave, no blame. Children never
  die, and nobody dies of hunger, sickness or fire: such families leave, as today.

**What the player decides:** build homes for the young in time or let them go; how to live through the years with many children and few
hands, and what to do with the many hands that follow; where the healer goes; and, from mission 3, what the children learn.

**No new building.** The Tutor's porch and the School of cords, both planned already, get a second purpose.
**Where it starts:** in a second town that is already won and played on, by the player's own yes. Missions 1 and 2 stay as they are
while they are being won. From mission 3 on it is simply part of the valley.

**What it does not do.** It gives a long game a pulse and one good question a year. It does not spend a purse of 60,000 rings, and it
is no new goal by itself. It should come together with a yearly question of the Council.

## 1. The problem
**Time.** A year is 240 days of 4 seconds: 16 minutes at normal speed, 8 at double, 4 at the fastest. 27 years are 7.2 hours at normal
speed, 1.8 at the fastest. Mission 1 is won after about two and a half years, mission 2 after about six. So most of a 27-year town is
lived after its victory.

**What happens there (measured, Soku Bend, the settler, one town, 28 years).** Won after 6.0 years. From year 8 to 28: 679 to 742
residents in the same 60 houses; nothing new built; 219 to 241 hands for 157 to 172 jobs, about 70 people idle; mood 86 to 89; the
purse grows from 6,811 to 63,781 rings.

Nothing breaks, nothing is asked, nothing changes; a full town stops taking families in, so even the arrivals end. **What is missing:** a reason to look at a house again. News that is about people. A question whose answer shows years later. A town
that remembers. The street already draws a quarter of the people as children, but they are always the same children.

## 2. Three forms
| | A. The town counts | **B. The house counts (recommended)** | C. Every person |
|---|---|---|---|
| What is kept | three numbers for the town | for each house, how many people of each year of life | each person: age, home, parents, partner, trade, name |
| The player sees | one line: children, grown, old | the same for each house; which street is young, which is old; who seeks a home and where from | a life to follow; family trees |
| Decisions | few: a town-wide wave of hands | homes in time and in the right quarter, the healer's round, the porch's reach | the same, plus many small ones about single people |
| State | under 20 numbers | 48 small numbers a house, only filled ones saved: about 20 KB for 3,500 people | about 56 KB, plus names and links |
| Cost a day at 3,500 people | none | about 8 houses a day; once a year some 10,000 additions; far below a millisecond (guess) | small too (guess) |
| Saves, determinism | simple | one new table, own random stream, whole numbers | the same, but many links that can break |
| Hands and houses | no link to a house | births, room and hands follow from the house | the same as B |
| Missions 1 and 2 | untouched if off | untouched if off | untouched if off |
| Work | about 60 files | about 100 files for the core and the page; about 250 for all five deliveries | 300 files or more, new screens |
| Weakness | nothing to point at; it is a graph | people have no face, except one | 3,500 names nobody reads; every pair, parent and loss needs a rule and a line |

**B.** A cannot say where the young live, so a home in time would be no decision about a place. C is not too heavy for the machine but
for the player and the tone: each death is somebody's, and the game must decide who marries whom. B keeps the city as the hero and lets
one single name through (section 5.6).

## 3. The recommended form exactly
### 3.1 The life
| Tunable | Value | Reason |
|---|---|---|
| `grownAt` | 6 years | the gap after a wave of births is felt (96 minutes at normal speed, 24 at the fastest) but the gain comes in the same evening or the next |
| `oldAt` | 30 years | 24 working years: four times the childhood, so a town is never mostly children |
| `youngUntil` | 18 years | 12 years in which a grown person may have children |
| `farewellPerMille` | 4 a month for each year over 29; 3 with a healer | about 6 to 8 old years; the healer gives roughly one more |
| `lastAge` | 47 | the table ends; reached by very few |

A whole life is about 37 of the game's years; in 27 years a player sees three generations. **How it is told:** plainly, once, in the Almanac: *"In this tale a life is shorter than a real one. Otherwise you would never see the
children of the first families grow old."* No age is shown as a number, only child, grown, old, and "grown when the year turns". The
three speakers do not age: they belong to the tale, not to the town.

**Everybody is a year older on the same day**, when the year turns, shortly before sowing: one day of the year becomes important, and
the number of new hands is certain a year ahead.

### 3.2 Births
Once a month, on the day a house is checked anyway. At most one birth a house a month. The chance in a thousand is the number of grown
people under 18 in the house, times the sum of:

| Tunable | Value | The player's lever |
|---|---|---|
| `birthBase` | 8 | water and food at home and nobody sick: without these there is no birth at all |
| `birthHealer` | +3 | the healer calls here |
| `birthMood` | +3 | mood 75 or better |
| `birthRoom` | +2 | a free place somewhere in the town |

Bounds: a house holds at most a quarter more people than its places, and at most two children for five places. The extra ones are
children at home; it is the **young**, not the babies, who then have to move.

**Why the base is as high as it is.** The first calculation let births fill only free places. The full town had no births for 15 years,
then grew old all together, and lost half its hands about year 25. That is the worst mistake this rule can make, and section 6 has a
bound for it.

### 3.3 A home of one's own
- On the turn of the year each house counts who has no place in it: people beyond its places (one child for each eight places is not
  counted), taken from the grown people of the first six years. They are the **seekers**.
- Every day at most one pair moves together to a free place, chosen as for newcomers (water and food first). They go before the
  newcomers. This works in every month.
- Who has found nothing when the year turns again goes "down the river", where hands are needed. The player has had a full year of
  notice, and one hut with its 8 places holds four pairs.
- Families from outside come as today, by mood (40 or better) and by free places.

### 3.4 The old
An old person does no paid work. In a house with children each old person, at most one for each child, frees a quarter of a grown
person's hands (`helperPercent` 25). From mission 3 they teach at the porch (section 4). From mission 5 they remember floods: a town in
which one in ten is old reads the water 5 points better, never above 95 of 100.

### 3.5 Hands
Hands of the town = today's number × how the working share stands to the usual one, held **between 85 and 110 percent**. The working
share is (grown + a quarter for each helping old person) of all people; usual is 68 in a hundred.

- The bounds are the promise: a wave of births is felt, but it can never take more than about one hand in seven. Data can tighten them
  to 95 and 105 for an easy mission.
- Tax and food stay by heads, as today: a town with many children is short of hands, not of rings.
- The page shows this year, the next and the one after: "hands 209, next year 214, then 221". The next years are known from the
  children who are already there, so the forecast is honest.

### 3.6 No spiral down, no growth without end
- Births need a house, and people beyond the places leave after a year, so a town grows only as far as the player builds.
- Hunger and a missing well stop births, but do not touch the old or the hands beyond the bound.
- Only a small and unhappy town that nobody joins shrinks by itself, slowly: about a third in 60 years (section 6).

### 3.7 State
One table (house × 48 years), one column (seekers of a house), and city numbers: rule on or off, the turn of newcomer ages, five counts
of this year and of the last (born, grown up, settled, went down the river, farewells). Own random stream, added at the end of the
list, so that others keep their order. The sum of a house's ages equals its residents; that is an invariant and is checked. Each field
follows `docs/state-field-checklist.md`.
Newcomers bring ages in five fixed patterns by turns: a young pair with children, a pair with an old parent, and so on. They must be
spread: if all were young, the whole town would grow old in one year.

## 4. Buildings and services
| Idea | What it would let the player decide | Verdict |
|---|---|---|
| **Tutor's porch** (planned, mission 3) | each year one mark: what this year's new grown people within reach have learnt. *Fields and water*, *clay and reed*, or *counting and care*. A town where many know a trade does that work faster, up to 15 percent (guess); the skill fades by one part in 24 a year | **earns its place twice.** It is the school of the first five missions |
| **School of cords** (planned, mission 6) | a wider reach, and two trades in one year | keep as planned; the grown-up form of the same choice |
| **Healer's hut, House of healing** (built; planned) | where the round goes: to young streets (births) or to old ones (a longer age) | second purpose. **No midwife's house**: the healer does it |
| Garden for the old | nothing: one places it once | dropped as a building. The old sit by the garden beds and palms that are there |
| Burial place, memory wall | nothing: one is placed once, and the first needs a rite | dropped (5.5). The cord at the Steward's Hall and the planned Standing stone carry memory |
| Children's house | hands for hands: it ties up a hand to free one | dropped: it only soaks up hands |

So a school is answered: yes, and it is already on the list; this gives it a real reason. **New buildings: none.**

## 5. What the player sees
### 5.1 The street
The share of children on the street follows the real one. New are an old man and an old woman, slower, with a stick; they sit at garden
beds. A young pair moving house walks with one bundle, using the figures that arrive today. All of this is picture only.

### 5.2 The house card
> **Мазанка.** Живут девять: двое детей, шестеро взрослых, один старик.
> Двое ищут свой дом. Свободных мест в городе нет.
> *Hut. Nine live here: two children, six grown, one old. Two are looking for a home. There is no free place in the town.*

Below it, only when there is something to do, one line on births: «Детей здесь было бы больше: лекарь сюда не заходит.» (*There would
be more children here: the healer does not come.*)

### 5.3 The town page on the phone (402 × 874)
    +----------------------------------------+
    | Люди                                 × |   sheet, thumb closes it
    | Город молодой. Рук скоро прибавится.   |   one sentence first
    | Дети      ▓▓▓▓▓▓░              124     |   three bars, picture + word + number
    | Взрослые  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓   425     |   (never colour alone)
    | Старики   ▓▓▓▓▓                103     |
    | Руки   сейчас 213 → 218 → 221          |   this year, next, the one after
    | Вырастут к новому году:        26      |
    | Ищут дом:                      14      |
    | [ Показать, где они живут ]            |   48 px high; lights up the houses
    | За прошлый год                         |
    | родились 25 · выросли 26 · простились 15|
    +----------------------------------------+

### 5.4 The words
The Herald speaks at most once a month about people, and joins what happened. No numbers in voiced lines. All are drafts.

| Moment | Russian | English |
|---|---|---|
| First child (Herald) | «У нас родился ребёнок. Первый, кто не пришёл сюда по дороге. Соседи уже спорят, на кого похож.» | "A child is born here. The first who did not come by the road. The neighbours already argue whom it takes after." |
| A year of coming of age | «Год повернулся, и вчерашние дети просят настоящую работу. Мотыги им уже по росту.» | "The year has turned, and yesterday's children ask for real work. The hoes fit them now." |
| Seekers | «Молодые смотрят на пустое место у дороги и шепчутся. Им бы свой дом.» | "The young look at the empty ground by the road and whisper. They could do with a home of their own." |
| They go | «Молодые ушли вниз по реке, туда, где нужны руки. Узелок им собирали всей улицей.» | "The young have gone down the river, where hands are needed. The whole street packed their bundle." |
| Farewell (Chronicler, once a year) | «В этом году мы простились со стариками. Имена я вплела в шнур города. Он стал длиннее, и это хорошо.» | "This year we said farewell to some of our old ones. I tied their names into the town's cord. It is longer now, and that is good." |
| The offer to a won town (Council) | «Город стоит крепко. Значит, пора ему растить своих. Совет больше не будет считать только тех, кто пришёл.» | "The town stands firm. So it is time it raised its own. The Council will no longer count only those who came." |

### 5.5 The dead
Children play this game, and so do people of every faith. So:
- only the old die, in peace, at home; it is said once a year, in one sentence by the Chronicler, never as an alarm;
- never a body, a grave, a mourning walk, a reason, a number in a voiced line, or a word on what comes after;
- never linked to something the player did wrong. The healer gives longer years; the lack of one is not called a cause;
- the act of memory is the game's own and already in the story: a knot in a cord. It is no copy of a real rite;
- the year's card says «простились» (*said farewell*), with the number small, among the other numbers;

**This needs the owner's yes.** The story bible says today: "Nobody ages on screen" (section 3) and "No cruelty and no death shown or
reported. People leave a town; they do not die in a line" (section 6). Proposed new words:

> *Section 3:* The three speakers do not age. The people of a town do, told as child, grown and old, never in numbers.
> *Section 6:* No cruelty. No death by violence, hunger, fire, sickness or neglect; such families leave. The one
> exception: the old of a town die in peace. It is said once a year, by the Chronicler, as names tied into the cord.

The PRD lists "Individual resident lives beyond a generated name and role; family trees; ageing" as out of scope. Proposed: "… *Ageing
is counted by house (families-and-ages.md); there are no single lives and no family trees.*"

### 5.6 One name
The first child born in the town gets a name: the player picks one of three or lets the family choose. The Chronicler mentions it a few
times in a life: grown, a home of its own, old, in the cord. One thread, no more. It ties in with the **name cords** of mission 6. The
names must be invented and go through the naming check. Nobody else is named.

**The year's end.** The year's card gets one row (born, grown up, settled, went down the river, farewells). The cord at the Steward's
Hall grows a length about every seventh year, four lengths in all.

## 6. Numbers
### 6.1 Sixty years (calculated)
Sizes: 19 huts with 152 places, 27 cottages with 297, 43 courtyard houses with 602. *Good*: mood 88, a healer everywhere. *Ordinary*:
mood 65, a healer for three houses in five. *Bad*: mood 35, no healer, and nobody comes from outside after year 5. Without the rule the
town would hold its places for ever, with the hands in the column "today", and no births or farewells.

| Town | Residents, year 10 / 30 / 60 | Children / grown / old, year 30 | Hands, year 10 / 30 / 60 (today) | Born / farewells, year 30 | Young who left, year 10 / 30 / 60 |
|---|---|---|---|---|---|
| 150 good | 174 / 164 / 167 | 26 / 99 / 41 | 55 / 46 / 50 (47) | 5 / 6 | 4 / 1 / 1 |
| 150 ordinary | 172 / 161 / 162 | 19 / 99 / 44 | 55 / 46 / 50 (47) | 4 / 7 | 3 / 0 / 0 |
| 150 bad | 171 / 136 / 109 | 16 / 80 / 40 | 56 / 37 / 33 (47) | 3 / 6 | 3 / 0 / 0 |
| 300 good | 329 / 318 / 321 | 56 / 194 / 70 | 111 / 94 / 99 (95) | 11 / 12 | 7 / 1 / 2 |
| 300 ordinary | 327 / 313 / 315 | 42 / 198 / 72 | 112 / 97 / 101 (95) | 8 / 13 | 6 / 0 / 1 |
| 300 bad | 324 / 271 / 263 | 36 / 169 / 65 | 113 / 81 / 86 (95) | 7 / 13 | 5 / 0 / 0 |
| 600 good | 664 / 644 / 647 | 126 / 379 / 140 | 224 / 193 / 203 (198) | 25 / 22 | 16 / 4 / 7 |
| 600 ordinary | 658 / 632 / 639 | 94 / 391 / 142 | 228 / 197 / 208 (198) | 19 / 23 | 13 / 1 / 2 |
| 600 bad | 653 / 609 / 635 | 89 / 379 / 142 | 227 / 190 / 215 (198) | 17 / 22 | 2 / 0 / 2 |

**The lowest year of hands** against today's full town: 90 to 94 percent in good and ordinary towns (worst single series 85), about
year 26 to 31, when the founders are old together. In bad towns 94 percent at 600 people, 80 at 300, 68 at 150; the worst series at 150
fell to 36, because the people themselves were fewer.

**A town that builds one house whenever half a house of young people seek one** (good conditions): 600 people become 1,067 by year 20,
1,416 by year 30 and 3,276 by year 60. About 3 percent a year, all of it by the player's own building. So families can carry growth as
well as arrivals do, and stop when the player stops.

### 6.2 In the real simulation (measured on a trial of the rule, thrown away afterwards)
**A won Soku Bend, the rule on from the first new year after the victory, 26 more years (two towns).** Residents 729 to 782 in one, 665
to 824 in the other; children about one in five; hands 235 to 270 and 226 to 294 for some 160 to 195 jobs. Born 772 and 866, farewells
256 and 198, moved into a home of their own 401 and 398. Mood 83 to 89. The second town had 8 months of hunger in all those years; its
twin without the rule was not run that long, so whether the extra mouths caused it is open.

**Two honest findings.** Only **one and six** young people left for want of a home in 26 years, because houses there fall and rise a step
now and then: the fall sends families away, as today, and the young take the freed places. So in such a town the pressure to build
hardly shows, and the Council's question must make it. And the purses still grew, to 81,000 and 64,000 rings.

**Mission 2 from its founding, only to know what would happen** (medians of 10 towns, without → with the rule):

| End of year | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Residents | 85 → 85 | 192 → 202 | 229 → 257 | 340 → 377 | 482 → 520 |
| Hands | 25 → 28 | 61 → 70 | 73 → 89 | 108 → 131 | 153 → 181 |
| Purse | −69 → −82 | 48 → 71 | 135 → 136 | 141 → 154 | 311 → 475 |

Victory after 5.85 → 5.5 years; months in debt up to the victory 16 → 15.5. So it does no harm to a sound town; it makes it a little
easier, since newcomers are mostly grown. **It does not save a poor one.** Four towns of huts were lost in both cases or as good as
lost, a year or so later with the rule, and longer in debt. Four towns that fill every lot at once stayed in debt in both. **As
proposed, the effect on the first five years of mission 2 is none at all, because the rule is off.**

## 7. Where it comes in
| Town | What happens |
|---|---|
| Mission 1, Naveth | nothing. It teaches water, food and the flood. A won Naveth may follow later, if the rule is liked |
| Mission 2 until it is won | nothing. Its trouble today is hands and debt in years 1 to 3; it needs no second one. Hash unchanged |
| **Mission 2, won and governed on** | **here first.** A card on the victory panel and, for towns won long ago, once when the town is opened: "Let the town raise its own." The yes is a recorded command, as with the caravans of own towns, so replays stay true. A no can be changed later |
| A second town still not won after year 12 | the same offer, but only after a measurement on poor towns of that age: the trial on towns of huts (6.2) gives no reason to expect help |
| Mission 3, Tehal | on from the founding, without a lesson of its own. The mission's one idea is that the same hands are asked for twice; children are the quiet third asker. The porch's yearly mark is the only new control |
| Mission 5, Orrin Marsh | memory: Nehiru, the Standing stone, the old who remember floods |
| Mission 6 | School of cords; name cords |

**Tying it to the Keepers and feasts.** Kesti (growing things, hearth, health) may add to births through a bond, Nehiru may look after
the cord at the turning of the year. Both wait for the Keepers' own design; nothing here depends on it. No Keeper decides who is born
or who dies. The young who go down the river are the story's own spine. Later the next town's first families may be "from Soku
Bend": a line only, no rule.

**Towns in progress and saves.** A town gets its ages when the rule is switched on: about 17 children, 68 grown and 15 old in a hundred, spread by turns
over houses and years, and dealt so that the hands of the first day equal today's. (The trial began 6 percent higher; the build must
close that.) The save version rises one step; the next free number today is 18, and whoever merges first takes it. Older towns load with
the rule off and an empty table.

**The Council's question.** The yearly question exists in mission 1 and is off in mission 2. For a governed Soku Bend it gets a new
kind: *"Homes for all who come of age this year?"* A yes and a year in which nobody had to leave pays rings and a bead on the Council's
cord. This is what makes the rule a game, and it belongs to the same round.

## 8. Build plan
Each delivery can be merged alone and leaves the game whole. Sizes are guesses from past mechanics (wear and sickness: 105 files, 3,500
lines; caravan: 161 and 7,800).

| | Delivery | Size | Pictures | After |
|---|---|---|---|---|
| **A** | The rule: table, year's turn, births, farewells, seekers, hands; the command and the offer in a won Soku Bend; People page and house card; migration | large: 90 to 110 files, 3,500 lines | 3 signs (child, grown, old) | the owner's answers |
| **B** | The street and the words: real share of children, old man and old woman, moving pair; Herald, Chronicler, year's card; the cord at the hall; the first child's name | middle: 50 files | 2 figures, 4 lengths of cord, 1 stick, 3 to 9 name proposals to check | A; pictures and text can begin beside A |
| **C** | The Council's question about homes, in a governed Soku Bend | small: 25 files | none | A; beside B |
| **D** | The porch teaches: yearly mark, three trades, their effect; on from the founding in mission 3 | middle: 45 files | 3 signs of the trades | A and mission 3's porch |
| **E** | Memory: Standing stone, Nehiru, floods remembered | small: 25 files | none beyond those planned | the Keepers, mission 5 |

**A, B and C are the first round.** Without C a 27-year town would be livelier, but still without a question. Pictures: 3 signs, 2
figures, 1 stick and 4 cord lengths in A and B (ten), 3 signs in D: thirteen in all.

**Tests**
- The sum of ages equals the residents every day, also after a fire, a fall, a demolished house.
- Rule off: the recorded towns of missions 1 and 2 keep their hashes to the last tick. Rule on: same seed and commands, same hash;
  saving and loading in the middle of a year changes nothing.
- Nobody under `oldAt` ever dies; no birth in a dry, hungry or sick house; no seeker leaves before a full year.
- The forecast of new hands equals what comes, as long as no family leaves. The year's turn at 3,500 people stays in the day's budget.
- No line has a number, a blame or an age; Russian plural forms for each count.

**The settler's bounds** (10 towns with the rule and 10 without; 30 years; also the two hut-poor kinds of town)

| Bound | Value |
|---|---|
| Day of victory in missions 1 and 2 | unchanged (rule off) |
| Hands, any year, against the same town without the rule | never under 85 percent, median of the lowest year at least 90 |
| Towns lost, months of hunger or of debt after switching on, beyond those without the rule | none |
| Residents of a full town that builds nothing, year 10 to 30 | within 85 and 115 percent of its places |
| Children in any year after the fifth | 10 to 30 in a hundred |

## 9. Weighed and dropped
- **Births only in free places**: the full town dies out in one wave (3.2).
- **Hands straight from ages, without bounds**: a third fewer hands in a bad year; a town could fall through no act of the player.
- **Death by hunger or sickness**: cruel, against the story, and the leaving families already say it.
- **A lever "more children / fewer children"**: a steward does not decide that. Good conditions do.
- **Marriages, partners, sexes in the rules**: nothing in the city needs them. The card says "two" or "a pair", no more.
- **A slower life** (childhood 12 years): nobody would see a second generation. **A faster one** (3 years): no gap to live through.
- **Switching it on in a running mission 2**: it changes the victory and mends nothing there (6.2).

## 10. Risks
1. **It may be only a graph.** In the trial a rich town that ignored its young lost almost none of them (6.2). The Council's question
   is the answer; the owner's first evening with A and C must show whether it is enough.
2. **Year 26 to 31.** The founders grow old together. The bounds hold it, but the player will see a dip with no fault of their own. The
   page must name it two years before.
3. **Tone.** One wrong line about the dead spoils it for a child. Every such line is read by the owner first.
4. **Crowded houses.** Some 5 to 14 percent more people than places. The card must not call that an error.
5. **A small unhappy town** shrinks. It would be stuck today as well, but now it looks like the rule's fault.
6. **Mission 3 is full already.** If its playtest shows too much, the porch's mark moves to mission 4; the ages can stay.

## 11. Questions for the owner
1. **May the old die in this game?** It would be said once a year by the Chronicler: names tied into the town's cord. No scene, no
   graves, never children. *Recommended: yes.* Otherwise the old "go to live with their kin", which sounds kinder but makes everybody
   ask where they went.
2. **May it begin in your second town after its victory, by a button "Let the town raise its own"?** Missions 1 and 2 stay as they are
   while they are being won. *Recommended: yes.* A second town still not won after year 12 could be asked too, once that is measured.
3. **Is this the right pace?** Six years a child, then twenty-four years of work, then old age: three generations in your 27 years.
   *Recommended: yes*, and to be judged after an evening of play.
4. **Shall young people without a home leave after a year?** That is the one thing that presses you to build. *Recommended: yes, told
   as an honour and not as a loss.* In the trial it was rare; the Council's question makes it matter.
5. **Shall the first child born in the town have a name, chosen by you?** The only named resident, met again a few times in its life.
   *Recommended: yes, and no names for the others.*

## 12. What is built and what was measured (delivery A)
### 12.1 Built
- **Data**: `packages/content/data/families.json`, every number a tunable with its reason; the line `families` in a mission file says from
  when a town has the rule (`founding`, or `offer` with `afterYears`). Mission 1 has none, mission 2 offers it, no mission has it from
  its founding yet.
- **Rules**: `packages/sim-core/src/systems/families/`: ages of each house, a month (farewells, then at most one birth), the turn of the
  year, one pair a day into a free place, hands within their bounds. The order `raiseFamilies` is recorded and replayed like any other.
- **State and saves**: save version 19. City numbers are stored with their names, so the next deliveries need no new version. A town without the rule
  keeps the section out of its hash: the golden replays hold to the last tick.
- **What the player sees**: a card of the Herald, the offer on the first page of the town's sheet with what it brings and what it asks, one
  button; afterwards children, grown, old and who looks for a home, on the same page. In the Herald: the beginning, the first child,
  and at the turn of the year one line each for who came of age, who left and whom the town said farewell to.
- **For the next deliveries** the view has more than is shown: the hands of this year and the next two, who comes of age in one and two years, the
  houses with seekers, free places, the counts of both years (`view.families()`), and for a house its ages, its seekers and what
  holds births back (`view.houseFamily()`).
- **Tools**: `pnpm --filter @rc/settler families` (with and without the rule), `families-scenes`, `pnpm shot --families`.

### 12.2 Where it departs from the proposal
| Proposal | Built | Why |
|---|---|---|
| food by heads, as today (3.5) | a child eats half (`childEats` 50) | measured on towns that live from harvest to harvest: with full rations 17 percent more months of hunger after the yes (159 to 186, ten towns with too many workshops), with half 3 percent (159 to 164) |
| own random stream at the end of the list (3.7) | four words of its own in the section | the list of streams is in the hash of every town; a longer list would change them all |
| the page People and the house card with three signs, in A | three lines on the first page of the sheet; the card of the house later, with the pictures of B | this delivery was to have no window or picture beyond what the yes needs |
| the pair walks with a bundle | they are there at once | a picture, so delivery B |
| not said | the last who could look after the children of a house does not take leave | else a house of children alone |
| not said | a house that falls a step may keep the people it was allowed to be crowded with | else every fall sends the children's families away |
| offer on the victory panel | on the town's sheet, with a card | the sheet is there for towns won long ago and for towns not won |

### 12.3 Measured with the real rules
The settler plays the same town twice, with and without the yes. "Hunger" and "debt" are month ends after the yes, summed over the towns.

| Towns | Lost | Hunger | Debt | Residents at the end, median | Hands at the end, median | Lowest year of hands against the twin, least / median |
|---|---|---|---|---|---|---|
| **Won**, shipped plan, 10 towns, 30 years, yes in year 6 or 7 | 0 → 0 | 18 → 11 | 0 → 0 | 736 → 801 | 238 → 269 | 84 % / 98 % |
| **Won**, highest tax, 5 towns, 24 years | 0 → 0 | 0 → 0 | 0 → 0 | 730 → 785 | 236 → 261 | 95 % / 100 % |
| **Poor**: too few lots, 10 towns, none won, 24 years, yes in year 13 | 0 → 0 | 0 → 0 | 567 → 525 | 223 → 246 | 68 → 76 | 84 % / 91 % |
| **Poor**: four times the workshops, 10 towns, 24 years; 2 won, 8 asked in year 13 | 0 → 0 | 159 → 164 | 469 → 449 | 304 → 337 | 93 → 113 | 87 % / 99 % |
| **Dying**: every ring in lots, 3 towns, offered after 5 years for the trial | 3 → 3 | 15 → 21 | 269 → 270 | 0 → 0 | 0 → 0 | not judged |
| **Dying**: huts only, 3 towns, offered after 4 years for the trial | 3 → 3 | 300 → 300 | 298 → 298 | 0 → 0 | 0 → 0 | not judged |

**After 12 years, not won: it finishes off no poor town.** No town that lived was lost by it, debt is a little shorter, hunger 3 percent
longer: five months over ten towns, six of them in one town that had a quarter more people for it. The worst towns (every ring in
lots, huts, the highest tax kept) are gone by year 5 to 14 whether they are asked or not, so the offer never reaches them; asked early
for the trial, they lived as long or up to a year longer.

**Against the bounds of section 8.**
- Kept: no more towns lost; no more debt; children 14 to 29 in a hundred in living towns from the fifth year on; hands at the yes within 2 percent.
- Missed by a hair: "hands never under 85 percent of the twin". Two years stood at 84: once where houses fell a step in both towns,
  but some years earlier in the one with the rule; once in a town of 220. The rule's own bound (85) held; the twin had more people or was in a better year.
- Missed: residents within 85 to 115 percent of the places. The median is 105 to 108, but one year in fifty to a hundred stands
  higher, up to 124, right after houses fell a step; poor towns with empty lots stand below 85, with or without the rule.
- Hunger: five months more in poor towns, seven fewer in won ones.

**The weak side, clearer than in the trial: nobody had to leave.** In 35 living towns with some 570 years of the rule not one young person went down
the river. Farewells and houses that rise free the places, and houses hold a few people too many. So a settler that builds as always
never feels the press of 3.3. Delivery C, the Council's question, has to make it felt; if that is not enough, `childPlaces` and
`crowdPercent` are the two numbers to tighten.

## 13. What is built of delivery B (`D_families_street`)
### 13.1 Built
- **The street.** In a town that raises its own, the children among the townspeople are as many as the houses really have, and so are the old: a grey-haired man
  or woman, a cloth over the shoulder, with a stick. They walk slowly, go to a garden, a neighbour or a talk near home, and do no work. At a garden they sit.
- **The moving pair.** When a pair finds a home, two people with a bundle walk from the old door to the new one.
- **The card of a house** says how many children, grown and old people live there, who looks for a home and whether there is a place, and the one thing that keeps
  children from being born.
- **The first child's name.** Three names to choose from, or the family decides; after a year it decides by itself. The Herald speaks of that person a few
  times more: grown, in a home of their own, old, and at the end in the town's cord or gone down the river.
- **The past year** on the first page of the town's sheet: born, grown up, found a home, went down the river, said farewell.
- **The cord at the Steward's Hall**: one length after the first year, one more every seven, four at most.

### 13.2 Where it departs from the proposal, and what is a guess
| Proposal | Built | Why |
|---|---|---|
| a card of the year | a row "In the past year" on the first page of the town's sheet, without a card | messages have one place now; a card more at the turn of the year would push out the ones that ask something |
| the first child is one person | a year of birth and a name. Nobody is followed from house to house | the rule counts people by house and age. "Grown", "old" and the farewell are told by what happens to people of that year; when two of one year live, it is not known which one it was |
| nothing said | a town whose first child was born before this delivery is asked for a name at its next birth | else the towns already played would never see it |
| old people on a bench | a low seat of reed that is there while they sit | a bench as a building would be a new thing in the rules |
| the cord hangs at the hall | on a frame on the roof of its porch | under the roof it cannot be seen from above; in the court it stood among the palms |
| the pair | drawn as an arriving family is drawn, eight pairs at most at one time | figures that exist |
| the hands of the next years | still only in the view, not shown | belongs with the porch, delivery D |

The pace of the old, their errands and shares, the year of waiting for a name and the lengths of the cord are guesses. No person has played it, no real phone was at hand, and the new
lines have no voice.
