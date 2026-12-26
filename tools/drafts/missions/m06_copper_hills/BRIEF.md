# Brief: mission 6, Kurem-Dovar, "The Copper Hills" (Курем-Довар, «Медные холмы»)

You prepare the sixth mission of «Ил и Солнце» (Silt and Sun), an original river-valley city-building
game, as completely as possible without touching the game's core. Read `CLAUDE.md` and
`tools/drafts/README.md` first: they hold the limits, the commands, the difficulty ladder, the list of
deliverables and the acceptance rules, and all of them apply here. This page says what is particular to Kurem-Dovar.

| | |
|---|---|
| Branch | `feat/m06-kurem-dovar` |
| Draft id and folder | `m06_copper_hills`, `tools/drafts/missions/m06_copper_hills/` |
| Map parameters (`<spec>`) | `m06-kurem-dovar`, new file `packages/map-tools/data/missions/m06-kurem-dovar.json`; map id `kurem_dovar` |
| Roadmap task for the freeze | `M4-14` |
| Origin records | `assets/origin-log/m06-kurem-dovar.jsonl`; the freeze writes `map-m06-kurem-dovar.jsonl` itself |

## Where the canon and the story are

- `docs/story/campaign-arc.md`, sections 1 to 3 (mission 6), 4 to 7 and the appendix
- `docs/story/story-bible.md`: the valley, the voices, the tone, what the story never does
- `docs/story/drafts/do-not-record-yet/m06-copper-hills-draft.md`, with the corrections of the arc's appendix
- `docs/planning/prd.md`: 8.7 row 6, 7.5 (chains), 7.6 (trade), 7.8 (monuments), 8.1 to 8.6, 8.8, 8.10 B, C, D, E and G8 to G10
- `docs/planning/campaign-mechanics.md`: 1, 2.1 to 2.3 (row 6), 3 to 5, and 6 as the pattern of a mission worked out
- `docs/planning/roadmap.md`: M4-02, M4-06, M4-07, M4-10, M4-14, M4-19 to M4-21
- What trades already: `docs/planning/visiting-caravan.md`, `docs/planning/caravans-of-own-towns.md`, and `visitors` in both shipped missions
- The mission before it, as played: `docs/story/m02-clay-and-reed-script.md`, `docs/planning/m2-build-plan.md`, `docs/planning/data-reasons.md`, `docs/playtest/mission-2-round-1/`

## The town

Every stonecutter in the valley works with borrowed tools. The copper lies in hills with almost no fields, so nobody
could live there until there were a market and full stores. Now there are.

**The one new idea: a town can live by its hands.** Half the bread is bought, and craft pays for it. What do the
workshops make for the next caravan, and which tools stay for the quarries?

**The turn:** wild water stands at the narrows and the boats cannot pass: the river route is closed for the Swell and
Mudfoot after the Needle's second stage. The letter comes with the Reading, a month before. The town lives on its
store and the road.

**Real goals:** the Sun Needle complete; Hearth 4; the knot Many Crafts; 100 residents in tier 8. About 135 minutes.
**Trial goals** on today's core: 1,500 residents, 100 of them in riverside manors (or garden residences until name
cords can be had), and tools and granite blocks in store in the amounts the Needle takes (15 and 20). A better set is
yours to propose.

## The map

144x144: hills of rock with copper ore and granite, a thicket for timber, a tiny floodplain, water near enough for
carriers. Resource ids on the map are the ids of the goods: `copper_ore`, `granite_block`, `timber`, `clay`, `reeds`.
The town should fall into two or three quarters between hills, with a long way for the carters as the price of a
bad plan. See that hills leave level streets: the generator's relief needs care at this size.

## Think these through

1. **The balance of trade on paper first:** what 1,500 people eat, what the fields give, what is bought, and which
   crafts pay for it at the PRD's prices. If the sum does not close with a margin, nothing else matters.
2. **Today's trade** is a visiting caravan that buys and sells (`visitors`). Use it as the stand-in for food in and
   craft out; say what the two real routes must add. `blue_stone` comes by trade alone: with it name cords can be made
   in the draft, and `check` needs the reason in `accepted` for the lines it cannot see.
3. **The long chain** (ore, tools; linen, blue stone, tools, name cords) comes in steps that each pay by themselves. Which
   step does the player reach after 20, 45, 80 minutes?
4. **Who gets the tools:** the quarry, the name-cord workshop, the caravan. Show the three uses at three prices.
5. **The closed river:** what a player sees a month before, a season before if they look, and how a town without a store
   gets through by the road, poorer and alive.
6. **Copper runs out in sight:** what is the town when the first diggings are empty? A good answer belongs in the letters.

In `core-needs.md` give the most care to running-out and regrowing resources, tool upkeep of quarries, the Sun Needle in four
stages, the closed route, the School that uses up cords, the House of healing, and the knot Many Crafts.

## Your buildings

Recipes in this order; stop after the first eight if time is short, and say so:
`copper_diggings`, `coppersmith`, `granite_quarry`, `wood_camp`, `cord_maker`, `name_cord_workshop`, `cord_school`,
`healing_house`; then `statue_large`, `house_tier8`, and `sun_needle` in four stages. Other missions draw the rest: do not draw theirs.

## Difficulty

The top of the first six: many chains at once, and food that depends on others. The player has five towns behind them and
wants to be trusted. Column "Mission 6" of the ladder in the README holds. Hard is a long chain and a hard choice, not a small purse.
