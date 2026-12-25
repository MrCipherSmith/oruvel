# Originality review 1: batch 1 of milestone M1

Roadmap M1-52. Date: 2026-12-23. The nine questions of `docs/originality-checklist.md`, applied to each batch.
The review was made by an AI coding assistant, and the content was written with one too: it is not an
independent review, and the owner has not signed it. It read this repository only. No other game's data, code or
pictures were consulted and no name was looked up, so "pass" means that nothing in the repository speaks against it.

The state-field audit and the carried-constraint audit, which M1-52 also asks for, are not part of this file.

## Result

11 batches, 99 answers: 58 pass, 20 concern, 11 cannot be judged from here, 10 not applicable.
The concerns come down to 17 points. M1-52 is done when there is "no open item": it is not done yet.

State on 2026-12-25: 12 points closed (O-1 to O-7, O-9 to O-13; see "Closed concerns"), 2 wait for the owner (O-8, O-14; `docs/playtest/owner-check-ru.md`), 3 open for later (O-15 to O-17). The answers by batch below are kept as they were given on the day of the review.

## Concerns

| Id | Concern | Where |
|---|---|---|
| O-1 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Russian forms of three towns were never searched. `docs/naming-check.md` (decision 10) says that none was checked apart from «Курем-Довар». D_name_naveth_ru chose «Навеф» for its meaning; no search is recorded. | `packages/content/text/ru.json:63`, `:308` (Навеф), `:235` (Излучина Соку), `:237` (Техал) |
| O-2 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Words shown as names but absent from the naming list: see "Names not yet checked" below. All look like ordinary words; none is confirmed as generic on the list. | `packages/content/text/ru.json:15-20`, `:147-151`, `:276-285`, `:299-307`; the same lines of `en.json` |
| O-3 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Values that the notes call the PRD's or do not explain at all: building costs, the well's radius of 5, groundwater distance 8, forecast accuracy 70, repair cost 15, desirability limits and tax per tier. FR-ORG-03 asks how each starting value was chosen; the PRD gives most of them as provisional, without a reason. | `packages/content/data/buildings/set-1.json:7`, `:11`, `:16`, `:27`, `:35`, `:49`; `packages/content/data/flood.json:18`, `:20`, `:21`; `packages/content/data/housing-tiers.json:12`, `:17` and the tiers after them |
| O-4 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** The note says low water stands at height step 0 on every map; the frozen map has it at step 3. Not an originality fault, but the note is the evidence question 5 relies on. | `packages/content/data/flood.json:2`, `:16` against `packages/content/data/missions/m01_first_furrow/map.json:154` |
| O-5 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Service by wandering patrol walkers (random branch at a junction, a step budget, a radius that refills house timers) is the most genre-typical structure of the set and has no row in Appendix A. The recent-tile bias and the traces are own ideas. The consistency report accepts neighbouring parallels (n-07) but does not name this one. | `packages/content/data/walkers/set-1.json:3-6`; `docs/planning/prd.md:289-290`; `docs/planning/consistency-report.md:149` |
| O-6 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** A 0 to 100 fire risk that a passing warden resets, with spread to touching buildings, has no row in Appendix A either. | `packages/content/data/risk.json:3-7`; PRD FR-RISK-01 to 03 |
| O-7 | **Closed on 2026-12-24 (D_goods_own_chains).** The consistency report flagged the goods list as too near one known list (M-01 f) and asked for three or four own chains. Appendix A row A12 replaced two goods. Whether that is enough was not decided in writing. The debt limit with one rescue gift was accepted there as a lower-risk parallel (n-07). | `packages/content/data/goods/core.json:4-27`; `docs/planning/consistency-report.md:48`; `packages/content/data/economy.json:9-11` |
| O-8 | **Waits for the owner (2026-12-25).** Weak collisions the owner has not confirmed (naming check, decisions 7 and 8): the title and the spelling of «Солнце», «Грязник», the English "Gathering", "House of healing", "Soku Bend". | `packages/content/text/ru.json:177`, `:8`, `:285`, `:235`; `packages/content/text/en.json:4`, `:285`, `:235` |
| O-9 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Question 6 asks for a layout from PRD section 9. Section 9 describes neither the title screen nor the saves screen; their contents come from section 10. A name at the upper left, a column of buttons and a landscape behind is a common arrangement; its source is not written down. | `packages/ui/src/components/TitleScreen.tsx:75`; `packages/ui/src/components/SavesScreen.tsx:1`; `docs/planning/prd.md` section 9 |
| O-10 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Two wordings for one message: undo refused ("Отменять нечего" and "Возвращать нечего") and a road without a way or under water. | `packages/content/text/ru.json:47-48` and `:341-342`; `:53-54` and `:312-313` |
| O-11 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** The Russian briefing says the Council hands over the crown ("вручает"); the English one and the PRD say it lends it. That the crown is only lent is a point of the setting (PRD 5.2). | `packages/content/text/ru.json:310`; `packages/content/text/en.json:310`; `docs/planning/prd.md:111`, `:1131` |
| O-12 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Placeholder texts of a mock (`ui.demo.*`) are in the shipped catalogues. | `packages/content/text/ru.json:235-238`; `packages/content/text/en.json:235-238`; `packages/ui/src/mock/mockFront.ts:42`, `:58` |
| O-13 | **Closed on 2026-12-25 (D_m1_originality_leftovers).** Text the player can see that is not in a catalogue: the page title still reads "Silt and Sun: S1 render spike", and the installed app's name is English while its short name is Russian. | `apps/game/index.html:6`; `apps/game/vite.config.ts:139-140` |
| O-14 | **Waits for the owner (2026-12-25).** Records that say the owner's acceptance is pending: well, house lot, kiln, chalk quarry, and the palette. | `assets/origin-log/meshes.jsonl:1-4`; `assets/origin-log/textures.jsonl:1` |
| O-15 | Vendor and field hand, and the two families, are hard to tell apart at the far zoom. Recorded by the style guide itself; nobody has judged them in the game. | `docs/style-guide.md`, section 13, "Asset batch A2" |
| O-16 | The sown field's dark ground has nearly the colour of a dark panel: only the green shoots remain visible. | `docs/m1/icons-v1.png`, FLOOD_PLOT_SOWN; `assets/recipes/ground/flood_plot.json` |
| O-17 | Pause, arrow, check and the severity marks exist twice, with different drawings: outlined on the sheet, filled in the interface. | `tools/asset-build/src/glyphs.ts:67-95`; `packages/ui/src/components/glyphs.tsx:10`; `packages/ui/src/components/frontGlyphs.tsx:10` |

## Closed concerns

A concern is closed here, with the date, what closed it and where that is written down. Its row above keeps the wording of the review and gains a note in bold; the "Where" cell points at the files as they were on the day of the review.

| Id | Closed on | What closed it | Written down in |
|---|---|---|---|
| O-7 | 2026-12-24 | The owner decided, in writing, that two replaced goods were not enough, and chose three chains that follow from this game's own pillars and setting: silt, sun-drying and name cords. Fowl with the fowler's hide and jewellery with the jeweller left the list; resin stays an import-only good with no chain, as a known open point. The goods list in the data is the new one (25 goods); the buildings and rules come with missions 3, 5 and 6. The second sentence of the concern (the debt limit with one rescue gift) was accepted by the consistency report already and was never open. | `docs/planning/decisions.md`, D_goods_own_chains; `docs/planning/prd.md` 8.1 to 8.3, 8.10 group G and Appendix A rows A21 to A23; `packages/content/data/goods/core.json` |
| O-1 | 2026-12-25 | Each Russian form was searched; no collision of its own. Verdicts unchanged. | `docs/naming-check.md`; `docs/naming-list.json` |
| O-2 | 2026-12-25 | The words are listed under `shownWords`; the two compound service names were searched. | `docs/naming-list.json`; `docs/naming-check.md` |
| O-3 | 2026-12-25 | The reasons are written. They stay outside the data notes, which are hashed into the content version, until a value changes. | `docs/planning/data-reasons.md` |
| O-4 | 2026-12-25 | Corrected in the same way: the map gives the low-water level, step 3 in mission 1. The note itself still has the old sentence. | `docs/planning/data-reasons.md` |
| O-5 | 2026-12-25 | Kept as a genre convention, with its own row. | `docs/planning/prd.md`, Appendix A row A29 |
| O-6 | 2026-12-25 | The same for fire risk. | `docs/planning/prd.md`, Appendix A row A30 |
| O-9 | 2026-12-25 | The arrangement of both screens and its source are written down; the title arrangement is named as a common one. | `docs/planning/prd.md` 9.7 |
| O-10 | 2026-12-25 | The undo refusal has one text (`reject.undo.nothing`; two `ui.refuse.*` keys removed, one of them unused). The flooded road has one wording. "No way there" and "No way here by road" stay: the first can be about a way over open ground. | `packages/content/text` |
| O-11 | 2026-12-25 | The Russian briefing now says that the crown is given for a time, and speaks to the steward as «вы», like the letter. | `packages/content/text/ru.json` |
| O-12 | 2026-12-25 | The `ui.demo.*` texts left the catalogues; the mock keeps its own. | `packages/ui/src/mock/demoTexts.json` |
| O-13 | 2026-12-25 | The installed app takes its name from the catalogue, «Ил и Солнце»; the page title was Russian already. | `apps/game/vite.config.ts` |

## Names not yet checked

Compared with `docs/naming-list.json` and the table of `docs/naming-check.md`. Nothing was looked up.

| Name | Russian | State |
|---|---|---|
| Naveth | Навеф | English clear; Russian not yet checked |
| Tehal | Техал | English clear; Russian not yet checked |
| Soku Bend | Излучина Соку | English weak collision; Russian not yet checked |
| School of cords learning | Учение в Школе шнуров | built on a checked name; not yet checked in this form |
| House of healing care | Лечение в Доме исцеления | built on a weak collision; not yet checked in this form |
| Services: Fire watch, Clean water, Healing, Building care, Learning, Music, Tales, Worship | Пожарный дозор, Чистая вода, Лечение, Уход за постройками, Учение, Музыка, Сказы, Почитание Хранителей | not on the list; ordinary words |
| Mood steps: Grumbling, Uneasy, Calm, Content, Joyful | Ропот, Тревога, Покой, Довольство, Радость | not on the list; ordinary words |
| Labour sectors: Water and food, Safety and health, Storage and trade, Raw materials, Workshops, Administration, Learning and leisure, Worship, Monument works | Вода и еда, Безопасность и здоровье, Склады и торговля, Сырьё, Мастерские, Управление, Учение и досуг, Почитание, Большие стройки | not on the list; ordinary words |
| Terrain: Open land, Floodplain, Rock, Dune, Marsh | Открытая земля, Пойма, Скала, Дюна, Топь | not on the list; ordinary words |

Every other name in the catalogues (seasons, months, goods, buildings, housing tiers, walker roles, flood strengths, the river, the title, the mission title, the knot) is on the list, with the same Russian form.

## Answers by batch

### Content data set 1

`packages/content/data/**` without the map files

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Written in this repository from the PRD (record notes, each file's `_note`). |
| 2 | Origin record present and valid? | pass | Records `data.*` in `assets/origin-log/data.jsonl`, added with this review; the check passes. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. The records state the rule, not a proof. No game is named in the data files. |
| 4 | Names invented here and on the list? | concern | O-1, O-2: most invented names are on the list; two service names built on listed names and the service, sector, terrain and mood words are not. |
| 5 | Numbers are tunables with a note? | concern | O-3: several values have no reason written down. O-4: one note no longer matches the map. |
| 6 | Interface from PRD section 9? | not applicable | Not interface. |
| 7 | Style rules, like the rest of the set? | pass | The schema and closure tests pass (`pnpm test:content`, `pnpm test:closure`). |
| 8 | Text in the Russian catalogue, plurals? | pass | Data holds text keys only; every key is in both catalogues (tested). |
| 9 | Rule structure from this game's pillars? | concern | O-5, O-6, O-7: walker service, fire risk and the goods list have no row in PRD Appendix A. *(O-7 closed on 2026-12-24: the goods list has rows A21 to A23.)* |

### Mission 1 map

`packages/content/data/missions/m01_first_furrow/map.json`, `layers.bin`; `packages/map-tools/data/missions/m01-naveth.json`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Made by the project's seeded generator, seed 10; a test regenerates the same map. |
| 2 | Origin record present and valid? | pass | Records `map.naveth` (moved to `assets/origin-log/maps.jsonl`) and `map.naveth.parameters`. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | The generator takes no prompt. The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named when the parameters were written. |
| 4 | Names invented here and on the list? | concern | O-1: Naveth is checked and clear, its Russian form is not checked. |
| 5 | Numbers are tunables with a note? | pass | Parameters are data; `m01-naveth.json:2` says how they were chosen. |
| 6 | Interface from PRD section 9? | not applicable | Not interface. |
| 7 | Style rules, like the rest of the set? | pass | The static validator passes (`pnpm test:content`). |
| 8 | Text in the Russian catalogue, plurals? | pass | One key, `map.naveth.name`, in both catalogues. |
| 9 | Rule structure from this game's pillars? | pass | One bank, a banded floodplain, the size and the reserve all follow PRD 8.7 row 1 and the flood steps. Likeness to a map of another work was not looked for, as the rules forbid consulting one. |

### Russian catalogue

`packages/content/text/ru.json`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Own writing in this repository. |
| 2 | Origin record present and valid? | pass | Record `text.catalogue_ru`, added with this review. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | concern | O-1, O-2, O-8: Russian town forms, unlisted words, and open owner decisions on listed names. |
| 5 | Numbers are tunables with a note? | pass | No rule numbers in the text. |
| 6 | Interface from PRD section 9? | concern | O-9: the title and front-screen wording has no source in PRD section 9. The dock categories, status and goal texts follow PRD 9.1. |
| 7 | Style rules, like the rest of the set? | concern | O-10, O-11: two wordings for the same message; the briefing says another thing than the English one. |
| 8 | Text in the Russian catalogue, plurals? | concern | Plural forms are complete (tested). O-12: placeholder texts ship. O-13: some shown text is outside the catalogue. |
| 9 | Rule structure from this game's pillars? | not applicable | Texts, no rules. |

### English catalogue

`packages/content/text/en.json`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Own writing in this repository. |
| 2 | Origin record present and valid? | pass | Record `text.catalogue_en`, added with this review. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | concern | O-2, O-8: unlisted words; the English "Gathering" and "House of healing" are recorded weak collisions. |
| 5 | Numbers are tunables with a note? | pass | No rule numbers in the text. |
| 6 | Interface from PRD section 9? | concern | O-9, as for the Russian catalogue. |
| 7 | Style rules, like the rest of the set? | concern | O-11: the briefing differs from the Russian source. |
| 8 | Text in the Russian catalogue, plurals? | pass | Same keys and parameters as the Russian catalogue (tested). O-12 applies here too. |
| 9 | Rule structure from this game's pillars? | not applicable | Texts, no rules. |

### Building models

`assets/recipes/buildings/*.json` (15 recipes, missions 1 to 3), sheets `buildings.png`, `set_m1.png`, `set_trades.png`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Recipes evaluated by the project's own tool. |
| 2 | Origin record present and valid? | concern | Every record validates. O-14: four of them say that the owner's acceptance is still pending. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | No generator prompt exists. The records state that no reference image was used; the files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | pass | No invented name; kinds carry PRD catalogue words. |
| 5 | Numbers are tunables with a note? | pass | Sizes and budgets come from `docs/style-guide.md`; no rule numbers. |
| 6 | Interface from PRD section 9? | not applicable | Not interface. |
| 7 | Style rules, like the rest of the set? | pass | Asset lint: 0 errors. Judged on the sheets only, not in the running game. |
| 8 | Text in the Russian catalogue, plurals? | pass | Holds no player text. |
| 9 | Rule structure from this game's pillars? | cannot be judged | Shapes, not rules. Likeness to another game's buildings cannot be settled without looking at one, which the rules forbid. |

### Ground, props and goods models

`assets/recipes/{ground,props,goods}/*.json`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Recipes evaluated by the project's own tool. |
| 2 | Origin record present and valid? | pass | Records validate. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | No generator prompt exists. The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | pass | No invented name. |
| 5 | Numbers are tunables with a note? | pass | Budgets from the style guide; no rule numbers. |
| 6 | Interface from PRD section 9? | not applicable | Not interface. |
| 7 | Style rules, like the rest of the set? | pass | Asset lint: 0 errors. |
| 8 | Text in the Russian catalogue, plurals? | pass | Holds no player text. |
| 9 | Rule structure from this game's pillars? | pass | Path pieces and field states follow FR-FARM-02 and the drawn plot of Appendix A row A8. |

### Walker figures

`assets/recipes/figures/*.json` (static stand-ins for M1-43), sheets `figures.png`, `figures_lineup.png`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Recipes evaluated by the project's own tool; no outside rig is in use yet. |
| 2 | Origin record present and valid? | pass | Records validate. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | No generator prompt exists. The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | pass | No invented name; roles are PRD 8.5 words, generic by category. |
| 5 | Numbers are tunables with a note? | pass | No rule numbers. |
| 6 | Interface from PRD section 9? | not applicable | Not interface. |
| 7 | Style rules, like the rest of the set? | concern | Lint 0 errors. O-15: two pairs are weak at the far zoom, by the style guide's own record. |
| 8 | Text in the Russian catalogue, plurals? | pass | Holds no player text. |
| 9 | Rule structure from this game's pillars? | pass | Props and colours follow PRD 8.5 and the accent table of the style guide. The final figures (M1-43) need their own review. |

### Rendered icons

`assets/built/icons/**` except glyphs, drawn from the recipes; sheet `icons.png`, `docs/m1/icons-v1.png`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Rasterised by the project's own code from the recipes. |
| 2 | Origin record present and valid? | pass | Record `icon.rendered`. |
| 3 | Prompt names no game, no other game's input? | pass | No prompt and no input other than the recipes. |
| 4 | Names invented here and on the list? | pass | No names in the images. |
| 5 | Numbers are tunables with a note? | pass | No rule numbers. |
| 6 | Interface from PRD section 9? | pass | One fixed view, as PRD 5.5 asks. |
| 7 | Style rules, like the rest of the set? | concern | Icon lint: 0 errors. O-16: the sown field almost vanishes on a dark panel. |
| 8 | Text in the Russian catalogue, plurals? | pass | No text in the images. |
| 9 | Rule structure from this game's pillars? | not applicable | Images, no rules. |

### Glyphs

`tools/asset-build/src/glyphs.ts` (sheet v1); `packages/ui/src/components/glyphs.tsx`, `frontGlyphs.tsx`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Coordinates written in this repository. |
| 2 | Origin record present and valid? | pass | Record `icon.glyphs` for the sheet; the interface glyphs are code and need none. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | `glyphs.ts:3` states that no icon set was used; the files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | pass | No invented name. |
| 5 | Numbers are tunables with a note? | pass | No rule numbers. |
| 6 | Interface from PRD section 9? | pass | Pause, arrows, tray and bin are common signs; PRD 9.1 names the controls. |
| 7 | Style rules, like the rest of the set? | concern | O-17: the interface does not use the sheet but draws a second set. |
| 8 | Text in the Russian catalogue, plurals? | pass | No letters or digits in any glyph. |
| 9 | Rule structure from this game's pillars? | not applicable | Images, no rules. |

### Title screen

`packages/ui/src/components/TitleScreen.tsx`, `ValleyDawn.tsx`; `docs/m1/ui-title-ru.png`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Own code and own drawing. |
| 2 | Origin record present and valid? | pass | No shipped file of its own; the drawing is code. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | concern | O-8: the Russian title and its spelling are still an open owner decision. |
| 5 | Numbers are tunables with a note? | pass | No rule numbers. |
| 6 | Interface from PRD section 9? | concern | O-9: PRD section 9 has no title screen; "Continue" first comes from FR-SAVE-01 only. |
| 7 | Style rules, like the rest of the set? | pass | Uses the palette and flat shapes of PRD 5.5; the source guard tests pass. |
| 8 | Text in the Russian catalogue, plurals? | concern | The screen itself uses keys only. O-13: page title and app name are outside the catalogue. |
| 9 | Rule structure from this game's pillars? | not applicable | A screen, no rules. |

### Saves screen

`packages/ui/src/components/SavesScreen.tsx`; `docs/m1/ui-saves-ru.png`

| # | Question | Answer | Reason |
|---|---|---|---|
| 1 | Made in this project or logged? | pass | Own code. |
| 2 | Origin record present and valid? | pass | No shipped file of its own. |
| 3 | Prompt names no game, no other game's input? | cannot be judged | The files were written with an AI coding assistant and the prompts of those sessions are not kept in the repository, so nobody can confirm from here what they named. |
| 4 | Names invented here and on the list? | concern | O-12: the towns shown in the picture are placeholder texts; O-1 for their Russian forms. |
| 5 | Numbers are tunables with a note? | pass | No rule numbers. |
| 6 | Interface from PRD section 9? | concern | O-9: the columns follow FR-SAVE-05 (PRD section 10); the layout is not in section 9. The knotted cord is the setting's own image. |
| 7 | Style rules, like the rest of the set? | pass | Same plate, dial and glyph style as the title screen. |
| 8 | Text in the Russian catalogue, plurals? | pass | Keys only; counts have the four plural forms. |
| 9 | Rule structure from this game's pillars? | pass | Grouping, marks and refusals follow FR-SAVE-05 to 08 and 16. |
