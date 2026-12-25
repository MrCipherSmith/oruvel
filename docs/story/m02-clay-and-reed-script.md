# Mission 2: Soku Bend, "Clay and Reed" (Излучина Соку, «Глина и тростник»)

Status: **written, not recorded.** The texts are in both catalogues (D_m2_panels) and appear as text; mission 2 cannot
be started in the shipped game yet, so no player has read them. There is no recording and none is asked for. They have no
line id of the voice: the headings are the text keys, and a recording would need a moment in `voice.json` and
`apps/game/src/voice/cues.ts` first. Date: 2026-12-25.

The victory letter is not here: it stays a draft in `drafts/do-not-record-yet/m02-clay-and-reed-draft.md`.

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
