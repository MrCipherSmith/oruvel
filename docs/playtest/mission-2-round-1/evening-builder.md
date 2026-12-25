# Playtest report: evening builder, mission 2, 2026-12-25

- Address and language: `http://127.0.0.1:4777/?debug=1&lang=ru&missions=all`, Russian, seed not in
  the address (1)
- Version or start time: a local release, the title says "Версия local"; the checkout was at
  `7e45746`. Started 12:10 UTC.
- Window: 1280x800, pixel ratio 1; at the end a short visit in 402x874 with emulated touch
- Session folder: `playtest-out/m2-evening/` in the checkout under test
  (`session.md`, 319 pictures). Picture numbers below are files there.
- Real time and game time played: 72 minutes. Tick 2880 to 30375: 687 game days, from day 1 of
  Грязник, year 1, to day 16 of Край, year 4 (46 minutes at 1x). Most of it ran at 4x because the
  session is short; the persona would stay at 1x and 2x, so every wait below feels longer to them
  than it did to me. Fields, turning and streets were watched at 1x.
- How it ended: time up. All three goals open: 289 of 600 residents, 14 of 150 in houses with a
  courtyard, 1 of 2 knots.

## 1. Summary

The evening builder raised a street of brick houses with 289 residents, a palace at its end, both
craft chains and the first house with a courtyard, and was never stopped by the game. The most
important problem is the first two years: about nine minutes at 1x with nothing affordable to do,
then about ten minutes of hunger that the game explains only when it can no longer be mended before
the next harvest. They would come back tomorrow, because the town is lovely and every question gets
an answer in words, but they would come back a little wary of the next bad news.

## 2. What worked

- **The letter and the first steps.** Short, with a voice, the three goals beneath it; the game
  waits in a pause. The guide's line and its yellow button led from road to lots, well, plot,
  granary and stall; I was never stuck for more than a moment (`002`, `003`, `052`).
- **One click explains almost everything.** Residents: how many families will come next month, why
  not more, "Что поможет". Treasury: the tax and wage tables show the effect before the press
  (`117`). Hands: who gets workers first, with arrows (`065`, `201`). The order page says that
  refusing costs nothing (`128`).
- **The chains read in one click.** The weaver shows reed in, baskets out, hands and output on one
  panel (`132`); the kiln the same (`232`), and its idle card says "Нет сырья: Глина. Дорога
  свободна: ближайший возчик его привезёт" (tick 24754).
- **The hands page solves a real problem.** Three presses on the arrow for «Управление» gave the
  palace its 14 workers, and the tax began (tick 17118 to 17712, `201`).
- **Orders carry the town.** 40, 60, then 80 pieces asked, year by year; 60 baskets brought 480
  rings (tick 27826, `283`), and part deliveries are accepted.
- **Marks on the ground.** With the clay pit in hand the far view shows at a glance the two places
  where it may stand (`226`); the same for the water yard (`284`).
- **Turning**, in the hand and standing. See section 8.
- **Safety.** Ctrl+Z took back wrong placements; pulling down a lived-in house asks first:
  "Лишатся дома и уйдут: 11 жителей. В казну ничего не вернётся" (`285`).
- **The phone-size window.** Nothing I opened ran out of its box (`291`, `296`–`308`).

## 3. Defects

### S1: loses progress

None seen.

### S2: blocks play

None seen.

### S3: wrong or unclear, with a way round

#### D-1: The harvest mows itself: reapers were seen on one plot of eight
- Severity and why: S3. The field work is meant to be seen, and mostly there is nobody.
- Address, language, seed: as in the header, ru, 1
- Tick and hash: 15992 / 656394641 and 16220 / 3201829795 (year 2); 25537 / 338509478 (year 3)
- Steps: 1. Have plots with full crews in the month Колос. 2. Go to the near zoom at 1x. 3. Watch.
- Expected (and what led to it): people cutting; the panel says "Работников на наделе: 4 из 4".
- Actual: the standing grain gets shorter strip by strip and sheaves appear, but nobody is there. In
  year 1 (one look, day 24) and year 2 (days 10 to 24, three zooms) I saw no one on any plot. In
  year 3 two reapers worked from about day 6 to day 15 on one plot only, the small high one by the
  road that the flood had missed (expected harvest 5); the other plots in view were being cut
  with nobody on them the same day. On day 21 that plot was empty too.
- Repeats: 3 of 3 harvests
- Screenshot: `100-plot-ripe0.png`, `179-hv-c1.png`, `255-hy0.png` (the pair), `264-hz1.png` (same
  day, other plots)
- Possible cause (a guess): a limit on people in the fields, or only the plot nearest the town gets
  them.

#### D-2: The hunger of year 2 is explained when nothing can be done about it
- Severity and why: S3. It is the unannounced kind of trouble this player dislikes most.
- Address, language, seed: as above
- Tick and hash: granary empty about tick 10060; 12409 / 223594600; mood «Тревога» about 16000
- Steps: 1. Follow the guide in year 1 with one 4×4 plot. 2. Let families come. 3. Reach year 2.
- Expected: to be told, while plots can still be made for the coming harvest, how many people one
  plot feeds.
- Actual: the granary ran empty on day 12 of Первовод; the next harvest is in Серп, about 156 days
  later (10 minutes at 1x). "Наделов мало: размером 4×4 их 2, а этим людям нужно 3" came in Росток.
  Then "Через 3 месяца люди начнут уходить". In my town nobody left before the harvest. To be fair,
  the plot's own panel in year 1 did say "Прокормит жителей на год: 45" (`100`), but nothing set that
  number against the 54 residents I had at the new year.
- Repeats: 1 of 1 (one town)
- Screenshot: `137-hungry.png`, `194-hv-d6.png`

#### D-3: The panel says food is missing and, two lines below, that there is food for 3 months
- Severity and why: S3. The two lines contradict each other and the player cannot tell what to mend.
- Address, language, seed: as above
- Tick and hash: 28766 / 409434109
- Steps: 1. Let a brick house go without food for two months. 2. Let the stall reach it again.
  3. Click the house.
- Expected: "food has come back, the house recovers", or a warning that goes away.
- Actual: "Дом скоро опустится на ступень. Не хватает: Еда. В запасе 1 месяц. Месяцев без этого: 2
  из 3." and under it, with a tick, "Еда: есть, запас на 3 месяца". The same alarm also stands twice,
  one box above the other.
- Repeats: 1 of 1
- Screenshot: `289-contradict.png`
- Possible cause (a guess): the count is brought up to date only at the turn of the month.

#### D-4: "Вода: есть" and "Вода: не хватает" in one panel; clean water is not named
- Severity and why: S3. It hides the one thing that stood between my houses and the goal.
- Address, language, seed: as above
- Tick and hash: 27826 / 3192162150
- Steps: 1. Click a brick house with a well but outside the water carriers' round. 2. Read down to
  "Для следующей ступени: Дом с двориком".
- Expected: "Чистая вода: не хватает, её приносят водоносы".
- Actual: "Вода: есть, колодец рядом" at the top, "Вода: Есть" in the first list, "Вода: Не хватает"
  in the second. Only the guide's line speaks of clean water.
- Repeats: 2 of 2 looks at house 56,97 (ticks 26897 and 27826)
- Screenshot: `285-demolish-ask.png` shows the upper part only; the lower part is in the panel's
  text, which has to be scrolled to.

#### D-5: The clay pit spoils its neighbours, and no one says so beforehand
- Severity and why: S3. Two houses fell back and part of the families left.
- Address, language, seed: as above
- Tick and hash: placed at 23871 / 1523284527; the card was read at 26159
- Steps: 1. Take the clay pit. 2. Put it at 51,81, one of the two marked places, by the street.
- Expected: a warning in the tray or at the pointer. The kiln's card has one: "Соседи дыма не любят".
- Actual: the card says "Копает глину для гончарной печи", the pointer "40 колец". Later: "2 дома
  опустились на ступень, части жильцов пришлось уйти. Место стало неприятным. Поможет цветник рядом,
  а печь и другие мастерские лучше держать дальше." The pit is not named.
- Repeats: 1 of 1
- Screenshot: `228-clay-place.png`, `276-dock4.png`, `272-serp3.png`
- Possible cause (a guess that the pit is to blame): open ground at 51,84 beside it reads
  "Привлекательность: −7", and my kiln stands far away, at 41,106.

#### D-6: Paving a long stretch is refused with a reason that is not true
- Severity and why: S3. The player believes the words and gives up the paved street.
- Address, language, seed: as above
- Tick and hash: 30375 / 3101239286
- Steps: 1. Have one lived-in house with a courtyard on the street. 2. Drag the paved road along the
  street from 54,97 to 54,86, past that house. 3. Drag only 54,90 to 54,88.
- Expected: the part near the house is paved, or a message that the stretch is too long.
- Actual: the long drag: "Мостят только рядом с домом с двориком, в котором живут. Поблизости такого
  нет." The short drag on the same road works, 27 rings.
- Repeats: long drag refused 2 of 2; short drags accepted 2 of 2
- Screenshot: `314-pave2.png`, `319-final2.png`

#### D-7: A row of lots let go over the top right strip builds nothing, without a word
- Severity and why: S3. The pointer had just named the number of lots and the price.
- Address, language, seed: as above
- Tick and hash: 9636 / 1471358872
- Steps: 1. Take the lot tool. 2. Drag a row up the street so that the pointer ends over the strip
  with treasury, hands and crown. 3. Let go.
- Expected: the lots stand, or a word why not.
- Actual: the hint says "2 участка, 20 колец" until the end; then nothing is built, no message.
- Repeats: 2 of 2 (ticks 8706 and 9636)
- Screenshot: `125-drag-over-strip.png`

#### D-8: The palace is built, but gets no workers, so no tax comes
- Severity and why: S3. The guide's main advice of the first year ends in a deeper debt.
- Address, language, seed: as above
- Tick and hash: built at 13706 / 3949060287; still idle at 17118 / 880348458, funds −55
- Steps: 1. Save up as the guide says, build the palace and the counting house. 2. Play on.
- Expected: tax.
- Actual: 0 of 14 workers, "Палата управителя стоит без дела, и налог не приходит". «Управление»
  stands low in the order of hands, and hands are short. 85 days passed (6 minutes at 1x) before I
  raised it myself. The game says that the palace is idle; the guide did not send me to the arrows.
- Repeats: 1 of 1
- Screenshot: `200-treasury3.png`, `201-hands-up.png`

#### D-9: What is being placed or turned is hidden by its own hint
- Severity and why: S3. One turns a thing one cannot see.
- Address, language, seed: as above
- Tick and hash: 13706 / 3949060287; phone 28795 / 3118669647
- Steps: 1. Take the granary or the palace. 2. Keep the pointer still and press R. On the phone:
  1. Take the kiln. 2. Tap the lower third of the map.
- Expected: the whole outline stays in sight.
- Actual: at the desk the hint beside the pointer covers a third to a half of the outline. On the
  phone the bar with "Построить" opens over the place just tapped, and the kiln cannot be seen at
  all; a tap higher up is fine.
- Repeats: desk, each large building tried; phone 1 of 1 low tap, 0 of 1 high tap
- Screenshot: `144-hall-r1.png`, `041-gran-turn1.png`, `299-ph-kiln2.png` (compare `300-pt0.png`)

#### D-10: The house panel hides what is missing below its lower edge
- Severity and why: S3. The answer is there but nothing shows that one must scroll.
- Address, language, seed: as above
- Tick and hash: 12409 / 223594600
- Steps: 1. Window 1280x800. 2. Click a house of clay. 3. Look for what it needs to grow.
- Expected: the missing things first.
- Actual: the headline says "Людям здесь хватает и воды, и еды", then two lists of things that are
  present; "Корзины: Не хватает" and "Лечение: Не хватает" are under the fold. The same later with
  brick houses.
- Repeats: every house panel I opened in this window that lacked something for the next step
- Screenshot: `137-hungry.png`, `202-house3.png`

### S4: polish

- **D-11: The remembered heading.** After R was used earlier, the palace taken up later kept an old
  heading and stood with its back to the road, without a sign (tick 13706, 1 of 1, `143`). That it is
  a remembered heading is a guess.
- **D-12: The goal "Жильё: Дом с двориком 150"** reads as 150 houses, in the letter, in the goals and
  on the phone (`002`, `304`, `307`). Only the Almanac says that these are residents.
- **D-13: Icons without words.** The strip at the top right, the goal icons and the three dashed
  cells in the lower bar say nothing when the pointer rests on them (`004`–`009`, `278`). The first
  cell of the strip shows the ring sign and "−30", which looks like a second treasury.
- **D-14: Two names for one need.** The alarm says "Не хватает: Услуги", the list below "Лечение"
  (tick 22986, hash 3053817766, `220`).
- **D-15: "Привлекательность места: Есть"** is odd Russian; "место приятное" would do.
- **D-16: The plot panel's numbers.** "Работников на наделе: 4 из 4" stands beside "Работники 56 %"
  (`100`), and the badge says "Засеян" while the grain is being cut (`254`).
- **D-17: Too much text at the pointer.** The plot hint is a bold paragraph of up to five sentences
  (`037`, `118`); the refusal about terraces is as long each time (`211`).
- **D-18: The Herald's stack.** Titles wrap round "Показать" with half the card empty, and up to six
  cut-off slips ("Счётчик не доходит до мно…") stay at the left edge (`053`, `218`, `310`).
- **D-19: The turn of the harvest month.** Strips still standing vanish in one blink, and the carts
  come in a bunch, one inside another (`193`–`197`, tick 16378).

## 4. Confusions

| Tick | What I wanted to do | What the screen showed | How I got on, and after how many tries | Screenshot |
|---|---|---|---|---|
| 3206 | Put the granary by the road | "Рядом нет дороги" beside a road, on the edge of a terrace | Moved it, 2 tries | `046` |
| 3410–8706 | Do something | "Копите на палату", no income | Waited | `066`, `098` |
| 9636 | Draw a row of lots | The price, then nothing | Ended the drag elsewhere, 2 tries | `125` |
| 13706 | Get tax | The palace idle | Found the arrows on the hands page much later, 1 try | `201` |
| 19307 | Get baskets into houses | "Обход раз в 20 дней", 8 baskets in the court for months | A second court and more hands, 1 try | `208`, `210` |
| 22057 | Lay a plot on one terrace | The same refusal six times running | The seventh drag worked, a plot of 2×4 | `216` |
| 22986 | Find a place for the clay pit | "Здесь нет глины" everywhere near, no mark in view | Zoomed far out, then it was clear at once | `225`, `226` |
| 22986 | Learn why the healer does not reach nine houses | His panel: 26 houses near, round every 15 days | Built a second hut on trust; it helped | `221` |
| 26159 | Learn what made the place unpleasant | "печь и другие мастерские" | Guessed the clay pit, planted flowers | `272` |

## 5. What felt good

- The main street at the near zoom: smoke over the hearths, water carriers with yokes, children, the
  palace with steps, awnings and palms closing the view (`152`, `206`, `290`).
- The street turning from tents to clay to white-edged brick, all by itself, after the baskets came
  (`205`, `214`), and the first white house with a courtyard among them (`313`).
- Flower beds behind the houses: 8 rings, seen at once, and the houses answered (`282`).
- The pair of reapers, once I found them: bent over sickles at the edge of the standing grain, on the
  cut side, sheaves behind them (`255`–`262`).
- The Herald's dry voice: "Нелиму перебрала на шнуре последние годы и пожара не нашла. Говорит,
  проверит ещё раз, для удовольствия" (`310`).
- The moment the order went off and the debt was gone.

## 6. What felt slow or dull

- **Tick 3410 to 8706**: 132 days, about 9 minutes at 1x. 148 rings, no income, two to five families
  a month, six of seven services without workers. Waiting for the Council's payment at 40 residents.
- **About tick 10060 to 16320**: 156 days, about 10 minutes at 1x. The granary is empty and only the
  harvest can help.
- **Tick 13706 to about 21400**: 192 days, about 13 minutes at 1x, mostly in debt (down to −234),
  where each new thing needs a choice between a debt and waiting. From year 3 on there was always
  something to do, and that was the pleasant part of the evening.

## 7. Numbers at the end

| Tick | Date | Funds | Population | Barley stored (from the goal on screen) | Buildings | Walkers | Last refusal | Hash |
|---|---|---|---|---|---|---|---|---|
| 30375 | day 16 of Край, year 4 | 504 | 289 | 99 (all goods stored, from the debug handle; not a goal here) | 79 | 11 | reject.road.pavingNeedsHouses | 2153885345 |

- Goals of mission 2: residents 289 of 600; in houses with a courtyard 14 of 150; knots of the Hearth
  1 of 2. None met.
- On the way: 100 residents before tick 13174, first brick houses about tick 21400, 250 residents
  about tick 25300, first house with a courtyard before tick 30342.
- Problems the runner recorded: 4 lines, all the same `404 /version.txt` of the local server. No
  other console error. Five of my own step scripts stopped or ran too long through my mistakes.

## 8. Tasks of the brief

| Task | Done, partly, failed or not tried | Remark |
|---|---|---|
| Is it clear what mission 2 asks and what to do first | Done | Yes. The goal "150" is unclear (D-12) |
| Chains, hands, tax, order, needs in one click | Done | Chains, hands, tax and order: yes. Needs of a house: partly (D-3, D-4, D-10) |
| Turning in the hand (R, button) | Done | Works; tried with granary, stall, palace and kiln, others by R in passing. The sign, a small house with a bent arrow, is clear once seen but tiny at the desk; on the phone it is a good large button |
| Turning in the panel («Повернуть») | Done | House, goods yard (half turns only), weaver, stall, watch post, reed camp, well, granary, palace, kiln, clay pit, water yard. Free and at once |
| Do doors, signs, people agree with the heading | Done | Doors, steps, awnings, seller and pit mouth turned with the building in every case (`068`–`096`, `149`–`152`, `233`–`245`). The reed camp may be turned with its water to the road |
| Harvest at the near zoom | Done | Where there are reapers they look right: none stood in the grain or vanished before my eyes. Mostly there are none (D-1) |
| Nothing to do, or trouble without warning | Done | Section 6, D-2, D-5 |
| Text | Done | Natural and pleasant Russian; exceptions D-14, D-15. No text out of its box; cut-off slips in D-18 |
| Phone-size upright window with touch | Partly | 402x874 with touches emulated by the browser, about two minutes, in a pause. House panel, tray, placing and turning a kiln, letter, goals, treasury, Herald's log. See D-9 |

## 9. What was not tried

- Winning the mission: time. The south half of my street lies outside the water carriers' round.
- A real phone, two-finger zoom, dragging a road or lots by touch.
- Changing the tax or wages (tables read only), refusing an order, fire, saving and loading.
- Whether reapers show in other towns, or with other picture settings than «Обычная».
- Next I would: lay two 4×4 plots in year 1 and see whether year 2 still starves; put the clay pit at
  the far place; watch each plot through one whole Колос at 1x.
- A thin grey line of technical numbers at the top edge is a debug aid of this build and is not
  reported; on the phone it covers part of the upper bar, so that part was not judged.
