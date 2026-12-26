# Brief: mission 4, Dalmuth, "The Road-Keeper's Port" (Дальмут, «Пристань Смотрителя дорог»)

You prepare the fourth mission of «Ил и Солнце» (Silt and Sun), an original river-valley city-building
game, as completely as possible without touching the game's core. Read `CLAUDE.md` and
`tools/drafts/README.md` first: they hold the limits, the commands, the difficulty ladder, the list of
deliverables and the acceptance rules, and all of them apply here. This page says what is particular to Dalmuth.

| | |
|---|---|
| Branch | `feat/m04-dalmuth` |
| Draft id and folder | `m04_road_keepers_port`, `tools/drafts/missions/m04_road_keepers_port/` |
| Map parameters (`<spec>`) | `m04-dalmuth`, new file `packages/map-tools/data/missions/m04-dalmuth.json`; map id `dalmuth` |
| Roadmap task for the freeze | `M3-23` |
| Origin records | `assets/origin-log/m04-dalmuth.jsonl`; the freeze writes `map-m04-dalmuth.jsonl` itself |

## Where the canon and the story are

- `docs/story/campaign-arc.md`, sections 1 to 3 (mission 4), 4 to 7 and the appendix
- `docs/story/story-bible.md`: the valley, the voices, the tone, what the story never does
- `docs/story/drafts/do-not-record-yet/m04-road-keepers-port-draft.md`, with the corrections of the arc's appendix
- `docs/planning/prd.md`: 8.7 row 4, 7.6 (trade), 7.7 (Dovar, great feasts), 7.9 (requests, Kept Word), 7.10 and FR-ECON-08 (the valley's share), 8.1 to 8.5, 8.8 (six partners), 8.10 C, D and H
- `docs/planning/campaign-mechanics.md`: 1 (above all 1.1, money, and 1.4, goals that come free), 2.1 to 2.3 (row 4), 3 to 5, and 6 as the pattern of a mission worked out
- `docs/planning/roadmap.md`: M3-11 to M3-13, M3-18, M3-19, M3-23, M3-28
- What trades already: `docs/planning/visiting-caravan.md`, `docs/planning/caravans-of-own-towns.md`, and `visitors` in both shipped missions
- The mission before it, as played: `docs/story/m02-clay-and-reed-script.md`, `docs/planning/m2-build-plan.md`, `docs/planning/data-reasons.md`, `docs/playtest/mission-2-round-1/`

## The town

Naveth has grain, Soku Bend pots, Tehal oil and fish, and all of it passes Dalmuth's poor fields. Let it stop passing.
From here on the letters turn round: Tavela asks. A request may be declined without offence; a word given is kept.

**The one new idea: others need what you have.** Every visit asks: sell, keep for the houses, or keep for a request.

**The turn:** when the first route has traded for a year, Orrin Marsh asks for 100 barley within 10 months. A
town without grain has to buy first and give afterwards, just when the goal is a full treasury.

**Real goals:** 1,200 residents; 6,000 rings; River 3; two promises kept (Council requests only). About 120 minutes.
**Trial goals** on today's core: 1,200 residents; the funds goal at a sum your own reckoning supports; two
knots of the River; 250 residents in painted houses. A better set is yours to propose.

## The map

128x128, both banks (`river.banks: "both"`), a small floodplain, plentiful clay, and two narrows where a
footbridge of at most four water tiles would stand. Entry by land and a place for boats. Today's core has no bridge,
so the town plays on one bank: that bank must carry the trial goals alone, and the other bank must be worth
the bridge later. Say in `design.md` what the player crosses for.

## Think these through

1. **Where the rings come from, year by year.** Findings 1.1 and 1.4 say that money stops mattering and goals
   come free. Your sums must show a treasury that is filled by choices, not by waiting: what is given up for each thousand.
2. **Trade today.** Routes are not there; a visiting caravan that buys and sells is. Use `visitors` and
   `wareOrder` as the stand-in, and describe what the real routes, quotas and policies must add.
3. **The first cash** must not depend on the port: a town that has not opened a route yet can still pay its hands.
4. **Linen and beer** want the same few fields as bread. That is the conflict of a poor soil: make it visible.
5. **The request.** Accept, decline, accept late: what each player loses and gains. No answer may ruin a town.
6. **The valley's share** (40 percent of the tax, FR-ECON-08) must read as a turn of the story, not as a fine.

In `core-needs.md` give the most care to routes, quotas and policies per good, requests and the Kept Word,
the valley's share, the footbridge with boats passing below, Dovar and great feasts, and the Valley Map.

## Your buildings

Recipes in this order; stop after the first six if time is short, and say so:
`brewery`, `loom`, `caravan_rest`, `river_dock`, `footbridge` (one tile that repeats, and its ends), `plaza`; then
`house_tier6`, and a trade boat as a prop. The shrine is drawn by mission 3 with an exchangeable emblem mast: propose
Dovar's emblem in words only. Other missions draw the rest: do not draw theirs.

## Difficulty

One step above Tehal: the player keeps two purses in mind, the town's and the promise's. Column "Mission 4" of the
ladder in the README holds.
