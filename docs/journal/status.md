# Where the work stands

This page is rewritten whenever the state changes. The history is in `worklog.md`, the reasons
are in `docs/planning/decisions.md`, the full plan is in `docs/planning/roadmap.md`.

Last updated: 2026-12-24. `main` is the first commit of this repository (`3990d7f`), and the
live site serves it.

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
| Voice in the game: the Council's letter and the important events of mission 1 are spoken, with the text on screen | `feat/voice-in-game` | Being built. Encoded files, the queue of lines, the voice block of the interface and the wiring exist. | Browser check, origin records, the decision entry `D_voice_in_game`, all checks, review, pull request. |
| Title screen, saves screen, manual save and load | `feat/title-and-saves` | Being built. Screens, the bridge to the save store and the tests exist. | Browser check of the save path, the decision entry `D_title_and_saves`, all checks, review, pull request. |
| Milder fire, and grain from the Council for the first granary | `fix/fire-and-council-grain` | Being built and measured with `pnpm balance`. | Before and after tables, regenerated golden replay, the decision entry, all checks, review, pull request. |
| Three goods chains of this game's own: silt, sun-drying, name cords (decision on finding O-7) | `feat/goods-own-chains` | Documents and goods data are being written. No buildings or rules in code. | The owner sees the final goods table and five answers before the pull request. |
| Play on a phone and a tablet | `docs/touch-play` | The analysis and the proposal are written (`docs/planning/touch/touch-proposal.md`). The plan and the corrections to the specification are being written. | The owner reads the plan. Nothing in the specification changes before that. |
| Accounts and cloud saves | `docs/accounts-and-cloud` | Analysis and proposal are being written (`docs/planning/accounts/`). | Review, then a plan and the corrections to the specification and the terms. |

The voice line and the title line both edit `apps/game/src/game.ts`, `packages/ui/src/components/App.tsx`,
the text catalogues and `tools/shots/src/shot.ts`. Whichever is merged second is rebased on the
first. The fire line and the goods line both regenerate the golden replay; the second one
regenerates it again after the rebase.

## Decided by the owner, not yet in `decisions.md`

These are recorded here until the pull request of each line adds its entry.

- 2026-12-24: fire becomes milder, and the Council sends grain for the first granary. The
  Council's gift to a town in debt stays as it is.
- 2026-12-24: finding O-7 is answered with three own chains (silt, sun-drying, name cords).
  Resin stays an import. No flood banks.
- 2026-12-24: the game is to be good on a phone and a tablet: touch mechanics for every
  device, the tablet in both orientations, then a phone held sideways. The first devices are
  an iPhone and an iPad. A phone held upright shows a "turn the phone" screen.
- 2026-12-24: accounts with cloud saves are wanted, so that players are kept apart and a town
  travels between devices. The design comes first; nothing is built yet.

## Waiting for the owner

- The final goods table and five answers (shown before the goods pull request is opened).
- The touch plan and the device check on the two devices.
- The accounts proposal, once it is reviewed.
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
