# Playtest report: breaker, 2026-12-23/24

- Address and language: `https://game.mrciphersmith.com/?debug=1`, Russian; `lang=en`, `ru`, `xx`, `EN`, empty, `ru-RU` and a doubled `lang` tried in session 1 (ticks 5766 to 5794). Seed 1 (none in the address).
- Version or start time: commit `bdaf0405d6a83e91fd33ebffcc7ca2397d7deb16` (`version.txt` at 23:49 UTC). In session 2 the game offered a new version at tick 18672; I accepted it as a test, so the last 3,000 ticks of session 2 (the wait for a fire and the end numbers) ran on `c6ece4ac4440b4c38a8a355377cefe681b73c787`. Every defect below was seen on `bdaf040`.
- Window: 1280x800, software rendering; 1024x700, 1024x800, 1100x800, 1200x800, 1279x800, 1280x700, 1920x1080 and 800x600 for task 6.
- Session folder: `playtest-out/breaker-1/` (136 screenshots) and `playtest-out/breaker-2/` (36 screenshots), each with `session.md` and the step scripts.
- Real time and game time played: session 1 from 23:49 to 00:19 UTC (30 minutes), tick 3142 to 7051, about 104 days, with eleven reloads and eight loads by a changed address; session 2 from 00:20 to 00:33 UTC (13 minutes), tick 2981 to 21705, about 470 days (to day 15 of the third month of year 3).
- How it ended: time up. Session 1 was cut at 30 minutes by the time limit of my own `open` command, not by the game (its log ends with "facts: no debug handle, problems: none"); session 2 was closed by me. Goals not met; the breaker did not try to meet them.

## 1. Summary

The breaker built, cut, reloaded and resized two small towns for 43 minutes and never crashed the game, never got a console error, never lost a ring of money and never got a refusal without words. The most important problem is that a reload brings back the town of the last placement or of the last turn of the month, so up to ten game days played since then were gone in six of six tries, and neither a pause nor an opened panel saves. The breaker would come back tomorrow, because three more things still give way under a slipping hand: a drag that only Escape can stop, demolition that asks about lived-in houses only and can never be taken back, and a 1024-pixel window that pushes the dock out of sight.

## 2. What worked

- **No errors.** Both session logs end with "problems: none": no console error, no exception, no failed request in about 570 game days, twelve reloads and eight loads by a changed address.
- **Every refusal had words** (session 1, tick 3733, `012` to `015`, `040`, `043`): the map corner "Это место лежит за пределами долины.", rocks "На этой земле строить нельзя." / "По этой земле дорогу не проложить.", a lot on a road "Через это место проходит дорога.", a lot on a lot "Здесь уже что-то стоит.", a road over a lot "На пути дороги стоит постройка.", steps "Земля здесь на двух уровнях. Стройте на одном уровне.", far ground "Слишком далеко от дороги.", empty ground under the demolish tool "Здесь нечего сносить.", undo with nothing done "Возвращать нечего." (session 2, tick 2996, `003-undo-nothing.png`). The game took normal clicks after each.
- **Money always came back right.** Lot 10 out, 10 back by undo (1323, 1313, 1323); well 20, stall 25, post 30, plot 8 back in full by demolition in the pause (1179 to 1262, `053`); road drags of 96, 126 and 138 rings back in full by undo (`123`, `125`, `127`). A second Ctrl+Z, Ctrl+Z after a demolition, and Ctrl+Z after "place, then demolish" changed nothing and said "Возвращать нечего." (`037`, `054`, `055`). Twenty Ctrl+Z in a row took back exactly one road.
- **Escape and a tool key give up every drag** (road, lot, plot, demolish; in the pause and at 4x; 9 of 9): nothing built, nothing paid, hash unchanged in the pause (`017`/`018`, `045`/`046`).
- **Pause.** A whole quarter built, half of it demolished, in the pause: the tick stayed 3733 (`052`, `053`). Twenty Space presses left the pause on; the clock moved 12 ticks in all during the ten moments it was off (`056`). X, C, Z changed the speed and left the pause and the tick alone (`057`). Keys 1 and 2 together took one tool; Escape and Space together did both jobs.
- **The demolish question is tight** (tick 4685, `065` to `069`): "Оставить", Escape, a click on the map beside it, Space, key 1, Ctrl+Z and Enter all kept the house; "Снести" removed it, closed its open panel and took the population from 9 to 5.
- **Window.** The town, the open question and the open panel survived 1024x700, 1920x1080, 800x600 and back (`075` to `078`). At every size the demolish hint named the well, the granary, the road and the empty ground under the mouse correctly (`079` to `082`). A road drag held across a resize built exactly what its hint priced (9 rings, `087`, `088`).
- **Reload at bad moments.** In mid-drag: nothing built, no drag stuck after the release (`101`). With the question open: no question after, the house still there (`102`). At once after a well: well and payment both gone, never one without the other (992 back to 1012, `098`). 2.5 seconds after a road tile: tile and payment kept.
- **Language.** `lang=en` gave the same town (funds, buildings, population equal) and not one Cyrillic letter on the main screen, three panels, the Herald's log, the letter, every tray and hint, the question and the undo refusal (`105` to `108`). A tile placed in English was there in Russian. `xx`, `EN`, empty, `ru-RU` and a doubled parameter all gave the Russian town with no error (`109` to `113`).
- **The view cannot be lost.** Ten wheel notches out, twenty in, W, A and ArrowUp held for seconds: the view stops at the valley's edge (`132` to `136`). Q twenty and forty times: the view ends where it began.
- **The new-version card** (session 2, tick 18672, `033`, `034`): "Сохранить и обновить" brought back the same town at the same tick (18672, read at 18691 a moment later, running at 1x), with equal funds, buildings and population.
- **A turned view** (session 2, tick 9708, `011`, `012`): clicks on both wells, the granary and a lot as seen on the screenshot opened the right panels.

## 3. Defects

### S1: loses progress

#### D-1: A reload brings back an older town: the days since the last placement or the last turn of the month are gone
- Severity and why: S1 by the letter of the protocol (section 9: "a town older than that is a finding"; section 7: the town is older after a reload). It is the lowest kind of S1: no placement was ever lost, the loss cannot be more than one month (24 days, 1.6 minutes at 1x), and the game never said it had saved. Between S1 and S3 I take the higher, as section 7 asks; whoever rates by what the player loses may well call it S3.
- Address, language, seed: `https://game.mrciphersmith.com/?debug=1`, ru, seed 1, window 1280x800, one zoom step out.
- Tick and hash: before the reload tick 5357, hash 600604553; after it tick 5012, hash 1575769442.
- Steps: 1. Session 1 town; place a road tile at (66,15) at tick 5009; wait 2.5 s (it is saved: a reload keeps it). 2. Click 4x. 3. Wait 320 ticks without placing anything. 4. Reload the page.
- Expected (and what led to it): the town of the moment before the reload, less two seconds (protocol, section 9).
- Actual (exact text on screen): no text. The date went from "День 14 · Стебель" back to "День 6 · Стебель", the population from 14 to 9, two newcomers walked in again. Further tries, each from the save at tick 5012: 5230 to 5012 (5.5 days); at 1x 5102 to 5012 (2.3 days); after Space and 2.5 s in the pause 5233 to 5012; after opening a house panel and 2.5 s, 5410 to 5012 (9.9 days). After a turn of the month at tick 5760: 5963 back to 5764, so the turn does save. Session 2: granary placed at tick 9776, 4x, reload at 9955 gave 9779 (4.4 days).
- Repeats: 6 of 6 (5 in session 1, 1 in session 2).
- Screenshot: `breaker-1/099-before-reload-4x.png`, `100-after-reload-4x.png`, `103-before-reload-inspect.png`, `104-after-reload-trials.png`.
- Possible cause (a guess): the save follows placements and month turns only; the save "when the page is hidden" may cover a reload in a real browser, and the runner's headless browser never hides its page (the README says so). This needs one try by hand in a normal browser before it is believed. The new-version card did save at the very tick.

### S2: blocks play

None.

### S3: wrong or unclear, with a way round

#### D-2: At 1024 pixels of width the guide becomes a column one letter wide and the dock leaves the window
- Severity and why: S3. The mouse player has no dock, no panel and no Herald's cards until the guide is closed; keys 1 to 6 and the guide's cross are the way round. 1024x700 is a size the brief names.
- Address, language, seed: as D-1.
- Tick and hash: tick 5003, hash 667740660 (paused).
- Steps: 1. Any town with the guide line open. 2. Make the window 1024x700 (also 1024x800, 800x600).
- Expected (and what led to it): no good layout is promised below 1280x800, but the dock that builds everything should stay in the window.
- Actual (exact text on screen): the guide's sentence stands one letter per line ("В / о / д / а / д / о / х ...") in a dark column from the goals to below the window's bottom edge, over the map; clicks on tiles under it do not reach the map. The dock is not in the window (the runner found its first button at y = 1384 in a window 700 high), nor are the house panel and the Herald's cards that were open. At 1024x700 the guide's cross is at the bottom edge (728, 693); a click there turns the guide into the button "Что дальше?" and the dock is back (`095`). At 800x600 the cross is below the window. 1100x800, 1200x800, 1279x800 and 1280x700 are fine.
- Repeats: 3 of 3 sizes in session 1 (two of them twice), 1 of 1 in session 2 (`breaker-2/018-s2-1024x700.png`, dock at y = 1403).
- Screenshot: `breaker-1/079-resize-1024x700-hover.png`, `075-resize-1024x700-dialog.png`, `080-resize-800x600-hover.png`, `091-size-1100x800.png`, `095-guide-closed-1024.png`.

#### D-3: Only Escape and a tool key give up a drag; the right button, the middle button, the wheel, a view turn and Space do not, and the release builds or demolishes
- Severity and why: S3. The player is told that a right click on the map puts the tool down; in mid-drag it does nothing, and the slip is paid for (or, with the demolish tool, cannot be taken back, see D-4).
- Address, language, seed: as D-1.
- Tick and hash: tick 3733 (paused); road: hash 1874532669 before, 135253350 after; demolish: funds 1306 to 1383, hash 737959260 after.
- Steps: 1. Road tool. 2. Press on (66,10), move to (62,10) (hint "15 колец"). 3. Click the right button. 4. Move on to (58,10), let go.
- Expected (and what led to it): the drag is given up, nothing built, nothing paid (protocol section 9: "a right click on the map puts it down"; the brief, task 2).
- Actual (exact text on screen): the preview stayed, the hint went on to "27 колец", the road was built and 27 rings were paid. The same with a middle click (15 rings), one wheel notch (the road went on to the tile then under the mouse, 12 rings), key Q (the view turned a quarter, the drag went on, 9 rings), Space (the game paused, the drag went on, 18 rings). With the demolish tool: drag from (71,10) to (60,8), right click, release: "Снос: Участок × 2, Тропа × 19 / Вернётся в казну: 77 колец", all 21 removed, no question.
- Repeats: right click 4 of 4 on roads (3 in session 1, 1 in session 2) and 1 of 1 on demolish; middle click, wheel, Q, Space tried once each.
- Screenshot: `breaker-1/019-half-road-dirt-right-mid.png`, `020-...-right-after.png`, `025`/`026`, `027`/`028`, `031`/`032`, `033` to `035`, `047-demolish-right-mid.png`, `048-demolish-right-after.png`.

#### D-4: Demolition cannot be taken back, and the question comes for lived-in houses only: a full granary and a long road go in one click or one drag
- Severity and why: S3, close to S1 for the grain: one click on a panel button removed a year's harvest and the goal's progress, with no question and no undo.
- Address, language, seed: as D-1 (session 2).
- Tick and hash: tick 9708, hash 1201579069 (paused); again at tick 17025.
- Steps: 1. Session 2 town, granary at (55,5), "Работники: 6 из 6", "В запасе: Ячмень, 11", goal "11 из 60". 2. Click the granary. 3. Click "Снести" in its panel. 4. Press Ctrl+Z.
- Expected (and what led to it): a question, as for a lived-in house ("Снести всё это?"), since something of value goes; or an undo, as after a placement.
- Actual (exact text on screen): no question; the granary and its panel were gone at once, the goal read "0 из 60", Ctrl+Z answered "Возвращать нечего." At tick 17025 the same with 14 barley. In session 1 a drag removed 19 road tiles and 2 lots with no question (D-3), and undo after four single demolitions said "Возвращать нечего." (`054`). Roads do not count toward the "more than eight" question at all.
- Repeats: 2 of 2 for the granary; undo after demolition refused 6 of 6.
- Screenshot: `breaker-2/014-granary-full.png`, `015-granary-demolish-asked.png`, `016-granary-gone.png`, `024-granary-carrying.png`, `025-after-granary-gone.png`; `breaker-1/048`, `054`.

#### D-5: Three counts of houses without water on one screen
- Severity and why: S3, the protocol's own example of two numbers that disagree; the player cannot tell how many wells are missing.
- Address, language, seed: as D-1.
- Tick and hash: session 1, tick 7027, hash 2995381187 (paused); session 2, tick 17025.
- Steps: 1. A town with houses out of reach of the well. 2. Pause; read the guide line, the Herald's card, and click every lot.
- Expected (and what led to it): one number.
- Actual (exact text on screen): session 1: guide "Вода доходит не до всех домов. Без неё: 1 дом."; card "5 домов без воды и еды. Люди скоро уйдут."; panels: "Вода: нет" on six lots, four of them lived in. Session 2: guide "Без неё: 2 дома"; card "9 домов без воды и еды" in a town of eight lots; panels: three lots without water, all eight lived in and without food. After the update and its reload (tick 21705) the card read "2 дома без воды и еды".
- Repeats: 2 of 2 sessions.
- Screenshot: `breaker-1/118-house-count.png`, `117-qx40.png`; `breaker-2/023-carrying.png`, `030-newcomers-end.png`, `035-fire-or-not.png`.
- Possible cause (a guess): the card may add up houses over time and start anew on a load.

### S4: polish

#### D-6: Any ordinary key closes the Council's letter and does its own job as well
- Severity and why: S4; the letter can be opened again from the top bar.
- Address, language, seed: as D-1. Tick and hash: session 1, tick 3317, hash 1245833190; session 2, tick 2988.
- Steps: 1. New game, the letter is open (or reopen it). 2. Press Space.
- Expected: the letter stays, or closes and nothing else; it has a button "За дело" and a cross.
- Actual: the letter closed and the game paused ("Время стоит") in one press. Ctrl+Z closed it and showed "Возвращать нечего."; Q closed it and turned the view; 1 closed it and took the road tool; G and ArrowLeft closed it. Shift and Tab did not. The clock also runs under the unread letter: the first look was at tick 3142 (session 1) and 2981 (session 2), the town starts at 2880.
- Repeats: Space 4 of 4 (session 1); Ctrl+Z, Q, 1, G and ArrowLeft once each (session 2).
- Screenshot: `breaker-1/002-letter-space.png`, `003-letter-digit1.png`; `breaker-2/002-undo-nothing-letter.png`, `007-after-letter-keys.png`.

#### D-7: The new-version card lies over the top bar
- Severity and why: S4; it hides the word "Настроение" and both goal pills until the update is taken.
- Address, language, seed: as D-1 (session 2). Tick and hash: tick 18672, hash 1417237929.
- Steps: 1. Play until the site takes a new version. Expected: a card that covers nothing. Actual: "Готова новая версия игры. [Сохранить и обновить]" in a plain white-buttoned box at the top, over the mood title and over "Жители" and "В запасе: Ячмень".
- Repeats: tried once. Screenshot: `breaker-2/030-newcomers-end.png`, `033-update-card.png`.

#### D-8: A road drag let go over the dock or outside the window builds to a tile the player cannot see
- Severity and why: S4; the hint shows the price and undo gives all of it back.
- Tick and hash: session 1, tick 7027, hash 3828388973 before. Steps: road tool, press on (64,21), move to the dock (640,765), or to x = -80, or to y = 900, let go. Expected: nothing, or a road to the last visible tile. Actual: 32, 42 and 46 tiles built ("96 колец", "126 колец", "138 колец"); at the left edge the hint itself is cut to its last letter. Over the top bar the same drag was refused with "На пути дороги стоит постройка."
- Repeats: 3 of 3. Screenshot: `breaker-1/122` to `127`.

#### D-9: The debug handle's `goodsStored` keeps the grain of a demolished granary
- Severity and why: S4; the screen is right, the tester's evidence is wrong.
- Session 2, tick 9708 and 17025. After D-4 the goal read "0 из 60" and the handle 11 (then 14) for hundreds of ticks; after a reload the handle read 0. Repeats: 2 of 2. No screenshot (log lines of `t04`, `t06`).

#### D-10: Small things, each seen once
- The undo chip leaves after about twenty seconds, but Ctrl+Z still took back the last road about a minute later (1314 to 1323, session 1, tick 3733, `036-undo1.png`).
- A guide closed to "Что дальше?" is open again after a reload (tick 5006).
- `lang=EN` in capitals gives Russian without a word (`110-lang-en.png`).
- A refusal stays where it was raised for its four seconds while the mouse and the tool's ghost are elsewhere (`015-road-outside-window.png`).

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3733 (s1) | Mark lots beside the green floodplain | "На этой земле строить нельзя." on the floodplain, the same sentence as on rocks, dunes and the river; it does not say that the ground floods | Read the guide, which says houses go near the floodplain, not on it; 5 tries | `051-quarter-lots.png` |
| 3794 (s1) | Drag ten tiles of lots | 4 lots one time, 3 the next, no word about the skipped places | Accepted what came | `060-lots-drag.png` |
| 4829 (s1) | Cut the road under arriving families | The newcomers were not on the road at all: they walk straight over open ground from the waymark, and came on with the road gone | Nothing to break; noted | `071-demolish-road-preview.png`, `072-walkers-no-road.png` |
| 7027 (s1) | Find out whether grain was being carried | Card: "Урожай лежит на наделе: его некуда везти. В житнице некому работать."; granary panel: "Работает. Работники: 2 из 6"; plot panel: "Урожай снят ... Ожидаемый урожай: 0"; log: "Первый урожай снят. Ячмень: 11." | Could not tell which was current; gave up on that town | `117-qx40.png`, `119-plot-panel.png`, `128-herald-log.png` |
| 18279 (s2) | See what newcomers do when their lots are demolished | Walkers went from 3 to 1; no card, no word | Unknown where they went | `027` to `030` |

## 5. What felt good

- Tick 4685: the question before a lived-in house says exactly what goes ("Построек под снос: 1. Из них домов с жителями: 1. В казну ничего не вернётся") and nothing I pressed got past it.
- Tick 3733: the demolish hint counts before the release ("Снос: Участок × 2, Тропа × 19. Вернётся в казну: 77 колец"), and the count was right every time.
- Every number I wrote down before an undo came back to the ring.

## 6. What felt slow or dull

- Session 2, tick 2996 to 6720: 93 days (6 minutes at 1x) from the finished quarter to the first harvest, with nothing that needed the player.
- The second harvest reached the granary in one step (0 to 14 between two looks 12 ticks apart, near tick 17025, 18 days into the harvest month), so "while grain is carried" was a window too short to hit.

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 7051 (session 1, last facts before the runner's time limit) | day 9, month index 7, year 1 | 1006 | 29 | 0 из 60 | 12 | 1 | ui.refuse.nothingToUndo | 3916810880 |
| 21705 (session 2, on `c6ece4a`) | day 15, month index 2, year 3 | 1044 | 34 | 0 из 60 | 10 | 0 | none | 3926721973 |

- Goal population 250 met at tick: not met (highest 40, session 2, tick 17025).
- Goal 60 barley stored met at tick: not met (highest 14, session 2, tick 17025, then demolished).
- Problems the runner recorded (count and text): 0 in both sessions.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| 1. Edges | Done | Every tool on the corner, rocks, steps, roads, buildings, floodplain; all refusals worded. The river side was tried at 4x in a turned view and its results cannot be trusted (see section 9). |
| 2. Half actions | Done | Escape and tool keys hold; five other ways do not (D-3). Repeated at 4x. |
| 3. Pause | Done | The date moved only when the pause was off. |
| 4. Undo | Done | One step deep; never after a demolition; funds exact. Not tried after a family had moved into the undone lot. |
| 5. Under their feet | Partly | Open panel, lived-in house, stocked granary, lots of arriving families: done. Road with walkers on it: newcomers do not use the road. Granary during the carrying: missed (section 6). |
| 6. Window | Done | Town kept, clicks right; layout at 1024 wide is D-2. |
| 7. Reload | Done | D-1; mid-drag, pause, question and "at once" behave as the protocol says. |
| 8. Language | Done | Clean. |

## 9. What was not tried

- **Fire, rubble and "Rebuild":** not reached. Without a watch post a house showed "Риск пожара 64 %", then 76 %, with "Дозорный давно не заходил, может начаться пожар.", and no fire came in 3,000 ticks (75 days).
- **The victory card:** not reached; both towns were built to be broken.
- **A reload in a normal browser,** which hides the page: D-1 must be checked there by hand.
- **Tools on the river itself.** In session 2 the runner's tile (8,8) at the valley's far corner, in a view turned by a quarter and with the clock at 4x, opened the panel "Дюна, Клетка 5, 11", and three road clicks there cost 3 rings each at tiles I cannot name. In the town the same turned view was exact, so I do not know whether the game or the runner was off at the corner. Next try: paused, unturned, with a screenshot per click.
- **Undo after the placed thing was used** (a family in the lot, grain in the granary), and the price of a demolition between "full" in the first moments and "В казну ничего не вернётся" a month later: where the line lies was not measured.
- **Keys held down** with real key repeat, and two mouse buttons pressed at the same instant.
- **Notes for the coordinator on the runner:** the button of the new-version card has no name in `uiContract.ts` (I clicked the point 731, 36), nor have the Herald cards' "Показать" and cross; an `open` started as a background command ends with that command's time limit.
