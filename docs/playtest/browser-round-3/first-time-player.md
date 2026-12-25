# Playtest report: first-time player, 2026-12-24 (browser round 3)

- Address and language: `https://game.mrciphersmith.com/?debug=1`, title screen with `title=1`;
  Russian (the default); seed not in the address (1).
- Version or start time: `version.txt` read `56a17f2e1f12c488aa3c8e50ab80c93ddfd90569` at the
  start and at the end; the title showed "Версия 56a17f2e1f". Started 2026-12-24 23:32 UTC.
- Window: 1280x800, pixel ratio 1, software rendering. Not turned; zoom untouched until the last
  minute, then two wheel steps nearer and four farther.
- Session folder: `playtest-out/r3-first/` (session A, 44 screenshots) and
  `playtest-out/r3-first-b/` (session B, 95 screenshots), each with `session.md`. Not committed.
- Real time and game time played: 48 minutes in all, 13 in A and 35 in B, which is three over the
  protocol's 45. Session B: ticks 2,880 to 27,076, day 1 of Gryaznik, year 1 to day 5 of Tok,
  year 3 (about 2.5 game years).
- How it ended: time up. One goal of two met (barley); residents 184 of 250 and rising.

**Why there are two sessions, and what the tester did that the persona would not.** Read this
before using the timings.

- In A, while the persona looked for a place for the granary, a probing loop of the tester ran for
  104 game days (ticks 5,976 to 10,138). No earlier save was left to return to. A was closed, and B
  repeated A's clicks from the title at the same ticks; at tick 5,912 it showed the same funds,
  residents and number of buildings. The first contact (ticks 2,880 to 5,912) was therefore decided
  once, in A. Everything later comes from B.
- In B another 29 game days (ticks 5,912 to 7,059) passed while the tester prepared a step. The
  granary was thus built later than she would have built it.
- From tick 7,371 on, the tester stopped the clock between steps. The persona never paused. Each
  step ran at 1x, or at the speed she had chosen.
- Clicks were aimed from a screenshot, which could be a second or two old. This matters for D-5.

## 1. Summary

She followed all six guide steps to a living town, answered a hunger warning in time, filled the
barley goal several times over (469 of 60) and reached 184 residents late in year 3. The most important problem is that food stalls (three of four when first
seen) stood idle for most of a game year with the message that the granaries are empty while the top bar showed 202 to 469
barley with a green tick, and nothing on the screen told her the real reason. She would come back
tomorrow, because the town grew with everything she did, but she would come back to a town full
of red roofs that she does not know how to feed.

## 2. What worked

All ticks and pictures are from session B (`r3-first-b/`) unless marked A.

- **From the title to the first road**: "Новая игра", the letter, "За дело", with the clock
  stopped until then. The letter and the guide no longer overlap. A `002-first-look.png`.
- **The top bar's goals were understood without help.** The letter lists "Жители 250" and "В
  запасе: Ячмень 60"; the same two numbers stand in the bar beside a person and a jar with ears.
  She never needed a hover text. The green tick at 182 of 60 was unmistakable. `065-granary2-after.png`.
- **The overview got her to the river.** Told that the green land is "за экраном, вверху слева",
  she clicked the green in the little map and was there in one try, at tick 3,138. She moved the
  view in this way for the whole session. A `008-overview-click.png`.
- **The sign for "no road" was understood all three times** (granary, watch post, second granary)
  and fixed at the next step. The card beside it shows the same sign and explains it.
  `003-granary-built.png`, `011-after-guide.png`, `063-granary2-placed.png`.
- **The guide returns when a new house has no water**: "Вода доходит не до всех домов. Без неё: 2
  дома, из них с жильцами: 0." It saw this before she did, three times. `020-lots4.png`.
- **The Council's payments were clear when she read the card**: what the rings came for, and what
  brings the next. "Город растёт, жителей уже 25. Совет прислал кольца за это дело: 100. Следующие
  кольца Совет пришлёт за запас в житницах. Ячмень: 30. Колец будет: 150." She also learned from a
  card and a letter why 130 rings came at the new year. `008-join.png`, `034-year-sheet.png`.
- **Bright marks near a road, dim marks farther off** taught her that a new street makes new
  places for houses. `017-lots-where2.png`, then `019-lots-where3.png`.
- **The food and water layers** answered real questions: which homes have no food, where a well may
  be dug. `027-layer-food2.png`, `050-red3.png`.
- **The hunger warning came in time**: "Еды хватает 13 % жителей. Новые семьи не приходят. Через 3
  месяца люди начнут уходить." on day 1 of Tok, year 2. She acted the same day.
  `062-granary2-marks.png`.
- **The fire warning names the real cause**: "Дорога дозорной вышки сюда не ведёт ... Соедините
  дороги или поставьте вышку у этой улицы." This is the text that D-1 lacks. `093-zoomed-out.png`.

## 3. Defects

Within S3 the order is by how much each hurt this player.

### S1: loses progress

None.

### S2: blocks play

None. D-1 is the nearest to it.

### S3: wrong or unclear, with a way round

#### D-1: Stalls stand idle "because the granaries are empty" while 202 to 469 barley lie in store

- Severity and why: S3, not S2, because families went on arriving and the town grew from 121 to
  184. It is the worst problem of the session: the reason on the screen contradicts the top bar
  and tells her to wait, and waiting does not help.
- Address, language, seed: as above, ru, 1.
- Tick and hash: 18,688, hash 976639376 (first seen); 27,076, hash 957333790 (end).
- Steps: 1. First street with stall and granary. 2. Three more streets, each with houses, a well
  and a stall, whose roads do not all meet the first one. 3. Second granary, joined by road to the
  fields. 4. The harvest comes in; the bar shows 262 of 60. 5. Read the card, click the stalls.
- Expected (and what led to it): the card of the Council's grain said that a stall carries barley
  from the granary to the homes, and the bar showed 262 with a green tick.
- Actual (exact text on screen): card "В лавке нечего продавать: в житницах пусто. Сейчас таких:
  3. Еда появится, когда урожай с наделов довезут до житницы." Stall panel: "Простаивает. В
  хранилищах нет нужного товара. Работники: 2 из 2 ... Лавочник сейчас не выходит: в лавке нет
  еды. Её приносит закупщик из житницы." No sign stood over these stalls. A house lost a step and
  some of its people left (121 to 118 residents). At the end the food layer showed at least 21
  homes with a red roof ("Дом без еды"), with 469 of 60 in the bar.
- Repeats: at every check: the card at tick 18,688, two stall panels at 18,800, one at 19,902, one
  at 27,066.
- Screenshot: `074-stall-contradiction.png`, `077-y2-end2.png`, `094-end-food-layer.png`,
  `095-end.png`.
- Possible cause (a guess, optional): the stalls' streets have no road to the granary that holds
  the grain, and the text for "no granary with grain can be reached" is the text for "no grain
  anywhere". In an enlarged picture the second street seems to end one cell short of the first
  granary's road; at normal size it looks joined.

#### D-2: "Урожай лежит на наделе: его некуда везти" gives two causes and points to a granary that works

- Severity and why: S3. All 16 fields of year 2 lay from day 12 of Serp at the latest to about
  day 5 of Tok (17 days) in a town with food for 13 % of its people. She got out of it because she had 458 rings.
- Address, language, seed: as D-1. Tick and hash: 16,853, hash 2157212355; 17,048, hash 407540762.
- Steps: 1. Fields joined by road to the first granary; carts used that road in year 1. 2. Wait
  for the harvest of year 2. 3. Open the red card, press "Показать".
- Expected (and what led to it): carts, as in year 1.
- Actual (exact text on screen): "От надела до житницы со свободным местом нет пути по дорогам,
  или путь слишком долог. Соедините их дорогой или постройте житницу ближе." "Показать" led to the
  granary, whose panel read "Работает. Работники: 6 из 6. В запасе пусто". The field's panel
  repeats both causes. Nothing says which one holds, how long is too long, or where a break is. A
  second granary (tick 17,358) with nine clicks of road filled to 182 within nine days.
- Repeats: 16 of 16 fields.
- Screenshot: `057-show2.png`, `059-fields-harvested.png`, `061-field-panel2.png`.
- Possible cause (a guess, optional): not known to the tester. The road looked whole.

#### D-3: "Где можно — отмечено на земле", but clicks on the marks are refused

- Severity and why: S3. The refusal sends her to the marks and the marks refuse her. Four
  refusals in a row, over the first lots and again over the granary, were the closest she came to
  giving up (five is her limit).
- Address, language, seed: as D-1. Tick and hash: A 5,908, hash 2919724338.
- Steps: 1. Take "Участок" or "Житница". 2. Click a bright white mark.
- Expected (and what led to it): the refusal's own words, quoted above.
- Actual (exact text on screen): "Земля здесь на двух уровнях, а Житница стоит на одном. Где можно
  — отмечено на земле." House lots: 3 of the first 6 clicks aimed at marks refused. Granary: 4 of 4
  refused, then 6 of 7 further places red under the mouse before one was allowed. The place that
  was allowed did not touch a road.
- Repeats: see the counts. Much later she noticed that the clicked mark is the uppermost cell of
  the building; then 9 of 9 lots stood at once (tick 18,536).
- Screenshot: A `013-marked.png`, A `040-granary.png`, A `041-granary2.png`; `072-wide-lots.png`.
- Possible cause (a guess, optional): a mark says that this cell is good, not that a building of
  four or more cells fits when the mouse is there.

#### D-4: "Сплошные белые метки" and framed white marks look the same to her

- Severity and why: S3. It cost four fields, a path blocked by her own fields, and 42 game days
  on one guide step.
- Address, language, seed: as D-1. Tick and hash: A 4,498, hash 3220393010.
- Steps: 1. First field on the green by the road. 2. The guide: "Ведите тропу в пойму и разметьте
  надел на сплошных белых метках." 3. Path into the green, fields on the brightest white marks.
- Expected (and what led to it): white marks lay at the end of her new path; she used them.
- Actual (exact text on screen): "Все наделы (2) лежат там, куда разлив доходит редко, и урожай
  мельчает", then the same with "(4)". The marks she had used were white frames with a green
  middle. Filled ones showed only dimly one step farther on. Her next piece of path was refused:
  "На пути дороги стоит постройка." After the harvest: "Надел ничего не дал", 3.
- Repeats: 3 fields on framed marks before she tried something else. Solved on day 21 of Stebel by
  nine clicks of path around the fields; the filled marks were then bright beside it.
- Screenshot: A `024-field3.png`, A `025-field4.png`, A `036-field-marks2.png`.

#### D-5: Cards, chips, the overview and the Herald's strip move or leave, and the click lands on something else

- Severity and why: S3: wrong panels and a lost view, each repaired in one or two clicks. The
  tester's screenshots were a second or two old, so a hand on a mouse would miss less often.
- Address, language, seed: as D-1. Tick and hash: 9,067, hash 2620865472; 16,917, hash 1767386019.
- Steps and actual, four cases: 1. Closing the tool in hand moved the overview down by about 40
  points; the click for "Еда" landed in the little map and the view flew to the edge of the valley
  (tick 8,773 and after). 2. The harvest card had folded; the click on "Показать" opened the panel
  "Пойма" (tick 16,853 and after). 3. The chips had moved up; the click on "5 домов скоро
  опустятся…" opened "Пойма" again (tick 17,723 and after). 4. The X of the Herald's strip: the
  strip had left, and the click tried to build there ("Здесь уже что-то стоит.", tick 7,513 and
  after).
- Expected (and what led to it): controls stay where they were a moment ago.
- Repeats: 4 cases. The overview's upper edge was seen at eight heights between 281 and 516.
- Screenshot: `024-layer-food.png`, `055-show-harvest.png`, `066-houses-empty-chip.png`.

#### D-6: The first guide step is ticked for one piece of path in the desert

- Severity and why: S3, small. The guide asks for "дороги у зелёной поймы", accepts a single piece
  far from it and goes on to houses, so she took any place to be fine.
- Address, language, seed: as D-1. Tick and hash: A 3,027, hash 3079677945.
- Steps: 1. Close the letter. 2. Round road button, card "Тропа". 3. Click the middle of the window.
- Expected (and what led to it): a tick for what the text asks. Actual: a green tick at once.
- Repeats: 2 of 2 (A and the repeat in B). Screenshot: A `006-road-ground.png`.

### S4: polish

#### D-7: A refusal near the upper edge is cut off by the window

- Severity and why: S4. Tick 11,111, hash 964064157.
- Steps: plot tool, click near the top right. Expected: the whole text. Actual: its first line is
  above the window, and it covers the speed text and three buttons. Repeats: seen once.
  Screenshot: `039-street3-more.png`.

#### D-8: A chip's shortened title drops the half that matters

- Severity and why: S4 alone; see section 4 for what it cost. "Еды хватает 13 % жителей…" loses
  "Через 3 месяца люди начнут уходить"; "Урожай лежит на на…" loses "его некуда везти"; "5 домов
  скоро опустятся…" sounds as if houses would empty. Seen all through the session.
  Screenshot: `065-granary2-after.png`, `006-stall.png`.

#### D-9: "песке" in the refusal, on land that looks like sand

- Severity and why: S4, a word. "На пойме, которую заливает, на скалах, песке и в воде не строят."
  The ground she builds on is sand-yellow. Seen at 3 refusals. Screenshot: A `040-granary.png`.

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| A 2,882 | Click the ground to begin | "Открытая земля. Клетка 68, 8 ... Плодородие: 0 % ..." | Meant nothing; used the yellow button in the guide. The panel stayed open for two months | A `004-ground-click.png` |
| A 3,424 | Put a house beside the road | "Земля здесь на двух уровнях, а Участок стоит на одном." 3 times | Believed the ground had a step, which is right; the marks helped on the 5th try | A `012-lots.png` |
| A 4,498 | Please the guide's field step | The same sentence with a larger number | See D-4; 3 more fields, then a longer path | A `025-field4.png` |
| A 4,620 | See where the families come from | People with bundles walked in over the sand, not on a road | Did not matter to her; she took roads to be for carts | A `027-people-arrive.png` |
| 5,889 | Place the granary "у дороги" | White marks, none of them by the road, all refused | See D-3; placed off the road, road brought after | `003-granary-built.png` |
| 7,966 | Keep the 20 barley | The number fell from 19 to 0 in a day | The card explained it: "последнюю еду забрали лавки. В лавках и на пути к ним: 33." She marked more fields, 1 try | `014-stairs-icon.png` |
| 8,700 | Understand "Чтение Метки" and "Нелиму" | Names that nobody introduced | Skipped; lost nothing she knows of | `022-wait1.png` |
| 9,733 | Staff the second stall | The sign of a person at a table | Known from the card "4 постройки стоят без работников ... Подождите новых жителей"; nothing to do but wait | `032-wait3.png` |
| 12,580 | Know whether the red chip "Разлив не дошёл до надела…" mattered | Only the chip; the card had folded while she was marking fields | Never opened it, in year 2 or 3 | `045-fields-y2-done.png` |
| 18,800 | Feed the new streets | "в житницах пусто" and 262 of 60 | See D-1. She guessed at a missing road by herself, was refused 3 times by houses in the way, and gave that up | `079-join3.png` |

**The questions of this round.**

- *Goals as icons and numbers*: understood at once. What the barley number leaves out (grain in
  the stalls) she learned only when it fell to 0.
- *Signs over buildings*: "no road" is clear and leads to the right action. "No workers" is clear
  through its card. The fire sign came late, with a good card. A stall without food had no sign,
  which is where she most needed one.
- *The overview*: used all the time to move, never ignored. The layers "Еда" and "Вода" were used,
  "Ил" and "Разлив" were never pressed. It got in the way when it moved (D-5).
- *Cards folding into chips*: yes, something was missed: the flood that did not reach a field,
  twice. The warning about five houses was read some days late.
- *Where rings come from*: known, from the first payment on. At 4x two payments (308 and 458 rings,
  year 2) went by without her reading what they were for.
- *Roads and families*: newcomers crossed open sand every time, so walking families taught her
  nothing about roads. Carts did. That streets must be joined to each other, not only touch a
  building, was never understood.
- *The warning before failure*: understood in time and answered. The later losses came with the
  wrong reason (D-1).

## 5. What felt good

- Day 11 of Tok, year 2 (tick 17,723): she joined the second granary to the fields, a line of carts
  set out, and the number ran from 0 to 182 with a green tick and 150 rings. The best moment, and
  entirely her own doing.
- The first people with bundles, day 20 of Rostok, year 1 (A, tick 4,620).
- Huts turning into clay houses without a click, day 4 of Pervovod, year 2 (tick 9,733).
- Nine lots in a row with nine clicks, once she had learned how a lot sits on its mark (tick 18,536).

## 6. What felt slow or dull

Stretches without a decision, all while waiting for families or the harvest. Session B.

| Ticks | Game days | Minutes at 1x | Waiting for |
|---|---|---|---|
| 9,243 to 9,731 | 12 | 0.8 | Families at the turn of the month; at 1x, she had not yet thought of the speed buttons |
| 10,273 to 10,806 | 13 | 0.9 | Water to rise and families; here she first tried 4x |
| 11,127 to 11,955 | 21 | 1.4 | The flood to go |
| 12,799 to 13,733 | 23 | 1.6 | Sown fields, families |
| 14,059 to 16,808 | 69 | 4.6 | The harvest of year 2, with homes for 25 people ready and all stalls empty |
| 20,073 to 23,634 | 89 | 5.9 | Anything: idle stalls, 45 free places, 377 rings she had no idea how to use |
| 24,271 to 26,643 | 59 | 4.0 | Families for 36 free places |

At 4x the longest is a minute and a half, but nothing on the screen suggests 4x. In the stretches of
69 and 89 days there was something to fix, and the screen did not say so.

## 7. Numbers at the end

| Session | Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|---|
| A (stopped by the tester) | 10,138 | day 14 of Pervovod, year 2 | 610 | 30 | 0 of 60 | 14 | 0 | `ui.refuse.uneven.building` | 308635234 |
| B | 27,076 | day 5 of Tok, year 3 | 361 | 184 | 469 of 60 | 71 | 6 | `reject.building.road` | 957333790 |

- Goal population 250 met at tick: not met (highest 184, at the end).
- Goal 60 barley stored met at tick: between 17,358 and 17,723 (day 2 to day 11 of Tok, year 2).
- Problems the runner recorded (count and text): none in either session.

**Against round 2** (compared after the session):

| Round 2 problem | Now |
|---|---|
| D-1 Fields where the guide points give one harvest, then nothing | Gone in result: 16 harvests in year 2, goal met. The guide holds the step until a field lies well. The price is D-4 |
| D-2 "Granaries empty" while the houses are fed | The card now gives the food in the stalls and the homes that have food. The opposite case is new and worse (D-1 here) |
| D-3 "На двух уровнях" at the edge of the green | Remains. The marks help, but a click on a mark can be refused (D-3) |
| D-4 The strip leaves under the cursor | Remains; now also cards, chips and the overview (D-5) |
| D-5 The letter covers the guide | Gone |
| D-6 A refusal covers the strip | Not seen; a refusal cut by the window's edge is new (D-7) |
| D-7 "песке" | Remains (D-9) |
| D-8 The second guide step is too long | Still five lines, but the overview let her act on it at once |
| Step 1 ticked for one piece of path (a confusion then) | Remains (D-6) |
| New | D-1; D-2 as a town-wide stop; D-8 |

Highest population: 78 in round 2, 184 now, with about 0.7 game years less played.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. First look | Done | Her words: "A letter. I look after a place by a river. 250 people should live there and 60 barley lie in store. I press the yellow button." |
| 2. First thing on the ground | Done | One piece of path on the 4th click: ground (nothing built), guide button, card, ground |
| 3. A home with people in it | Done | Residents by day 3 of Stebel, year 1. She built the well only because the guide said "Без воды и еды люди уходят" |
| 4. The goals | Done | "250 people and 60 barley, now 25 and 20", from the letter and the top bar |
| 5. A refusal | Done | "Two levels": understood. The remedy, use the marks, failed once and then worked twice |
| 6. Food | Partly | Fields, granary, stall and harvest understood; why a stall stays empty was not |
| 7. Look closer | Partly | The overview moved the view at tick 3,138, less than half a minute of town time after the letter, by her own idea; the guide's words sent her looking. The wheel was tried by the tester at the very end as "by accident"; she never needed it |
| 8. Explain it | Done | Below, uncorrected |

"You lay a path, mark places for houses, and families walk in from the edge by themselves, some
every month, as long as places are free. Homes need a well within the blue patch, or people leave.
Barley grows on the green land by the river once a year; carts carry it only if a path runs from
field to granary and is not too long. The Council gives rings when you reach a number, so you wait
for the next number and then build more. The stalls feed people when the granary has grain, but
mine often stood empty with a full granary and I never found out why."

## 9. What was not tried

- **Whether joining the streets cures D-1.** The cause stays a guess. This is what the tester would
  try next, together with the same test on a street that ends one cell short.
- **The end of the mission**: 66 residents short. Whether the number would have reached 250 with
  most homes unfed is not known.
- **A real fire, rubble, "Rebuild"**: only warnings. Whether the second watch post cleared them was
  not seen.
- **"Как это устроено", the scroll of knowledge and the "?" button**: this player never looks for
  help. They may explain D-1 and D-2.
- **The layers "Ил" and "Разлив"; pause, 2x, undo, demolish, saving**: no reason on the screen. The
  saves list was opened by the tester only, for the reason given at the top.
- **Drawing a road by dragging**: never discovered; every piece was a click.
- **Sound**: the tester cannot hear.
- **A hand on a mouse**: D-3 and D-5 should be watched with a person; their counts come from aimed
  clicks and slightly old pictures.
