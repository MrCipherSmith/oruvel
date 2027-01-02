# Where the work stands

This page is rewritten whenever the state changes. The history is in `worklog.md`, the reasons
are in `docs/planning/decisions.md`, the full plan is in `docs/planning/roadmap.md`.

Last updated: 2027-01-02. The live site follows `main`; `version.txt` on the site names the
commit it serves.

**The work goes on by the list in `handoff.md`**, which says where each branch stands and what comes next.

## How the work is organised

- Rules for anyone who changes this repository: `CLAUDE.md` (originality, engineering, git
  flow, commands).
- One line of work has one topic branch and one pull request. A pull request is merged by
  fast-forward when its checks are green. A branch without a pull request starts no checks, so
  unfinished branches are pushed freely to keep the work safe.
- A commit named `wip: ...` on a topic branch is a save point, not finished work. Before the
  pull request it is replaced by real commits.
- The live site follows `main`. After a merge, check `version.txt` on the site and open the
  game once.

## Lines of work in progress

| Line | Branch | State | What is left |
|---|---|---|---|
| A trial build for the computer | `fix-/project-thread-ivo7mm` | Pull request open (`D_desktop_trial`). The game in a window of its own for Windows, macOS and Linux, saves as files. Nothing is published. | The owner tries it on a real computer. Then the answers of the outside players decide about a store. |
| The title in Firefox | none (merged) | "New game" does not wait for the browser's question about keeping the saves (pull request 99, `D_storage_question_does_not_hold`). On the live site; tried in Firefox with the question left open. | Nothing known. |
| No 3D graphics, said plainly | none (merged) | A browser without WebGL2 gets a card with the cause and the way out (pull request 101, `D_no_3d_said_plainly`). | Nothing known. |
| The ground without stairs | none (merged) | On the live site (pull request 96), after a green full check on GitHub. Approved by the owner after a trial with pictures (`D_ground_without_stairs`): the edges of terraces, banks and kinds of ground are drawn as curves, colours run into each other. Picture only: no rule, map or save changes. On a laptop with an M1 Pro a frame takes 2.0 to 2.7 ms, about as before. | Not measured: a phone, a slow computer, a large town. Open: the pointer reads square tiles, so at a curved edge it can name the neighbour of the tile that is seen. |
| Play on a phone and a tablet | none (two steps merged) | The analysis, the plan and the corrections to the specification are in `docs/planning/touch/`; the corrections are not applied yet. Merged: the first step, "see and reach" (`D_touch_see_and_reach`), and the upright phone with touch gestures (`D_touch_upright_phone`): a window narrower than 500 px has its own arrangement (`data-rc-window="tall"`), fingers pan, pinch and twist the map in every arrangement, a finger builds through a draft that is confirmed, and both the camera buttons and the gestures are on screen until the owner chooses. The first step was tried on a real phone held sideways (one recorded line of sizes); the upright arrangement, the gestures and the new inset rule are checked in emulation only. | The owner tries the upright build and sends pictures with the size line (`debug=1`), upright and sideways. Then: an overview map (asked for by the owner; the rows keep room for its button), the choice between camera buttons and gestures, the touch plan and `spec-corrections.md` brought in line with the upright arrangement (they still describe a phone held sideways only), and the next packages of the touch slice. Known gaps are listed under "Deliberately not built" in the decision entry. |
| The phone: a safe town, larger buttons, the upright tablet | none (merged) | Approved by the owner on 2026-12-28, built as separate pull requests, all three parts are merged: the way to the Home Screen and the copy through the Share sheet (`D_home_screen_and_copies`), the build bar in two rows of buttons for a finger (`D_two_rows_to_build`), the tablet by finger (`D_tablet_by_finger`). | A person with a phone and a tablet: whether a copy goes out and comes back, whether the thumb finds the buttons. |
| A calmer upright phone | none (merged) | On the live site (`D_upright_one_line`), checked in emulation. | To be judged on a real phone: whether the one line of news and the number on the bell are noticed, and whether "undo" is found as a sign without words. |
| Controls on a computer | none (merged) | On the live site (`D_desktop_controls`). | To be judged on a real laptop: the pace of the map, the moving at the edge, the overview open at first. |
| A compact top bar | none (merged) | On the live site (`D_compact_top_bar`). | Open: whether the pictures of the treasury and the residents are clear without words; the hint how to move the view is now the largest thing at the top. |
| Signs, empty lots and roads | none (merged) | On the live site (`D_signs_speak`, `D_empty_lots_do_not_burn`, `D_families_take_the_road`). | Open: a large sign can hide a small building behind it; whether families on their way keep clear of burning houses. |
| Update of mission 1 | none (merged) | On the live site: the Council's question of the year (`D_council_question`, save version 8), the fixes from browser round 3 (`D_round_3_first_player`), the originality points that need no owner (`D_m1_originality_leftovers`), settings and the report file (`D_settings_and_report`), what brings families and a hint for waiting (`D_families_and_waiting`). | The finds of the efficiency player are corrected (`D_round_3_efficiency_player`). Then the evening builder and the breaker. The owner's check list, `docs/playtest/owner-check-ru.md`. |
| Mission 2, delivery A | none (merged) | On the live site: data, map, buildings, purse, chains, streets, the crown, the order, the families, the panels, and the way into the mission (`D_m2_opens`). It is offered after the victory in mission 1, in the menu and on the title (`D_towns_to_choose`); `?missions=all` offers it without a win. The settler wins 20 of 20 towns, median 5.65 years; save version 11. | No person has played it to the end. The lines of the Herald and the letter on the victory are written, not recorded. Then delivery B (`docs/planning/roadmap.md`, M2). |
| Mission 2, delivery B: risks | none (merged) | On the live site (`D_m2_risks`, M2-11 and the healer's line of M2-12): wear and collapse with the mender's yard, the health of the town and sickness, families who leave an unhappy town, the page "Care" of the sheet. Save version 13. | A person's judgement of how calm it is. The new lines of the Herald are written, not recorded. |
| Mission 2, delivery B: stores and overview | none (merged) | On the live site (`D_stores_and_overview`, the rest of M2-19 and M2-20): the pages "Overview" and "Stores" of the town's sheet, the way of a good on the map, seven pages on an upright phone. No rule or save changed. | The pull request. A person's judgement of whether "will the food last" is answered at a glance. |
| Turning buildings | none (merged) | Asked for by the owner: a building is turned in hand (button on the draft, R) and once it stands (its panel). Save version 12 (`D_turn_buildings`). | A look on a real phone. |
| The harvest seen | none (merged) | Asked for by the owner: the ripe field is cut day by day, and who reaps is seen. Picture only (`D_harvest_seen`). | Goes on in the next line. |
| Finds of the evening builder in mission 2 | none (merged) | Every plot with hands shows its reapers on every day of the cut (`D_reapers_on_every_plot`); words, advice and places on the screen (`D_evening_player_mission_2`). Outcomes in `docs/playtest/triage.md`. | The pull request. Then the owner's look at the harvest. Open: icons without words (D-13), the Herald's stack (D-18). The two questions about rules are answered by `D_m2_early_years`. |
| Finds of the breaker in mission 2 | none (merged) | D-1 to D-13 repaired (`D_breaker_mission_2`), no new save version. Outcomes in `docs/playtest/triage.md`. | Whether refusing the yearly order should cost something is the owner's question. |
| First years of mission 2 | none (merged) | On the live site, built and measured (`D_m2_early_years`): twelve founding families, hands for the tax before the workshops, paving of the allowed part, the tool `pnpm --filter @rc/settler early`. Waits of more than two minutes in the first two years fell from 5.0 to 0.8 a town over three plans. The shipped plan wins 20 of 20, median 6.0 years. No new save version. | A person who plays the opening. The third year still has long waits. |
| New versions reach the page | none (merged) | A page compares itself with `version.txt` and leaves an old copy by itself (`D_new_version_by_itself`). | Why the service worker does not update on the owner's phone is not known. |
| Layers and rounds | none (merged) | On the live site: M2-15 to M2-18 as far as the rules go (`D_layers_and_routes`): twelve layers, three at hand and a list, values on a press, the last rounds drawn on the roads. No save change. The wear of buildings is one of them. | A look on a real phone. |
| The visiting caravan | none (merged) | On the live site; built as the owner approved it (`D_visiting_caravan`, `D_caravan_figures`, `docs/planning/visiting-caravan.md`): a caravan comes to mission 1 twice a year, buys barley and sells dates and pack donkeys in a shop of its own; the drover, his donkeys and the donkey in a granary's yard have their models. Save version 14. Measured by the settler, walked through in a browser (`pnpm shot --caravan`, `--caravan-figures`), not yet played by a person. | For the owner: buying dates down to an empty purse harms weak towns (section 9 there); the shop warns, a floor would forbid. The new lines of the Herald have no voice. A real phone. Then caravans of the player's own towns (the next row). |
| Caravans of the player's own towns, and far guests | none (merged) | Approved (`D_own_caravans`, `docs/planning/caravans-of-own-towns.md`). Deliveries 1 and 2 are built (`D_naveth_caravan`, `D_soku_bend_caravan`). Delivery 3, the Ilmeshta, the Dorruvan and the Berrolum in mission 2, is merged and on the live site (`D_far_guests`, save version 17), measured by the settler over 40 towns and walked through in a browser (`pnpm shot --far-guests`); all three were opened on the live site. Its people, animals, cart, sapling and portraits are drawn (`D_far_guests_figures`). | Its pull request. For the owner: the three names. A person's judgement of all three deliveries, a real phone; the new lines have no voice. |
| The way out of debt in mission 2 | none (merged) | Built and measured (`D_mission_2_way_out`): the hall later, the first goods yard lent, one reckoning of the nearest rings for guide, Herald and purse, a word before the debt, homes first in the order, the page of the hands says why hands are short. No new save version. Results: `docs/playtest/mission-2-round-2-difficulty.md`, section 9. | A person's play. Huts at 3 rings would help careless towns and are the owner's question. |
| The Keepers | none (merged) | Designed and taken (`docs/planning/keepers.md`, `D_keepers`). Built: delivery A (data, shrines, save version 18), B (`D_keepers_day`: offering, yearly day, cords, boons, silence, the knot *Heard*, measured by the settler) and C (`D_keepers_page`: the page, the shrine's panel, notices, the guide's step, the Almanac; walked through in a browser, `pnpm shot --keepers`). Mission 3 is the first to use them. D is built and measured in mission 3's own town (`D_keepers_feast`): the feast, the procession, the knot *Feast Days*; no new save version. The full check on GitHub was green. | A person's judgement: can a player say after one day why the cord was tied? Models of the two shrines, a voice for the lines. A person's play of a feast. Then E, the vow; F, the toll and the other two Keepers. The boons are to be measured again in mission 3's own town. |
| Families and ages | none (merged) | Taken (`docs/planning/families-and-ages.md`, `D_families_and_ages`). Built: delivery A, the rule, the offer in mission 2, the ages on the town's sheet, save version 19, measured by the settler and walked through in a browser. | Then C, the Council's question about homes, without which nobody is pressed to build. For the owner: the words of the offer and of the farewell; no voice yet. |
| Families and ages, delivery B | none (merged) | Built (`D_families_street`, `families-and-ages.md`, section 13): the real share of children and old people in the street, the pair that moves, the card of a house, the first child's name, the past year on the town's sheet, the cord at the hall. No new save version; golden hashes unchanged. The full check on GitHub was green. | A voice for the new lines: the names and the words are approved (`D_families_words`). |
| Naveth's caravan buys baskets, pottery and barley | none (merged) | Merged and on the live site: a way out of debt in mission 2, asked for by the owner (`D_naveth_buys_wares`, FR-TRAD-13). Since `feat/fair-caravan-prices`: fairer prices, 7 and 8, and spare barley at 3 (`D_fair_caravan_prices`), built and measured; towns in progress get the new terms when they are opened. Built, measured by the settler, walked through in a browser (`pnpm shot --own-caravan`). No new save version: towns in progress get it by a command when they are opened. An intermediate version: the browser tier on GitHub was not run. | A person's judgement. Open: a town that never answers Naveth's order wins as soon with the caravan alone; and whether selling every sack by hand, which costs hunger and wins sooner, pays too well. |
| A second caravan in mission 2 | none (merged) | Built and measured (`D_imrel_in_mission_2`): the caravan from the Hollow of Imrel calls on mission 2, both caravans bring 200 to 300 rings, towns in progress get it when they are opened. No new save version. The full check on GitHub was green. | A person's play. New peoples with goods of their own are an idea of the owner's and are not designed yet. |
| Hints and calmer messages | none (merged) | On the live site: M2-22 (`D_hints_and_topics`): messages by subject with settings, five hints, words for signs, the keyboard, window sizes, contrast. No save change. | A look on a real phone: whether the held finger is found, and whether it is calm enough. |
| Messages go into the bell | none (merged) | Asked for by the owner (`D_messages_into_the_bell`): one card for 5 seconds, then a line of the journal; the bell marks what still goes on; no chips and no folding. No rule, no save version changed. | A person's judgement: whether 5 seconds are enough, and whether the mark on the bell is noticed. A look on a real phone. |
| A look of its own | none (merged) | On the live site since 2026-12-26: "Clay and knots", chosen by the owner, on all surfaces (`D_clay_and_knots`; rules in `docs/style-guide.md`, section 15; audit `docs/design/interface-audit.md`). The full check on GitHub was green. | A look on a real phone in daylight. The small sentences under the entries of the menu are still to be judged as text. |
| Mission 3, Tehal | none (merged) | On the live site, after the victory in mission 2. Joined into the game (`D_works`, `D_mission_3`), save version 20, measured by the settler and walked through in a browser (`pnpm shot --works`). Missions 1 and 2 keep every hash. The full check on GitHub was green. | A person who plays it: the settler wins 5 of 10 towns, so the goal went from 900 residents to 800. The vow, the turn-back post and a page of works are not built; the lines have no voice. The Keepers' boons are to be measured in this town. |
| Missions 2 and 3, easier for a beginner | none (merged) | Built and measured (`D_hall_after_baskets`, `D_stair_gets_its_bricks`): the hall waits for the first baskets or 100 residents; 800 residents in place of 900; the stair gets its bricks first and from any yard, and the panel names what they wait for. No new save version. Walked through in a browser (`pnpm shot --works`, `--own-caravan`). The full check on GitHub was green. A town of mission 3 begun before keeps its goal of 900. | A person's play. |
| A hint for the crews of mission 3 | none (merged) | Asked for by the owner (`D_hands_for_the_stair`): panel, guide, goals and Almanac say to put the great works above raw materials when the crews lack hands. Words only. | A person's play. The beginner of the runs next lacks the knot *Heard*. |
| Mission 4, Dalmuth | none (merged) | On the live site, after the victory in mission 3 (pull request 66). The full check on GitHub was green. The rules (share, requests, Kept Word, routes, save version 21), the pages and the Valley Map are built, and Dalmuth is joined with them (`D_mission_4`): playable from its first day to the victory, with the knot Open Road and the guide's steps of trade. Added since: the footbridge to the west bank (`D_footbridge`), Dovar and the great feasts (`D_dovar_and_great_feasts`), prices that change and the warning of little bread (`D_prices_that_change`). The settler wins 14 of 20 towns in fifteen years, median 12.0 (`D_mission_4_again`). `pnpm shot --dalmuth` and `--valley` walk through it. | A person who plays it. The footbridge, Dovar and the feasts are measured (`D_dalmuth_new_ways`): with the bridge 19 of 20 towns win, two years sooner; great feasts slow the victory. The owner chose a hint and no change of rules: the guide now speaks of the other bank when bread and good ground run short (`D_bridge_hint`). Linen, lamp oil and two of the four routes are not measured. Not built: the bundle for the road, recordings. |
| Mission 5, Orrin Marsh | none (merged) | On the live site after the victory in mission 4, opened by the owner's word on 2026-12-28. Its core rules came with pull request 81, the mission (`D_mission_5`) with pull request 90: folder, map, texts, models, storyteller, the guide's four steps of thrift, a kept town and a golden replay. No new save version; missions 1 to 4 keep their hashes. The goals are 1,100 residents, 60 of them in painted houses or better, 900 food in store (`D_orrin_marsh_goals`). Measured by the settler and walked through in a browser (`pnpm shot --marsh`). | A person who plays it. On a low window the guide covers the middle of a building's panel when both are open. The lines have no voice. |
| Repairs before the test on outside players | none (merged) | Approved by the owner on 2026-12-28, merged as pull requests 92, 93 and 94. Missions 1 and 2 open on the river (`D_first_view_on_the_river`). The top bar says how many months the food lasts, the mood hears an empty granary, the guide names the plots 250 people need (`D_food_seen_ahead`). A building set a few tiles off the road brings its path along, fields have a button of their own, words stand under the signs, marks differ by tone (`D_no_traps_in_building`). Interface only: no rule, no save version. The full check on GitHub was green on the last of the three. | The test on outside players. A look on a real phone. |
| The hippo pen | none (merged) | Merged and opened to players by the owner's word (pull request 97), after a green full check on GitHub (`D_hippo_pen`): a pen the player may place free of charge; its hippos dance when clicked. Picture only: no rule, no save version. Walked through in a browser (`pnpm shot --hippos`). | The owner's look at the dance. Further ideas of this kind (frogs, a cat on the roofs) are not decided. |
| Missions 4 to 6, prepared as drafts | `feat/m04-dalmuth`, `feat/m05-orrin-marsh`, `feat/m06-kurem-dovar` | The frame for drafts is in `tools/drafts` (`D_draft_missions`): a mission is prepared and played on today's core without touching the game. Each branch holds a brief and a starting point; the work on them is done side by side. | Each draft: design, map, data, texts, buildings, measures, and what it needs of the core. Then they are joined one by one, and the core gets the rules they name. Missions 3, 4 and 5 are joined. All four drafts are finished as drafts (2026-12-26); how to join them: `handoff.md`, section 5. |
| A level is a folder | none (merged) | Asked for by the owner: is it simple to throw in a level? Analysis and plan: `docs/planning/adding-a-level.md` (`D_level_is_a_folder`). Built: steps 1 to 5, one list of missions that everything follows, the models of buildings as data, and what a mission has and says of its own in its folder; a made-up third level is put through it by a test, and tests go through the list. No rule, word or save changed. | Nothing. The looks and portraits these tests found missing (`M2-26`) are the next line. |
| People of mission 2 | none (merged) | The water carrier, the healer, the mender and the reckoner have a figure, a portrait and an entry in the Almanac (`D_mission_2_people`). Checked in emulation. | A look on a real phone: whether the four are told apart at the two farthest steps. |
| Left over from mission 1 | none (merged) | The time budget test (`pnpm budget`), development entries only with `debug=1`, a smaller first download. | The budget test has not run on GitHub yet: it runs with the label `full-check`. |
| Accounts and cloud saves | none (proposal merged) | Step 1, the analysis and proposal, is written and merged: `docs/planning/accounts/accounts-proposal.md`. No code and no specification text changed. | The owner answers the questions of its section 10. Then step 2: the plan of work and the exact new texts for the specification and the terms, on a new branch. |

The campaign has one story and the rules that carry it (`D_campaign_arc`): the specification, the
roadmap and the story bible follow the owner's choice. Mission 2 is built in two deliveries, the
first at 37 sessions in the best case and 48 in the realistic one. The draft letters of missions 2
to 8 still need the corrections listed at the end of `docs/story/campaign-arc.md`; five new names
wait for the owner.

The map can be moved with anything in hand and one press steps back one level
(`D_hands_free_and_folding_notices`). A real mouse and a real trackpad have
not been tried; the menu has a row that sets what scrolling does.

The Council pays for deeds (`D_council_pays_for_deeds`): mission 1 starts with 500 rings and sends
the rest for eight steps of the town; debt is small and only for water and food. A town from an
older save keeps its old terms, so the rule is seen in a new game. Of the ideas for decisions
through the year (`docs/planning/m1-decisions-through-the-year.md`) the owner chose D, the
Council's question; it is built. It has been measured by the settler and not yet played by a
person. Accepting is never worse than declining: the choice is whether the town works for it.

The Herald has several lines for a moment and letters inside mission 1 (`D_voice_variants`), and
music follows the town (`D_music_moods`): a piece for the start, one for the routine, one for
trouble. Nobody has listened to the 103 new recordings in the game yet, and the levels of the
music are measured, not heard. A town that empties counts as trouble for
the music (`D_town_lost`). Three pieces are few for a long town: a second routine piece and a
second trouble piece are proposed.

The people of the streets have new bodies, clothes, tools and walks for every kind
(`D_figures_own_code`), and nobody walks into the river any more. How the motion looks on a real
screen is for the owner to judge.

Fire and hunger are seen on the map without opening a panel (`D_fire_and_hunger_seen`). The staged
town `?debug=1&game=1&staged=1` shows both. The cost on a real phone with many fires at once has not been
measured; the amount of dust and how many yards smoke at a time are for the owner to judge.

The new title is merged (`D_title_living_valley`): the living valley, drawn from the game's own
models, with a still fallback. How it runs on a real graphics card and a real phone is for the
owner to try.

The reference book is merged (`D_reference_book`): a book generated from the content data, links
"how it works" from panels and cards, a watch post that explains its round, and a treasury
that says what comes in.

The voice in the game (`D_voice_in_game`) and the title with saves (`D_title_and_saves`) are
merged, and so are the milder fire and the Council's grain (`D_fire_milder_and_council_grain`).
The three own goods chains are merged as documents and data (`D_goods_own_chains`); their
buildings and rules are built with the missions that need them (roadmap section 3, the table
"Where the three own chains are built").

## Decided by the owner, not yet in `decisions.md`

These are recorded here until the pull request of each line adds its entry.

- 2026-12-24: the game is to be good on a phone and a tablet: touch mechanics for every
  device, the tablet in both orientations, then a phone held sideways. The first devices are
  an iPhone and an iPad. Changed the same day: a phone held upright gets its own arrangement
  (`D_touch_upright_phone`) instead of a "turn the phone" screen; sideways stays supported.
- 2026-12-24: the game keeps its opening view; the owner looks for well ground without help
  from the camera.
- 2026-12-24: more spoken lines are wanted, two or three variants for an event that repeats,
  chosen at random (`D_voice_variants`).
- 2026-12-24: finish mission 1 and go on to mission 2 sooner; the game gets deeper mission by
  mission.
- 2026-12-24: accounts with cloud saves are wanted, so that players are kept apart and a town
  travels between devices. The design comes first; nothing is built yet.

## Waiting for the owner

- Missions 2 and 3 were made easier for a beginner (`D_hall_after_baskets`, `D_stair_gets_its_bricks`): a person's play of both.
- Goods, taken one way for now: the Russian name of the silt yard, the price of name cords
  (75), and about three more sessions of work in the later milestones that the roadmap's sums
  do not count yet (risk R-21).
- Fire and grain, built one way for now: fire at 8 % a month and 10 % a day (a town with no
  watch post won 17 of 20 measured runs; 6 % would give 19); the barley goal now usually
  needs the second harvest, because stalls carry the first one to the houses; the new labour
  rule "food hands" holds in every town; a town saved before the change gets no grain.
- The reference book, built one way for now (the end of `D_reference_book`): its name, whether
  it stops the clock, which picture stands for townspeople, whether the Council's letter of
  mission 1 should say that its rings are a stock, and whether a watchman should prefer
  buildings at risk (a rule change, not made).
- Eight questions about the draft letters of missions 2 to 8 (names of places, numbers spoken
  aloud, the ending): `docs/story/drafts/do-not-record-yet/README.md` on `voice/more-lines-ru`.
- Six choices about saves, built one way for now: whether
  Escape with nothing open brings up the menu; the key of quick load; several towns side by
  side or one; the saves list over the town or as a full screen; whether a loaded town comes
  back paused; the provisional numbers in `apps/game/src/saves/tunables.ts`.
- Listening to the 23 spoken lines in the game: nobody has heard them yet, they were only
  measured. Four recordings differ a little from the reading guide (`pnpm voice:check` lists
  them): the letter has one pause of 962 ms where 900 is allowed, and three lines run 0.3 to
  0.4 s over their length.
- The device check on an iPhone and an iPad (`docs/planning/touch/device-check-ru.md`), and the
  touch plan with its open assumptions (`touch-plan.md`, section 12): the home screen as the
  recommended way, OK as the only way to build by touch, the opening zoom, and whether touch
  belongs to release 1.0.
- The questions of the accounts proposal (`docs/planning/accounts/accounts-proposal.md`,
  section 10), first of all: who may sign up, how a player is identified, and where the
  service runs. Questions of law in it need a qualified person.
- Names and stress marks in the story, checked by ear.
- Performance of mission 1 on the target Mac (roadmap M1-53, M1-54).

## Next, in order

1. The lines in the table above, each to its pull request.
2. The owner's pictures of the upright build on the device, then an overview map and the next packages of the touch slice.
3. Findings of the second round of browser playtests (`docs/playtest/browser-round-2/`, four
   reports). The food and fields group is mended and merged (`D_food_and_fields`): marks on
   the ground show where a tool may stand and where it will work, the plot tool says how
   often the flood comes, and the barley goal says what it counts. Four choices from that
   work wait for the owner (the end of the decision entry).
4. Every find of every round has a row and a state in `docs/playtest/triage.md`; the open ones
   name the milestone they go to.
5. The rest of milestone M1: the owner's check of ten points (`docs/playtest/owner-check-ru.md`),
   the time budget test of the simulation, the figures of mission 2 above the budget
   (`D_m1_leftovers_budget`), the golden replays, the acceptance audit, the second originality review, the milestone tag
   (roadmap M1-38 to M1-57).
6. Milestone M2 (town economy, missions 1 and 2), with the touch track beside it.

## How to pick the work up

1. Read `CLAUDE.md`, this page, and the last entries of `worklog.md` and `decisions.md`.
2. `git fetch`, then check out the branch of the line you continue. Read the brief in its
   pull request, or the row above if it has none yet.
3. Run `pnpm install --frozen-lockfile`, `pnpm assets`, `pnpm check`.
4. Before a pull request: `pnpm check`, `pnpm build`, `pnpm origin-check`, `pnpm shot --game`,
   `pnpm shot --play`, and the browser check of the line itself.
5. When a line is merged or changes direction, update this page and add an entry to
   `worklog.md` in the same pull request or in a small one of its own.
