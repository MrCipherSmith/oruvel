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
| The Council pays for deeds | `feat/council-pays-for-deeds` | In work, after the owner found that a town can be built into debt at once and then left alone: the debt shrinks to a small reserve, the gift for falling below zero goes, and the Council sends rings in portions for steps the town reaches, each with a short letter. Still no tax in mission 1. A page of ideas for decisions through the year is written with it (`docs/planning/m1-decisions-through-the-year.md`); nothing of it is built without the owner's choice. | Numbers measured by the settler, the spoken lines about money checked against the new rule, decision `D_council_pays_for_deeds`, checks, pull request. |
| More spoken lines | `voice/more-lines-ru` (texts and recordings, kept as delivered), `feat/voice-variants` (code) | 103 new Russian lines and letters are written and recorded (one synthesised voice, used with permission). The code is in work: a pool of variants per moment and a random choice outside the simulation. | Both catalogues, a place on screen for the letters inside a mission, the voice check for the new lists, decision `D_voice_variants`, checks, pull request; somebody listens to the recordings. |
| Controls on a computer | none yet | Asked for by the owner: an overview map and map layers, faster movement of the map (screen edge, arrows, drag, wheel towards the pointer), building by drag, a key per building and a key that repeats the last one. | Can start: "Hands free and folding notices", which changed the same files, is merged. |
| Music | `feat/music` | Five calm tracks marked CC0 on their own pages were heard by the owner, who chose music that follows the town: a calm piece at the start, another for the routine, a third while the town is in trouble. One of the five comes from another game's soundtrack and is left out for that reason. In work. | The player for music, its volume and switch, records in `assets/origin-log/`, decision `D_music_moods`, checks, pull request; somebody listens in the game. |
| A town can be lost | `feat/town-can-be-lost` | Asked for by the owner: one plain rule for every trouble. A town is lost when almost nobody is left in it, after warnings and time to save it; in mission 1 it is possible but hard to reach. The final screen offers a new start of the mission and a short chronicle of why the town perished. The design, with measured runs and two screens, is in work (`docs/planning/town-lost.md`). | The owner's choice, then the rule in the simulation, the chronicle and the screen. |
| Pictures of people in the reference book | `feat/book-portraits` | Asked for by the owner: the book still shows the old, boxy dolls; the portraits are to come from the same source as the people on the map. | Drawing, a look at every other picture of the book |
| Fire and hunger as seen on the map | `feat/fire-and-hunger-seen` | In work: burning buildings with flame, smoke, soot and a fall into rubble, and signs of hunger on houses, stalls and the granary. | Drawing, an allowance for phones and for reduced motion, pictures, pull request. |
| Accounts and cloud saves | none (proposal merged) | Step 1, the analysis and proposal, is written and merged: `docs/planning/accounts/accounts-proposal.md`. No code and no specification text changed. | The owner answers the questions of its section 10. Then step 2: the plan of work and the exact new texts for the specification and the terms, on a new branch. |

The campaign has one story and the rules that carry it (`D_campaign_arc`): the specification, the
roadmap and the story bible follow the owner's choice. Mission 2 is built in two deliveries, the
first at 37 sessions in the best case and 48 in the realistic one. The draft letters of missions 2
to 8 still need the corrections listed at the end of `docs/story/campaign-arc.md`; open for the
owner before mission 2: roadmap O-16 and O-17, and five new names.

The map can be moved with anything in hand, one press steps back one level, and the Herald's
cards fold into chips (`D_hands_free_and_folding_notices`). A real mouse and a real trackpad have
not been tried; the menu has a row that sets what scrolling does.

The people of the streets have new bodies, clothes, tools and walks for every kind
(`D_figures_own_code`), and nobody walks into the river any more. How the motion looks on a real
screen is for the owner to judge.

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
  chosen at random (see the row "More spoken lines").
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

1. The lines in the table above, each to its pull request. Fire and hunger as seen on the map
   and the controls on a computer start as soon as there is room for them.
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
