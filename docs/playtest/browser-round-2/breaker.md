# Playtest report: breaker, 2026-12-24 (browser round 2)

- Address and language: `https://game.mrciphersmith.com/?debug=1`, Russian; English and a
  language that does not exist by the address, in mid-town; seed 1.
- Version or start time: session `breaker-3` ran on commit
  `b41ed1ef678e112fec67f6e5f8dfc5e2d3d8effa` (`version.txt` at 10:55 UTC; the title showed
  "Версия b41ed1ef67"). At about 11:16 UTC the game showed the card "Готова новая версия игры";
  I did not press it. Session `breaker-4` (from 11:26 UTC) was served the next commit,
  `08b536b4c7e1565f29faeba57c20d768f74a35df` (the title showed "Версия 08b536b4c7"). Each
  finding names its session.
- Window: 1280x800; also 826x256, 667x375, 844x390, 1024x500, 1194x834 (section 3a).
- Session folder: `playtest-out/breaker-3/` (100 pictures) and `playtest-out/breaker-4/`
  (14 pictures), each with `session.md` and the step scripts. Not committed.
- Real time and game time played: 44 minutes (30 + 13). `breaker-3`: tick 2,880 to 10,859,
  0.83 game years. `breaker-4`: tick 2,880 to 22,451, 2.04 game years.
- How it ended: time up. `breaker-3` ended by itself: the command that held it open reached
  the time limit of my own shell after 30 minutes, in the middle of a step. No browser was left
  running. `breaker-4` was closed with `close`.

I read the four documents of the brief and nothing else from the repository. To find the names
of controls I read the test ids and positions of what was on the screen (read only); every
action was a mouse, wheel, key or window event.

## 1. Summary

The breaker saved, loaded, reloaded and changed language more than a dozen times in two towns
and, every time it could be compared, the town came back exactly as it was saved (same tick,
funds, buildings, residents, guide, Herald's log and state hash), but could not see a single
fire in 2.9 game years. The most important problem
is that keys and the wheel go to the wrong layer around the new menu: Escape on the quick-load
question closes the letter behind it and starts the clock while the question still stands,
Ctrl+S is dead and silent while the menu that advertises it is open, and the wheel scrolls
neither the saves list nor the menu inside a town. This player would come back tomorrow,
because nothing they did out of order cost a town, and because fire is still untested.

## 2. What worked

All in `breaker-3` on `b41ed1ef` unless a line says `breaker-4` (`08b536b4`).

- Title with an empty profile: five Escapes, the empty saves list opened and closed six times
  fast, its notice dismissed: the title stayed whole (`003`, `004`, `005`).
- A double click on "Новая игра" began one town, tick 2,880, funds 1,500 (`006`).
- Names of saves. Empty and five spaces: "Город сохранён." and a row without a name. 300
  characters: the field takes 40, "Сохранено: «Долгое-имя-Долгое-имя-Долгое-имя-Долгое-»."
  A name of tags, quotes, a slash path, `%00`, `&amp;` and a picture sign is shown as typed,
  in the notice and in the list (`016`, `018`, `019`, `021`).
- Ten Ctrl+S in a row: one quick save, one notice. Seven named saves in a row: seven rows.
  15 saves in the list, counted right ("1 город · 15 сохранений", `021`).
- Delete: the question names the save; Escape keeps it; a double click on "Удалить" removed
  that one save and no other (15 to 14). After deleting the quick save, the menu row says
  "Быстрого сохранения пока нет" and Ctrl+L says so too, with one button (`023`, `029`, `030`).
- Every load gave the saved town exactly (the hash the town opened with equals the hash I
  wrote down at the save):

  | Load | State left | Saved | Opened |
  |---|---|---|---|
  | List, «ряд 3», at 4x with the road tool in hand | day 24, 10 buildings | tick 3,284, funds 1,212, 9 buildings, hash 4168206036, log "Пока тихо" | the same; no tool in hand; 1x (`033`) |
  | List, «B», with the letter open | tick 3,312 | tick 3,714, funds 1,202, 10 buildings, hash 1774011970, one log entry of day 12 | the same, log entry there (`035`) |
  | Ctrl+L over a house's panel, paused, double click on "Загрузить" | funds 1,193 after a road piece | tick 3,738, funds 1,202, hash 987334874 | the same, once (`037`, `038`) |
  | "В главное меню" by double click, then "Продолжить" | tick 3,801 | autosave of tick 3,801, hash 1980299081 | the same; the title named the right day (`040`, `045`) |
  | `breaker-4`: "В главное меню" within a second of a road piece, then "Продолжить" | tick 14,429, funds 1,234, hash 1951206351 | the same | the same: the piece was kept (`009`, `010`) |
  | `breaker-4`: Ctrl+S, 2 s at 4x, Ctrl+L, "Загрузить", 12 game days after the water left | tick 22,446, funds 1,364, 50 residents, hash 2942804448 | the same | the same; guide and log equal (`013`, `014`) |

- The town left by a load is kept as an autosave (day 24 was in the list after loading day
  11, `034`). The menu stops the clock: 0 ticks in one second at 4x.
- "Копия города в файл": "Копия записана в файл." (`039`).
- "Новая игра" from the title with a town present began a second town at tick 2,880 and left
  the first with all its 15 saves (`042`, `044`).
- Language in mid-town, in the flood of year 2: `lang=en` gave no Cyrillic line (120 lines
  read, with the granary's panel and the Herald's log open, `096`), `lang=ru` gave it back,
  `lang=xx` showed Russian without a word, no parameter showed Russian. Each time the town
  opened with the hash it had been left with (tick 10,839 to 10,859, funds 1,092, 41 residents).
- Reload in the middle of a road drag: nothing built, funds 1,092 before and after, no ghost
  and no tool left (`094`, `095`).
- Demolition asked with a question: Escape answers no and leaves the panel open. Ctrl+Z after
  demolishing the granary brought it back with "Работники: 5 из 6", funds unchanged (`058`).
- The runner recorded no console error, exception or failed request in either session.

## 3. Defects

### S1: loses progress

None.

### S2: blocks play

None at 1280x800. For low windows see section 3a.

### S3: wrong or unclear, with a way round

#### D-1: Escape on the quick-load question closes the letter behind it; the question stays and the town starts to run under it
- Severity and why: S3. The key goes to a layer the player cannot reach, and on the first day
  it starts the clock behind a question that still waits for an answer.
- Address, language, seed: `https://game.mrciphersmith.com/?debug=1`, ru, seed 1, 1280x800.
- Tick and hash: `breaker-3` tick 2,880 to 2,886, hash 3519395943 after the key; three more
  times in `breaker-4` at ticks 2,880 to 2,903.
- Steps: 1. New town, the Council's letter is open (or open it with the letter button).
  2. Write a quick save (the menu's button, or Ctrl+S). 3. Ctrl+L: "Загрузить быстрое
  сохранение?" 4. Escape.
- Expected (and what led to it): the question closes, as the delete question and the demolish
  question do on Escape.
- Actual: the letter behind the question closed; the question stayed. On the first day the
  clock started: "Сейчас: 1×", tick 2,886, then 3,019 and day 4 with the question still open.
  A second Escape closed the question. The menu button also moved from the top row to a
  second row when the letter closed.
- Repeats: 4 of 4 (1 on `b41ed1ef`, 3 on `08b536b4`).
- Screenshot: `breaker-3/011-quickload-ask.png`, `breaker-3/012-esc-on-quickload-confirm.png`,
  `breaker-4/002-escape-wrong-layer.png`.

#### D-2: Ctrl+S does nothing and says nothing while the menu is open
- Severity and why: S3. The menu's own row shows "Быстрое сохранение — Ctrl+S"; a player who
  presses the key there believes the town is saved.
- Address, language, seed: as D-1.
- Tick and hash: `breaker-3` tick 2,880, hash 897280309; `breaker-4` tick 2,903.
- Steps: 1. Open the menu with its button. 2. Press Ctrl+S.
- Expected: "Быстрое сохранение записано.", as with the menu closed.
- Actual: no notice; the row "Быстрая загрузка" went on saying "Быстрого сохранения пока
  нет"; the count of saves written stayed 1. The button in the same menu works. With the
  quick-load question open instead of the menu, Ctrl+S does write the save and shows the
  notice behind the question (`breaker-3`, tick 10,859).
- Repeats: 4 of 4 (3 on `b41ed1ef`, 1 on `08b536b4`).
- Screenshot: `breaker-3/008-quicksave-day1.png`, `breaker-3/009-quickload-day1.png`.

#### D-3: inside a town the wheel scrolls neither the saves list nor the menu
- Severity and why: S3. With 15 saves at 1280x800 the last two rows are below the window;
  a player with a mouse has no way to them. The way round is PageDown.
- Address, language, seed: as D-1.
- Tick and hash: `breaker-3` tick 3,284, hash 4168206036.
- Steps: 1. Make 15 saves in one town. 2. Menu, "Сохранения". 3. Turn the wheel down over the
  list.
- Expected: the list moves, as the same list does when opened from the title (three turns
  moved its last row from y 811 to y 725, `041`).
- Actual: nine turns at three places moved nothing (last row at y 811). PageDown moved it.
  The view of the town behind was not zoomed either (`027`). In `breaker-4` at 844x390 and
  826x256 the menu itself did not move by the wheel (four turns each, "В главное меню" stayed
  at y 358, below both windows); PageDown, End or Tab brought it up. The letter does scroll
  by the wheel.
- Repeats: saves list 0 of 9 turns (`b41ed1ef`); menu 0 of 8 turns (`08b536b4`).
- Screenshot: `breaker-3/022-saves-list-scrolled.png`, `breaker-3/025-saves-list-after-scroll-tries.png`,
  `breaker-3/026-saves-list-pagedown.png`, `breaker-4/006-w844x390-menu-scroll.png`,
  `breaker-4/008-w826x256-menu-scroll.png`.
- Possible cause (a guess): the town's own wheel handler takes the event while a town is open.

#### D-4: a reload returned the town 97 ticks older, not two seconds
- Severity and why: S3, with a caveat. The protocol says a reload loses nothing but an action
  of the last two seconds. Here it lost that action and 9.7 seconds of game time at 1x, in
  which I had done nothing. The runner's browser never hides its page, so the save that the
  game makes when the page is hidden cannot have run; on a real browser this may not happen.
- Address, language, seed: as D-1, `breaker-3`.
- Tick and hash: tick 10,898, hash 142280958 before; opened at tick 10,801 after.
- Steps: 1. Town at 1x, last action at tick 10,801. 2. Wait 2.5 s. 3. Lay a road piece
  (56, 13) to (56, 16): funds 1,092 to 1,080, between ticks 10,830 and 10,898. 4. Reload at tick 10,898.
- Expected: the town of about tick 10,880 or later, with or without the piece.
- Actual: the town of tick 10,801, funds 1,092, no piece. The last save was the one after my
  last action; none was written in the 97 ticks between.
- Repeats: tried once in this form. Once more with the title in the way: a reload at tick
  9,611 gave "Продолжить: День 1 · Первовод · год 2", the yearly save of tick 9,600; the road
  piece laid about a second before was gone (`091`).
- Screenshot: `breaker-3/092-reload-after-command.png`.

### S4: polish

#### D-5: "В главное меню" promises a save, but an untouched new town leaves none
- Severity and why: S4. Nothing built is lost, but the row says "Игра сначала сохранит город".
- `breaker-3`, `b41ed1ef`, tick 2,880. Steps: 1. With one town saved, title, "Новая игра".
  2. At once: menu, "В главное меню". 3. "Загрузить игру".
- Expected: two towns in the list. Actual: "1 город · 15 сохранений"; "Продолжить" names the
  older town.
- Repeats: tried once. Screenshot: `043-title-two-towns.png`, `044-list-two-towns.png`.

#### D-6: the "new version" card lies over the Herald's card
- Severity and why: S4. In English at 1280x800 the card covered the last line of the Herald's
  card; in low windows it also covers the left end of the dock.
- `breaker-3`, `b41ed1ef`, from about tick 9,522. Tried once per size.
- Screenshot: `096-lang-en.png`, `064-w826x256-town.png`, `069-w667x375-town.png`.

#### D-7: the stall is called idle for want of goods while it shows 16 barley and a vendor on the way
- Severity and why: S4, a text against a number on one panel.
- `breaker-3`, `b41ed1ef`, tick 9,522, hash 4289959423. Click the stall at (60, 7).
- Actual: "Съестная лавка. Простаивает. В хранилищах нет нужного товара. Работники: 2 из 2.
  В запасе: Ячмень, 16. В пути: Лавочник". The Herald's card at the same time: "Еда в
  житницах кончилась. Лавкам нечего разносить по домам."
- Repeats: tried once. Screenshot: `063-town-m9.png`.

#### D-8: after 60 Tab presses the first Escape did not close the saves list
- Severity and why: S4. `breaker-3`, tick 3,284: the list jumped to its top; the second Escape
  closed it. With no Tab before, one Escape closes it (seen once on the title and once in the town). Tried once.

Observed, not filed as defects: two saves may carry the same name («ряд 3» twice, no question,
both rows stand, `021`); a click beside the demolish question does not answer it; Enter on the
quick-load question means "Остаться" (`breaker-4`); "Время игры" in the list counts game time
at 1x (0 мин after 10 real minutes, 4 мин at tick 9,522).

## 3a. Low and narrow windows: the picture before the change

All on `b41ed1ef` in `breaker-3`, town of 14 buildings, paused at tick 9,522, with the guide,
one Herald's card and the "new version" card on screen. The town itself was never harmed:
after each size funds 962, 14 buildings, hash 4289959423. Below about 845 px the interface is
laid out as if the window were 845 wide, and what is beyond the right edge cannot be reached.

| Window | Out of sight or overlapping | Could it be played? | Pictures (`breaker-3/`) |
|---|---|---|---|
| 826x256 | Letter and menu buttons half cut at the right edge. The dock begins at y 230: 26 px of it show, no category could be clicked. The pill "Цели: 0 из 2" lies over the mood and over the pause button. The guide (835x103) and the Herald's card fill the middle; the "new version" card covers the lower left. The letter is a box 64 px high. The menu shows four of seven rows. | No: no building by mouse; the tile I aimed at was under the top bar even after moving the view. | `064`, `065`, `066`, `067`, `068` |
| 667x375 | Beyond the right edge: 2x and 4x, the bell, the letter button, the menu button, the guide's two buttons, the sound button. The pause button is under the goals pill. A building's panel opens at x 625: 42 px of it show, its "Снести" is outside. With a tray open the dock moves down out of the window. | Partly: a tool can be chosen and a tile clicked, but there is no menu, no letter, no 2x or 4x by mouse, and no readable panel. | `069`, `070`, `071` |
| 844x390 | Menu and letter buttons touch the right edge (one pixel cut). Goals pill over mood and pause. The guide strip covers the town's middle; with a tray open the Herald's card lies over the guide and the dock slides down to its top 24 px. The letter's buttons are below the window until scrolled. The menu's last row is below the window. The saves list puts each row's buttons on a second line, 79 px a row: 15 saves run far below the window and are reached by PageDown only (D-3; the wheel was tried at 1280x800). | Yes, awkwardly: the tile under the guide could not be clicked until the guide is dismissed. | `072` to `077` |
| 1024x500 | Nothing outside. The guide is a strip 1,004 px wide over the middle of the town. The letter is cut at the bottom until scrolled. In the saves list "Копия в файл" and "Удалить" are icons without words, and seven rows of 15 show. | Yes, once the guide is dismissed. | `078` to `083` |
| 1194x834 | Nothing outside, nothing overlapping. The guide is a full-width strip under the top bar. | Yes: the stall's panel opened on the first click. | `084` to `089` |

## 3b. The granary, the grain and the money

Fire: none broke out, see section 9. The granary costs 80.

| Session, date | What I did | Funds | Barley in store | What the game said |
|---|---|---|---|---|
| `3`, day 24 Грязник, paused | Placed at (66, 5), demolished from its panel; three times | 1,122, 1,042, 1,122 each time | 0 | no question; "Вернуть: снесённое" |
| `3`, day 25, running | Demolished the first granary (14 days old, no road) | 1,042 to 1,042 | 0, then 20 at tick 3,884 | no question seen. I did not see on screen where the 20 came from; they were eaten by day 11 of month 5 |
| `3`, day 16 of month 7 | Demolished the working granary (4 months old, 2 barley) | 1,042 to 1,042 | 2 to 0 | "Из них с запасами или работниками: 1 … В казну ничего не вернётся" |
| `3`, same day | Rebuilt on the same lot | 1,042 to 962 | 0, also two days later | |
| `3`, 4 days later | Demolished it again | 962 to 1,042 | 0 | "Вернётся в казну, колец: 80" |
| `3`, 13 days after the next rebuild, paused | Demolished, then Ctrl+Z | 962, 962, 962 | 0 | "В казну ничего не вернётся"; undo gave it back with 5 of 6 workers |
| `3`, day 5 of month 8 | Cut its road: demolish drag (65, 8) to (69, 8) | 962 to 962 | 0 | no question. Two days later: "Простаивает. Нет дороги: постройка не работает. Работники: 0 из 6" |
| `3`, 17 days later | Ctrl+Z | 962 to 962 | 0 | the five road tiles came back; "Работает. Работники: 6 из 6" |
| `4`, month 9 of year 1 | Second granary at (66, 5), kept two days, demolished; three times | 1,116, 1,036, 1,116 each time | 0 | "Вернётся в казну, колец: 80"; 6 of 6 workers within two days |

No placement or demolition made grain or money. A granary younger than about four days is
returned at full price, also after it had six workers.

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3,284 | See the end of the saves list | Rows cut at the window's edge, no scroll bar that I saw | PageDown, after the wheel failed at three places | `breaker-3/022` |
| 3,806 | Learn what "the Council's grain" is | Nothing on the granary's panel; 20 barley appeared a day later | Never learned it from the screen | `breaker-3/048` |
| 9,611 | Reload and go on | The title, not the town: the address still carried the title parameter from an earlier step | "Продолжить"; a matter of the runner's address | `breaker-3/090` |

## 5. What felt good

Loading save after save and finding the hash equal every time; the delete question that names
the save; the quick-load question that names the day; the refund line in the demolish question,
which told me the price of my mistake before I made it.

## 6. What felt slow or dull

`breaker-4`, tick 14,433 to 22,446 (200 game days, 13 minutes at 1x): the guide said "Риск
пожара в домах растёт, а дозора в городе нет", seven buildings carried a risk mark from month
8 of year 2 and the granary's panel said "Риск пожара 32 %", and nothing burned.

## 7. Numbers at the end

| Session | Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|---|
| `breaker-3` (last facts before it ended) | 10,859 | day 8, month 1, year 2 | 1,092 | 41 | 0 из 60 | 14 | not read | none | 2654072239 |
| `breaker-4` | 22,451 | day 10, month 3, year 3 | 1,364 | 50 | 0 из 60 | 16 | 0 | none | 3965941869 |

- Goal population 250 met at tick: not met.
- Goal 60 barley stored met at tick: not met.
- Problems the runner recorded (count and text): 0 in both sessions.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. Edges | Not tried | Time went to the round's new parts |
| 2. Half actions | Partly | Only the road drag cut by a reload |
| 3. Pause | Partly | A quarter built and a granary placed and demolished in the pause; no Space twenty times |
| 4. Undo | Partly | After demolishing the granary and after a road cut, 17 days later; funds equal each time |
| 5. Under their feet | Partly | The granary with grain and workers, and the building whose panel is open; question answered with yes, Escape, a click beside |
| 6. Window | Done for the five low sizes | Not 1920x1080 or 800x600; no resize during a drag |
| 7. Reload | Done | After a command, with the letter open, in mid-drag, in the flood |
| 8. Language | Done | en, ru, a language that does not exist, none |
| Round 2, title and saves | Done | See sections 2 and 3 |
| Round 2, menu, quick save and load | Done but for fire | First day, after a reload, in the flood, in quick succession |
| Round 2, reload and reopen | Partly | Not while a line of the Herald was shown |
| Round 2, windows | Done | Section 3a |
| Round 2, fire and the grain | Partly | Grain and money done (3b); no fire came |

## 9. What was not tried

- **Fire: demolishing a burning building and building on a burnt lot.** No fire started in
  either town: 0.83 game years with a watch post, 2.04 game years without one, the last 125
  days with seven risk marks. I found no way on the screen to bring one about.
- Quick save and load, reload and menu **during a fire**: for the same reason.
- Quick load while the water stands: my quick load of `breaker-4` came 12 game days after the
  water had left. The reloads, the language changes and one quick save of `breaker-3` were made
  in the flood of year 2; its quick load was cut off when the session ended.
- Reload while a line of the Herald is shown: I cannot hear and did not find a sure sign of
  the strip in time.
- "Добавить из файла" and overwriting a save: the list offers no overwrite; I did not open the
  file chooser.
- The card "Сохранить и обновить": left alone, as the protocol says.
- Closing and reopening the browser: the runner makes a new profile for every session.
- The window tests ran on `b41ed1ef` only; the scroll test of the letter and the menu in low
  windows ran on `08b536b4` only.
- Next I would try: a town built to burn, saved by name just before the first flame; Escape
  and Enter on every question with every other layer behind it; the wheel over every list.
