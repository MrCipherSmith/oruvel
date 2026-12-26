# Naming check, round 1

Roadmap task M0-30, requirement FR-ORG-06. Date: 2026-12-23. Source checked: `docs/planning/prd.md` (rev 2).

This is a first pass with one or two web searches per name. It is not legal clearance and it did
not query any trademark register. Renames are the owner's decision: the first pass changed nothing
in the PRD. The owner's decision and the renames that followed are in "Round 1 outcome".

## Result

The generated counts show the list as it stands now, after the round 1 renames. At the first pass,
before any rename, they read: 217 listed, 160 generic, 57 checked, 25 clear, 22 weak collisions,
10 collisions, 0 not checked.

<!-- counts:begin -->
| Listed | Generic, no check | Checked | Clear | Weak collision | Collision | Not checked |
|---|---|---|---|---|---|---|
| 219 | 157 | 62 | 37 | 25 | 0 | 0 |
<!-- counts:end -->

At the first pass six name roots collided and needed a rename. They covered ten rows of the
table, because the river name also sat in the people's name, a monument and an alternate title,
and Dovar's epithet was repeated in a mission title. All six are replaced; the old names are kept
below as history.

| Name | Why it collides | Top proposal |
|---|---|---|
| **Oruma** (river), with Orumi, Crown of the Oruma, "Oruma Rising" | A real community and people with their own language in the Niger Delta, Nigeria | **Oruvel / Орувель** |
| **Kesh**-Dovar (mission 6 town) | An ancient Sumerian city and cult centre, a Sikh article of faith, and peoples and empires in well-known fiction and games | **Kurem-Dovar / Курем-Довар** |
| **Anshe** at the Sea-Mouth (trade partner) | The sun god of a people in World of Warcraft, also written Anshe | **Onshel / Оншель-у-Устья** |
| **Pesh** Kalun (trade partner) | The self-name of a living indigenous people of Honduras | **Pevu Kalun / Певу-Калун** |
| **Wayfinder** (Trade counsellor, mission 4 title) | The title of a 2024 game whose heroes are called Wayfinders | **the Keeper of Roads / Смотритель дорог** |
| **He of the Thousand Hands** (Dovar), "Thousand Hands" (mission 6 title) | The standing epithet of the Thousand-Armed Avalokiteshvara of living Buddhism | **He Who Fills the Jars / Наполняющий кувшины**; mission title **The Copper Hills / Медные холмы** |

The five names the consistency review listed: Kesh and Oruma collide; Wayfinder collides;
Silt and Orrin are weak collisions and can stay.

At the first pass these names occurred only in documents (`README.md`, `docs/planning/prd.md`,
`roadmap.md`, `summary-ru.md`, `consistency-report.md`); no code, data or asset used them, so the
rename cost a text edit.

## Round 1 outcome

Date: 2026-12-23. Decision: D_names_round1 in `docs/planning/decisions.md`. The owner chose the
first proposal for each of the six roots. Each replacement, and each form derived from it, was
searched before it was applied, in English and in Russian, with the same method and the same
limits as the first pass. No replacement had an exact match, so none was swapped for another
proposal.

| Old name | Old Russian | New name | New Russian | Search result for the new name |
|---|---|---|---|---|
| Oruma (river) | Орума | **Oruvel** | Орувель | clear: no exact match for "Oruvel" or «Орувель»; near-misses Orivel (a role-playing character sheet) and the Oruvek Basin of a user-made world |
| Orumi (people) | орумцы | **Oruveli** | орувельцы | clear: no exact match; «орувельцы» in a combined query, no match |
| Crown of the Oruma | Венец Орумы | **Crown of the Oruvel** | Венец Орувели | clear by the river name; not searched separately |
| "Oruma Rising" (alternate title) | Орума поднимается | **"Oruvel Rising"** | Орувель поднимается | clear by the river name; not searched separately |
| Kesh-Dovar | — | **Kurem-Dovar** | Курем-Довар | clear: no exact match for "Kurem" or «Курем»; near-misses Kürüm (a neighbourhood in Turkey), kurum / «курум» (a landform) and Kurum (a Gutian ruler of Sumer) |
| Anshe at the Sea-Mouth | Анше-у-Устья | **Onshel at the Sea-Mouth** | Оншель-у-Устья | clear: no exact match for "Onshel" or «Оншель» |
| Pesh Kalun | Пеш-Калун | **Pevu Kalun** | Певу-Калун | weak collision: no match for the phrase in either language; "pevu" is a Swahili adjective stem ("ripe, mature"), and Peve (Pévé) is a living people of Chad and Cameroon, one letter away |
| Wayfinder (Trade counsellor) | — | **Keeper of Roads** | Смотритель дорог | clear: no game, deity or title with the exact phrase; «Смотритель дорог» returns only road-maintenance jobs |
| "The Wayfinder's Port" (mission 4) | Пристань Путеводителя | **"The Road-Keeper's Port"** | Пристань Смотрителя дорог | clear: no game character or title "Road-Keeper"; the Russian form was not searched separately |
| He of the Thousand Hands (Dovar) | — | **He Who Fills the Jars** | Наполняющий кувшины | clear: no exact match in English or Russian |
| "Thousand Hands" (mission 6) | Тысяча рук | **"The Copper Hills"** | Медные холмы | weak collision: ordinary words; no work with this title; one region of this name in a user-made tabletop world; real places called Copper Hills were not searched for |

Full evidence with links is in the table "All names" below, in the rows of the new names.

Notes on the forms:

- «Орувель» is declined as a feminine noun: «вдоль Орувели», «Венец Орувели». The people are
  "the Oruveli" / «орувельцы».
- The partner's Russian name keeps the structure it had: «Оншель-у-Устья».
- «Курем-Довар» and «Наполняющий кувшины» are recorded here only. The PRD gives no Russian forms
  for mission towns or for Keeper epithets.
- The counsellor is "the Keeper of Roads" in running text, like "the Keeper of Hands". The mission
  title uses the short form "Road-Keeper". Neither is one of the four Keepers (Хранители); the
  Russian «Смотритель» keeps the two apart.
- "The Road-Keeper's Port" was listed as generic at the first pass. It was searched in this
  round and now has a result, so the generated counts show one generic name fewer and one checked
  name more.

Applied in: `docs/planning/prd.md` (text, catalogue tables, Appendix A rows A15 to A20),
`docs/planning/roadmap.md`, `docs/planning/summary-ru.md`, `README.md`, `docs/naming-list.json`
and the fixture of `tools/origin-check/src/list-names.test.ts`. The old names remain, as quotations
of what was checked, in this file, in `docs/planning/decisions.md`, in finding n-08 of
`docs/planning/consistency-report.md`, in question Q10 of the PRD and in task M0-30 of the roadmap.
No code, data or asset used an old name.

One point for the owner. **Pevu Kalun** passes this check's rule, but its nearest neighbour is again
the name of a living people (Peve), which is the kind of echo the rename was meant to remove. If
that matters, the next proposals are Veshu Kalun / Вешу-Калун and Kalun Wells / Колодцы Калуна.

Still open after round 1:

- Knots and vows were not searched (decision 9 below); FR-ORG-06 lists them. Planned for round 2
  (M3-31) unless the owner confirms that they are ordinary words.
- The PRD gives no Russian forms for the eight mission towns (decision 10). Four have one and were
  searched: «Курем-Довар» (round 1) and, on 25 December 2026, «Навеф», «Техал», «Излучина Соку» (below).
  The other four towns have no Russian form yet.
- No trademark register, application store, game store, domain name or social-network handle was
  checked, for the old names or the new ones.
- Decisions 7 (title and its Russian spelling), 8 (optional renames of weak collisions) and 11
  (who approves renames) are not decided.
- The searches of this round have the limits listed under "Limits": one or two queries per name,
  result summaries only, a US-based search tool with thin Russian results.

### Names of the three own chains (24 December 2026)

Decision D_goods_own_chains replaced two goods and two buildings and added one of each (PRD 8.1
to 8.3; Appendix A, rows A21 to A23). This was not a naming round and no name collided; the names
that left (Fowl, Fowler's hide, Jewellery, Jeweller) were generic and are noted in
`docs/naming-list.json` under `replaced`. Every new name was searched before it was written into
the PRD, in English and in Russian, with the method and the limits of the first pass. Seven
queries, each holding nothing but the name (one with the words "building name" added).

| New name | Russian | Result |
|---|---|---|
| Silt (good) | Ил | generic, not searched: an ordinary noun; the note on the one-word title "Silt" is in the row of the game's title |
| Dried fish (good) | Вяленая рыба | generic, not searched: ordinary words |
| **Name cords** (good) | Именные шнуры | clear: no exact match in either language |
| **Silt yard** (building) | Иловый двор | weak: no name collides; in technical Russian «иловые площадки» are the sludge beds of a sewage works |
| **Drying floor** (building) | Сушильня | clear: ordinary English phrase; the Russian word is ordinary and was not searched |
| **Name-cord workshop** (building) | Мастерская именных шнуров | clear: no exact match in either language |

One point for the owner: the Russian «Иловый двор». It passes the check, and in a game called
«Ил и Солнце» it reads as river silt. If the echo of the technical word is unwelcome, the next
proposal is «Двор сборщиков ила» (not searched).

The generated counts changed with it: 219 listed (217 before), 157 generic (159), 62 checked (58).

### Russian forms of three towns, and words shown as names (25 December 2026)

Findings O-1 and O-2 of `docs/m1/originality-review-1.md`.

**Russian town names.** «Навеф», «Техал» and «Излучина Соку» had never been searched. Each was searched
twice with the web search tool, with nothing but the name, or the name and the kinds of thing looked
for; only the result titles, addresses and summaries were read. The evidence is in the rows of Naveth,
Tehal and Soku Bend under "All names".

| Query | Result |
|---|---|
| «Навеф» | no exact match; near-misses «Наве», «Навь», «Неф» |
| Навеф игра город бренд | no match |
| «Техал» | no exact match; near-misses Tekmal, Tehkal, Thal |
| Техал игра город бренд | no match |
| «Излучина Соку» | no exact match; near-miss the river Sok |
| Соку деревня река населённый пункт игра «Соку» | no village or game «Соку»; near-misses the river Sok, Сокоч, Сокулук |

Verdicts stay as they were: Naveth and Tehal clear, Soku Bend weak. None of the three Russian forms
brings a collision of its own. The limits of the first pass apply ("Limits" below).

**Words shown as names.** The catalogues show these as names of services, moods, work sectors and
ground. They are ordinary words in their ordinary meaning, and are listed in `docs/naming-list.json`
under `shownWords`. They are outside the generated counts, which follow the PRD. The two services
built on listed names were searched once each on 25 December 2026 («Учение в Школе шнуров», «Лечение в
Доме исцеления»): no game, work or institution of either name.

| Kind | English | Russian | Note |
|---|---|---|---|
| service | Fire watch | Пожарный дозор | ordinary words, not searched |
| service | Clean water | Чистая вода | ordinary words, not searched |
| service | Healing | Лечение | ordinary words, not searched |
| service | Building care | Уход за постройками | ordinary words, not searched |
| service | Learning | Учение | ordinary words, not searched |
| service | Music | Музыка | ordinary words, not searched |
| service | Tales | Сказы | ordinary words, not searched |
| service | Worship | Почитание Хранителей | ordinary words, not searched |
| service | School of cords learning | Учение в Школе шнуров | built on the listed name School of cords; the Russian phrase searched 2026-12-25, no match |
| service | House of healing care | Лечение в Доме исцеления | built on the listed name House of healing (weak collision); the Russian phrase searched 2026-12-25, no match |
| mood step | Grumbling | Ропот | ordinary words, not searched |
| mood step | Uneasy | Тревога | ordinary words, not searched |
| mood step | Calm | Покой | ordinary words, not searched |
| mood step | Content | Довольство | ordinary words, not searched |
| mood step | Joyful | Радость | ordinary words, not searched |
| labour sector | Water and food | Вода и еда | ordinary words, not searched |
| labour sector | Safety and health | Безопасность и здоровье | ordinary words, not searched |
| labour sector | Storage and trade | Склады и торговля | ordinary words, not searched |
| labour sector | Raw materials | Сырьё | ordinary words, not searched |
| labour sector | Workshops | Мастерские | ordinary words, not searched |
| labour sector | Administration | Управление | ordinary words, not searched |
| labour sector | Learning and leisure | Учение и досуг | ordinary words, not searched |
| labour sector | Worship | Почитание | ordinary words, not searched |
| labour sector | Monument works | Большие стройки | ordinary words, not searched |
| terrain | Open land | Открытая земля | ordinary words, not searched |
| terrain | Floodplain | Пойма | ordinary words, not searched |
| terrain | Rock | Скала | ordinary words, not searched |
| terrain | Dune | Дюна | ordinary words, not searched |
| terrain | Marsh | Топь | ordinary words, not searched |

### Replaced names and why

The rows of the first pass for the names that left the PRD, as they stood before the rename.

| Old name | Old Russian | Evidence | Proposals at the first pass |
|---|---|---|---|
| Oruma Rising | Орума поднимается | No work with this title, but it contains the river name. Oruma is a real community and a real people with their own language in the Niger Delta (Bayelsa State, Nigeria); the village is known from the oil-spill case of Nigerian farmers against Shell (Hague Court of Appeal, 2021). [Oruma language](https://www.wikiwand.com/en/articles/Oruma_language); [Oruma in Nigeria (Joshua Project)](https://joshuaproject.net/people_groups/14225/); [Nigerian farmers hail Shell ruling (Al Jazeera)](https://www.aljazeera.com/news/2021/1/31/nigerian-farmers-hail-shell-ruling-but-future-remains-uncertain). The Russian query «Орума» returns the same people and village. | Follows the river: "Oruvel Rising" / «Орувель поднимается», or drop this alternate. |
| Oruma | Орума | Oruma is a real community and a real people with their own language in the Niger Delta (Bayelsa State, Nigeria); the village is known from the oil-spill case of Nigerian farmers against Shell (Hague Court of Appeal, 2021). [Oruma language](https://www.wikiwand.com/en/articles/Oruma_language); [Oruma in Nigeria (Joshua Project)](https://joshuaproject.net/people_groups/14225/); [Nigerian farmers hail Shell ruling (Al Jazeera)](https://www.aljazeera.com/news/2021/1/31/nigerian-farmers-hail-shell-ruling-but-future-remains-uncertain). The Russian query «Орума» returns the same people and village. | Rename the river. 1) **Oruvel / Орувель** (people: Oruveli / орувельцы); 2) **Orumeth / Орумет** (Orumethi / орумецы); 3) **Ossuma / Оссума** (Ossumi / оссумцы). Oruvel had its own search, Orumeth and Ossuma a combined one; no exact match. |
| Orumi | орумцы | Derived from the river name; the query "Orumi" itself returns the Oruma language. Oruma is a real community and a real people with their own language in the Niger Delta (Bayelsa State, Nigeria); the village is known from the oil-spill case of Nigerian farmers against Shell (Hague Court of Appeal, 2021). [Oruma language](https://www.wikiwand.com/en/articles/Oruma_language); [Oruma in Nigeria (Joshua Project)](https://joshuaproject.net/people_groups/14225/); [Nigerian farmers hail Shell ruling (Al Jazeera)](https://www.aljazeera.com/news/2021/1/31/nigerian-farmers-hail-shell-ruling-but-future-remains-uncertain). The Russian query «Орума» returns the same people and village. | Follows the river: Oruveli / орувельцы. |
| Crown of the Oruma | Венец Орумы | Contains the river name. Oruma is a real community and a real people with their own language in the Niger Delta (Bayelsa State, Nigeria); the village is known from the oil-spill case of Nigerian farmers against Shell (Hague Court of Appeal, 2021). [Oruma language](https://www.wikiwand.com/en/articles/Oruma_language); [Oruma in Nigeria (Joshua Project)](https://joshuaproject.net/people_groups/14225/); [Nigerian farmers hail Shell ruling (Al Jazeera)](https://www.aljazeera.com/news/2021/1/31/nigerian-farmers-hail-shell-ruling-but-future-remains-uncertain). The Russian query «Орума» returns the same people and village. | Follows the river: "Crown of the Oruvel" / «Венец Орувели». |
| He of the Thousand Hands | — | "Thousand hands" is the standing epithet of a venerated figure of living Buddhism: the Thousand-Armed Avalokiteshvara (Sahasrabhuja, "one with a thousand hands"; Senju Kannon; Thousand-Hand Guanyin). [Sahasrabhuja (Encyclopedia of Buddhism)](https://encyclopediaofbuddhism.org/wiki/Sahasrabhuja); [Thousand-armed and Thousand-eyed Avalokiteshvara (Yale MAVCOR)](https://mavcor.yale.edu/conversations/object-narratives/thousand-armed-and-thousand-eyed-avalokiteshvara). No exact match for the phrase "He of the Thousand Hands". | Rename the epithet. 1) **He Who Fills the Jars** / «Наполняющий кувшины»; 2) **He of the Counting Cords** / «Хозяин счётных шнуров»; 3) **Master of Every Craft** / «Мастер всех ремёсел». These are descriptive phrases and were not searched. "He of the Open Hand" was tried and dropped: [Korada, the Open Hand of Harmony](https://pathfinderwiki.com/wiki/Korada) is a deity of the Pathfinder tabletop game. |
| Kesh-Dovar | — | Kesh is (1) an ancient Sumerian city and cult centre of the goddess Ninhursag, a river-valley town of exactly the kind this game is about; (2) a Sikh article of faith; (3) the valley people of Ursula K. Le Guin's novel "Always Coming Home"; (4) the Empire of Great Kesh in Raymond Feist's Midkemia books and the game "Betrayal at Krondor"; (5) a planet in Star Wars; (6) the old name of the city of Shahrisabz. [Kesh (Sumer)](https://www.wikipedia.org/wiki/Kesh_(Sumer)); [Kesh (disambiguation)](https://en.wikipedia.com/wiki/Kesh_(disambiguation)); [Kesh (Sikhism)](https://www.wikiwand.com/en/Kesh_(Sikhism)); [Great Empire of Kesh](https://betrayal.fandom.com/wiki/Great_Empire_of_Kesh?oldid=6226); [Keš (Encyclopaedia Iranica)](https://www.iranicaonline.org/articles/kes/). Not searched: in Russian «Кеш» also reads like «кеш/кэш» (cash, cache). | Rename the first half. 1) **Kurem-Dovar / Курем-Довар**; 2) **Havesh-Dovar / Хавеш-Довар**; 3) **Dovar-under-the-Hills / Довар-под-Холмами**. Kurem and Havesh had one search each with no exact match. |
| Thousand Hands | Тысяча рук | The mission title repeats Dovar's epithet. "Thousand hands" is the standing epithet of a venerated figure of living Buddhism: the Thousand-Armed Avalokiteshvara (Sahasrabhuja, "one with a thousand hands"; Senju Kannon; Thousand-Hand Guanyin). [Sahasrabhuja (Encyclopedia of Buddhism)](https://encyclopediaofbuddhism.org/wiki/Sahasrabhuja); [Thousand-armed and Thousand-eyed Avalokiteshvara (Yale MAVCOR)](https://mavcor.yale.edu/conversations/object-narratives/thousand-armed-and-thousand-eyed-avalokiteshvara). No exact match for the phrase "He of the Thousand Hands". | Rename with the epithet. 1) **The Copper Hills** / «Медные холмы»; 2) **Every Hand at Work** / «Все руки при деле»; 3) **Full Jars** / «Полные кувшины». Descriptive phrases, not searched. |
| Anshe at the Sea-Mouth | Анше-у-Устья | An'she, also written Anshe, is the sun god of the tauren in World of Warcraft; a sun deity in a game titled after the sun is the wrong echo. "Anshe" ("people of") also opens the names of many synagogues. [An'she (Warcraft wiki)](https://warcraft.wiki.gg/wiki/An%27she); [Anshe (Wikipedia)](https://en.wikipedia.org/wiki/Anshe). | Rename. 1) **Onshel at the Sea-Mouth / Оншель-у-Устья**; 2) **Ashumel / Ашумель-у-Устья**; 3) **Inveshe / Инвеше-у-Устья**. One combined search, no match for any of the three. |
| Pesh Kalun | Пеш-Калун | The exact phrase has no match, but Pesh (also Pech) is the self-name of a living indigenous people of Honduras and of their endangered language: [Pech people](https://EN.wikipedia.com/wiki/Pech_people); [Pech (Minority Rights Group)](https://minorityrights.org/communities/pech/); [Pesh living dictionary](https://livingdictionaries.app/pesh/about). "Kalun" alone: only a mountain name in Iran. | Rename the first word. 1) **Pevu Kalun / Певу-Калун**; 2) **Veshu Kalun / Вешу-Калун**; 3) **Kalun Wells / Колодцы Калуна**. One combined search for Pevu and Veshu, no exact match. |
| Wayfinder | — | "Wayfinder" is the title of a 2024 action role-playing game by Airship Syndicate, whose heroes are called Wayfinders, and of smaller games: [Wayfinder (video game)](https://en.wikipedia.org/wiki/Wayfinder_(video_game)). Here it is a counsellor's title and part of mission 4's title. Language note, not from a search: the Russian «Путеводитель» means a guidebook, not a person. | Rename the role. 1) **the Keeper of Roads** / «Смотритель дорог» (mission 4: "The Road-Keeper's Port" / «Пристань Смотрителя дорог»); 2) **the Road-Reader** / «Знаток дорог»; 3) **the Route-Teller** / «Путевой старшина». One search for the first two, no match; avoid "Roadwarden", which is a 2022 game: [Roadwarden](https://www.wikipedia.org/wiki/Roadwarden). |
| The Wayfinder's Port | Пристань Путеводителя | Listed as generic at the first pass and not searched; it contained the counsellor's title. | |

## The title

- **English, "Silt and Sun": keep.** No work with this title was found. "Silt" alone is a 2022
  underwater puzzle game by Spiral Circus; a one-word title in a different genre does not block a
  three-word title, but it is the reason the result is "weak" and not "clear".
- **Russian, «Ил и Солнце»: keep, with «Солнце и ил» as the fallback.** No work with either title
  was found. A leading «Ил» is also the Ilyushin aircraft designation, and «Ил-2 Штурмовик» is a
  flight-simulator series that is still being released. Does it matter? Only a little: the
  aircraft are always written with a number («Ил-2», «Ил-76»), and «Ил и Солнце» reads as two
  nouns joined by «и». The risk is a passing wrong association in the first second and poor
  search results for the bare word «Ил», not confusion with another product. «Солнце и ил» has no
  such reading and is equally free; choose it if the game is ever published in a Russian store,
  where the first word of a title carries more weight.
- Spelling note: in Russian titles only the first word is normally capitalised («Ил и солнце»).
  The capital in «Солнце» is correct only if the star is meant as a proper name. Either is
  defensible; choose one and use it everywhere.
- The alternates: "The Reed Crown" / «Тростниковый венец» is clear. "Oruma Rising" fell with the
  river name and is now "Oruvel Rising".

## Decisions for the owner

Items 1 to 6 were decided on 2026-12-23 (D_names_round1): the first proposal in each case. They are
kept as written at the first pass. Items 7 to 11 are open.

1. **River name.** Rename Oruma (proposals: Oruvel, Orumeth, Ossuma). The people's name, the
   Crown monument and the alternate title follow it.
2. **Kesh-Dovar.** Rename the first half (Kurem-Dovar, Havesh-Dovar, Dovar-under-the-Hills).
3. **Anshe at the Sea-Mouth.** Rename (Onshel, Ashumel, Inveshe).
4. **Pesh Kalun.** Rename the first word (Pevu Kalun, Veshu Kalun, Kalun Wells).
5. **Wayfinder.** Rename the counsellor and mission 4's title (the Keeper of Roads, the
   Road-Reader, the Route-Teller). The Russian «Путеводитель» should change in any case: it means
   a guidebook, not a person.
6. **Dovar's epithet and mission 6's title.** Replace "Thousand Hands" in both.
7. **Title.** Confirm "Silt and Sun"; choose «Ил и Солнце» or «Солнце и ил», and the spelling of
   «Солнце» / «солнце» (roadmap O-02, PRD Q3).
8. **Weak collisions with an optional rename.** Each is acceptable as it stands; say if any
   should change: Dalmuth (near the card game "The Great Dalmuti"), Orrin Marsh (a given name and
   minor game characters), Karsh Heights (a surname and a game character), Soku Bend (a small
   Niger Delta community, like Oruma), month 4 «Грязник» (a real folk name for October),
   the season "Gathering" in English, "Council of Banks" in English (reads as financial banks),
   "House of healing" (echoes "The Lord of the Rings").
9. **What counts as a name.** This round treats knots, vows, strands, flood strengths, most
   counsellor roles and five mission titles as ordinary words in their ordinary meaning and did
   not search them. FR-ORG-06 lists knots and vows among the names to search. Confirm this
   reading, or ask for them to be searched in round 2 (M3-31).
10. **Russian forms of the eight mission towns.** The PRD gives none, so none were checked. They
    are needed before round 2.
11. **Who approves renames** (roadmap O-03). This round was done by an agent with web search;
    the owner confirms.

## Method

1. `tools/origin-check/src/list-names.ts` lists the names. It reads the catalogue tables of the
   PRD by their header cells (title candidates, Keepers and their epithets, months, vows, knots,
   goods, buildings, housing tiers, walker roles, monuments, campaign towns and mission titles,
   trade partners), prose of the form `**English** (Русский)` (seasons, flood strengths, strands,
   the Kept Word, the Almanac) and the counsellor list of FR-COUN-03.
2. Names that live in prose the script cannot read are in `docs/naming-list.json` under `added`.
   They are marked **(H)** in the table: the alternative title order, the river, the people, the
   Keepers as a term, the Sea-Mouth, the Council of Banks, Reckoning, Reading of the Marker, Year
   Ring, Herald, Valley Map, Open Valley, founding vow, the three work trades, the three
   difficulty presets and the two monuments removed from 1.0. The script fails if a hand-added
   name no longer occurs in the PRD.
3. The same file marks names as generic. Goods, buildings, housing tiers, walker roles, knots,
   vows, strands, flood strengths, work trades and difficulty presets are generic by category,
   and so are the listed month names, role titles and mission titles made of ordinary words.
   Eleven coined compounds inside those categories are searched all the same (Tally cords, Works
   lodge, School of cords, Turn-back post, Story court, House of healing, Steward's Hall, and since
   D_goods_own_chains Name cords, Name-cord workshop, Silt yard, Drying floor).
4. Every other name was searched once or twice with the web search tool: the name in quotation
   marks, or the invented stem of a compound name ("Kesh" for Kesh-Dovar), with a word such as
   "game", "name" or "place" where the bare name returned noise. The title candidates and the
   river name were searched in English and Russian; «грязник» and «первовод» were searched in
   Russian. A few descriptive names shared one query (the two epithets of Ummelu and Kesti with
   "Reading of the Marker"; "Story court" with "Turn-back post"). No query contained anything
   but the names themselves.
5. Classification. **Clear:** no exact match, or near-misses only. **Weak collision:** an
   ordinary word, a rare surname, an obscure or distant use; acceptable with a note.
   **Collision:** an existing game, brand, deity, place or people with real recognition; rename.
6. Each replacement proposal that is an invented word had one search, alone or together with
   the other proposals for the same name. Proposals that are descriptive phrases, and all
   optional alternatives for weak collisions, were not searched and say so.
7. The results are stored in `docs/naming-list.json` under `results`; the table below and the
   counts above are generated from it by `npx tsx tools/origin-check/src/list-names.ts --write`,
   which fails if a name that needs a check has no result.

## Limits

- One or two searches per name. A clean result means "nothing found in the first results", not
  "free to use".
- The search tool returns result titles, URLs and a summary. The pages themselves were not
  opened, so the evidence is as strong as those summaries. URLs are given as the tool returned
  them; some are mirrors of Wikipedia.
- The search tool is US-based. Russian-language results were thin, and no Russian search engine
  was used. The Russian forms of the four Keeper names were searched in one combined query (no
  match); «Игла Солнца», «Мерная лестница» and the other Russian monument and building names
  were not searched separately.
- Not checked at all: trademark registers, application stores and game stores, domain names,
  social-network handles.
- Not searched: the 160 names marked generic. Some of them are ordinary phrases that are also
  titles of unrelated works somewhere ("Open Road", "The Crown"); in their context here that was
  judged to carry no association.
- The 120 resident names and 60 bynames do not exist yet (M5-11) and belong to round 3.
- Three remarks come from knowledge of Russian and not from a search: «Кеш» reads like
  «кеш/кэш», «Путеводитель» means a guidebook, and the note on capital letters in the title.

## All names

(H) marks a name added by hand. "Russian" is "—" where the PRD gives no Russian form.

<!-- names:begin -->
| Category | Name | Russian | Result | Evidence | Proposal or note |
|---|---|---|---|---|---|
| title | Silt and Sun | Ил и Солнце | weak collision | No work titled "Silt and Sun" or «Ил и Солнце» in the results (one query each). "Silt" alone is a 2022 underwater puzzle game by Spiral Circus: [Silt (video game)](https://en.wikipedia.org/wiki/Silt_(video_game)). In Russian a leading «Ил» is also the Ilyushin aircraft designation, and «Ил-2 Штурмовик» is a flight-simulator series that is still being released: [IL-2 Sturmovik (series)](https://en.wikipedia.org/wiki/IL-2_Sturmovik_(series)). | Keep. The full phrase is free in both languages; the one-word game "Silt" is a different genre and a different title. Russian: see the decisions list («Ил и Солнце» or «Солнце и ил»). |
| title | The Reed Crown | Тростниковый венец | clear | No exact match in the results. English and Russian («Тростниковый венец») searched; only plant pages and unrelated "crown" titles came back. |  |
| title | Oruvel Rising | Орувель поднимается | clear | Not searched separately: the title is the river's new name with an ordinary word. No exact match in the results; English and Russian («Орувель») searched, one query each. Near-misses only: Orivel, a character sheet on a role-playing wiki ([Orivel](https://wiki.rpg.net/index.php/Orivel)); the Oruvek Basin of a user-made fantasy world ([Oruvek Basin](https://fables.gg/worlds/vaeloris-47oa77ci90pl/lore/oruvek-basin-lore)); Oreälven, a river in Sweden. | New in round 1 (D_names_round1); follows the river. |
| Keeper | Ummelu | Уммелу | clear | No exact match in the results. Near-misses only (Ummern, a German municipality; Umma, a Sumerian city). |  |
| Keeper | Kesti | Кести | weak collision | An ordinary Finnish word form and a rare surname; no deity, place or game: [kesti (Wiktionary)](https://en.wiktionary.com/wiki/kesti). | Acceptable. |
| Keeper | Dovar | Довар | weak collision | A verb in the extinct Dalmatian language, and one letter from the Hebrew word and name Davar; no deity, place or game: [dovar (Dalmatian)](https://kaikki.org/dictionary/Dalmatian/meaning/d/do/dovar.html). | Acceptable. |
| Keeper | Nehiru | Нехиру | clear | No exact match in the results. Near-misses only: Nihiru (an atoll in French Polynesia) and the surname Nehru, which is written «Неру» in Russian, so «Нехиру» does not read as it. |  |
| Keeper epithet | Mother of the Rising Water | — | clear | No exact match in the results. |  |
| Keeper epithet | Lady of Full Baskets | — | clear | No exact match in the results. |  |
| Keeper epithet | He Who Fills the Jars | — | clear | No exact match in the results for "He Who Fills the Jars" or for «Наполняющий кувшины» (one query each). Only pages about jars as objects came back. | New in round 1 (D_names_round1). The PRD gives no Russian form for epithets; «Наполняющий кувшины» is the form that was searched. |
| Keeper epithet | Rememberer | — | weak collision | An ordinary English word; "The Rememberer" is a 1997 short story by Aimee Bender: [The Rememberer](https://en.wikipedia.com/wiki/The_Rememberer). | Acceptable as an epithet. |
| month | Firstwater | Первовод | weak collision | Written as one word it is used by small brands (bottled water, consulting), and "of the first water" is a gem-trade idiom: [First water](https://www.wikiwand.com/en/articles/First_water); [Firstwater (product listing)](https://www.allproducts.com/uk/firstwater/). «Первовод»: no exact match. | Acceptable; the Russian name ships. |
| month | Brim | Край | generic, no check needed |  |  |
| month | Ebb | Спад | generic, no check needed |  |  |
| month | Mudfoot | Грязник | weak collision | "Mudfoot": no exact match. Russian «грязник» is a real folk-calendar name for October: [«Грязник» расскажет, какой будет зима](https://24smi.org/article/481877-griaznik-rasskazhet-kakoi-budet-zima-primety-oktia.html). In the game it names month 4, the sowing month. | Acceptable if the folk-calendar echo is wanted. If every month name should be the project's own, an invented form such as «Топень» or «Иловик» (not searched). |
| month | Sprout | Росток | generic, no check needed |  |  |
| month | Stalk | Стебель | generic, no check needed |  |  |
| month | Ear | Колос | generic, no check needed |  |  |
| month | Sickle | Серп | generic, no check needed |  |  |
| month | Thresh | Ток | generic, no check needed |  |  |
| month | Dust | Пыльник | generic, no check needed |  |  |
| vow | Open Granaries | Открытые житницы | generic, no check needed |  |  |
| vow | Lit Lamps | Негасимые лампы | generic, no check needed |  |  |
| vow | Clean Bank | Чистый берег | generic, no check needed |  |  |
| knot | Clean Cups | Чистые чаши | generic, no check needed |  |  |
| knot | Full Larders | Полные кладовые | generic, no check needed |  |  |
| knot | Tended | Присмотр | generic, no check needed |  |  |
| knot | Varied Table | Разный стол | generic, no check needed |  |  |
| knot | Good Roofs | Добрые крыши | generic, no check needed |  |  |
| knot | Fine Houses | Богатые дома | generic, no check needed |  |  |
| knot | Year in Store | Год в закромах | generic, no check needed |  |  |
| knot | Busy Hands | Занятые руки | generic, no check needed |  |  |
| knot | Black Ink | Доходный год | generic, no check needed |  |  |
| knot | Dry Feet | Сухие ноги | generic, no check needed |  |  |
| knot | Open Road | Открытый путь | generic, no check needed |  |  |
| knot | Many Crafts | Много ремёсел | generic, no check needed |  |  |
| knot | Heard | Услышаны | generic, no check needed |  |  |
| knot | Feast Days | Праздничные дни | generic, no check needed |  |  |
| knot | Lettered | Грамотные | generic, no check needed |  |  |
| knot | Sung and Told | Песни и сказы | generic, no check needed |  |  |
| knot | First Stone | Первый камень | generic, no check needed |  |  |
| knot | Standing Work | Вечный труд | generic, no check needed |  |  |
| good | Barley | Ячмень | generic, no check needed |  |  |
| good | Lentils | Чечевица | generic, no check needed |  |  |
| good | Fish | Рыба | generic, no check needed |  |  |
| good | Dates | Финики | generic, no check needed |  |  |
| good | Dried fish | Вяленая рыба | generic, no check needed |  |  |
| good | Silt | Ил | generic, no check needed |  |  |
| good | Clay | Глина | generic, no check needed |  |  |
| good | Reeds | Тростник | generic, no check needed |  |  |
| good | Flax | Лён | generic, no check needed |  |  |
| good | Sesame | Кунжут | generic, no check needed |  |  |
| good | Timber | Древесина | generic, no check needed |  |  |
| good | Copper ore | Медная руда | generic, no check needed |  |  |
| good | Blue stone | Синий камень | generic, no check needed |  |  |
| good | Resin | Смола | generic, no check needed |  |  |
| good | Mud bricks | Кирпич-сырец | generic, no check needed |  |  |
| good | Chalkstone block | Блок мелового камня | generic, no check needed |  |  |
| good | Granite block | Гранитный блок | generic, no check needed |  |  |
| good | Reed baskets | Корзины | generic, no check needed |  |  |
| good | Pottery | Посуда | generic, no check needed |  |  |
| good | Lamp oil | Ламповое масло | generic, no check needed |  |  |
| good | Barley beer | Ячменное пиво | generic, no check needed |  |  |
| good | Linen | Полотно | generic, no check needed |  |  |
| good | Tally cords | Счётные шнуры | clear | No exact match in the results. Only cord and bead products came back. |  |
| good | Copper tools | Медные инструменты | generic, no check needed |  |  |
| good | Name cords | Именные шнуры | clear | Searched on 2026-12-24 for D_goods_own_chains, in English and in Russian («именные шнуры»), one query each. No exact match. English: dictionary pages for "cord", the surname Cords and unrelated abbreviations. Russian: shop pages for cords and laces. |  |
| building | Dirt path | Тропа | generic, no check needed |  |  |
| building | Paved road | Мощёная дорога | generic, no check needed |  |  |
| building | Footbridge | Мосток | generic, no check needed |  |  |
| building | Turn-back post | Поворотный столб | clear | No exact match in the results. (searched together with "Story court"). |  |
| building | House lot | Участок | generic, no check needed |  |  |
| building | Well | Колодец | generic, no check needed |  |  |
| building | Water-carriers' station | Двор водоносов | generic, no check needed |  |  |
| building | Flood plot | Пойменный надел | generic, no check needed |  |  |
| building | Date grove | Финиковая роща | generic, no check needed |  |  |
| building | Fishing jetty | Рыбацкий причал | generic, no check needed |  |  |
| building | Drying floor | Сушильня | clear | Searched on 2026-12-24 in English, one query. No work, product or place of this name: the phrase is ordinary English (drying a floor or a building after water damage). The Russian «Сушильня» is an ordinary word and was not searched. |  |
| building | Clay pit | Глиняный карьер | generic, no check needed |  |  |
| building | Reed cutters' camp | Стан тростникорезов | generic, no check needed |  |  |
| building | Silt yard | Иловый двор | weak collision | Searched on 2026-12-24, in English and in Russian («иловый двор»), one query each. No exact match in either language. English: garden and soil pages only (silt sold by the cubic yard; [silt fence](https://Www.Wikipedia.org/wiki/Silt_fence)). Russian: no page uses the phrase, but «иловые поля» and «иловые площадки» are the sludge beds of a sewage works: [sludge fields near Kazan (Business Gazeta)](https://www.business-gazeta.ru/article/687573). | Keep. No name collides. The note is about the Russian wording only: in technical Russian «иловый» is also said of sewage sludge. In a game called «Ил и Солнце» the word reads as river silt. If the owner dislikes the echo: «Двор сборщиков ила» (not searched). |
| building | Woodcutters' camp | Стан лесорубов | generic, no check needed |  |  |
| building | Chalkstone quarry | Меловая каменоломня | generic, no check needed |  |  |
| building | Granite quarry | Гранитная каменоломня | generic, no check needed |  |  |
| building | Copper diggings | Медные копи | generic, no check needed |  |  |
| building | Basket weaver | Корзинщик | generic, no check needed |  |  |
| building | Potter's kiln | Гончарная печь | generic, no check needed |  |  |
| building | Brickyard | Кирпичный двор | generic, no check needed |  |  |
| building | Oil press | Маслодавильня | generic, no check needed |  |  |
| building | Brewery | Пивоварня | generic, no check needed |  |  |
| building | Linen loom | Ткацкая | generic, no check needed |  |  |
| building | Cord maker | Шнуровая | generic, no check needed |  |  |
| building | Coppersmith | Медник | generic, no check needed |  |  |
| building | Name-cord workshop | Мастерская именных шнуров | clear | Searched on 2026-12-24, in English and in Russian («мастерская именных шнуров»), one query each. No exact match. Nearest: craft classes for name keyrings, cord-making classes and a shop page for a pet-tag cord: [cord for a name tag (Ozon)](https://www.ozon.ru/product/shnurok-dlya-adresnika-iz-parakorda-5058443616/). |  |
| building | Granary | Житница | generic, no check needed |  |  |
| building | Goods yard | Товарный двор | generic, no check needed |  |  |
| building | Block yard | Двор блоков | generic, no check needed |  |  |
| building | Food stall | Съестная лавка | generic, no check needed |  |  |
| building | Trading court | Торговый двор | generic, no check needed |  |  |
| building | Caravan rest | Караванный привал | generic, no check needed |  |  |
| building | River dock | Речная пристань | generic, no check needed |  |  |
| building | Watch post | Дозорная вышка | generic, no check needed |  |  |
| building | Mender's yard | Двор починщиков | generic, no check needed |  |  |
| building | Healer's hut | Хижина лекаря | generic, no check needed |  |  |
| building | House of healing | Дом исцеления | weak collision | "Houses of Healing" is the infirmary of Minas Tirith in "The Lord of the Rings", and the singular names real clinics and charities: [Houses of Healing (Tolkien Gateway)](https://www.tolkiengateway.net/wiki/Houses_of_Healing). | Acceptable as a description. If the echo is unwanted: "Healers' court" / «Двор лекарей» (not searched). |
| building | Tutor's porch | Навес наставника | generic, no check needed |  |  |
| building | School of cords | Школа узлов | clear | No exact match in the results. Near-miss: a user-written fantasy "School of Entwiners" about rope magic: [School of Entwiners](https://strolen.com/viewing/3418). |  |
| building | Music stage | Помост музыкантов | generic, no check needed |  |  |
| building | Story court | Двор сказителей | clear | No exact match in the results. (searched together with "Turn-back post"). |  |
| building | Shrine | Святилище | generic, no check needed |  |  |
| building | Sanctuary | Обитель | generic, no check needed |  |  |
| building | Steward's Hall | Палата управителя | weak collision | A descriptive name used for historic dining halls of US colleges: [Steward's Hall (Davidson College)](https://digitalprojects.davidson.edu/omeka/s/college-archives-davidson-encyclopedia/page/stewards-hall). | Acceptable. |
| building | Reckoner's office | Счётная изба | generic, no check needed |  |  |
| building | Works lodge | Дом артелей | clear (English) | No exact match in the results. Only an unrelated board game called "Lodge" came back. | Mission 3 says «Дом артелей» where the list had «Дом работ»: common words, chosen by the owner (`D_mission_3_names`), the Russian form not searched again. Waits for round 2 (M3-31). |
| building | Garden bed | Цветник | generic, no check needed |  |  |
| building | Palm row | Пальмовый ряд | generic, no check needed |  |  |
| building | Plaza | Площадь | generic, no check needed |  |  |
| building | Reflecting pool | Зеркальный пруд | generic, no check needed |  |  |
| building | Standing stone | Памятный камень | generic, no check needed |  |  |
| building | Keeper's statue | Статуя Хранителя | generic, no check needed |  |  |
| housing tier | Reed shelter | Шалаш | generic, no check needed |  |  |
| housing tier | Mud hut | Мазанка | generic, no check needed |  |  |
| housing tier | Brick cottage | Кирпичный домик | generic, no check needed |  |  |
| housing tier | Courtyard house | Дом с двориком | generic, no check needed |  |  |
| housing tier | Painted house | Расписной дом | generic, no check needed |  |  |
| housing tier | Garden residence | Усадьба с садом | generic, no check needed |  |  |
| housing tier | Terrace residence | Дом с террасой | generic, no check needed |  |  |
| housing tier | Riverside manor | Речное поместье | generic, no check needed |  |  |
| walker role | Water carrier | Водонос | generic, no check needed |  |  |
| walker role | Vendor | Лавочник | generic, no check needed |  |  |
| walker role | Healer | Лекарь | generic, no check needed |  |  |
| walker role | Warden | Дозорный | generic, no check needed |  |  |
| walker role | Mender | Починщик | generic, no check needed |  |  |
| walker role | Tutor | Наставник | generic, no check needed |  |  |
| walker role | Musician | Музыкант | generic, no check needed |  |  |
| walker role | Storyteller | Сказитель | generic, no check needed |  |  |
| walker role | Shrine-keeper | Служитель | generic, no check needed |  |  |
| walker role | Reckoner | Счётчик | generic, no check needed |  |  |
| walker role | Carter | Возчик | generic, no check needed |  |  |
| walker role | Buyer | Закупщик | generic, no check needed |  |  |
| walker role | Migrant family | Переселенцы | generic, no check needed |  |  |
| walker role | Leaving family | Уходящие | generic, no check needed |  |  |
| walker role | Field hand | Полевой работник | generic, no check needed |  |  |
| walker role | Caravan | Караван | generic, no check needed |  |  |
| walker role | Trade boat | Торговая ладья | generic, no check needed |  |  |
| walker role | Fishing skiff | Рыбацкий челн | generic, no check needed |  |  |
| walker role | Work crew | Артель | generic, no check needed |  |  |
| walker role | Procession | Шествие | generic, no check needed |  |  |
| monument | Marker Stair | Мерная лестница | clear | No exact match in the results. Only stair tools of drawing software came back. |  |
| monument | Sun Needle | Игла Солнца | clear | No exact match in the results. Only craft and cosmetic needle products came back. «Игла Солнца» was not searched separately. |  |
| monument | Great Water Gate | Великие Водные Врата | weak collision | A descriptive phrase; "water gate" is an architectural term, and one real gate is translated this way: [Grote Waterpoort, "Great Water Gate" (Visit Groningen)](https://www.visitgroningen.nl/en/locations/15137983/great-water-gate). | Acceptable. |
| monument | Crown of the Oruvel | Венец Орувели | clear | Not searched separately: contains the river's new name. No exact match in the results; English and Russian («Орувель») searched, one query each. Near-misses only: Orivel, a character sheet on a role-playing wiki ([Orivel](https://wiki.rpg.net/index.php/Orivel)); the Oruvek Basin of a user-made fantasy world ([Oruvek Basin](https://fables.gg/worlds/vaeloris-47oa77ci90pl/lore/oruvek-basin-lore)); Oreälven, a river in Sweden. | New in round 1 (D_names_round1); follows the river. |
| mission town | Naveth | — | clear | No exact match in the results. Near-misses only (Naveh, a surname and a moshav; Navesti, a village in Estonia). Russian «Навеф», searched 2026-12-25 (the name in quotation marks; and with «игра город бренд»): no product, game, brand or place of that name. Near-misses only: «Наве», the Israeli epigraphist [Йосеф Наве](https://cyclowiki.org/wiki/%D0%99%D0%BE%D1%81%D0%B5%D1%84_%D0%9D%D0%B0%D0%B2%D0%B5) and the moshav [Naveh](https://en.wikipedia.com/wiki/Naveh,_Israel); «Навь», the world of the dead in [Slavic folklore](https://wikipedia.com/wiki/Navka). |  |
| mission title | First Furrow | Первая борозда | weak collision | An ordinary farming phrase; "My First Furrow" is the name of an item in Final Fantasy XI: ["My First Furrow"](https://bg-wiki.com/ffxi/%22My_First_Furrow%22). | Acceptable. |
| mission town | Soku Bend | — | weak collision | Soku is a small real community in Rivers State, Nigeria, and "soku" is a romanised Japanese syllable group: [BusinessDay on Soku, Akuku-Toru](https://businessday.ng/?p=844694); [soku (Wiktionary)](https://en.wiktionary.com/wiki/soku). No game or deity. Russian «Излучина Соку», searched 2026-12-25 (the phrase in quotation marks; and «Соку» with «деревня река населённый пункт игра»): no product, game, brand or place of that name. Near-misses only: the [river Sok](https://wikipedia.com/wiki/Sok_River) in Samara Oblast and the village [Soku in Turkey](https://www.wikipedia.org/wiki/Soku,_Suluova). In Russian «соку» is also a case form of «сок», juice. | Acceptable on its own. The river's first name was also a Niger Delta community; it was replaced in round 1, so this is now an isolated coincidence. Optional: Sokeh Bend / Соке (not searched). |
| mission title | Clay and Reed | Глина и тростник | generic, no check needed |  |  |
| mission town | Tehal | — | clear | No exact match in the results. Near-miss: Taḥal, an ancient village known from Syriac sources: [Taḥal (Syriaca.org)](https://syriaca.org/place/309). Russian «Техал», searched 2026-12-25 (the name in quotation marks; and with «игра город бренд»): no product, game, brand or place of that name. Near-misses only: the villages [Tekmal](https://Www.Wikipedia.org/wiki/Tekmal) in India and [Tehkal](https://ipfs.ssi.eecc.de/ipns/en.wikipedia-on-ipfs.org/wiki/Tehkal_Bala) in Pakistan, the town [Thal](https://www.wikipedia.org/wiki/Thal,_Uttarakhand), and a weapon with a similar English name in a tabletop game of another studio. |  |
| mission title | The Keepers' Hill | Холм Хранителей | generic, no check needed |  |  |
| mission town | Dalmuth | — | weak collision | No exact match in the results. One letter group away from "The Great Dalmuti", a 1995 card game by Richard Garfield: [The Great Dalmuti](https://en.wikipedia.org/wiki/The_Great_Dalmuti). | Acceptable; the game's word is Dalmuti and the genres are far apart. Optional: Dalmesh / Дальмеш (not searched). |
| mission title | The Road-Keeper's Port | Пристань Смотрителя дорог | clear | No game character or title called "Road-Keeper" in the results (one query); only the game Roadwarden and other road-themed games came back. «Пристань Смотрителя дорог» was not searched separately; see Keeper of Roads. | New in round 1 (D_names_round1): mission 4's title follows the counsellor's new title. |
| mission town | Orrin Marsh | — | weak collision | Orrin is a real given name and the name of minor characters in several games (a knight hero in Heroes of Might and Magic III, a smith in The Elder Scrolls IV: Oblivion): [Orrin (Might and Magic wiki)](https://mightandmagic.fandom.com/wiki/Orrin); [Orrin (UESP)](https://m.uesp.net/wiki/Oblivion:Orrin). A fan wiki has a page titled [Orrin Marsh](https://adventurersleague.fandom.com/wiki/Orrin_Marsh) (seen in the result list, not opened). The exact-phrase search found no place or work. | Acceptable, but cheap to change. Optional: Orreth Marsh / Орретская топь (not searched). |
| mission title | Thin Water | Малая вода | clear | No exact match in the results. |  |
| mission town | Kurem-Dovar | — | clear | No exact match for "Kurem" or «Курем» (one query each; a first English query with extra words returned only noise). Near-misses only: Kürüm, a neighbourhood in Gaziantep Province, Turkey ([Kürüm, Şahinbey](https://www.wikipedia.org/wiki/K%C3%BCr%C3%BCm,_%C5%9Eahinbey)); kurum, a landform of loose rock blocks, in Russian «курум» ([Kurum (landform)](https://www.Wikipedia.com/wiki/Kurum_(landform))); Kurum, a Gutian ruler of Sumer, named in the summary of the results; Kurume, a city in Japan. «Курем-Довар» was searched in a combined Russian query: no match. | New in round 1 (D_names_round1). The Russian form «Курем-Довар» is not in the PRD, which gives no Russian forms for mission towns. |
| mission title | The Copper Hills | Медные холмы | weak collision | A descriptive place phrase. No work titled "The Copper Hills" in the results; near-misses are the novel [Copper Hill](https://www.fictiondb.com/title/copper-hill~stephen-a-bly~87424.htm) and the board game [Copper Country](https://dicetower.com/board-game/147206). One region called "The Copper Hills" exists in the gazetteer of a user-made tabletop campaign world: [The Copper Hills](https://tsackton.github.io/taelgarverse/gazetteer/greater-dunmar/darba-highlands/copper-hills/). «Медные холмы»: no exact match; near-miss Medni Rid ("copper ridge"), a ridge in Bulgaria. | New in round 1 (D_names_round1). Acceptable: ordinary words that name the mission's landscape. Real places called Copper Hills were not searched for. |
| mission town | Ummel Narrows | — | clear | Ummel is a rare German surname; no place, deity or game: [Ummel surname](https://namecensus.com/last-names/ummel-surname-popularity). |  |
| mission title | The Water Gate | Водные врата | generic, no check needed |  |  |
| mission town | Sarhavel | — | clear | No exact match in the results. Near-misses only (villages Savahel and Sarhalat in Iran). |  |
| mission title | The Crown | Венец | generic, no check needed |  |  |
| trade partner | Karsh Heights | Каршские высоты | weak collision | Karsh is a real surname (the photographer Yousuf Karsh), a village in Iran and a character in the role-playing game Chrono Cross: [Karsh (Wikipedia)](https://en.wikipedia.org/wiki/Karsh). | Acceptable; no single dominant meaning. Optional: Korshe Heights / Коршские высоты (not searched). |
| trade partner | Hollow of Imrel | Имрельская впадина | clear | No exact match in the results. |  |
| trade partner | Tovu Quarries | Каменоломни Тову | weak collision | "Tovu" is a word of the Hebrew prayer Ma Tovu: [Ma Tovu](https://netivyah.org/ma-tovu-the-prayer-upon-entering-the-synagogue). No place, deity or game. | Acceptable. |
| trade partner | Onshel at the Sea-Mouth | Оншель-у-Устья | clear | No exact match for "Onshel" or «Оншель» (one query each). Near-misses only: "onshell", the name of a command-line shell project; Oshel, a bicycle-helmet design concept ([Core77](https://www.core77.com/posts/128416/A-Smarter-Design-Approach-to-the-Lockable-Bike-Helmet)). «Оншель-у-Устья» was searched in a combined Russian query: no match. | New in round 1 (D_names_round1). |
| trade partner | Upper Nabet | Верхний Набет | weak collision | NABET is the acronym of a US broadcast workers' union, and Nabet is a French surname: [National Association of Broadcast Employees and Technicians](https://en.wikipedia.org/wiki/National_Association_of_Broadcast_Employees_and_Technicians). No place, deity or game. | Acceptable. |
| trade partner | Pevu Kalun | Певу-Калун | weak collision | The exact phrase has no match in English ("Pevu Kalun") or Russian («Певу-Калун»), one query each; «Певу» alone has no match either (nearest: Pevek, a town in Chukotka). "Pevu" alone is a Swahili adjective stem meaning mature or ripe: [pevu (Wiktionary mirror)](https://kaweah.freedombox.rocks/kiwix/wiktionary_en_all_maxi_2023-04/pevu). Near-miss, one letter away: Peve (Pévé, also called Lamé), a living people and Chadic language of Chad and Cameroon: [Peve language](https://en.wikipedia.org/wiki/Peve_language); [Peve, Lame in Chad (Joshua Project)](https://joshuaproject.net/people_groups/14376/CD). No people, place, deity or game called Pevu was found. | New in round 1 (D_names_round1). Acceptable by this check's rule (an ordinary word of another language; a near-miss, not a match). The owner should know that the near-miss is again the name of a living people. If that is unwanted: **Veshu Kalun / Вешу-Калун** or **Kalun Wells / Колодцы Калуна** (round 1 proposals; Veshu had one search with no exact match). |
| season | Swell | Половодье | weak collision | An ordinary English word in its ordinary meaning; several novels are titled "Swell" or "The Swell": [Swell by Corwin Ericson](https://thegreatestbooks.org/books/51653). «Половодье» is an ordinary Russian word. | Acceptable. |
| season | Greening | Зеленя | weak collision | An ordinary English word; the results show only book titles such as "The Greening of Mars". «Зеленя» is an ordinary Russian farming word. | Acceptable. |
| season | Gathering | Страда | weak collision | An ordinary English word, but "The Gathering" is strongly tied to a famous card game: [Magic: The Gathering](https://www.mobygames.com/game/205574/magic-the-gathering/). «Страда» has no such echo, and the Russian names ship. | Acceptable. In English text prefer "the Gathering season" or "Gathering" without the article in headings. |
| currency | rings | кольца | generic, no check needed |  |  |
| flood strength | Meagre | Скудный | generic, no check needed |  |  |
| flood strength | Low | Малый | generic, no check needed |  |  |
| flood strength | Fair | Добрый | generic, no check needed |  |  |
| flood strength | Generous | Щедрый | generic, no check needed |  |  |
| flood strength | Wild | Буйный | generic, no check needed |  |  |
| setting term | strands | пряди | generic, no check needed |  |  |
| strand | Hearth | Очаг | generic, no check needed |  |  |
| strand | River | Река | generic, no check needed |  |  |
| strand | Memory | Память | generic, no check needed |  |  |
| setting term | knots | узлы | generic, no check needed |  |  |
| setting term | The Kept Word | Слово | clear | No exact match in the results. «Слово» is an ordinary Russian word. |  |
| counsellor | Chronicler | — | generic, no check needed |  |  |
| counsellor | Census-Keeper | — | generic, no check needed |  |  |
| counsellor | Keeper of Hands | — | generic, no check needed |  |  |
| counsellor | Steward of Granaries | — | generic, no check needed |  |  |
| counsellor | Keeper of Roads | — | clear | No game, deity or title with the exact phrase in the results. Near-misses only: "Keeper of Crossroads" in a list of epithets on a user-written page for a tabletop-game deity; [Chaplain of the Roads](https://www.profounddecisions.co.uk/empire-wiki/Chaplain_of_the_Roads), a title in a live role-playing setting. «Смотритель дорог»: no work, character or title; only pages about road-maintenance jobs. | New in round 1 (D_names_round1). Keep avoiding "Roadwarden", which is a 2022 game: [Roadwarden](https://www.wikipedia.org/wiki/Roadwarden). |
| counsellor | Voice of the Shrines | — | generic, no check needed |  |  |
| counsellor | Master of Works | — | generic, no check needed |  |  |
| counsellor | Warden-Healer | — | generic, no check needed |  |  |
| setting term | Almanac | Свиток знаний | generic, no check needed |  |  |
| title | Sun and Silt (H) | Солнце и ил | clear | No exact match in the results. English and Russian («Солнце и ил») searched; only pages about silt as a sediment came back. |  |
| river | Oruvel (H) | Орувель | clear | No exact match in the results; English and Russian («Орувель») searched, one query each. Near-misses only: Orivel, a character sheet on a role-playing wiki ([Orivel](https://wiki.rpg.net/index.php/Orivel)); the Oruvek Basin of a user-made fantasy world ([Oruvek Basin](https://fables.gg/worlds/vaeloris-47oa77ci90pl/lore/oruvek-basin-lore)); Oreälven, a river in Sweden. | New in round 1 (D_names_round1): the river's name. Russian «Орувель» is declined as a feminine noun («вдоль Орувели»). |
| people | Oruveli (H) | орувельцы | clear | No exact match in the results. Near-misses only: uruli, a South Indian cooking vessel ([Uruli](https://Www.wikipedia.org/wiki/Uruli)); Theriruveli, a village in Tamil Nadu ([Theriruveli](https://en.wikipedia.org/wiki/Theriruveli)). «орувельцы» was searched in a combined Russian query with «Курем-Довар» and «Оншель-у-Устья»: no match. | New in round 1 (D_names_round1); follows the river. |
| setting term | Keepers (H) | Хранители | clear | An ordinary word; one search for city-building games with gods called Keepers found none. «Хранители» is an ordinary Russian word. |  |
| place | Sea-Mouth (H) | Устье | clear | No exact match in the results. |  |
| setting term | Council of Banks (H) | — | weak collision | No fictional use, but in English the phrase reads as a body of financial banks: [Council of Federal Home Loan Banks](https://fhlbanks.com/council-of-fhlbanks/). | Acceptable in Russian («Совет Берегов» has no such reading). In English consider "Council of the Banks" or "Council of Both Banks". |
| setting term | Reckoning (H) | — | generic, no check needed |  |  |
| setting term | Reading of the Marker (H) | — | clear | No exact match in the results. |  |
| setting term | Year Ring (H) | — | clear | No exact match in the results. |  |
| setting term | Herald (H) | — | generic, no check needed |  |  |
| setting term | Valley Map (H) | — | generic, no check needed |  |  |
| setting term | Open Valley (H) | — | clear | No exact match in the results. Near-miss: a small hobby game "Tower of the Open Valleys". |  |
| setting term | founding vow (H) | — | generic, no check needed |  |  |
| work trade | Earth (H) | — | generic, no check needed |  |  |
| work trade | Lift (H) | — | generic, no check needed |  |  |
| work trade | Finish (H) | — | generic, no check needed |  |  |
| difficulty preset | Gentle (H) | — | generic, no check needed |  |  |
| difficulty preset | Steady (H) | — | generic, no check needed |  |  |
| difficulty preset | Demanding (H) | — | generic, no check needed |  |  |
| monument (removed, 1.x candidate) | House of Echoes (H) | — | weak collision | The title of several novels: [House of Echoes (Bookreporter)](https://www.bookreporter.com/reviews/house-of-echoes). The monument is not in release 1.0. | Decide when the monument returns in 1.x; a descriptive monument name can stay. |
| monument (removed, 1.x candidate) | Terrace of the Rememberer (H) | — | weak collision | See Rememberer. The monument is not in release 1.0. | Acceptable. |
<!-- names:end -->

## Running it again

```
npx tsx tools/origin-check/src/list-names.ts            # the list, with what needs a check
npx tsx tools/origin-check/src/list-names.ts --write    # regenerate the counts and the table
```

For round 2 (M3-31): add new prose names to `added`, run the list, search every name the script
reports as having no result, record each result in `results`, then run `--write`.
