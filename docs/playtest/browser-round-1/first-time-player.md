# Playtest report: first-time player, 2026-12-23

- Address and language: `https://game.mrciphersmith.com/?debug=1`, Russian (default), never changed. No seed in the address (seed 1).
- Version or start time: commit `bdaf0405d6a83e91fd33ebffcc7ca2397d7deb16` (from `version.txt`, read at 23:49 UTC); session started 2026-12-23T23:49:06Z.
- Window: 1280x800, software rendering, pixel ratio 1.
- Session folder: `/home/user/silt-and-sun/playtest-out/first-time-1/` (`session.md`, 92 screenshots, copies of the step scripts).
- Real time and game time played: 30 minutes of the 45 allowed; 27,921 ticks = 698 game days = 2.9 game years (first look at tick 3,088, day 6 of Грязник, year 1; last facts at tick 30,801, day 3 of Спад, year 4). About 9,900 of those ticks ran at 4x, the rest at 1x. Never paused by her.
- How it ended: time up. The game-year limit was 880 ticks away, and the runner's holding command was stopped by the machine's own time limit at 00:19:05 UTC, right after the last inspection step. Goals not met. The persona did not give up.

**Not the persona's doing (tester errors, all in `session.md`):** step scripts `s02` and `s46` were each run twice by mistake (the second runs only repeated inspecting clicks; nothing was built); `Escape` was pressed once (she would not know the key); one helper call made a fourth refused click with the house tool; in `s40` the path tool was not in hand, so six "stones" were plain clicks and four game months passed at 4x with nothing built; twice a click meant for a card fell on the map because the card stack had changed during my thinking pause. Where these touch a finding, it is said there.

## 1. Summary

She built a town of 15 houses with 73 people of the 250 asked, two wells, eight fields, a granary, a stall and a watch tower, saw houses grow and the mood reach «Радость», and brought in two harvests; barley stood at 4 of 60 at the end. The most important problem is that the three service buildings were all accepted at places that do not touch the path, with only a price in the preview, and then did not work, and for the granary the texts that followed named other causes (no workers, no room), so the first harvest lay on the fields for about 50 game days until she clicked the granary itself. She would come back tomorrow, but unsure of herself: the town visibly lives and every house explains what it lacks, yet a red card that never leaves says ever more houses have no water (24, with 15 standing), so she believes she is failing.

## 2. What worked

- The one-line guide with its yellow button led her through all six steps in order; each step was ticked off right after her action (ticks 4,094 / 5,289 / 7,013 / 8,005 / 9,000 / 10,648; `013`, `021`, `034`, `040`, `046`, `053`).
- The first thing was on the ground 25 game days (99 seconds at 1x) after the first look, on the second try (`013`).
- The house panel says in two short lines what is missing and what to do: «Колодец сюда не достанет: подземная вода есть только возле поймы. Этот дом можно только накормить.» / «Еду в селении не растят. Разметьте надел на пойме.» (tick 6,288, `029`). This is where she understood water and food.
- «Показать» on a card moves the view to the place and opens its panel (ticks 6,288, 11,510, 11,813; `029`, `057`, `058`).
- Refusal and hover texts that named a remedy and were right: «Здесь нет подземной воды: колодец роют ближе к реке.» (`024`), «Земля здесь на двух уровнях. Стройте на одном уровне.» (`064`), «Вода: нет. Выройте колодец не дальше 5 клеток от дома.» (`082`), «Съестная лавка: рядом нет дороги... Доведите дорогу до самой постройки.» (`048`).
- The preview follows the mouse and turns red with a reason before any click; with it she found the narrow strip where a well is allowed on the first click (tick 7,013, `033`, `034`).
- The wheel brings the picture nearer toward the mouse; that became her way to travel (tick 6,649, `032`).
- Paths: 34 single-click stones, none refused; steps appear by themselves where the land drops (`038`).
- Flood cards came in time and in plain words: «Через 12 дней вода начнёт подниматься...» (`047`), the water rose and fell on screen (`053`, `075`, `084`).
- One path stone to the granary: five game days later «Работает. Работники: 6 из 6. В запасе: Ячмень, 16» and the goal read «16 из 60» (tick 18,597, `073`).
- Houses grew to «Мазанка», 8 of 8 people, «Людям здесь хватает и воды, и еды.» (tick 30,716, `087`).
- No console error, exception or failed request in the whole session.

## 3. Defects

### S1: loses progress
None.

### S2: blocks play
None.

### S3: wrong or unclear, with a way round

#### D-1: The preview accepts a place where the building will not work, showing only its price
- Severity and why: S3. All three service buildings she placed stood idle; the way round is a path stone. For the granary it cost the first harvest about 50 game days (see D-2).
- Address, language, seed: `https://game.mrciphersmith.com/?debug=1`, ru, seed 1, window 1280x800.
- Tick and hash: granary tick 8,719 (facts 8,747, hash 1959629065); stall tick 8,974 (facts 9,001, hash 1972492809); tower tick 10,612 (facts 10,650, hash 2697454157).
- Steps: 1. Path on tiles (43..50, 13). 2. «Житница», move the mouse to tile (49,15): text at the mouse «80 колец», preview not red; click. 3. «Съестная лавка» at (47,11): «25 колец»; click. 4. «Дозорная вышка» at (54,10): «30 колец»; click.
- Expected (and what led to it): a working building; the guide said «Постройте у дороги житницу и съестную лавку» and «Поставьте рядом с домами дозорную вышку», and house spots had been accepted "not farther than 2 squares" from the path. The granary and the stall stood one square off the path, the tower four squares from its end.
- Actual: all three were built and none worked. Cards after 1 to 15 game days: «Съестная лавка: рядом нет дороги, постройка не работает. Доведите дорогу до самой постройки.» and the same for «Дозорная вышка»; the granary's panel: «Простаивает. Нет дороги: постройка не работает. Работники: 0 из 6».
- Repeats: 3 of 3 buildings.
- Screenshot: `043-granary-preview.png`, `048-cards-1.png`, `055-house-panel-new.png`, `069-granary-panel.png`.
- Possible cause (a guess): the placement rule does not ask for a touching path, the working rule does.

#### D-2: For the idle granary, the card and the field's panel name other causes than the granary's own panel
- Severity and why: S3, at the upper end. Play went on, but the texts sent her the wrong way (more houses) for a whole harvest month.
- Address, language, seed: as D-1.
- Tick and hash: card first seen tick 16,707 (facts 16,711, hash 1128738761); field panel tick 17,343 (hash 1118922943); granary panel tick 17,564 (facts 17,802, hash 1723726665).
- Steps: 1. Granary as in D-1, left without a touching path. 2. Four fields by the path on the green. 3. Wait for month Серп of year 2. 4. Read the red card, click its «Показать», then click the granary.
- Expected (and what led to it): the card names the cause, and «Показать» shows the building that is at fault.
- Actual: card «Урожай лежит на наделе: его некуда везти. Случаев: 4 — В житнице некому работать. Ей нужны свободные руки, а значит, новые жители.» «Показать» opened a field, whose panel said «Урожай некуда везти: нет хранилища со свободным местом.» (the granary was empty). Only the granary's panel said «Нет дороги: постройка не работает.» The Herald's log holds «День 4 · Пыльник · год 1 — Житница: рядом нет дороги, постройка не работает.»: that card was not on screen in my screenshots of day 3 and day 9 of that month (`044`, `046`), so it stood less than 6 game days, and it did not return in the 11 months the granary stayed idle.
- Repeats: tried once (one granary).
- Screenshot: `067-y2-serp.png`, `068-show-harvest.png`, `069-granary-panel.png`, `072-bell.png`, `073-granary-joined.png`.
- Possible cause (a guess): the harvest card reads "0 of 6 workers" without asking why there are none.

#### D-3: The card «N домов без воды и еды» counts more houses than exist, and houses that have water
- Severity and why: S3. A goal-like number on screen disagrees with the panels; it is the loudest text in the game and it told her she was failing.
- Address, language, seed: as D-1.
- Tick and hash: tick 18,597 (facts 18,603, hash 1927105766); tick 30,716 (facts 30,745, hash 2705625362).
- Steps: 1. Three house spots far from the green (tiles 69,3 / 69,5 / 69,7), never demolished. 2. A well and nine, later twelve, house spots near it. 3. Watch the top red card.
- Expected (and what led to it): the number of houses that now lack water and food, as the words say.
- Actual: the number only rose: 3, 4, 5, 6, 7, 8, 11, 12, 13, 15, 16, 17, 21, 23, 24. At tick 18,597 «13 домов без воды и еды. Люди скоро уйдут.» with 12 houses standing; at tick 30,716 «24 дома без воды и еды» with 15 houses standing, beside an open house panel «Людям здесь хватает и воды, и еды.» The body always reads «Колодец до этого дома не достанет: подземная вода есть только возле поймы. Размечайте участки ближе к ней.», also when all five houses by the well had «Вода: есть, колодец рядом» (tick 12,087).
- Repeats: every look from tick 9,369 to the end.
- Screenshot: `073-granary-joined.png`, `087-house-end.png`, `059-house-46-15.png`.
- Possible cause (a guess): it counts cases since the start, like «N семей ушли» beside it.

#### D-4: New families fill the houses that cannot get water while houses with a well stand empty
- Severity and why: S3. Nothing on screen says how a family picks a house; the town lost 21 families over the session and the houses she built correctly stayed empty for months.
- Address, language, seed: as D-1.
- Tick and hash: tick 11,510 (facts 11,511, hash 2582564553); tick 12,087 (hash 2605462509).
- Steps: 1. Three house spots by the flag, with no well in reach. 2. Five house spots beside a well, from tick 9,369 to 10,298. 3. Wait and click the houses.
- Expected (and what led to it): families go to the houses with water; the cards say «Размечайте участки ближе к ней».
- Actual: tick 11,510, a house by the flag: «Жители: 5 из 5», «Ни воды, ни еды... Так уже 20 дней». Tick 12,087: all five houses by the well «Вода: есть, колодец рядом», «Жители: 0 из 5» (one «Сюда уже идёт семья»), top bar 19 people. At tick 17,802 two of the six well houses I clicked were full. Cards: «2 семьи ушли» (tick 8,746) up to «21 семья ушла» (tick 29,544).
- Repeats: seen at both checks; not tried in a second session.
- Screenshot: `057-show-5-houses.png`, `059-house-46-15.png`, `060-house-52-15.png`.
- Possible cause (a guess): the house nearest the entry is filled first.

#### D-5: The workers card says «разметьте ещё участки» while the top bar shows free places
- Severity and why: S3. She followed it and built four more houses that also stood empty.
- Address, language, seed: as D-1.
- Tick and hash: tick 11,510 (facts 11,511, hash 2582564553); tick 12,640 (facts 12,641, hash 2396063639).
- Steps: 1. Town as in D-4. 2. Read the orange card.
- Expected: advice that fits «свободно: 30».
- Actual: «2 постройки стоят без работников. Рабочих рук в селении: 3, а нужно: 5. Позовите новых жителей — разметьте ещё участки.» with «свободно: 30»; later «6 построек... Рабочих рук в селении: 4, а нужно: 9» with 19 people and «свободно: 20».
- Repeats: 3 of 3 times the card was read.
- Screenshot: `057-show-5-houses.png`, `062-fields-more.png`.

#### D-6: A red warning stands at the mouse right after every successful placement
- Severity and why: S3 rather than S4, because a newcomer reads it as "that was wrong": after her first success she believed she had made a mistake, and the third house was drawn red.
- Address, language, seed: as D-1.
- Tick and hash: tick 4,094 (facts 4,124, hash 2904351959); tick 5,289 (facts 5,290, hash 108745204); tick 7,013 (facts 7,014, hash 2201481512).
- Steps: 1. «Тропа», click a free tile. 2. Do not move the mouse.
- Expected: the new stone and nothing else, or a confirmation.
- Actual: the stone appears and at once «⚠ Такая дорога здесь уже есть.» in the red frame of a refusal. With «Участок», «Колодец» and the others: «⚠ Здесь уже что-то стоит.», the new building under a red preview.
- Repeats: every placement where the text was read (path 8 of 8, house 1, well 1).
- Screenshot: `013-road-click-2.png`, `021-lots-more.png`.

#### D-7: The town's clock runs behind the opening letter
- Severity and why: S3 rather than S4, because the same letter stops the clock when opened later, so one of the two is wrong; the cost here was small.
- Address, language, seed: as D-1.
- Tick and hash: tick 3,088 (facts 3,089, hash 3534991106); tick 30,801 (hash 368028473).
- Steps: 1. Open the address with an empty profile. 2. Leave the letter open. 3. Later, click the page button at the top right.
- Expected: the town waits while the Council's letter is read.
- Actual: at the first look the letter was open, the bar said «Сейчас: 1×» and «День 6 · Грязник»; when she clicked «За дело» it was tick 3,267, day 10 (the mission starts at tick 2,880, day 1). The same letter opened from the page button at tick 30,801: «Время стоит», pause lit.
- Repeats: tried once each.
- Screenshot: `001-first-look.png`, `002-after-letter.png`, `092-page-button.png`.

#### D-8: A click on the flag says «Открытая земля»
- Severity and why: S3: the brightest thing on the map has no text, and it is part of the guidance.
- Address, language, seed: as D-1.
- Tick and hash: tick 3,676 (nearest facts 3,934, hash 2851464536). View as at the start.
- Steps: 1. New town, close the letter. 2. Left click on the flag with the white ring, tile (72,0).
- Expected: what the flag is.
- Actual: panel «Открытая земля — Клетка 72, 0 — Высота: 16 — Сухо — Плодородие: 0 % — Привлекательность: 0». The panel opens over the flag and hides it. She learned what the flag is only from the guide's fourth line of step 2 («Семьи придут сами, от столба с флажком»).
- Repeats: 1 of 1 clicks that reached the tile (an earlier click fell on the panel).
- Screenshot: `008-flag-click-2.png`.

#### D-9: The well's panel is empty, and nothing shows how far a well reaches
- Severity and why: S3: she placed three houses out of reach; the distance is told only afterwards, in such a house's panel.
- Address, language, seed: as D-1.
- Tick and hash: tick 17,801 (facts 17,802, hash 1723726665); tick 27,908 (facts 27,950, hash 3036600616).
- Steps: 1. Click the well at (51,12). 2. Place house spots at (56,18) and (53,18). 3. Click them.
- Expected: the card says «Даёт воду домам вокруг»; the panel or the preview shows how far.
- Actual: the well's panel: «Колодец» and the button «Снести», nothing else. No area is drawn with the well's or a house's preview. The houses: «Вода: нет. Выройте колодец не дальше 5 клеток от дома.»
- Repeats: 1 of 1.
- Screenshot: `071-well-panel.png`, `082-far-house-panel.png`.

#### D-10: «На этой земле строить нельзя.» for a field whose preview lies on green
- Severity and why: S3: the text names neither the land a field needs nor which part of the square is wrong.
- Address, language, seed: as D-1.
- Tick and hash: tick 7,953 (facts 8,006, hash 1601633560). View: 4 wheel notches out, 2 in over (200,250).
- Steps: 1. Path to tile (43,13). 2. «Пойменный надел», click tile (44,14).
- Expected: a field; the guide says «Разметьте надел на зелёной пойме у дороги».
- Actual: refused, «На этой земле строить нельзя.»; the red square lay on green. A click one square on, at (43,14), made the field. A square two from the path: «Слишком далеко от дороги.», which does not say how near is enough (the house rule, 2 squares, does not hold for fields).
- Repeats: 1 of 1 at that tile; «Слишком далеко от дороги.» 11 times over the field sweeps.
- Screenshot: `039-field-click.png`, `040-fields.png`, `041-fields-3.png`.

### S4: polish

#### D-11: A refusal's red text stays for about four seconds and is shown at the mouse's new place
- Tick and hash: tick 4,807 (facts 4,809, hash 354358169); tick 8,005 (facts 8,006, hash 1601633560).
- Steps: 1. A refused click. 2. Move the mouse to a free place, or click a free place.
- Actual: «Через это место проходит дорога.» stood beside a preview with no path under it (`018`); «На этой земле строить нельзя.» stood on screen after the next, successful field click (`040`). 2 of 2 seen.

#### D-12: The guide's button offers the well while its text asks for house spots, and the button is gone after one click
- Tick 5,468 (facts 5,470, hash 3038016435). Text «До этих домов колодец не достанет... Разметьте участки ближе к ней.», button with a drop, which opens «Вода и еда». After one click the button is missing from the line until the mouse leaves (`010`, `022`). Seen 3 times.

#### D-13: The preview of an allowed building looks like a finished one
- Tick 8,746 (facts 8,747, hash 1959629065). With the granary still in hand, two granaries seem to stand (`044-granary.png`). Seen with every tool.

#### D-14: The guide's yellow button opens the tray but does not take the tool
- Tick 3,917 (facts 3,934, hash 2851464536). After the button the next ground click opened «Открытая земля»; the card must be clicked too (`010`, `011`). 1 of 1 first uses.

#### D-15: The Herald's log shows three entries at a time
- Tick 18,006 (facts 18,007, hash 240925908). 37 entries after two years; the one about the granary was far below (`072-bell.png`).

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3,286 | Touch the land | «Открытая земля — Клетка 69, 9 — Высота: 15 — Плодородие: 0 % — Привлекательность: 0»; she can explain none of these words | Closed it | `003` |
| 3,917 | Put down the road the guide asked for | The guide's button opened a tray; her ground click opened the ground panel again | Clicked the card «Тропа»; built on try 2 | `011`, `013` |
| 4,094 | Know whether the stone was right | Red «Такая дорога здесь уже есть.» after the success | Went on, unsure | `013` |
| 4,563 to 4,753 | A house beside the path | «Через это место проходит дорога.» four times in a row (the fourth was a tester slip); she had aimed beside the path, the spot is 2 by 2 | On try 5 she watched the preview and placed it farther off | `016`, `017`, `020` |
| 5,468 | Houses «поближе к зелёной пойме» | Nothing green on the screen but bushes; no text says which way the river lies; the refusal says «река», the guide «пойма» | Two wells refused; found the green only by the wheel | `022`, `024`, `027` |
| 5,798 | Slide the land like a map, left button | The pull was taken as a well: third refusal in a row | Rolled the wheel "as on a page": the picture got wider. She never found a way to slide the view; she travelled by wheel at the mouse and by «Показать» | `025`, `026`, `027` |
| 6,082 | Click «Показать» | The card stack had changed (tester pause); the click fell on the map: fourth refusal in a row, one short of giving up | Clicked the card where it now was; that worked and broke the row | `028`, `029` |
| 8,393 | A third field | «Слишком далеко от дороги.» two squares from the path | Left it; later extended the path | `041` |
| 9,369 | Houses near the well | Of 8 places, 1 free: 4 «на двух уровнях», 2 «слишком далеко от дороги», 1 «строить нельзя»; the new house lay under the cards | Swept 25 more places, 4 free | `047`, `050` |
| 10,832 | Look at a house | «Здесь уже что-то стоит.»: the tower tool was still in hand | Clicked the lit dock button, then the house: 1 extra try | `054`, `055` |
| 11,510 | Get workers | «разметьте ещё участки» with «свободно: 30» | Built four more houses | `057`, `063` |
| 16,707 to 17,564 | Find why the harvest lay on the field | Three different reasons in three places (D-2) | Clicked the granary on her own | `067` to `069` |
| 20,600 | Keep the barley | The goal fell from 16 to «0 из 60»: «Еда в житницах кончилась... разметьте больше наделов.»; in year 3 from 24 to 4 in two months | Understood late that people eat the stock the goal counts | `075`, `083` |
| 26,517 | Understand a card | «6 домов скоро опустятся на ступень»; «ступень» is explained nowhere she looked | Ignored it | `080` |

## 5. What felt good

- Tick 5,878: the first small figures at the flag and on her path, and «Первая семья поселилась в долине.», after she had only marked squares (`025`).
- Tick 6,288: one click on «Показать» and the house told her in plain words what it lacked (`029`).
- Tick 7,798: steps growing on her path where the land drops (`038`).
- Tick 18,597: one stone, and five days later six workers, 16 barley and the goal number moving for the first time (`073`).
- Tick 20,600: houses turned into bigger ones and the mood read «Радость» (`075`).

## 6. What felt slow or dull

- Ticks 3,088 to 5,257: 54 game days (3.6 minutes at 1x) from the first look to the first house spot, most of it refusals.
- Ticks 7,013 to 16,320: the guide reached the field step on day 8 of Серп, the harvest month itself, so the first barley was a full year away: 233 game days (15.5 minutes at 1x) with «0 из 60».
- Ticks 13,102 to 16,320: 80 game days (5.4 minutes at 1x) with nothing the screen asked for. After 15 of them she clicked «4×», the only thing on screen about time.
- Ticks 16,320 to 18,342: 50 game days with the harvest on the fields (D-2).

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 30,801 | day 3 of Спад, year 4 (handle: year 4, month 2, day 3) | 1,009 | 73 | 4 of 60 | 28 | 6 | `reject.building.occupied` | 368028473 |

- Goal population 250 met at tick: not met (highest seen 73; 72 at tick 24,530).
- Goal 60 barley stored met at tick: not met (highest seen 24, tick 26,517).
- Problems the runner recorded (count and text): 0. The session's end block says "facts: no debug handle", because the browser was stopped from outside; the facts above are the last logged ones.
- For the coordinator: the handle's `goodsStored` read 16 from tick 18,603 to 24,530 while the goal read 0 and the card said «Еда в житницах кончилась», and 80 from tick 26,521 on while the goal read 24, then 4. I do not know what it counts.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. First look | Done | "A sandy land from above, a flag, a letter from some Council that wants 250 people and 60 barley." She would click the yellow «За дело», then the ground. |
| 2. First thing on the ground | Done | Path stone at tick 4,080: 10 clicks and 2 building tries after the first look. |
| 3. A home with people | Done | Five tries for the first house spot; people at tick 5,878. She understood the needs at tick 6,288, from the house panel and the red card. |
| 4. The goals | Done | "At the top: 73 of 250 people and 4 of 60 barley; that is what the letter asked. People I need three times more; the barley gets eaten." Learned from the letter's two rows and the two pills. |
| 5. A refusal | Done | «Через это место проходит дорога.»: she believed she had clicked on the path; moving away helped on the next try. «...колодец роют ближе к реке.»: she believed it, but the text gave no direction. |
| 6. Food | Done | From the house panel and the card «Пойменный надел». First barley in the granary at tick 18,597, in year 2. |
| 7. Look closer | Partly | Wider: 4.6 minutes after the first look, by accident. Nearer: 5.9 minutes. Sliding the view: never found. |
| 8. Explain it | Done | Below, uncorrected. |

Her five sentences:

1. "You get an empty sandy valley and a letter that wants 250 people and 60 barley, and a line at the top with a yellow button tells you what to put down next."
2. "First a path, then squares for houses next to it, and people come by themselves from the flag; you do nothing for that."
3. "Wells only work on a thin strip of sand right at the green land, so everything has to be squeezed in there, and the green is only for fields and gets flooded once a year."
4. "Every building must touch the path or it just stands there, and the game tells you that only if you click the building."
5. "Barley comes once a year and people eat it, so the 60 never stays, and the red cards on the left count every bad thing that ever happened, not what is wrong now."

## 9. What was not tried

- Pause, «2×», undo («Вернуть», Ctrl+Z), demolish («Снести» and the hammer in the dock), a reload, resizing, English: nothing on screen led her to them.
- Dragging a path or a row of fields, a right click, the keys shown on the cards (F, V) and the dock (1 to 6).
- Fire, «Rebuild», the victory card, the "new version" card: none came up.
- A click on a walker and «Follow».
- A second session to repeat D-2 and D-4: each was seen in this one town only.
- The top bar's buttons and the goal pills (known to do nothing).
- Next I would try: the same opening without the three houses by the flag, to see whether D-3 and D-4 still show; a granary placed touching the path, to time the first harvest; and whether a house within 5 squares of a well but on another path gets food.
