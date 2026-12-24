# Where the work stands

This page is rewritten whenever the state changes. The history is in `worklog.md`, the reasons
are in `docs/planning/decisions.md`, the full plan is in `docs/planning/roadmap.md`.

Last updated: 2026-12-24. The live site follows `main`; `version.txt` on the site names the
commit it serves.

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
| Play on a phone and a tablet | none (two steps merged) | The analysis, the plan and the corrections to the specification are in `docs/planning/touch/`; the corrections are not applied yet. Merged: the first step, "see and reach" (`D_touch_see_and_reach`), and the upright phone with touch gestures (`D_touch_upright_phone`): a window narrower than 500 px has its own arrangement (`data-rc-window="tall"`), fingers pan, pinch and twist the map in every arrangement, a finger builds through a draft that is confirmed, and both the camera buttons and the gestures are on screen until the owner chooses. The first step was tried on a real phone held sideways (one recorded line of sizes); the upright arrangement, the gestures and the new inset rule are checked in emulation only. | The owner tries the upright build and sends pictures with the size line (`debug=1`), upright and sideways. Then: an overview map (asked for by the owner; the rows keep room for its button), the choice between camera buttons and gestures, the touch plan and `spec-corrections.md` brought in line with the upright arrangement (they still describe a phone held sideways only), and the next packages of the touch slice. Known gaps are listed under "Deliberately not built" in the decision entry. |
| Controls on a computer | `feat/desktop-controls` | Asked for by the owner: an overview map and map layers, faster movement of the map (screen edge, arrows, drag, wheel towards the pointer), building by drag, a key per building and a key that repeats the last one. | Can start: "Hands free and folding notices", which changed the same files, is merged. |
| A town can be lost | `feat/town-can-be-lost` | Built and joined with the stack before it (`D_town_lost`): fewer than 20 residents at five month ends in a row, whatever the cause, in a town that once had 60; warnings, two letters, the last evening, the last screen with a new start, the story by months and a way to the title. Saves version 7. The music hears it. Local checks pass. | Merge after the stack; the last evening seen on a real graphics card; a person who loses and who saves a town. Open: what the debt limit does once wages are built. |
| Signs over buildings | `feat/clear-signs` | Built and joined on top of the lost town and the family roads (`D_signs_speak`). | Merge with the compact top bar after one full check. Open: a large sign can hide a small building behind it; whether the danger row of a house panel moves up. |
| A compact top bar | `feat/compact-top-bar` | In work: goals as an icon and an amount, kept after the victory; two lines instead of four in the status. | Drawing, texts, pull request. |
| Empty lots and roads | `fix/empty-lots-do-not-burn` | Built and joined on top of the lost town. | Merge with the signs. Open: whether families on their way keep clear of burning houses. |
| Accounts and cloud saves | none (proposal merged) | Step 1, the analysis and proposal, is written and merged: `docs/planning/accounts/accounts-proposal.md`. No code and no specification text changed. | The owner answers the questions of its section 10. Then step 2: the plan of work and the exact new texts for the specification and the terms, on a new branch. |

The campaign has one story and the rules that carry it (`D_campaign_arc`): the specification, the
roadmap and the story bible follow the owner's choice. Mission 2 is built in two deliveries, the
first at 37 sessions in the best case and 48 in the realistic one. The draft letters of missions 2
to 8 still need the corrections listed at the end of `docs/story/campaign-arc.md`; open for the
owner before mission 2: roadmap O-16 and O-17, and five new names.

The map can be moved with anything in hand, one press steps back one level, and the Herald's
cards fold into chips (`D_hands_free_and_folding_notices`). A real mouse and a real trackpad have
not been tried; the menu has a row that sets what scrolling does.

The Council pays for deeds (`D_council_pays_for_deeds`): mission 1 starts with 500 rings and sends
the rest for eight steps of the town; debt is small and only for water and food. A town from an
older save keeps its old terms, so the rule is seen in a new game. Of the ideas for decisions
through the year (`docs/planning/m1-decisions-through-the-year.md`) the owner chose D, the
Council's question; it is not started. The rule has been measured by the settler and not yet
played by a person.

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
town `?game=1&staged=1` shows both. The cost on a real phone with many fires at once has not been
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
   work wait for the owner (the end of the decision entry): what the barley goal counts, the
   win of a town that feeds nobody, and level ground by the plain (where the game opens is
   decided: the opening view stays). Not yet triaged with the owner: nothing
   on screen says what sets the number of arriving families; no fire started in any session,
   with or without a watch post, in up to two game years; the clock runs under the Council's
   letter; a fire card says there is no watch post while one works; Escape on the quick-load
   question closes the letter behind it; Cmd/Ctrl+S is silent while the menu is open; the
   wheel does not scroll the saves list inside a town.
4. Leftovers of the first round that are still open: Herald cards piling up, the small
   "nobody works" sign at the default zoom, the dense crowd at a stall, monthly counts that
   restart after a load, a fire that burns during a load gets no card.
5. The rest of milestone M1: settings pages, the installed app and its update card, the
   originality review of batch 1, triage and the milestone tag (roadmap M1-38 to M1-57).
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
