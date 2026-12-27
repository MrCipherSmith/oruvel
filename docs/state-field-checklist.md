# State field checklist (SIM-M13)

Every piece of simulation state lives in `SimState` (`packages/sim-core/src/kernel/state.ts`)
and in nothing else. A new state field is done only when all four points below are ticked
**in the same change**. Reviewers reject a change that ticks fewer.

## The four points

- [ ] **1. The store.** The field has one home in `SimState`: a grid layer, a column of an
      entity store, a city scalar, or a per-system section. It is an integer or a typed array
      of integers (SIM-M4). A free entity slot reads zero in the new column, so "nothing" must
      be encoded as zero (see `walkerPlusOne`, `ownerPlusOne`).
- [ ] **2. `serialize` / `loadSim`.** The field is written by `serialize/encode.ts` and read,
      checked and (if it holds a content index) remapped through the id tables by
      `serialize/decode.ts`.
- [ ] **3. The hash input.** The field is fed to the hash in `serialize/canonical.ts`, in the
      same canonical position as in the save document.
- [ ] **4. Migration and version.** If the shape of `SaveDoc` changed (a field, column, layer
      or section was added, removed, renamed or retyped): `SAVE_VERSION` in
      `serialize/savedoc.ts` is raised by one, and the save package gets
      `migrations/vN_to_vN+1.ts` that gives old saves a value for the field. A new golden hash
      is recorded in `tests/replays/` with the reason in the commit message (TST-M2).
      **One exception, used once (M1-14 to M1-20) and closed with version 3:** those tasks
      added parts to version 2 without raising the number, and the core completed a document
      of the older shape on load. Version 3 ended that: the completion moved into
      `migrations/v2_to_v3.ts` of the save package, `serialize/compat.ts` is gone, and the
      core reads one shape only. Do not use the exception again: every change of shape
      raises the number.

## How the code keeps points 1 to 3 together

Points 2 and 3 are driven by one canonical list per kind of field. Adding a name to the list
adds the field to the save document, to loading and to the hash at once:

| Kind of field | Declare it in | Add its name to | What then happens without further code |
|---|---|---|---|
| Stored grid layer | `GridLayers` in `grid/grid.ts` (and allocate it in `createGrid`) | `GRID_LAYER_NAMES` | saved, loaded with type and length checks, hashed |
| Derived grid layer | the same | `DERIVED_LAYER_NAMES` | not saved, not hashed; **also** give it a rebuild function called from `rebuildDerivedLayers` and a comparison in `checkDerived` (`kernel/derived.ts`) |
| Scratch grid layer | the same | `SCRATCH_LAYER_NAMES` | not saved, not hashed, not checked: no rule may read it |
| Building column | `BuildingStore` in `entities/buildings.ts` (and allocate it in `createBuildingStore`) | `BUILDING_COLUMN_NAMES` | grown with the store, zeroed when a slot is freed, saved, loaded, hashed |
| Walker column | `WalkerStore` in `entities/walkers.ts` (and allocate it in `createWalkerStore`) | `WALKER_COLUMN_NAMES` | the same |
| City scalar | `SimState` in `kernel/state.ts` | `CITY_SCALAR_NAMES` | hashed; **also** add it by hand to `city` in `encode.ts`, `decode.ts` and `SaveDoc` |
| Anything else (a per-system section, a side store) | `SimState` | no list: write it by hand in `encode.ts`, `decode.ts` and `canonical.ts`, in the same position in all three | nothing automatic |
| Per-building or per-walker table with one cell per content entry (stock per good, timer per service) | `WideTable` in `entities/tables.ts`, a field of `SimState` | no list: grow it with its store (`systems/city/entities.ts`), zero the row when the slot is freed, save it with `packWide` (non-zero cells only), hash it with `hashWide` | `Sim.debugCheck()` reports a free slot whose row is not zero |
| Per-building or per-walker list (a route, a trace) | `SlotLists` in `entities/tables.ts` | no list: the same, with `packPaths` and `hashLists` | `Sim.debugCheck()` reports a free slot that still has a list |

A layer or column that is declared but missing from its list does not compile: each list has
a compile-time check next to it, and a layer must be in exactly one of the three layer lists. A unit test (`serialize/canonical.test.ts`) changes every
listed layer, column, scalar and random-stream word in turn and requires the hash to change,
and requires the save document to list exactly the canonical names.

Further rules:

- A column or layer that holds a **content index** (a building kind, a terrain class) must be
  remapped in `decode.ts` through the matching id table, and the id table must be written in
  `encode.ts` (SAV-M2). Commands and logs name content by string id, never by index.
- A **derived** value (one that can be rebuilt from other state) is not saved as truth and is
  not hashed. It gets a "rebuild from scratch" function used on load and by a debug check
  (SIM-M14). Derived data that is not a grid layer lives in `Derived` (`kernel/derived.ts`),
  never in `SimState`. See "Stored or derived" below.
- **Stored or derived: the test.** A value is derived only if it can be computed from the
  stored state and the content alone, at any tick, without knowing what happened before. If
  its value depends on history (how many days a tile lay under water, which requests were
  asked earlier), it is stored. The debug check `Sim.debugCheck()` rebuilds every derived
  value and names each one that differs; the scenario DSL calls it after every step, so a
  system that changes state and forgets its derived data fails every scenario that reaches it.
- A system that changes what a derived value depends on updates that value **in the same
  tick, before it returns**: roads and flood water change `region` and raise the road version
  (`roadsChanged`, `refreshFlood`); placing or removing a building changes `desirability`.
- A new **command or event kind** needs a scenario test that uses it (API-M6), and a new
  command kind needs a case in `hashCommand` (`serialize/canonical.ts`) and in
  `normalizeCommand` (`api/commands.ts`), because queued commands are saved and hashed.
- A new **random stream** is appended to `RNG_STREAMS` in `kernel/rng.ts`. Streams are seeded
  by name and matched by name on load, so existing streams and old saves are not disturbed.

## Field inventory (save version 4)

Save version 1 (M0) had the rows without a mark. Rows marked **v2** came with M1-12, M1-13
and M1-15. The save package has `migrations/v1_to_v2.ts` for them; the value an old save
gets is in the last column. Rows marked **v2+** came with M1-14 and M1-16 to M1-20 without a
new version number (see point 4): a version 2 document that lacks the `stores` section has
the older shape, and `migrations/v2_to_v3.ts` completes it with the value in the last column
("older:"). Rows marked **v3** came with M1-21 (fire), M1-22 (treasury and mission) and M1-48
(developer commands); the same migration gives every version 2 save, of either shape, the
value after "v2:". Rows marked **v4** came with the Council's purse (the owner's decision
"debt with a safety net"); `migrations/v3_to_v4.ts` gives a version 3 save the value after
"v3:". The row marked **v5** came with the Council's grain (decision
`D_fire_milder_and_council_grain`); `migrations/v4_to_v5.ts` gives a version 4 save the value
after "v4:".

| Field | Home | In save | In hash | Notes |
|---|---|---|---|---|
| `seed` | city scalar | `city.seed` | yes | master seed, signed 32-bit |
| `tick` | city scalar | `city.tick` | yes | completed ticks |
| `seqInTick` | city scalar | `city.seqInTick` | yes | accepted commands so far in the current tick |
| `rng` | `Uint32Array`, 4 words per stream | `city.rng` + `idTables.rngStreams` | yes | streams: walkers, flood, events, migration, mission |
| `floodStrength` **v2** | city scalar | `city.floodStrength`, remapped by `idTables.floodStrengths` | yes | index of this year's flood strength. v1: 0, and see the note below |
| `floodNextPlusOne` **v2** | city scalar | `city.floodNextPlusOne`, remapped | yes | 0 = next year's strength not drawn yet, else index + 1 (drawn at the Reading). v1: 0 |
| `floodForecastPlusOne` **v2** | city scalar | `city.floodForecastPlusOne`, remapped | yes | 0 = no forecast yet, else forecast index + 1. Kept through the following year, so "was the forecast right" is `forecast === strength` and needs no field of its own. v1: 0 |
| `floodWeights` **v2** | `Int32Array`, one per strength | `city.floodWeights`, remapped | yes | the mission's weights of the yearly draw, copied at creation so that a load needs no mission file. v1: empty |
| `grid.width`, `grid.height` | grid | `grid.width`, `grid.height` | yes | |
| `grid.layers.terrain` | `Uint8Array` | yes, remapped by `idTables.terrain` | yes | from the map |
| `grid.layers.height` | `Uint8Array` | yes | yes | from the map |
| `grid.layers.road` | `Uint8Array` | yes, remapped by `idTables.roads` | yes | 0 or road kind + 1 |
| `grid.layers.occupant` | `Int32Array` | yes, cross-checked against buildings on load | yes | building id or -1 |
| `grid.layers.resource` **v2** | `Uint8Array` | yes | yes | from the map; depleting resources will change it (M4-06). All zero until maps carry resources (M1-08). v1: zeros |
| `grid.layers.fertility` **v2** | `Uint8Array` | yes | yes | 0..cap; raised by days under water, cut to the carry-over share when the year turns, later spent by harvest. Depends on history, so it is stored. v1: zeros |
| `buildings.alive`, `gen` | columns | yes | yes | `[0, highWater)` only |
| `buildings.kind` | column | yes, remapped by `idTables.buildings` | yes | |
| `buildings.x`, `y`, `state`, `timer`, `walkerPlusOne` | columns | yes | yes | `state` of a flood plot: 0 idle, 1 sown, 2 cut (the PRD's "sown flag"); `timer`: days until the next patrol walker; `walkerPlusOne`: the patrol walker that is out |
| `buildings.w`, `h` **v2+** | columns, `Uint8Array` | yes, checked against the kind's footprint or the plot's side limits | yes | footprint of this instance; a drawn plot has its own. older: the footprint of the kind |
| `buildings.builtDay` **v2+** | column, `Uint16Array` | yes, must not lie after today | yes | day placed, counted from the city's first. Decides the refund window, the order of staffing within a sector, and the undo rule. 65,535 days are 273 years. older: 0 |
| `buildings.staff` **v2+** | column, `Uint8Array` | yes | yes | workers given at the last daily sharing ("labour.assign"). Stored, not derived: the sharing happens once a day and the workforce changes in between. older: 0 (set again within a day) |
| `buildings.walkersOut` **v2+** | column, `Uint8Array` | yes | yes | carters or buyers out for the building. A counter of walkers: `Sim.debugCheck()` recounts it. older: 0 |
| `buildings.report` **v2+** | column, `Uint8Array` | yes | yes | code of what the building last could not do (`BUILDING_REPORTS`: no cart destination, road under water, no route, nothing in store). "No road", "no workers" and "idle" are computed, not stored. older: 0 |
| `buildings.tier`, `residents` **v2+** | columns, `Uint8Array` | yes; tier checked against the tier list | yes | of a house lot. older: 0 |
| `buildings.arriving` **v2+** | column, `Uint8Array` | yes | yes | people on their way to the lot (their room is taken). `Sim.debugCheck()` recounts it from the migrant walkers. older: 0 |
| `buildings.riseCount`, `fallCount`, `failCode` **v2+** | columns, `Uint8Array` | yes | yes | consecutive monthly checks passed for the next tier; failed for the present one; which need failed (`HOUSE_NEEDS`, 0 none). older: 0 |
| `buildings.vacantMonths` **v2+** | column, `Uint8Array` | yes | yes | of a house: months without water and food (abandonment); the PRD's vacant-months counter. older: 0 |
| `buildings.cropPlusOne` **v2+** | column, `Uint8Array` | yes, remapped by `idTables.goods` | yes | good of the crop sown on a plot + 1; 0 none. older: 0 |
| `buildings.work` **v2+** | column, `Uint16Array` | yes | yes | of a plot: worker-days done since sowing (the PRD's staffed-day count). older: 0 |
| `walkers.alive`, `gen` | columns | yes | yes | `[0, highWater)` only |
| `walkers.kind` | column | yes, remapped by `idTables.walkers` | yes | |
| `walkers.state`, `ownerPlusOne`, `fromTile`, `toTile`, `progress`, `stepsLeft` | columns | yes | yes | `state` is the task code (`WALKER_TASKS`: patrol 0, return, cart, cartBack, buy, buyBack, migrate, leave) |
| `walkers.targetPlusOne` **v2+** | column, `Int32Array` | yes | yes | id of the building a destination walker goes to + 1. older: 0 |
| `walkers.goodPlusOne`, `amount` **v2+** | columns, `Uint8Array`, `Uint16Array` | yes; the good remapped by `idTables.goods` | yes | load of a carter or buyer (units); allowance of a vendor; people of a family. older: 0 |
| `walkers.routePos`, `waiting` **v2+** | columns | yes | yes | position in the walker's route; 1 while it waits for "paths.serve". older: 0 |
| `buildings.fireRisk` **v3** | column, `Uint8Array` | yes, capped at `risk.eventAt` on load | yes | 0..`risk.eventAt`: raised once a month by the kind's `fireRisePerMonth`, set to 0 by a passing warden; the mark shows from `risk.markerAt` on (computed, not stored). v2: 0 |
| `buildings.burnDays` **v3** | column, `Uint8Array` | yes; rubble must not burn | yes | days the building still burns; 0 when it is not on fire. v2: 0 |
| `buildings.ruin` **v3** | column, `Uint8Array` | yes, checked against the three codes | yes | 0 sound, 1 rubble (keeps kind and footprint, houses and employs nobody), 2 rebuilt from rubble (its refund is a share of the rebuilding cost). v2: 0 |
| `funds` **v2+** | city scalar | `city.funds` | yes | rings; may be negative down to `economy.debtLimit`. older: 0 |
| `sandbox` **v2+** | city scalar | `city.sandbox` | yes | 1 for a city made from a mission without `startFunds`: no purse limit, no groundwater rule, labour not counted. Set at creation, never changed. older: 1 |
| `lowWaterLevel` **v2+** | city scalar | `city.lowWaterLevel` | yes | the map's low-water level, or the flood table's when the map gives none. Copied at creation so that a load needs no map file. older: the flood table's |
| `maxTierPlusOne` **v2+** | city scalar | `city.maxTierPlusOne` | yes | the mission's highest housing tier + 1; 0 no limit. older: 0 |
| `entryPlusOne`, `exitPlusOne` **v2+** | city scalars | `city.entryPlusOne`, `city.exitPlusOne` | yes | tiles where families enter and leave, + 1: the map's own points, else the first walkable tile of the map's edge; 0 only when the edge has none. older: 0 (families are then simply there) |
| `migrantsDue` **v2+** | city scalar | `city.migrantsDue` | yes | families still to come this month. older: 0 |
| `undoKind`, `undoRefund`, `undoUsed` **v2+** | city scalars | `city.*` | yes | the last placement: 0 none, 1 road, 2 buildings; what undoing pays back; 1 once a walker has used a piece that was no road before (FR-ROAD-08). older: 0 |
| `undoPieces` **v2+** | `Int32Array` | `city.undoPieces`, checked on load | yes | tiles (road) or building ids of the last placement. older: empty |
| `freshRoads` **v2+** | `Int32Array` of pairs (tile, day laid), oldest first | `city.freshRoads`, checked on load | yes | road tiles still inside the refund window; pruned daily by "roads.age". A list, not a layer: a layer cost 200 KB in a full-size save. older: empty |
| `floodPresetPlusOne` **v3** | city scalar | `city.floodPresetPlusOne`, remapped by `idTables.floodStrengths` | yes | a strength the next draw must take, + 1; 0 none. Set at creation when the city is founded after the year's flood (the mission's first flood is then next year's) and by the developer command "devSetNextFlood"; used once. v2: 0 |
| `startTick`, `startFunds` **v3** | city scalars | `city.startTick`, `city.startFunds` | yes | the tick of the mission's start date and its purse: start parameters (SIM-X4), set at creation, never changed. The ledger and the flood's first year read `startTick`. v2: 0 and 0 |
| `councilPaysWages` **v3** | city scalar | `city.councilPaysWages`, 0 or 1 | yes | 1 while the Council pays the workers' wages (the mission's start value; always 1 in a sandbox city). Read by wages when they arrive (M2-10). v2: 1 |
| `missionLimits` **v3** | city scalar | `city.missionLimits`, 0 or 1 | yes | 1 when the mission lists what may be placed. v2: 0 |
| `allowedBuildings`, `allowedRoads` **v3** | `Uint8Array`, one flag per kind | `city.*`, remapped by `idTables.buildings` and `idTables.roads`; a kind the content no longer has loses its flag | yes | the mission's lists, copied at creation so that a load needs no mission file; all ones without lists. A kind added to the content later reads 0: not allowed in a limited city. v2: zeros with `missionLimits` 0, which load as "everything allowed" |
| `goals` **v3** | `Int32Array` of triples (kind, subject, target) | `city.goals`; kind by name through `idTables.goalKinds`, a stock goal's good through `idTables.goods` | yes | the mission's goals, copied at creation; emptied by "stay and govern". Subject: good + 1 for a stock goal (0 = all food), tier for a housing goal. v2: empty |
| `goalsMet` **v3** | city scalar | `city.goalsMet`, must fit the goal count | yes | one bit per goal: whether it held at the last check. Stored so that "goalChanged" is told once per change. Progress itself is computed on request. v2: 0 |
| `missionStatus`, `wonTickPlusOne` **v3** | city scalars | `city.*`, checked against each other | yes | 0 playing, 1 won, 2 governing, 3 moved on, since v7 4 lost; the tick all goals held + 1, 0 before. v2: 0 and 0 |
| `ledgerThisYear`, `ledgerLastYear` **v3** | `Int32Array`, one sum per ledger line | `city.*`, matched by line name through `idTables.ledgerLines` | yes | rings per named line (construction, repairs, gifts, and since v4 allowance) for this calendar year and the last; swapped by "ledger.year". A line a save does not name starts at 0, so the new line needed no migration. v2: zeros |
| `yearlyAllowance`, `lowFunds` **v4** | city scalars | `city.*` | yes | the mission's purse values, copied at creation so that a load needs no mission file, never changed: rings the Council sends at each turn of the year while the mission is played; rings below which the purse is called low. Both 0 in a sandbox city. v3: 130 and 100 for a city of mission 1; else 0 and 0. The third value of version 4, `debtFails`, went with **v7**: debt ends no mission, and nothing ever read it |
| `debtLimit`, `debtSelective`, `rescueGift` **v6** | city scalars | `city.*`; `debtLimit` 0 or less; `debtSelective` 0 or 1; `rescueGift` 0 or more | yes | the terms of the purse the town was founded on, copied at creation from the mission, or from `economy.json` where the mission names none, never changed: the lowest the purse may go; 1 when only the kinds of `debtKinds` may take it below zero; rings of the one rescue gift (0 = none). v5: -2000, 0, 1500, the terms every older town played by |
| `debtKinds` **v6** | one byte per building kind | `city.debtKinds`, in the order of the saved `idTables.buildings` | yes | 1 for a kind that may be bought on debt; read only while `debtSelective` is 1. A kind added to the content later is 0. v5: all 1 |
| `councilSteps` **v6** | `Int32Array`, four numbers a step: kind, subject, target, rings | `city.councilSteps` with the id table `stepKinds`; the good of a "stock" step is stored plus one and mapped by the goods table | yes | the steps the Council pays for in this mission, copied at creation, never changed (`systems/mission/steps.ts`). v5: empty |
| `councilStepsPaid` **v6** | city scalar, a bit per step | `city.councilStepsPaid` | yes | bit i is 1 once step i was paid; no bit is ever cleared, so a step is paid once. v5: 0 |
| `fireFreeDays` **v6** | city scalar | `city.fireFreeDays` | yes | days in a row on which somebody lived here and no fire started; counted on the first tick of a day, 0 when a fire starts or nobody lives here. History, so stored. v5: 0 |
| `townStood` **v7** | city scalar | `city.townStood`, 0 or 1 | yes | 1 once a month ended with `trouble.stoodAt` residents: only then can the town be lost (`systems/mission/trouble.ts`). v6: 0 |
| `lowHealthMonths` **v13** | city scalar | `city.lowHealthMonths`, 0 or more | yes | months in a row that ended with the health of the town below `health.sickBelow`; sickness may begin once `noticeMonths` of them have passed. v12: 0 |
| `discontentMonths` **v13** | city scalar | `city.discontentMonths`, 0 or more | yes | months in a row that began with a mood below `discontent.belowMood`; families leave from the `noticeMonths`-th on. v12: 0 |
| `famineMonths`, `thirstMonths`, `fewMonths` **v7** | city scalars | `city.*`, 0 or more | yes | months in a row in which too few had food, had water, or lived in the town. v6: 0, whatever state the town is in, so that no save is lost in the moment it is opened |
| `annals` **v7** | `Int32Array`, one row per closed month, oldest first | `city.annals`, a whole number of rows, columns matched by name through `idTables.annalFields` | yes | the town's months in numbers, for the story of a lost town (`systems/mission/annals.ts`); 35 numbers a month (29 before v13). A column a save does not name is 0. v6: empty, the rows begin with the month in which the save is opened |
| `annalNow` **v7** | `Int32Array`, one row | `city.annalNow`, by `idTables.annalFields` | yes | the counters of the running month: who came, who left and why, fires, harvest. v6: zeros |
| `councilQuestions` **v8** | `Int32Array`, 13 numbers a question | `city.councilQuestions` with the id table `questionKinds`; the good of a "stock" question is stored plus one and mapped by the goods table | yes | the questions this mission may put, copied at creation, never changed (`systems/mission/question.ts`). v7: the five rows of mission 1 for a town of mission 1 that is held to a purse, else empty |
| `questionsAsked` **v8** | `Int32Array`, one count a question | `city.questionsAsked` | yes | how often each was put: the least asked come first. v7: 0 |
| `questionFromYear`, `questionAskDays`, `questionAnswerDays` **v8** | city scalars | `city.*`, 0 or more | yes | the terms of asking, copied at creation from the mission, never changed: the first year with a question, days of a year in which it may be put, days to answer. v7: 2, 24, 24 for a town of mission 1, else 0 |
| `questionYear` **v8** | city scalar | `city.questionYear` | yes | the last year in which one was put, so that no year has two. v7: 0 |
| `questionStage`, `questionRowPlusOne`, `questionTarget`, `questionSinceDay`, `questionAnswerBy`, `questionLastDay`, `questionBroken` **v8** | city scalars | `city.*`; stage 0 to 2, broken 0 or 1 | yes | the open question: 0 none, 1 asked, 2 taken on; its row; what was fixed on the day of asking; its days; whether a fire has ended one about days without fire. All 0 while none is open. v7: 0 |
| `questionsMet`, `questionsMissed`, `questionsDeclined` **v8** | city scalars | `city.*`, 0 or more | yes | how the questions so far ended. v7: 0 |
| `townRules` **v9** | city scalar | `city.townRules`, 0 or 1 | yes | 1 for a town founded on content with town rules (data set 2). Compared first of all on load: a town opened with the other data set is refused (`load.otherContent`) before anything is matched by id. v8: 0 |
| `taxStep`, `wageStep` **v9** | city scalars | `city.*`, an index into the steps of economy.json | yes | the steward's choice. v8: 2, 2 (the defaults) |
| `maxFamilies` **v9** | city scalar | `city.maxFamilies`, 0 or more | yes | the mission's own ceiling of families a month; 0 the housing table's. v8: 0 |
| `fullStoreYear` **v9** | city scalar | `city.fullStoreYear`, 0 or more | yes | the year (from 1) whose months bring more families because the stores were full at the Reading before; 0 none. v8: 0 |
| `sectorOrder` **v9** | `Uint8Array`, one sector a place | `city.sectorOrder`, mapped by the id table `sectors`; each sector once | yes | who is given hands first. v8: the order of the data |
| `sectorsOff` **v9** | `Uint8Array`, one flag a sector | `city.sectorsOff`, mapped by the same table | yes | 1 while the whole sector is switched off. v8: zeros |
| `buildings.off` **v9** | column, `Uint8Array` | yes, 0 or 1 | yes | 1 while the building itself is switched off; kept beside its sector's switch. v8: 0 |
| `buildings.turnPlusOne` **v12** | column, `Uint8Array` | yes, 0 to 4 | yes | the heading the player gave the building: 0 none chosen (it looks at its road), else quarter turns clockwise from the south + 1. With 2 and 4 the footprint `w`, `h` of a building of fixed size is its kind's with the sides swapped; the load checks it. Kept by a house as it grows and by rubble until it is rebuilt or cleared (D_turn_buildings). v11: 0 |
| `buildings.wear` **v13** | column, `Uint8Array` | yes, 0 to `risk.eventAt` | yes | how worn the walls are; a mender's pass sets it to 0 (`systems/risk/wear.ts`). Rubble with the full value fell in from wear, rubble with less was burnt (`systems/risk/rubble.ts`). 0 where nothing wears. v12: 0 |
| `buildings.sickDays` **v13** | column, `Uint8Array` | yes, 0 to `health.sickDays` | yes | day changes for which the people of a house are still ill; 0 they are well (`systems/risk/health.ts`). v12: 0 |
| `buildings.packAnimal` **v14** | column, `Uint8Array` | yes, 0 or 1; only a kind with `storage.packAnimalHands` may hold 1 | yes | 1 while a pack donkey lives in the yard of the store. It stays through fire, rubble and rebuilding, and goes with a demolition. v13: 0 |
| `visitors.callers[].terms`, `.months`, `.buys`, `.wares` **v14**, a list since **v16** | `Int32Array` (8 numbers), `Uint8Array`, `Int32Array` (good, price), `Int32Array` (kind, price, residents, mood, days; since **v15** also good plus one, load, gift) | `systems.visitors.*`; goods by the id table `goods`, the walker kind in `terms` by `walkers`, the kinds of ware by the section's own `wareKinds` | yes | what the mission said of its caravan, copied at creation or, for a later caller, by the command `admitVisitors`; never changed but by the command `letVisitorsBuy`, which gives the town's own caravan the goods, the prices and the purse (`terms[5]`, `terms[6]`, `purseNext`) of the mission's data and is refused while they are equal (D_naveth_buys_wares, D_fair_caravan_prices, no new version: the shape is the same); all empty in a town nobody visits. v13: the terms of mission 1 as they were released with version 14 for a town of that mission that is held to a purse, written out in the migration; else empty. v14: the terms of mission 2 as they were released with version 15 for a town of that mission that is held to a purse; every other town keeps its own, the three new numbers 0. v15: the one caravan of the town becomes the first of the list; a town nobody visits has an empty list |
| `visitors.stage`, `.sinceDay`, `.walkerPlusOne`, `.storePlusOne`, `.lastDay`, `.purse`, `.paid` **v14**; `callers[].purseNext` **v14**, one for each caller since **v16** | numbers of the same section | `systems.visitors.numbers`; stage 0 to 4, ids checked on load | yes | the visit: 0 none, 1 due, 2 on the way in, 3 standing, 4 on the way out; the day it fell due; the drover and the store they go to; their last day; rings they hold, rings they bring next, rings paid out in this visit. v13: nobody, and 150 rings for the first visit |
| `visitors.treated`, `.treatMood`, `.treatUntil` **v14** | numbers of the same section | `systems.visitors.numbers` | yes | residents who had a treat, the mood it gives when all had one, and the tick on which it is over. v13: 0 |
| `visitors.loadLeft`, and `callers[].giftGiven` **v15**, one for each caller since **v16** | numbers of the same section | `systems.visitors.numbers`; 0 or more, 0 or 1 | yes | units a caravan with goods still has to sell in this visit; 1 once the gift of its first load was handed over. v14: 0 |
| `visitors.turn` **v16**, `.waiting` **v17** (one number `nextPlusOne` in v16) | numbers of the same section | `systems.visitors.numbers`; `turn` below the number of callers or 0; `systems.visitors.waiting`, an `Int32Array` of callers, none twice | yes, only in a town with two callers or more, so that every other town keeps its hash; one that waits gives the hash version 16 gave | whose visit the stage above is, or was last; and the callers who wait until that visit is over, in the order in which they fell due. v15: 0 and nobody. v16: the one who waited |
| `guests.calendar`, `guests.peoples[]` (`caller`, `visits`, `choices`) **v17** | `Int32Array` (month, first year from and to, years between visits from and to), a list; `choices` `Int32Array`, two rows of gift, amount, days, reach, good plus one, units | `systems.guests.*`; gifts by the section's own table `gifts`, goods by the id table `goods`; each people is one entry of `visitors.callers` that has no month and no goods, and its walker kind is there | yes, only in a town with guests, so that every other town keeps its hash | what the mission said of its guests, copied at creation and never changed, and how often each has been here. v16: the terms of mission 2 as they were released with version 17 for a town of that mission that is held to a purse, written out in the migration; else empty |
| `guests.trees[]` (`building`, `amount`, `reach`) **v17** | a list | `systems.guests.trees`; the building by its id | the same | the saplings, each beside a building; its stamp is part of the derived layer `desirability`. v16: none |
| `guests.year`, `.lastPlusOne`, `.answered`, `.giftPlusOne`, `.giftAmount`, `.giftUntil` **v17** | numbers of the same section | `systems.guests.numbers` | the same | the year from which the next of them fall due (0: not drawn yet), who was here last, what was chosen in this visit, and the one gift that lasts with its amount and the tick it ends. v16: all 0; the core draws the year on the first day of their next month from the town's seed, as in a new town. There is no kept random stream: each draw comes from a stream seeded from the seed and the number of visits |
| `keepers[]` (`keeper`) **v18** | a list, one row for each Keeper who has arrived | `systems.keepers.rows[].id`, the Keeper's id in data/keepers.json | yes, only in a town with Keepers, so that every other town keeps its hash | who has arrived, copied from the mission at creation. v17: an empty list; no mission released with version 17 had Keepers |
| `keepers[].bond`, `.served`, `.all`, `.servedLast`, `.allLast` **v18** | numbers of the same row | `systems.keepers.rows[].numbers`, an `Int32Array`, **by the names** in `systems.keepers.names`: one that is missing reads as 0, one this build does not know is refused unless it is 0. A later number of the Keepers therefore needs no new save version, as long as 0 is the value of a town that never heard of it | the same | cords tied, 0 to 5; residents the shrine-keepers had reached and all residents, added up over the Keeper's months that ended this year, and the same of the Keeper's last whole time (`systems/keepers/tended.ts`). v17: no rows |
| `families.on`, `.sinceYear`, `.newcomers`, `.bornEver`, `.born`, `.grown`, `.settled`, `.gone`, `.farewells`, `.bornLast`, `.grownLast`, `.settledLast`, `.goneLast`, `.farewellsLast`, `.firstYear`, `.firstName`, `.firstStage` **v19** | numbers of the section (`systems/families/family-state.ts`, D_families_and_ages) | `systems.families.numbers`, an `Int32Array`, **by the names** in `systems.families.names`: one that is missing reads as 0, one this build does not know is refused unless it is 0, so a later number needs no new save version as long as 0 is right for an old town | yes, only in a town that raises its own, so that every other town keeps its hash | 1 once the town raises its own and the calendar year it began; whose ages the next family from outside brings; children born ever; what this year and the last one counted. `first…` (D_families_street): the year of birth of the child with a name, the number of the name and what has been told of it; they joined later without a new save version, read as 0 in an older v19 save (nobody has a name yet), and are hashed only when they are not 0. v18: 0, the rule is off |
| `families.ages` **v19** | `WideTable`, one row for each building slot, one cell for each of 48 years of life | `systems.families.ages`, non-zero cells | the same | people of a house by year of life. The sum of a row is `residents` of that slot (checked on load and by `Sim.debugCheck`). v18: empty |
| `families.seekers` **v19** | `WideTable`, one cell for each building slot | `systems.families.seekers`, non-zero cells | the same | grown people of a house who look for a home since the last turn of the year; never more than its residents. v18: empty |
| `families.chance` **v19** | four words of a random stream of its own | `systems.families.chance`, a `Uint32Array` of 4 | the same | births and farewells draw from it. It is not one of `RNG_STREAMS`, because those are hashed in every town and a longer list would change the hash of all of them. Set from the seed when the rule begins. v18: zeros |
| `valley.sharePercent`, `.sharesPaid`, `.fromYear`, `.askDays`, `.answerDays`, `.noticeMonth`, `.yearAsked`, `.toldPlusOne`, `.stage`, `.rowPlusOne`, `.sent`, `.sinceDay`, `.answerBy`, `.lastDay`, `.kept`, `.broken`, `.declined`, `.toldYear` **v21** | numbers of the section (`systems/mission/valley-state.ts`, D_valley_share_and_requests) | `systems.valley.numbers`, an `Int32Array`, **by the names** in `systems.valley.names`: one that is missing reads as 0, one this build does not know is refused unless it is 0 | yes, only in a town that has a share or requests, so that every other town keeps its hash | the share, the open request and the Kept Word. The terms are the mission's, copied when the town is founded. v19: all 0 |
| `valley.rows` **v21** | one row for each request of the mission: who asks, the good, `units`, `months`, `rings`, `residents`, `turnYear`, `asked`, `turnRouteDays` | `systems.valley.rows`: the good by its id, the numbers by the names in `rowNames` | the same | copied from the mission, so that a change of the data leaves a running town alone; `asked` counts how often each was put. v19: none |
| `trade.routes` **v21** | one row for each partner: id, kind, months, terms, whether it is open and since when, the visit under way: the day it fell due, the walker that comes with it, whether it has arrived and until when, whether the next waits behind it (D_seen_routes); visits so far, the day of the last trade; for each good its price, quota and the units of this year and the last (`systems/trade/trade-state.ts`, D_trade_routes) | `systems.trade.routes`, numbers by the names in `names` and `goodNames`, goods by id | yes, only in a town with routes | the terms are copied from the mission. v19: none |
| `trade.routes[].sells[].rings`, `.ringsLast` and the same of `buys` **v21** | numbers of a good's row | `systems.trade.routes`, by the names in `goodNames` | the same | the rings that changed hands this year and in the last: with a price that changes they are no longer the units times the price. Before: 0 |
| `trade.changes` **v21** | one row for each change of a price: partner, side, good, `year`, `month`, `price`, `noticeMonths`, `told`, `done` | `systems.trade.changes`, partner and good by id, numbers by the names in `changeNames` | the same | copied from the mission, so that a change of the data leaves a running town alone (`D_prices_that_change`). Before: none |
| `keepersComing[]` (`keeper`, `day`) **v21** | a list, one row for each Keeper who comes on a later day | `systems.keepers.coming`, only where somebody is awaited; the Keeper by the id in data/keepers | only when it is not empty | copied from the mission; a row leaves it on the day the Keeper arrives and becomes one of `keepers[]` (`D_dovar_and_great_feasts`). Without it: nobody is awaited |
| `keepers[].feastGreat`, `.greatDay`, joined **v21** | numbers of the same row as `bond` | the same, by the same names | only when they are not 0 | 1 while the feast ordered is a great one; the day of the last great feast plus one, for its longer mood |
| `trade.closures`, `trade.policy`, `trade.units` **v21** | the closed months and whether they were foretold; for each good the rule and its units | `systems.trade.closures`; `systems.trade.policies`, only goods with a rule, by id | the same | v19: none |
| `keepers[].shrineDay`, `.asked`, `.amount`, `.gatherOff`, `.feasted`, `.answers`, joined **v18** without a new version | numbers of the same row | the same, by the same names | the same | the day of the first shrine plus one, noted when the month turns; days of answer held; units of the offering, 0 until the notice fixes them; 1 while the gathering is switched off; 1 after a feast (set since `D_keepers_feast`); the last answers as three bits. A save without them reads 0: no shrine day noted (it is read from the shrines that stand), never asked, not fixed, gathering on |
| `keepers[].feastStage`, `.feastDay`, `.feastWalker`, `.feastPlace`, `.heldDay`, `.heldBefore`, `.feastRings`, `.feastRingsLast`, joined **v20** without a new version | numbers of the same row | the same, by the same names | only when they are not 0, so that a town that never held a feast keeps its hash | the feast of this Keeper (`systems/keepers/feast.ts`, D_keepers_feast): its stage, the day on which that ends, the procession and its place, each plus one; the days of the last two feasts, plus one, for the mood and the knot *Feast Days*; the rings paid this year and in the last. A save without them reads 0: no feast, ever |
| `bookNow`, `bookLast` **v10** | `Int32Array`, one number per good for each of `BOOK_FIELDS` | `city.*`; fields by the id table `bookFields`, goods by `goods` | yes | units of each good made, used, burnt, cleared, sold and (since **v15**) brought by a caravan, in the running month and in the one closed last (`systems/goods/book.ts`). All 0 in a town without town rules. v9: zeros |
| `policy` **v10** | `WideTable<Uint16Array>`, one row per building, one cell per good | `stores.policy` (non-zero cells), goods remapped by `idTables.goods` | yes | what the steward told a store or a court to do with a good: 0 take, else refuse, empty, or a limit (`systems/goods/policy.ts`). v9: empty |
| `rescueGiftSent` **v4** | city scalar | `city.rescueGiftSent`, 0 or 1 | yes | 1 once "council.purse" has sent the mission's one rescue gift (FR-ECON-06). History, so stored. v3: 0 (no earlier build sent one; a city already below zero gets it in its first tick) |
| `councilGrainDue` **v5** | city scalar | `city.councilGrainDue`, 0 to 65,535 | yes | units of grain the Council still owes the town's first store: the mission's `treasury.councilGrain` at creation (0 in a sandbox city), set to 0 by "council.grain" on the day it delivers. The one field of the rule: that the grain came is "nothing is owed", so it cannot come twice. v4: 0 (a town founded before the promise is owed nothing) |
| `devCommandsUsed` **v3** | city scalar | `city.devCommandsUsed`, 0 or 1 | yes | 1 once any developer command was accepted; no command sets it back (FR-SAVE-16). The shell copies it into the envelope's stamp. v2: 0 |
| `ledgerLines`, `goalKinds` **v3** | strings | `idTables.ledgerLines`, `idTables.goalKinds` | no | names of the ledger lines and goal kinds by the numbers used in the save. v2: empty (nothing to remap) |
| `stock` **v2+** | `WideTable<Uint16Array>`, one row per building, one cell per good | `stores.stock` (non-zero cells), goods remapped by `idTables.goods` | yes | goods in a store, a stall or on a plot (units); the larder of a house in resident-months. older: empty |
| `serviceUntil` **v2+** | `WideTable<Int32Array>`, one row per building, one cell per service | `stores.serviceUntil`, remapped by `idTables.services` | yes | per house and service: the tick its cover ends + 1; 0 none. Only lived-in houses hold timers. older: empty |
| `routes` **v2+** | `SlotLists`, one list per walker | `stores.routes` (start tile and 2-bit steps), tiles checked on load | yes | the tiles a destination or returning walker still walks. Stored because a route found earlier is kept when roads change behind the walker. older: empty |
| `traces` **v2+** | `SlotLists`, one list per building | `stores.traces` | yes | the tiles of the last `walkers.traceCount` patrols, each patrol begun by -1 (FR-WALK-08). Also the walker's memory for the recent-tile bias (its last `walkers.recentMemory` tiles), so it is state, not a display aid. older: empty |
| `resourceIds` **v2+** | strings | `idTables.resources` | no | names of the map's resource classes, by the numbers in `grid.layers.resource`. older: empty |
| `queue` (commands not yet applied) | array of commands | `pendingCommands` | yes | tickets are not state |
| `pathQueue` **v2** (`count`; columns `walker`, `from`, `to`, `mode`, `tick`) | side store | `pathQueue`, trimmed to `count` | yes | route requests not yet served, in service order. Stored because which requests wait decides which walker gets its route in which tick. v1: `count` 0, empty columns |
| `buildings.highWater`, `walkers.highWater` | store | `slots` | yes | |
| `mapId`, `missionId` | strings | yes | no | labels; they do not influence any tick |
| `contentVersion` | string | yes | no | `ContentDb.dataVersion` of the build that wrote the save; informative |
| `log` (accepted commands) | array | no | no | restarts empty after a load; the shell keeps what it needs for a bug bundle |
| `capacity`, `count`, `firstFree` of each store | store | no | no | allocation detail and derived counters |

Note on loading a save without flood state (version 1 after migration, or any save written
with content that had no flood table): `decode.ts` sees an empty `idTables.floodStrengths`
and gives the city the start values of the current content (base weights, a first strength
drawn from the saved `flood` stream).

## Derived data (not saved, not hashed, rebuilt on load, checked by `Sim.debugCheck()`)

| Value | Home | Rebuilt from | Updated when |
|---|---|---|---|
| `grid.layers.flood` | derived layer | `tick`, `floodStrength`, `height`, `terrain`, the flood table | every tick, by "flood.level" (last system, for the next tick); when the year turns |
| `grid.layers.desirability` | derived layer | buildings and their kinds' stamps | a building is placed or removed |
| `grid.layers.region` | derived layer | `terrain`, `road`, `flood` | a road is laid or removed; a tile goes under water or dries |
| road junction graph | `Derived.roads` | `road`, `flood` | lazily, when the road version differs from the graph's |
| road version | `Derived.roads.roadVersion` | nothing: a counter that only says "rebuild" | a road changes; a road tile goes under water or dries |
| route cache, nearest-taker fields | `Derived.roads`, `Derived.takers` | the graph | emptied with the graph; a load starts with them empty, and results do not depend on them |
| `count`, `firstFree` of each store | store | `alive` columns (`recountSlots`) | add and remove |
| `grid.layers.overlayScratch` | scratch layer | nothing | filled on request for the active overlay; not checked |
| census (residents, capacity, vacancy, workforce, jobs, employed, seasonal hands, residents in a healer's care), mood and its parts | none: computed on request (`systems/city/census.ts`) | houses, tiers, `staff`, larders | never stored; `view.city()` and the systems compute it when they need it |
| road access of a building, its access tile, efficiency, "no road" / "no workers" / "idle" | none: computed on request (`systems/city/rules.ts`) | `road`, `flood`, footprint, `staff` | never stored |
| water level of a house, groundwater of a tile | none: computed on request | wells and their kinds; terrain | never stored |
| expected yield of a plot and its three factors | none: computed on request (`systems/farm/farm.ts`) | fertility of its tiles, `work`, `staff`, the flood reach | never stored |
| nearest-taker fields, land routes | `Derived.takers`, `Derived.land` | roads, buildings, terrain | emptied when the road version or the building set changes |

The route cache is a pure speed-up: the budget of "paths.serve" is charged per request, the
same whether the answer came from the cache or from a search, so a city that was loaded
(empty cache) serves the same requests in the same ticks as one that was not.

## PRD state rows ticked so far

| Row | Field | Store | Save and load | Hash | Version and migration |
|---|---|---|---|---|---|
| SF-03 | the year's flood strength | [x] `floodStrength` | [x] | [x] | [x] version 2. [x] `migrations/v1_to_v2.ts` in the save package |
| SF-03 | forecast, and whether it was right | [x] `floodForecastPlusOne` (right = equals the strength) | [x] | [x] | [x] the same |
| SF-03 | tile fertility | [x] `grid.layers.fertility` | [x] | [x] | [x] the same |
| SF-03 | plot: rectangle, sown flag, staffed-day count | [x] `buildings.w`, `h`; `state`; `work` | [x] | [x] | [x] version 2; the older shape is completed by `migrations/v2_to_v3.ts` |
| SF-03 | plot: crop choice | [x] `buildings.cropPlusOne` (always the first crop of the kind until the crop picker exists) | [x] | [x] | [x] the same |
| SF-03 | waterlogged flag, grove age | open: M4-04, M4-05 | | | |
| SF-01 | per house: tier, residents, larder per good, rise counter, fall counter, failing-need code | [x] `buildings.tier`, `residents`, `riseCount`, `fallCount`, `failCode`; `stock` row | [x] | [x] | [x] the same |
| SF-01 | per lot: vacant-months counter | [x] `buildings.vacantMonths` | [x] | [x] | [x] the same |
| SF-01 | last placement record for undo | [x] `undoKind`, `undoRefund`, `undoUsed`, `undoPieces`; refund days: `buildings.builtDay`, `freshRoads` | [x] | [x] | [x] the same |
| SF-02 | walker columns: kind, position, path cursor, load, home building, step count | [x] the walker columns; `routes` | [x] | [x] | [x] the same |
| SF-02 | recent-tile memory; patrol route traces | [x] `traces` (one store for both) | [x] | [x] | [x] the same |
| SF-02 | per house service timers | [x] `serviceUntil` | [x] | [x] | [x] the same |
| SF-02 | reckoner-visit month per house | [x] no field of its own: the house pays while the service `reckoning` of its `serviceUntil` row runs (D_m2_purse) | [x] | [x] | [x] the same |
| SF-04 | staffed count per building | [x] `buildings.staff` | [x] | [x] | [x] the same |
| SF-04 | sector order, wage step, on/off switches | [x] `sectorOrder`, `wageStep`, `sectorsOff`, `buildings.off` | [x] sectors remapped by `idTables.sectors` | [x] | [x] version 9. [x] `migrations/v8_to_v9.ts` in the save package |
| SF-05 | per storage: stock per good; carter loads and destinations; idle-reason code | [x] `stock`; `walkers.goodPlusOne`, `amount`, `targetPlusOne`; `buildings.report` | [x] | [x] | [x] the same |
| SF-05 | buffers, cycle progress, policy per good | [x] the buffers are the building's `stock` row; the cycle is `buildings.work` (worker-days) and `buildings.state` (recipe); `policy` | [x] | [x] | [x] version 10 for `policy`, with `bookNow` and `bookLast`. [x] `migrations/v9_to_v10.ts` in the save package |
| SF-10 | funds | [x] `funds` | [x] | [x] | [x] the same |
| SF-10 | yearly ledger lines (this year and last) | [x] `ledgerThisYear`, `ledgerLastYear` | [x] | [x] | [x] version 3. [x] `migrations/v2_to_v3.ts` in the save package |
| SF-10 | the Council's purse: yearly allowance, low-funds line, rescue gift sent | [x] `yearlyAllowance`, `lowFunds`, `rescueGiftSent` | [x] | [x] | [x] version 4. [x] `migrations/v3_to_v4.ts` in the save package |
| SF-10 | the Council's grain for the first store: units still owed | [x] `councilGrainDue` | [x] | [x] | [x] version 5. [x] `migrations/v4_to_v5.ts` in the save package |
| SF-10 | tax step (no debt-year counter: D_town_lost) | [x] `taxStep` | [x] | [x] | [x] version 9, the same |
| SF-10 | a town that pays its own way: that it is one, its ceiling of families, the year a full store brings more; tax, wages and unpaid wages of each month | [x] `townRules`, `maxFamilies`, `fullStoreYear`; the last three fields of `annals` and `annalNow`; two more ledger lines | [x] | [x] | [x] version 9, the same |
| SF-09 | goal progress; victory and the continuation chosen | [x] `goals`, `goalsMet` (progress is computed); `missionStatus`, `wonTickPlusOne` | [x] | [x] | [x] the same |
| SF-09 | start parameters (SIM-X4): start date, purse, who pays wages, allowed kinds | [x] `startTick`, `startFunds`, `councilPaysWages`, `missionLimits`, `allowedBuildings`, `allowedRoads`; with `seed`, `mapId`, `missionId`, `sandbox` they are `view.start` | [x] | [x] | [x] the same |
| SF-10 | the Council pays for deeds: the terms of the purse, the steps and which are paid, days without a fire | [x] `debtLimit`, `debtSelective`, `debtKinds`, `rescueGift`, `councilSteps`, `councilStepsPaid`, `fireFreeDays` | [x] | [x] | [x] version 6. [x] `migrations/v5_to_v6.ts` in the save package |
| SF-09 | a town in trouble and lost: whether it stood, months of famine, of thirst and with few residents; its annals | [x] `townStood`, `famineMonths`, `thirstMonths`, `fewMonths`, `annals`, `annalNow`; `missionStatus` 4 is lost | [x] | [x] | [x] version 7. [x] `migrations/v6_to_v7.ts` in the save package |
| SF-09 | the Council's question of the year: the table and the terms, how often each was asked, the open one, how the others ended | [x] `councilQuestions`, `questionsAsked`, `questionFromYear` to `questionsDeclined` | [x] | [x] | [x] version 8. [x] `migrations/v7_to_v8.ts` in the save package |
| SF-09 | the crown: which knots the mission has, which are tied, months towards tied or loose | [x] `knotsOn`, `knotsTied`, `knotMonths` | [x] knots remapped by id | [x] | [x] version 11. [x] `migrations/v10_to_v11.ts` in the save package |
| SF-09 | Naveth's order: its terms and goods, the size of the next, the stage, what was asked, taken and sent, its last day and worth | [x] `orderTerms`, `orderGoods`, the scalars `order…` | [x] goods remapped by id | [x] | [x] version 11, the same |
| SF-09 | families who come together: the terms, the stage, the day | [x] the scalars `wave…` | [x] | [x] | [x] version 11, the same |
| SF-06 | routes, quotas used, rules of the goods, the visit in the town | [x] `systems.trade` | [x] | [x] | [x] version 21. [x] `migrations/v20_to_v21.ts` in the save package. The walker of a visit is a walker as any other; its id stands in the row of the route |
| SF-09 | requests with their answer and last day, kept and broken promises | [x] `systems.valley` | [x] | [x] | [x] version 21. [x] `migrations/v20_to_v21.ts` in the save package |
| SF-09 | event cursor and timers, difficulty preset, overtime flag (the rescue-gift-used flag is `rescueGiftSent`, row above) | open: M2-14, M3-09, M3-18, M3-19, M4-09 | | | |
| SF-11 | per building: fire risk; burning; rubble | [x] `buildings.fireRisk`, `burnDays`, `ruin` | [x] | [x] | [x] the same |
| SF-11 | wear, health, sickness, discontent, yearly counts | [x] `buildings.wear`, `buildings.sickDays`, `lowHealthMonths`, `discontentMonths`; six more fields of `annals` and `annalNow`. The score of the health is computed (`systems/risk/health.ts`), the counts of a year are summed from the annals (`api/care.ts`) | [x] | [x] | [x] version 13. [x] `migrations/v12_to_v13.ts` in the save package |
| SF-13 | the fact that developer commands were used | [x] `devCommandsUsed` (in the state; the envelope's stamp carries the same mark) | [x] | [x] | [x] the same |
