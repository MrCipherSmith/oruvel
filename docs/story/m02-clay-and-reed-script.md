# Mission 2: Soku Bend, "Clay and Reed" (Излучина Соку, «Глина и тростник»)

Status: **written, not recorded.** The texts are in both catalogues (D_m2_panels, D_m2_opens) and appear as text in
mission 2, which opens after the victory in mission 1. There is no recording and none is asked for. They have no
line id of the voice: the headings are the text keys, and a recording would need a moment in `voice.json` and
`apps/game/src/voice/cues.ts` first. Date: 2026-12-25.

The letter on the victory is at the end of this page. Lines of the Herald that mission 1 has too are not repeated here.

## The opening letter

Taken from the draft with the correction of `campaign-arc.md`. One change: the three figures of the goals are not spoken.
They are tunables, and the letter's plate lists them under the text from the mission's own data.

### `mission.m02_clay_and_reed.letter`

> Управителю Излучины Соку от Совета Берегов. Вяжет Тавела.
>
> Здесь хорошая глина и густой тростник, а Навеф до сих пор варит в чужих горшках. Жалованье работникам Совет больше не платит: город будет кормить себя сам, налогами и ремеслом.
>
> Совет ждёт полный город, дома с двориком и узлы на пряди Очага. Сколько чего, стоит под письмом.
>
> Глина пристаёт к рукам, кольца не пристают. Проверено.

Plays: the briefing of the mission opens for the first time.

## The Herald's lines

The cards show figures, and figures are not spoken in this game: words in braces are filled in by the game. A spoken
version would need wordings of its own; these are the moments and the tone.

### `herald.own.unpaid`

> Казне не хватило на жалованье: {rings}.

Plays: the first month whose wages the purse could not pay in full (`own.unpaid`).

### `herald.own.unpaid.advice`

> Люди работают, но ропщут. Настроение: {mood}, пока месяц не оплачен сполна.

Plays: under the line above.

### `herald.own.noHall`

> Город платит жалованье, а налога не собирает.

Plays: the town pays wages and has no working hall (`own.noHall`).

### `herald.own.taxHolds`

> Дома готовы вырасти, но ждут.

Plays: houses that have all they need wait because of the tax (`own.taxHolds`).

### `herald.own.order.asked`

> Навеф просит утварь, штук: {units}.

Plays: Naveth asks for household ware and waits for the answer (`own.order.asked`).

### `herald.own.order.last`

> Срок заказа выходит через {days}. Осталось отправить: {units}.

Plays: the order that was taken on has a month or less left, with something still to send (`own.order.last`).

### `herald.own.wave`

> О городе заговорили. Через {days} придут сразу {families}.

Plays: the families are announced, months before they come (`own.wave`).

### `herald.own.fullStore`

> Хранилища полны, и об этом знают на всей реке. В будущем году каждый месяц придёт больше семей, на столько: {families}.

Plays: the event `storesFull`, on the day of the Reading (`own.fullStore`).

### `herald.own.knot.tied`

> Завязан узел венца: {knot}.

Plays: a knot was tied (`own.knot.tied`).

### `herald.own.knot.slipping`

> Узел венца слабеет: {knot}.

Plays: a tied knot stopped holding (`own.knot.slipping`).

### `herald.own.knot.loose`

> Узел венца развязался: {knot}.

Plays: a knot came loose (`own.knot.loose`).

### `herald.own.loan`

> Казна отдаёт Совету долг. Осталось: {rings}.

Plays: the purse is below the limit because the Council lent the first of a needed building (`own.loan`).

### `herald.own.loan.advice`

> Это не беда: долг вернёт налог. Пока он не отдан, жалованье не платят. Следите, чтобы управа и счётчик работали.

Plays: under the line above.

### `herald.own.fields`

> Людей больше, чем прокормят наделы. Размером 4×4 их {have}, а нужно {need}.

Plays: more people live here than the fields feed (`own.fields`).

### `herald.own.order.sent`

> Заказ ушёл Навефу. В казну пришло: {rings}. На будущий год попросят, штук: {next}.

Plays: the whole order has been sent (`own.order.sent`).

### `herald.own.order.closed`

> Срок заказа вышел. Отправлено {sent} из {taken}, в казну пришло {rings}. На будущий год попросят, штук: {next}.

Plays: the order's time is up and a part of it was sent.

### `herald.own.order.late`

> Навеф не дождался ответа и спросит снова через год.

Plays: the last day answered for the steward.

### `herald.own.order.refused`

> Вы отказали Навефу. Через год он спросит снова, штук: {units}.

Plays: the steward declined the order and said yes to the question whether to decline (`own.order.refused`).

### `herald.own.wave.came`

> Пришли обещанные семьи: {families} из {announced}.

Plays: the announced families have come.

### `herald.own.wave.none`

> Обещанные семьи прошли мимо: поселиться было негде или нечего есть.

Plays: the announced families found no place or no food.

### `herald.council.step.ware`

> Товар лёг на товарный двор. {good}: {target}. Совет прислал кольца за это дело: {amount}.

Plays: the Council pays for wares in the goods yard.

## The letter on the victory

### `mission.m02_clay_and_reed.victory`

> Управителю Излучины Соку от Совета Берегов. Вяжет Тавела.
>
> Совет пересчитал и согласен: город стоит на своей глине и живёт на свои кольца. Просить у нас ему больше нечего.
>
> На вашем венце теперь есть узлы. Носите аккуратно, развязываются они сами, а завязываются трудом.
>
> Следующим вас ждёт Техал. Кто туда собирается, просит не хлеба, а лестницу к реке.
>
> Кружку из здешней глины я бы приняла. Это прошу я, а не Совет.

Plays: the victory card of mission 2. Taken from the draft; the name of the next place is spoken, the next mission is not built yet.
