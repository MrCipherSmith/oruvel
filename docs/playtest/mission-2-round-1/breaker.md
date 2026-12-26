# Playtest report: breaker, mission 2, 2026-12-26

- Address and language: `http://127.0.0.1:<port>/?debug=1&lang=ru&mission=m02_clay_and_reed&new=1`,
  Russian (English for one check), seed not in the address (1). The port changed with every session.
- Version or start time: a local release, the title says "Версия local"; the checkout was at
  `b5471a8`. Started about 04:35 UTC.
- Window: 1280x800, pixel ratio 1; 402x874 with emulated touch, turned to 874x402 and back; short
  visits at 1024x700 and 800x600
- Session folder: `breaker-m2/out/`, about fifty short sessions, kept outside the repository like the
  other player's. Picture names below are files there.
- Real time and game time played: about 75 minutes. Four towns were begun from the letter and played
  for a little over a month. **Everything later was seen in scripted saved towns** (the scenes of
  `tools/settler`, loaded as saves), named below as "scene"; none of those towns was grown by hand.
- How it ended: time up. No goal of the mission was met by hand; one town was lost on purpose.

## 1. Summary

The breaker opened, tore down, reloaded, turned and double-clicked through about ten towns of mission 2
and never lost one, never saw an error in the log, and got a worded answer to almost every refusal. The
most important problem is that some words and pictures cannot be trusted: a trading court's rounds are
drawn across the roofs, twelve families asked for twelve lots and fill six, and a drag let go over the
top plates is still swallowed in silence. They would come back tomorrow, because undo, saves and the
caravan's shop held up better than expected and they want to know what else is only wrong in its words.

## 2. What worked

- **Undo and money.** Nothing done: "Отменять нечего." Roads, lots, a well, a demolished yard and half
  a town came back with the exact funds (scene `order`: 24 buildings and 87 residents razed and
  restored, 9645). A demolition could still be taken back 15 days later.
- **Half actions.** A road drag ended by Escape, the right button, a turn of the view, a tool key or
  the window losing focus built nothing and cost nothing (`w1-edges`).
- **Refusals by tool.** 18 tools on the map's edge, on a road at the edge, on a building, on a plot and on open desert: every
  refusal had words (`v1-refusals`; the river point lay outside the view and was not tested).
- **The caravan's shop.** It stops the clock, so the caravan cannot leave behind an open shop. Thirty
  quick presses and a held arrow stop at what the purse allows; "999999999999", "-5", "1.5", "abc" are
  handled; in debt it says "Казна в долгу: покупать пока не на что."; a deal is made once; a reload with
  the shop open keeps caravan and purse (`e1`–`e4`).
- **The granary torn down under the caravan.** The game asks first, the caravan leaves the next day
  with a reason, undo brings the trade back (`e3-granary-gone`).
- **The order.** Five quick presses send once. Without a goods yard: "Отправлять неоткуда. Постройте:
  Товарный двор." At the deadline: "Срок заказа вышел. Отправлено 24 из 40, в казну пришло 192 кольца.
  На будущий год попросят, штук: 24." (38460, `y1-deadline`)
- **Tax and wages.** Forty quick clicks end on the last choice, also after a reload. The purse stays
  at −300 on pay day and nobody stops working (`g1-tax`).
- **Goods on the way.** The question before demolishing names the goods that will be lost, carters
  turn back, a weaver razed and restored goes on (`i1-chains`, `i2-late-undo`).
- **Saves.** Two towns side by side; leaving to the title in mid-drag; going on; deleting with "Оставить",
  Escape and a double click on "Удалить"; deleting every save while playing; files that are garbage,
  empty or cut short: all right and all worded (`s1`–`s4`).
- **Loss and a new start.** A mission 2 town razed on purpose got a warning letter, then a letter in
  its last month, then the end (14401). "Начать миссию заново" by double click began one new town, the
  old saves stayed (`u3-lost-m2`). A reload while the end is told leads to its last screen (`u1-lost`,
  a mission 1 scene).
- **Language and Herald settings.** English in the middle of a town: no Russian left on the map, four
  town pages, the log, a panel and the book; five quick switches and `lang=xx` did no harm. All eleven
  subjects and the hints switched over and stayed so after a reload (`t2`, `t3`).
- **The phone.** Two fingers during a draft, a second finger on the dock, turning the window with a
  draft or a shop open: the draft and the shop stay. Two and three quick taps on 14 buttons and 5
  buildings never pressed something on the panel that opened (`p1`–`p6`).

## 3. Defects

### S1: loses progress

None seen.

### S2: blocks play

None seen.

### S3: wrong or unclear, with a way round

#### D-1: A drag let go over the top plates or the valley map builds nothing, and mostly without a word
- Severity and why: S3. The same silence was D-7 of the evening builder and is marked as fixed; it is
  fixed for some paths of the mouse only.
- Address, language, seed: as above, ru, 1; scene `town`
- Tick and hash: 37763 / 2428291042
- Steps: 1. Take the path. 2. Drag from 67,100 to 72,100: the pointer says "Дорога: 6 клеток, 18
  колец". 3. Go on with the button held to the treasury plate and let go.
- Expected: "Вы отпустили не над картой, поэтому ничего не сделано. Заканчивайте на земле."
- Actual: no road and no message for the 3 seconds watched.
- Repeats: silent 3 of 3 over the treasury plate, 3 of 3 over the residents, 2 of 2 over the strip at
  the top right, 2 of 2 over the valley map. The message came 4 of 4 over the date and 2 of 2 over the
  dock.
- Screenshot: `z4-drop/001-funds.png`, `z3-last/002-drop-funds.png`
- Possible cause (from reading, not proved): `letGoOffMap` in `apps/game/src/tools/toolMachine.ts`
  speaks only when the drag was allowed at its last tile. On the way to these plates the pointer passes
  over buildings, so the last tile is a refused one.

#### D-2: The "last rounds" of a trading court are drawn across roofs and fields
- Severity and why: S3. The lines are there to show which streets are served, and here they cannot be
  read.
- Address, language, seed: as above; scenes `town`, `own-hungry`, `victory`, `care`
- Tick and hash: 37763 / 2428291042
- Steps: 1. Open a town with a working trading court. 2. Click the court.
- Expected: three lines along the roads, as for the food stall, the watch post and the reckoner.
- Actual: a fan of broad white and yellow strips that jump over houses and plots, beside the words
  "Последние обходы: 3. Светлая линия новее".
- Repeats: 9 of 9 courts in four towns, and once more at 402x874; stall, post and reckoner fine
- Screenshot: `q1-rounds/001-court.png`, `006-court-turned.png`, compare `002-stall.png`;
  `q2-rounds/003`–`009`; `p2-phone-town/003-court.png`
- Possible cause: the saved trace of a court holds the tiles of two sellers by turns ("53,98 61,104
  54,98 61,103"), seen in the state. The trace is kept for the building, not for the walker
  (`packages/sim-core/src/systems/walkers/walkers.ts`, about line 200), and
  `packages/render-babylon/src/game/walkLines.ts` joins each tile with the next.

#### D-3: The game asks for a lot for each of twelve families, and they fill six
- Severity and why: S3. It is the first thing the mission asks for, and it costs money that is short:
  every lot is 10 rings.
- Address, language, seed: as above, new towns
- Tick and hash: 3701 / 3252911745 (nine lots), 3929 / 2614148800 (the next month)
- Steps: 1. Begin the mission, lay a road, mark as many lots as you like beside it. 2. Let 20 days pass.
- Expected (from "Семей с вами: 12. Разметьте у дороги участок для каждой"): one family to a lot.
- Actual: two families go to every lot. The first takes four places of five, the second is one person.
  Twelve families are 30 residents in six lots; all other lots stay empty that month.
- Repeats: 3 of 3 new towns, with 9, 14 and 18 lots: 30 residents each time
- Screenshot: `c4-founders4/003-after.png`, `c3-founders3/004-people.png`, `005-after.png`,
  `c2-founders2/002-after.png`
- Possible cause: `bestLot` in `packages/sim-core/src/systems/housing/migration.ts` gives a tie to the
  lowest slot with any room, and the last family "takes what is left". The rule is written down there
  on purpose; then the guide's words, or the order in which lots are filled, do not fit it.

#### D-4: The wage table promises a mood that does not come when wages cannot be paid
- Severity and why: S3. A player in debt raises the wage to calm the town, and it does nothing.
- Address, language, seed: as above; scene `debt`
- Tick and hash: 26886 / 2523604660
- Steps: 1. Purse at −300, the limit. 2. Open the treasury and compare the two chosen columns.
  3. Choose wage 12. 4. Let pay day pass twice.
- Expected: one mood in both tables.
- Actual: tax 100 % says mood 78; wage 8, chosen at the same time, says 90, and wage 12 says 100. After
  two pay days the mood is still 78. Three notes above do say that wages will not be paid and cost 12.
  The first line says "0 Жалованье, 0 Итог" while 43 rings are due.
- Repeats: 3 of 3 looks in this town (before, and after two pay days). In the solvent scenes `town`,
  `own-coming` and `order` the two chosen columns agree.
- Screenshot: `g2-mood/001-payday.png`, `g1-tax/003-after20.png`, `z3-last/004-debt.png`
- Possible cause (a guess): the row counts as if the month were paid, while
  `packages/sim-core/src/systems/city/census.ts` (about line 183) puts −12 in its place.

#### D-5: "Откажемся" throws away Naveth's order for the year with one press
- Severity and why: S3. Between S3 and S4 I took the higher: one slip next to "Половину" costs up to 320
  rings (scene `order`), and there is no way back until next year. The page does say that refusing costs
  nothing.
- Address, language, seed: as above; scene `order`
- Tick and hash: 9644 / 2249803366
- Steps: 1. Open "Заказ". 2. Press "Откажемся".
- Expected: a question, or undo, or at least a line from the Herald. Demolishing one hut asks.
- Actual: the page shuts, the order's cell is gone from the strip, nothing is said, nothing is in the
  Herald's log, Ctrl+Z says "Отменять нечего."
- Repeats: 3 of 3, in the pause and at 1x
- Screenshot: `f2-order/001-order.png` (before), `f3-order/002-refused.png` (after)

#### D-6: Paving a street in use cannot be taken back, not even in the pause at once
- Severity and why: S3. The money is large and the reason given is not one a player can see.
- Address, language, seed: as above; scene `victory`
- Tick and hash: 52886 / 2134264189
- Steps: 1. Pause. 2. Pave a street where somebody stands, for example y 80 from 51 to 61 (99 rings).
  3. Press Ctrl+Z at once.
- Expected: the road and the 99 rings as before, as on a street with nobody on it.
- Actual: no undo chip; "Отменить уже нельзя: постройкой успели воспользоваться."
- Repeats: 3 of 3 streets with people on them (99, 90 and 216 rings); on 2 of 2 empty streets undo works.
  Way round: demolishing the same day returns the rings, but takes the road away too.
- Screenshot: `d1-paving/005`, `008`, `d2-paving-undo/001`–`003`
- Possible cause: a walker over the tiles marks the placement as used
  (`packages/sim-core/src/systems/build/build.ts`, about line 317); he stood on the path beneath it.

### S4: polish

- **D-7: The undo chip stays when undo is refused.** After a family has set out, "Вернуть: Участок
  Ctrl+Z" is still offered; each press says "Отменить уже нельзя". New town, one lot, one and a half
  days. 3 of 3 (`c1`, `z1-repeats/001-chip.png`).
- **D-8: A double click on "По рукам" also opens a house.** The first click makes the deal and shuts the
  shop, the second lands on the house beneath and opens its panel. 3 of 3, scene `own-hungry`
  (`x1-repeats/001-deal.png`). The deal is made once.
- **D-9: The shop says "В житницах нет места" when there is no granary.** Granary demolished in the
  pause while the caravan stands there. 3 of 3, scenes `own-hungry` and `own-leaving`
  (`e3-granary-gone/003`). Likely place: `packages/ui/src/shop.ts`, line 151.
- **D-10: "Починщик чинит стены 7 из 22" beside "Починщиков в городе нет".** 3 of 3 towns: scenes
  `order` (never had one), `knots` (6 of 23), `town` after its yard was razed (54 of 57)
  (`z1-repeats/002-care-order.png`, `h1-knots/002-care.png`). Likely place: `cared: row.all -
  row.missed` in `apps/game/src/loop/townSample.ts`, which seems to count new walls as mended.
- **D-11: The residents' note says two things about the founders.** "Пришли с вами и ждут свободного
  участка семей: 6. Они уходят на участки по одной в день", and below it "семьи выходят в путь к
  участкам у дороги с началом месяца"; "ждут свободного участка" also stands beside "30 свободных мест".
  2 of 2 new towns looked at (`c3-founders3/004-people.png`, `c4-founders4/002-people.png`).
- **D-12: The undo chip is a column of letters at 800x600.** "Верн / уть: / Троп / а". 3 of 3, fine at
  1024x700 (`w1-edges/005-800.png`, `w2-small-800/001-road.png`, `002-garden.png`). This size is below
  what the game promises. `UndoChip.module.css` prevents it in low windows only.
- **D-13: The plate's own note covers the refusal.** Let a road drag go over the date: the note about the
  date lies over "Вы отпустили не над картой". 2 of 2 pictures (`w1-edges/004-on-plates.png`,
  `z3-last/001-drop-date.png`).

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3120 | Know when the founders come | One a day, and also: at the start of the month | Watched the road, 1 try | `c4-founders4/002` |
| 3701 | Fill nine lots with twelve families | Six full, three empty | Did not get on: they stay empty | `c4-founders4/003` |
| 26886 | Raise the mood of a town in debt | Wage 12: mood 100 | Two pay days later still 78 | `g2-mood/001` |
| 37763 | See where the court's sellers go | A fan of strips | Used the list of houses in the panel instead | `q1-rounds/001` |

## 5. What felt good

- Tearing down two dozen buildings with one drag, reading exactly what would be lost, and getting it
  all back with one key.
- The shop, which would not let itself be cheated by speed, held keys or odd numbers.
- The empty town's last screen, which begins with what happened and ends with "Лодка тоже на месте".

## 6. What felt slow or dull

- An empty town takes its time to end: from the razing at 9645 to the end at 14401, 119 days or about
  8 minutes at 1x, although nobody was left. The letters say why.
- Nothing else can be judged: the towns were visited, not lived in.

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 3929 (new town, nine lots) | day 3 of Росток, year 1 | 605 | 30 | not a goal here | 9 | not noted | none | 2614148800 |
| 14401 (scene `order`, razed) | day 1 of Росток, year 2 | −44 | 0 | not a goal here | 6 | not noted | none | 3380923728 |
| 38460 (scene `town`, past the order's deadline) | day 2 of Первовод, year 5 | 277 | 345 | not a goal here | 88 | not noted | none | 2282004233 |

- Goals of mission 2: none met by hand.
- Problems the runner recorded: none from the game. The local server's missing `version.txt` and two
  lines caused by the way the scenes are loaded were left out.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| Edges | Partly | Edge, building, plot and desert with 18 tools; not the river, not steps in the ground. D-1, D-13 |
| Half actions | Done | Tried with the road; Escape, right button, turn, wheel, tool key, focus. After the wheel the drag goes on and builds, which is right |
| Pause | Partly | Space 21 times, speed keys, undo in the pause; no whole quarter built in it |
| Undo | Done | D-6, D-7 |
| Under their feet | Done | Road, granary, yard, weaver, healer with his panel open. With the only road to the edge cut, families and the caravan still came and went across open ground, without a word about the road (one look) |
| Window | Done | 800x600 during a drag, 1024x700, phone turned with a draft and a shop. Not 1920x1080. D-12 |
| Reload | Done | In mid-drag, with the shop open, right after placing, three times in a row. The last second or two can be missing, which is a known limit |
| Language | Done | See section 2 |
| Twelve founding families, undo | Done | D-3, D-7, D-11 |
| Paving whole streets, undo | Done | D-6. The allowed part is paved, refusals are worded |
| Caravan | Done | D-8, D-9 |
| Yearly order | Done | D-5. Taking, sending, no yard, deadline |
| Tax, wages, empty purse | Done | D-4 |
| Knots, healer, mender, chains | Partly | Pages read, both razed for 15 days (no knot lost); D-2, D-10. No illness or collapse followed to its end |
| Saves | Done | No defect |
| Phone upright, touch | Done | No defect of its own; D-2 shows there too |
| Herald settings, language, lost and again | Done | No defect |

## 9. What was not tried

- Growing a town of mission 2 by hand beyond its second month, and winning it.
- The river and the steps for every tool; a window of 1920x1080; a real phone.
- Refusing on the last day of an order: the order was refused only right after it was offered.
- An epidemic, a fire or a collapse while the healer's or mender's house is torn down.
- **Seen, but not claimed.** In the scene `own-hungry` the Herald spoke of "Первый урожай" in year 3.
  His memory is not part of a scripted scene, so this is probably the scene's doing. A placement followed
  by Ctrl+S and a reload in the same instant was missing afterwards (one look); no notice of a save had
  been shown.
- Next I would play one town by hand through its first order with the wage at 4, and tear down the
  granary on the first day of the harvest.
