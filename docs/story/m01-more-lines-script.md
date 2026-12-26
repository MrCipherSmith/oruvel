# Mission 1, more lines: Naveth, "First Furrow" (Навеф, «Первая борозда»)

Status: recorded and in the game (D_voice_variants); nobody has listened to them in the game yet. Date: 2026-12-24. 13 event lines and 10 letters
that belong to mission 1 only; the texts of the Council's yearly question near the end are written and not recorded. The 23 recorded lines are in `m01-first-furrow-script.md` and stay as they are. The
variants for floods, fire, families, harvest and the turn of the year name nothing of mission 1 and
are in `town-lines-script.md`; they play in mission 1 too.

One voice says everything: one synthesised voice, used with permission, speaking as the herald
Tulven (D_voice_single). How to read each line: `assets/src/voice/ru/m01-more-reading-guide-ru.md`; the same
lines as data: `m01-more-lines.json` beside it. A line id never changes once the line is approved.

"Cue" says whether the game knows the moment: all of them do since D_voice_variants (`apps/game/src/voice/cues.ts`, `moments.ts`).
"In all" counts the recorded line with its new variants. One of them is chosen at random when the
moment comes, among those that have a recording.

## `funds.low`: В казне мало колец

- **Cue:** exists. **How often:** once a year (once a mission before there were variants).
- **In all:** 4, with the recorded `m01.funds.low`; 1 of them in the other file.

### `m01.funds.low.2`

> Казна у нас как кувшин: Совет налил, мы черпаем. Налогов в Навефе не собирают, а дно уже видно.

Plays: the purse falls under the mission's low mark (watch topic `fundsLow`).

### `m01.funds.low.3`

> Кольца в казне тают. Сами они здесь не заводятся: это запас от Совета. Тратить лучше на воду и на еду.

Plays: the purse falls under the mission's low mark (watch topic `fundsLow`).

## `allowance`: Годовое содержание от Совета

- **Cue:** exists. **How often:** once a year; the line of the turning year goes first.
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

- **Cue:** exists. **How often:** once a mission.
- **In all:** 2.

### `m01.grain.council.1`

> Совет прислал зерно в первую нашу житницу. Немного и один раз, на первое время. Дальше кормит река.

Plays: the Council's grain reaches the town's first granary (`councilGrain`).

### `m01.grain.council.2`

> В житнице зерно, и оно не наше: Совет поделился, чтобы людям было что варить. Второй раз не пришлёт.

Plays: the Council's grain reaches the town's first granary (`councilGrain`).

## `goal.population.lost`: Жителей снова меньше, чем просил Совет

- **Cue:** exists. **How often:** once a year.
- **In all:** 2.

### `m01.goal.population.lost.1`

> Жителей в Навефе опять меньше, чем просил Совет. Узел Нелиму развязывать не стала, только ослабила.

Plays: the population goal of mission 1 was met and no longer holds (`goalChanged`, not met).

### `m01.goal.population.lost.2`

> Кто-то ушёл, и счёт снова не сходится: людей меньше, чем надо. Сойдётся, когда дома заполнятся.

Plays: the population goal of mission 1 was met and no longer holds (`goalChanged`, not met).

## `goal.barley.lost`: Ячменя снова меньше, чем просил Совет

- **Cue:** exists. **How often:** once a year.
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

- **Cue:** exists. **How often:** once a mission.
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

- **Cue:** exists. **How often:** once a mission.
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

- **Cue:** exists. **How often:** once a mission.
- **In all:** 1.

### `m01.stall.first`

> Первая лавка в Навефе стоит. Завезут зерно, и лавочник пойдёт с ним по домам. Соседи уже гремят мисками.

Plays: the first food stall of mission 1 is placed (`buildingAdded`).

## `post.first`: Первая дозорная вышка Навефа

- **Cue:** exists. **How often:** once a mission.
- **In all:** 1.

### `m01.post.first`

> Первая дозорная вышка готова. Дозорный будет ходить по улицам, а сухому тростнику придётся вести себя смирно.

Plays: the first watch post of mission 1 is placed (`buildingAdded`).

## `letter.granary`: Письмо о полной житнице

- **Cue:** exists. **How often:** once a mission.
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

- **Cue:** exists. **How often:** once a mission.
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

## Written, not recorded: the Council's question of the year

Status: written and shown in the game (D_council_question), never spoken. There is no recording of them and none
is asked for yet; the game is silent where they appear. They have no line id of the voice: the headings below are the text
keys in the catalogues, and a recording would need a cue in `cues.ts` first. A month stands here as the game fills it in.
What became of a question is told by the Herald's card with the town's own figures (`herald.question.met.*`,
`herald.question.missed.*`); figures are not spoken in this game, so a spoken version would need wordings of its own.

- **Cue:** new; the moment is the event `councilQuestionAsked`. **How often:** once a year, from the second year on.
- **In all:** 5 letters and 2 lines.

### `question.body.stock`

> Управителю от Совета Берегов. Вяжет Тавела.
>
> Ниже по реке прошлая жатва вышла тонкой. Совет просит придержать зерно до самого половодья, чтобы в долине была хоть одна житница, в которую можно заглянуть.
>
> Только не за счёт мисок: еда должна быть и по домам. Запас, собранный с чужого стола, я считать не стану.

Plays: the letter that asks for barley in the stores until the last day of the year.

### `question.body.fed`

> Управителю от Совета Берегов. Вяжет Тавела.
>
> Перед жатвой хлеба всегда меньше всего, а едоков к этому времени прибавляется. Совет просит, чтобы к концу месяца Стебель еда была почти в каждом доме.
>
> Иногда для этого довольно не спешить с новыми участками. Молодые семьи месяц подождут, а ужин ждать не умеет.

Plays: the letter that asks for food at home in almost every house before the harvest; only while the mission is played.

### `question.body.watered`

> Управителю от Совета Берегов. Вяжет Тавела.
>
> Совету передали, что за водой у вас ходят далеко, а кое-кто и не доходит. Просьба простая: вода у каждого дома, в котором живут.
>
> Копать колодец долго один раз. Носить воду издалека долго каждый день, я пробовала.

Plays: the letter that asks for water at every lived-in house; only when somebody has none.

### `question.body.growth`

> Управителю от Совета Берегов. Вяжет Тавела.
>
> В старых городах опять тесно, и молодые семьи спрашивают, где есть место. Совет просит принять их у вас: дать участок, воду и ужин.
>
> Считать буду людей, а не колышки. Колышки я тоже люблю, но они не едят.

Plays: the letter that asks for more residents; only after the victory, when the player stays to govern.

### `question.body.calm`

> Управителю от Совета Берегов. Вяжет Тавела.
>
> Про огонь у вас Совет уже слышал. Просьба короткая: до конца месяца Пыльник ни одного пожара.
>
> Дозорного в тихий год никто не замечает. По этому я и узнаю хорошего дозорного.

Plays: the letter that asks for no fire until the end of the year; only when something burnt in the last half year.

### `herald.question.asked`

> От Совета пришла просьба. Браться или нет, решаете вы.

Plays: on the day the letter comes, in the Herald's card.

### `herald.question.late`

> Просьба Совета осталась без ответа, и её сняли. Ничего страшного: на будущий год придёт новая.

Plays: the last day of answering is over and nobody has answered.

## Written, not recorded: the visiting caravan

Status: written and shown in the game (D_visiting_caravan), never spoken; none is asked for yet. They are cards and
log lines of the Herald, without a cue in `cues.ts`. The lines with figures would need wordings of their own to be spoken.

| Text key | Russian | When |
|---|---|---|
| `herald.caravan.here` | У житницы стоит караван из Имрельской впадины. | the caravan has reached the granary (`visitorsArrived`); at most twice a year |
| `herald.caravan.traded.*`, `herald.caravan.got.*` | with figures | after a deal |
| `herald.caravan.left` | Караван ушёл. Обещали вернуться. | it leaves on its last day |
| `herald.caravan.left.noStore` | Караван ушёл: в городе не осталось житницы, у которой можно торговать. | its granary is gone and there is no other |
| `herald.caravan.left.noWay` | Караван дошёл до долины, но не нашёл дороги к житнице. | no way leads to a granary |

## Written, not recorded: the caravan from Naveth in mission 2

Status: written and shown in the game (D_naveth_caravan), never spoken; none is asked for yet. Cards and log lines of the Herald,
without a cue in `cues.ts`. They are written for the eye: the lines with figures would need wordings of their own to be spoken.

| Text key | Russian | When |
|---|---|---|
| `herald.caravan.here.naveth` | У житницы стоит караван из Навефа. | the caravan has reached the granary (`visitorsArrived`); at most twice a year |
| `herald.caravan.here.naveth.advice.gift` | {line from home} Первый мешок без колец. Велели не спорить. Ячменя в нём {gift}, он уже в житницах. Простоят {days}. | the visit on which the gift was handed over |
| `herald.caravan.here.naveth.advice.need` | {line from home} До жатвы хлеба не хватит, а их ячмень дешёвый. Простоят {days}. | any other visit, food is short of the harvest |
| `herald.caravan.here.naveth.advice.enough` | {line from home} До жатвы хлеба хватит, можно просто поздороваться. Простоят {days}. | any other visit, food lasts |
| `herald.caravan.home.regards` | Навеф кланяется. Ячмень ваш, пыль дорожная. | a line from home; one a visit, none again before all were told |
| `herald.caravan.home.mosquitoes` | В Навефе вас помнят. Комары тоже. | the same |
| `herald.caravan.home.granary` | Житница стоит там, где вы её поставили. Спорили, не передвинуть ли. Поленились. | the same |
| `herald.caravan.home.barley` | Спрашивают, не прислать ли ещё ячменя. У Навефа на всё один ответ, зато сытный. | the same |
| `herald.caravan.home.baskets` | Ваши корзины хвалят. В одной уже спит кошка. | the same, after an order with baskets was sent |
| `herald.caravan.home.residents` | with a figure | the same, when the note of the finished Naveth knows its residents |
| `herald.caravan.home.year` | with a figure | the same, when there is a note |
| `herald.caravan.traded.stored`, `herald.caravan.got.stored` | with figures | after a purchase of barley |
| `herald.caravan.left.naveth` | Караван ушёл домой, в Навеф. Обещали вернуться. | it leaves on its last day |
| `herald.caravan.here.naveth.advice.*.wares`, `herald.caravan.wares.spare`, `herald.caravan.wares.debt` | with figures | the same card when they would buy baskets or pottery (D_naveth_buys_wares) |
| `herald.caravan.grain.*`, `herald.caravan.both.*` | with figures | the same card when they would buy barley, alone or beside the ware (D_fair_caravan_prices) |
| `herald.caravan.buys` | Караван из Навефа теперь покупает корзины, посуду и лишний ячмень. | once, in a town founded before it bought anything (`visitorsBuy`) |
| `herald.caravan.buys.advice`, `herald.caravan.buys.advice.here` | with figures | the same card |
| `herald.caravan.buys.again` | Караван из Навефа теперь платит больше и берёт лишний ячмень. | once, in a town founded on other prices (D_fair_caravan_prices) |
| `herald.caravan.buys.again.advice`, `herald.caravan.buys.again.advice.here` | with figures | the same card |
| `herald.caravan.got.debt` | with a figure | after a sale, the purse still owes |
| `herald.caravan.got.clear` | Казна вышла из долга. | after a sale that ended the debt |

## Written, not recorded: the caravan from Soku Bend in a won Naveth

Status: written and shown in the game (D_soku_bend_caravan), never spoken; none is asked for yet. Cards and log lines of the Herald,
without a cue in `cues.ts`.

| Text key | Russian | When |
|---|---|---|
| `herald.caravan.road.soku` | Дорога с Излучины Соку теперь ведёт и в Навеф. | the caller is admitted (`visitorsAdmitted`); once in a town's life |
| `herald.caravan.road.soku.advice` | Их возчики скоро будут: посуды у них с запасом, а ячменя вечно не хватает. Потом ждите их в месяц {month}, а караван из Имрельской впадины в месяц {other}. Стоять у ворот не нужно. | the same card |
| `herald.caravan.here.soku` | У житницы стоит караван с Излучины Соку. | the caravan has reached the granary (`visitorsArrived`); once a year |
| `herald.caravan.here.soku.advice.spare` | {line from there} Лишний ячмень они купят, а посуду привезли с собой. Простоят {days}. | the same card, there is barley beyond the harvest |
| `herald.caravan.here.soku.advice.none` | {line from there} Лишнего ячменя сейчас нет, можно просто поздороваться. Простоят {days}. | the same card, there is none |
| `herald.caravan.home.soku.regards` | Излучина Соку кланяется. Посуда доехала целой, возчик почти. | a line from there; one a visit, none again before all were told |
| `herald.caravan.home.soku.clay` | На Излучине Соку вас вспоминают всякий раз, когда кто-нибудь вязнет в глине. | the same |
| `herald.caravan.home.soku.reeds` | Тростник там отрос на том же месте, где его резали. Говорят, он и не заметил. | the same |
| `herald.caravan.home.soku.count` | Горшки по дороге считали трижды. Вышло три разных числа, взяли среднее. | the same |
| `herald.caravan.home.soku.began` | Спрашивают, правда ли, что всё началось отсюда. Спорить мы не стали. | the same |
| `herald.caravan.home.soku.residents` | with a figure | the same, when the note of the finished Soku Bend knows its residents |
| `herald.caravan.home.soku.year` | with a figure | the same, when there is a note |
| `herald.caravan.got.treat.soku` | with the figures of the deal before it | after a purchase of pottery |
| `herald.caravan.left.soku` | Караван ушёл домой, на Излучину Соку. Обещали вернуться. | it leaves on its last day |

## Written, not recorded: the guests from far lands

Status: written and shown in the game (D_far_guests), never spoken; none is asked for yet. Cards and log lines of the Herald, without a
cue in `cues.ts`. Which of the numbered lines is told follows the count of visits of that people, so a second visit does not repeat the first.

| Text key | Russian | When |
|---|---|---|
| `herald.guests.ilmeshta.1` | Ильмешта просят не гасить огонь: они только проснулись. У нас как раз собирались спать. | the Ilmeshta have arrived, visit 1 and every third one after it |
| `herald.guests.ilmeshta.2` | Ильмешта пришли ночью и никого не разбудили. Утром все уверяли, что слышали. | the Ilmeshta have arrived, visit 2 and every third one after it |
| `herald.guests.ilmeshta.3` | У житницы отдыхают ильмешта. Город ходит на цыпочках и роняет горшки. | the Ilmeshta have arrived, visit 3 and every third one after it |
| `herald.guests.dorruvan.1` | Дорруваны осмотрели наш ячмень и попросили горсть. Говорят, у них такого ещё нет. У нас другого и не бывает. | the Dorruvan have arrived, visit 1 and every third one after it |
| `herald.guests.dorruvan.2` | У житницы стоит тележка дорруванов. Колёса у неё чище наших улиц. | the Dorruvan have arrived, visit 2 and every third one after it |
| `herald.guests.dorruvan.3` | Дорруваны спросили, что у нас растёт. Мы сказали, что ячмень. Они подождали, не скажем ли мы ещё что-нибудь. | the Dorruvan have arrived, visit 3 and every third one after it |
| `herald.guests.berrolum.1` | Берролумы попробовали воду из колодца и помолчали. Потом попросили ещё. Кажется, это похвала. | the Berrolum have arrived, visit 1 and every third one after it |
| `herald.guests.berrolum.2` | Берролумы попросили воды. Мы вынесли самый красивый кувшин. Воду в него налили со второго раза. | the Berrolum have arrived, visit 2 and every third one after it |
| `herald.guests.berrolum.3` | У житницы стоят берролумы с козами. Козы нашли наш колодец сразу. Мы в своё время искали дольше. | the Berrolum have arrived, visit 3 and every third one after it |
| `herald.guests.advice` | with a figure | under every card of an arrival |
| `herald.guests.left.ilmeshta.1` | Ильмешта ушли, когда стемнело. У житницы стало чище, чем было до них. | the Ilmeshta leave on their last day, visit 1 and every second one after it |
| `herald.guests.left.ilmeshta.2` | Ильмешта ушли ночью. Их огни было видно до самого перевала, и никто не признался, что смотрел. | the Ilmeshta leave on their last day, visit 2 and every second one after it |
| `herald.guests.left.dorruvan.1` | Дорруваны ушли дальше. У житницы осталось одно семечко, и к нему уже приставили сторожа. | the Dorruvan leave on their last day, visit 1 and every second one after it |
| `herald.guests.left.dorruvan.2` | Дорруваны ушли дальше. Тележку помогали выкатить семеро. Потом оказалось, что она лёгкая. | the Dorruvan leave on their last day, visit 2 and every second one after it |
| `herald.guests.left.berrolum.1` | Берролумы ушли вверх по реке. Кувшин вернули полным. | the Berrolum leave on their last day, visit 1 and every second one after it |
| `herald.guests.left.berrolum.2` | Берролумы ушли к своим родникам. Козы ещё раз зашли к колодцу попрощаться. | the Berrolum leave on their last day, visit 2 and every second one after it |
| `herald.guests.left.noStore` | Гости ушли: в городе не осталось житницы, у которой можно постоять. | they came to the valley and the last granary was cleared while they were here |
| `herald.guests.left.noStore.advice` | Гостям нужна житница у дороги. Кто-нибудь придёт ещё. | they came to the valley and the last granary was cleared while they were here |
| `herald.guests.left.noWay` | Гости издалека дошли до долины, но не нашли дороги к житнице. | they came to the valley and found no road to a granary |
| `herald.guests.left.noWay.advice` | Им нужна житница у дороги, до которой можно дойти от края долины. На будущий год они попробуют снова. | they came to the valley and found no road to a granary |
| `guest.ilmeshta.first.after.1` | Фонарь висит над вышкой. Дозорный теперь замечает угли раньше, чем угли замечают его. | after the first choice of the Ilmeshta, visit 1 and every second one after it; also in their window |
| `guest.ilmeshta.first.after.2` | Фонарь горит ровно, чего о дозорном сказать нельзя. Зато теперь хорошо видно обоих. | after the first choice of the Ilmeshta, visit 2 and every second one after it; also in their window |
| `guest.ilmeshta.second.after.1` | У дверей горят фонари, и по вечерам всем вдруг понадобилось пройтись. Спать город теперь ложится поздно, но довольный. | after the second choice of the Ilmeshta, visit 1 and every second one after it; also in their window |
| `guest.ilmeshta.second.after.2` | Теперь у каждой двери свой свет. Соседи ходят друг к другу в гости и больше не говорят, что было темно. | after the second choice of the Ilmeshta, visit 2 and every second one after it; also in their window |
| `guest.dorruvan.first.after.1` | Саженец посадили и полили. Потом его полили ещё трое, не сговариваясь. Дорруваны посоветовали остановиться. | after the first choice of the Dorruvan, visit 1 and every second one after it; also in their window |
| `guest.dorruvan.first.after.2` | Деревце стоит, и под ним уже назначили встречу. Тени пока хватает на одного. | after the first choice of the Dorruvan, visit 2 and every second one after it; also in their window |
| `guest.dorruvan.second.after.1` | Ячмень разошёлся по кармашкам на их плащах, и всё поместилось. Мы посмотрели на свои карманы и промолчали. Кольца в казне. | after the second choice of the Dorruvan, visit 1 and every second one after it; also in their window |
| `guest.dorruvan.second.after.2` | Кольца в казне, ячмень в тележке. Дорруваны обещали посеять его в хорошую землю. Нашу они тоже похвалили, но короче. | after the second choice of the Dorruvan, visit 2 and every second one after it; also in their window |
| `guest.berrolum.first.after.1` | Совет оказался коротким: не давать воде стоять в бороздах. Мы и сами это знали. Теперь ещё и делаем. | after the first choice of the Berrolum, visit 1 and every second one after it; also in their window |
| `guest.berrolum.first.after.2` | Берролумы прошли по полям и в трёх местах ткнули посохом. Там и правда стояла вода. В четвёртом стояли мы и записывали. | after the first choice of the Berrolum, visit 2 and every second one after it; also in their window |
| `guest.berrolum.second.after.1` | Рассказ был о реке, которая начиналась с ручья. Теперь его пересказывают в каждом доме, и река в нём с каждым днём шире. | after the second choice of the Berrolum, visit 1 and every second one after it; also in their window |
| `guest.berrolum.second.after.2` | Рассказ прервался на самом интересном месте: козы захотели пить. Город до сих пор спорит, чем там кончилось. | after the second choice of the Berrolum, visit 2 and every second one after it; also in their window |

The sentences of their windows (`guest.<people>.body.1` to `.3`) are read on the page and are not meant to be spoken.

## Checked before hand-over

- **Rules.** Each line was read against `cues.ts`, the town watch, `mission.json`, `flood.json`, `risk.json` and
  `economy.json` as of 2026-12-24. A line that is true only under a condition has it in its "Plays".
- **Form.** No digits, no brackets. An event line is estimated at 3 to 9 seconds and a letter at 20 to
  40, at the pace of the 23 recordings (about 80 ms a character). An estimate, not a measurement.
- **Originality checklist** (`docs/originality-checklist.md`), applied to this batch by the AI coding
  assistant that wrote it, so not an independent review. (1) Written in this repository for this game; no
  other work's text was consulted. (2) Each sound file has its origin record in
  `assets/origin-log/voice.jsonl`. (3) No generating tool for sound or images was used and no game, studio
  or person is named. (4) No new name. (5) No new rule number; thresholds the cues need are named as
  tunables. (6) No interface. (7) Read against `story-bible.md` section 4. (8) In both text catalogues, word for word. (9) Several wordings for one event is a common convention; the images come from
  this valley's own setting: silt, cords, the herald and the chronicler's count.
- **The Council's question** (2026-12-25), the same checklist, applied by who wrote the texts, so not an independent review: written
  here from this game's own rules, chronicler and river; no other work was consulted, no sound was made, no new name; the numbers are
  tunables of the mission with their reasons; both catalogues hold every text.
- **The caravan from Naveth** (2026-12-25), the same checklist, applied by who wrote the texts, so not an independent review: written here from
  this game's own two towns and its chronicler; no other work was consulted, no sound was made, no new name; the numbers are tunables
  of the mission, their reasons in `docs/planning/data-reasons.md`; both catalogues hold every text.
- **The caravan from Soku Bend** (2026-12-26), the same checklist, applied by who wrote the texts, so not an independent review: written here
  from this game's own two towns, their clay, reeds and chronicler; no other work was consulted, no sound was made, no new name; the
  numbers are tunables of the mission, their reasons in `docs/planning/data-reasons.md`; both catalogues hold every text.
- **The guests from far lands** (2026-12-26), the same checklist, applied by who wrote the texts, so not an independent review: written here
  from the lands made up in `docs/planning/caravans-of-own-towns.md`, this game's own rules and its chronicler; no other work was consulted, no
  sound was made. Three names, in `docs/naming-list.json`, not yet checked by the owner. No real people, faith, ruler or costume; the joke of
  every line is on the town. The numbers are tunables of the mission, their reasons in `docs/planning/data-reasons.md`; both
  catalogues hold every text.
