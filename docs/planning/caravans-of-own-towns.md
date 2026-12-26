# Caravans of the player's own towns, and guests from far

Status, 25 December 2026: **approved by the owner; the choices are in section 11. All three deliveries are built, and Naveth's caravan buys household ware since** (`D_naveth_caravan`, `D_soku_bend_caravan`, `D_far_guests`, `D_naveth_buys_wares`; sections 14 to 17 say where they differ from this page). The owner's wish (`D_caravans_of_own_towns`,
roadmap M3-43): between the towns the player has finished, caravans go from time to time and trade; more rarely one comes
from a far country with another culture. The visiting caravan of mission 1 is live (`D_visiting_caravan`,
`visiting-caravan.md`), and its walker, state, shop and ledger line are reused. A page in Russian for the owner:
`caravans-of-own-towns-ru.md`.

**Measured** means runs of the scripted settler with a rough form of the rule in a throwaway copy of the simulation; no
file of the game was changed. **Guess** means nobody has run it. Every number is a provisional starting value for a
data file. The settler is not a person: its runs compare rules, they do not predict players.

## 1. The proposal in short

1. **Naveth's caravan calls on Soku Bend** twice a year, in Sprout and in Thresh, from Sprout of year 2. It sells barley
   at 4 rings, 60 units at most a visit; the first 20 are a gift. It buys nothing: pots and baskets go to Naveth by the yearly
   order, as now.
2. **The rules never look at the finished town.** The terms stand in the data of the mission that is visited and are
   copied into the new town when it is founded. The finished town gives **words**: one line from home on the card.
3. **What goes back** is a second delivery: once Soku Bend is won, its caravan calls on a Naveth that is governed on.
4. **Guests from far lands** come once in 3 to 5 years, from year 3 of mission 2 on, with one small choice.

Points 1 and 2 are the first delivery: 2.5 to 3.5 sessions (section 9).

## 2. Who sends to whom

| | Proposed | Why |
|---|---|---|
| Mission 2 | Naveth sends to Soku Bend | the campaign is one line, so whoever plays mission 2 has finished mission 1. Naveth makes one thing, barley, and Soku Bend grows little else to eat |
| Mission 1, after Soku Bend is won | Soku Bend sends to Naveth (delivery 2) | a won town can be opened and governed on (`D_continue_the_story`); without this the road goes one way only |
| Mission 3 | Soku Bend and Naveth, one visit each a year | Tehal has no trade of its own (PRD 8.7). At most **two** towns call on a town, named in its mission's data: a caller a month would be a chore |
| From mission 4 on | own towns stand on the Valley Map beside the six partners; their route costs nothing to open | there trade has routes, quotas and standing policies (M3-11 to M3-13). A second system beside them would do the same thing twice |

**When.** The months of mission 1: Sprout (month 5) and Thresh (month 9). The settler's towns went hungry in Stem, Ear
and Sickle, before the harvest: Sprout comes just ahead of it, and in Thresh one knows how the harvest was. 24 days of waiting,
48 of standing, 50 residents, a sound granary on a road, nothing burning: as built.

**One condition must change.** Today no caravan comes while a month of hunger is counted. A caravan that brings bread has to
come just then, so for a caller who sells food that condition falls away. Fire and thirst still keep it off.

**Set aside.** *Every finished town sends to every later one*: seven callers in Sarhavel. *Once a year*: in Sprout alone
hunger fell from 17 months to 14 (20 towns, measured), with Thresh as well to 6. *Sprout and Dust*: 22 months, but 16 of them in one
town that emptied, so the runs do not decide it; buying after the Reading is also the lesson of mission 5. *Towns that run side by side while the player is
away*: the next section.

## 3. Where the finished town's state is taken from

**Recommended: the rules take nothing from it; the words take two facts, noted at the victory.**

The browser already keeps a note `campaign.won` beside the saves (`apps/game/src/campaign.ts`), written on the victory and again
whenever a won town is opened. It gets a neighbour, `campaign.towns`: for each won mission the **year of the victory** and the
**residents** at it. These are two of the four facts of the campaign cord (PRD FR-MISS-11: name, years, residents, kept
promises), so M3-41 finds its first strand tied.

| Case | What happens |
|---|---|
| Several saves of Naveth, or it was won twice | the latest victory stands in the note. It changes a sentence, so nobody has to win again for a better one |
| The town is played on after the victory | the note stays as it was at the victory |
| The save is lost or deleted | the note outlives it, as `campaign.won` does |
| Won before this feature | the note is made when the town is opened again: its save holds the day of the victory, and its annals the residents at that month's end (a save older than the annals gives the year alone). Not opened: the general lines, which need no fact |
| "Clear all data", another device, `?missions=all` | no note: the caravan comes all the same, with a general line |
| A Soku Bend already in progress | the migration gives it the terms, as mission 1 got its caravan with version 14; its first visit is the next Sprout or Thresh |

**Determinism.** The terms are mission data, copied at the founding into `systems.visitors` as today. A replay needs the
mission, the seed and the commands, nothing else. The two facts are copied **once**, at the founding or the first time a
town in progress is opened, into the interface section of the town's own save (where the camera and the Herald's log are;
not simulation state, not hashed). So an exported town takes its words along, and no town reads another save while it runs.

**Why not the state of the town itself.** Three reasons:

- *It is decided.* `D_campaign_arc`, PRD PD-23 and FR-MISS-11 carry no figures over; `docs/story/campaign-arc.md` gives the reasons: "a weak
  player gets a harder campaign, replays become grinding, eight balances depend on each other".
- *It would measure the calendar, not the steward.* Barley in the granaries on the day of the victory, 12 towns each
  (measured): 172 (from 90 to 240) in the shipped plan, 96 (76 to 226) guided, 211 (94 to 477) spending all at once, 204 (61 to
  327) without a watch post. The two careless plans hold *more*, not less. Late in year 6 the same
  shipped towns hold 0 to 514.
- *There is nothing to choose from.* Naveth stores one good, and the residents at the victory are 250 to 257 for everybody.

This replaces the sketch in `visiting-caravan.md`, section 6 ("up to three goods the town had most of"), and the similar line of
`D_caravans_of_own_towns`; both were marked as proposals.

**Set aside.** *The load follows the town* (40, 60 or 80 units by what it was at the victory): possible, because the shop then only
gets another number. It needs a start parameter in the save and the replay, a rule for each row of the table above, and
a balance that holds for all three loads: about 1 session more. It is offered to the owner (section 11). *Terms given by a
command on every visit*: only needed where a town already stands when its caller appears, which is delivery 2.

## 4. What Naveth brings, and what goes back

| | Proposed | Why |
|---|---|---|
| Good | barley | the only thing Naveth makes |
| Price | 4 rings, the base price | the PRD's import price is 140 % (5.6, so 6). Between two towns of one steward nobody earns on the other, and it still stands above the 3 at which barley is bought (FR-TRAD-06) |
| Load | 60 units a visit | 60 people for a year, a tenth of what the finished town eats: help, not a supply to build on. Of 61 purchases of the settler 12 took all of it (measured) |
| Gift | the first 20 units of the first visit | a neighbour does not come with a bill first. About two months of bread for the hundred people who live there then |
| Limit in the shop | "All" stops at what the town lacks until the next harvest | the most important line of this page: see section 5 |
| Purse | none is shown | they buy nothing, so their rings limit nothing |

**What goes back: Naveth's order, unchanged.** It stays the only buyer of pots and baskets, once a year, 8 rings a basket and
9.6 a pot. The two make one circle that the player can see: the wares go down the river to Naveth, barley comes up the
road, and rings go both ways. The card of the caravan says how the order stands, in words that are there already.

**Set aside.**

- *The caravan also buys pots and baskets.* The same 40 baskets would have two buyers. The question of the order, "sell or
  keep", would become "sell to whom", and an order could be answered "none" at no loss.
- *Barley against wares, without rings.* A second price for a basket, which has to be compared with the order's.
- *All of it a gift.* Measured (60 units, once a year): no hunger in 20 towns, and no earlier victory. But a thin
  year is a trouble a steward can prepare for, and a gift every year answers it in their place.
- *Dates and donkeys as in mission 1.* They are Imrel's wares and not Naveth's; mood and hands have their own means in mission 2.
- *Barley on the Council's loan.* Measured (up to 250 rings into the loan, 40 towns): no hunger at all and 39 wins, but one town went
  past the debt limit, left wages unpaid and emptied; with few fields 3 of 20 towns did not win, against 1 of 20 without the loan. The
  shop sells for rings one has, as in mission 1.

## 5. What it does to the balance of mission 2

**How it was measured.** The shipped plan of mission 2, at most 10 years, ended by the victory. "To need" buys in Sprout and Thresh what is
missing until the harvest and keeps the settler's reserve of rings; "everything" spends the whole purse on the load. **The
control is a caravan that comes and is not traded with**, not a town without one: the drover takes a place in the list of
walkers, carters may then go in another order, and over years the town takes another way. In 20 towns the victory
moved by 97 days earlier to 214 later through this alone, and once by 1,045. So a median of 20 towns is good to about 50 days,
and a single town proves nothing.

| Two visits a year, 60 units at 4 | Towns | Won | Median day (latest) | Towns with hunger, months in all | Spent on barley, median (most) | From the order, median |
|---|---|---|---|---|---|---|
| no caravan at all | 40 | 38 | 1,428 (1,954) | 17 towns, 32 | 0 | 848 |
| nobody trades (control) | 40 | 38 | 1,460 (2,304) | 17 towns, 37 | 0 | 890 |
| **to need** | 40 | 38 | 1,454 (1,824) | 5 towns, 10 | 66 (748) | 928 |
| everything, always | 20 | **15** | 1,880 (2,215) | 5 towns, 21 | 2,396 (2,932) | 1,216 |
| a gift of 20 each time, nothing for sale | 20 | 20 | 1,490 (1,680) | 2 towns, 3 | 0 | 912 |
| everything, at 6 rings | 20 | **10** | 2,021 (2,259) | 8 towns, 68 | 2,631 (3,540) | 1,156 |

The median counts the towns that won. The rows of 20 towns are to be compared with the first 20 towns of the control (all
won, median 1,461, 10 towns with hunger, 22 months). Three harder cases, 20 towns each, control against "to need":

| Case | Won | Median day | Towns with hunger, months in all |
|---|---|---|---|
| two low floods, years 2 and 3 | 18, 19 | 1,493, 1,538 | 13 towns, 48; 6 towns, 11 |
| too few fields (110 % of the need) | 18, 19 | 1,394, 1,429 | 9 towns, 29; 7 towns, 25 |
| the order is never answered | 18, 17 | 1,681, 1,681 | 7 towns, 27; 4 towns, 9 |

**What it says.**

- **Hunger: about a quarter of the months. The day of the victory: unchanged.** That is what the caravan is for: a net under a
  thin year, not a shorter mission. It does not replace fields: with too few of them it hardly helped (29 months against 25, and one
  town that bought still emptied). The purse at the end is 905 rings against 790 (medians), within the noise.
- **Buying all one can is the worst mistake mission 2 would have**: a quarter of the towns no longer win, and the
  others need 420 days more. The rings are missing for lots and workshops, as with bread in mission 1. So the shop must not lead
  there. "All" stops at the need; beyond it the row warns, as a sale below the reserve does ("the granaries last until the harvest
  without it"); and the warning of a low purse, which exists, holds here too.
- **Most visits end without a deal.** The settler bought on 61 of 437 visits, and 15 of 40 towns never did. This is why the
  line from home matters: six times in seven it is all that the visit gives.
- **Naveth's order keeps its point.** The settler sent as much of it a year with the caravan as without (24 units and about 190 rings
  a year), and in the median town the order brings more than ten times what the barley costs.
  Without the order the settler wins 220 days later, and the caravan makes up for none of it.
- **A small gift does as much against hunger as the sale** (20 towns only). The sale is recommended because the owner's wish is
  trade and because it leaves the choice with the player, not because it measured better. If the shop turns out to be a chore,
  the gift alone is the simpler rule: it is option (b) of decision 2.
- **No knot gets cheap.** Year in Store asks for ten months of bread for everybody, 500 units and more in a grown town; 120
  a year do not tie it.

**Not measured:** a person who builds houses ahead of the fields, for whom the caravan should matter more; the sale
and the gift of the first visit together; the warning in the shop, which the settler does not read.

**Bands for the built rule** (40 towns, both columns with a caravan): wins to need no fewer than in the control less 2; the median
within 5 % of it (73 days), the band that roadmap task M3-41 sets for a bundle; months of hunger at most half; the order's rings within
10 %.

## 6. How it feels

**Name.** "The caravan from Naveth" («Караван из Навефа»). It has no personal name and no speaker of its own: the card is
the Herald's, written and not spoken (no figure in a spoken line). Its people are carters; the steward is «вы».

**Look.** The drover's body and walk with the clothes the player knows from Naveth's fields: the straw hat and the plain tunic, no
cape, no ringed staff, no accent colour (`D_caravan_figures`: an accent means a service of the town). Two donkeys as now, with sacks
in place of jars. At a glance: the cape is Imrel, the straw hat is home.

**One line from home** on each visit, under the news that the caravan stands there. It is chosen from the town's seed and the number of the visit,
so a town opened again shows the same one, and none repeats until all have been told. Rules: true for every Naveth that was won, never
an order, never blame, a figure only from the note. The Herald's voice is dry; the warmth is in what is mentioned.

| | Russian | English | Needs |
|---|---|---|---|
| 1 | Навеф кланяется. Ячмень ваш, пыль дорожная. | Naveth sends its regards. The barley is yours, the dust is from the road. | nothing |
| 2 | В Навефе вас помнят. Комары тоже. | They remember you in Naveth. So do the mosquitoes. | nothing |
| 3 | Житница стоит там, где вы её поставили. Спорили, не передвинуть ли. Поленились. | The granary stands where you put it. There was talk of moving it. Nobody could be bothered. | nothing |
| 4 | Спрашивают, не прислать ли ещё ячменя. У Навефа на всё один ответ, зато сытный. | They ask whether to send more barley. Naveth has one answer to everything, but it is a filling one. | nothing |
| 5 | Ваши корзины хвалят. В одной уже спит кошка. | They praise your baskets. A cat has already moved into one. | an order with baskets was sent |
| 6 | Когда вы уезжали, жителей было {count}. С тех пор считают реже: Нелиму уехала с вами. | There were {count} residents when you left. They count less often now: Nelimu went with you. | the note |
| 7 | Навеф встал на ноги в год {year}. Там говорят, что сразу так и думали. | Naveth stood on its own feet in year {year}. They say they knew it all along. | the note |

The gift, on the first visit: «Первый мешок без колец. Велели не спорить.» / "The first sack is not for rings. We were told not to
argue."

**A player without a finished town** sees the same caravan with lines 1 to 5. Nothing is greyed out and nothing says "you
have not won this". In mission 1 nothing is new until Soku Bend is won. Whoever ignores the caravan loses nothing.

**What the card and the shop say.** The card: «У житницы стоит караван из Навефа.» with "Trade". When the bread lasts, it says so in the same
breath («До жатвы хлеба хватит, можно просто поздороваться.» / "The bread lasts until the harvest; a greeting will do."), so that
no player opens the shop out of duty. In the shop there is one side, "We buy", with one row; the empty side is not drawn.

## 7. What goes back: Soku Bend calls on Naveth (delivery 2)

When mission 2 is won and the player opens a won Naveth, a caravan from Soku Bend takes the visits of **Sprout**; Thresh stays with
Imrel. The calendar of ten months has no room for a third visit: a visit with its waiting and its way home takes four.

- **It buys barley at 4 rings**, the price Naveth asks of Soku Bend, out of a purse of 150 that does not grow. Imrel's in Thresh
  still grows to 300. A late Naveth then trades for 450 rings a year at most, and not for 600.
- **It sells pots**, by the rule of the dates: 10 rings a crate for 20 residents, +10 mood for 48 days. Mission 1's houses ask for no
  pots, so they enter no store and no chain.
- **A Naveth that stands needs a command.** Its terms were copied long ago. The page sees the note that mission 2 is won and
  gives `admitVisitors { from }` once; the simulation takes the terms from the data of its own mission. The command is in the record, so a
  replay repeats, and no other save is read.
- Only after Naveth's own victory, so mission 1 as it is measured does not move.

**Reason to build it second:** it is seen only by those who go back to a finished town. **Set aside:** Soku Bend beside Imrel in
one month (two caravans at one granary), and a caravan that comes to an unfinished Naveth begun anew (it would change mission 1).

## 8. Guests from far lands (delivery 3)

This is the design as it was approved. Section 16 says what was built otherwise, above all the month and the gift of the Berrolum.

**When.** From year 3 of mission 2 on; the first in year 3 or 4, then 3 to 5 years after the last, drawn from a random stream
of its own so that no other draw moves. They arrive in Sickle, the month between Naveth's two visits, stay 24 days, stand by the oldest granary, and wait outside if another
caravan is still there. The conditions are those of the visiting caravan, hunger included. A town of mission 2 (won after about six
years in the median) meets one before its victory, seldom two. `visiting-caravan.md` said about four years, `D_caravans_of_own_towns` two or
three; three to five keeps it an event and still lets everybody see one.

**What.** A card of the Herald, the plate at the edge of the view, and a window with their picture, two or three sentences and
**one choice of two**. Both are good, neither is worth more than about 80 rings, and nothing is needed to win. "Let them rest" is always
there and costs nothing. No guest comes twice before all have come.

**Three examples** (all invented here; effects and numbers are guesses):

| | The Ilmeshta (ильмешта), who walk by night | The Dorruvan (дорруваны), who carry seeds | The Berrolum (берролумы), from the springs |
|---|---|---|---|
| Where from | a land behind high mountains where the sun shows itself for half the year | a plain without a river, where everything green was once brought by somebody | far above the last rapids, where the Oruvel is narrow enough to step across |
| Look | long quilted coats in dark blue-green, a small lamp of horn on the chest; a slow, broad, woolly pack animal with a lamp on each side | wide hats of woven bark, coats sewn all over with small seed pockets; a two-wheeled cart that one of them pulls and another steers | short felt capes and high boots of birch bark; long-legged goats with water skins |
| Custom | they sleep by day, greet by raising the lamp, and leave a place lighter than they found it | they never sell a seed: it is given for another seed | they judge a town by its water and taste it before they speak |
| The choice | a lamp for the **watch post**: for a year fire risk grows a quarter more slowly; or lamps for the **doors**: +5 mood for 96 days | **give 20 barley for sowing**: they leave a sapling, to be planted where you like, which makes a street finer than a garden bed does; or **sell** it: 80 rings | ask **about the water**: next year's flood is known now, and for certain; or ask for **a tale**: +5 mood for 96 days |
| What it touches | fire | streets | the forecast, two months before the Reading and just before Naveth's barley |

One line each, as samples:

> Ильмешта просят не гасить огонь: они только проснулись. У нас как раз собирались спать.
> The Ilmeshta ask us to leave the fire burning: they have just got up. We were about to go to bed.

> Дорруваны осмотрели наш ячмень и попросили горсть. Говорят, у них такого ещё нет. У нас другого и не бывает.
> The Dorruvan looked at our barley and asked for a handful. They say they have none like it. We have none but it.

> Берролумы попробовали воду из колодца и помолчали. Потом попросили ещё. Кажется, это похвала.
> The Berrolum tasted the water from the well and said nothing. Then they asked for more. It seems that was praise.

**Respect.** Each guest knows something the valley does not, and that is what the visit is about. The joke is on us, never on them. No accent, no
broken speech, no "strange customs", no faith and no ruler. Clothes, animals, goods and customs are made up from the land each
comes from and stand for no real people, past or present; whoever draws them gets a sheet in words, no picture of a real costume. If somebody
sees a real people in one of them, that guest is redrawn.

**Names.** One web search in English and one combined or separate search in Russian for each: no exact match. Near misses: for
Ilmeshta a Sanskrit word (Ameshta) and a character of a fan project (Ilmeni); for Dorruvan an Indian given name (Dhruvan) and a village in Iran (Dorudzan); for
Berrolum the metal beryllium and a hamlet (Barrum). A fourth name was dropped, because it stood close to a name from a living
religion. The three are in `docs/naming-list.json` as not yet checked by the owner.

**Set aside.** *A shop of rare goods*: they would need a use in every mission. *A guest with a request and a date*: that is the Council's
question and mission 4. *Guests in mission 1*: Imrel is far enough there, and that town already has two visits a year.

## 9. The build

| Step | What | Sessions | Touches |
|---|---|---|---|
| 1 | Core: a ware that is a good and goes into the stores, up to their room and the load; "all" stops at the need; the gift; callers who bring food come to a hungry town; terms without a purchase; data of mission 2; save version 15; `--trade need` for the settler; the bands measured | 1 to 1.5 | sim-core, content, save, settler |
| 2 | Words and window: the note `campaign.towns`, the lines, the card, the shop with one side, the page of the book, two languages, the browser walk in mission 2 | 1 to 1.25 | apps/game, ui, text |
| 3 | The look: straw hat, sacks, two portraits | 0.5 to 0.75 | asset-kit, render, origin log |
| | **Delivery 1, Naveth calls on Soku Bend** | **2.5 to 3.5** | |
| 4 | **Delivery 2**, Soku Bend calls on Naveth: `admitVisitors`, two callers in one section, pots as a treat, the look | 1.5 to 2 | the same |
| 5 | **Delivery 3**, the frame for guests (calendar, choice, window) and the first guest | 2.5 to 3 | the same |
| 6 | each further guest | 1 | mostly art and words |

All of it is 8.5 to 10.5 sessions; `visiting-caravan.md` guessed 4 for own towns and 4 to 5 for the first far guests, the roadmap 3 for the
task. The task should be split when this is approved.

**What the code needs that is not there** (read, not built):

- `WARE_KINDS` holds a treat and a pack animal, and both work at once without entering a store. "Other terms and no other rule"
  (`D_visiting_caravan`) is therefore not quite true: a good for the stores is a third kind.
- `visitors.buys` must not be empty today, in the compiler and in the check of a save.
- Data set 2 leaves the `drover` out; it is appended behind the walkers of set 2, so no number moves.
- The book of goods has no field for what was bought. Without one its own check, made = used + lost + sold + what is held, would
  fail. A new field at the end, matched by name.

**Saves.** Yes, **version 15** (or the next free one). New in the section `systems.visitors`: the ware's good, load and gift, what is left of the load,
and whether the gift was taken; the good is remapped by the table of goods. Migration: a town of mission 2 in progress gets the terms, written out
in the step, and the drover at the end of its table of walkers; every other town only gets the empty fields. Deliveries 2 and
3 each need a version of their own, unless they are built together. The note `campaign.towns` lies outside the saves and
needs none: an unknown or broken one counts as no note.

**Tests.**

- Scenarios: the load is bought up to room, purse and load, all or nothing; "all" equals what is missing until the harvest and never more; the
  gift is given once; a hungry town is visited, a burning one is not; the book of goods balances after a purchase; the ledger books it
  under "Trade".
- A replay of a mission 2 town with purchases repeats. The golden replay of mission 2 runs past Sprout of year 2, so it changes **by the
  rule** and not only by new state: the proof is that it holds with the terms left out of the data.
- The same seed and commands give the same hashes with no note, with a note and with a broken one. This is the test for "no
  town depends on another".
- Migration 14 to 15 with a fixture of each mission. The note: written once, kept when saves are deleted, gone with "clear all data".
- Content: within one mission a selling price above any buying price for the same good; every line in both languages; the lines with a fact are never chosen
  without it.
- Settler: the bands of section 5. Browser: the card, the shop at 402 by 874, 667 by 375 and 1280 by 800.

## 10. What is not included

- Towns that go on living while the player is away, or two towns on one screen.
- Any figure of a finished town in a rule: no treasury, no residents, no store.
- Choosing what a finished town sends, sending something by hand, or opening a road to it.
- Caravans in missions that do not exist yet; section 2 only says how they would fit.
- A buyer for pots and baskets beside Naveth's order, and any change to the order.
- Spoken lines. The texts are written for the card; a recording would need wordings without figures.
- The bundle for the road (M3-41), which stays a thing of its own: it is tied once at the start, the caravan comes every year.

## 11. Decisions of the owner

**Chosen on 25 December 2026:** 1 (a), words only; 2 (a), cheap barley and the first sack a gift; 3 (a), the way back to Naveth
as the next delivery; 4 (b), all three peoples together, not one first as was recommended. Delivery 3 therefore brings the
Ilmeshta, the Dorruvan and the Berrolum at once. Their effects in section 8 are guesses: each is measured with the scripted
settler before it is released.

1. **Does it matter how rich the finished Naveth was?** (a) no, it is remembered in words only: when you won, how many lived there,
   *recommended*; (b) yes, a full granary at the victory makes the load larger, 40 to 80 units: about 1 session more, and whoever
   scraped through gets less help in the next town.
2. **What does Naveth's caravan bring?** (a) barley at the neighbour's price, the first sack a gift, *recommended*; (b) a small sack as a gift on every
   visit and nothing for sale; (c) barley, and it buys pots and baskets as well, beside the yearly order.
3. **Do caravans go back to Naveth?** (a) yes, as the next delivery after this one has been played, *recommended*; (b) yes, at once
   with the first, which then comes 1.5 to 2 sessions later; (c) no.
4. **The guests from far lands:** (a) one first, the Ilmeshta with their lamps, and the others when that one has been played,
   *recommended*; (b) all three together; (c) only with mission 4.

## 12. Uncertain

- Whether a visit that mostly brings one sentence is a pleasure or a card to be closed. Only play can say; once a year is one
  number away.
- The settler sees its need to the unit. A person with the row's help should come close, but nobody has tried.
- Mission 2 has not been played to its end by a person, and its data may still change. The runs must be repeated on the data of the day.
- Section 8 was run when it was built (section 16). "The flood is known for certain" was dropped: it touches what mission 3 teaches.

## 13. Originality checklist

A self-check by the author, not an independent review. Only this repository was read, and the web for the three names.

| # | Answer |
|---|---|
| 1 | Written in this project, from its own setting, story and code. |
| 2 | Not applicable: documents. Texts and models get their records when they ship. |
| 3 | No generating tool was prompted, and no other work was used as input. |
| 4 | Three new names of peoples, in `docs/naming-list.json` (`storyNames`), searched once, not yet checked by the owner. |
| 5 | Every number has its reason beside it and is to be a tunable in the mission's data. |
| 6 | The shop, the card and the plate are this game's own; the guests' window needs its place in PRD section 9 first. |
| 7 | Checked against the story bible, sections 4 and 6. |
| 8 | Not yet: no catalogue text was written. |
| 9 | Caravans, trade between a player's towns and visitors with a choice are ideas of the genre at large. What is particular comes from here: the finished town returns as a sentence and not as a bonus, the load stops at the town's need until the harvest, and the order and the caravan are two halves of one circle. |

## 14. As built: delivery 1

Built on 25 December 2026 (`D_naveth_caravan`, FR-TRAD-11, save version 15). The sections above are the design as it was approved; what
differs from them, each with its reason in the decision entry:

- The card does not say how Naveth's order stands (section 4): the strip at the top of the map says it for as long as an order is open.
- The gift lies in the granaries on arrival. It is not fetched in the shop, and it waits for a later visit when there is no room for it.
- Naveth's people are a walker kind of their own, `naveth_carter`, and not the `drover` in other clothes: the kind decides the look and
  the words, and delivery 2 can put a third caller beside them.
- "All" is called "what is needed" in this shop, and a purse in debt is called that and not "four rings short".
- The two facts are copied once, but a town that was founded without a note takes the first one it is opened with.

The runs of section 5 were made with a rough form of the rule; those of the built rule are in the decision entry.

## 15. As built: delivery 2

Built on 26 December 2026 (`D_soku_bend_caravan`, FR-TRAD-12, save version 16). Section 7 is the design as it was approved; what it left
open, each with its reason in the decision entry:

- **The first visit does not wait for Sprout.** It falls due the morning after the command; from then on it is Sprout.
- **One caravan at a time.** Whoever falls due while another is there waits outside. The town remembers one that waits.
- **A town whose steward had moved on is governed again** when the caller is admitted. Else nobody would come: the caravans, the
  Council's questions and the rest of a town's life stand still there.
- **Under an open letter of victory nobody is admitted.** The answer comes first.
- **A card tells of the road** when the caller is admitted, with the months of both, and the Almanac gets a page.
- **The card of a visit says whether there is barley to spare**, so that nobody opens the shop out of duty.
- **The carter is a walker kind of its own**, `soku_carter`, with pots on the donkeys.

What delivery 3 finds ready: a town has a list of callers with terms, purse and gift of each; the command `admitVisitors` adds one from
`laterVisitors` in the mission's data; words, face and wares follow the walker kind. What it has to widen: the memory for one waiting
caller, and a visit that does not come every year.

## 16. As built: Naveth buys household ware

Built on 26 December 2026 (`D_naveth_buys_wares`, FR-TRAD-13, no new save version). Section 4 and decision 2 of section 11 left the caravan with
barley alone, so that the yearly order would keep its point. The owner changed this after playing: a town in debt with baskets
stood before a shop in which nothing could be done. What was feared for the order is met by the price, the purse and by where "All" stops:

- **Baskets at 5, pottery at 6, 120 rings a visit.** The order pays 8 and 9.6. The purse does not grow.
- **Ware is sold where it lies ready**, in the goods yard, a workshop or a trading court, and the row says where. A town without a yard, whose
  weaver is full, is the town that needs the caravan most.
- **"All" leaves what the town needs**: the homes' shelves, the Council's deed, the order that was taken on. It holds nothing back for what the town
  cannot do: no court, no share for the homes; no store, none for the deed or the order.
- **A town in debt trades as any other**, and the shop, the Herald and the Almanac say what the rings do to the debt.
- **A town in progress is given the purchase once** when it is opened, by the command `letVisitorsBuy`, as delivery 2 admitted its caller.

The runs are in the decision entry.

**Fairer prices, and grain** (`D_fair_caravan_prices`, the same day). After playing on, the owner asked whether a basket should bring one ring more than barley costs,
and why a town that grows barley cannot sell it. Since then baskets bring 7 and pottery 8, and the caravan takes barley at 3: Naveth has grain
enough of its own and carries this on to places where nothing grows. "All" leaves the bread until the next harvest and for a year and a half more, barley is sold or
bought in one deal but not both, and `letVisitorsBuy` gives a town the terms of today whenever its own differ from them.

## 17. As built: delivery 3

Built on 26 December 2026 (`D_far_guests`, FR-TRAD-14, save version 17), all three peoples together. What differs from section 8, each with its
reason in the decision entry:

- **They fall due in Firstwater and not in Sickle.** In Sickle they stood where Naveth's caravan has to stand, its grain came 17 days late in
  Thresh, and a weak town starved for it. From Firstwater on both visits end before the next caravan falls due, with every day of waiting used.
- **They wait 12 days for a town that cannot receive them** and not 24. A visit that did not take place is tried again the next year.
- **The Berrolum do not tell the flood.** They give advice on the water in the fields: the next harvest is 5 % larger. The tale stays.
- **The sapling is planted at once**, beside the newest garden bed without one, else beside the granary the guests stand by. The window names the
  place before the press. Whoever wants it elsewhere builds a garden bed there first.
- **A finished Naveth has no guests.** A won town of mission 2 that is played on has.
- **"Let them rest" is no order to the game.** It closes the window, and until they leave the choice can still be made.
- **Several callers may wait outside**, in the order in which they fell due.
- **The figures are placeholders** out of the existing kit. `docs/design/far-guests.md` is the sheet for whoever draws them.

## 18. As built: a second caravan in mission 2, and larger purses

Built on 26 December 2026 (`D_imrel_in_mission_2`, FR-TRAD-15, no new save version). The caravan from the Hollow of Imrel calls on mission 2 in Ear and Ebb. Both
caravans bring 200 rings, and up to 300 after visits that emptied the purse. Naveth's stays 36 days. This replaces the 120 rings and "the purse does not grow" of section 16.
