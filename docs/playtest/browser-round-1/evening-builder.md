# Playtest report: evening builder, 2026-12-24

- Address and language: `https://game.mrciphersmith.com/?debug=1`, Russian (default), never changed
- Version or start time: commit `5465890f50a31c0574273703757038466187e9df` (from `version.txt`), started 2026-12-24T00:52:44Z
- Window: 1280x800, pixel ratio 1, Chromium with software rendering; seed not in the address (1)
- Session folder: `/home/user/silt-and-sun/playtest-out/evening-1/` (not committed; `session.md`, 112 pictures, 32 step scripts)
- Real time and game time played: 35 minutes; tick 3,036 to 22,535, that is day 4 of Грязник, year 1, to day 12 of Грязник, year 3 (about 488 game days, two floods, two harvests). Speed: 1x for the first families and for following people, 2x for the first flood, 4x for the rest because of the session clock; the persona herself would have stayed at 1x and 2x.
- How it ended: time up (the tasks of the brief were done; the goals were not met: 114 of 250 people, 0 of 60 barley at the end)

## 1. Summary

She built a pretty town of three streets, 23 houses and 114 people in two game years, saw two floods and two harvests, and the barley goal showed its green tick once (88 of 60) before the town ate the stock. The most important problem: the first fields she drew, on the green plain right where the guide sent her, lie above the flood's reach, and nothing said so until the card "Надел ничего не дал" a full year later, so the town went hungry for about 210 game days and families left. She would open the game tomorrow, because the streets are alive (people fetch water, go to the fields, visit neighbours, and say so when pointed at) and the flood over her fields is a picture worth keeping, but she would start a new town rather than mend this one.

## 2. What worked

- The Council's letter is short, has a voice ("Ил там жирный, комары тоже") and names both goals and "Срока нет" (001).
- The waymark at the entry explains itself on hover: "Отсюда приходят семьи. Дорога им не нужна — нужен свободный участок." (004).
- Road, lot, well and plot previews during the pause agreed with what happened afterwards in every case but two (D-3, D-4). Refusal texts name the reason and often the remedy: "Здесь нет подземной воды: колодец роют ближе к реке.", "Надел слишком велик. Наибольшая сторона: 6" (014, tick 3158).
- A lot's panel answers "why" in its first lines, with a remedy, in all five cases asked (017, 046, 081): "Колодец сюда не достанет: подземная вода есть только возле поймы. Этот дом можно только накормить."; "Ни воды, ни еды. Примерно через 3 месяца люди уйдут. Так уже 12 дней."
- Families are visible coming: three groups with bundles on poles walk down from the flag (030, 033); "свободно" in the top bar falls when they set out. First family in the house 31 game days after the lots were laid (lots on day 7 of Грязник, family about day 14 of Росток; about 2 minutes at 1x). The wait felt right.
- "Следить" on a family carried the view all the way to its house (032 to 036).
- Undo: a granary in the wrong place, Ctrl+Z, 1,230 → 1,150 → 1,230 rings, building gone (037 to 039, tick 4408).
- Demolishing a lived-in house asks first: "Снести всё это? Построек под снос: 1. Из них домов с жителями: 1. ... В казну ничего не вернётся. Оставить / Снести". "Оставить" kept it; "Снести" removed it and 5 people (093, 094, tick 18112). Empty lots go without a question and return their 10 rings.
- The flood was announced in time, three times: "Чтение Метки. Разлив в этом году: Добрый." on day 1 of Пыльник; "Через 12 дней вода начнёт подниматься. Всё, что стоит на пойме, зальёт..." on day 19 of Пыльник; "Река вышла из берегов." on day 7 of Первовод; then "Вода ушла. На пойме остался ил." (log in 107). The top bar carries "Прогноз: Добрый".
- The Council's yearly allowance came both times and was announced: "Год сменился. Совет прислал годовое содержание, колец: 130." (1,049 → 1,179 at year 2; 615 → 745 at year 3).
- Six zoom steps and four headings (Q four times came back to the start), 049 to 058.
- Townspeople say what they are doing when pointed at; seven different errands seen (section 5).
- The runner recorded no console error, no exception, no failed request in the whole session.

## 3. Defects

### S1: loses progress

None.

### S2: blocks play

None.

### S3: wrong or unclear, with a way round

#### D-1: A plot can be laid on green plain that the flood never reaches, and nothing says so for a year
- Severity and why: S3, at the top of S3. Play goes on, but it cost her a year of food, the stock goal and several families, and the warning she had been given said the opposite.
- Address, language, seed: `https://game.mrciphersmith.com/?debug=1`, ru, seed 1, 1280x800.
- Tick and hash: laid at tick 3158, hash 2681269563; seen dry at tick 10893 (hash 1334404841) and tick 13975 (hash 3163949758).
- Steps: 1. New game, Space (pause, day 7 of Грязник). 2. Road (50,32)-(50,44), road (50,38)-(42,38). 3. Plot tool, drag (40,34)-(45,37): accepted, 48 rings; panel: "Ожидаемый урожай: 78 ... Плодородие 58 % ... Разлив 0 %". 4. Play to the flood of year 2 (forecast "Добрый"). 5. Click the plot on day 9 of Край and again on day 14 of Росток, year 2.
- Expected: the card of day 19 of Пыльник said "Всё, что стоит на пойме, зальёт. Наделам это на пользу", and the guide had said to build "поближе к зелёной пойме"; so the plot on the green would be flooded and get silt. Or else a word at placement that the water does not come this high.
- Actual: the water stopped several tiles west of the plot (073). Panel after the flood: "Ожидаемый урожай: 14 ... Плодородие 10 % ... Разлив 0 %". The same for two more plots laid beside it during the flood (20 expected from 18 tiles). The first explanation came on day 1 of Серп, year 2: "Надел ничего не дал. Урожай растёт только на иле и только там, где есть работники. Размечайте наделы там, куда доходит разлив." The way round was to click bare ground tile by tile and read "Плодородие" and "Высота" (72 % at x 36-39, 100 % from x 33 west); a plot at (28,34)-(33,37) then showed "Разлив 100 %", harvest 88 (080).
- Repeats: 3 of 3 plots at that height; tried in one town.
- Screenshot: 024, 069, 073, 078, 079, 080.
- Possible cause (a guess): "Разлив 0 %" in the panel is the warning, but it stands there without a word and looks like "no flood yet".

#### D-2: The guide line stays for more than a year on a step the game itself says cannot be done, and disagrees with the Herald
- Severity and why: S3; a text that misleads, play goes on.
- Address, language, seed: as D-1.
- Tick and hash: from tick 3158 (hash 1673432220) to tick 13975 (hash 4245489548).
- Steps: 1. Lots at (62,36) and (62,39), ten tiles from the plain. 2. Well at (52,36). 3. Read the guide; click the lot.
- Expected: one advice.
- Actual: guide: "Вода доходит не до всех домов. Без неё: 2 дома. Выройте ещё один колодец поближе к ним." The lot's panel: "Колодец сюда не достанет: подземная вода есть только возле поймы. Этот дом можно только накормить." A well near them is refused: "Здесь нет подземной воды: колодец роют ближе к реке." The guide stood on this step from day 7 of Грязник, year 1, to day 14 of Росток, year 2, and had moved on ("Основа селения готова...") when I next read it, after a fifth well at (54,41) and a watch tower. The Herald's later cards carried the right text for such houses ("Колодец до этого дома не достанет..."). On one screen (078) the guide said "Без неё: 1 дом" and the card "4 дома без воды и еды".
- Repeats: seen through the whole session.
- Screenshot: 017, 045, 078.

#### D-3: Neither the well's ghost nor the lot's ghost shows what water will reach
- Severity and why: S3; the rule "не дальше 5 клеток" is only in a sentence, and she built dry houses twice.
- Address, language, seed: as D-1. Tick 3158 and 10893.
- Steps: 1. Ten lots along (54..63, 36..40). 2. Well tool over (52,36): ghost with "20 колец" only (015). 3. Place it. 4. Lot tool over (60,31) in year 2: "10 колец".
- Expected: the houses in reach lit up, or the lot's ghost saying it will be dry.
- Actual: no reach is drawn. After placing, the guide says "Без неё: 2 дома"; which two is found by clicking lots one by one. In year 2 two more lots, (60,31) and (60,34), were accepted with "10 колец" and their panels then said "Вода: нет. Колодец сюда не достанет".
- Repeats: 2 of 2 rounds of building.
- Screenshot: 015, 016, 017.

#### D-4: The stall's ghost shows a price where the stall will not work
- Severity and why: S3; preview and outcome disagree; one click on the stall explains it.
- Address, language, seed: as D-1. Tick 4408, hash 1929467378.
- Steps: 1. Street ends at (63,38). 2. Stall tool over (64,39), diagonal to the end: "25 колец". 3. Click. 4. Click the stall.
- Expected: a working stall (lots are allowed two tiles from a road), or a warning in the ghost.
- Actual: "Съестная лавка. Простаивает. Нет дороги: постройка не работает." Two more road tiles put it right; the panel then said "Нет работников."
- Repeats: tried once.
- Screenshot: 041.

#### D-5: On the plain most plot drags are refused for "two levels", and the screen does not show where the level changes
- Severity and why: S3; she lays fields by trial and error.
- Address, language, seed: as D-1. Ticks 3158, 13975, 18279 (hash 2396033876).
- Steps: plot tool, drags on the green, for example (40,39)-(45,42), (38,39)-(43,42), (28,39)-(33,42), (34,34)-(39,37), (22,34)-(27,37), (23,35)-(27,37), (22,39)-(27,40), (28,39)-(33,40), (24,39)-(27,42).
- Expected: the hover ghost said "8 колец" a tile, and the green looks level at steps 2 and 3, so a field.
- Actual: "Земля здесь на двух уровнях. Стройте на одном уровне." for 13 of 20 drags in the session (the last 7 of 7); 5 drags made a field. The steps of the plain are thin darker bands (100); the refused drag marks no tile. The hint at one tile does not foresee the size limit either: "Надел слишком велик. Наибольшая сторона: 6" came only after the first drag.
- Repeats: 13 of 20.
- Screenshot: 023, 100, 101.

#### D-6: A resident "carries water home" to a house whose panel says it has none and can have none
- Severity and why: S3 rather than S4, because she reads the people to learn how the town is doing, and here the street and the panel say opposite things.
- Address, language, seed: as D-1. Tick 22535, hash 1106525961, zoom step 5, start heading.
- Steps: 1. Paused, point at the figure with the blue jar standing inside a hut lot of the south row. 2. Click it.
- Expected: no water carrier for a house without water, or a panel that counts carried water.
- Actual: label "Житель дома: Шалаш. Несёт домой воду."; the panel that opens: "Еда есть — люди останутся. С водой дом сможет вырасти. Вода: нет. Колодец сюда не достанет...".
- Repeats: 1 of 1 such figure pointed at (nine figures in all).
- Screenshot: 110 (the figure at the lower right of the middle).

#### D-7: An empty lot looks lived in
- Severity and why: S3 rather than S4: "tell houses and people apart from a normal distance" is this player's main question, and she cannot see which huts have a family.
- Address, language, seed: as D-1. Tick 3158 and 5445.
- Steps: 1. Lay lots during the pause. 2. Look at them before anybody has come (013, 014). 3. Look again with 3 of 10 lived in (049).
- Expected: a marked-out plot that becomes a hut when a family moves in.
- Actual: every lot shows a hut, jars and a fire bowl from the moment it is laid; in 049 all nine in view look the same while 15 people live in three of them. Only the panel ("Пустует") tells.
- Repeats: all lots.
- Screenshot: 013, 049.

#### D-8: The plot's panel promises 78, the first harvest gives 29
- Severity and why: S3; a number that misleads planning.
- Address, language, seed: as D-1. Tick 3158 (panel); harvest card read at tick 7034.
- Steps: 1. Plot (40,34)-(45,37) with nobody in town. 2. Read the panel. 3. Play to Серп.
- Expected: about 78 ("Ожидаемый урожай: 78 ... Прокормит жителей на год: 78").
- Actual: the panel also showed "Работники 94 %" with 0 residents. Card, read on day 8 of Серп: "Первый урожай снят. Ячмень: 29." A card on day 15 of Росток had said "Пойменный надел: некому работать. Рабочих рук в селении: 1, а нужно: 6."
- Repeats: tried once; I did not open the panel again just before the harvest.
- Screenshot: 024, 061.

### S4: polish

#### D-9: The clock runs while the Council's letter is open
- Severity and why: S4; it costs a few days, nothing else, but this player wants to lay out her quarter before the first day passes.
- Tick and hash: letter open from the first picture at tick 3036 (day 4) to tick 3158 (day 7).
- Steps: 1. Open the address. 2. Read the letter.
- Expected: time waits for the letter. Actual: "Сейчас: 1×" under the letter; day 4, then day 7. Space closed the letter and paused in one press.
- Repeats: tried once. Screenshot: 001, 002.

#### D-10: "Идёт налегке" for people who visibly carry something
- A family with a bundle on a pole (032) and a stall keeper with a tray (090): panel "Идёт налегке". 3 of 3 walkers clicked. Tick 4008, 18112.

#### D-11: Warning cards stay until closed by hand and pile up over the map
- "4 семьи ушли из долины..." and "3 дома опустились на ступень..." stood from day 20 of Ток, year 2, to the end (about 110 game days); with a third card they cover the lower left quarter (085, 104, 108). The bell's log has them anyway.

#### D-12: "Показать" does not mark the house it means
- Card "4 дома без воды и еды", link "Показать": the view moves and a panel opens, but no house on the map is marked (081). Tick 13975. Tried once.

#### D-13: Small text and layout matters
- One house: "Снести всё это?" (093).
- The panel of a clay house is headed "Участок" (111); the level is only in "Жильё: Мазанка".
- "Выше в этой долине дома пока не растут" carries the red mark and "Не хватает" like a need she could meet (111).
- A person's label can lie on top of the open panel's first line (111).
- The road refusal "На пути дороги стоит постройка." does not show which building (tick 10893).
- "Следить" looks the same before and after it is pressed (095 to 098).

#### D-14: People stand in one heap at the crossing by the granary
- Six or seven figures overlap on the plank steps at about (50,38) (096, tick about 18200). Seen in two pictures (096, 110).

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3158 | Houses beside the green, as the guide said | Lot ghost red five tiles in a row: "Земля здесь на двух уровнях" | Turned the quarter inland with a cross street; 1 sweep of the mouse | 009, 011 |
| 3158 | A well behind the houses | "Здесь нет подземной воды: колодец роют ближе к реке." | Well at the street's west end; 2 houses left dry | 014 |
| 3158 | A field on the green | "Слишком далеко от дороги." (how near is not said), then "Надел слишком велик" | Road onto the plain, smaller plot; 3 tries | 019, 020 |
| 4008 | Know that families were coming | "свободно" fell from 50 to 41; no card, nobody in view | Looked along the way from the flag and found them | 029, 030 |
| 4408 | A second well | The refusal of the lot before it was still on screen; I read it as the well's and dug a second well beside the first | My own mistake; the old refusal stays 4 seconds | 045 |
| 5445 | Click a man in the street | The panel of his house opened, headed "Участок"; no "Следить" for townspeople | Understood on the ninth figure that a click on a townsperson opens his home | 046, 111 |
| 8128 | Keep the 29 barley | Goal back to "0 из 60"; "Еда в житницах кончилась." | Nothing to do until the next harvest | 063 |
| 10893 | Know whether the flood would reach my plot | "Разлив 0 %" in the panel, no word | Clicked bare ground westward, 7 tiles, and read fertility | 069, 079 |
| 18048 | Understand the mood | "Радость", five of five, beside red cards "4 семьи ушли" and "3 дома опустились" | Did not find out what the mood counts; its button does nothing (known limit) | 096, 108 |
| 22535 | Know why the treasury never grows | "0 за месяц" all session; 1,500 → 745 in two years, 130 a year from the Council | Did not find any income | 108 |

## 5. What felt good

- **The street.** From about 40 people on, the middle street is never empty. Pointed at, nine figures gave seven errands: "Идёт к соседям в гости", "Идёт на надел", "Возвращается с надела", "Несёт домой воду", "Идёт к колодцу с пустым кувшином", "Идёт к лавке за едой", and the newcomers "Цель: Участок". The errands match what is seen: blue jars on heads near the wells, straw hats on the field road at sowing and harvest (061, 085, 110).
- **Working people can be told apart** at steps 4 and 5 without a click: the watchman in a red cap with a red pennant, matching the red roof of his tower; the stall keeper in yellow with a tray, matching the awning; field hands in straw hats; water carriers with a blue jar (090, 096, 098).
- **Zoom.** She plays at step 3 (whole quarter, people as small figures, hats still readable) and admires at steps 5 and 6. At step 6 a person is about 50 to 60 pixels tall: large enough to be liked, just; faces are blocks. At step 2 the hats in the field can still be seen (085); at step 1 the town is a toy and the people are gone (054). Pictures: 049 (6), 050 (5), 051 (4), 052 (3), 053 (2), 054 (1).
- **Families arriving**: three groups in a line down from the flag, each with its bundle (030, 033).
- **The flood of year 3 over the far fields and the field road**, plots showing through the water (104). After it the plots turn dark, then green.
- **Houses growing**: huts became clay houses with awnings in year 2, and a third of the town by year 3 (108).
- **The Herald's log** reads like a small chronicle of the valley (107).
- **Forgiveness**: full refund on undo and on empty lots.

## 6. What felt slow or dull

- **Day 12 of Ток, year 1, to day 1 of Серп, year 2 (tick about 8,100 to 16,500, about 210 game days, 14 minutes at 1x):** the stock stood at "0 из 60", the card "Еда в житницах кончилась" stayed, families left, and nothing she could do would bring food before the next harvest. One harvest a year makes a mistake with the fields a whole evening long.
- **The first month (tick 3,158 to about 4,000, 21 game days, 1.5 minutes at 1x):** nothing moves on the screen until the turn of the month; acceptable, but a first walker sooner would help.
- **Money:** nothing to watch; "0 за месяц" from start to end.
- **Lifeless spots:** the wells, granary, stalls and tower do not show whether they work (no smoke, no stock seen); empty lots look lived in (D-7); the field between sowing and harvest has nobody on it.

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 22535 | day 12 of Грязник, year 3 | 745 | 114 | 0 из 60 | 38 (23 lots, 6 wells, 5 plots, 1 granary, 2 stalls, 1 watch tower) | 5, and 29 townspeople | reject.building.uneven | 1106525961 |

- Goal population 250 met at tick: not met (114).
- Goal 60 barley stored met at tick: shown met, "88 из 60" with a green tick, at tick 17018 (day 18 of Серп, year 2; picture 085); 28 at tick 18048, 0 at the end.
- Problems the runner recorded (count and text): 0, "problems: none". The handle's `goodsStored` said 157 at the end while the goal on screen said 0; I report the screen.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. The beginning | Done | Letter short and liked. She looks forward to the plain and the families. Still unknown after it: that the clock is already running (D-9), where the flood reaches, what costs money. |
| 2. A quarter during the pause | Done | Two streets, 10 lots, a well, a plot on day 7. Previews agreed with the outcome except the well's reach (D-3); the stall later (D-4). |
| 3. The first families | Done | 31 game days from lot to family; visible on the road; no card until the first family had settled. |
| 4. The year | Done | Plots, granary, harvest of 29, flood. When the water would come: yes, three announcements. What it would touch: no (D-1). |
| 5. Ask why | Done | Stall ("Нет дороги"), granary ("Нет работников."), dry lot, plot in the flood, house from the card: the first line answered four times of five; the plot's "Разлив 0 %" did not. |
| 6. The nearest view | Done | Six steps, four headings with Q. Plays at 3, admires at 5 and 6. |
| 7. A mistake | Done | Undo forgave fully; the lived-in house was asked about. No undo after a demolition. |
| 8. The evening's end | Partly | Goals not met. The picture to show: 108 (the streets at step 4), or 104 (the flood over the fields). |

## 9. What was not tried

- **Debt and the Council's gift:** the treasury never fell below 615, and she does not spend to break things. Only the yearly allowance was seen.
- **Fire:** a house showed "Риск пожара 44 %" (081); a watch tower was built after that and nothing burned. No card had spoken of fire risk before I saw the number.
- **Reload, autosave, a second language, window sizes, the "new version" card:** not in this brief, not tried.
- **250 people, victory:** not reached in two game years.
- **Hover label on working people:** the runner read none on two stall keepers and a watchman, and picture 091 shows none, but the pointer was at the tile's middle and may have missed the figure; not proven either way.
- **Heading keys other than Q**, and play in a turned view: only looked, did not build.
- **How mood counts water:** seen "Довольство" → "Покой" (day 16 of Стебель, year 1, first dry houses) → "Довольство" → "Радость"; I could not tie a change to water.
- **Whether streets matter:** the stall "на той же дороге" text and the dry far houses say they do; I did not try a town drawn anyhow to compare.
- Next time: fields low on the plain from day 1, to see whether the stock goal can then be held with calm play; a town deliberately in debt; a fire.
