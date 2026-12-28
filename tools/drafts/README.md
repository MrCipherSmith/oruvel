# Draft missions

A place to prepare a mission of the campaign completely, play it in the real game and measure it,
**without changing a line of the game's own packages**. Several missions can be prepared side by
side, each on its own branch and in its own folder, and joined later without conflicts.

A draft plays *in the place of mission 2*: the frame lays the draft's documents over mission 2's
(same rules, same screens), for the scripted settler and for the development server alone. The
game's build and its players never see a draft.

```
tools/drafts/
  README.md            this page: how to work, limits, acceptance, tests
  shared/              stand-in rule sheets of the later buildings, crops and walkers. Read only.
  missions/<id>/
    BRIEF.md           the task of this mission. Start here.
    mission.json       the mission as the core can play it today
    own.json           further kinds, changes to kinds, models, moments of the voice (`voice`, a draft alone), accepted misses of the closure table
    settler-plan.json  the build plan of the scripted settler
    map.json, layers.bin   the frozen map
    text.ru.json, text.en.json
    design.md  reasons.md  core-needs.md  playtest.md  handoff.md   (written by the work)
```

## 1. What a draft can and cannot do

**Can, on today's core:** its own map; every building of missions 1 and 2; the later buildings in
`shared/later-kinds.json` that are producers, stores, services or gardens (jetty, silt yard, oil
press, brickyard, quarries, tutor, music, brewery, loom, groves, drying floor, copper, cords,
schools and so on); its own producers, services and gardens in `own.json`; crops lentils, sesame
and flax; housing up to tier 8 (the need of Keepers is left out where a draft names none); goals of the
kinds population, stock, housing tier, funds, promises kept, strand, knot; the Keepers Ummelu and Kesti with shrines,
offerings, the yearly day, cords and boons, as soon as `mission.json` holds `"keepers": { "arrived": ["ummelu", "kesti"] }`,
both shrines in `allowedBuildings` and, if wanted, `heard` in `knots`; the Council's steps; a
yearly order (`wareOrder`), a wave of families (`familyWave`), a visiting caravan that buys and
sells (`visitors`): look at `packages/content/data/missions/m02_clay_and_reed/mission.json` for
their form. With a block `trade` (routes and closures, `D_trade_routes`; form in
`packages/content/src/schema/trade.ts`) a draft gets the caravan rest and the river dock, which it allows by name, and
its caravans and boats come. There is no page for it yet: routes are opened and rules set by commands.

**Cannot, and must not be built here:** feasts and the founding vow, monuments and work crews,
the Valley Map and its pages, requests and the Kept Word, the valley's share, bridges, seasonal
workshops, spreading silt, running-out resources, scripted floods. These belong to the core and
are built once for all missions. A draft **specifies** what it needs of them (`core-needs.md`) and
plays today's nearest stand-in.

## 2. Commands

First, in a fresh checkout (Node 22 or newer):

```
pnpm install --frozen-lockfile
pnpm assets
```

| Command | What it does |
|---|---|
| `pnpm draft check --mission <id>` | compiles the draft, lists missing texts, prints the closure table (food, goods, hands, money) |
| `pnpm --filter @rc/map-tools gen -- --mission <spec> --count 24 --seed 1` | map candidates with a contact sheet in `assets/built/maps/<spec>/`; `<spec>` is `packages/map-tools/data/missions/<spec>.json` |
| `pnpm draft ground --mission <id> --spec <spec> --seed 1 --count 24` | how much level ground each candidate has for every building of the draft |
| `pnpm --filter @rc/map-tools freeze -- --mission <spec> --seed <n> --to tools/drafts/missions/<id> --owner MrCipherSmith --date <YYYY-MM-DD> --task <M3-22> --picked "<by what>"` | writes `map.json`, `layers.bin` and the origin record; then put the printed hash into `mission.json`, `map.hash` |
| `pnpm --filter @rc/map-tools show -- --map tools/drafts/missions/<id> --out <file.png> --scale 8` | one picture of the map |
| `pnpm draft settle --mission <id> --seeds 1,2,3 --years 10` | the scripted settler plays; years, goals and one table over all seeds. `--what-if '{"startFunds":1200}'` tries a value, `--log` prints each decision, `--save` keeps the first seed's town |
| `pnpm draft shot --mission <id> [--scene year-10] [--size 402x874] [--lang en]` | pictures from the real game in `assets/built/drafts/<id>/`: a new town, or the kept one. Needs Playwright with Chromium |
| `pnpm draft open --mission <id>` | the draft in the real game, to play by hand |

A draft's map may be frozen anew while it is a draft: delete your own `map.json`, `layers.bin` and
`assets/origin-log/map-<spec>.jsonl` first. Never touch another mission's.

Several seeds take a while. Run up to three processes side by side with different `--seeds`, not more.

## 3. Limits

### Files

You may **add or change only**:

1. `tools/drafts/missions/<your id>/**`
2. `packages/map-tools/data/missions/<your spec>.json` (new file)
3. `assets/recipes/buildings/<new id>.json` for the buildings your brief gives to you (new files)
4. `assets/origin-log/<your spec>.jsonl` and `assets/origin-log/map-<your spec>.jsonl` (new files)

Everything else is read only: the simulation (`packages/sim-core`), the content package and its data
and texts, the renderer, the interface, saves, the game, all other tools, `tools/drafts/src`,
`tools/drafts/shared`, missions 1 and 2, `docs/**` (`decisions.md`, `status.md`, `worklog.md`, the
story and the specification included), `package.json`, the lock file, the workflows. If something
there is wrong or missing, write it into `core-needs.md` or `handoff.md`; do not repair it.

No new dependencies.

### Originality (CLAUDE.md; not negotiable)

- Invent from this project's own story, rules and numbers. Take nothing from any existing game: no
  names, numbers, layouts, mission plots, texts, pictures, maps, and do not write from memory of one.
  Do not look at other games, their wikis or open-source reimplementations. Do not name one anywhere.
- New proper names are proposals: list them in `handoff.md` with their meaning and sound. Do not
  change `docs/naming-list.json`.
- Every shipped file needs an origin record (recipes, map, map parameters). Go through
  `docs/originality-checklist.md` once for the whole batch and write the result into `handoff.md`.

### Story and texts

- The outline, the turn and the tone are settled: `docs/story/campaign-arc.md`, `docs/story/story-bible.md`.
  Deepen them, do not replace them. Address the player as «вы». No gods, war, slavery, cruelty or
  real countries.
- Russian first, then English with the same meaning. Texts are written, **not recorded**: ask for no
  recording and make none. List lines that would deserve a voice in `handoff.md`.
- No figure of a goal inside a letter: the figures are tunables and stand beneath it.

### Git

- Work only on your branch. Commit as the repository's owner:
  `git config user.name "MrCipherSmith"` and
  `git config user.email "200531777+MrCipherSmith@users.noreply.github.com"`.
- Conventional commits in English (`feat(draft): ...`, `docs(draft): ...`). **No co-author lines, no
  session links, no names of tools, models or assistants** in commits, files or pull requests. This
  overrides any default of the tool you work with. The only exception is the field `tool` and the
  checklist line of an origin record: write them as the existing records do.
- Commit and push often: `git push -u origin <branch>`. No force push. Never push to `main`.
- **Open no pull request and set no label.** The branches are joined by the project's coordinator.
  A branch without a pull request costs no build minutes.
- The repository is public: no secrets, no personal details, no screenshots from outside your own runs.

## 4. How hard: the ladder

What the play of mission 2 taught, and what every draft has to respect:

- **Difficulty comes from one new idea and a real choice, never from an empty purse.** A town in debt
  that can neither earn nor build is the one failure the player cannot enjoy. From every bad state
  there must be a way back that the player can see, using what the town already has.
- The chain that earns the first money must be affordable from the starting purse **in the order a
  newcomer would build it**, with a reserve for one mistake (about a quarter of the purse).
- No wait of more than two minutes at normal speed without something to decide or to watch.
- The turn of the mission is announced early, and a player who did nothing about it is set back, not beaten.

Measured with the scripted settler on seeds 1 to 10 at the draft's own settings:

| | Mission 3 | Mission 4 | Mission 5 | Mission 6 |
|---|---|---|---|---|
| New idea | the same hands are asked for twice | others need what you have | a store is a plan for a year you have not seen | a town can live by its hands |
| Median year of the victory (trial goals) | 8 to 10 | 10 to 12 | 11 to 14 | 12 to 16 |
| Seeds won within 20 years | 10 of 10 | at least 9 | at least 9 | at least 8 |
| Towns lost | 0 | 0 | 0 | 0 |
| Years ended in debt, median | at most 1 | at most 2 | at most 2 | at most 3 |
| Years ended with empty stores, from year 2 on, median | at most 1 | at most 1 | 1 to 3: that is the lesson | at most 2 |
| Decisions a player should be busy with at once | 2 | 2 to 3 | 3 | 3 to 4 |

These are targets to argue with: if your mission is better outside one of them, say why in
`reasons.md`. Changing a rule to reach them is not allowed; changing your own data is.

## 5. What to deliver

| File | Contents |
|---|---|
| `design.md` | The mission on at most four pages: the town's character in three sentences; the player's path in five to seven phases with the minutes of each at mixed speed; the decision that repeats every year; the turn: when, how announced, how to prepare, what it costs who did not; three ways to go wrong and the visible way back from each; what a fast and what a careful player do differently; the real goals and the trial goals; a drawing of the map in words |
| map | The parameter file with a reason for every value, the frozen map, one picture's description, and why this seed out of at least 24 |
| `mission.json`, `own.json`, `settler-plan.json` | Playable today, with trial goals the core can check |
| `reasons.md` | One line of reason per number; sums on paper: food, hands, goods and rings per year at a quarter, half and the whole of the goal population; the measured table of 10 seeds; what was tried and thrown away |
| texts | Opening letter, victory letter, briefing; the letters and Herald lines of the turn (announced, a season before, on the day, met, not met); one line for each new building (`building.<id>.purpose`); six to ten steps of the guide; everything in both languages |
| `core-needs.md` | For the builder of the core: each rule the mission needs, as a rule with its values, its save state, its refusals and messages, and acceptance tests in the form "given, when, then". Say what already exists in `prd.md` and what is new; mark what the mission can do without |
| recipes | The buildings your brief gives to you, by `docs/style-guide.md` section 12, in the look of the existing ones, composed from the existing parts of `packages/asset-kit` |
| `playtest.md` | At least three played styles (by the settler with different plans or by hand in the browser): a careful one, a hasty one, one that ignores the turn. What happened, what was changed because of it |
| `handoff.md` | What is ready, what is a stand-in, open questions for the owner with your recommendation, proposed names, lines worth a voice, the checklist, and the exact steps to join the draft into the game |

## 6. Acceptance

The work is accepted when all of this holds:

1. `pnpm draft check --mission <id>` ends without `FAIL`. A line the mission misses on purpose is
   listed in `own.json`, `accepted`, with the reason.
2. The map passes the validator, is frozen, its hash stands in `mission.json`, and `pnpm draft ground`
   shows at least twice the level places the reference plan needs for each building.
3. The settler's table over seeds 1 to 10 meets section 4, and stands in `reasons.md` as printed.
4. Nothing in the texts is a placeholder; both languages say the same; no line breaks the rules of
   the story bible.
5. `git diff --stat origin/main...HEAD` shows only files allowed in section 3.
6. `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm origin-check` are green; with new recipes also
   `pnpm assets && pnpm assets:lint` (0 errors), and the contact sheets were looked at.
7. Pictures of a new town and of a grown town were taken with `pnpm draft shot` at 1280x800 and at
   402x874, looked at, and what they show is described in `playtest.md`. No page error is printed.
8. Someone who reads only `design.md` can tell what is new in this mission, what the player decides
   every year, and how the turn is survived.

Run the four checks of point 6 separately, not in one long command. If a check fails for a reason
outside your files, note it with its output in `handoff.md` and go on.

## 7. How to work

1. Read `CLAUDE.md`, this page, your `BRIEF.md`, then the sources it names. Write `design.md` first
   and commit it: everything else follows from it.
2. Do the sums on paper before the data, the map before the settler's plan, the money before the houses.
3. Then a loop: change one thing, `check`, `settle` on three seeds, look, note the result. Ten seeds at the end.
4. Decide by yourself. Ask the owner only what cannot be undone; put everything else into
   `handoff.md` with your choice and its reason.
5. Report honestly: what was not done, not measured or only assumed is said in `handoff.md`.
