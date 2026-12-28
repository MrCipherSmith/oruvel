# Story bible: "Silt and Sun" («Ил и Солнце»)

Status: draft for the owner's approval. Date: 2026-12-23. Decision behind it: D_voice in
`docs/planning/decisions.md`. Companion files: `m01-first-furrow-script.md` (the lines of mission 1),
`voice-direction.md` (how the lines are spoken and shipped), `open-questions-ru.md` (what the owner decides).

Everything here is written for this game. No story, narrator, message wording or briefing style of any
existing game, film or book was consulted, recalled on purpose or imitated, and no real person, people,
ruler, god or place is named. The world and its terms come from `docs/planning/prd.md` (sections 5, 7.7,
7.9, 8.7 and 9.4); what this document adds is marked as new.

This document does not define catalogue keys and changes no rule. Where a line and the data disagree,
the data is right and the line is rewritten.

## 1. Who the player is, and who speaks to them

**The player is the steward** (управитель): a person the Council of Banks (Совет Берегов) sends from one
settlement of the valley to the next, a hamlet first and the capital last (PRD 5.2). The steward wears a
crown of plaited reed (тростниковый венец). The crown is lent, not given: authority belongs to the river
and the Council can ask for it back.

The story keeps the steward open, so that the player can be the steward:

- The steward has no name, no age, no face, no past and no voice. No line is ever put in the steward's
  mouth, and nobody says what the steward thinks or feels.
- Russian lines address the steward as «вы» and avoid every form that shows the steward's gender. With
  «вы» the past tense is plural («вы построили»), so this costs nothing. The word «управитель» is the
  name of the office and is used for any steward. (The form of address is the owner's choice; see
  `open-questions-ru.md`.)
- English lines say "you" and "the steward", never "he" or "she".

**How words reach the steward (new).** The Oruveli keep records as knots on cords, not as writing
(PRD 5.2). So a letter from the Council is a knotted cord: in Russian simply «письмо», which the
language already allows («узелковое письмо»). Somebody has to read a cord aloud, and news in a town
travels by voice. That is why this game speaks: the voiced inserts are not a narrator laid over the town,
they are the way this valley passes words on. A letter is heard in the voice of the person who tied it.

*Note after D_voice_single:* one voice, Tulven's, reads everything aloud. The table below stays as the
rule for **whose words** a line is; Tulven reads Tavela's letters and passes on Nelimu's count.

Three people speak, and each knows the town in a different way. This split is the main rule of the story:

| Voice | Knows the town by | Speaks when | Never knows |
|---|---|---|---|
| Tavela (Тавела), at the Council | **distance**: only what cords tell her, weeks late | a mission opens, a mission is won, the Council asks for something (from mission 4) | what happened in the town this month |
| Tulven (Тулвен), the steward's herald | **sight**: what anyone could see from the street | something visible happens: a family arrives, the river rises, a house burns | numbers, goals, the treasury |
| Nelimu (Нелиму), the steward's chronicler | **count**: what her cords add up to | a count crosses a line: a goal, the treasury, the turn of the year | anything she has not counted |

A line that needs knowledge its speaker cannot have goes to another speaker or is rewritten.

## 2. Terms and names

Russian forms ship; English is a full second language (D_english_full). "Catalogue" means the form is
already in `packages/content/text/ru.json`; "PRD" means the PRD gives it; **proposed** means the
repository had no Russian form and this document suggests one, not yet approved and not yet searched.
New names and proposals are recorded in `docs/naming-list.json` under `storyNames` with the note "not
yet checked by the owner".

| English | Russian | Where the Russian form comes from |
|---|---|---|
| the valley | долина | ordinary word |
| the Oruvel (river) | Орувель, feminine: «вдоль Орувели» | PRD, naming check |
| the Oruveli (people) | орувельцы | PRD |
| Council of Banks | Совет Берегов; in speech «Совет» | naming check |
| steward | управитель | PRD summary, catalogue use |
| reed crown | тростниковый венец | PRD, catalogue |
| strands: Hearth, River, Memory | пряди: Очаг, Река, Память | PRD |
| knot | узел | PRD |
| the Kept Word | Слово | PRD |
| Naveth's order | заказ Навефа | new, **proposed** (PRD FR-TRAD-09) |
| the valley's share | доля долины | new, **proposed** (PRD FR-ECON-08) |
| a bundle for the road | узел в дорогу | new, **proposed** (PRD FR-MISS-11) |
| the campaign cord | шнур пути | new, **proposed** (PRD FR-MISS-11) |
| rings (money) | кольца | PRD, catalogue |
| letter (a knotted cord) | письмо; in full «узелковое письмо» | new, ordinary Russian phrase |
| Keepers | Хранители | PRD |
| Ummelu, Kesti, Dovar, Nehiru | Уммелу, Кести, Довар, Нехиру | PRD |
| Reckoning | День ответа | **proposed** |
| founding vow | обет основания | **proposed** |
| Reading of the Marker | Чтение мерного столба | **proposed** |
| Year Ring | Круг года | catalogue |
| Herald (the notification system; Tulven is its voice) | Вестник | **proposed** |
| Chronicler (the Overview counsellor; Nelimu holds the office) | Летописец | **proposed** |
| Knot-Tier of the Council (Tavela's office) | вязальщица Совета | new, **proposed** |
| seasons: Swell, Greening, Gathering | Половодье, Зеленя, Страда | catalogue |
| months | Первовод, Край, Спад, Грязник, Росток, Стебель, Колос, Серп, Ток, Пыльник | catalogue |
| flood strengths | Скудный, Малый, Добрый, Щедрый, Буйный | catalogue |
| Naveth | Навеф | catalogue (D_name_naveth_ru) |
| Soku Bend | Излучина Соку | catalogue |
| Tehal | Техал | catalogue |
| Dalmuth | Дальмут | **proposed** |
| Orrin Marsh | Орринская топь | approved 2026-12-28 |
| Kurem-Dovar | Курем-Довар | naming check |
| Ummel Narrows | Уммельская теснина | **proposed** |
| Sarhavel | Сархавель | **proposed** |
| Far Bank of Sarhavel (the empty ground of mission 8) | Дальний берег Сархавели | new, **proposed** |
| Sea-Mouth | Устье | naming list |
| Marker Stair, Sun Needle, Great Water Gate, Crown of the Oruvel | Мерная лестница, Игла Солнца, Великие Водные Врата, Венец Орувели | PRD |
| Tavela | Тавела (Тавелы, Тавеле) | new |
| Tulven | Тулвен (Тулвена, Тулвену) | new |
| Nelimu | Нелиму (not declined) | new |

Buildings, goods, housing tiers and walker roles keep their catalogue names («Житница», «Пойменный
надел», «Мазанка», «Дозорный» and so on). The story invents no synonyms for them: a player who hears
«житница» must find «Житница» in the build dock.

## 3. The three voices (new)

Ages are given for casting and manner only. The three speakers do not age: the calendar belongs to the river,
a mission may run for many floods, and no line ever says how many years have passed for a person. The people of
a town do age (D_families_and_ages), told as child, grown and old, never in numbers.

### 3.1 Tavela (Тавела), Knot-Tier of the Council

- **Who.** A woman of about sixty-two. She ties the Council's letters in Sarhavel, the capital, and has
  done so for most of her life. She grew up in a farm hamlet near Naveth, which is why the first posting
  is not just a posting to her.
- **How she speaks.** Dry, exact, unhurried. Short statements, the important thing first. She says
  "the Council" for decisions and "I" for exactly one personal sentence at the end of a letter. Her
  humour is a flat aside delivered without a smile in the voice. She counts everything: people, measures,
  floods.
- **What she cares about.** That the valley's young families have land. That a promise is kept exactly,
  not roughly. That her pupil Nelimu turns out better than she did, which she will say to anyone except
  Nelimu.
- **What she never says.** She never praises warmly and never scolds: her approval is one plain
  sentence. She never threatens and never mentions punishment. She never pretends to know what happened
  in the town yesterday. She never explains the game's controls.
- **Form of a letter.** Addressee and sender, the reason, the request in human words, what the Council
  does on its side, one personal sentence. Nothing else.

### 3.2 Tulven (Тулвен), the steward's herald

- **Who.** A man of about forty-four, a ferryman for twenty years. He brought the steward to Naveth and
  said he would stay "until the water goes". He is still saying it.
- **How he speaks.** Warm, lively, a little hoarse from calling across water. He reports like a man
  leaning in at the door: one fact, one thing he saw with it, sometimes a shrug. He judges everything by
  the river, the weather and whether people have eaten. He says "we" about the town from the first day.
- **What he cares about.** The river, which he trusts more than any plan. People arriving and people
  eating. Frogs, for no reason he can give.
- **What he never says.** No numbers, no goals, no rings. No blame: when something goes wrong he says
  what happened and what usually mends it. No alarm in the voice, even for a fire. Nothing he could not
  have seen from the street.

### 3.3 Nelimu (Нелиму), the steward's chronicler

- **Who.** A woman of about twenty-six, Tavela's pupil, on her first posting. She keeps the steward's
  cords: the goals, the treasury, the Kept Word, the year. She holds the office the Council screen calls
  the Chronicler, and the small hint cards of PRD FR-TUTR-03 are hers (those stay text).
- **How she speaks.** Quiet, precise, a touch formal, with a private delight in a count that comes out
  right. Her humour is in what she chooses to mention: the dullest knot, the count done twice.
- **What she cares about.** Getting it exactly right. Quiet years. Being worthy of the cords she was
  given.
- **What she never says.** Never a guess: she speaks only of what is counted. Never a number aloud in
  an event line (the screen shows the number beside her). Never "you must". Never a word against Tavela.
- **Her arc** is the clearest of the three: from counting people to knowing them, and from pupil to the
  Council's next Knot-Tier.

## 4. Tone

The player is an adult who loved calm city-building games years ago, plays in the evening, in Russian,
and wants an unhurried, warm, readable town. Every line is written to be heard once, at the end of a day.

1. **Warm.** The speakers like this town and the people in it. Warmth is in what they notice, not in
   adjectives.
2. **Concrete.** One thing that can be seen, counted or smelt in every line: a bundle on a pole, grain
   and dust, a knot on a cord. No abstractions («процветание», «судьба», «народ»).
3. **A little dry humour.** At most one small joke in a line, never at the player's expense, never at a
   townsperson's. A running joke (mosquitoes, frogs, "until the water goes") appears at most twice in a
   mission.
4. **No pathos.** No exclamations of destiny, no "glory", no "forever". Victory is "Naveth stands on
   its own feet". One exclamation mark per mission is plenty.
5. **Plain modern Russian.** No archaic stylisation: no «ибо», «сей», «да будет», «внемли», no inverted
   word order for flavour. Setting words are the game's own nouns and nothing more.
6. **No threats.** A setback is stated calmly and comes with what usually mends it (PRD 5.3, PIL-4).
   Nobody warns the steward of dismissal, anger or disgrace.
7. **Short sentences that sound good aloud.** Event lines are 8 to 25 Russian words in two to four
   sentences; a mission letter is 40 to 70 words. No brackets, no lists, no clause that needs a second
   breath. Avoid tongue-twisters and three sibilants in a row. Always write «ё».
8. **True to the rules.** A line never claims what the simulation does not do. It is checked against
   the data files before it is approved.
9. **Never the interface.** No line says "click", "press", "open the panel" or names a button. A line
   may say what helps ("once food reaches that street"), not how to do it on the screen.

### Rules for voiced lines

- A voiced event line has **no numbers and no inserted parameters**: one text, one file. Counts stay on
  the screen beside the line. The only numbers spoken are a mission's goal figures in its opening letter.
- A voiced line names **no building the town may not have**. "If a watch post is near" is safe; "the
  wardens are on their way" is not.
- Every voiced line has its full text on screen (D_voice; PRD FR-AUD-01).
- English is written as its own sentence with the same fact, speaker and mood, not word for word.
- A speaker's own gender shows in few words (Russian past tense, short adjectives). They are listed in
  `open-questions-ru.md`, so that a change of voice costs a known handful of edits.

## 5. The campaign arc (new)

The valley's question across eight towns: the old towns are full, and the young need somewhere to live
well. The Council answers one town at a time and learns, as the steward does, what a town needs. There is
no enemy. What stands against the steward is water, distance and arithmetic.

**The spine: "What is lent" («Что дано на время»), decided by the owner on 2026-12-24 (D_campaign_arc).**
The river lends the ground, the Council the crown, the old towns their young families. When a thing is
only lent to you, to whom do you give it back? The answer, in Sarhavel: you pass it on. Each mission from
2 on has one turn, announced before it happens. How the missions follow from one another is in
`campaign-arc.md`.

**1. Naveth, "First Furrow" (Навеф, «Первая борозда»).** The Council lends a reed crown and a strip of
unfarmed floodplain to a steward it does not yet know, and asks a modest thing: let people live there,
and let the granary carry them through a flood. Tavela ties the letter herself because she grew up
nearby. Tulven ferries the steward in and stays "until the water goes". Nelimu, on her first posting,
counts everything twice. By the end a place that was a strip of mud has a name people use, and the
Council has learned that this steward can be trusted with more than a hamlet.

**2. Soku Bend, "Clay and Reed" (Излучина Соку, «Глина и тростник»).** The Council stops paying the wages:
a town has to pay its own way, with clay, reed, taxes and a Steward's Hall. Tavela's letters turn drier,
as they do when rings are involved. The reed crown gets its first knots, and Nelimu discovers that a
knot on a cord is also somebody's clean water. Tulven complains about clay dust and learns every
potter's name. Naveth cooks in borrowed pots and sends an order once a year; at the turn of the mission ten
families come from Naveth, where it has grown tight. The valley gains its first town that owes nobody
anything.

**3. Tehal, "The Keepers' Hill" (Техал, «Холм Хранителей»).** For the first time the people themselves
ask: the families who are going to Tehal want shrines to Ummelu and Kesti, and a stair to read the river.
The steward ties a founding vow, the first promise of the steward's own choosing, and Tavela allows
herself two sentences on what a promise costs. The turn is a low flood in the middle of the work: stone
or supper this year. When the Marker Stair is finished the whole valley reads the coming flood a little
better. Tulven, who never trusted anything but his own eye on the water, walks down the new steps and
says nothing for once.

**4. Dalmuth, "The Road-Keeper's Port" (Дальмут, «Пристань Смотрителя дорог»).** Poor soil, rich
neighbours: Dalmuth lives by what passes through it. The letters change direction, because now the
Council asks the steward for goods and the Kept Word begins to count kept and broken promises. Tavela
says it plainly: it is her turn to ask. Dovar arrives with the trade. Tulven meets old ferry mates among
the boat crews and nearly goes back to the river; he stays, loudly undecided. The valley's towns begin to
depend on one another, and a share of this town's tax now starts new ones, as the Council's allowance
once started Naveth. At the turn Orrin Marsh asks for grain that Dalmuth has to buy first.

**5. Orrin Marsh, "Thin Water" (Орринская топь, «Малая вода»).** The river gives little here, and the
town learns to keep a year in store and to buy grain before a thin flood, not after it. Thin years are
told as tight belts and shared granaries, never as hunger shown on screen. The turn is a second empty
year, when the neighbour who sells grain has only half as much. Nehiru the Rememberer arrives, and with
him the valley's habit of looking back. Tavela's letters grow shorter; she mentions, as a fact about
cords, that Nelimu's knots are now tighter than her own. Nelimu stops counting twice.

**6. Kurem-Dovar, "The Copper Hills" (Курем-Довар, «Медные холмы»).** A craft town with almost no fields:
copper, tools, name cords, the School of cords and the Sun Needle. The valley gets its tools from here,
and its first truly fine houses. At the turn the boats with the food cannot pass the narrows, which is
why the Council promises a gate. Nelimu is asked to teach a season at the School of cords and finds she
has pupils of her own. Tulven dislikes hills on principle, because nothing in them flows, and says so at
every chance. Tavela asks, in her one personal sentence, whether copper needles are kind to old fingers.

**7. Ummel Narrows, "The Water Gate" (Уммельская теснина, «Водные врата»).** Where the river squeezes
between cliffs the floods run wild, and the Council has promised the boat towns a gate that greets every
boat. This is Tulven's home water: here his lines carry weight, because he knows where the river goes
when it is angry, and the town learns to build above that line; at the turn, with the gate half built,
the river shows it. The year limit is the Council's own promise to others, told as a promise and counted
calmly by Nelimu, never as a threat to the steward. The valley gains a safe passage for its trade.

**8. Sarhavel, "The Crown" (Сархавель, «Венец»).** The Council calls the steward to the capital for one
last work: the Crown of the Oruvel, raised so that the valley remembers the people who built it. For the
first time Tavela is not a voice from far away but a neighbour, across the water: the town rises on the
far bank, which the old city never had the hands to build on. At the turn the seven earlier towns write
one after another, each with one thing to ask and its name cord for the Crown, and in the same season
Tavela hands her cords to Nelimu, who becomes the Council's Knot-Tier and ties the letters from then on.
Tulven is offered the ferry at the capital's landing and takes it, on the understanding that he will
leave when the water goes; he stays the voice of the game to its last letter. The reed crown, lent in
Naveth and frayed by eight towns, is not taken back. The Council asked the river when it should be
returned, and the river is silent; so a new one has been plaited, because a ninth place has asked for a
steward. The last thing the player does is tie that steward's bundle. The letter ends on a small joke,
not on a speech.

What changes, in one line each: the valley goes from full old towns to eight living ones tied by trade
and promises, and can start a ninth by itself; Tavela goes from keeping every knot herself to letting
them go; Nelimu from counting to keeping; Tulven from passing through to belonging, without ever
admitting it.

## 6. What the story never does

- No war, raid, enemy, rival steward, traitor or villain. No conquest, no weapons, no soldiers.
- No cruelty. No death by violence, hunger, fire, sickness or neglect; such families leave. The one exception
  (D_families_and_ages): the old of a town die in peace. It is said once a year, by the Chronicler, as names tied
  into the cord; never a body, a grave, a reason or a word on what comes after. A fire line always says that people are safe, because in the rules they are.
- No punishment by a Keeper, no omen, no prophecy, no chosen one. The Keepers ask their three questions
  and nothing more (PRD FR-RELG-04).
- No blame, mockery or sarcasm aimed at the player, and no surprise the player could not see coming.
- No threat and no deadline drama. The two year limits are promises the Council made to others.
- No words in the steward's mouth, no name, gender, face or past for the steward, no romance plot.
- No real proper name: no historical person, people, ruler, god or place, and no name from another
  work. Every name is invented here and goes through the naming check.
- No borrowed voice: no narrator, catchphrase, briefing formula or message wording of any existing game,
  film or book, and no imitation of a known performer.
- No interface language and no explanation of controls.
- No numbers in voiced event lines, and nothing a balance change could make false.
- No cliffhanger and no cut-scene that takes the town out of the player's hands. A line never pauses
  the game and never blocks input.
- No lecture. The story does not teach history, because this valley has none but its own.

## 7. Originality checklist, applied to this batch

The batch is the four files of `docs/story/` and the `storyNames` entries of `docs/naming-list.json`.
The answers were written by the same AI coding assistant that wrote the texts, so this is not an
independent review, and the owner has not signed it. It read this repository only.

| # | Question | Answer |
|---|---|---|
| 1 | Made in this project, or by a logged tool or allowed licence? | Yes. Written in this repository with an AI coding assistant, from the PRD's setting and the mission 1 data. No text of any other work was consulted. |
| 2 | Origin record exists and validates? | Not applicable yet. These are documents, not shipped files. A record is owed when the lines enter the text catalogues (the existing `text.catalogue_*` records cover those files) and one per voice file when audio is rendered (`voice-direction.md`, section 5). |
| 3 | If generated: no game, studio, artist or soundtrack named; no other game's material as input? | No generating tool for images, audio or voice was used. The casting brief for the future voice tool names no person, character, game or studio and forbids imitating a real voice. |
| 4 | Every name invented here and on the naming-check list? | Three new personal names (Tavela, Tulven, Nelimu), six reserve names, one new office title and nine proposed Russian forms are in `docs/naming-list.json` under `storyNames`, each marked "not yet checked by the owner". The three names and the six reserves had one English search each and the three names one combined Russian search: no exact match. That is a first pass, not clearance. The proposed Russian forms were not searched. Added on 2026-12-24 with D_campaign_arc: one place name and four terms, marked the same way and not searched. |
| 5 | Numbers are tunables in data with a note? | The story adds no rule number. Spoken numbers are mission 1's two goal figures, read from `mission.json`; if they change, the letter changes. Thresholds the script needs (when funds count as low, how often a line may repeat) are named as tunables to be set in data, not fixed here. Audio targets in `voice-direction.md` are production settings, not game rules. |
| 6 | Interface layout and wording from PRD section 9? | The documents add no screen. The proposal for a fourth volume slider and for subtitles is a change to FR-AUD-01 and section 9 that needs the owner's decision before anyone builds it. |
| 7 | Passes the style rules and reads like the rest of the set? | Checked against PRD 5.3 and section 4 above. Lengths were counted by script: the letter has 63 Russian words, every event line 11 to 22. Known mismatch with the set: the briefing now in the catalogue says «ты» and «вручает»; this script says «вы» and "lends" (review item O-11). |
| 8 | All text in the Russian catalogue with plural forms? | Not yet, by design: another line of work adds the keys, and these files are the source they are aligned to afterwards. No line here needs a plural form, because no event line carries a number. |
| 9 | Does the structure come from this game's pillars and not from one particular game? | A council's letter at the start of a mission and spoken news of town events are conventions shared across the genre. What is specific here is derived from this setting: letters are knotted cords read aloud, and the three speakers are split by how they know the town (distance, sight, count). No particular game's structure was used as a model. If the owner sees a resemblance the author did not, the device is cheap to change, since it lives in these documents only. |
