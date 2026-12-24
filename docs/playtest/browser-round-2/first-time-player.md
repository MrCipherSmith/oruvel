# Playtest report: first-time player, 2026-12-24 (browser round 2)

- Address and language: `https://game.mrciphersmith.com/?debug=1`, then `&title=1` for the title
  screen; Russian (the default); seed not in the address (1).
- Version or start time: `version.txt` at the start: `b41ed1ef678e112fec67f6e5f8dfc5e2d3d8effa`
  (the title showed "Версия b41ed1ef67"). Started 2026-12-24 10:55 UTC. In the second session,
  after "В главное меню", the title showed "Версия 08b536b4c7", and `version.txt` at the end
  read `08b536b4c7e1565f29faeba57c20d768f74a35df`: the last five game days were on the newer
  build. No "new version" message was seen.
- Window: 1280x800, pixel ratio 1, software rendering. View: not turned; session 2 ended one
  wheel step farther than the start.
- Session folder: `playtest-out/first-2/` (36 screenshots) and `playtest-out/first-2b/`
  (40 screenshots), each with `session.md`. Step scripts are copied there by the runner.
- Real time and game time played: 36 minutes of real time in all.
  Session `first-2`: 14 minutes, day 1 of Gryaznik, year 1 to day 2 of Kray, year 2
  (ticks 2,880 to 10,621), all at 1x, never paused.
  Session `first-2b`: 22 minutes, day 1 of Gryaznik, year 1 to day 11 of Stebel, year 4
  (ticks 2,880 to 34,001); 1x until tick 9,246, then 4x; never paused by her.
- How it ended: time up (three game years in the second session). Goals not met.

**Why there are two sessions.** The tester misjudged the clock and closed `first-2` after 14
minutes; the profile went with it. The remaining time was played in `first-2b` from the title
again, as the same person on her second evening: she knew what the first 14 minutes had put on
the screen and nothing more. Findings about a true first contact come from `first-2`; findings
about the guide's later steps, the Council's grain, the harvest and the following years come
from `first-2b`.

**Tester's artefacts, not the game's** (all marked in the logs): in `first-2` 33 game days
passed during one slow script (ticks 4,606 to 5,935); six field clicks were aimed by cell
number at yellow land; a point-drag used as a hover placed three fields. In `first-2b` one
script was cut by a timeout and its printed refusals were lost, and the building at 4x in
year 2 took three minutes of real time, so that all of year 2 ran by during it.

## 1. Summary

She started from the title, got a path, a plot and a first family within two game months
without help, lost that family to a town placed too far from water, and on the second attempt
followed all six guide steps to fed, growing houses by day 21 of Stebel, year 1 (42 residents at
the turn of the year, 78 at the peak). The most important problem is that the town she was
guided to build then has no food from the first days of year 2 to the end of year 4: every
field she marked "on the green by the road" lies above this year's flood and falls to 0 %
fertility, the stored-barley goal never rose above the Council's 20, and the same red card
stood on the screen for more than two game years. She would come back tomorrow, because the
first hour explained itself well and the town looked alive, but she would not know what to do
differently about food.

## 2. What worked

- **Title to town.** One large button "Новая игра"; one click, a short "Долина просыпается…",
  then the town with the Council's letter and the clock stopped ("Время стоит") until
  "За дело". `first-2/001-title.png`, `003-first-look.png`, tick 2,880.
- **The letter states both goals in two rows** ("Жители 250", "В запасе: Ячмень 60") under the
  text; she took the goals from these rows and from the two pills at the top, not from the
  paragraph. `first-2/003-first-look.png`.
- **The guide's round yellow button** next to each step opens the right tray; she used it for
  path, plot, well and granary. `first-2/007-guide-button.png`, `010-guide-house.png`.
- **The guide reacts to a mistake.** Her first plot stood far from the river; within three game
  days the guide read "До этих домов колодец не достанет: подземная вода есть только возле
  поймы. Разметьте участки ближе к ней. Пойма — ярко-зелёная земля у реки. Сейчас она за
  экраном, вверху слева." and named the keys. When the green came into view the last sentence
  changed to "Пойма сейчас видна на экране". `first-2/012-plots-3.png`, `013-moved-wa.png`,
  ticks 3,832 and 4,080.
- **Warning before the loss, and the loss explained.** Card "В доме нет ни воды, ни еды. Через
  3 месяца люди уйдут." on day 5 of Rostok; three months later "Семья ушла из долины: в её
  доме не было ни воды, ни еды." `first-2/014-moved-wa-2.png`, `020-plots-near-green.png`,
  tick 6,732.
- **Refusals say what to do.** "Слишком далеко от дороги. Участок: не дальше 2 клеток от
  дороги." (tick 4,605) and the same for a field (tick 8,031) each led her to the right next
  action on the first try.
- **The ghost of a granary or stall away from the path** shows the price and "Рядом нет дороги.
  Житница не заработает, пока дорога не коснётся постройки: ставьте вплотную к дороге или
  подведите её после." She moved on until only the price showed. `first-2b/007-granary-stall.png`.
- **The Council's grain arrived the moment the first granary stood** (day 21 of Rostok, tick
  4,650): the pill went to "20 из 60". `first-2b/007-granary-stall.png`.
- **Panels give reasons.** Hut: "Всего хватает. Через 1 месяц дом вырастет. Вода: есть, колодец
  рядом. Еда: есть, запас на 3 месяца". Empty plot: "Еда: нет. Еда в селении есть, но сюда её
  ещё не донесли. Лавка должна стоять на той же дороге, недалеко от дома." Granary:
  "Простаивает. Нет работников. Работники: 0 из 6". Card: "2 постройки стоят без работников.
  Рабочих рук в селении: 2, а нужно: 9. ... Подождите новых жителей." Field at the end: "Урожай
  лежит на наделе: до житницы нет пути по дорогам, или путь слишком долог."
  `first-2b/012-house-panel.png`, `013-granary-panel.png`, `034-end-field-river.png`.
- **Fire risk is announced before any fire.** In `first-2`, with houses and no watch post, the
  guide read on day 1 of Kray, year 2: "Риск пожара в домах растёт, а дозора в городе нет.
  Поставьте дозорную вышку у дороги рядом с домами уже сейчас ... Самый высокий риск сейчас: 32
  из 100; на 100 начинаются пожары." `first-2/036-end.png`, tick 10,601.
- **View.** W and A moved the view on the first try, 120 seconds after the letter was closed
  (tick 4,080); the wheel worked both ways on the first try (`first-2b/016-zoom-in.png`,
  `017-zoom-out.png`, tick 7,829). She learned both from the guide's small text.
- **Leaving and coming back.** Menu, "В главное меню. Игра сначала сохранит город", then the
  title offered "Продолжить. Навеф. День 5 · Стебель · год 4"; the town came back with the same
  day, funds and residents, at 1x, on a newer build. `first-2b/038-title-after.png`,
  `039-continued.png`, ticks 33,793 and 33,812.
- **The town looks alive**: reapers with hats in the yellow fields, water carriers, huts that
  became bigger houses by day 21 of Serp. `first-2b/015-grown.png`.

## 3. Defects

### S1: loses progress

None.

### S2: blocks play

None.

### S3: wrong or unclear, with a way round

#### D-1: Fields marked where the guide points give one harvest and then nothing; the town has no food from year 2 on

- Severity and why: S3. Play goes on and the screen names the cause, but a player who follows
  the guide word for word ends with a town that is hungry for two game years and a stored-barley
  goal that stays at 0. For this persona it is close to S2: she did what each card said and
  the number did not move.
- Address, language, seed: `https://game.mrciphersmith.com/?debug=1&title=1`, ru, seed 1.
- Tick and hash: 33,793, hash 2773293906 (end state); the first card at tick 12,379.
- Steps: 1. New game from the title. 2. Path on cells (45..51, 15) and (51, 16..18). 3. Plots,
  well at (50, 14). 4. Guide step "Разметьте надел на зелёной пойме у дороги, пока её не
  залило": fields at (43, 15), (43, 13), (43, 17), later (43, 7..23) along a path on (45, 9..21).
  5. Granary (52, 18), stall (48, 14), watch post (49, 14). 6. Wait at 4x.
- Expected (and what led to it): the guide says a field belongs "на зелёной пойме у дороги",
  and the field's panel in year 1 said "Ожидаемый урожай: 9"; she expected about that every year.
- Actual (exact text on screen): year 1, panel "Плодородие 60 % ... Ожидаемый урожай: 9"; after
  the harvest "Под паром ... Плодородие 30 % ... Ожидаемый урожай: 0"; year 2, card "Разлив не
  дошёл до 9 наделов: свежего ила они не получили и дадут мало. Земля там лежит слишком высоко
  для такого разлива, как в этом году (Добрый). ... Размечайте наделы ближе к реке."; year 4,
  panel "Плодородие 0 % ... Ожидаемый урожай: 0 ... Вся эта земля уходит под воду, только когда
  разлив Щедрый или сильнее." Card "Еда в житницах кончилась. Лавкам нечего разносить по домам.
  К следующему урожаю разметьте больше наделов." stood from day 4 of Pervovod, year 2 to the end.
  Residents: 42 at the turn of year 2, 78 on day 10 of Rostok, year 3, 55 at the end. In year 3
  cards said "6 домов скоро опустятся на ступень."; the two houses looked at in year 4 were
  "Шалаш" with "Еда: нет. В житницах пока пусто. Урожай снимают в месяц Серп."
- Repeats: 1 of 1 (one town). All 9 fields of year 1, and 11 by year 3.
- Screenshot: `first-2b/014-field-panel.png`, `019-panel-field.png`, `024-fast-5.png`,
  `032-end-town.png`, `034-end-field-river.png`.
- Possible cause (a guess, optional): the guide's field step and the "by the road" rule lead
  to the highest strip of floodplain, which a flood of the forecast kind does not cover. The
  ghost's note says so ("Разлив этого года (Добрый) до этой земли не доходит: свежего ила здесь
  не будет."), but it stands in small type under a normal price and the click is accepted.
  Her fix in year 2 (a path toward the river with five fields) did not help either: two path
  pieces were refused with "На пути дороги стоит постройка." because her own old fields lay in
  the way, the new path stayed cut off, and the field at (37, 13) with "Ожидаемый урожай: 14"
  showed "Урожай лежит на наделе: до житницы нет пути по дорогам".

#### D-2: "Еда в житницах кончилась" and the barley goal say "nothing" while houses and stall are full

- Severity and why: S3. A red card and a goal at 0 tell her the food is gone while her people
  are fed; later, when food really is gone, the same card looks no different.
- Address, language, seed: as D-1.
- Tick and hash: 5,622 (card first seen), hash 2273634753; 9,041, hash 2693892405.
- Steps: 1. Town as in D-1 up to the stall (tick 5,157). 2. Wait 12 game days. 3. Click a hut,
  the granary and the stall.
- Expected (and what led to it): the pill "В запасе: Ячмень 20 из 60" had just appeared; she
  expected it to stay or grow, and a red card to mean real trouble.
- Actual (exact text on screen): card "Еда в житницах кончилась. Первый урожай снимают в месяц
  Серп. До тех пор людей держит вода из колодца."; pill "0 из 60"; hut "Еда: есть, запас на 3
  месяца"; stall "Простаивает. В хранилищах нет нужного товара. Работники: 1 из 2. В запасе:
  Ячмень, 14". After the first harvest (day 11 of Pylnik): granary "В запасе: Ячмень, 2", stall
  "В запасе: Ячмень, 26", pill "2 из 60". In three years the pill never showed more than 20.
- Repeats: seen at every check in `first-2b` (ticks 5,622; 7,539; 9,041).
- Screenshot: `first-2b/010-post.png`, `013-granary-panel.png`, `020-panel-granary.png`.
- Possible cause (a guess, optional): the goal counts the granary only, and the stall empties
  the granary at once. Nothing on the screen says that the goal means "left over after the
  stalls took theirs".

#### D-3: Along the edge of the green, where the guide sends her, most spots refuse a plot: "Земля здесь на двух уровнях"

- Severity and why: S3. There is a way round (keep moving the ghost), but the screen does not
  show where the ground is level, and she was told to build exactly there.
- Address, language, seed: as D-1.
- Tick and hash: 7,539, hash 1276134785; 8,680, hash 1710574345; 20,524, hash 2011888228.
- Steps: 1. Paths on (45, 9..21), (51, 15..33), (52..60, 27). 2. Plot tool. 3. Move the ghost to
  each cell two away from the path on both sides.
- Expected (and what led to it): the guide: "Разметьте у дороги участки под дома — поближе к
  зелёной пойме".
- Actual (exact text on screen): ghost red, "Земля здесь на двух уровнях. Стройте на одном
  уровне." at 48 of 68 spots (13 of 15, 24 of 37, 11 of 16); 8 plots placed. In `first-2` the
  granary found no spot touching her path in 28 ghost positions ("на двух уровнях" 9 times,
  "Через это место проходит дорога." 3, "Здесь уже что-то стоит." 3, "только на открытой сухой
  земле" 4, a price with "Рядом нет дороги" 2, and 7 whose text the tester did not record).
- Repeats: 3 of 3 sweeps, and the granary search in the other session.
- Screenshot: `first-2b/015-grown.png`, `018-grown-2.png`, `027-year2-built.png`,
  `first-2/035-granary-2.png`.
- Possible cause (a guess, optional): the dry land next to the floodplain is a staircase of
  narrow terraces. The tester probed by cell number, which is blinder than a hand moving a
  mouse; the share of refusals is a fact, how long a person needs is not measured.

#### D-4: The herald's strip went away under the cursor and the click marked a plot

- Severity and why: S3: an unwanted building and 10 rings; "Вернуть: Участок Ctrl+Z" was offered.
- Address, language, seed: as D-1 (`first-2`).
- Tick and hash: 6,944 (click); facts at 7,045, hash not noted at the click.
- Steps: 1. Plot tool in hand, three plots just marked at the bottom of the window. 2. The strip
  "Вестник: Одна семья собрала узел и ушла: в кладовой у них давно пусто. Дойдёт еда до этой
  улицы, придут другие." appears over those plots. 3. About 20 seconds later click its X at
  (938, 693).
- Expected (and what led to it): the strip closes; it has an X.
- Actual (exact text on screen): the strip had already gone by itself; the click fell on the
  ground and a fourth plot appeared, "свободно: 25", funds 1,454 to 1,444.
- Repeats: tried once.
- Screenshot: `first-2/020-plots-near-green.png` (strip over the plots), `022-well.png` (four plots).
- Possible cause (a guess, optional): the strip sits at the bottom centre, where a town in
  the lower half of the window is being built, and it leaves on a timer.

### S4: polish

#### D-5: At the first moment the letter covers part of the guide's text

- Severity and why: S4; the guide is readable once the letter is closed.
- Address, language, seed: as D-1. Tick and hash: 2,880, hash 897280309.
- Steps: 1. New game from the title.
- Expected: one text at a time. Actual: the guide's small lines ("Вид двигают клавиши W, A, S, D
  ...") run under the letter's right edge and are cut.
- Repeats: 2 of 2. Screenshot: `first-2/003-first-look.png`.

#### D-6: A refusal at the cursor lies over the herald's strip

- Severity and why: S4. Address as D-1. Tick 20,524, hash 2011888228.
- Steps: plot tool, mouse over uneven ground near the bottom while a strip shows.
- Actual: "Земля здесь на двух уровнях. Стройте на одном уровне." covers the first half of the
  strip's text. Repeats: seen once. Screenshot: `first-2b/027-year2-built.png`.

#### D-7: "песке" in a refusal, on land that looks like sand

- Severity and why: S4, a word. Address as D-1. Tick 4,080.
- Actual: "Участок: только на открытой сухой земле. На пойме, которую заливает, на скалах, песке
  и в воде не строят." The land she may build on is sand-yellow and is called "Открытая земля";
  she could not tell which yellow is "песок". Repeats: every hover over the green.
  Screenshot: `first-2/013-moved-wa.png`.

#### D-8: The guide's second step is seven lines long

- Severity and why: S4 by itself; it cost her the first family (see Confusions).
- Actual: "Разметьте у дороги участки под дома — поближе к зелёной пойме: колодец можно вырыть
  только возле неё. Семьи придут сами, от столба с флажком. Пойма — ярко-зелёная земля у реки.
  Сейчас она за экраном, вверху слева." plus three small lines about keys. She read the first
  six words and clicked the house button. Screenshot: `first-2/009-path-first-click.png`.

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 2,880 | Understand "Остановить чтение" in the letter | A button with a square; no sound reached the tester, so nothing told her that a voice was reading | Ignored it and pressed "За дело" | `first-2/003-first-look.png` |
| 3,142 | Click the ground to begin | Panel "Открытая земля. Клетка 69, 9. Высота: 15. Сухо. Плодородие: 0 %. Привлекательность: 0" | Meant nothing to her; went to the guide's button, 1 try | `first-2/006-ground-click.png` |
| 3,142 | Get the path into her hand | The guide's button opened a tray with one card; the card was not yet taken | Clicked the card too: two clicks where she expected one | `first-2/007-guide-button.png` |
| 3,343 | Know whether one piece of path is "a road" | The guide ticked step 1 after a single piece in the middle of nowhere | Went on to houses; nothing asked for a road to the flag post | `first-2/009-path-first-click.png` |
| 3,831 | Put a second plot beside the path | "Через это место проходит дорога." with a red square of four cells: she had aimed beside the path | Saw that a plot is four cells; 2 refusals, then moved on | `first-2/012-plots-3.png` |
| 4,080 | Find the green land | W and A for 1.2 s each overshot to the river on the second round | S and D back, 1 try | `first-2/014-moved-wa-2.png` |
| 4,080 | Know which green is meant | Bright green on both sides of the river; the near strip was the one | Used the nearest | `first-2/015-edge.png` |
| 4,509 | Plot on yellow by the green | "Земля здесь на двух уровнях. Стройте на одном уровне." | Second try beside it, then "Слишком далеко от дороги", then a path first | `first-2/016-plot-near-green.png` |
| 7,045 | Pick the well card | The tray "Вода и еда" has two cards; her click where the single card used to be hit nothing, and the next click showed "Открытая земля" | Clicked the card itself, 2 tries | `first-2/022-well.png` |
| 8,031 | Field on the green | "Слишком далеко от дороги. Пойменный надел: не дальше 2 клеток от дороги." twice | Path pieces one by one to the green (she never learned that a path can be drawn in one go), then 1 try | `first-2/027-field-green.png`, `029-field-placed.png` |
| 4,650 (b) | See the Council's grain arrive | The pill jumped to "20 из 60". The screenshot four game days later shows no card about it; the text "В житницу пришло зерно от Совета. Ячмень: 20. Зерно он присылает только один раз. Съестная лавка разнесёт его по домам..." was found afterwards in the bell's journal, dated day 22 of Rostok | Understood from the pill and the guide's earlier sentence; whether a card was shown for some seconds is not known | `first-2b/007-granary-stall.png`, `009-bell.png` |
| 5,600 (b) | Look at a house with a tool in hand | "Здесь уже что-то стоит." | Clicked the lit bar button again, then the house: 2 tries (known limit of the build) | `first-2b/011-house-click-tool.png` |
| 9,041 (b) | Know what to do after the sixth step | "Основа селения готова. Теперь растите его к целям Совета: больше участков, воды и наделов." and a harvest a year away | Nothing on screen suggested the speed buttons; she tried 4x because it was the only button left | `first-2b/018-grown-2.png` |
| 12,379 (b) | Act on "Размечайте наделы ближе к реке" | Card with five lines; "ближе" has no mark on the ground | Path into the green and five fields; two path pieces refused "На пути дороги стоит постройка.", which she did not connect with the later "некуда везти" | `first-2b/024-fast-5.png`, `027-year2-built.png` |
| 20,524 (b) | Understand "Слишком далеко от поймы для любого колодца: 2; такие дома можно только накормить" | The guide's third step lit again with this sentence | Dug a well by the other plots; did not know which two houses were meant ("Показать" not tried) | `first-2b/027-year2-built.png` |

(b) = session `first-2b`.

**The herald's strip and the letter, as seen without sound.** The strip is one dark bar at the
bottom centre, above the building bar, labelled "Вестник" with a small speaker, two lines of
text and an X; it leaves by itself. Lines seen: "Первая семья дошла до Навефа. Весь скарб в
одном узле на шесте. Шалаш уже стоит." (day 5 of Rostok, year 1); "Одна семья собрала узел и
ушла: в кладовой у них давно пусто. Дойдёт еда до этой улицы, придут другие." (day 1 of Serp);
"Первый колодец готов. Вода близко, холодная и чистая. Соседним домам теперь есть что пить."
(day 16 of Serp); "Год повернулся. Ни пожара, ни опустевшего дома. Нелиму завязала самый
скучный узел на шнуре и очень им довольна." (day 4 of Pervovod, year 2); "Вода пошла вверх.
Наделы скоро скроет, тропы на пойме тоже. Пусть заливает: река несёт ил." (day 18 of Pervovod);
"Вода стоит высоко, выше уже не пойдёт. На пойме хозяйничают лягушки. Дома на сухом, как им и
положено." (day 7 of Kray, years 2 and 3). Each came together with a card at the left that held
the instruction. The strip told her nothing she needed that the card did not say, except the
half sentence "Дойдёт еда до этой улицы, придут другие". It was pleasant and short. It got in
the way once (D-4), and when a tray is open it moves up into the middle of the lower third of
the map (`first-2b/022-fast-1.png`). The names in it (Тавела in the letter, Нелиму in the new
year's line) were never introduced. The cards at the left stack up to three high and cover the
left quarter of the map between y 220 and 600 for as long as the trouble lasts
(`first-2b/032-end-town.png`); the bell's number reached 69.

## 5. What felt good

- Day 5 of Rostok, year 1 (`first-2`, tick 4,080): "Первая семья поселилась в долине." and a hut
  on the plot she had clicked eight game days earlier. She had done almost nothing and somebody
  came.
- Day 16 of Serp (`first-2`, tick 7,348): the well with its turquoise roof and the line "Первый
  колодец готов", right after the screen had told her twice why the first family had left.
- Day 4 of Kolos (`first-2b`, tick 5,924): "Всего хватает. Через 1 месяц дом вырастет." in the
  hut's panel, and on day 21 of Serp the huts had become houses and reapers stood in the yellow
  fields.
- The new year's line about "the dullest knot on the cord": the only text she read to the end
  for pleasure.

## 6. What felt slow or dull

- `first-2`, ticks 4,080 to 6,732 (66 game days, 4.4 minutes at 1x): the first family sat in a
  house without water or food under the card "Через 3 месяца люди уйдут" while she looked for
  the green land; 33 of these days were the tester's slow script.
- `first-2b`, ticks 9,754 to 33,793 (601 game days, 40 minutes at 1x, 10 at 4x): the card "Еда
  в житницах кончилась" never left, the barley pill stood at 0, and her answers to the cards
  changed nothing she could see. She waited for the number in the pill to move.

## 7. Numbers at the end

| Session | Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|---|
| `first-2` | 10,621 | day 2 of Kray, year 2 | 1,407 | 14 | 0 of 60 | 11 | 2 | `reject.building.occupied` | 3900062681 |
| `first-2b` | 34,001 | day 11 of Stebel, year 4 | 1,285 | 59 | 0 of 60 | 33 | 1 | `reject.building.occupied` | 1357791710 |

- Goal population 250 met at tick: not met (highest seen 78, tick 23,442).
- Goal 60 barley stored met at tick: not met (highest seen 20, the Council's grain, tick 4,865).
- Problems the runner recorded (count and text): none in either session ("problems: none").

When each thing the guide asked for was done (the step became possible at once in every case;
the days are when she managed it):

| Step | `first-2` (first contact) | `first-2b` (second attempt) |
|---|---|---|
| Path | day 12 of Gryaznik, 4 clicks, 1 try | day 10 of Gryaznik |
| Plot | day 21 of Gryaznik, 1 try; near the green only about day 1 of Serp, after 2 refusals | day 21 of Gryaznik |
| First family | day 5 of Rostok; left on day 1 of Serp; next family by day 20 of Tok | by day 15 of Rostok (9 residents) |
| Well | day 16 of Serp, 1 try once the card was hit | day 4 of Rostok |
| Field | day 20 of Tok, after 3 refusals and 6 path pieces | day 6 of Rostok |
| Granary | not touching the path after 28 ghost positions; placed off the road on day 1 of Kray, year 2, card "Житница: рядом нет дороги, постройка не работает." | day 21 of Rostok, 1 try |
| Council's grain | not reached | same moment as the granary |
| Stall | day 3 of Pervovod, year 2, 8th ghost position | day 9 of Stebel, 8th ghost position |
| Watch post | not reached | day 19 of Stebel, 1 try |
| Fed houses | not reached | card and panel by day 21 of Stebel to day 4 of Kolos |
| Fire | none; risk text at 32 of 100 | none in three years; risk 0 to 12 % in panels |

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| Start from the title | Done | One click on "Новая игра". "Загрузить игру" was also offered on a profile that the runner had opened once before; not clicked. |
| 1. First look | Done | Her words: "A letter. I run a place called Навеф. They want 250 people and 60 of barley, no deadline. I press 'За дело'." First click after the letter: the ground. |
| 2. First thing on the ground | Done | A path piece: 4 clicks (ground, guide button, card, ground), 1 try, day 12 of Gryaznik. |
| 3. A home with people in it | Done | Day 5 of Rostok, before she understood what it needed. She understood water on day 24 of Gryaznik from the guide's changed text, and food from the card "В доме нет ни воды, ни еды". |
| 4. The goals | Done | "250 people living here and 60 barley put aside." From the letter's two rows and the pills; progress from the pills at the end: 59 of 250, 0 of 60. She does not know why the barley number goes down (D-2). |
| 5. A refusal | Done | "Через это место проходит дорога.": she believed she had hit the path; the red four-cell square showed why; a click farther off worked. "Слишком далеко от дороги" was understood at once and its remedy worked. |
| 6. Food | Partly | From the guide: fields on the green, harvest once a year in Serp, granary, stall. Begun and working in year 1; failed from year 2 (D-1). |
| 7. Look closer | Done | Keys after 120 s of running game, wheel later; both only because the guide's small text names them. Dragging with the right button was read there too and not discovered by hand. |
| 8. Explain it | Done | See below. |
| Herald's strip and letter | Done | See Confusions. |
| Guide to first fed houses | Done in `first-2b` | Day 21 of Stebel, year 1. |
| Mission's end | Failed | 59 of 250 and 0 of 60 after three game years. |
| Council's grain | Partly | The pill and the journal entry seen; the card itself not caught. |
| Fire | Not seen | No fire in either session. |

**Her five sentences to a friend** (not corrected):

1. "You get a valley and a letter, and you have to make 250 people live there and keep 60 sacks
   of barley."
2. "You click a little road, then squares for houses next to it, and people walk in by
   themselves if there is a well, and the well only works near the green grass by the river."
3. "The green grass is for fields, and once a year in one month they cut the barley and a shop
   carries it to the houses."
4. "A list on the left keeps telling you what is wrong, and a herald says nice things at the
   bottom."
5. "After the first year the barley was always zero and it kept saying to make more fields
   closer to the river, and I did, and it was still zero, so I think you need a lot more fields
   or I did something wrong with the flood."

## 9. What was not tried

- **Victory, a real fire, rubble and "Rebuild"**: not reached or did not happen.
- **Pause, 2x, undo, demolish, saving by hand, the saves list, quick save and load**: the
  persona had no reason shown on screen; the menu was opened once and only "В главное меню" used.
- **"Показать" on cards, the letter button at the top right, the sound button, "Остановить
  чтение"**: not clicked.
- **Drawing a path by dragging**: she never found it; every piece was a click. Whether the
  screen teaches the drag was therefore not tested, only that it did not occur to her.
- **English, reload, resize, a click on a walker**: not tried.
- **Sound**: the tester cannot hear; whether the strip matches the voice is not judged.
- **A hand on a mouse**: ghost positions were probed by cell number. The counts in D-3 are
  exact; how long a person needs to find level ground should be watched with a human.
- **Would try next**: the same start with fields marked only where the ghost says the flood
  reaches, to see whether the guide's wording alone can lead there; and a granary next to the
  fields, to see whether the pill then rises.
