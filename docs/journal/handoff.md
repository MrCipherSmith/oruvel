# Handoff, 2026-12-26

Work stopped here on purpose, with everything pushed. This page is enough to go on from a fresh
clone. It says what is where, what is finished, what is half done and in which order to go on.
The lasting pages are `status.md` (lines of work), `worklog.md` (history) and
`docs/planning/decisions.md` (reasons). Remove this page when its list is done.

## 1. Where things live

| Place | What it is | What goes there |
|---|---|---|
| `MrCipherSmith/oruvel`, branch `main` | **The game.** Public. The live site https://game.mrciphersmith.com follows it, 10 to 20 minutes after a merge; `/version.txt` names the commit | everything: code, data, texts, documents, journal, only through pull requests |
| `MrCipherSmith/oruvel`, topic branches | work in progress, section 3 | unfinished work, pushed, without a pull request |
| `MrCipherSmith/sunrise` | **The archive.** The first repository of the same game, private, closed on 2026-12-24 when the work moved here | nothing. Do not push there, do not fetch or merge from it, do not bring its history here: `main` begins from one clean commit |

A working session may open with both repositories checked out, and even start inside the archive. Work in `oruvel` all the same. The four
authors of the mission drafts started that way and changed nothing in the archive.

The diary of the work for the owner is kept in a repository of its own. The game does not need it.

## 2. Finished and live

`main` holds, and the site shows: missions 1 and 2, save version 19, the messages that go into the bell
(`D_messages_into_the_bell`), models that got lost asked for again (`D_models_try_again`), the people of
mission 2, families and ages delivery A (`D_families_and_ages`), fairer caravan prices, a level as a folder.
In the code without anything to see yet: the Keepers, deliveries A and B (`D_keepers`, `D_keepers_day`);
they come with mission 3.

## 3. Branches that matter

| Branch | State | Next step |
|---|---|---|
| `feat/mission-2-way-out` | finished; all four GitHub checks green, browser walks passed; pull request 64 | if it is not in `main` yet: merge it. Then open the live game once and tell the owner, who asked for that message |
| `feat/keepers-page` | **half done**, one `wip:` commit on top of delivery B. Built: the page, the shrine's panel, notices, journal lines, the guide's step, Almanac pages, a trial town and the walk `pnpm shot --keepers`. Type-check, and the tests of the interface, Herald, guide and scenarios pass | section 4 |
| `feat/m03-tehal` | draft of mission 3, ready to be joined | section 5 |
| `feat/m04-dalmuth` | draft of mission 4, ready to be joined | section 5 |
| `feat/m05-orrin-marsh` | draft of mission 5, ready to be joined | section 5 |
| `feat/m06-kurem-dovar` | draft of mission 6, ready to be joined | section 5 |

Every other branch is a leftover: its content was reworked and is in `main`. Git still calls some of them
unmerged because the commits were rewritten. They are not needed. Do not continue them and do not merge them;
deleting them is the owner's decision. The branch `voice/more-lines-ru` keeps the letters that are not to be recorded yet.

## 4. The Keepers' page (`feat/keepers-page`)

The brief is `docs/planning/keepers.md`, sections 5 and 8, row C. Left to do:

1. Rebase on `main` (it stands on delivery B, before the way out of debt), then replace the `wip:` commit by a real one.
2. Look at every picture of `pnpm shot --keepers`: phone upright and sideways, computer, both languages. Only one was looked at after the stop.
3. Read the diff as a reviewer: its author stopped before the last check of their own.
4. Not checked at all: lint, `pnpm test` as a whole, `pnpm replay` (missions 1 and 2 must keep every hash), `pnpm origin-check`,
   `pnpm budget`, `pnpm build`, and that the first download of missions 1 and 2 holds no text of the Keepers.
5. Documents are missing: `D_keepers_page`, a section 2.12 in `keepers.md`, `worklog.md`, `status.md`, origin records of new signs.
6. Feasts are not built. The page must not promise one.

Then D (feast), E (vow), F (toll from mission 5 on, chosen by the owner). Known from the measurement of B: a town with
shrines is level with one without, where 3 to 10 percent better was wanted; measure again in the town of mission 3
before changing numbers. Five cords hold too easily after year 8.

## 5. Missions 3 to 6

Each draft is in `tools/drafts/missions/<id>/` **on its own branch** and nowhere else; read its `handoff.md` first, then
`core-needs.md`. All four are playable with stand-ins and trial goals; none was played by a person from start to end.

| Mission | Frozen map | Measured on | What its real goals wait for | Open for the owner |
|---|---|---|---|---|
| 3, Tehal | seed 229 | `dd3adbb` | crop of a plot, the stair, works lodge, low year, vow. Keepers are in `main` | nothing: its seven questions are answered in its handoff |
| 4, Dalmuth | seed 37 | `dd3adbb` | trade routes, requests and promises, crop of a plot, the valley's share | six questions, each with a recommendation |
| 5, Orrin Marsh | seed 47 | `dd3adbb` | river route with a quota, the pair of thin years, `holdBack` | eight questions, each with a recommendation |
| 6, Kurem-Dovar | seed 85 | `45b3e56`; a newer `main` was being merged when this was written, see its handoff | routes, monuments in stages, a source that runs out, upkeep | seven questions, each with a recommendation |

On 2026-12-26 git joins each of the four with the branch of pull request 64 without a conflict. Nothing was built or tested joined.
Join them **one at a time, in order**:

1. Bring the branch up to date with `main` and measure again: the drafts do not know families, the Keepers, the new prices or the lent goods yard.
2. Rules that several missions need are built **once** in the core, not in a mission: the choice of a plot's crop, monuments in stages,
   trade routes, requests and promises, a source that runs out. `core-needs.md` of each draft gives values, saved state, refusals and tests.
3. `feat/m03-tehal` also holds work for every mission: limits for each good in a goods yard's panel (M3-44), in commits of their own. They can be
   taken first and alone.
4. On the branches of missions 3 and 6 two tests of `tools/origin-check/src/check.test.ts` fail. The repair is one entry, `"tools/drafts/missions"`, in
   the list of `realRoot()`; the branches of missions 4 and 5 have it. Keep it once.
5. The texts that a draft lays over those of mission 2 (`question.*`, `council.order.*`, `herald.caravan.*`) must not go into the catalogue.
6. Follow `docs/planning/adding-a-level.md`; its steps 6 to 10 are not built.

A thing seen in two drafts and worth fixing once: a mission with a far entry road opens on the entry and not on the river; a mission should be able
to name the tile the view opens on.

## 6. Other work left, in order

1. Families and ages, delivery B: old people, the pair with a bundle, the house's card, the first child's name, the year's card.
   Delivery C: the Council's question about homes. In no measured town did a young person have to leave, so the rule alone presses nobody to build.
2. A town that already starves without a granary in year 4 of mission 2 is still lost.
3. Mission 2: roadmap M2-14, M2-23, M2-29, M2-32 to M2-37. Mission 1: M1-38 to M1-57, and it has no golden replay.
4. The table of poses of the walking people is nearly full: 2,025 of 2,048 rows.

## 7. Rules the owner gave

- `CLAUDE.md` holds the rules of originality, engineering and git. They come first.
- Commits carry the owner's name (`MrCipherSmith <200531777+MrCipherSmith@users.noreply.github.com>`) and no attribution lines.
- A pull request is merged by the one who works, once its checks are green, by fast-forward: rebase on `main`, wait for the checks,
  mark it ready, `git push origin <branch>:main`.
- The full check (label `full-check`, about 20 minutes) is for large changes of rules or interface. Small versions get the local checks, are merged,
  and the owner is told what changed, what to try, and that the full check was not run.
- Go on by the plan without asking at every step. Open choices of mission 2 are taken by the one who works, recorded with the reason
  and told briefly. Other decisions about the game are put to the owner as a short question with a recommendation.
- Talk to the owner in Russian, in plain words. The code, the commits and these documents are in English.
- **Not approved, do not build:** a gift only for towns in debt; taxes in mission 1.
- Never advise clearing the site's data: the towns are kept there. Files and pictures the owner sends are not put into this public repository.
- The recordings: "one synthesised voice, used with permission", and nothing more is said about it.

## 8. Waiting for the owner

- To play: messages (are 5 seconds enough; fire, famine, thirst and a nearly empty town stay 15), families, mission 2 with the way out of debt.
- Huts at 3 rings instead of 2 would help careless towns in mission 2 (5 of 6 come out of debt instead of 3 of 6). Measured, not taken.
- Whether refusing the yearly order costs something; whether five cords should need two yes to hold.
- To record: the Herald's new lines. They are the text keys `herald.families.*`, `herald.own.deficit*`, `herald.own.noReckoner*`,
  `herald.plenty.*`, the lines of far guests and of the caravans, and later those of the Keepers. Without a recording they are shown as text.
- The longer list is in `status.md`, "Waiting for the owner".

## 9. The first ten minutes

```bash
git clone https://github.com/MrCipherSmith/oruvel && cd oruvel
```

```bash
pnpm install --frozen-lockfile && pnpm assets && pnpm check
```

```bash
pnpm build && pnpm shot --game
```

`pnpm assets` builds the models; without it buildings are plain boxes. A save version may only grow: the next free one is 20. Two kinds of work do not mix well on
one machine: the browser walks wait by the clock, so do not run several of them beside the tests.
