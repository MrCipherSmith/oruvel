# Mission 4, Dalmuth: what the core needs

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26). What was built, what changed and the measurement on the
> real rules are in `docs/planning/decisions.md`: `D_valley_share_and_requests`, `D_trade_routes`, `D_seen_routes`, `D_trade_pages`, `D_valley_map` and `D_mission_4`.
> The footbridge, Dovar and the great feasts came after them: `D_footbridge` and `D_dovar_and_great_feasts`; what they changed against sections 4 and 7 is named there.
> The goal is 1,000 residents, not the 1,200 named here.

Written from `prd.md` (rows named below) and from what today's core did under the draft. Numbers marked **PRD** stand
there already; numbers marked **new** are proposals of this draft. Every number belongs in `packages/content/data` or in
the mission's file, none in the rule. Order = the order I would build in.

| # | Rule | In the PRD | Can the mission ship without it? |
|---|---|---|---|
| 1 | Routes, quotas, policies per good | FR-TRAD-01 to 08 | no: it is the mission |
| 2 | Requests and the Kept Word | FR-MISS-07, 08 | no: a goal and the turn |
| 3 | The valley's share | FR-ECON-08 | yes, but the treasury goal then comes free (`reasons.md`, section 4) |
| 4 | Footbridge, boats below | FR-ROAD-05 | yes: one bank carries the goals; the third crop choice is lost |
| 5 | The crop of a plot | FR-FARM (two crops named), command missing | hardly: beer against bread needs it; three plot kinds stand in |
| 6 | Valley Map | FR-TRAD-01, FR-MISS-01, 11 | with a plain list of partners for a first version |
| 7 | Dovar and the great feasts | FR-RELG-02, 07, 08, 12 | yes; mission 3 must bring the Keepers first |
| 8 | Smaller findings | - | see the section |

## 1. Routes, quotas, policies

**What it is.** A partner settlement sells some goods and buys others. Opening its route costs rings once. Then visits
come by themselves; what changes hands is decided by one rule per good which the player sets and may forget.

**Values**

| Value | Proposal | From |
|---|---|---|
| visits a year | land 5, river 6; no boat in Brim | PRD |
| load of a visit | land 60, river 150 units | PRD |
| route cost | Karsh Heights 300, Hollow of Imrel 450, Upper Nabet 700, Onshel 900 | new, inside the PRD's 300 to 1,200 |
| quota, units a year | foods 300, crafted goods 120, beer to Karsh Heights 150, linen to Onshel 100 | new, inside the PRD's ranges |
| prices | import 140 %, export 80 % of the base price, rounded down once per unit | PRD |
| low funds warning | 200 rings | PRD |
| policy of a new route | "do not trade" for every good | new: an opened route must never empty a store by itself |

Partners of this mission: Karsh Heights (land: buys beer, linen, barley) and the Hollow of Imrel (land: sells dates, resin,
buys pottery, baskets, lentils) from the first year; Upper Nabet (river: sells barley, lentils, flax, buys pottery, tools)
and Onshel (river: buys linen, lamp oil, sells timber, blue stone, fish) once a dock stands. Tovu Quarries and Pevu Kalun
are on the map, named and closed. A steady player opens a land route in year 3 and a river route in year 5.

**Policy of a good, per town and not per partner:** `none`, `importUpTo N`, `exportAbove N`. N counts what lies in all
stores of the town, not what is on carts. When two partners buy the same good the better price is served first, then the
order of the mission's file. *Promised units are counted out:* with an accepted request open, `exportAbove N` treats the
promised units still missing as not there. This is the one place where rule 1 must know rule 2, and it is what keeps the
player from breaking a word by a setting made two years ago.

**A visit, step by step.** The month comes; the caravan enters at the entry point, walks to the caravan rest (boat: to
the dock) and stands there four days; it sells first, then buys, within the load, the year's quota, the room of the
building's own store and the purse; it leaves. Exports are fetched from the yards by the building's carters *before* the
visit, up to one load. Wages, hands and road access hold as for every building; without hands the visit takes nothing.

**Save state.** Per partner: open or not, the year's units per good (bought, sold), the last year's, the tick of the next
visit. Per good: policy and N. Per trade building: own store, the visit in progress (partner, load left, days left). Walkers
of the visit as other walkers. The quota is copied from the mission at founding, so that a change of data leaves old towns alone.

**Refusals and messages** (key, words in Russian for the catalogue, said by)

| When | Words | Voice |
|---|---|---|
| open a land route without a rest | «Для сухопутного пути нужен караванный привал.» | button |
| open a river route without a dock | «Для речного пути нужна пристань у открытой воды.» | button |
| too few rings | the existing refusal of funds | button |
| import set, purse under 200 | «Колец мало: следующая покупка может не состояться.» | trade page |
| purse below zero | «Покупки остановлены, пока казна в долгу. Продажи идут.» | trade page, once |
| quota of a good used up | «Больше в этом году не берут: {good}.» | trade page, quiet |
| the export store is empty at a visit | «Караван ушёл налегке: всё лежало ниже отметки.» | Herald, once a year at most |

**Tests**

- Given an open land route and barley `exportAbove 200` with 260 in store, when a visit ends, then 200 are left and the ledger shows 60 at the export price.
- Given the same and an accepted request with 100 still missing, then nothing is sold.
- Given `importUpTo 100` with 90 in store and a load of 60, then 10 are bought.
- Given a quota of 120 with 110 used, then at most 10 more are bought in that year, and on the first day of the next year the count is 0.
- Given funds of -1, then no import and an unchanged export.
- Given Brim, then no boat is on the water; one under way when Brim begins finishes its visit.
- Given a dock whose road is cut, when the boat comes, then it stands, trades what lies in the dock's store and leaves.
- Given two runs with the same seed and commands, then the same visits on the same ticks; a save in the middle of a visit continues to the same hash.

**What the draft plays instead.** `wareOrder` is a river buyer with a quota and no policy; `visitors` is a land route that
buys two goods and sells one. What that teaches is in `playtest.md`. *Missing in it, and to be added by routes:* a good can
be kept only by saying "half"; the caravan's purse, not a quota, limits it; both ask for the player's hand each time.

## 2. Requests and the Kept Word

**What it is.** The Council asks for goods for a named town, with a deadline. The player accepts, declines, or lets
the time to answer pass, which is a declining. An accepted request is a promise.

**Values.** Days to answer 24 (PRD). The turn: Orrin Marsh, 100 barley, 240 days (ten months), reward 200 rings and one
kept promise (new: under half of the 560 rings the grain costs at the import price, so that giving is never a trade).
Other requests of this mission, one a year from year 3 on, drawn by the seeded stream of the mission from: Naveth, 40
baskets, 5 months; Soku Bend, 30 linen, 8 months; Tehal, 60 pottery, 6 months; Upper Nabet, 40 beer, 5 months. Never two open at
once; none while a building burns or the month of hunger is counted (the rule of `questions` today). Goal: 2 kept.

**When the turn comes.** On the first day of the first year after a route has been open for 240 days, but not after year 8:
a player who never opens a route is asked in year 8. Announced twice: the early letter in Dust of the year before, the
Herald's line in the month before.

**Sending.** "Send now" works as soon as one unit is there, and in parts; the button says how many. (PRD: "once enough stock
is in storage". *Changed on purpose:* parts let a poor town give as it buys, and make the half-kept word visible.) Units
leave the store at once with a carter who walks to the entry; they count when they leave. The last unit closes the request.

**Kept and broken.** Met: `kept` + 1 and the reward. Deadline passed with units missing: `broken` + 1, no reward, what was
sent is not returned; nothing else. Accepting late does not move the deadline. Declined: nothing at all.

**Save state.** The open request (town, good, units, sent, deadline tick, answered or not), counts kept and broken, the list
of requests already drawn, the tick the turn was announced, and per finished town the kept count for the campaign cord.

**Refusals and messages.** «Отправлять пока нечего: {good} в хранилищах нет.» on the button. The letters and lines of
the turn are written: keys `mission.m04_road_keepers_port.turn.*`. The page shows two rows of beads and no colour of blame.

**Tests**

- Given a request of 100 accepted, when 60 and then 40 are sent before the deadline, then kept = 1, the reward has come once, and the stores hold 100 less.
- Given 60 sent and the deadline passed, then broken = 1, and funds, mood and houses are the same as on the day before.
- Given no answer for 24 days, then the request is gone and both counts are unchanged.
- Given an accepted request, when the player opens the policies, then the promised units are shown as spoken for.
- Given kept = 2, then the goal pill is met; given a third broken, the pill stays met (a goal counts kept only).
- Given a fire on the day of the request, then it is asked on the first day without one.

## 3. The valley's share

**Rule** (PRD). On the last day of Dust, `floor(tax of the year x 40 / 100)` leaves the treasury, as one ledger line. From tax
only. **Values:** 40 % (PRD). On the paper of the finished town: tax 8,400, share 3,360 a year.

**New, small:** (a) if the purse holds less than the share, what is there is taken down to zero and the rest is forgiven: the
share never makes a debt. Without this the careless player is pushed under the line on the last day of the year, just before wages.
(b) *No share in a year in which the town was in debt on its last day*, by the same reasoning. (c) From the second share on, the
turn of the year tells one thing it did, out of four lines, never with a number: a well, a road, a first field, a roof.

**Save state.** Tax of the running year, the share of the last year. **Shown:** treasury page, line «Доля долины: уже набралось
{amount}» all year long; briefing says it before the first year ends.

**Tests.** Given 1,001 rings of tax, then 400 leave. Given exports of 5,000 and no tax, then 0. Given a purse of 100 and a
share of 400, then the purse is 0 and next year's share is not larger. Given mission 1, 2 or 3, then there is no such line.

## 4. The footbridge

**Rule** (PRD). A straight run of 1 to `road.bridgeMaxSpan` = 4 water tiles between two bank tiles; 40 rings a tile.
**New, to be settled:**

- *Which water.* The tiles that are river at low water, plus floodplain tiles beside it when the run needs them, all counted into the span. At Dalmuth the narrows are four tiles or less at low water.
- *In the flood* the bridge stands and is walked on; the paths that lead to it over the plain drown like any path. It is therefore a road for eight or nine months, and the refusal of a route says so.
- *Who may use it.* People with a load on the back or a push cart; no caravan. So the entry of a caravan must be on the bank of the rest.
- *Boats.* A bridge never blocks a boat; a boat lowers nothing and needs no gate. The deck of the model stands 0.62 above the water, a boat with its load must stay under 0.55.
- *Ground water, plots and reach* do not cross a bridge; only walking does.
- *Demolishing* with people on it: they finish their step to the nearer bank, as on a road taken up.

**Save state.** The tiles of the run as a road kind of its own; nothing else. **Refusals:** «Слишком широко: мосток ложится
не больше чем на {n} клетки воды.», «Мостку нужен берег с обеих сторон.», «Мосток ложится только прямо.»

**Tests.** Spans of 1 and 4 are accepted, 5 refused; a bend refused; a run that ends on water refused. Given a bridge, when a
carter's way over it is the shortest, then it is taken; given a caravan, then it is not. Given Brim and a boat, then the boat passes.
Given a bridge as the only way to a field and the flood over the path, then the field reports "no road", not "no hands".

## 5. The crop of a plot

**Finding.** `packages/sim-core/src/systems/city/build.ts` sows `crops[0]` when a plot is laid, and no command changes it. The mission's
list `allowedCrops` is therefore decoration today. The draft plays three further kinds of plot (`flax_plot`, `lentil_plot`,
`sesame_plot`) with the numbers of their crops.

**Rule.** Command `setCrop(plot, crop)`; allowed at any time; takes effect at the next sowing; the crop must be in `allowedCrops`.
**Save state:** the crop now and the crop next. **Shown:** the plot's panel, with what the harvest would be worth as food and as ware.
**Tests.** A change in Stalk leaves this harvest as it was and changes the next. A forbidden crop is refused with its name.
**When it comes,** delete the three kinds and their texts from the mission.

## 6. The Valley Map

A ribbon of river with stops, not a second game. For this mission it needs: the four finished or open towns, six partners, for each
a card (what it buys and sells, price, quota left, cost of the route, what is missing), and the button "open". The policies live on the
trade page of the Council, not on the map: one is looked at once in a while, the other every year. No state of its own beyond section 1.
The campaign cord (FR-MISS-11) reads kept promises from section 2. **Test.** Given no dock, then a river partner's card names the dock and
leads to it in the build bar.

## 7. Dovar and the great feasts

**Values** (PRD). Reckoning on the last day of Dust; offering pottery; feast place the nearest trading court; boon: workshops 10 % faster;
strong bond: export prices 10 % higher. Great feast: 400 rings, 60 food, 15 beer, 4 resin; mood +7 for five months.
**What this mission needs of it.** Dovar arrives in year 2 with a line of the Herald (written: `...dovar.first`). The boon must not touch the
quota, only the price: else the strongest town gains twice. The great feast takes beer and food out of the same store as the caravan and the
request, so its card must show what is promised (as in section 1). **Resin** comes only from the Hollow of Imrel: if that route is closed, the card
says so by name. **Tests.** Given a feast with 14 beer, then it is refused before anything is paid. Given a strong bond, then a unit sold brings
`floor(base x 80 x 110 / 10000)`. Given an accepted request for beer, then the feast's card warns.
**Emblem.** An open hand over a pot (PRD 5.2). In words for the exchangeable mast: a round-bellied jar in `terracotta` at the top of the mast, over it a
flat, open hand in `gold_leaf`, palm down, five straight blocks for the fingers; read at sixteen pixels as a gold bar over a red ball.

## 8. Smaller findings from playing the draft

1. **One full good stops another, for ever.** One reed camp cuts what one weaver weaves. With three camps and two weavers the surplus of 120 reeds a year filled all four goods yards by year 10 to 14 (1,166 reeds and 486 clay on 1,600 places, seed 7). Then no basket found room, the weavers stopped, nobody used the reeds any more, and the town fell from about 800 people to about 530 in mud huts and never rose again, with 20,000 rings in the chest. Nothing in the game undoes this by itself. The draft avoids it in its plan (never more camps than weavers); a player can walk into it. Proposal: a yard keeps room for at least one load of every good that a house needs, or a limit per good, which routes will need anyway. The trouble sign says "yard full" but not "full of reeds".
2. **Menders reach only the town.** Reed camps and clay pits lie twenty tiles away and fall to rubble by wear. Proposal: a hint when a workplace has never been visited by a mender.
3. **`questions` cannot name who asks.** The title and the letter are one text per kind; the draft overwrites them. A field `from` (a town id) would let one kind of question serve several neighbours.
4. **A treasury above need.** See `reasons.md`, section 4: without the share and with one cheap way to sell, the chest fills by waiting.
5. **`garden_residence` cannot be reached** on today's core: beer reaches no house. The draft ends at the painted house.
6. **A caravan can sell one good only.** Two entries of the kind `good` in `visitors.wares` are refused ("duplicate id good"), so bread and a second food cannot come on the same donkey.
7. **The first look shows only sand.** The camera opens at the land road's entry, here the southern edge, some fifty tiles from the bend. The first hint speaks of "the green plain", which is not on the screen on either size, only on the overview (and a phone hides the overview). Proposal: an optional `view` in a mission with the tile the camera opens on; for Dalmuth the bend, about (66, 72).
8. **A question is not put when it is already met.** For a wish about the town that is right; for a neighbour's request it is wrong, because the grain leaves the store. The draft works round it with a second, larger target. A request (section 2) must be asked whatever lies in the store: the full granary is the reward of the careful player, not a reason to pass them by.
