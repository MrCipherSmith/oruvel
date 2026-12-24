# Mission 1, more lines: Naveth, "First Furrow" (Навеф, «Первая борозда»)

Status: texts for the owner's approval, not recorded yet. Date: 2026-12-24. 13 event lines and 10 letters
that belong to mission 1 only. The 23 recorded lines are in `m01-first-furrow-script.md` and stay as they are. The
variants for floods, fire, families, harvest and the turn of the year name nothing of mission 1 and
are in `town-lines-script.md`; they play in mission 1 too.

One voice says everything: one synthesised voice, used with permission, speaking as the herald
Tulven (D_voice_single). How to read each line: `assets/src/voice/ru/m01-more-reading-guide-ru.md`; the same
lines as data: `m01-more-lines.json` beside it. A line id never changes once the line is approved.

"Cue" says whether the game knows the moment today (`apps/game/src/voice/cues.ts`) or needs code for it.
"In all" counts the recorded line with its new variants. One of them is chosen at random when the
moment comes, among those that have a recording.

## `funds.low`: В казне мало колец

- **Cue:** exists. **How often:** now once a mission; with variants, once a year.
- **In all:** 4, with the recorded `m01.funds.low`; 1 of them in the other file.

### `m01.funds.low.2`

> Казна у нас как кувшин: Совет налил, мы черпаем. Налогов в Навефе не собирают, а дно уже видно.

Plays: the purse falls under the mission's low mark (watch topic `fundsLow`).

### `m01.funds.low.3`

> Кольца в казне тают. Сами они здесь не заводятся: это запас от Совета. Тратить лучше на воду и на еду.

Plays: the purse falls under the mission's low mark (watch topic `fundsLow`).

## `allowance`: Годовое содержание от Совета

- **Cue:** new, needs code. **How often:** once a year; the line of the turning year goes first.
- **In all:** 3.

### `m01.allowance.1`

> Совет про нас помнит: пришли кольца на стройку. Немного, зато в срок. Нелиму уже пересчитала.

Plays: the Council's yearly allowance arrives in mission 1 (`councilGift`, reason allowance).

### `m01.allowance.2`

> Пришло годовое содержание от Совета. Налогов в Навефе не берут, так что других доходов у нас нет.

Plays: the Council's yearly allowance arrives in mission 1 (`councilGift`, reason allowance).

### `m01.allowance.3`

> От Совета пришла годовая связка колец. На пару хороших дел хватит, если не браться за все сразу.

Plays: the Council's yearly allowance arrives in mission 1 (`councilGift`, reason allowance).

## `grain.council`: Зерно от Совета

- **Cue:** new, needs code. **How often:** once a mission.
- **In all:** 2.

### `m01.grain.council.1`

> Совет прислал зерно в первую нашу житницу. Немного и один раз, на первое время. Дальше кормит река.

Plays: the Council's grain reaches the town's first granary (`councilGrain`).

### `m01.grain.council.2`

> В житнице зерно, и оно не наше: Совет поделился, чтобы людям было что варить. Второй раз не пришлёт.

Plays: the Council's grain reaches the town's first granary (`councilGrain`).

## `goal.population.lost`: Жителей снова меньше, чем просил Совет

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `m01.goal.population.lost.1`

> Жителей в Навефе опять меньше, чем просил Совет. Узел Нелиму развязывать не стала, только ослабила.

Plays: the population goal of mission 1 was met and no longer holds (`goalChanged`, not met).

### `m01.goal.population.lost.2`

> Кто-то ушёл, и счёт снова не сходится: людей меньше, чем надо. Сойдётся, когда дома заполнятся.

Plays: the population goal of mission 1 was met and no longer holds (`goalChanged`, not met).

## `goal.barley.lost`: Ячменя снова меньше, чем просил Совет

- **Cue:** new, needs code. **How often:** once a year.
- **In all:** 2.

### `m01.goal.barley.lost.1`

> Запас ячменя опять меньше, чем просил Совет. Правило простое: что лежит в житнице, то и в счёт.

Plays: the barley goal of mission 1 was met and no longer holds (`goalChanged`, not met); true whether the grain was eaten, moved or burnt.

### `m01.goal.barley.lost.2`

> Ячменный узел пришлось развязать: зерна в житнице убавилось. Наберётся снова, завяжем покрепче.

Plays: the barley goal of mission 1 was met and no longer holds (`goalChanged`, not met); true whether the grain was eaten, moved or burnt.

## `victory`: Письмо о победе

- **Cue:** exists. **How often:** once a mission; one of the recorded letter and these two is chosen.
- **In all:** 3, with the recorded `m01.victory`.

### `m01.victory.2`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Шнур из Навефа пришёл, узлы сошлись. Люди есть, зерно есть, спорить Совету не о чем, и он разошёлся раньше обычного.
>
> Венец пока ваш. Следующей вас ждёт Излучина Соку, там глина и своё дело. А захотите остаться, оставайтесь.
>
> Комары, надеюсь, вас запомнили.

Plays: both goals hold and the victory card appears (`missionWon`).

### `m01.victory.3`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Люди в Навефе живут, ячмень в житнице лежит. Совет просил именно этого, и просьба выполнена.
>
> Вас ждут в Излучине Соку, но никто не торопит: хороший управитель сначала доест ужин. Венец пока носите, он вам ещё нужен.
>
> Передайте Нелиму, что узлы у неё ровные. Только не говорите, что это от меня.

Plays: both goals hold and the victory card appears (`missionWon`).

## `letter.year.first`: Письмо после первого года

- **Cue:** new, needs code. **How often:** once a mission.
- **In all:** 2.

### `m01.letter.year.first.1`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Первый год позади. Совет не спрашивает, каким он был: первый год редко бывает красивым.
>
> Вместе с письмом идут кольца. Налогов с Навефа мы не берём, так что это и есть ваш доход. Немного, зато каждый год.
>
> Скоро придёт вода. Она приходит вовремя, в отличие от моих писем.

Plays: the first turn of the year in mission 1, while the mission is not won; the yearly allowance comes in the same moment and the first flood is still ahead.

### `m01.letter.year.first.2`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Год повернулся, и Совет шлёт вам годовое содержание: немного колец на стройку. Жалованье работникам по-прежнему платим мы.
>
> Впереди ваше первое половодье. Дома на высоком месте останутся сухими, а наделы у воды скажут реке спасибо.
>
> В детстве я ждала разлива сильнее, чем праздников. Праздники бывали короче.

Plays: the first turn of the year in mission 1, while the mission is not won; the yearly allowance comes in the same moment and the first flood is still ahead.

## `letter.hundred`: Письмо о первой сотне жителей

- **Cue:** new, needs code. **How often:** once a mission.
- **In all:** 2.

### `m01.letter.hundred.1`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Нелиму прислала счёт: в Навефе уже сто жителей. Сто человек, это сто завтраков каждое утро, и река их готовить не станет.
>
> Пусть вода, лавка и дозор поспевают за новыми улицами. Остальное люди сделают сами.
>
> Когда я росла в тех местах, до соседей надо было кричать. Теперь, думаю, хватит и шёпота.

Plays: the population of mission 1 first reaches one hundred, while the mission is not won.

### `m01.letter.hundred.2`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Совет получил шнур, на котором сто узлов: по одному на каждого жителя Навефа. Обычно так не делают. Нелиму сделала.
>
> Молодым семьям в старых городах уже рассказали, что у вас есть где жить. Держите для них свободные участки и полные кувшины.
>
> Развязывать этот шнур я не стану. Повешу у окна.

Plays: the population of mission 1 first reaches one hundred, while the mission is not won.

## `stall.first`: Первая лавка Навефа

- **Cue:** new, needs code. **How often:** once a mission.
- **In all:** 1.

### `m01.stall.first`

> Первая лавка в Навефе стоит. Завезут зерно, и лавочник пойдёт с ним по домам. Соседи уже гремят мисками.

Plays: the first food stall of mission 1 is placed (`buildingAdded`).

## `post.first`: Первая дозорная вышка Навефа

- **Cue:** new, needs code. **How often:** once a mission.
- **In all:** 1.

### `m01.post.first`

> Первая дозорная вышка готова. Дозорный будет ходить по улицам, а сухому тростнику придётся вести себя смирно.

Plays: the first watch post of mission 1 is placed (`buildingAdded`).

## `letter.granary`: Письмо о полной житнице

- **Cue:** new, needs code. **How often:** once a mission.
- **In all:** 2.

### `m01.letter.granary.1`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Из Навефа сообщают, что зерна в житнице много. Совет попросил пересчитать. Пересчитали: много.
>
> Зерно любит сухую крышу и дозорного поблизости. А если места не хватит, урожай полежит на наделе, пока не построят ещё одну житницу.
>
> Запах полной житницы я помню до сих пор. Немного завидую.

Plays: in mission 1 a granary is first filled to a tunable share of its room, while the mission is not won (the words say «зерна много», not «полна», because six hundred units are hardly reached).

### `m01.letter.granary.2`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Запас в житнице растёт, и Совет это заметил. Пока зерно лежит, половодье вам не помеха: вода постоит и уйдёт, а ужин останется.
>
> Только помните: чем больше в Навефе жителей, тем быстрее пустеют мешки. Новые наделы размечайте раньше, чем новые улицы.
>
> Совет за зерно не хвалит. Я хвалю, но тихо.

Plays: in mission 1 a granary is first filled to a tunable share of its room, while the mission is not won (the words say «зерна много», not «полна», because six hundred units are hardly reached).

## `letter.debt`: Письмо о большом долге

- **Cue:** new, needs code. **How often:** once a mission.
- **In all:** 2.

### `m01.letter.debt.1`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Кольца у Навефа кончились, и долг уже глубокий. Совет это знает и венца обратно не просит.
>
> Но у долга есть край, дальше которого строить нельзя. Лучше до него не доходить. Кольца мы шлём раз в год, а вода и зерно работают каждый день. Начните с них.
>
> Я тоже однажды просчиталась, на один узел. Помню его до сих пор.

Plays: in mission 1 the debt passes a tunable depth (about half of the limit), while the mission is not won; the rescue gift has come before.

### `m01.letter.debt.2`

> Управителю Навефа от Совета Берегов. Вяжет Тавела.
>
> Долг Навефа вырос, и Совет просил сказать об этом мягко. Говорю мягко: он большой.
>
> Строить в долг можно, пока не дойдёте до края. Жалованье работникам по-прежнему платим мы, к повороту года пришлём ещё колец. А ячмень растёт и без них.
>
> После этого письма я пересчитала и свои.

Plays: in mission 1 the debt passes a tunable depth (about half of the limit), while the mission is not won; the rescue gift has come before.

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
