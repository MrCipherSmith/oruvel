# Work log

Dated entries, oldest first; new entries go at the end. Each entry says what was done, what
changed and where to find it. Facts about the work only. The current state is in `status.md`.

## Before this log

This repository starts from one commit, so the earlier steps are listed here once.

- Planning: discovery, problem statement, stack decision, architecture, the PRD, the roadmap
  and the consistency report (`docs/planning/`).
- Milestone M0: the engine and asset spikes (`docs/m0/`).
- First playable mission 1, "First Furrow": roads, house lots, wells, flood plots, the
  granary, stalls, watch posts, fire, the treasury, the mission goals, autosave.
- Playtest kit and scripted settler (`docs/playtest/protocol.md`, `tools/playtest`,
  `tools/settler`), headless round 1 (`docs/playtest/headless-round-1.md`).
- The owner's first session on the live build and what followed from it: guidance, tools that
  stay in hand, the demolish highlight, level ground for houses, street life, the harvest
  reaching the store, mood counting water, debt with a safety net (see the decision entries of
  2026-12-23).
- Story bible, the script of mission 1 and the voice direction (`docs/story/`); the recorded
  lines of mission 1 (`assets/src/voice/`).
- Browser playtest round 1 with four personas (`docs/playtest/browser-round-1/`) and the fixes
  made from it (decision entries `D_offroad_warned` to `D_herald_tells_fire_and_debt`).

## 2026-12-24

- The project moved to this public repository (`D_repo_public`). The live site follows its
  `main`.
- Checks: a topic branch is checked through its pull request only; `main` runs the headless
  tier; a change to documents alone skips the browser tier (`.github/workflows/ci.yml`,
  `CLAUDE.md`). The played browser session draws coarsely while it only waits
  (`tools/shots/src/play.ts`).
- Six lines of work were started; their state is in `status.md`:
  voice in the game; the title screen and saves; milder fire and grain from the Council; three
  own goods chains (finding O-7); play on a phone and a tablet; accounts and cloud saves.
- The touch analysis was finished: `docs/planning/touch/touch-proposal.md` on the branch
  `docs/touch-play`. Main findings: the layout needs about 1,000 px of width; the camera
  cannot zoom or turn by touch; with a tool in hand every touch builds; what the pointer told
  is lost without hover. The owner chose the scope (tablet, and a phone held sideways).
- This journal was started (`docs/journal/`).
- Voice in the game was merged (`D_voice_in_game`): the Council's letter and the news of
  mission 1 are spoken in Russian with the words on screen; a voice button holds volume and
  mute; English shows the words without sound. New commands: `pnpm voice:encode`,
  `pnpm voice:check`, `pnpm voice:measure`, `pnpm shot --voice`. Pictures:
  `docs/m1/voice-strip-ru.png`, `voice-letter-ru.png`, `voice-setting-ru.png`.
- The touch plan was merged as documents (`docs/planning/touch/`): the device check comes
  first; then a first slice of ten sessions (MT-01 to MT-06) after which no touch builds by
  accident and the view moves, zooms and turns by touch; then the tablet (MT-07 to MT-14) and
  the phone held sideways (MT-15 to MT-22). `spec-corrections.md` holds the exact corrections
  to the specification; none is applied yet. Found on the way: a new town opens at 54 px per
  unit, while `D_zoom_closer` names 36 as the default.
- The proposal for accounts and cloud saves was merged as a document
  (`docs/planning/accounts/accounts-proposal.md`). It recommends: play without an account
  stays; passkeys with a pairing code and a recovery code; a small service beside the game
  under the same address; sign-up by invite code first. Measured: a save of mission 1 is
  about 6 to 7 KB as a file. Found on the way and needed by other lines: a town has no id of
  its own in the store, and the profile store has no caller yet.
- The title screen and saves were merged (`D_title_and_saves`): the game opens on a title with
  "Continue" first; a saves screen over the real store; in the town a menu with save under a
  name, quick save and quick load; several towns are kept side by side; loading restarts the
  page on the chosen save. A town begun from the title reads the Council's letter aloud at
  once, because the press on the title is the gesture that sound needs. New command:
  `pnpm shot --saves`. Pictures: `docs/m1/title-ru.png`, `saves-screen-ru.png`,
  `saves-menu-ru.png`.
- Milder fire and grain from the Council were merged (`D_fire_milder_and_council_grain`). Fire:
  two tunables in `risk.json` (8 % a month, 10 % a day). Grain: the first granary with a road
  gets 20 barley once, a day after it is placed (`treasury.councilGrain`; save version 5). A
  labour rule was added so that the grain reaches the houses: a stall that holds or can fetch
  food, and the store it fetches from, get their smallest crews first. Measured on 20 seeds:
  the first house is fed on day 35 instead of 110. Side effect: 60 barley in store usually
  comes with the second harvest. `pnpm balance` gained plans without a post and what-if
  switches. The spoken granary line waits for the town's own barley.
- The three own goods chains were merged as documents and data (`D_goods_own_chains`, closing
  finding O-7): silt, sun-dried fish and name cords came in; fowl and jewellery went out;
  resin stays an import. 25 goods; bricks from silt with clay as a second recipe. Mission 1
  plays the same: `tests/scenarios/goods-list.test.ts` compares the town under the old and
  the new list. A save that names a retired good loads once its stock is dropped
  (`packages/save/src/retired-goods.ts`); every path that opens a save goes through
  `apps/game/src/saves/revive.ts`. No building and no rule in code yet.
- The browser check of the game view failed once on the hosted runner and passed locally: it
  counted writes around a pause, and the save a running town gets every ten seconds can land
  on the frame before the pause. The check now asks whether the newest save holds the tick
  the town stands at (`tools/shots/src/gameLayout.ts`).
- The touch plan was brought in line with two pictures of the live game on a phone
  (`docs/planning/touch/touch-plan.md`, section 13; the pictures are not kept here). The
  window was far lower than every emulated one: 826 x 256 CSS px in sight. The slice grew
  from ten to eleven sessions and starts with a step "see and reach" (MT-01 and MT-06a); MT-06
  is split in two; a low window is one under 500 px of height. The device check asks for
  three more pictures. The first step was started on `feat/touch-see-and-reach`.
- The first step of touch play, "see and reach", was merged (`D_touch_see_and_reach`; MT-01
  and MT-06a). The page follows the part of itself that the browser shows
  (`apps/game/src/window/`), and a window lower than 500 px has its own arrangement: a
  one-row status, a top bar in one line at 826 px, the guide put away behind a switch beside
  the dock, a letter whose buttons stay in sight, the menu in two columns. A window of
  1024 x 640 and larger is unchanged. `pnpm shot --game` now also walks three low windows
  (`tools/shots/src/touchLayout.ts`). With `debug=1` a line at the top edge shows the sizes
  the browser reports. Not checked: any real phone, touch input, safe-area insets other than
  zero.
- The second round of browser playtests was played on the live site (commits b41ed1e and
  08b536b): first-time player, evening builder, efficiency player and breaker, 30 to 47
  minutes each. Reports: `docs/playtest/browser-round-2/`. No crash, no console error, and
  every load gave back the saved town. Nobody reached 250 residents; the towns stalled on
  food and on slow arrivals. No fire started in any session, so the milder fire could not be
  judged and may be too mild. The breaker's pictures of low windows show the state before
  the first step of touch play.
- The first step of touch play was tried on a real phone held sideways. The page filled what
  the browser shows (826 x 378 CSS px) and the dock was in reach. Four things did not hold:
  a build tray stayed open over the map after a card was taken, a refusal note lay over the
  dock, the top bar stood on two lines, and there was no way to zoom. The line of sizes from
  that phone showed why the bar wrapped: the browser had already moved the page clear of the
  camera cut-out and still reported a left inset of 62, which the page added again.
- The upright phone and touch gestures were merged (`D_touch_upright_phone`). A window
  narrower than 500 px is "tall": status strip on top, goals and the letter, bell and menu
  under it, the dock in one row at the bottom with pause, one speed button, the undo chip and
  the camera buttons above it; letter, menu, panels and saves rise as sheets. In every
  arrangement one finger pans, two fingers pinch or twist (`apps/game/src/input/touchGestures.ts`),
  and a finger builds by taps and a confirmed draft, never by a drag. By touch a tray folds
  when a card is taken, and notes stand in a bar above the dock. An inset is kept only where
  the page lies under it (`insetsUnderPage` in `apps/game/src/window/viewBox.ts`; the
  recorded line is its first fixture). The design brief and five pictures of the mock are in
  `docs/planning/touch/upright-option.md`. `pnpm shot --game` also walks the upright sizes
  and a sideways one by touch (`tools/shots/src/touchUpright.ts`). The debug line gained the
  screen's size and the padding kept. Not checked: any real phone for the upright
  arrangement, the gestures by a hand, the inset rule beyond the one recorded line. The owner
  asked for an overview map; it is scheduled as the next touch step.
- The food and fields findings of the second playtest round were mended and merged
  (`D_food_and_fields`). No rule, tunable, data file or map changed, and every seed of the
  balance runs ends with the same state hash as before. With a building, house lots or a plot
  in hand the ground carries marks where the tool may stand, from the core's own placement
  check (`view.placeable`, `apps/game/src/tools/placeMarks.ts`): filled where it will work,
  hollow or barred where it will not. A refusal says where the marked ground is. The plot
  tool says how often the flood covers the ground and what the plot would give. The goal
  reads "In the granaries: Barley", and stall food is one number in every panel. Measured
  with two new settler plans: a town with fields at the edge of the plain wins 3 of 20 seeds,
  the same town on ground every flood covers wins 20 of 20. Found on the way: the opening
  view shows no ground a well can reach (the nearest is 14 tiles from its middle). Not
  checked: the marks on a real phone; there is no legend for the three mark shapes.
- The owner played a town on a desktop and named four things: the map cannot be moved while a
  tool is in hand and a tray covers it; the people are drawn and move poorly; notices stay
  over the map and should fold, not vanish; the hints say too little (how a watchman works,
  who answers for what). Four lines of work were started from it, each on its own branch
  (see `status.md`). The owner also decided that the opening view stays, and that mission 1
  keeps its money as a stock from the Council with no tax, said plainly.
- The reference book was merged (`D_reference_book`). No rule and no tunable changed. A book
  of 34 entries in nine sections is generated from the content data when it is opened (every
  number is a parameter; a test changes rule numbers in the data and finds them on the page),
  with the kit's own icons as pictures. Ways in: a "?" button, the menu, key H, and "how it
  works" links on panels, a house's needs, the Herald's cards and the treasury's note. A watch
  post's panel says how its round goes and why nobody leaves, and the ground its round can
  look after is washed on the map; a house with the fire sign names the one thing its watch
  lacks. The treasury says that the town earns nothing itself in this mission and what the
  Council sends and when. The core gained three read-only answers about a round
  (`packages/sim-core/src/systems/walkers/round.ts`). `pnpm shot --book` walks the book at four
  sizes. Not checked: a real phone; the wash of a round does not follow a road changed while
  the building stays selected.
- Three directions of a new title were built and shown; the owner chose the living valley.
  A study of the people was written, the owner chose the project's own code with design
  sheets as a guide and larger people at the closest zoom steps. Texts of 103 more spoken
  lines and letters were pushed for recording on `voice/more-lines-ru`.
- The reference book's key H lost a press after the book opened or closed on a slow frame: the
  book put its listener on and took it off one frame late. The hosted checks found it; the
  listener now stays on, and the book walk sends two presses in one task.
- The new title was joined with the reference book and merged (`D_title_living_valley`). The
  picture is grown from one seed and drawn from the game's own models by a small renderer of
  its own; one picture stays under the title, the saves list and the "waking" card. It steps
  down to a lighter load on small or slow devices, stands still for less movement or without a
  graphics card, and is painted to a plain canvas where there is no WebGL. `pnpm shot --title`
  walks it. Not checked: a real graphics card and a real phone.
- The owner played on and named a hole in mission 1: a town can be built into debt at once and
  then left alone. Chosen: the Council pays for deeds. The recordings of 103 more lines
  arrived. A proposal for one story through the eight missions was written. Three more wishes
  were taken down: controls on a computer, music, and mission 2 sooner.
- The map moves with anything in hand and the Herald's cards fold, both from the owner's session
  on a desktop (`D_hands_free_and_folding_notices`). A trackpad scroll moves the map and a wheel
  zooms, told apart by a small tested rule, with a menu row for when the guess is wrong; the
  middle button and Space with a drag move the map too. Escape and the right button step back one
  thing at a time, and a tray folds when its card is taken. A card folds by itself into a chip,
  and the Bell counts only warnings the player has not seen. `pnpm shot --game` walks all of it
  (`tools/shots/src/handsFree.ts`). Not checked: a real trackpad and mouse, a screen reader.
- The owner listened to the music that was found and chose music that follows the state of the
  town.
- The owner tries intermediate versions on the live site, so the long browser tier now runs for
  big updates only: on a pull request with the label `full-check` (see `CLAUDE.md` and the head
  of `.github/workflows/ci.yml`).
- The owner chose the story "What is lent" for the eight missions, a bundle carried from town to
  town, a yearly order from the first town as the trade of mission 2, and the rules that go with
  them (`D_campaign_arc`). The specification, the roadmap (247 tasks up to release 1.0), the story
  bible and the naming list were brought in line. Documents only. The numbers are sums on paper
  and wait for settler runs.
- The people of the streets are new (`D_figures_own_code`): one skeleton in the project's own code,
  ten kinds with their own outline, clothes and tools, clips that keep the feet on the ground, and
  larger figures at the closer zoom steps. The owner had seen people walk into the river and vanish.
  They were on their way to or from the fields when the flood moved: an outing now takes only a way
  that stays above the water, and somebody who has to go fades out instead of vanishing.
- The owner wants a town that can be lost, in one plain way for every trouble, and disasters that
  are seen on the map (rows in `status.md`).
- The owner found that the reference book does not scroll under the wheel. The game took every
  wheel event while a window was open over the map, so the menu and the list of saves were held
  as well. Such a window now scrolls its own page; the map and the zoom of the page stay still
  under it. The browser walk of the book turns a real wheel from now on. The pictures of people in
  the book still come from the old figure recipes and are being drawn anew.
- The Council pays for deeds (`D_council_pays_for_deeds`), several recorded lines for a moment and
  letters inside mission 1 (`D_voice_variants`), and music that follows the town
  (`D_music_moods`) were joined into one tree. Lines that are only true without the Council's
  deeds are held back while the deeds stand. Of the ideas for a yearly decision the owner chose
  the Council's question, and agreed that debt is for water and food only.
- The people in the reference book have portraits drawn from the same figures as the people on the
  map (`D_people_portraits`), and every entry has a picture of its own kind. Still weak: the
  picture of a path, a few pictures used twice, and buildings in flat tones beside lit people.
- Fire and hunger are seen on the map (`D_fire_and_hunger_seen`): smoke, flame, soot and a fall into
  rubble on a burning house, steam where water reaches it; a lit hearth in a fed yard, dust and
  empty baskets in a hungry one. The picture follows the simulation and changes no rule. The first
  smoke read as boulders and was drawn again as one soft material.
- The title's valley walks the people of the map instead of the old dolls (`D_title_people`): one
  mesh each and the motion of its bones, written by the asset build, so the title loads no
  renderer. The old figure recipes are now used by the review sheets only.
- Started after the owner's play: clearer signs over buildings, a compact top bar with the goals
  as icons, no fire risk on empty lots, and new families that come by road.
- A town can be lost (`D_town_lost`, `docs/planning/town-lost.md`): the rule in the simulation,
  the monthly annals behind the story, warnings and two letters, the last evening over the
  player's own town, the last screen. The debt ending is gone. Measured: 40 good plans win on the
  same day as before and none is lost; towns without food, water or a watch are lost between day
  768 and 1752, and a rescue begun at the first letter saved every one of them. A month in which
  families set out for the town is passed over too, so that a rescue in the last month counts.
  When it was joined with the title's new people, the family of the last screen became one of
  them (`title/leaving.bin`), and the music learned to hear that a town empties. Walk:
  `pnpm shot --lost`.
- Empty lots do not burn, and new families walk by the roads (`D_empty_lots_do_not_burn`,
  `D_families_take_the_road`), both after the owner's play. A lot nobody lives in gathers no fire
  risk. Families who come and who leave join the road where that is shorter for them, look for a
  new way when it is cut, and wade out of a flood instead of vanishing. Measured: the median day of
  the victory stays (581), the first year fills at the same pace. Fire was looked at on every
  building of mission 1 (`pnpm shot --fire --only kinds`).
- Signs over buildings were made anew (`D_signs_speak`), because the owner took the old ones for
  floating things and the sign of danger for a fire. Flat plates on the building's own roof: no
  hands, no road, danger of fire. Pointing at one tells the trouble, its numbers and what helps; a
  click opens the panel; the first of a kind is explained once; the book has a page about them.
- A town can be lost and the update with the Council's deeds, the voice, the music, the portraits
  and the look of fire are on the live site.
- Controls on a computer (`D_desktop_controls`, `docs/planning/desktop-controls.md`): an overview of
  the valley that moves the view, five layers over the ground (water, food, fire, silt, flood), the
  map moving at the window's edge and faster with Shift, the count and the price at the pointer while
  dragging, R for the last building again, and a page of controls in the menu. Walk:
  `pnpm shot --desk`.
- The top bar is compact (`D_compact_top_bar`): two lines a cell, every goal a picture and a number
  with its words on a press, the numbers kept after the victory, and no guide once the mission is
  won. At 1280x800 the bar went from 111 to 74 pixels.
- The controls on a computer, the compact top bar, the signs, the empty lots and the family roads are
  merged and on the live site after one full check. The walk of the signs expected two open cards of
  the Herald; beside the overview one is open and the others are chips, so it now counts both.
- Beside the overview the card of a burning building folded as soon as any later news came. It now
  keeps its place until the player opens another card (`heraldLayout`, `holds`).

## 2026-12-25

- The Council's question is started (`feat/council-question`): once a year the Council asks the town
  for one thing, and the player takes it on or declines.
- Browser round 3, the first-time player (`docs/playtest/browser-round-3/first-time-player.md`):
  184 of 250 residents and 469 of 60 barley late in year 3. The goals in the top bar, the overview,
  the sign for a missing road and the hunger warning worked. The worst find: stalls say that the
  granaries are empty while hundreds of units lie in store. Also: a harvest that cannot be carted
  does not say which cause holds, a click on a white mark can be refused, and good and poor marks
  for plots look alike. Work on these is started (`fix/round-3-first-time-player`).
- The Council's question of the year was built (`D_council_question`): from year 2 one letter a
  year, to take on or decline, at no cost either way. 20 seeds: a town that changes nothing keeps
  the first question in 1 of 20 runs, one that works for it in 13 of 20; the day of victory stays.
- The finds of the first-time player were fixed (`D_round_3_first_player`). The empty stalls had
  one cause: a well on the street cut the road to the granary, and one sentence covered five
  different causes. A rule was wrong too: a building beside two roads used one of them.
- Settings, picture presets, recovery of a lost picture and a report file were built
  (`D_settings_and_report`); quick save works under the menu.
- All finds of all rounds were brought into one table (`docs/playtest/triage.md`), and eleven of
  the thirteen open originality points of mission 1 were closed (`D_m1_originality_leftovers`).
- Mission 2 was started (`docs/planning/m2-build-plan.md`): data set 2 and the map Soku Bend,
  the buildings and their place in the picture, and the first line of the rules: labour order,
  tax, wages, the full mood. A town of huts alone stands still, as the paper says it should.
- Four small finds of players were met (`D_families_and_waiting`): the residents tile says how many
  families are on their way, how many set out at the turn of the month and the one thing that
  holds the rest back; a quiet hint about the faster clock while the town only waits; the
  largest size on the card of a field; and a building that cuts a street says so itself.
- The chains of goods of mission 2 were built on `feat/m2-chains` (`D_m2_chains`, save version 10).
  In 19 of 20 seeds a town of tier 3 closes a year with a gain by the end of year 3; tax covers
  wages in every month in 15 of 20, where 18 were wanted.
- The update of mission 1 was merged after the full check and is on the live site: the Council's
  question, the first-time player's finds, settings, families and waiting. A session played by hand
  to year 2 before it found three things, corrected in it: a letter now waits 48 days, the
  residents' note closes with Escape, and a mood of 97 of 100 is no longer blamed.
- The walk of the first browser round read two cards that are on the screen together for a third
  of a second only; it now reads them one after the other.
- The panels of mission 2 were built on `feat/m2-panels` (`D_m2_panels`). What the rules do not
  give yet is staged for the pictures.
- The upright phone was played on a device, and its arrangement became calmer on
  `feat/upright-one-line` (`D_upright_one_line`): one line of news at most, the map button among
  the controls, and the tool in hand at the top in the place of the goals and buttons. With a
  tool in hand 81 percent of a 402 x 874 window stay free, where it was 58.
- Mission 2 opens (`D_m2_opens`, `feat/mission-2`): the panels read the rules and the staged view is
  gone; after the victory in mission 1 "move on" and the title screen lead to Soku Bend; guide,
  Herald, Almanac and the letter on the victory speak of this town. Data, map and models are fetched
  only when it is played. A golden replay over the turn of a year, a save fixture, and towns of the
  settler for the pictures (`pnpm --filter @rc/settler scenes2`).
- Played by hand in the browser to year 3. Found and corrected on the way: a hall lent where no road
  reached it was a dead end (on credit one now builds beside a road only); the price at the pointer
  gave a wrong rest for a loan beyond the limit; the Herald spoke of grain when baskets were stored.
- Mission 2 was joined with the calmer upright phone on `feat/mission-2`: the town's strip stands
  under the goals and steps back while a tool is in hand, and its sheet counts as an open sheet for
  the news. The address `?missions=all` lets the title offer every mission without a win.
- Mission 2 reached `main` with the full check green, but the server did not publish it: it tests a
  commit before it builds the models, and one test looked for the models of mission 2 among those of
  the commit before. The test is gone (the production build asks the same at the right time), the
  release script builds the models first, and the limit for one test is 120 seconds.
- Three things the owner met on a phone, on `feat/one-residents-count`: the number of residents stands
  once, among the goals (`D_residents_once`); every note under the top bar has a cross and closes at
  a press outside it (`D_note_closes`); the menu and the title offer the other town and the mission
  that waits (`D_towns_to_choose`).
- The finds of the efficiency player of browser round 3 are corrected on `fix/round-3-efficiency`
  (`D_round_3_efficiency_player`): water is named only when it holds families back, the question
  before demolishing says what is lost, the plot's panel says each note once.
- The building menu needs one press less, on `feat/one-press-tools` (`D_one_press_tools`): a category
  with one thing to build gives it at once, and with something in hand its category leads back to
  the choice. The browser walks take a tool through one helper, `tools/shots/src/takeTool.ts`.
- Leftovers of the mission 1 audit (`D_m1_leftovers_budget`): `pnpm budget` holds both missions to
  80 % of the design's caps, the development entries open with `debug=1` only and are out of the first
  download (5,622 to 5,088 KiB), the empty `tools/balance` is gone. The budget found mission 2 over
  the cap of drawn people; townspeople now give way to the people of the rules
  (`D_townspeople_give_way`).
- The efficiency player of browser round 3 played mission 1 to its victory
  (`docs/playtest/browser-round-3/efficiency-player.md`): no blocking fault, five smaller ones.
- Mission 2 could not be opened from a page of the version before (`fix/new-version-on-title`): the
  site had dropped its files and the title offered no new version. Now the title takes a new version
  by itself, a release keeps the older files for three days, and the message names the real cause
  (`D_new_version_by_itself`). "Continue" goes on with the story, not with a town that is finished
  (`D_continue_the_story`).
- Pages of older builds move on with an ordinary reload (`fix/old-pages-move-on`), and a page asks for
  a new version when it comes back into view (`D_new_version_by_itself`).
- A page no longer depends on the service worker to learn of a new version, and pages of three older
  builds get out through their entry of mission 2 (`fix/way-out-of-old-builds`, `D_new_version_by_itself`).
- The harvest is visible work (`D_harvest_seen`, `fix/harvest-seen`): the owner saw the people vanish in
  the ripe barley. The field is cut day by day from the side of the road, the reapers stand on cut ground
  before the grain with a sickle, carry sheaves home, and sheaves stand on the plot until the carts have
  taken them. Three new field tiles, a sickle, a clip; no rule changed.
- Buildings can be turned, on `feat/turn-buildings` (`D_turn_buildings`): the draft on a phone and the
  building in hand with a button or R, a standing one from its panel. The heading is part of the state:
  save version 12, both golden replays made anew with the proof that only the new column differs.
- On a low window of 667 px the status and the goals no longer overlap: the folded goals, which keep
  the residents since `D_residents_once`, get the room they need, and the time control goes to the
  second row. The browser walk of the desk controls follows `D_one_press_tools`.
- Walls wear, houses can fall ill and an unhappy town loses families, in mission 2, on `feat/m2-risks`
  (`D_m2_risks`, roadmap M2-11 and the healer's line of M2-12): the mender's yard may be built, the town's
  sheet has a page "Care", the Almanac a chapter, and there are two new signs and a bed in the yard of a sick
  house. Save version 13; both golden replays made anew with the proof that only new state differs. Mission 1
  plays the same. The settler wins mission 2 in 20 of 20 towns, 47 days later on average. The walk of
  mission 2 looks at a town with worn, fallen and sick houses (`scenes2`, `care`).
- Layers and rounds, on `feat/m2-layers-and-routes` (`D_layers_and_routes`, roadmap M2-15 to M2-18):
  seven more layers (four services, tax, staffing, how wanted a place is), three at hand and a list of
  all, the exact value on a press, the fitting layer offered beside a service building. A selected
  service building shows its last rounds on the roads and the homes it passed or missed. Following a
  person lets go cleanly and keeps them clear of the panel. No rule or save changed. New walk:
  `pnpm shot --layers`.
- The evening builder played mission 2 (`docs/playtest/mission-2-round-1/evening-builder.md`); the finds are
  corrected on `fix/evening-player-mission-2`. Every plot with hands shows its crew on every day of the
  cut, wherever it lies, and nothing goes in one blink at the turn of the month
  (`D_reapers_on_every_plot`). The house panel no longer contradicts itself, food is counted ahead,
  bad neighbours are named, an idle hall leads to the page of hands, and what is in hand stays in
  sight (`D_evening_player_mission_2`). No rule changed; both golden replays are as they were.
- The three lines of work are joined on `feat/m2-care-and-layers`; the layer of the menders became a layer of
  how worn every building is.
- A shared or remembered address leads to the game (`D_address_to_share`, `fix/share-address`): a canonical link in
  the page, and a visit to `version.txt` goes to the game once the service worker is there.
- The visiting caravan is built on `feat/visiting-caravan` (`D_visiting_caravan`, FR-TRAD-10), as the owner
  approved it (`docs/planning/visiting-caravan.md`; section 9 says what differs). Twice a year a drover comes to
  a town of mission 1, stands by the granary for 48 days, buys barley and sells dates and pack donkeys in a
  shop with arrows, amounts, sums and both purses. Save version 13 with its migration and fixture; both golden
  replays made anew with the proof that only the new fields differ. The settler trades with `--trade`; the
  browser walk is `pnpm shot --caravan`. Measured: the bands hold in the shipped and guided plans; a settler
  that spends its purse on dates does worse in three weak plans, so the shop warns of a low purse. Drover and donkeys are stand-ins until their models are made.
- The figures of the visiting caravan (`D_caravan_figures`, `feat/caravan-figures`): the drover, two pack
  donkeys that follow in his steps, a donkey for a granary's yard, pictures of dates, the donkey and the
  drover for the shop. Seen with a stand-in (`pnpm shot --caravan-figures`); the rules come from
  `feat/visiting-caravan` and are to be joined with it.
- The caravan's rules and its figures are joined on `feat/caravan`, which stands on `feat/m2-care-and-layers`. The
  caravan is save version 14 (`v13_to_v14`), after wear and sickness with 13; both golden replays made anew with the
  proof that only its own state differs. A granary that falls in from wear keeps its donkey as after a fire. A deal no longer
  takes grain from under rubble: found while joining. The donkeys count among the 240 people of the picture, and
  a town opened again shows them on the side they came from. An impossible amount in the shop leaves a dash in
  place of sums nobody can have.
- The town's sheet has the pages "Overview" and "Stores", on `feat/m2-stores-and-overview`
  (`D_stores_and_overview`, the rest of roadmap M2-19 and M2-20). "Stores" says whether the food lasts to the
  harvest and, for every good, what is made, used and missing; a press on a good shows its makers, stores and
  users on the map, with a way back. The sheet opens at the matter that may not wait, else at "Overview".
  Seven pages fit an upright phone of 360 px. No rule or save changed. The walk of mission 2 looks at the new
  pages, and at two smaller windows (360 x 740 and 667 x 375).
- The pages "Overview" and "Stores" are merged. The time control no longer repeats the speed in words, and the goals
  fit the smallest upright phone (`D_time_said_once`, `fix/time-said-once`).
- Calmer messages, hints, words for signs and the keyboard (`D_hints_and_topics`, roadmap M2-22), on
  `feat/m2-hints-and-topics`: one card for a subject with a press to the next, two cards and four chips
  at most, a setting for each subject; between a quarter and a third as many cards open as before, measured in the
  settler's towns of both missions. Five hints that come once, the names of signs for pointer, finger and
  keyboard, every panel by keys alone, contrast held by a test. No rule or save changed. New walk:
  `pnpm shot --keys`.
- Hints and calmer messages (`feat/m2-hints-and-topics`) are joined with the caravan, the pages of the town and the time
  control on `feat/m2-messages`; the caravan's messages became a subject of their own.
- A proposal for caravans between the player's own towns and for guests from far lands (`docs/planning/caravans-of-own-towns.md`,
  `D_own_caravans_proposal`, roadmap M3-43), with a short page for the owner in Russian. Documents only. A rough form of the rule was
  measured in a throwaway copy with the scripted settler: a caravan with barley twice a year cuts the months of hunger in mission 2
  from 37 to 10 over 40 towns and leaves the day of the victory where it was; a town that always buys all of it wins 15 times in 20.
  Three invented names of peoples joined `docs/naming-list.json`, searched once. The owner approved it the same
  day and made the four choices (`D_own_caravans`); the build of delivery 1 began on `feat/own-caravans`.
- The first years of mission 2, on `feat/m2-early-years` (`D_m2_early_years`). A new tool of the settler,
  `early`, measures how long a player has nothing worth doing; the cause was hands, not rings. Twelve families come
  with the steward, hall and reckoner get their smallest crews before the workshops, and a long drag of paving
  paves the part that is allowed. Waits of more than two minutes in the first two years: 5.0 a town before, 0.8
  after, over three plans; the third year is not better. The shipped plan wins 20 of 20, median 6.0 years (5.9
  before); mission 1 has the same days and hashes. The golden replay of mission 2 was recorded anew.
- The interface was looked at for marks of a machine-made look (`D_interface_tells`, `docs/design/interface-audit.md`), on
  `feat/interface-own-look`: side stripes, pills, the gradient of the main button and two signs with two meanings are
  gone; a warning is told by a filled sign and a frame round its card. Three directions for a look of its own were tried in
  the running game and wait for the owner's choice. No rule, save or text changed.
- The caravan from Naveth is built on `feat/own-caravans` (`D_naveth_caravan`, FR-TRAD-11, delivery 1 of
  `docs/planning/caravans-of-own-towns.md`). It calls on Soku Bend in Sprout and Thresh from the second year on, sells barley at 4
  rings and hands over the first sack as a gift; a hungry town is visited too. The finished Naveth is noted beside the won
  missions and changes one sentence of the Herald's. The shop shows one side for a caravan that buys nothing. A carter with a straw hat
  and sacks on the donkeys. Save version 15: a town of mission 2 in progress gets the caravan as well; both golden
  replays made anew with the proof that only the new state and the new caller differ. New walk: `pnpm shot --own-caravan`.

## 2026-12-26

- The clean-up of the interface and the caravan from Naveth went live. The runs of the caravan were repeated together with
  the first years of mission 2 (`D_naveth_caravan`). The walk through mission 2 found two older faults, both repaired: on a touch
  screen a press on the map was played again as a click and followed a link of the panel it had just opened, and the
  town strip left a narrow window when the days of Naveth's order were shown.
- The owner chose the look "clay and knots" and approved its first stage; the other surfaces are being built on `feat/clay-and-knots`.
- The build of delivery 2 of the caravans, from Soku Bend to Naveth, began on `feat/soku-bend-caravan`.
- The caravan from Soku Bend is built on that branch (`D_soku_bend_caravan`, FR-TRAD-12). Once mission 2 is won it calls on a won
  Naveth in Sprout, buys barley at 4 rings and sells pottery that lifts the mood for two months; Imrel keeps Thresh. A town can have
  several callers now, one caravan at a time. Save version 16. Mission 1 plays to its victory with the same hashes, both golden
  replays keep theirs, and in 20 won towns played on nothing moved beyond the noise. New walk: `pnpm shot --later-caravan`.
- The interface has a look of its own (`D_clay_and_knots`), on `feat/clay-and-knots`: clay is pressed, cord is counted,
  linen is read, cloth belongs to the drovers. The owner chose it from three directions and approved the first stage on
  pictures; the second stage brought in every other surface, from the panel of a building to the title. Six sizes of type
  in place of about twenty; the goals of a small phone are no longer covered at the size 115 %. Rules:
  `docs/style-guide.md`, section 15; surfaces and what is left: `docs/design/interface-audit.md`. No rule, save or text changed.
- "Clay and knots" is merged and on the live site; the full check on GitHub was green. Two checks that waited a fixed time
  now wait for what they look at (the wheel in the book, the tooltip).
- Missions 3 to 6 can be prepared side by side (`D_draft_missions`): `tools/drafts` lays a draft over mission 2 for the
  scripted settler and for the development server, so it is played in the real game while the game's packages stay as they
  are. Four branches hold a brief, limits, acceptance rules and a starting point each. No rule, save or text of the game changed.
- The breaker's finds D-1 to D-11 in mission 2 are repaired on `fix/breaker-mission-2` (`D_breaker_mission_2`): a drag let
  go over a plate says so, each vendor's round is drawn as a way of its own, the guide asks for the six lots the founders
  fill, the tables of tax and wages count what the purse can pay, refusing the yearly order asks first, paving over a
  path in use can be undone, and five smaller ones. That founders take a lot each was built, measured and dropped:
  the evening builder's town waited longer with it. No new saved state; the golden replay of mission 2 made anew for the
  vendors' ways alone. D-12 and D-13 followed on the new look: "undo" has room for its words at 800x600, and no sign's words
  lie over the reason why something was not done (`pnpm shot --keys --only narrow`).
- Naveth's caravan buys baskets and pottery on `feat/naveth-buys-wares` (`D_naveth_buys_wares`, FR-TRAD-13), after the owner could sell nothing in a town in debt.
  Ware is sold where it lies ready, out of a full workshop too, at 5 and 6 rings from a purse of 120 a visit; "All" leaves what the homes, the
  Council's deed and the order need. A town in progress gets it once, by the command `letVisitorsBuy`; the save version stays 16. The golden replay of
  mission 2 changed by its data alone. A town the owner sent sells its 24 baskets at the next visit and comes from -300 to -180 rings; without more
  hands and tax it falls back within two years. Over 20 towns a plan the victory comes when it came before, and workshops built for the caravan
  win no more towns. The walk `pnpm shot --own-caravan` has a town in debt now.
- The guests from far lands are built on `feat/far-guests` (`D_far_guests`, FR-TRAD-14, delivery 3 of
  `docs/planning/caravans-of-own-towns.md`): three peoples, one at a time, once in 3 to 5 years from year 3 of mission 2 on, each with a friendly
  choice of two or none. The first runs showed that guests in Sickle made Naveth's grain late, so they come in Firstwater now.
  Advice on the water in the fields took the place of the flood foretold, which belongs to mission 3. Over 40 towns no choice is better than
  the other and the victory stays where it was. Save version 17; mission 1 keeps its hashes. Several callers may wait outside a town.
  The figures are placeholders; `docs/design/far-guests.md` is the sheet for drawing them. New walk: `pnpm shot --far-guests`.
- The three peoples from far lands are drawn on the same branch (`D_far_guests_figures`): the placeholders, listed in the last section of
  `docs/design/far-guests.md`, are gone. Each has a shape of its own, clothes, something that goes with them (a woolly animal, a cart, goats), a
  greeting and a portrait; the sapling is a young tree with a sign that it was given. Two palette slots were added. Pictures only: rules, saves,
  texts and hashes are the same. Found by looking: the coat of pockets read as chequered cloth, the sapling's foot was inside the granary's platform,
  and the disc on its stick faced the ground. All three are mended.
- What it takes to add a level is written down (`docs/planning/adding-a-level.md`, `D_level_is_a_folder`): the core is common, the wiring is for two missions, about 27 files for a third. Its first five steps begin on `feat/level-is-a-folder`.
- Steps 1 and 4 of it are built: one list of missions (`packages/content/src/missions.ts`) that the game, the data, the maps, the build and the shipped
  models follow, and the models of buildings as data. An unknown mission is refused; a kept town of one is opened as before. A made-up third level in
  `tests/missions.test.ts` proves that its files in the first download, or a building without a model, stop the check.
- Steps 2 and 3 of it are built: what a mission has of its own is read from `own.json` in its folder, as the drafts write it (`packages/content/src/missionSet.ts`), and
  its briefing and letters stand there too and arrive with its data. Ten texts moved word for word; content versions, replays and saves are the same. The build stops as well when
  a later mission's document outside the folders slips into the first download, which has the same 232 files and is 2.5 KB smaller. Mission 2 was opened without a network in both languages.
- Step 5 of it is built: `tests/every-mission.test.ts` and the tests of figures, portraits, models and the budget go through the list of missions; mission 2's exact tests stay. Found by it:
  four walkers of mission 2 are still drawn in plain clothes and have no portrait. Tests that write temporary folders remove them, also after a failure. The settler sums the town once while nothing
  changes; his towns are the same, and the test of mission 2's crown takes half the processor time.
- The guests from far lands are merged and live. On the live site each of the three peoples was opened in a phone's window and one choice of each was taken, without an error. In progress: prices and barley at Naveth's caravan, messages into the bell, the way out of debt in mission 2, a level as a folder.
- Fairer prices and grain for Naveth's caravan on `feat/fair-caravan-prices` (`D_fair_caravan_prices`, FR-TRAD-13), after two questions of the owner: baskets
  bring 7, pottery 8, and spare barley is bought at 3. "All" keeps the bread until the next harvest and for 15 months more: the reckoning of mission 1 starved
  towns that grow fast. Barley goes one way in a deal. Towns in progress get the new terms by `letVisitorsBuy`, also those that had the first ones; the save
  version stays 17, and the golden replay of mission 2 changed by its data alone. Over 20 towns a plan the victories are not fewer, and more where a town lives in
  debt; a town the owner sent comes out of its debt in two years by the button alone. The walk `pnpm shot --own-caravan` has a town that sells grain.
- The Keepers' first delivery on `feat/keepers` (`D_keepers`, `docs/planning/keepers.md`, 2.10): data, state, shrines, their
  keepers' rounds, "Tended" and the houses' need, save version 18. No mission on the site has Keepers yet; missions 1 and 2 keep
  their content versions and hashes. Measured on mission 2's town: one shrine for each Keeper serves 300 residents, two serve 600;
  hands in the field months decide, not the round. Neglect is stricter from mission 5 on, by the owner's choice; PRD 7.7 names it.
- Models that got lost on the way are asked for again (`D_models_try_again`): the owner saw two buildings as pink boxes on a phone after an update.
- Messages have one place on `feat/messages-into-the-bell` (`D_messages_into_the_bell`), after the owner found the folding cards at the lower left hard to
  understand: one card for 5 seconds (15 for the four a town can be lost by), which then goes into the bell; no chips, no folding, no second card. The
  journal has "Now" and "Before", and the bell shows the gravest open matter by colour and shape. Matters that last and had no end before
  (empty granaries, the debt, a lost goal, a caravan, the Council's question) are open and over now. Where the row is too low for the card and
  the overview, the card has its place and no longer reaches the plates at the top at 130 %. No rule, save version or replay changed. New parts of walks: `messages.ts` in
  `pnpm shot --game` and `pnpm shot --keys --only longest`.
- The water carrier, the healer, the mender and the reckoner of mission 2 are drawn on `feat/mission-2-people` (`D_mission_2_people`, `M2-26`): great white jars on a
  long pole, a basket of herbs on the back, a ladder on the shoulder, a rack of counting cords higher than the head. Each has a portrait and an entry in the Almanac, which had
  none. The exceptions in the tests are gone. No new pose, rule or saved state; content versions and replays are the same. Found on the way: the texts called the healer "he", and
  the sentence that seemed to say "she" speaks of the hut; the healer's sentences now agree with her figure.
- Families and ages, delivery A, on `feat/families-and-ages` (`D_families_and_ages`, FR-HOUS-11 to 13, `docs/planning/families-and-ages.md`, section 12): every
  house counts children, grown and old; births, quiet farewells, a home for the young, hands within bounds; save version 19. Mission 2 offers it after the
  victory or after 12 years, on the first page of the town's sheet; a town that has not said yes keeps every hash. Measured first on poor towns that were not won: none
  is finished off. They went hungry longer, so a child eats half. In no measured town did a young person have to leave: the Council's question is needed. Walk: `pnpm shot --families`.
- The Keepers' second delivery on `feat/keepers-day` (`D_keepers_day`, `docs/planning/keepers.md`, 2.11): the offering, the yearly day with three questions, the cords,
  the boons of Ummelu and Kesti, silence, the knot *Heard* and the goal "a named knot tied", in rules, data and view; no page and no new save version. The settler
  plays a town without Keepers, with them and with neglected shrines (`keeper-ways`). The boons went up by half and the offering is gathered all year, both after measuring. With
  shrines a town is about level: 9% fewer rings, 4% more food, 8% fewer fields. Draft missions can have Keepers now. Missions 1 and 2 are unchanged.
- The way out of debt in mission 2 is built on `feat/mission-2-way-out` (`D_mission_2_way_out`), after five towns had shown why it is hard. The guide asks for
  the hall later, the first goods yard is lent, and guide, Herald and purse name the same nearest rings. The Herald warns before the purse runs dry, "all" in the
  yearly order leaves the homes their share, and the page of the hands says how many more people the open places need. A script that does what the screen
  says was never at the limit in careful play; a town that buys the hall in year 1 mostly comes back. Huts at 3 rings were measured and left out. One data row
  and views changed: save version 17 stays, the golden replay keeps its hashes.
- The work paused with everything pushed; `docs/journal/handoff.md` says where each branch stands and in which order to go on.
- The Keepers' third delivery on `feat/keepers-page` (`D_keepers_page`, `docs/planning/keepers.md`, 2.12): their page in the town's sheet, the shrine's panel, the notice, the
  day in the Herald's voice, a warning before the fields take the hands, the guide's step, the Almanac. One module gives all of them their sentences, from the core's own numbers. The page has two
  questions and does not speak of feasts. Rules, saves and replays are the same, and missions 1 and 2 do not download any of it. New walk: `pnpm shot --keepers`, in a trial town of `tools/drafts`.
  The walk first failed on its own doing: a new save had no signs explained, and their one-time card took the only place in the second the Keeper's card came.
- Families and ages, delivery B, on `fix-/project-thread-5ar6dn` (`D_families_street`, `docs/planning/families-and-ages.md`, section 13): old people with a stick and the
  real share of children in the street, a pair with a bundle on its way to its home, who lives in a house and why no child is born there, a name for the first child and
  a few words about that person later, the past year on the town's sheet, a cord at the Steward's Hall that grows with the years. One order more, three
  numbers more in save version 19; every golden hash stays. Not built: the Council's question about homes (C). The owner agreed to the merge.
- One line now merges for all the others. Merged by it after a green full check: the Keepers' page (pull request 67) and families and ages, delivery B
  (pull request 68). Missions 1 and 2 replay as before, and the settler's runs are the same. Next come mission 3 (save version 20) and mission 4 (21);
  missions 5 and 6 are set aside by the owner, their branches are kept.
- Mission 3, Tehal, is joined into the game (`D_works`, `D_mission_3`): field hands who help at the stair between harvest and sowing, a monument in stages, crews and their lodge, silt and two recipes for bricks, a crop for each plot, the low year. Eleven
  buildings, their goods and people, texts, panels, guide and Almanac. Save version 20; missions 1 and 2 keep every hash. The settler learnt to play it and wins 5 of 10 towns within 13 years; 900 residents are reached in 7. Found on the way:
  an unfinished stair fell in from wear. New: `pnpm --filter @rc/settler great`, `works-scenes`, a golden replay `m3-first-stage`, the walk `pnpm shot --works`. The draft's papers are in `docs/planning/mission-3/`.
- More trade in mission 2 (`D_imrel_in_mission_2`, FR-TRAD-15), asked for by the owner: the caravan from the Hollow of Imrel calls there too, between the visits from Naveth, and
  both bring 200 to 300 rings in place of 120. Towns in progress get it when they are opened. Naveth's caravan stays 36 days, because the second one had made its grain late. Measured by
  the settler: a town played well wins as surely and a little sooner; under the highest tax fewer towns won, which 80 towns do not settle. Walk: `pnpm shot --own-caravan`.
- Merged after a green full check and with the owner's yes: mission 3 (pull request 70), now open on the live site, and the second caravan of mission 2 (pull request 71),
  whose drover got a file of his own so that mission 3 keeps its hashes. Next comes mission 4 with save version 21.
- The owner approved the nine names of the first child and the farewell line, and chose plainer words for growing old (`D_families_words`). Texts only.
- The rules missions 4 to 8 share, on `fix-/project-thread-8n6xzb` (`D_valley_share_and_requests`): the valley's share of the year's tax, one request of a neighbour
  a year, met in parts, and the Kept Word, in rules, data, view and saves (save version 20). No mission on the site uses them and there is no interface yet. Hashes and golden replays are
  the same. Missions 3 to 6 are taken further side by side and have shared the rules out among them, so that none is built twice; trade routes are the next step of this line.
- The core of trade routes on the same branch (`D_trade_routes`, roadmap M3-11): opening a route, one rule for each good, visits in named months, yearly quotas, closed months,
  and the turn of mission 4 that comes when a route has been open long enough. Same save version, 20. No mission has routes yet; caravans and boats that are seen, the Valley Map and the trade page come next.
- The routes can be seen, on the same branch (`D_seen_routes`): the caravan rest and the river dock, which needs water that reaches the edge of the map; a caravan leader with
  three donkeys who walks in and stands by the rest, and a boat that sails to the dock and out again. A draft mission with a block `trade` gets all of it. Looked at in the browser on the draft map
  of mission 4. The pages for trade, requests and the share, and the Valley Map, come next.
- The pages for trade, requests and the share, on the same branch (`D_trade_pages`), after main with the Keepers' page was merged in: partners with prices and quotas, a rule for each good with what it does
  today, the answer to a neighbour and the sending in parts, the share as a line of the purse, the Herald and the Almanac. New walk: `pnpm shot --valley`, in a trial town of `tools/drafts`.
  Found on the way: a rule to sell that starts at an empty store would have let the whole harvest go, so it starts at one load at least. The Valley Map comes next.
- The Valley Map, on the same branch (`D_valley_map`): the river with the partner towns, who asks, the towns that were finished and their cord. Played by `pnpm shot --valley`, part 6.
  On a phone the first draft had towns that lay on each other; the map is now longer than the window there, and a test holds the distances.
- Mission 3 is merged into the branch of mission 4's rules. Their save version is now 21 (`D_routes_save_version`), with fixtures of a city and of towns of missions 2 and 3.

## 2026-12-27

- The owner had not won mission 2 and asked for the automatic player's verdict on missions 2 and 3. The settler was played with weaker plans, up to 20 towns each. Mission 2: played well it is won in 17 to 20 of 20 towns in
  5 to 6 years; a beginner who builds the Steward's Hall early never won. Mission 3 with 900 residents: 9 of 12 played well, none by a beginner, whose stair was never finished.
- Both were made easier, approved by the owner (`D_hall_after_baskets`, `D_stair_gets_its_bricks`): the hall waits for the first baskets or 100 residents; mission 3 asks for 800; the stair gets its bricks before
  other work and from any yard, and its panel names what they wait for. The early builder of mission 2 now wins 10 to 18 of 20, the attentive player of mission 3 all 12. A beginner still finishes the stair late.
- The easier missions 2 and 3 are merged (pull request 75) after a green full check. Mission 4 stays out of `main` until the owner says otherwise.
- A hint for mission 3, asked for by the owner (`D_hands_for_the_stair`): the stair's panel, the guide and the page of the goals say when the crews go without hands and which work to move above which. Words only. A beginner
  who follows it finishes the stair in 9 of 9 towns, where 3 had; the knot *Heard* is what such a town lacks next.
- The Keepers' fourth delivery, asked for by the owner, on `fix-/project-thread-uy07jd` (`D_keepers_feast`, `docs/planning/keepers.md`, 2.13): a feast ordered on the Keepers' page, a procession of eight to the water or to the granary, mood for three months, the
  knot *Feast Days* in mission 3, and lines for a year without an offering. No new save version; the golden replay of mission 3 has new hashes by the knot alone. Over ten years and five seeds feasts cost half the purse and tie cords sooner; the price stays.
  Found on the way: "show me" at somebody on the road opened the panel and left the view where it was; now the view goes along.
- Merged: the hint for the crews of mission 3 (pull request 77) and, after a green full check and with the owner's yes, the Keepers' feasts (pull request 78). A town of mission 3 begun before can hold feasts, but does not get the knot *Feast Days*.
- Mission 4, Dalmuth, joined with its rules in the branch `fix-/project-thread-8n6xzb` (`D_mission_4`): content set, map, texts, voice moments without
  recordings, the knot Open Road, the guide's steps of trade, a settler that trades and keeps its word, `trade-scenes`, a kept town, a golden replay
  `m4-first-boat`, the walk `pnpm shot --dalmuth`. 14 of 20 towns win in fifteen years. The draft's papers are in `docs/planning/mission-4/`. The branch is not to be merged until the owner says so.
- Vendors and wardens give way in a crowded town (`D_posts_give_way`), in the same branch: the budget test passes for all four missions again, at most 240 people drawn. Picture only.
- Main with the easier missions 2 and 3 is merged into the branch of mission 4. Measured again under the new rule of cartage: 14 of 20 towns of Dalmuth win in fifteen years, median 11.6, as before; its golden replay keeps its hash.
- Main with the Keepers' feasts is merged into the branch of mission 4 (`D_mission_4_feasts`): Dalmuth has the knot Feast Days, its golden replay is written anew, the task codes of a sailing boat moved behind those of the procession. Measured again: 14 of 20 towns win, as before.
- What mission 4 still lacked is built in its branch, asked for by the owner: prices that change by the mission's data and a warning when a sale would leave too little bread (`D_prices_that_change`), Dovar and the great
  feasts (`D_dovar_and_great_feasts`), the footbridge to the west bank (`D_footbridge`). Same save version, 21; its kept towns and the golden replay of mission 4 are written anew, the replays of missions 1 to 3 keep their hashes. Measured
  again (`D_mission_4_again`): 14 of 20 towns win, as before. The walk `pnpm shot --dalmuth` shows the bridge and the page of the Keepers. Left for the mission: the bundle for the road, recordings, a person who plays it.
- The settler learned the footbridge, Dovar's shrines and both feasts, asked for by the owner, and played Dalmuth nine ways in 180 runs (`D_dalmuth_new_ways`, `pnpm --filter @rc/settler dalmuth-ways`). The bridge lets 19 of 20 towns win instead
  of 14; Dovar changes little; great feasts cost victories. Nothing in the game was changed.
- The guide tells a grown town of Dalmuth that lacks bread and good ground by its roads to lay a footbridge and sow on the other bank (`D_bridge_hint`), chosen by the owner after the measuring. Words only, no rule and no number changed.
  `pnpm shot --dalmuth` shows it in both languages.

## 2026-12-28

- The owner has said that mission 4 is to be merged and opened on the site. Its branch is level with `main`, save version 21 is still free, and the full check on GitHub runs on pull request 66.
- Mission 4, Dalmuth, is merged (pull request 66) after a green full check. Before it, towns of missions 1, 2 and 3 saved by the `main` of that day were opened with the new rules: they load and play on with the same hashes. `main` is at save version 21.
- The owner approved the next step of the phone work: the town is safe, buttons for fingers, the upright tablet. Its first part is built (`D_home_screen_and_copies`): the way to the Home Screen on the title and in the settings, a copy of the town through the Share sheet, true words about where saves are kept. Walked through in a browser (`pnpm shot --settings --only home`); no save version.
- The build bar of an upright phone is two rows of five buttons of at least 44 px (`D_two_rows_to_build`), the second part of the approved phone work. A phone 360 px wide is walked by touch from now on. No save version.
- A tablet is played by finger (`D_tablet_by_finger`), the third part of the approved phone work: larger controls and words for fingers while a finger presses, pause and speed by the thumb on a tablet held upright. New walk `pnpm shot --tablet`. No save version.
- Missions 2 to 4 looked at in emulation at tablet sizes: nothing overlaps or leaves the window. The signs of the town strip, the plates of the caravan, the guests and the yearly question, and two links of a panel were under 44 px there and are not any more.
- The phone and tablet work is merged: pull requests 82 to 85, by fast-forward. The full check was green on the third part, which holds the first two; the fourth is styles only. Towns of missions 2 and 4 opened at tablet sizes have no button under 44 px. `main` stays at save version 21.
- The Almanac of mission 4 showed the name of a missing text where the great feast tells how long its mood lasts. Mended on `fix/almanac-great-feast`; a test reads that whole Almanac in both languages. Words only, no save version.
- Mission 5 is taken up again by the owner. Its branch `fix-/project-thread-cipn09` was brought onto `main`, at first without mission 4, and holds the first core rule of the mission, groves that grow for two years and bear once a year (`D_groves`), without a new
  save version. The draft was measured with them: the settler won 8 of 10 towns and, once it put its tutors beside the homes that lack them, 10 of 10 in 15 years. The mission now opens on the river. Seven questions are with the owner.
- The draft of mission 5 trades with Upper Nabet by boat, by the rules of mission 4, in place of a stand-in caravan. The settler wins 10 of 10 towns, median year 11. What holds its towns at about 1,000 people is its own number of streets, not grain.
- Mission 5, measured again: its towns stop at about 1,000 people because a quarter of the lots have no water, not for want of streets as written above. A water carrier's round is not counted for an empty lot. With that rule tried in a scratch copy six towns of ten passed 1,200. The rule waits for the owner; the goal stays at 900 for now.
- The owner chose that carriers water empty lots in mission 5 only. Built (`D_water_for_empty_lots`), off in missions 1 to 4, no save version. The settler wins 10 of 10 towns, median year 13.5; a goal of 1,100 people would be met by all, 1,200 by eight. Older win years of this draft counted each goal once, not all at the same moment, and are about a year too early.
- The owner answered all questions of mission 5 (`D_orrin_marsh_answers`). Done of them: the goal of 1,100 residents, the approved Russian name, and the carriers' station by the river or a marsh in every mission (`D_station_by_the_marsh`). The settler's plan for mission 4 asks for three stations instead of twelve: 8 of 12 towns won, as before.
- Mission 5 has a reserve in its granaries (`D_granary_reserve`) and silt on its fields (`D_silt_on_the_fields`), both asked for by the owner. They are data and are off in missions 1 to 4; no save version. The hashes of the replays of missions 3 and 4 changed because the section of the works is wider; the towns are equal in everything else. The panels were looked at in both languages at 1280x800, 402x874 and 826x378. The settler won 10 of 10 towns, median year 12.5.
- The drying floor of mission 5 works from Stalk to Dust and asks for fish only while the stores have some for the stalls (`D_dry_season`). Data again, off in missions 1 to 4, no save version; without the new column the replays of missions 3 and 4 run to the hashes recorded before. The settler won 10 of 10 towns, median year 12.
- Mission 5 has its turn: two thin years on end, told a season before, with the neighbour selling half in the second (`D_thin_pair`). Data, in this draft alone, no save version; without the four new numbers the replays of missions 3 and 4 run to the hashes recorded before. The settler won 10 of 10 towns, median year 11.6; five of them kept nine tenths of their people fed. The letter and next year's quota were looked at in Russian at 1280x800 and 402x874.
- Mission 5 has all four Keepers: Nehiru, the shrine with the notched slab, the standing stone as the place of the feast, and the toll of silence (`D_nehiru`). Data and words, in this draft alone, no save version. The settler won 10 of 10 towns in 17 years, median year 13.65 against 11.6 without Keepers. The Keepers' page was looked at in both languages. Found and mended on the way: in the Almanac of mission 4 the entry of the great feast named a text that does not exist; a test now reads the whole Almanac of that mission.
- The owner settled what was open in mission 5: a home waits a month longer from Nehiru's third cord, and the goals stay as measured (`D_orrin_marsh_goals`). Pull request 81 gets its full check.
- Pull requests 87 and 88 (one sentence of the Home Screen steps, one label of the Almanac) and 81 (the core rules of mission 5 and its draft) are merged by fast-forward, the last after a green full check. Players do not see mission 5 yet; what they can notice in missions 2 to 4 is the carriers' station by a marsh. Before it, towns of missions 1 to 4 played by the `main` of that day were opened with the new rules and ran on for 40,000 ticks: those of missions 1 and 2 with the same hashes, those of 3 and 4 equal in everything but the wider section of the works. `main` stays at save version 21, the next free one is 22.
- Mission 5, Orrin Marsh, is joined into the game (`D_mission_5`): its folder, map, texts, the models of groves, drying floor, story court, pool, Nehiru's shrine and the garden residence, the storyteller, eleven moments of the voice as text, four steps of thrift in the guide. No new save version, missions 1 to 4 keep their hashes. A kept town, the golden replay `m5-thin-years`, the walk `pnpm shot --marsh`. The settler won 10 of 10 towns in 17 years, median year 12.6. The draft's papers are in `docs/planning/mission-5/`. Whether players see it is the owner's word, asked for. Found on the walk and left for a line of its own: on a low window the guide covers the middle of a building's panel when both are open.
- Mission 5, Orrin Marsh, is merged (pull request 90) after a green full check and opened to players by the owner's word. Before it, towns of missions 1 to 4 were opened with the new version and ran on for 40,000 ticks with the same hashes as on `main`. `main` stays at save version 21, the next free one is 22. The settler job of the full check took 13 of its 15 minutes, since mission 5 adds three long towns; its limit is 25 minutes now.
- Six playtest sessions in the browser, each by a different kind of player, and a talk about them: three of six won mission 1. The owner chose three repairs to make before 20 to 30 outside players try the game: the first view, food seen ahead, building without traps. The first is built (`D_first_view_on_the_river`): missions 1 and 2 open on the river. No rule, no save version.
- The second of the three repairs is built (`D_food_seen_ahead`): the top bar says how long the food lasts and how far the harvest is, the mood's word goes no higher than "Calm" while it falls short, and the guide of mission 1 names the plots 250 residents need. Interface only: no rule, no save version.
- The third of the three repairs is built (`D_no_traps_in_building`): a service building set up to four new tiles off the road brings the missing path along at one price, and one undo takes both back; fields have a button of their own and the always empty "Mind" is gone, so the keys of materials, stores and care move by one; words stand under the signs of the building menu; marks of ground that works and ground that waits differ by tone. Interface only: no rule, no save version.
- The three repairs are merged by fast-forward, one at a time (pull requests 92, 93, 94), after a green full check on the last of them, which holds all three. Before each merge the build was looked at in several window sizes, with new towns and with grown towns of missions 2, 4 and 5. `main` stays at save version 21, the next free one is 22.
- The ground without stairs (`D_ground_without_stairs`), tried on a branch and then chosen by the owner: the corners of the tile grid are moved aside along every edge of height and kind (`groundCurve.ts`), the terrain and water shaders blend their colours, the signs of a tool in hand follow the curve. Picture only. Frame time measured on a real graphics chip: about as before.

## 2026-12-29

- A pen with three hippos that dance when they are clicked (`D_hippo_pen`), asked for by the owner as something that amuses and changes nothing. Picture only: no rule, no command, no save version; its place is kept in the interface section of a save. Walked through in a browser (`pnpm shot --hippos`) at 1280x800 and 402x874.
- The ground without stairs (pull request 96) and the hippo pen (97) are merged by fast-forward, one after the other, each after a green full check. The second was brought onto the first: the ground keeps square tiles under the pen, as under a building. The owner allowed the pen to be opened to players. `main` stays at save version 21, the next free one is 22.

## 2026-12-30

- Merged: "New game" on the title no longer waits for the browser's question about keeping the
  saves (pull request 99, `D_storage_question_does_not_hold`). In Firefox the button did nothing
  until that question was answered. The answer is stored when it comes. No rule, text or save
  version changed. Looked at before the merge in Chromium with the question left open, answered
  late and answered at once: the town opens each time. The full browser check was not run.
- Merged: when a town cannot be opened because the browser gives no 3D graphics, the card names
  the cause and what to do (pull request 101, `D_no_3d_said_plainly`), asked for by the owner.
  Every other failure of the start keeps its words. No rule or save version changed. Looked at
  before the merge without WebGL2 at 1280x800 and 402x874, and with it. The full browser check
  was not run. The title fix for Firefox (99) works on the live site.

## 2027-01-02

- A trial build for the computer (`D_desktop_trial`), chosen by the owner: `apps/desktop` puts the built game into a window of its own on Windows, macOS and Linux and keeps the saves as files. `pnpm desktop` packs it. No rule, no save version; in a browser nothing changes. Nothing is published: the zips are handed to the owner.
- The trial build is merged (pull request 103). Its own walk is green on Windows and macOS. Before the merge the build for the browser was opened in missions 1 and 2 at three window sizes: nothing differs. The full browser check was not run. `main` stays at save version 21, the next free one is 22.
