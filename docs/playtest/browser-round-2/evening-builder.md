# Playtest report: evening builder, 2026-12-24

- Address and language: `https://game.mrciphersmith.com/?debug=1`, Russian, seed not in the address (1)
- Version or start time: commit `b41ed1ef678e112fec67f6e5f8dfc5e2d3d8effa` in `version.txt` at
  10:55 UTC; the title screen showed "Версия b41ed1ef67" until the end. The card "Готова новая
  версия игры" appeared between ticks 5050 and 5754 and was not pressed; at 11:24 UTC
  `version.txt` named `08b536b4c7e1565f29faeba57c20d768f74a35df`.
- Window: 1280x800, pixel ratio 1
- Session folder: `playtest-out/evening-2/` (`session.md`, 87 pictures, the step scripts)
- Real time and game time played: 30 minutes. Town 1: tick 2880 to 12986, that is 253 game days,
  from day 1 of Грязник, year 1, to day 13 of Грязник, year 2. Town 2: tick 2880 to 3043, four
  days. About three quarters of the real time was spent in a pause (the saves screen counted 4
  minutes of play for town 1 at tick 7784). 4x was used for five months in all, because the
  session is short; the persona would have stayed at 1x and 2x.
- How it ended: time up (the tester's own limit for play; both goals open: 81 of 250, 0 of 60)

## 1. Summary

In four sittings the evening builder raised a street of twelve houses with 81 residents, lived
through one harvest and one flood, and came back to exactly the town she had left after a named
save, a quick load, a visit to a second town and three trips through the title. The most
important problem is that the house-lot preview lets her mark a tidy quarter on the one wide
level terrace without a word, and only afterwards does the game say that no well can ever reach
five of those eight lots, while the ground where a well does work is so broken by level steps
that only scattered single lots fit. She would open the game tomorrow, for the street at the
near zoom, the flood and the Herald's lines, but with the feeling that her pretty quarter was a
mistake nobody warned her about, and that the screen talks a little too much.

## 2. What worked

- **The named save and "Continue".** Saved as «Вечер первый» at tick 5050 (day 7 of Стебель,
  1 013 rings, 10 residents, 20 buildings, guide on its third step, six entries in the log); the
  notice said "Сохранено: «Вечер первый».". "В главное меню" showed the title with "Продолжить /
  Навеф / День 7 · Стебель · год 1". After "Продолжить" the town had the same money and
  buildings, the same guide step and all six log entries (`035`, `036`, `038`, `039`). My check
  came 60 seconds late through my own step script, at tick 5641, which fits a start at 5050.
- **The quick save and the quick load.** Ctrl+S at tick 7778: "Быстрое сохранение записано.".
  Then a watch post and six days at 2x (tick 8028, 983 rings, 43 residents). Ctrl+L asked first
  ("Загрузить быстрое сохранение? … Нынешний город игра сначала запишет в автосохранение.",
  the safe button "Остаться" in focus). After "Загрузить": tick 7784, 1 013 rings, 30 residents,
  no watch post, the same guide text (`052`–`055`).
- **Two towns.** "Новая игра" began a second Naveth without touching the first. The saves screen
  said "2 города · 9 сохранений" and grouped them as "Навеф, город 2" and "Навеф", each row with
  kind, name, date in the game, residents, time played and the time it was written (`061`). The
  top row of "Навеф" brought back town 1 at tick 7792: 1 013 rings, 30 residents, 20 buildings,
  the log complete (`062`, `063`).
- **A third return**, by "Продолжить" at the end: left at tick 12981, back at 12985, 1 063
  rings, 81 residents, 22 buildings; the guide, which I had closed, was still closed (`085`,
  `086`).
- **Previews that tell the truth.** The road showed its price and built its own steps over the
  terraces (`006`); the well showed its reach as a tint (`011`); the level lines appear when a
  building is in hand (`008`); the granary warned "Рядом нет дороги. Житница не заработает, пока
  дорога не коснётся постройки…" (`024`); the flood plot said before the click whether this
  year's water reaches the ground (`022`, `023`). Every refusal gave its reason.
- **Undo.** A watch post put in a wrong place: 1 013, then 983, then "Вернуть: Дозорная вышка"
  and 1 013 again, 20 buildings (tick 5754, `048`, `049`).
- **Demolishing.** An empty lot went at once, with "Вернуть: снесённое" offered; a lived-in
  house asked "Снести эту постройку? … Из них домов с жителями: 1 … Оставить / Снести", and
  Escape kept the house (tick 7792, `064`).
- **The flood was announced and could be read.** In Пыльник a card: "Чтение Метки. Грядущий
  разлив: Добрый." and the top bar changed from "Прогноза пока нет" to "Прогноз: Добрый" (tick
  8780, `065`). In Первовод: "Через 12 дней вода начнёт подниматься. Всё, что стоит на пойме,
  зальёт. Наделам это на пользу, а дома и дороги лучше держать выше." (tick 9797, `066`). The
  water then lay over the low fields and stopped below the high ones (`067`), and afterwards a
  card named the cost: "Разлив не дошёл до 2 наделов: свежего ила они не получили и дадут мало."
  with the reason and the remedy (`073`).
- **The Council's grain.** The log of day 9 of Росток, year 1: "В житницу пришло зерно от Совета.
  Ячмень: 20. Зерно он присылает только один раз. / Съестная лавка разнесёт его по домам. Оно для
  первых семей, пока не свезут свой урожай." The goal pill showed "20 из 60" and the granary's
  panel "В запасе: Ячмень, 20" (tick 5050, `028`, `029`, `032`). I did not see the card when it
  came: the town was running at 2x and I looked 22 game days later. The log had kept it.
- **The log and "Показать".** A click on "Показать" beside "Съестная лавка: некому работать."
  turned the view to the stall, marked it and opened its panel (tick 12986, `087`).
- **A walker answers.** "Лавочник / Занятие: Лавочник / Откуда: Съестная лавка [Показать] / Несёт
  лоток лавки / Цель: обход улиц / Следить" (tick 5754, `043`).
- **No fire.** The risk stood in every panel (8 %, later 32 %); the guide warned at "32 из 100;
  на 100 начинаются пожары" (tick 10824, `067`); after the watch post the panels showed 0 %.
- The runner recorded no console error, exception or failed request.

## 3. Defects

### S1: loses progress

None.

### S2: blocks play

None.

### S3: wrong or unclear, with a way round

#### D-1: The house-lot preview allows lots that no well can ever reach, and says nothing
- Severity and why: S3. Play goes on, but the persona's first quarter is built in the wrong
  place on the word of the preview, and the game tells her only afterwards. The other tools warn
  in the preview (granary without a road, plot above the flood); this one does not.
- Address, language, seed: `https://game.mrciphersmith.com/?debug=1`, ru, seed 1.
- Tick and hash: tick 3096, hash 930016887 (after the eight lots); window 1280x800, one zoom step
  farther than the start, view on (59, 6).
- Steps: 1. New town, pause. 2. Road from (72, 0) to (72, 6) and on to (46, 6). 3. House lot
  tool; hover and click (56, 4), (58, 4), (60, 4), (62, 4), (56, 7), (58, 7), (60, 7), (62, 7).
  4. Well tool: hover (55, 8), (54, 5), (54, 8), (53, 8), then build at (52, 8).
- Expected: the guide had said "поближе к зелёной пойме: колодец можно вырыть только возле неё",
  so a lot that is too far for any well would say so in its preview, as the granary and the plot
  do.
- Actual: each preview said only "10 колец" and each lot was built. The well's hint refused
  (55, 8), (54, 5), (54, 8) and (53, 8), and a click at (53, 8) built nothing: "Здесь нет подземной воды: колодец роют рядом с поймой,
  зелёной землёй у реки." With the well at (52, 8) the guide changed to "Вода доходит не до всех
  домов. Без неё: 6 домов, из них с жильцами: 0. Слишком далеко от поймы для любого колодца: 5;
  такие дома можно только накормить." Eight months later a card read "В доме нет ни воды, ни еды.
  Через 3 месяца люди уйдут."
- Repeats: tried once (eight lots, eight silent previews).
- Screenshot: `009-lots.png`, `010-well-near-houses.png`, `013-lot-panel.png`,
  `017-families-walk.png`, `067-run-2.png`.
- Possible cause (a guess): the lot's preview checks ground and road only. Nothing on the map
  shows where the groundwater ends, with the lot tool or with the well tool. A second half of the
  same trouble: between the well and the green ground I found 15 places for a lot among 108
  tried (x 44 to 55, y 3 to 11); the rest were "Земля здесь на двух уровнях" or taken. A row of
  houses cannot be laid where water is (`018-lot-search.png`).

#### D-2: A house says "there is food in the settlement" while the granary is empty
- Severity and why: S3, a wrong text in the first lines of the panel the player opens to ask why.
- Address, language, seed: as above.
- Tick and hash: tick 5754, hash 1754979307; again at tick 10856, hash 1689039393.
- Steps: 1. Town as in D-1, with a granary at (45, 7) and a food stall at (64, 7) on the same
  road. 2. Let the Council's 20 barley be eaten. 3. Click the house at (56, 4).
- Expected: a line that agrees with the card on screen, "Еда в житницах кончилась.", and with
  the goal pill "0 из 60".
- Actual: "Еда: нет / Еда в селении есть, но сюда её ещё не донесли. Лавка должна стоять на той
  же дороге, недалеко от дома." The stall stood on that road, at the east end of the same row
  of lots.
- Repeats: 2 of 2 (the house at (56, 4), the lot at (60, 7)).
- Screenshot: `044-house-panel.png`, `069-dry-house-panel.png`.

#### D-3: The Herald counts more hands than are needed and still reports buildings without workers
- Severity and why: S3, the text contradicts itself.
- Address, language, seed: as above.
- Tick and hash: read at tick 12986, hash 2183848398; the entry is dated day 2 of Грязник, year 2.
- Steps: 1. Town 1 at the end of the session. 2. Open the log with the bell.
- Expected: fewer hands than needed, as in the earlier entries ("Рабочих рук в селении: 4, а
  нужно: 20.").
- Actual: "4 постройки стоят без работников. / Рабочих рук в селении: 24, а нужно: 23. Позовите
  новых жителей — разметьте ещё участки."
- Repeats: seen once.
- Screenshot: `086-log-3.png`.

#### D-4: The stall says "no workers" and "on the way: vendor" in the same panel
- Severity and why: S3, the first line does not answer the question; the player cannot tell
  whether the stall lacks people or goods.
- Address, language, seed: as above.
- Tick and hash: tick 12981, hash 2281086836.
- Steps: 1. Town 1 with 81 residents, granary empty since Первовод. 2. Click the stall (64, 7).
- Expected: one reason. The log said "Съестная лавка: некому работать. Рабочих рук в селении: 24,
  а нужно: 27."
- Actual: "Съестная лавка / Простаивает / Нет работников. / Работники: 0 из 2 / В запасе пусто /
  В пути: Лавочник [Показать]".
- Repeats: 2 of 2 (ticks 12981 and 12986).
- Screenshot: `083-stall-mark-panel.png`.

#### D-5: A grey mark stands over a building whose panel says "Работает"
- Severity and why: S3 rather than S4, because the mark is the only sign on the map that
  something is wrong and the panel denies it.
- Address, language, seed: as above.
- Tick and hash: tick 5050, hash 1086650198.
- Steps: 1. Town as in D-1, three weeks after the granary and the stall were built. 2. Click the
  granary (45, 7), then the stall (64, 7).
- Expected: the panel's first line explains the mark.
- Actual: the granary: "Житница / Работает / Работники: 2 из 6 / В запасе: Ячмень, 20"; the
  stall: "Съестная лавка / Работает / Работники: 1 из 2 / В запасе пусто". Both carried the grey
  mark. At tick 12981 the stall carried the same mark with "Простаивает".
- Repeats: 2 of 2 buildings. I did not hover the mark itself.
- Screenshot: `028-month5.png`, `029-granary-panel.png`, `030-stall-panel.png`.
- Possible cause (a guess): the mark means "not fully staffed" and the status line means
  "staffed at all".

#### D-6: The Herald advises a well for houses that, by the guide, no well can reach
- Severity and why: S3, advice that cannot be followed, repeated twice in one month.
- Address, language, seed: as above.
- Tick and hash: read at tick 5754, hash 1754979307; entries of days 11 of Росток, 14 and 19 of
  Стебель, year 1.
- Steps: 1. Town as in D-1. 2. Open the log.
- Expected: the same advice as the guide beside it ("такие дома можно только накормить").
- Actual: "4 постройки стоят без работников. / Рабочих рук в селении: 4, а нужно: 20. Свободные
  участки есть, но не до всех домов доходит вода, а без воды и еды семьи уходят. Выройте колодец
  возле домов без воды." In year 2 the wording was right for one card ("Колодец до этого дома не
  достанет… Размечайте участки ближе к ней.") and doubtful for another, see section 4, tick 10824.
- Repeats: 3 of 3 entries of this kind in year 1.
- Screenshot: `039-herald-log-after.png`.

### S4: polish

#### D-7: A road drag that ends under the guide panel builds nothing and says nothing
- Severity and why: S4; the view can be moved, the guide can be closed.
- Address, language, seed: as above; town 2.
- Tick and hash: tick 2888, hash 2912228024; start zoom, view as at the start, then on (66, 9).
- Steps: 1. New town from the title, "За дело", pause. 2. Road from (72, 0) to (72, 4): built,
  15 rings. 3. Drag from (72, 4) to (62, 4); the end lies under the guide panel.
- Expected: the road, or a word why not.
- Actual: no road, no text, treasury still 1 485. With the view on (66, 2) the same drag built
  the road (1 455).
- Repeats: 2 of 2 with the end under the panel.
- Screenshot: `058-script-stopped.png`, `059-script-stopped.png`.

#### D-8: The "new version" card has a button of another style and stays on every screen
- Severity and why: S4, "an object of another style" in the persona's words.
- Tick and hash: from tick 5754 to the end.
- Actual: "Готова новая версия игры. [Сохранить и обновить]", the button white with black text
  and square corners among the game's dark rounded ones. It also lay over the saves screen.
- Repeats: every screen after it appeared.
- Screenshot: `038-continued.png`, `061-saves-screen.png`.

#### D-9: The quick-load question shows "4 мин" without a word for it
- Actual: "День 3 · Ток · год 1 · 4 мин". The saves screen later showed that this is "Время
  игры". Tick 8028. `054-quickload-ask.png`.

#### D-10: Demolish calls a lived-in house a lot
- Actual: the hint "Снос: Участок" and, in the question, "Участок: 1", over a house whose panel
  is titled "Шалаш" with "Жители: 5 из 5". Tick 7792. `064-demolish-ask.png`.

#### D-11: A click on bare ground opens a panel of numbers
- Actual: "Открытая земля / Клетка 47, 27 / Высота: 9 / Сухо / Плодородие: 16 % /
  Привлекательность: 0". It opened three times when a click of mine missed a card. The tile and
  height lines read like a surveyor's sheet beside the Herald's voice. Tick 10856.
  `068-show-house.png`.

#### D-12: Newcomers cross open ground along the valley's edge instead of taking the road
- Actual: three families in a row on the bare terrace north of the road, between the waymark and
  the houses. Ticks 7778 and 7792. `051-month7.png`, `064-demolish-ask.png`.

#### D-13: The guide and the cards together cover much of a small town
- Actual: at tick 12286 the guide (about 430 by 140 points, top middle) and three red cards (the
  whole left edge from the top bar to the dock) were on screen at once, with the Herald's strip
  over the dock; the cards do not go until closed, and the pile moves when one leaves, so that a
  cross is no longer where it was. `073-recede-2.png`.

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 2880 | Lay out the quarter during the pause the game began with | Under the letter: "Время стоит". After "За дело": "Сейчас: 1×", the town running | Pressed Space when I noticed, five game days later (part of that was my own reading) | `004-after-letter.png`, `005-far.png` |
| 2880 | "Слушать письмо" | The button became "Остановить чтение"; nothing else changed, no line was marked | Nothing to do; I cannot hear | `003-letter-listen-2.png` |
| 3096 | Mark a row of lots with one drag | One lot's preview at the end of the drag, refused: "Земля здесь на двух уровнях. Стройте на одном уровне." | Single clicks, first try | `008-house-row1.png` |
| 3096 | Dig the well beside the houses | Four tiles refused for want of groundwater; nothing on the map shows where it ends | Walked the mouse toward the green until the hint showed a price: seven hovers, the click on the second try | `010-well-near-houses.png`, `015-well-built.png` |
| 4137 | Mark a field on the green ground at the road's end | "Пойменный надел: только на пойме. Пойма — ярко-зелёная земля у реки, которую заливает разлив." at the edge of the green; further in, "Слишком далеко от дороги. Пойменный надел: не дальше 2 клеток от дороги." | Drew the road further into the green, then the drag worked at once | `020-plot-hover.png`, `021-plots.png` |
| 4137 | Know whether the coming flood reaches my field | The plot: "Разлив этого года (Добрый) до этой земли не доходит". The top bar: "Прогноза пока нет" | Took "this year's" for the flood to come and moved two more fields lower; it proved right, but the two lines seemed to disagree | `022-plot-panel.png` |
| 10824 | Help the house of the card "В доме нет ни воды, ни еды. Через 3 месяца люди уйдут. … выройте колодец не дальше 5 клеток от домов." | The four tiles I had tried between the well and the dry houses have no groundwater | Not solved. I do not know which house was meant: my click on "Показать" missed, the pile had moved | `067-run-2.png`, `084-dry-house.png` |
| 12286 | Add fields 6 by 2 on the low ground | The hint at (28, 4): "8 колец / Разлив этого года (Добрый) доходит до всей этой земли."; the drag: "Земля здесь на двух уровнях." | Fields 4 by 2 on the second try | `074-new-fields.png`, `077-new-fields-2.png` |
| 12725 | Close two cards and the guide for a picture | Cards that had moved since I looked | Third try, after a new look. The guide left a button "Что дальше?" | `079-guide-closed.png`, `082-final.png` |

## 5. What felt good

- The road climbing the terraces on its own little wooden steps (tick 3096, `006`).
- The first family: two small figures with a bundle beside the first reed hut, and the card
  "Первая семья поселилась в долине." (tick 4137, `017`).
- The street from near (zoom steps 4 to 6): reed huts with a jar and a fire bowl in each yard,
  clay houses with an awning after the first step up, people with wrapped heads and wide straw
  hats carrying jars and sheaves, the watchman with a red flag (ticks 5754 and 12725, `040`,
  `075`). Houses, yards, workplaces and people are easy to tell apart there; at step 2, where
  she lays out, people read as people but not by trade.
- The harvest: the green fields turned to stubble and reapers carried sheaves to the granary
  (tick 7778, `051`).
- The flood: blue water over the low fields, the high ones dry, and the Herald: "Вода стоит
  высоко, выше уже не пойдёт. На пойме хозяйничают лягушки. Дома на сухом, как им и положено."
  (tick 10824, `067`).
- The Herald's strip in general. Short, dry, kind: "Год повернулся. Ни пожара, ни опустевшего
  дома. Нелиму завязала самый скучный узел на шнуре и очень им довольна." It sits over the dock
  and never covered anything I needed. The letter is short and has a voice ("Ил там жирный,
  комары тоже.").
- No countdown anywhere but "через 3 месяца", and nobody left in the year I played.

## 6. What felt slow or dull

- Tick 3096 to 3961, 22 game days, 1.4 minutes at 1x: eight fenced lots and nobody on the road.
  The lot's panel did say why ("кто придёт, решается в начале месяца").
- From day 13 of Стебель to day 1 of Серп, year 1 (about 36 days, 2.4 minutes at 1x), and from
  day 5 of Первовод, year 2, to the end at tick 12986 (80 days, 5.3 minutes at 1x): the granary
  was empty, the red card "Еда в житницах кончилась." stayed, and there was nothing to do about
  food but wait for the next harvest.
- Money: the treasury did not move for months ("0 за месяц"), then +130 once at the turn of the
  year. With 1 063 rings and nothing useful to buy near the water, the persona had no decision
  to make.

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 12986 | day 13 of Грязник, year 2 | 1 063 | 81 | 0 из 60 | 22 (12 houses and lots, 6 flood plots, well, granary, food stall, watch post) | 2 | "Земля здесь на двух уровнях. Стройте на одном уровне." | 2183848398 |

- Goal population 250 met at tick: not met (81)
- Goal 60 barley stored met at tick: not met (highest seen: 20, the Council's grain; first own
  harvest 17 and 6)
- Problems the runner recorded (count and text): none

Town 2 at its named save «Второй город»: tick 3043, day 5 of Грязник, year 1, 1 445 rings, one
lot, hash 408228250.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. The beginning | Done | The letter is short and pleasant. She looks forward to the reed crown "на поносить" and to the silt. She does not know where the river is (it is off screen), nor that water is the thing that decides where houses go. |
| 2. A quarter during the pause | Partly | Eight lots, then five more, and a well, all in a pause. The previews agreed with the result for roads, wells, plots and the granary; for lots they did not (D-1). |
| 3. The first families | Done | Lots on day 6 of Грязник, families on the road on day 4 of Росток, the first hut on day 6: 24 days. They are easy to see. The wait is right once the panel has explained the month. |
| 4. The year | Done | Plots, first harvest (17 and 6), the flood. The screen told when (12 days ahead) and what it would touch (the plot's hint and panel). |
| 5. Ask why | Done | Granary with a mark: no answer (D-5). Stall: two answers (D-4). Far lot: a clear answer. House without food: a wrong one (D-2). High plot: a clear answer ("Плодородие 9 % … до этой земли не доходит"). |
| 6. The nearest view | Done | All six steps and four headings seen. She lays out at step 2, plays at 3, admires at 5 and 6. People are large enough to be liked from step 4. |
| 7. A mistake | Done | Undo gave the money back; the lived-in house was asked about. |
| 8. The evening's end | Partly | The goals are far. The picture she would show: `075-street-near.png`, or `082-final.png` with the guide closed. |
| Round 2: sittings | Done | Named save, title, "Continue"; quick save and quick load once each; a third return. Each time the same town. |
| Round 2: a second town | Done | The saves screen made it clear: two groups, the second numbered. Two things could be clearer: both towns are called "Навеф", and the title's "Продолжить" names only "Навеф" and a date; and the group of town 1 listed three autosaves written in the same minute, of which the second (day 9 of Ток, 43 residents) is a later date than the first (day 3 of Ток, 30 residents), because it is the town I gave up by the quick load. |
| Round 2: the town as a place | Done | See sections 5 and D-13. |
| Round 2: fire or the Council's grain | Partly | The grain came; I read it in the log, not at the moment. No fire. |

## 9. What was not tried

- A fire: none started in the year played.
- The Council's grain card at the moment it appears: missed at 2x.
- "Следить" on a walker, and following him: not pressed, for time.
- "Показать" on a card (only in the log): two clicks missed because the pile moved.
- Hovering the grey mark over a building, and the bell's count.
- "Копия города в файл", "Добавить из файла", "Удалить" on the saves screen, and loading the
  named save «Вечер первый» itself (I came back to it by "Продолжить").
- The card "Сохранить и обновить": the protocol says to finish on the first version.
- 1x for long stretches, a second year, and both goals: time.
- English, other window sizes, a reload of the page by hand.
- Next I would try: a quarter laid out by the water from the first minute, to see whether a
  pretty street is possible there at all; a second well; and a whole evening at 1x with the
  cards left alone, to see how many pile up.
