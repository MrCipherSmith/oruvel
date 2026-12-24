# Town lines: events that can happen in every town

Status: texts for the owner's approval, not recorded yet. Date: 2026-12-24. 80 event lines. None names a town,
a number, a goal figure or a "first time", so every mission can use them unchanged, mission 1 included.
The lines and letters of mission 1 alone are in `m01-more-lines-script.md`.

One voice says everything: one synthesised voice, used with permission, speaking as the herald
Tulven (D_voice_single). How to read each line: `assets/src/voice/ru/town-reading-guide-ru.md`; the same
lines as data: `town-lines.json` beside it. A line id never changes once the line is approved.

"Cue" says whether the game knows the moment today (`apps/game/src/voice/cues.ts`) or needs code for it.
"In all" counts the recorded line with its new variants. One of them is chosen at random when the
moment comes, among those that have a recording.

## `flood.coming`: Вода поднимается

- **Cue:** exists. **How often:** once a year.
- **In all:** 4, with the recorded `m01.flood.coming`.

### `town.flood.coming.2`

> В низине журчит: река пришла на пойму. Пусть располагается, её здесь ждали.

Plays: the river first rises above its low mark this year (watch topic `flood.came`).

### `town.flood.coming.3`

> Половодье началось. Вода крадётся по траве тихо, как кошка. Людям пора с поймы, реке пора на пойму.

Plays: the river first rises above its low mark this year (watch topic `flood.came`).

### `town.flood.coming.4`

> Кто забыл на пойме корзину, пусть бежит сейчас. Вода поднимается и ждать никого не будет.

Plays: the river first rises above its low mark this year (watch topic `flood.came`).

## `flood.peak`: Вода стоит на самой высокой отметке

- **Cue:** exists. **How often:** once a year.
- **In all:** 4, with the recorded `m01.flood.peak`.

### `town.flood.peak.2`

> Выше вода не поднимется. Теперь она стоит и думает, а ил ложится на дно. Торопить её незачем.

Plays: the first day the water stands at its highest and has stopped rising.

### `town.flood.peak.3`

> Над поймой теперь небо сверху и небо снизу. Прибывать вода перестала, дальше пойдёт на убыль.

Plays: the first day the water stands at its highest and has stopped rising.

### `town.flood.peak.4`

> Мокрая черта на берегу больше не ползёт. Река взяла своё и остановилась. Самое время чинить мотыги.

Plays: the first day the water stands at its highest and has stopped rising.

## `flood.going`: Вода ушла

- **Cue:** exists. **How often:** once a year.
- **In all:** 4, with the recorded `m01.flood.going`.

### `town.flood.going.2`

> Река снова в берегах. Пойма чёрная, мокрая и пахнет работой. Обувь лучше снять.

Plays: the river is back at its low mark (watch topic `flood.gone`).

### `town.flood.going.3`

> Вода сошла. Ил на пойме ещё блестит на солнце, а старики уже спорят, когда сеять.

Plays: the river is back at its low mark (watch topic `flood.gone`).

### `town.flood.going.4`

> Половодье кончилось. На сыром иле пока одни следы цапель. Дальше дело за людьми.

Plays: the river is back at its low mark (watch topic `flood.gone`).

## `families.arrive`: Пришли новые жители

- **Cue:** new, needs code. **How often:** at most once a year, after `family.first` was said.
- **In all:** 3.

### `town.families.arrive.1`

> У нас новые соседи. Узел ещё не развязали, а уже спросили, где тут вода.

Plays: residents came to a house (`residentsChanged` upwards), at any time after the first family.

### `town.families.arrive.2`

> Пришла семья издалека. Дети пересчитали дома, взрослые пересчитали детей. Все на месте.

Plays: residents came to a house (`residentsChanged` upwards), at any time after the first family.

### `town.families.arrive.3`

> Одна дверь теперь закрывается изнутри: дом заселили. Соседи уже знают, как кого зовут.

Plays: residents came to a house (`residentsChanged` upwards), at any time after the first family.

## `harvest.year`: Жатва очередного года

- **Cue:** new, needs code. **How often:** once a year, not in the year of `harvest.first`.
- **In all:** 3.

### `town.harvest.year.1`

> Жатва началась. На пойме шуршат серпы, а возчики уже спорят, кому ехать первым.

Plays: the first plot of the year is cut and gave something (`plotHarvested`, amount above zero), from the second harvest on.

### `town.harvest.year.2`

> Срезали урожай этого года. Снопы стоят, как гости у порога: пора звать в житницу.

Plays: the first plot of the year is cut and gave something (`plotHarvested`, amount above zero), from the second harvest on.

### `town.harvest.year.3`

> Урожай снят. Сколько вышло, скажет Нелиму, а пахнет уже хорошо.

Plays: the first plot of the year is cut and gave something (`plotHarvested`, amount above zero), from the second harvest on.

## `year.turn.quiet`: Поворот спокойного года

- **Cue:** exists. **How often:** once a year.
- **In all:** 4, with the recorded `m01.year.turn.quiet`.

### `town.year.turn.quiet.2`

> Год закончен. Нелиму искала, какую беду завязать на память, и не нашла. Шнур вышел короткий и ровный.

Plays: the year turns, the town has residents, and in the year that ended no fire started, no house fell a tier and nobody left; not in the year of the victory.

### `town.year.turn.quiet.3`

> Год сменился. Все на своих местах: люди в домах, огонь в очагах. Нелиму считает такой год удачным.

Plays: the year turns, the town has residents, and in the year that ended no fire started, no house fell a tier and nobody left; not in the year of the victory.

### `town.year.turn.quiet.4`

> Старый год ушёл и ничего с собой не унёс: ни крыши, ни семьи. За такой не жалко и второй узел.

Plays: the year turns, the town has residents, and in the year that ended no fire started, no house fell a tier and nobody left; not in the year of the victory.

## `year.turn.trouble`: Поворот трудного года

- **Cue:** new, needs code. **How often:** once a year, in place of `year.turn.quiet`.
- **In all:** 3.

### `town.year.turn.trouble.1`

> Неровный вышел год, и шнур вышел неровный. Зато год кончился, а мы здесь.

Plays: the year turns, the town has residents, and in the year that ended a fire started, a house fell a tier or residents left.

### `town.year.turn.trouble.2`

> Трудный год позади. Где было плохо, теперь известно. С этого и начнём новый.

Plays: the year turns, the town has residents, and in the year that ended a fire started, a house fell a tier or residents left.

### `town.year.turn.trouble.3`

> Этот год просит прощения и уходит. Беды его Нелиму сосчитала, второй раз считать не станет.

Plays: the year turns, the town has residents, and in the year that ended a fire started, a house fell a tier or residents left.

## `family.leaves`: Семья ушла

- **Cue:** exists. **How often:** once a year.
- **In all:** 4, with the recorded `m01.family.leaves`.

### `town.family.leaves.2`

> Соседи попрощались и пошли искать, где сытнее. Будет еда на этой улице, будет и кому на ней жить.

Plays: residents left for want of food, or a house was abandoned for want of both water and food.

### `town.family.leaves.3`

> Семья с узлом ушла прочь по дороге. Без еды дом людей не держит. Накормим улицу, и её снова обживут.

Plays: residents left for want of food, or a house was abandoned for want of both water and food.

### `town.family.leaves.4`

> Слишком долго в одном доме ложились спать голодными, и люди ушли. Где сытно, там места не пустуют.

Plays: residents left for want of food, or a house was abandoned for want of both water and food.

## `fire.start`: Начался пожар

- **Cue:** exists. **How often:** once a year.
- **In all:** 4, with the recorded `m01.fire.start`.

### `town.fire.start.2`

> Дым над крышами, у нас пожар. Люди вышли, все целы. Теперь дело за водой и за дозорными, если они близко.

Plays: a building catches fire (`fireStarted`).

### `town.fire.start.3`

> Огонь взялся за крышу. Внутри пусто, проверили дважды. Успеют дозорные, отстоим. Не успеют, отстроим.

Plays: a building catches fire (`fireStarted`).

### `town.fire.start.4`

> Пожар. Никто не пострадал, это главное. Соседи держат вёдра наготове: огонь любит перебираться через стену.

Plays: a building catches fire (`fireStarted`).

## `fire.out`: Пожар потушили

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 3.

### `town.fire.out.1`

> Пожар потушен. Дозорный весь в саже и очень собой доволен. Постройка устояла.

Plays: a warden puts a fire out and the building stands (`fireOut`).

### `town.fire.out.2`

> Огонь залили, стены на месте. Остались мокрый пол, запах дыма и рассказ на весь вечер.

Plays: a warden puts a fire out and the building stands (`fireOut`).

### `town.fire.out.3`

> Успели. Дозорный добежал раньше, чем огонь разошёлся. Чинить почти нечего.

Plays: a warden puts a fire out and the building stands (`fireOut`).

## `building.burnt`: Постройка сгорела

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.building.burnt.1`

> Огонь догорел, на месте постройки угли. Люди целы. Место осталось, руки тоже: можно строить заново.

Plays: a building burns down and rubble is left (`buildingBurnt`).

### `town.building.burnt.2`

> Не отстояли. Никто не ранен, а стены дело наживное. Когда остынет зола, возьмёмся снова.

Plays: a building burns down and rubble is left (`buildingBurnt`).

## `ruin.rebuilt`: Пожарище отстроили

- **Cue:** exists. **How often:** now once a mission; with variants, once a year.
- **In all:** 4, with the recorded `m01.ruin.rebuilt`.

### `town.ruin.rebuilt.2`

> Где были угли, снова стоят стены. Соседи проверяют, ровно ли, и делают вид, что просто идут мимо.

Plays: rubble is rebuilt (`buildingRebuilt`).

### `town.ruin.rebuilt.3`

> Сгоревшее место снова при деле. Дверь на петлях, порог подмели, ласточки вернулись первыми.

Plays: rubble is rebuilt (`buildingRebuilt`).

### `town.ruin.rebuilt.4`

> Чёрного пятна на улице больше нет. Глина ещё сырая, трогать рано, а любоваться уже можно.

Plays: rubble is rebuilt (`buildingRebuilt`).

## `fire.risk`: Риск пожара

- **Cue:** exists. **How often:** now once a mission; with variants, once a year.
- **In all:** 4, with the recorded `m01.fire.risk`.

### `town.fire.risk.2`

> На одну улицу дозорный давно не заглядывал. Тростник там сухой, хоть сейчас в очаг. Лучше бы туда завернуть.

Plays: a building's fire risk reaches the warning mark and the town has no staffed watch post (with one, `post.short` speaks).

### `town.fire.risk.3`

> Есть у нас крыша, под которой искрам будет уютно. Пожара нет. Есть время поставить рядом дозор.

Plays: a building's fire risk reaches the warning mark and the town has no staffed watch post (with one, `post.short` speaks).

### `town.fire.risk.4`

> Сухо стало в одном дворе, даже мыши ходят осторожно. Беды ещё нет, и хорошо бы дозорный успел раньше неё.

Plays: a building's fire risk reaches the warning mark and the town has no staffed watch post (with one, `post.short` speaks).

## `post.short`: Обход дозорного не достаёт до улицы

- **Cue:** new, needs code. **How often:** once a year, in place of `fire.risk`.
- **In all:** 2.

### `town.post.short.1`

> Вышка у нас есть, но одну улицу она не бережёт: обход туда не доходит. Ещё одна поближе не помешала бы.

Plays: a building's fire risk reaches the warning mark although a staffed watch post stands: its round does not come there.

### `town.post.short.2`

> Дозорный возвращается с обхода, а один двор его так и не увидел. Сюда бы ещё один дозор, поближе.

Plays: a building's fire risk reaches the warning mark although a staffed watch post stands: its round does not come there.

## `forecast.strong`: Обещают высокую воду

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 3.

### `town.forecast.strong.1`

> Прочли метку: вода обещает прийти высокая. Ила хватит и верхним наделам, если река не передумает.

Plays: the reading of the marker announces a Generous flood (`floodForecast`); not for a Wild one, which asks for other words once low banks exist.

### `town.forecast.strong.2`

> Старики щурятся на реку и довольны: разлив ждут большой. Река слова не давала, но намекнула.

Plays: the reading of the marker announces a Generous flood (`floodForecast`); not for a Wild one, which asks for other words once low banks exist.

### `town.forecast.strong.3`

> Прогноз обещает щедрую воду. Верить можно, а корзины под урожай готовить рано.

Plays: the reading of the marker announces a Generous flood (`floodForecast`); not for a Wild one, which asks for other words once low banks exist.

## `forecast.weak`: Обещают невысокую воду

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 3.

### `town.forecast.weak.1`

> Прочли метку: вода придёт невысокая. Нижним наделам хватит, верхним как повезёт.

Plays: the reading of the marker announces a Low or Meagre flood (`floodForecast`).

### `town.forecast.weak.2`

> Река в этот раз, похоже, поленится: разлив ждут скромный. Запас зерна нам не помешает.

Plays: the reading of the marker announces a Low or Meagre flood (`floodForecast`).

### `town.forecast.weak.3`

> Воду обещают небольшую. Не наверняка, но зерно лучше поберечь: скупая река, скупой и урожай.

Plays: the reading of the marker announces a Low or Meagre flood (`floodForecast`).

## `plots.dry`: Разлив не дошёл до наделов

- **Cue:** new, needs code. **How often:** once a year, after the `flood.going` line.
- **In all:** 3.

### `town.plots.dry.1`

> Вода в этом году дотянулась не до всех наделов. Где сухо, там ила нет, и урожай выйдет тощий.

Plays: the water has gone and at least one plot was not reached at all (watch topic `flood.dryPlot`); true for one plot and for many.

### `town.plots.dry.2`

> Есть надел, который река обошла стороной. Вырастет на нём немного. Пониже земля щедрее.

Plays: the water has gone and at least one plot was not reached at all (watch topic `flood.dryPlot`); true for one plot and for many.

### `town.plots.dry.3`

> Один пахарь всё половодье ждал воду у своего надела и не дождался. Высоковато там. Ил ложится ниже.

Plays: the water has gone and at least one plot was not reached at all (watch topic `flood.dryPlot`); true for one plot and for many.

## `hunger`: Еда кончилась

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 3.

### `town.hunger.1`

> Еда кончилась. В житнице подмели пол, и набралось на одного воробья. Теперь каждый надел на счету.

Plays: stores and stalls are empty and no house has food (watch topic `storesEmpty`, its warning form).

### `town.hunger.2`

> Ужинать сегодня нечем, и по улице это слышно: тихо. Людям нужна еда раньше, чем новые дома.

Plays: stores and stalls are empty and no house has food (watch topic `storesEmpty`, its warning form).

### `town.hunger.3`

> Котлы чистые, и это плохая новость. Запасов нет ни в житнице, ни в домах. Сначала еда, потом всё прочее.

Plays: stores and stalls are empty and no house has food (watch topic `storesEmpty`, its warning form).

## `house.dry`: Дом без воды

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 3.

### `town.house.dry.1`

> В одном доме кувшины стоят пустые: вода туда не доходит. Без неё люди долго не задержатся.

Plays: a house with residents has no water and will be left or will fall a tier (watch topics `houseDry` and `houseFalling.need.water`).

### `town.house.dry.2`

> Есть двор, где по утрам смотрят не на солнце, а в пустое ведро. Вода поближе, и людей оттуда не сдвинешь.

Plays: a house with residents has no water and will be left or will fall a tier (watch topics `houseDry` and `houseFalling.need.water`).

### `town.house.dry.3`

> За водой с одного двора ходят далеко и возвращаются хмурые. Надо бы помочь, пока не собрали узел.

Plays: a house with residents has no water and will be left or will fall a tier (watch topics `houseDry` and `houseFalling.need.water`).

## `funds.low`: В казне мало колец

- **Cue:** exists. **How often:** now once a mission; with variants, once a year.
- **In all:** 4, with the recorded `m01.funds.low`; 2 of them in the other file.

### `town.funds.low.4`

> Нелиму выложила казну на стол, и стола видно больше, чем колец. На большую стройку сейчас не хватит.

Plays: the purse falls under the mission's low mark (watch topic `fundsLow`).

## `debt.start`: Город строит в долг

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.debt.start.1`

> Казна пуста, дальше строим в долг. Совет это позволяет, но край у долга есть. Начнём с самого нужного.

Plays: the purse goes below zero (watch topic `fundsDebt`).

### `town.debt.start.2`

> Кольца кончились, начался долг. Нелиму завела для него отдельный шнур и просит шнур не удлинять.

Plays: the purse goes below zero (watch topic `fundsDebt`).

## `gift.rescue`: Совет прислал помощь

- **Cue:** new, needs code. **How often:** once a mission; then the `debt.start` line of that moment is dropped.
- **In all:** 2.

### `town.gift.rescue.1`

> Совет узнал про пустую казну и прислал кольца. Такое он делает один раз, второй связки не будет.

Plays: the Council's one rescue gift of a mission arrives (`councilGift`, reason rescue).

### `town.gift.rescue.2`

> Пришла помощь от Совета, полная связка колец. Дарят так однажды, поэтому тратить будем с умом.

Plays: the Council's one rescue gift of a mission arrives (`councilGift`, reason rescue).

## `fire.none.long`: Давно нет пожаров

- **Cue:** new, needs code. **How often:** once in every such stretch.
- **In all:** 3.

### `town.fire.none.long.1`

> Давно у нас ничего не горело, кроме очагов. Вёдра стоят сухие, и пусть себе стоят.

Plays: two full years (a tunable) have passed without a fire in a town with residents; said some days after the turn of the year, so as not to meet its line.

### `town.fire.none.long.2`

> Нелиму перебрала на шнуре последние годы и пожара не нашла. Говорит, проверит ещё раз, для удовольствия.

Plays: two full years (a tunable) have passed without a fire in a town with residents; said some days after the turn of the year, so as not to meet its line.

### `town.fire.none.long.3`

> Дымом у нас пахнет только от ужина. Так уже давно, и никто не жалуется.

Plays: two full years (a tunable) have passed without a fire in a town with residents; said some days after the turn of the year, so as not to meet its line.

## `forecast.fair`: Обещают обычную воду

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.forecast.fair.1`

> Прочли метку: вода придёт обычная, добрая. Праздновать рано, тревожиться не о чем.

Plays: the reading of the marker announces a Fair flood (`floodForecast`).

### `town.forecast.fair.2`

> Разлив ждут такой, какой и должен быть. Нелиму завязала узел не раздумывая.

Plays: the reading of the marker announces a Fair flood (`floodForecast`).

## `hands.short`: Некому работать

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.hands.short.1`

> Одна постройка стоит пустая: работать в ней некому. Придут люди, найдутся и руки.

Plays: a building stands without workers while no hands are free (watch topic `noWorkers`).

### `town.hands.short.2`

> Дел у нас больше, чем рук. Где-то дверь открыта, а за работу взяться некому. Новые семьи выручили бы.

Plays: a building stands without workers while no hands are free (watch topic `noWorkers`).

## `town.idle`: Город стоит без дела

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 3.

### `town.idle.1`

> У нас давно ничего не строят. Плотники точат топоры по второму разу и поглядывают на пустые места.

Plays: a town with residents and an unwon mission in which nothing was placed for a long time (a tunable, about a year) and no warning stands.

### `town.idle.2`

> Спокойно у нас. Так спокойно, что слышно, как сохнет глина. Можно сидеть и дальше, а можно что-нибудь начать.

Plays: a town with residents and an unwon mission in which nothing was placed for a long time (a tunable, about a year) and no warning stands.

### `town.idle.3`

> Новостей сегодня нет, и вчера не было. Река течёт, люди живут, руки чешутся.

Plays: a town with residents and an unwon mission in which nothing was placed for a long time (a tunable, about a year) and no warning stands.

## `house.rises`: Дом стал лучше

- **Cue:** exists. **How often:** now once a mission; with variants, once a year.
- **In all:** 3, with the recorded `m01.house.rises`.

### `town.house.rises.2`

> Один дом у нас похорошел. Хозяева вышли на порог и ждут, кто первый заметит.

Plays: a house rises a tier (`houseTierChanged` upwards); true for every tier.

### `town.house.rises.3`

> На одной улице месили глину, и дом там теперь лучше прежнего. Воду и еду туда носили не зря.

Plays: a house rises a tier (`houseTierChanged` upwards); true for every tier.

## `stall.built`: Поставили съестную лавку

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.stall.built.1`

> Поставили лавку. Теперь дело за едой и за людьми: пустая лавка только тень даёт.

Plays: a food stall is placed (`buildingAdded`), any but the first in mission 1; true before it has goods or workers.

### `town.stall.built.2`

> На улице новая лавка. Прилавок чистый, навес ровный, осталось привезти, чем кормить.

Plays: a food stall is placed (`buildingAdded`), any but the first in mission 1; true before it has goods or workers.

## `post.built`: Поставили дозорную вышку

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.post.built.1`

> Поставили дозорную вышку. Где дозорный проходит, там огню скучно. Главное, чтобы дорога вела к домам.

Plays: a watch post is placed (`buildingAdded`), any but the first in mission 1.

### `town.post.built.2`

> С новой вышки видно далеко, а дозорный ходит близко. Беречь он будет те улицы, до которых дойдёт.

Plays: a watch post is placed (`buildingAdded`), any but the first in mission 1.

## `goal.lost`: Просьба Совета снова не выполнена

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.goal.lost.1`

> Одна просьба Совета снова не выполнена. Было сделано, да не удержалось. Дело поправимое.

Plays: in a later mission a goal was met and no longer holds (`goalChanged`, not met); mission 1 has its own lines.

### `town.goal.lost.2`

> Нелиму ослабила один узел: то, что сходилось, больше не сходится. Сойдётся опять, затянет обратно.

Plays: in a later mission a goal was met and no longer holds (`goalChanged`, not met); mission 1 has its own lines.

## `goal.again`: Просьба Совета снова выполнена

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `town.goal.again.1`

> Счёт опять сошёлся. Нелиму завязала узел заново и на этот раз затянула как следует.

Plays: a goal that was lost holds again (`goalChanged`, met, after a loss) and the mission is not won in that moment.

### `town.goal.again.2`

> Что убыло, то вернулось: просьба Совета снова выполнена. Нелиму считала дважды.

Plays: a goal that was lost holds again (`goalChanged`, met, after a loss) and the mission is not won in that moment.

## Checked before hand-over

- **Rules.** Each line was read against `cues.ts`, the town watch, `mission.json`, `flood.json`, `risk.json` and
  `economy.json` as of 2026-12-24. A line that is true only under a condition has it in its "Plays".
- **Form.** No digits, no brackets. An event line is estimated at 3 to 9 seconds and a letter at 20 to
  40, at the pace of the 23 recordings (about 80 ms a character). An estimate, not a measurement.
- **Originality checklist** (`docs/originality-checklist.md`), applied to this batch by the AI coding
  assistant that wrote it, so not an independent review. (1) Written in this repository for this game; no
  other work's text was consulted. (2) No origin record yet: these are documents; a record is owed for
  each sound file when it ships. (3) No generating tool for sound or images was used and no game, studio
  or person is named. (4) No new name. (5) No new rule number; thresholds the cues need are named as
  tunables. (6) No interface. (7) Read against `story-bible.md` section 4. (8) Not in the text catalogues yet:
  that is a later change. (9) Several wordings for one event is a common convention; the images come from
  this valley's own setting: silt, cords, the herald and the chronicler's count.
