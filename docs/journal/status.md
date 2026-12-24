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
| Three goods chains of this game's own: silt, sun-drying, name cords (decision on finding O-7) | `feat/goods-own-chains` | Written and checked locally: the PRD, the roadmap, the decision entry `D_goods_own_chains`, the goods data (25 goods), a regenerated golden replay, tests that the town plays the same and that old saves load. No buildings or rules in code. The branch holds save points. | The owner agrees to the final goods table. Then: rebase on `main` (it edits `apps/game/src/game.ts` and `savePanel.ts`, which the title line changed), real commits, all checks, pull request. |
| Play on a phone and a tablet | none (documents merged) | The analysis, the plan and the corrections to the specification are written and merged: `docs/planning/touch/`. Nothing of them is applied and no code is written. | The owner runs the device check (`docs/planning/touch/device-check-ru.md`) and reads the plan (`touch-plan.md`, assumptions in its section 12). Then the corrections are applied and the first slice (MT-01 to MT-06) starts on a new branch. |
| Accounts and cloud saves | none (proposal merged) | Step 1, the analysis and proposal, is written and merged: `docs/planning/accounts/accounts-proposal.md`. No code and no specification text changed. | The owner answers the questions of its section 10. Then step 2: the plan of work and the exact new texts for the specification and the terms, on a new branch. |

The voice in the game (`D_voice_in_game`) and the title with saves (`D_title_and_saves`) are
merged, and so are the milder fire and the Council's grain (`D_fire_milder_and_council_grain`).
The goods line regenerates the golden replay again after its rebase, and gives its retired
goods to save version 5.

## Decided by the owner, not yet in `decisions.md`

These are recorded here until the pull request of each line adds its entry.

- 2026-12-24: finding O-7 is answered with three own chains (silt, sun-drying, name cords).
  Resin stays an import. No flood banks.
- 2026-12-24: the game is to be good on a phone and a tablet: touch mechanics for every
  device, the tablet in both orientations, then a phone held sideways. The first devices are
  an iPhone and an iPad. A phone held upright shows a "turn the phone" screen.
- 2026-12-24: accounts with cloud saves are wanted, so that players are kept apart and a town
  travels between devices. The design comes first; nothing is built yet.

## Waiting for the owner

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
- The final goods table and five answers (shown before the goods pull request is opened).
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

1. Finish, review and merge the four lines that change the game or its data.
2. A second round of browser playtests on the live site, four personas, with voice, the title
   screen and the fixes of the first round (`docs/playtest/protocol.md`).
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
