# Mission 2: build plan for what is left of delivery A

For the builder of the rules. The data, the closure test and the map are done (M2-02, M2-03, the map part of
M2-27; `decisions.md`, D_m2_data_and_map). The models are done (M2-24 to M2-26, D_m2_buildings). What a rule
must do stands in the PRD and in `campaign-mechanics.md`, section 6; this page says in which order it is built,
who owns which file, and when the settler has to agree. No question to the owner is open: a value that turns out
wrong is corrected in the data, with a line in the decision log.

## What is there

| Thing | Where |
|---|---|
| Data set 2: set 1 plus 13 building kinds, 4 walkers, one service, town rules, strands, mission 2 | `packages/content/src/mission2.ts`, imported as `@rc/content/mission-2` (`loadMission2Content()`); **not** exported from `@rc/content` |
| Types | `packages/content/src/schema/town.ts`; new fields in `types.ts`, null or 0 in mission 1 |
| Sums | `pnpm --filter @rc/content closure` prints both missions |
| Map and its room for buildings | `packages/content/data/missions/m02_clay_and_reed/`, `docs/m2/map-m02-frozen.png`; `pnpm --filter @rc/map-tools ground -- --map m02_clay_and_reed` |
| Models, icons, cart loads | `assets/recipes/`; same ids and footprints as the data |

**Rules for every line**

1. Mission 1 stays as it is: `pnpm replay` unchanged, its content version unchanged. A rule of a town that pays its
   way acts only where the content has it (`content.town !== null`, `kind.producer !== null`, `kind.site !== null`).
   If a state shape must grow, the replay's expected hash may change once per line, by the empty new fields alone;
   the test that shows so (same town, same ledger, same day of victory) belongs to that commit.
2. A line that changes a saved shape raises the save version **once** and brings the migration, a fixture and the row in
   `docs/state-field-checklist.md`. Never leave this to the next line: players' towns of mission 1 pass through it.
3. Mission 2 cannot be reached in the shipped game before line 5. Until then it runs in tests, the settler and
   the development page.
4. The core still refuses the whole mission (`load.badShape: mission goals[2]`), because it does not know the goal
   `strand`. `frozen-m02.test.ts` and `tools/settler/src/world.ts` cut it out to play the rest; line 3 takes both
   cuts out. (The step `housing_tier` is known since line 1.)
5. No number in rule code. If one is missing in the data, add it to set 2 with its reason.

## The lines

```
line 1 purse ----> line 2 chains ----> CHECK 1 ----> line 3 streets and crown ----> CHECK 2 ----> line 5 opening
      \                                                                                            /
       line 4 pictures (4a any time), panels (4b after the view of line 1, then along with 2 and 3)
```

Lines 1, 2, 3 and 5 follow one another: each changes `state.ts`, the save and the tick. Line 4 runs beside them.

### Line 1. The purse: who works, who pays

| Task | What | From |
|---|---|---|
| 1.1 Content by mission | `loadContentFor(missionId)`: mission 1 as today, mission 2 by dynamic import. A save names its mission in the envelope, so loading picks the set before decoding; a set 2 town opened with set 1 is refused with a reason. Settler, replay tool and tests take the content from the same function | M2-27 |
| 1.2 Player's labour | priority order of the nine sectors, sector and building on/off, wage step; seasonal hands counted beside the unemployed (`town.seasonalHandsAreIdle`) | M2-07 |
| 1.3 Hall and reckoner | role `hall` with `onePerTown`; the reckoner as an ordinary patrol with the service `reckoning`. **No separate "last visit" field:** a house pays while the timer runs | M2-05, M2-10 |
| 1.4 Tax and wages | at the turn of the month: tax by step and tier from houses on the cord, if the hall works; then wages for filled jobs, as far as the purse floor allows; `unpaidWagesMood` until a month is paid in full, nothing carried over, hands stay at work. Ledger lines for tax and wages; the sum of the lines is the change of the purse | M2-10, M2-40 |
| 1.5 Tax holds houses back | rise delay by tax step, -1 = never, with its reason in the view | M2-40 |
| 1.6 Mood, complete | weights already come from the set; add tax, wage, unpaid wages, healer; clamp to 0..100; parts sum to the shown mood | M2-12 |
| 1.7 Purse of the mission | step kind `housing_tier`; ceiling of families from `maxFamiliesPerMonth`; one family more for a full store at the Reading | M2-40 |

- **Owns:** `systems/city/labour.ts`, `census.ts`; `systems/mission/mission.ts`, `steps.ts`, `annals.ts`;
  `systems/housing/migration.ts`; new `systems/economy/`; `apps/game/src/mission.ts` and the content choice in
  `savePanel.ts`; `tools/settler/src/world.ts`.
- **Tests:** the criteria of PRD 7.4 and 7.10 as scenarios; a house no reckoner passes pays nothing; at the floor the
  hall still works and the town pays again; at 150 % tax a ready hut does not rise and does at 100 %.
- **Agree on first:** the names of the view fields (below), so that line 4b can start.
- **Built** (D_m2_purse). It departs from this page in these points: the tax is rounded once for the town, not for each
  house; `rules.ts` of the city, line 2's file, got the switch (`isSwitchedOff`), and line 2 finds it there; the
  settler already has a plan for mission 2, for the hall and the reckoner only (`pnpm --filter @rc/settler purse`
  prints the months), which line 5 completes; the order of the systems stands in `kernel/scheduler.ts`, where the
  list itself is, and `step.ts` points there.

**Places kept in the order of the systems** (`SYSTEM_ORDER`, `kernel/scheduler.ts`). Line 1 took the first place, `economy.month`.

| System to come | Line | Place | Why there |
|---|---|---|---|
| `order.wares` | 3 | after `council.question`, daily | a letter is judged and put like the Council's |
| `knots.month` | 3 | after `trouble.month`, monthly | the month's row is written, the new families are not yet set |
| `wave.families` | 3 | after `knots.month`, monthly | those who come together are counted before `migration.send` counts places |
| `goods.produce` | 2 | after `farm.grow`, daily, staggered | before `cartage.send`: what is ready is carted the same day |

### Line 2. The chains: from the reeds to the shelf

| Task | What | From |
|---|---|---|
| 2.1 Site rule | `kind.site` in the build check, with a reason and a sentence. Resources by id through `resourceIds` of the map; the grid layer is filled already | M2-05, M2-08 |
| 2.2 Producers | cycle in working days times staff, input and output room, one main reason when idle | M2-08 |
| 2.3 Carters | a producer sends at `sendAtPercent`; to the nearest workshop that asks (`askAtPercent`), else to a store; a lost goal turns the carter round or home. Use `cartage.ts`, do not write a second one | M2-08 |
| 2.4 Goods yard | its two carters, room for all goods together, policies per good (take, refuse, at most N, empty out) | M2-09 |
| 2.5 Court and larder | the court sells household goods and food, two vendors; baskets and pots in the larder, 1 unit per 40 residents a month; the healer's round; tier 3 | M2-05, M2-06, M2-09 |

- **Owns:** new `systems/goods/production.ts`; `cartage.ts`; `systems/walkers/*`; `systems/housing/housing.ts`; the build
  check in `systems/build/build.ts`; `rules.ts`.
- **Tests:** both chains from data alone; one scenario per idle reason; no unit is lost over a year (made = used +
  stored + under way + burnt); the fall-and-recover scenario of tier 3 (PRD 7.1); policies of PRD 7.5.
- Extend the settler here (reed camp, weaver, yard, court, healer, hall, reckoner in `plan.ts`): check 1 needs it.
- **Built** (D_m2_chains). It departs from this page in these points: the sum of the goods has a fifth term, `cleared`; the
  granary cannot be told to empty itself; the court keeps a part of its shelf for each category; the housing table of
  data set 2 may name a tax of its own (`tax.perTenResidents` in `town-rules.json`).

**What line 3 must know**

- The kept places `order.wares`, `knots.month` and `wave.families` still stand in `SYSTEM_ORDER`. `goods.produce` is filled.
- Tier 4 and pots: the larder, the vendors and the court read the needs of a tier from the data. A court takes pots as soon
  as a house could use them, and gives them half of the household shelf.
- What leaves the yard for an order must be written into the book of goods (`enter` in `systems/goods/book.ts`), or the sum
  of `chains.test.ts` breaks. Add a field at the end of `BOOK_FIELDS`; the save matches the fields by name.
- `unitsInStores` counts what lies in stores, `unitsInTown` everything outside the larders. An order should count the first.
- A yard may hold goods against the steward's rule while no other store takes them. "Refuse" does not mean "none there".
- The site rule of the garden or paving goes beside `kind.site` in the build check, with a reason of its own.
- The settler has places for more buildings (`chains` in `settler-plan.json`) but none for paving or gardens. A town with
  the goal of 300 ends its six years at 355 to 569 residents, most of them in tier 3 (one seed of forty at 238).
- After a low flood hall and reckoner lose their hands (check 1). Read those months again in check 2.

**CHECK 1. A town of tier 3 pays for itself.** Goals cut to 300 residents, no order, no gardens. 20 seeds, 6 years.
Go on when all of this holds; otherwise change data and run again.

| Must show | If not, change first |
|---|---|
| in at least 18 of 20 seeds a year closes with a gain by the end of year 3, and tax covers wages in every month after the first 150 residents of tier 3 | tax of tiers 2 and 3 |
| the purse never passes -300, and no seed stays at the floor longer than 6 months | `treasury.steps`, then `start.funds` |
| the first house of tier 3 stands before month 12 (the paper says 8) | order of the settler's plan, then the hall's price |
| a town of huts without baskets stands still but lives | tax of tier 2 |
| no workshop is idle for want of a carter for more than a tenth of its days | carters of the yard, buffers |

**Result** (D_m2_chains, with the figures and the two changes of data): all rows hold but two. Tax covers wages in every
month in 15 of 20 seeds, and falls short in 1 to 2 % of all months; more tax does not change that. The first house of tier
3 stands after 10 or 11 full months in 18 of 20 seeds and after 12 in the others. Run it again with
`pnpm --filter @rc/settler upkeep`, and with `--huts` for the town without baskets.

### Line 3. Good streets and the crown

| Task | What | From |
|---|---|---|
| 3.1 Carried water | level 2 while `clean_water` runs; a well stays level 1; the higher counts | M2-05 |
| 3.2 Desirability | the stamps are in the data and `desirability.ts` reads their shape already: gardens and roads join, preview when placing, the need of tiers 3 and 4 | M2-04 |
| 3.3 Paving | upgrade of a dirt path in place, minimum tier and radius from `RoadKindDef.paving`, reason when refused | M2-04 |
| 3.4 Tier 4 | pots, water 2, desirability 10 | M2-06 |
| 3.5 Knots and strands | six conditions, tie and loose counters at the month's turn, frayed state; goal `strand` | M2-13 |
| 3.6 Naveth's order | card on the first day of the year, all / half / none, "send now" from the yard until the last day of Dust, next size from what was sent, ledger line | M2-38 |
| 3.7 Ten families | notice three months ahead, then as many as find a free place, over the ceiling of the month | M2-39 |

3.1 to 3.4 (streets) and 3.5 to 3.7 (crown, order, families) can be built side by side by two people if one of them
owns the state and the save for both.

- **Owns:** `systems/desirability/`; new `systems/mission/knots.ts`, `order.ts`, `wave.ts`; the rest of `build.ts`.
- **Tests:** the layer equals its rebuild after paving, clearing and fire; a knot ties after exactly 2 months and
  loosens after exactly 4; a wave with four free places brings four families; the order's criteria of PRD 7.6.
- **Built** (D_m2_streets_and_crown). It departs from this page in these points: the knot Full Larders asks for 95 % of the
  residents and not for every house (`percent` in `strands.json`); the Council lends for the first of six kinds wherever the
  purse stands (`lentWhenNone` in `town-rules.json`), which closes the trap that line 2 found.

**CHECK 2. Mission 2 can be won.** The table of `campaign-mechanics.md` 6.6, 20 seeds each. In short: with orders 20 of 20
win with a median between 3.5 and 6 years; without any order 20 of 20 win later; the purse never passes -300; two Low
floods in a row lose no town. Read the figures of the knot Busy Hands as well: the reference town leaves 21 % of its hands
without work in the growing season against the 12 % of the knot. No goal asks for it, but if the settler never
ties it in a good town, raise the knot's own bound, not the hands of a workshop.

**Result** (D_m2_streets_and_crown, with the table): every row holds but one. With orders 20 of 20 towns
win after 5.0 to 7.1 years, median 5.65; without any after 6.2 to 7.6. The purse of a town played with sense never passes
-300; a town that puts all its rings on lots goes to -700 on the Council's loan and still wins, after 9 to 17 years. One
town of 20 has 29 idle days in a row and not under 24.
Busy Hands is tied from month 7 or 8 in every town, so its bound stays. Run it again with
`pnpm --filter @rc/settler crown --case normal` (also `no-order`, `huts`, `all-on-lots`, `highest-tax`,
`highest-tax-kept`, `no-room`, `low-floods`; `--seeds`, `--first-seed`, `--years`, `--detail`).

### Line 4. What the player sees

**4a. Models (any time; touches no rule).** All in `packages/render-babylon/src/game/`.

| File | What to connect |
|---|---|
| `modelTable.ts`, `BUILDING_MODELS` | one look: `carrier_station`, `clay_pit`, `reed_camp`, `basket_weaver`, `garden_bed`, `palm_row`. Idle and working: `kiln`, `healer_hut`, `steward_hall`, `reckoner_office`, `mender_yard`. `goods_yard`: empty, some, half, full, as the granary. `trading_court`: bare, stocked, as the stall |
| `buildingStage` in the same file | idle or working by "has the hands to work"; stock steps for the yard and the court; `house_lot`: tier 3 (`house_lot_tier3`, `_tier3b`) and tier 4 (`house_lot_tier4`, `_tier4b`), the second build chosen by the tile, never by chance. Today tier 3 is drawn as tier 4 |
| `kiln` | the file `kiln.glb` is gone; the two are `kiln_idle` and `kiln_working` |
| `RUBBLE_MODELS` | `4x3` and `4x4` (no command turns a building yet, so `3x4` is not needed) |
| `ROAD_MODELS`, `RAMP_MODELS` | `road_paved`: the six pieces, whole and short ramp |
| `figure/carry.ts` | cart loads `push_cart_clay`, `push_cart_reeds`, `push_cart_baskets`; today every good but grain travels as jars |
| the build's list of models | the game ships and keeps offline every built model: the batch adds 1.15 MB (0.36 compressed). Ship only the files the tables name, so the wiring and the download come together with mission 2 |

`pnpm shot --mission2` stages all of it on the kinds of data set 2.
Tests: `modelTable.test.ts` (every kind of data set 2 has a model, every named file exists), pictures looked at.

**4a is wired.** No model waits for a new view field: the view had every value. The look reads these, and the rule
lines must keep them true for the new kinds:

| Look | Field of the view | What a rule line must fill |
|---|---|---|
| idle or working (`kiln`, `healer_hut`, `steward_hall`, `reckoner_office`, `mender_yard`) | `buildings.efficiency(slot)` at `labour.minEfficiencyPercent` or above | line 1: hands of the hall and of switched-off sectors and buildings in `staff` (off = 0 hands) |
| goods yard, four steps | `buildings.stockTotal(slot)` against `storage.capacity` | line 2: the yard's goods in its stock row |
| trading court, bare or stocked | `buildings.stockTotal(slot)`, `buildings.report(slot)` | line 2: the court's goods in its stock row; an idle reason in `report` draws it bare |
| cart of clay, reeds, baskets | `walkers.goodOf(slot)` | line 2: the good of a carter |
| house of tier 3 and 4 | `buildings.tier[slot]` | nothing new |

The build ships the models of `apps/game/build/shippedModels.json` only, and a game fetches those of its content
(`modelFilesFor`). Line 5 adds set 2 to `tests/shipped-models.test.ts` and writes the list anew; the download of the
mission 2 models comes with it.

**4b. Panels (after line 1 has fixed the view).** Treasury and Hands pages (M2-20), the crown and the frame (M2-19), inspectors
for producer, yard, service house and hall (M2-21), the order's card, signs for the new idle reasons, the goal sign for
a strand (`goalLabel` and `createDoneReader` in `cityReadings.ts` hold a marked place), the step `housing_tier` in the
Almanac (`refbook/book.ts`), dock categories (`simBridge.ts` puts producers under Materials, hall and gardens under
Works; the order of the dock is this line's to settle), texts (M2-28: letter, notices, reasons; the names are in both
catalogues).

- **Owns:** `packages/render-babylon/src/game/`, `packages/ui/src/`, `apps/game/src/loop/`, `herald/`, `guide/`, `refbook/`, both
  text catalogues.

**View fields, fixed by line 1** (types and meaning: `packages/sim-core/src/api/town.ts`; all exported from `@rc/sim-core`).
Panels are built against these names now. What says "line 2" or "line 3" answers "nothing" until that line fills
it; the line keeps the name and may add fields at the end.

| Where | Fields | Filled |
|---|---|---|
| `view.treasury()`, null without town rules | `taxStep`, `taxPercent`, `wageStep`, `wageRings`, `paysWages`; `hall` "none", "idle", "working"; `lastMonth` (null before the first) and `ifMonthEnded`, each `tax`, `wagesDue`, `wagesPaid`, `wagesUnpaid`; `wagesUnpaid`; `cord` `housesOn`, `housesOff`, `residentsOn`, `residentsOff`; `byTier` `tier`, `houses`, `residents`, `taxThousandths`; `riseDelay` (-1 no house rises); `familiesCeiling`, `fullStoreFamilies`, `fullStoreFamiliesNextYear` | line 1 |
| `view.labour()` | `open` (whether it can be changed here); `sectors` in the steward's order: `sector`, `on`, `jobs`, `employed`, `jobsOff`, `buildings`; `workforce`, `employed`, `seasonal`, `unemployed`, `unemployedPercent`, `openJobs`, `shortagePercent`, `manyUnemployed`, `manyOpenJobs` | line 1 |
| `view.city()`, new | `moodTax`, `moodWage`, `moodUnpaid`, `moodHealer`, `moodCut` (all parts add up to `mood`); `healedResidents`, `seasonalHands`, `unemployed`, `unemployedPercent`, `openJobs`, `shortagePercent` | line 1 |
| `view.house(slot)`, new | `onCord`, `cordTicksLeft`, `taxThousandths`; `riseHold` "empty", "falling", "highest", "needs", "tax", "months"; `riseChecksNeeded` is -1 while the tax lets none rise | line 1 |
| `view.buildings.switchedOff(slot)` | "building", "sector" or null; the report is `report.switchedOff` | line 1 |
| `view.buildings.producer(slot)`, null for any other building | `recipe`, `progressPercent`, `inputs` and `output` (each `good`, `units`, `room`), `idle` "switchedOff", "noRoad", "noWorkers", "noInput", "outputFull" or null; at the end `waitsFor` (the good it lacks, else -1) and `block` (what stands in the way of the load, and the building at fault; or null) | line 2, filled |
| `view.goodsBook()` | one row a good: `good`, `made`, `used`, `stored`; at the end `elsewhere`, `burnt`, `cleared` (last closed month), `madeNow`, `usedNow` (running month) | line 2, filled |
| `view.buildings.goodPolicy(slot, good)`, null where the good is not kept | `policy` "take", "refuse", "limit", "empty"; `limit` | line 2, new |
| `view.buildings.sendBlock(slot)`, `view.buildings.incoming(slot, good)` | why a yard cannot send away what it is told to, or null; units on their way to the building | line 2, new |
| `view.mission.strands()` | `strand`, `tied`, `knots`: `knot`, `tied`, `holds`, `monthsTowardsTied`, `monthsTowardsLoose`; at the end `value`, `bound`, `atMost` (the bound is an upper one), `hold` (one plain cause, or null), `house` (id to go and see, or -1), `frayed`, `monthsLeft` | line 3, filled |
| `view.mission.order()`, null when none is open | `asked`, `sent`, `lastDay`; at the end `answered`, `taken`, `daysLeft`, `goods` (each `good`, `stored`, `ringsPerHundred`), `rings`, `next` | line 3, filled |
| `view.mission.canSendOrder(good?)`, `view.stamp(kindId)` | why nothing can be sent now, or null; the stamp of a building or road kind (`amount`, `reach`, `byDistance`), or null | line 3, new |
| `view.mission.wave()`, null when none is announced | `families`, `day`; at the end `daysLeft`, `places` (families who would find a place now) | line 3, filled |
| `view.goodsBook()`, new at the end | `sold`, `soldNow`: units sent out for the order | line 3 |
| `view.mission.councilSteps()`, `view.goals()` | `tier` of a step (-1 for others); `strand` of a goal (-1 for other goals) | 1; 3, filled |

Commands of line 1: `setTaxStep {step}`, `setWageStep {step}`, `setSectorOrder {order}` (nine sector ids),
`switchSector {sector, on}`, `switchBuilding {x, y, on}`; refused with `reject.town.*`. Events: `monthSettled {tax, wagesDue,
wagesPaid, funds}`, `storesFull {year, families}`. The annals have `tax`, `wages`, `wagesUnpaid` for every month.

Command of line 2: `setGoodPolicy {x, y, good, policy, limit}`; refused with `reject.policy.*`. `limit` counts for "limit" only.

Commands of line 3: `answerWareOrder {answer}` ("all", "half", "none"), `sendWareOrder {good, units}`; refused with
`reject.order.none`, `reject.order.notAsked`, `reject.order.nothingInStore`. Paving is `placeRoad` with `road_paved`; refused with
`reject.road.pavingNeedsRoad`, `reject.road.pavingNeedsHouses`. Events: `wareOrderAsked`, `wareOrderAnswered` (`late` when the last
day answered for the steward), `wareOrderSent`, `wareOrderClosed`, `knotChanged`, `familyWaveAnnounced`, `familyWaveCame`. The ledger
has the line `ledger.orders`. `view.spendable(kind)` already counts the loan for the first of six kinds.

**What line 5 must know**

- 5.1 is done: `settler-plan.json` of mission 2 plays to the victory. 5.2 has its figures in D_m2_streets_and_crown; `pnpm balance`
  itself still plays mission 1 only.
- The settler wins; no person has. A town needs about 10 to 12 fields for 600 people and starves at 500 with fewer: the letter or the guide
  should say so early, and say that the first watch post is lent for.
- The highest tax lets no house rise, and people in shelters pay nothing. A town that keeps it stands still for good. The
  Treasury page has `riseDelay` -1 for it; the guide should speak up after some months.
- A town can stand below -300, down to about -850, while it pays a loan back. Then no wages are paid and nothing else can be bought. Panels and the
  Herald must not call that a fault of the game, nor a town lost.
- Clay pit and kiln wait for a carter up to 22 % of their days (check 1 allows a tenth). It costs no victory. If a person
  finds pots too slow, look at the carters of the yard and the rooms of the two workshops first.
- The fixture of 5.4 must be a town of mission 2. `v11-scripted-city.rcsave` is one of mission 1, as all before it. Save version is 11.
- The golden replay of 5.5 should cross a year's turn with an order (year 2 or later); a first year sees neither order nor wave.
- The notice of the ten families comes at 300 residents, in play between day 700 and 1,000. A town that is full then gets nobody: the notice
  must say "make room" and show `places`.

**4b is built** (D_m2_panels) on these fields. What the rules do not say yet is shown from a staged view in
`pnpm shot --mission2` and in tests (`apps/game/src/stagedTown.ts`; delete it when lines 2 and 3 are done). A field that
is empty leaves its part out: no crown sign while `strands()` is empty, no order page while `order()` is null, a plain
building panel while `producer(slot)` is null.

Wanted from the rules, because a panel needs it and the view has no such field:

| Line | Wanted | Read today as | Without it |
|---|---|---|---|
| 3 | `WareOrderAnswer.taken`: units taken on, `null` while Naveth waits for the answer | optional (`OrderWish` in `townSample.ts`) | the whole order counts as taken on, and no answer is asked for |
| 3 | commands to answer (all, half, none) and to send what is ready, and their refusals | `UiBridge.answerOrder(share)`, `UiBridge.sendOrder()`, both optional; the shell does not give them yet | the page shows the order without its buttons |
| 3 | half of an odd order: the page says "rounded up" | `halfOf` in `townSample.ts` | the rule must round the same way or name the figure itself |
| 3 | which ware leaves first and how the payment is rounded: the page takes the mission's order of goods and rounds the sum down | `order()` in `townSample.ts` | the figure on the button could differ by a ring |
| 3 | `KnotAnswer.monthsHeld` for "no larder empty for so many months" | optional (`KnotWish`) | the knot says "every house has food now", without the count |
| 3 | `"strand"` in the core's `GoalKind` | named beside the core's kinds in `cityReadings.ts` | the goal is missing in the top bar; the letter has it |
| 3 | an event when a knot is tied or comes loose, an order comes or ends, and families are announced | found by looking once a day (`townCards.ts`) | none; the look is kept for loaded towns |

### Line 5. Mission 2 opens

| Task | What | From |
|---|---|---|
| 5.1 Settler plan | done with line 3: `settler-plan.json` of mission 2 plays Soku Bend to the victory | M2-27 |
| 5.2 Balance | the bands of `campaign-mechanics.md` 6.6 recorded; the pace of money, hands and people | M2-31 |
| 5.3 The way in | mission 2 offered after the victory in mission 1 (and "move on"), map and data loaded only then, the first letter and the Almanac for this mission | M2-27, M2-28 |
| 5.4 Saves | fixture of a mission 2 town, the old fixtures still load; crossed content is refused with a sentence (the sentence is there since line 1: `save.unsupported.otherMission`) | M2-30 |
| 5.5 Golden replay | one of mission 2's first years | M2-29 |

**Done when** the settler wins 20 of 20, a person can play from the letter to the victory, `pnpm check` and the browser
walks are green, and the first download has not grown by more than the interface of line 4b (name the number).

## Files that collide

| File | Lines | How to avoid it |
|---|---|---|
| `sim-core/src/kernel/state.ts`, `serialize/encode.ts`, `decode.ts`, `packages/save/src/migrations/` | 1, 2, 3 | one after another; one save version per line |
| `sim-core/src/api/view.ts` | 1, 2, 3 (4b reads) | each line adds a block of its own at the end of its section |
| `sim-core/src/api/commands.ts`, `systems/build/build.ts` | 1, 2, 3 | new commands in files of their own, one line each in the table |
| `systems/housing/housing.ts` | 1 (delay), 2 (goods), 3 (water, desirability) | 1 adds only the delay; 2 turns needs into a list by tier; 3 adds two entries |
| `systems/mission/mission.ts`, `steps.ts` | 1, 3 | 3 puts its rules into new files and one goal kind here |
| `kernel/scheduler.ts` (order of the systems) | 1, 2, 3 | 1 writes the whole order down with places kept for 2 and 3 |
| `packages/content/text/en.json`, `ru.json` | all | rule lines add only the keys the compiler or a test demands; 4b owns the wording |
| `packages/content/data/town-rules.json`, `buildings/set-2.json`, `mission.json` of m02 | checks 1 and 2 | only the line that runs the check changes a value |
| `apps/game/src/mission.ts`, `savePanel.ts` | 1, 5 | 1 brings the function, 5 the second mission |
| `render-babylon/src/game/modelTable.ts` | 4a | alone; join after the branch of the models |
| `tools/settler/src/plan.ts`, `settler.ts` | 2, 3, 5 | in that order |

## Left out on purpose (delivery B)

Wear and the mender (the kind is in the data, the mission does not allow it), sickness, presets, lenses, route traces, the other
pages of the Council, hints, sounds. The knot Tended counts the healer's reach alone until sickness exists.
