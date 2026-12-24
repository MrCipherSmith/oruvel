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
| Play on a phone and a tablet | none (first step merged) | The analysis, the plan and the corrections to the specification are in `docs/planning/touch/`; the corrections are not applied yet. The first step, "see and reach" (MT-01 and MT-06a, `D_touch_see_and_reach`), is merged: the page is laid out in the part the browser really shows, and a window lower than 500 px gets a compact arrangement in which the status, the dock, the letter's buttons, the menu and the saves are in sight. Checked in emulation only (826 x 256, the same with a stand-in for a page told 378 px, 667 x 375); no touch input was used. | A picture of the live game on the phone with `?debug=1`, which shows one line of sizes at the top edge, tells whether the step holds there. The owner runs the device check (`docs/planning/touch/device-check-ru.md`). Then the corrections are applied and the slice goes on (MT-02 to MT-05, MT-06b); a tablet held upright still gets the wide arrangement, which overlaps below 1024 px of width. |
| Accounts and cloud saves | none (proposal merged) | Step 1, the analysis and proposal, is written and merged: `docs/planning/accounts/accounts-proposal.md`. No code and no specification text changed. | The owner answers the questions of its section 10. Then step 2: the plan of work and the exact new texts for the specification and the terms, on a new branch. |

The voice in the game (`D_voice_in_game`) and the title with saves (`D_title_and_saves`) are
merged, and so are the milder fire and the Council's grain (`D_fire_milder_and_council_grain`).
The three own goods chains are merged as documents and data (`D_goods_own_chains`); their
buildings and rules are built with the missions that need them (roadmap section 3, the table
"Where the three own chains are built").

## Decided by the owner, not yet in `decisions.md`

These are recorded here until the pull request of each line adds its entry.

- 2026-12-24: the game is to be good on a phone and a tablet: touch mechanics for every
  device, the tablet in both orientations, then a phone held sideways. The first devices are
  an iPhone and an iPad. A phone held upright shows a "turn the phone" screen.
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

1. The owner's picture of the first phone step on the device, then the next packages of the touch slice.
2. Findings of the second round of browser playtests (`docs/playtest/browser-round-2/`, four
   reports), not yet triaged with the owner. Nobody won the mission and no session crashed.
   The ones that stop a player: fields marked where the guide points lie above the flood and
   feed the town for one year; the barley goal counts the granary only and is met most
   cheaply by feeding nobody; nothing on screen says what sets the number of arriving
   families; lots and plots can be placed where they will never work; no fire started in any
   session, with or without a watch post, in up to two game years. Smaller ones: the clock
   runs under the Council's letter; a fire card says there is no watch post while one works;
   Escape on the quick-load question closes the letter behind it; Cmd/Ctrl+S is silent while
   the menu is open; the wheel does not scroll the saves list inside a town.
3. Leftovers of the first round that are still open: Herald cards piling up, the small
   "nobody works" sign at the default zoom, the dense crowd at a stall, monthly counts that
   restart after a load, a fire that burns during a load gets no card.
4. The rest of milestone M1: settings pages, the installed app and its update card, the
   originality review of batch 1, triage and the milestone tag (roadmap M1-38 to M1-57).
5. Milestone M2 (town economy, missions 1 and 2), with the touch track beside it.

## How to pick the work up

1. Read `CLAUDE.md`, this page, and the last entries of `worklog.md` and `decisions.md`.
2. `git fetch`, then check out the branch of the line you continue. Read the brief in its
   pull request, or the row above if it has none yet.
3. Run `pnpm install --frozen-lockfile`, `pnpm assets`, `pnpm check`.
4. Before a pull request: `pnpm check`, `pnpm build`, `pnpm origin-check`, `pnpm shot --game`,
   `pnpm shot --play`, and the browser check of the line itself.
5. When a line is merged or changes direction, update this page and add an entry to
   `worklog.md` in the same pull request or in a small one of its own.
