# Brief: mission 5, Orrin Marsh, "Thin Water" (Орринская топь, «Малая вода»)

You prepare the fifth mission of «Ил и Солнце» (Silt and Sun), an original river-valley city-building
game, as completely as possible without touching the game's core. Read `CLAUDE.md` and
`tools/drafts/README.md` first: they hold the limits, the commands, the difficulty ladder, the list of
deliverables and the acceptance rules, and all of them apply here. This page says what is particular to Orrin Marsh.

| | |
|---|---|
| Branch | `feat/m05-orrin-marsh` |
| Draft id and folder | `m05_thin_water`, `tools/drafts/missions/m05_thin_water/` |
| Map parameters (`<spec>`) | `m05-orrin-marsh`, new file `packages/map-tools/data/missions/m05-orrin-marsh.json`; map id `orrin_marsh` |
| Roadmap task for the freeze | `M4-13` |
| Origin records | `assets/origin-log/m05-orrin-marsh.jsonl`; the freeze writes `map-m05-orrin-marsh.jsonl` itself |

## Where the canon and the story are

- `docs/story/campaign-arc.md`, sections 1 to 3 (missions 4 and 5), 4 to 7 and the appendix
- `docs/story/story-bible.md`: the valley, the voices, the tone, what the story never does
- `docs/story/drafts/do-not-record-yet/m05-thin-water-draft.md`, with the corrections of the arc's appendix
- `docs/planning/prd.md`: 8.7 row 5, 7.3 (flood, silt, groves, drying: FR-FARM-08 to 10, FR-FLOD-09), 7.5 (stores and their policies), 7.6, 7.7 (Nehiru), 8.1 to 8.5, 8.10 A, D and above all G7
- `docs/planning/campaign-mechanics.md`: 1, 2.1 to 2.3 (row 5), 3 to 5, and 6 as the pattern of a mission worked out
- `docs/planning/roadmap.md`: M4-02, M4-05, M4-08, M4-13, M4-18
- The effect of thin floods as measured: `docs/playtest/headless-round-1.md`
- The mission before it, as played: `docs/story/m02-clay-and-reed-script.md`, `docs/planning/m2-build-plan.md`, `docs/planning/data-reasons.md`, `docs/playtest/mission-2-round-1/`

## The town

This is the town that once asked Dalmuth for grain. The water comes unwillingly, some years hardly at all. The
Council wants to know whether people can live here without being sent food every year.

**The one new idea: a store is a plan for a year you have not seen.** After the Reading in Dust: buy grain now, or
trust the river? Silt to the fields, or to the bricks?

**The turn:** the second empty year. After the first Meagre flood the Reading promises another, and the one
neighbour who sells grain writes that it can sell only half: 450 instead of 900.

**Real goals:** 1,500 residents; 200 in tier 6 or better; the knot Year in Store; Memory 3. About 120 minutes.
**Trial goals** on today's core: 1,500 residents; 200 in garden residences; and a stock of all food together
that holds the town for the year (or two knots of the River, one of which is Year in Store). A better set is yours to propose.

## The map

128x128, marsh pockets with room for a silt yard and a reed camp beside them, belts of groundwater where groves can
stand away from the river, a small floodplain in low bands, a long bank for jetties. The map should show the
lesson: the green is not where the river is. Flood weights lean to Meagre and Low; never two empty years before the
town could have learnt of one.

## Think these through

1. **The table of a thin year.** Line G7 of the PRD feeds 1,500 people in a Meagre year from six sources. Make
   it yours with your map's real numbers, and show the same for the second thin year with half the grain.
2. **Three kinds of steward:** one who stores, one who trades, one who plants groves early. Each must get
   through; none may be so good that the other two are pointless.
3. **When does the player know?** A thin year has to be read in the town months before it hurts: stores, prices,
   talk. Design the signs.
4. **Falling houses.** Houses drop a tier one by one, with warning. Show how a town that lost a tier climbs back,
   and that the climb is shorter than the fall was long.
5. **Not a mission of waiting.** Empty years must hold decisions; an empty year at double speed with nothing to do is a failure of the design.
6. **Groves take two years:** when must the first one be planted to matter, and does the player learn that in time?

The core runs a grove from its first year, a drying floor all year, and no spreading of silt: reckon both ways, with
today's stand-ins and with the real rules, and keep the two apart in `reasons.md`.

In `core-needs.md` give the most care to groves that mature, the drying season, spreading silt, store policies
("keep at most", "empty out"), the scripted second Meagre flood with the halved quota, Nehiru, and the lower share.

## Your buildings

Recipes in this order: `date_grove` (young, grown, bearing), `drying_floor`, `story_court`, `pool`; then `house_tier7`.
The shrine is drawn by mission 3 with an exchangeable emblem mast: propose Nehiru's emblem in words only. Other
missions draw the rest: do not draw theirs.

## Difficulty

One step above Dalmuth, and the first mission in which a year may go badly although nothing was done wrong. It must feel
like weather, not like punishment. Column "Mission 5" of the ladder in the README holds.
