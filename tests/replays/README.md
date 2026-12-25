# Golden replays (TST-M2)

A golden replay is a recorded command log plus the state hashes it must reproduce. It is
short (a few thousand ticks) and runs with every test run. `pnpm replay` runs only this
folder.

| File | Recorded from | Length |
|---|---|---|
| `m0-first-streets.replay.json` | `tests/scenarios/first-streets.ts` | 2,400 ticks, 22 commands, 7 checkpoints |

## Hash history

Every deliberate regeneration is noted here: old hash, new hash, reason.

| Date | File | Final hash, old to new | Tick 0, old to new | Reason |
|---|---|---|---|---|
| 23 December 2026 | `m0-first-streets.replay.json` | `0x191daddb` to `0xc728c37e` | `0xd83acd62` to `0x1529f363` | M1-12, M1-13, M1-15: save version 2. Two changes, both intended. (1) More state is hashed: the stored layers `resource` and `fertility`, the flood scalars (`floodStrength`, `floodNextPlusOne`, `floodForecastPlusOne`), the weights of the flood draw, and the path request queue. These alone give `0x4e27445b`. (2) The flood runs: the strength of the first year is drawn from the `flood` random stream when the city is created, the river rises over the low floodplain of this map from day 6, and fertility builds up there. With the shipped flood table that gives `0xc728c37e`. The 22 commands are the same as before, and none is rejected. |
| 23 December 2026 | `m0-first-streets.replay.json` | `0xc728c37e` to `0x023cb894` | `0x1529f363` to `0x98b46414` | M1-14, M1-16 to M1-20: the city has people, goods and walkers with tasks. Two changes, both intended. (1) More state is hashed, which alone changes tick 0: fifteen building columns (footprint, day placed, staff, tier, residents and the housing counters, plot work), five walker columns (target, load, route position), ten city scalars (funds, the sandbox mark, low-water level, tier limit, entry and exit, families due, the undo record), the lists `undoPieces` and `freshRoads`, and the side stores `stock`, `serviceUntil`, `routes` and `traces`. (2) The rules run: families walk in from the map's edge to the house lots from the first day (this map names no entry point, so they start at its north-west corner; 14 residents at the end), their monthly checks count, wardens choose branches with the recent-tile bias and go home by a route from the path queue (the temporary patrol system of M0 is gone), every patrol leaves a trace, and the granary and the watch posts are staffed. The 22 commands are the same as before and none is rejected: the script's house lots all lie within 2 tiles of a road, which the new road-access rule asks for. The header's `contentVersion` went from `6fb67d5f` to `7e8be382` (new tunables in the walker, building, housing, economy and calendar data, and the first mission's map reference). The save version stays 2 (see `packages/sim-core/src/serialize/savedoc.ts`). |
| 23 December 2026 | `m0-first-streets.replay.json` | `0x023cb894` to `0x3a2b6062` | `0x98b46414` to `0x3afcca79` | M1-21, M1-22, M1-48: fire, treasury and mission, developer commands; save version 3. Two changes, both intended. (1) More state is hashed, which alone changes tick 0: three building columns (`fireRisk`, `burnDays`, `ruin`), nine city scalars (`floodPresetPlusOne`, `startTick`, `startFunds`, `councilPaysWages`, `missionLimits`, `missionStatus`, `wonTickPlusOne`, `goalsMet`, `devCommandsUsed`) and the lists `ledgerThisYear`, `ledgerLastYear`, `allowedBuildings`, `allowedRoads` and `goals`. (2) The rules run: every building of a kind that can burn gathers fire risk on its monthly check and a passing warden sets it back to 0, and what the city spends is booked on the ledger's construction line. No house reaches the cap in 2,400 ticks, so nothing burns and the `events` stream is not drawn from. The 22 commands are the same as before and none is rejected: every building of the script stands on level ground and its roads cross no step of more than one level, which the placement rules now ask for (`reject.building.uneven`, `reject.road.tooSteep`). The header's `contentVersion` went from `7e8be382` to `cf96238c` (new tunables `risk.fire.wardenService` and `maxStep` of each road kind). |
| 23 December 2026 | `m0-first-streets.replay.json` | `0x3a2b6062` to `0x5826156e` | `0x3afcca79` to `0xb30e5e39` | Harvest, mood and treasury fixes after the owner's first session; save version 4. One change to the hashes, intended: more state is hashed, four city scalars of the Council's purse (`yearlyAllowance`, `lowFunds`, `debtFails`, `rescueGiftSent`), which alone changes tick 0. The rules that changed left this replay as it was: before the four scalars were added, the new harvest rule (stores get a working crew while a crop waits; a crop left on a plot is carted later) and the new mood part for houses without water replayed to the old hashes at every checkpoint (the script has no plot, and the same families came). Its city is a sandbox, which gets neither the rescue gift nor an allowance. The 22 commands are the same as before and none is rejected. The header's `contentVersion` went from `cf96238c` to `1b9d0bc5` (new tunables `mood.dryPenalty` in economy.json and `treasury` in mission 1's file, and their notes). |
| 24 December 2026 | `m0-first-streets.replay.json` | `0x5826156e` to `0x8b2ea85e` | `0xb30e5e39` to `0x6626af09` | Milder fire and grain from the Council (decision `D_fire_milder_and_council_grain`); save version 5. One change to the hashes, intended: more state is hashed, the city scalar `councilGrainDue`, which alone changes tick 0. The rules and numbers that changed left this replay as it was: with the new scalar taken out of the hashed list, the new system "council.grain", the food hands of the labour sharing and the new fire numbers (a fire starts 8 times in 100 a month, leaps 10 times in 100 a day) replayed to the old hashes at every checkpoint. The script's city is a sandbox: it is promised no grain, its labour is not counted, and no house reaches the fire cap in 2,400 ticks. The 22 commands are the same as before and none is rejected. The header's `contentVersion` went from `1b9d0bc5` to `f2bbc547` (new tunables `councilGrainGood` in economy.json and `treasury.councilGrain` in mission 1's file, the two fire numbers in risk.json, and their notes). |
| 24 December 2026 | `m0-first-streets.replay.json` | `0x8b2ea85e` to `0xcf44482f` | `0x6626af09` to `0x31cb2cc8` | D_goods_own_chains: the goods list went from 24 goods to 25 (fowl and jewellery left it; silt, dried fish and name cords joined it). One change to the hashes, intended, and it is not a rule: the hash of the stock table starts from the table's width, the number of goods, and takes the position of every cell that holds something, so a list of another length gives another hash for the same city. That alone changes every checkpoint from tick 0. Checked three ways. (1) With two goods swapped in place and the count left at 24, all seven checkpoints replayed to the old hashes and only `contentVersion` differed. (2) The old list, kept as `tests/fixtures/goods-list-before-own-chains.json`, replayed this file's 22 commands to the old hashes at every checkpoint on the day of the change (before the row above was joined to it). (3) `tests/scenarios/goods-list.test.ts` runs with every test run: it plays these 22 commands, and mission 1 as the scripted settler plays it for three years, under the old list and under the new one, and requires the same city at every checkpoint when goods are compared by id; it also loads the four save fixtures under both lists and steps them 1,000 ticks. The 22 commands are the same as before and none is rejected. The header's `contentVersion` went from `f2bbc547` to `464559eb` (the goods list and its note, and the good of housing tier 8). The change was made on top of the row above; the hashes given here follow it. This change brings no save version of its own: a save names its goods by id. |
| 24 December 2026 | `m0-first-streets.replay.json` | `0xcf44482f` to `0xbe58ebb2` | `0x31cb2cc8` to `0xbad3059d` | The Council pays for deeds (decision `D_council_pays_for_deeds`); save version 6. One change to the hashes, intended: more state is hashed, five city scalars (`debtLimit`, `debtSelective`, `rescueGift`, `councilStepsPaid`, `fireFreeDays`), the lists `debtKinds` and `councilSteps`, and a fifth line in both ledger years, which alone changes tick 0. The rules left this replay as it was: with exactly these taken out of the hash all seven checkpoints replayed to the old hashes. The script's city is a sandbox and has no steps. |
| 24 December 2026 | `m0-first-streets.replay.json` | `0xbe58ebb2` to `0x8416ea56` | `0xbad3059d` to `0x1c5cd1fc` | A town can be lost (decision `D_town_lost`); save version 7. One change to the hashes, intended: more state is hashed, four city scalars (`townStood`, `famineMonths`, `thirstMonths`, `fewMonths`) and the annals (`annals`, `annalNow`), and one scalar left it (`debtFails`), which alone changes tick 0. The rules left this replay as it was: with exactly the new fields taken out of the hash and 0 in the place of `debtFails` all seven checkpoints replayed to the old hashes. The script's city is a sandbox and is never lost. The 22 commands are the same as before and none is rejected. The header's `contentVersion` went from `e72589ef` to `061e68ea`. |
| 24 December 2026 | `m0-first-streets.replay.json` | `0x8416ea56`, unchanged | `0x1c5cd1fc`, unchanged | Empty lots do not burn and families take the road (decisions `D_empty_lots_do_not_burn`, `D_families_take_the_road`). Two checkpoints on the way changed, intended: tick 1200 from `0x3961c76a` to `0xeea38529` and tick 2000 from `0xdf4bdc0e` to `0x2e908760`. With the first rule alone they were `0x82a7e7aa` and `0x1f63135a` (the empty lots carry no fire risk at these ticks); the rest is where families are on their way. The other checkpoints and the end are as they were. `contentVersion` changed as well: a new walker number, `openGroundWeight`, and two notes. These values were read on the state of save version 6; joined with version 7 (`D_town_lost`) the same two checkpoints and no others differ, tick 1200 from `0x53e6e11f` to `0xcf59472c` and tick 2000 from `0x0317c1d7` to `0x9ebede49`. |
| 25 December 2026 | `m0-first-streets.replay.json` | `0x8416ea56` to `0x2ca6871a` | `0x1c5cd1fc` to `0xd81ecc2c` | The Council's question of the year (decision `D_council_question`); save version 8. One change to the hashes, intended: more state is hashed, fourteen city scalars (`questionFromYear` to `questionsDeclined`), the lists `councilQuestions` and `questionsAsked`, and a sixth line in both ledger years, which alone changes tick 0. The rules left this replay as it was: with exactly these taken out of the hash all seven checkpoints replayed to the old hashes. The script's city is a sandbox and is never asked. The 22 commands are the same as before and none is rejected. The header's `contentVersion` went from `607226ea` to `c105a45a` (new tunables `questions` in mission 1's file, and their note). |
| 25 December 2026 | `m0-first-streets.replay.json` | unchanged | unchanged | Two months to answer the Council's question (decision `D_council_question`). The content version alone: `c105a45a` to `ce06025d`. |

In the same change the header field `contentVersion` went from `88674138` (`ContentDb.version`,
the hash of the kernel tables only) to `6fb67d5f` (`ContentDb.dataVersion`, the hash of every
data document). Rule data such as the flood table now decides what a tick does, so a replay
or a save records the version that covers it. This did not change any state hash.

## When a golden hash changes

A failing golden replay means the simulation no longer computes what it computed before. If
that was not intended, it is a bug. If a rule or a rule constant was changed on purpose,
regenerate the file in the same change and say why in the commit message:

```
UPDATE_GOLDEN=1 pnpm replay
```

The file is never edited by hand.

## Negative check: a changed rule constant must break the golden hash

Automated, on every run: `golden.test.ts` replays the log against copies of the data with one
value changed (walker speed, patrol step budget, patrol interval, ticks per day; since M1
also the fertility gained per flooded day, the peak of every flood strength, and the
fertility cap) and requires a hash mismatch each time.

By hand, once per milestone, on the data file itself:

1. In `packages/content/data/walkers/core.json` change `"ticksPerTile": 10` to `11`.
2. Run `pnpm replay`. It must fail in "replays to the recorded hash" with other hashes.
3. Restore the value and run `pnpm replay` again. It must pass.

Result recorded for M0 (23 December 2026, before the regeneration noted under "Hash
history", so the hashes below are the old ones): with `ticksPerTile` 11 the run failed. The
checkpoint at tick 0 still matched (`0xd83acd62`, no walker has moved yet); every later one
differed (tick 400: `0xf111fd46` instead of `0xfba72a72`; tick 2000: `0x7c85b8e4` instead of
`0x937d42da`), and the final hash was `0xcbf84ce4` instead of `0x191daddb`. The content
version changed from `88674138` to `6f883a59`. After restoring 10 the run passed with
`0x191daddb`.

Note: `pnpm replay` prints the checkpoint hashes only when the test runner shows console
output of passing tests (`vitest run tests/replays --silent=false`).
