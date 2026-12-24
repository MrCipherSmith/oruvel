# Mission 1 script: Naveth, "First Furrow" (Навеф, «Первая борозда»)

Status: draft for the owner's approval. Date: 2026-12-23. Russian is the source; the English line is its
own sentence with the same fact, speaker and mood. Lengths are counted on the Russian (the letter 40 to
70 words, an event line 8 to 25); English runs about a third longer because of its articles and small
words. Speakers, tone and rules: `story-bible.md`.
Voice and files: `voice-direction.md`. The owner's choices, with three versions of the opening letter:
`open-questions-ru.md`.

**Decided by the owner on 2026-12-23** (D_voice_single): version A of the opening letter; the steward is
addressed as «вы»; the names Tavela, Tulven and Nelimu stay; and the game has **one voice**. Every line
is spoken by the herald. He reads the Council's letters aloud and passes on
the chronicler's count, so "Speaker" below now means whose words a line carries, and five lines were
reworded to be said by him (`m01.fire.risk`, `m01.funds.low`, `m01.goal.population.half`, `m01.victory`,
`m01.year.turn.quiet`). The reading guide with stresses, pauses and intonation for each line is
`assets/src/voice/ru/m01-reading-guide-ru.md`.

This file defines line ids, not catalogue keys. A line id is stable: once a line is approved, its id
never changes and is never reused, because the voice file is named after it.

## What the lines were checked against

Read from `packages/content/data` on 2026-12-23. If one of these changes, the lines that lean on it are
named in the last column and must be read again.

| Fact | Source | Lines that lean on it |
|---|---|---|
| Goals: 250 residents, 60 barley in store; no year limit | `missions/m01_first_furrow/mission.json` | `m01.letter.open`, the four goal lines |
| Start: day 1 of Mudfoot, year 1, so the first flood comes in year 2 and is Fair; floods are never Meagre or Wild | the same file | the three flood lines |
| The Council pays the wages and the mission has no tax; the Council sends a small allowance at each turn of the year, and one gift the first time the treasury goes into debt | the same file; `economy.json` | `m01.letter.open`, `m01.funds.low` |
| The crown is lent | PRD 5.2 and 8.7 | `m01.letter.open`, `m01.victory` |
| A new house is a reed shelter; it becomes a mud hut with well water and one food kind, after two monthly checks; nothing higher in this mission | `housing-tiers.json`, `mission.json` | `m01.family.first`, `m01.house.rises` |
| A house that lacks a need for three monthly checks falls a tier and the surplus residents walk out; a lot with no water and no food for three months is abandoned and stays as a vacant lot | `housing-tiers.json`; PRD FR-HOUS-08 | `m01.family.leaves` |
| A well gives water to houses around it | `buildings/set-1.json` | `m01.well.first` |
| Only plots and paths stand on floodplain; the flood covers them; days under water refill fertility; a plot is sown when the water leaves and cut once, in Sickle | `flood.json`, `buildings/set-1.json`; PRD FR-FLOD-06, FR-FARM-02 | the flood lines, `m01.sowing.first`, `m01.flood.going` |
| The cut crop lies on the plot until carters bring it to a granary; it is not lost if that takes long | `buildings/set-1.json` | `m01.harvest.first` |
| Food stalls fetch food from the granary and their vendors fill the houses' larders | `buildings/set-1.json`, `walkers/set-1.json` | `m01.granary.first`, `m01.family.leaves` |
| Fire risk rises unless a warden passes; a marker shows at 60; a fire burns for days, a warden puts it out, rubble can be rebuilt; residents move out and come back | `risk.json`; PRD FR-RISK-01 to 03 | the three fire lines |
| When both goals hold, the player may move on or stay and govern; the next town is Soku Bend | PRD FR-MISS-05, 8.7 | `m01.victory`, `m01.stay` |

## How triggers are written

A trigger names an event of `packages/sim-core/src/api/events.ts` where one exists today, and
otherwise the state of the PRD rule. "Not in the core yet" marks the second kind. Triggers are read by
the shell from events and views; a line never changes the simulation (FR-AUD-06).

"Plays" is the most often a line may be **voiced**. When a line's event happens again inside that
limit, the ordinary text message for that event is shown and nothing is spoken. Which lines have already
played is remembered with the town, so loading a save does not replay the opening of a mission that is
half done. General playback rules (queue, pause, skip) are in `voice-direction.md`, section 6.

"Severity" is the Herald level of PRD 9.4 that the line's card would carry.

## The opening letter

### `m01.letter.open`

- **Speaker:** Tavela, for the Council of Banks.
- **Trigger:** the briefing of mission 1 opens for the first time. The voice starts only after the
  player's first click (FR-AUD-01); the text is there at once.
- **Plays:** once by itself; again whenever the player reopens the briefing and asks to hear it.
- **Voice note:** unhurried, dry, level. A short pause after each paragraph. The last two sentences a
  shade lower and slower, with no smile in the voice: the joke is in the words.

**RU.** Управителю Навефа от Совета Берегов. Письмо вяжет Тавела.

Старым городам тесно, молодым семьям нужна своя земля. Совет даёт вам полосу поймы у Навефа и тростниковый венец. Венец не дарим: даём поносить.

Дело простое. Пусть в Навефе живут двести пятьдесят человек, а в житнице лежат про запас шестьдесят мер ячменя. Срока нет. Жалованье работникам платит Совет.

Я выросла неподалёку. Ил там жирный, комары тоже.

**EN.** To the steward of Naveth, from the Council of Banks. Tavela ties this letter.

The old towns are full, and young families need land of their own. The Council lends you a strip of floodplain at Naveth and a reed crown. Lends, mind you: the crown comes back.

The task is plain: two hundred and fifty people living in Naveth, and sixty measures of barley kept in the granary. No deadline. The Council pays the wages.

I grew up nearby. The silt is rich. So are the mosquitoes.

What the letter does: who writes (the Council, by Tavela's hand); why the steward is sent (the old towns
are full); the two goals in human words; one personal touch (her childhood, the mosquitoes).

## Event lines

### `m01.family.first`

- **Speaker:** Tulven.
- **Trigger:** the first `residentsChanged` event with a positive change in this mission.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** bright, pleased, at walking pace. He is telling good news at the door.

**RU.** Первая семья дошла до Навефа. Весь скарб в одном узле на шесте. Шалаш уже стоит.

**EN.** The first family has reached Naveth. Everything they own hangs in one bundle on a pole. Their reed shelter is already up.

### `m01.well.first`

- **Speaker:** Tulven.
- **Trigger:** the first `buildingAdded` event whose building is the well.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** easy and content, as after a drink of cold water.

**RU.** Первый колодец готов. Вода близко, холодная и чистая. Соседним домам теперь есть что пить.

**EN.** The first well is dug. The water sits close, cold and clean. The houses around it have something to drink now.

### `m01.plot.first`

- **Speaker:** Tulven.
- **Trigger:** the first `buildingAdded` event whose building is the flood plot.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** friendly, with a small shrug on «глядишь».

**RU.** Первый надел размечен. У этого куска поймы теперь есть хозяева, а у нас, глядишь, будет и ячмень.

**EN.** The first plot is marked out. That piece of floodplain has someone to tend it now, and with luck we shall have barley.

### `m01.sowing.first`

- **Speaker:** Tulven.
- **Trigger:** the first `plotChanged` event with the state "sown".
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** calm and settled. No stress on «ил и солнце»: it is said in passing. This is the only
  line in the game that says the title.

**RU.** Первая борозда легла. Ячмень в земле. Дальше работают ил и солнце, а полевые работники им помогают.

**EN.** The first furrow is cut and the barley is in the ground. Silt and sun do the rest, with some help from the field hands.

### `m01.harvest.first`

- **Speaker:** Tulven.
- **Trigger:** the first `plotHarvested` event.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** the one openly glad line of the mission. A lift on the first sentence, then back to
  his usual pace.

**RU.** Первый ячмень сжали! Снопы лежат на наделе и ждут, когда их свезут в житницу.

**EN.** The first barley is cut! The sheaves lie on the plot, waiting to be carted to the granary.

### `m01.granary.first`

- **Speaker:** Tulven.
- **Trigger:** the first `goodsStored` event with barley.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** quiet satisfaction. He is standing in the granary door.

**RU.** В житнице первый ячмень. Пахнет зерном и пылью. Отсюда лавки понесут его по домам.

**EN.** The first barley is in the granary. It smells of grain and dust. From here the food stalls carry it to the houses.

### `m01.house.rises`

- **Speaker:** Tulven.
- **Trigger:** the first `houseTierChanged` event in which the tier is higher than before.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** warm, a neighbour's pride. A short pause before the last sentence.

**RU.** Одну семью можно поздравить: шалаш обмазали глиной, вышла мазанка. Вот что делают вода и еда.

**EN.** One family deserves congratulations: they plastered their reed shelter with mud, and now it is a proper hut. That is what water and food do.

### `m01.flood.coming`

- **Speaker:** Tulven.
- **Trigger:** the first `floodChanged` event of a year whose level is above low water (early in
  Firstwater, a few days after the year turns).
- **Plays:** once per year. **Severity:** notice.
- **Voice note:** steady and unworried: a ferryman reading water he knows. The last sentence is
  reassurance, said plainly.

**RU.** Вода пошла вверх. Наделы скоро скроет, тропы на пойме тоже. Пусть заливает: река несёт ил.

**EN.** The river is rising. It will cover the plots soon, and the paths on the floodplain with them. Let it: the river is bringing silt.

### `m01.flood.peak`

- **Speaker:** Tulven.
- **Trigger:** the level reaches the year's peak (day 1 of Brim; the `floodChanged` event that carries
  the highest level of the year).
- **Plays:** once per year. **Severity:** info.
- **Voice note:** relaxed, amused at the frogs. Slow: nothing is happening, and that is the point.

**RU.** Вода стоит высоко, выше уже не пойдёт. На пойме хозяйничают лягушки. Дома на сухом, как им и положено.

**EN.** The water stands high and will climb no further. The frogs have the floodplain to themselves. The houses stand dry, as houses should.

### `m01.flood.going`

- **Speaker:** Tulven.
- **Trigger:** the level is back at low water (day 1 of Mudfoot), from year 2 on: the mission starts on
  that date in year 1 with no flood behind it.
- **Plays:** once per year. **Severity:** info.
- **Voice note:** fresh, morning mood. A little weight on «тёмный и жирный».

**RU.** Вода ушла. На пойме свежий ил, тёмный и жирный. Наделы подсыхают, скоро сев.

**EN.** The water has gone. It left fresh silt on the floodplain, dark and rich. The plots are drying, and sowing comes next.

### `m01.family.leaves`

- **Speaker:** Tulven.
- **Trigger:** residents walk out because of food: a `houseTierChanged` event downwards whose failing
  need was food, followed by a `residentsChanged` event with a negative change for the same house; or a
  `houseAbandoned` event.
- **Plays:** once per year. **Severity:** warning.
- **Voice note:** sober, not sad, no reproach. The second sentence looks forward and is a little lighter.

**RU.** Одна семья собрала узел и ушла: в кладовой у них давно пусто. Дойдёт еда до этой улицы, придут другие.

**EN.** One family has packed its bundle and left: their larder stood empty too long. Once food reaches that street, others will come.

### `m01.fire.risk`

- **Speaker:** Tulven.
- **Trigger:** a building's fire risk reaches the marker value for the first time in the mission
  (`risk.json`, `markerAt`). Not in the core yet.
- **Plays:** once per mission. **Severity:** notice.
- **Voice note:** low and casual, as one mentions a loose plank. No alarm.

**RU.** На одном дворе давно не видели дозорного. Ничего не горит, но сушняка там накопилось. Стоит за ним приглядеть.

**EN.** One yard has not seen a warden in a long while. Nothing is burning, but the dry reed has piled up. It is worth keeping an eye on.

### `m01.fire.start`

- **Speaker:** Tulven.
- **Trigger:** a fire starts in a building (PRD FR-RISK-03). Not in the core yet.
- **Plays:** once per year; further fires in that year show their text message only. **Severity:** warning.
- **Voice note:** quick but calm, in short beats. «Люди целы» is said clearly and at once. He does not
  shout.

**RU.** Горит постройка. Люди целы. Если дозорная вышка недалеко, потушат быстро, а что сгорит, можно отстроить.

**EN.** A building is on fire. Nobody is hurt. If a watch post is near, the wardens will have it out quickly, and whatever burns can be rebuilt.

### `m01.ruin.rebuilt`

- **Speaker:** Tulven.
- **Trigger:** rubble is rebuilt for the first time in the mission (PRD FR-RISK-03). Not in the core yet.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** relieved, with a half-smile on the soot.

**RU.** Пожарище отстроили. Стены свежие, крыша новая, только сажей ещё пахнет. Жизнь возвращается.

**EN.** The burnt place is rebuilt. Fresh walls, a new roof, and only a faint smell of soot left. Life is moving back in.

### `m01.funds.low`

- **Speaker:** Nelimu.
- **Trigger:** funds fall below a threshold for the first time in the mission. The threshold is the
  mission's tunable `treasury.lowFundsBelow`; this script sets no number.
- **Plays:** once per mission. **Severity:** notice.
- **Voice note:** quiet, exact, matter-of-fact. She is reporting a count, not a worry.

**RU.** Нелиму пересчитала казну: колец осталось немного, а новые Совет пришлёт только к повороту года. Жалованье он платит сам, так что это только на стройку.

**EN.** Nelimu has counted the treasury: few rings are left, and the Council sends more only at the turn of the year. It pays the wages itself, so these are for building only.

### `m01.goal.population.half`

- **Speaker:** Nelimu.
- **Trigger:** the population goal's progress first reaches half of its target.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** pleased in her careful way. A tiny pause before the second sentence.

**RU.** В Навефе уже половина тех, кого ждёт Совет. Нелиму завязала узел, чтобы не сбиться со счёта.

**EN.** Naveth now holds half the people the Council hopes for. Nelimu tied a knot so as not to lose count.

### `m01.goal.barley.half`

- **Speaker:** Nelimu.
- **Trigger:** the barley goal's progress first reaches half of its target. Skipped if the whole target
  is reached in the same month, which a good first harvest can do: then only `m01.goal.barley.met` plays.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** brisk and tidy: two short facts.

**RU.** В житнице половина запаса, который просил Совет. Зерно считано, узел завязан.

**EN.** The granary holds half the reserve the Council asked for. The grain is counted and the knot is tied.

### `m01.goal.population.met`

- **Speaker:** Nelimu.
- **Trigger:** the population goal is first met.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** quiet pride. The last sentence slower, as if she has just noticed it herself.

**RU.** Жителей в Навефе столько, сколько просил Совет. Узел завязан. Это уже не выселок, это селение.

**EN.** Naveth has as many people as the Council asked for. The knot is tied. This is no longer a camp. It is a village.

### `m01.goal.barley.met`

- **Speaker:** Nelimu.
- **Trigger:** the barley goal is first met.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** dry, with a hidden smile in the second sentence. This is the nearest she comes to a
  joke about the rules: both goals must hold at once, and stored barley gets eaten.

**RU.** Запас ячменя в житнице такой, как просил Совет. Теперь главное его не съесть раньше времени.

**EN.** The barley in the granary matches what the Council asked for. The trick now is not to eat it too soon.

### `m01.victory`

- **Speaker:** Tavela, for the Council of Banks.
- **Trigger:** both goals hold and the victory panel appears (PRD FR-MISS-05).
- **Plays:** once per mission. **Severity:** info; the line belongs to the victory panel.
- **Voice note:** as the opening letter: level and dry. Her approval is the first sentence and is not
  raised. The mosquito sentence is thrown away, lower.

**RU.** От Совета Берегов, вяжет Тавела. Совет считает: Навеф встал на ноги. Венец оставьте пока себе. Вас ждёт Излучина Соку, но она подождёт. Комары, я слышала, на месте.

**EN.** From the Council of Banks, by Tavela's hand. The Council has counted: Naveth stands on its own feet. Keep the crown for now. Soku Bend is waiting, and it can wait. The mosquitoes, I hear, are still there.

### `m01.stay`

- **Speaker:** Tulven.
- **Trigger:** the player chooses to stay and govern on the victory panel.
- **Plays:** once per mission. **Severity:** info.
- **Voice note:** delighted and not hiding it. The mission's one other exclamation.

**RU.** Остаёмся! Излучина никуда не утечёт. А здесь ячмень, лягушки и полно своих забот.

**EN.** We are staying! The Bend is not going anywhere. And here we have barley, frogs and plenty still to look after.

### `m01.year.turn.quiet`

- **Speaker:** Nelimu.
- **Trigger:** the year turns (the last day of Dust), and in the year that ends no fire started, no
  house fell a tier and no residents left. Not played in the year the victory panel appears.
- **Plays:** once per year. **Severity:** info; it may sit on the year summary card of PRD FR-COUN-05.
- **Voice note:** soft, evening voice, content. The slowest line of the mission.

**RU.** Год повернулся. Ни пожара, ни опустевшего дома. Нелиму завязала самый скучный узел на шнуре и очень им довольна.

**EN.** The year has turned. No fire, no empty house. Nelimu tied the dullest knot on the cord, and she is very pleased with it.

## Lines by speaker

| Speaker | Lines | Count |
|---|---|---|
| Tavela | `m01.letter.open`, `m01.victory` | 2 |
| Tulven | `m01.family.first`, `m01.well.first`, `m01.plot.first`, `m01.sowing.first`, `m01.harvest.first`, `m01.granary.first`, `m01.house.rises`, `m01.flood.coming`, `m01.flood.peak`, `m01.flood.going`, `m01.family.leaves`, `m01.fire.risk`, `m01.fire.start`, `m01.ruin.rebuilt`, `m01.stay` | 15 |
| Nelimu | `m01.funds.low`, `m01.goal.population.half`, `m01.goal.barley.half`, `m01.goal.population.met`, `m01.goal.barley.met`, `m01.year.turn.quiet` | 6 |

One letter and 22 event lines.

## Notes for whoever aligns the catalogue

- The briefing now in the catalogues (`mission.m01_first_furrow.briefing`) addresses the steward as
  «ты», says the Council hands the crown over («вручает») where the setting says it is lent, and lists
  what to build. The letter above replaces it once the owner has chosen a version.
- The three yearly flood lines repeat each year with the same words. In mission 1 that is about three
  hearings. Later missions need a second wording for each, or the flood lines should fall silent after
  the second year of a town; that choice belongs to the campaign script, not to mission 1.
- The Reading of the Marker (the `floodForecast` event) has no voiced line: its message carries the
  forecast strength as a parameter, and voiced lines carry none. If the owner wants it spoken, it needs
  one line per strength the mission allows.
- «мер» ("measures") is the spoken unit for barley in the letter only. The interface shows the bare
  number. If the catalogue later names a unit for goods, the letter follows it.
- Words that show gender: only Tavela's own words in the two letters («выросла», «слышала»), which
  the herald reads aloud as hers, and what the herald says about Nelimu («пересчитала», «завязала»,
  «довольна»). The herald's own speech carries no gender, so any voice can read it.
