# Save fixtures

One or more real save files of every save version. `src/fixtures/fixtures.test.ts` opens each
`.rcsave` file in this folder through the migration chain, loads it into the current core and
runs 1,000 ticks (SAV-M4). A fixture is never edited or written again: it stands for the
saves players have.

| File | Save version | Made by | What is in it |
|---|---|---|---|
| `v1-scripted-city.rcsave` | 1 | the script below, at commit `6020356` | 40 x 32 map, tick 1,310, 9 buildings and free slots left by a demolition, 3 wardens out, 2 orders waiting |
| `v2-scripted-city.rcsave` | 2 | `pnpm --filter @rc/save fixture` | the same city at tick 10,270: second year, flood on the plain, fertile soil, a forecast made. Its path queue is empty: no system asks for paths yet. It has the older shape of version 2 (no people, goods or purse), which the 2 to 3 migration completes |
| `v3-scripted-city.rcsave` | 3 | `pnpm --filter @rc/save fixture` | the same streets at tick 10,270 in a city held to a purse: 1,500 rings at the start and 804 left, last year's ledger with its construction line, the Council paying wages, a list of allowed kinds, two goals not yet met (250 residents, 60 barley), 15 residents, a flood plot on the plain, and both wells moved to where there is groundwater. No fire, rubble or developer mark |
| `v4-scripted-city.rcsave` | 4 | `pnpm --filter @rc/save fixture` | the same city under the Council's purse: a mission with a yearly allowance of 130 rings (one has arrived: 934 rings, and the ledger's allowance line holds 130 this year), a low-funds line of 100, failure by debt switched off, and the rescue gift not yet sent |
| `v5-scripted-city.rcsave` | 5 | `pnpm --filter @rc/save fixture` | the same city in a mission that promises grain for the first granary: 20 units of barley from the Council arrived on the second day and lie in the granary (this mission allows no stall, so nobody fetched them), nothing more is owed (`councilGrainDue` 0), and the barley goal of 60 is not met |
| `v6-scripted-city.rcsave` | 6 | `pnpm --filter @rc/save fixture` | the same city with purse terms of its own: a debt limit of 100 rings lent for wells, a granary and plots only, a rescue gift of 1,500 named by the mission and not yet sent, and one step of each kind the Council pays for: 5 residents (40 rings) and 48 days without a fire (20 rings) are paid, 200 residents with water and 59 barley are open |
| `v7-scripted-city.rcsave` | 7 | `pnpm --filter @rc/save fixture` | the same city with its annals: ten closed months and the running one. It never had 60 residents, so nothing is counted against it (`townStood` 0) |
| `v8-scripted-city.rcsave` | 8 | `pnpm --filter @rc/save fixture` | the same city with two questions of the Council in its mission (more residents, grain in store). In the second year it was asked for more residents and took it on, so one question is open, taken and not yet met |
| `v9-scripted-city.rcsave` | 9 | `pnpm --filter @rc/save fixture` | the same city with the state of a town that pays its own way, at rest: no town rules, the default steps of tax and wages, the nine sectors in the order of the data, nothing switched off, and the ledger lines for tax and wages at 0. The city is played with data set 1, which has none of these rules; `tests/scenarios/purse.test.ts` saves and loads a town that uses them |
| `v10-scripted-city.rcsave` | 10 | `pnpm --filter @rc/save fixture` | the same city with the state of a town that makes things, at rest: no store is told anything, the book of goods is empty. The city is played with data set 1, which has no workshops; `tests/scenarios/chains.test.ts` saves and loads a town that uses them |
| `v11-scripted-city.rcsave` | 11 | `pnpm --filter @rc/save fixture` | the same city with the state of the crown, the yearly order and the families who come together, at rest: this town has none of them, as every town of data set 1; `tests/scenarios/crown.test.ts` saves and loads a town that uses them |
| `v12-scripted-city.rcsave` | 12 | `pnpm --filter @rc/save fixture` | the same city with buildings the player has turned: the granary was placed looking east and lies on three tiles by two, the watch post at 17, 7 was turned to the west where it stands, and the house lot among the waiting orders names a heading. Every other building looks at its road |
| `v11-mission-2.rcsave` | 11 | `pnpm --filter @rc/settler scenes2`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/families.rcsave` | a town of mission 2 on its own map and data set 2, as the scripted settler (seed 1) has it at tick 27,880: the end of year 3, 302 residents, the hall at work, workshops with their book of goods, orders sent, knots tied, and ten families announced. The check takes the data of the mission a file names; with data set 1 this one is refused |
| `v12-mission-2.rcsave` | 12 | the same two commands, run before version 13 | the same kind of town one version later, with buildings that may be turned: the last town of mission 2 in which nothing wore and nobody fell ill. Its save gets the mender's yard among the buildings it may put up (`migrations/v12_to_v13.ts`) |
| `v13-scripted-city.rcsave` | 13 | `pnpm --filter @rc/save fixture` | the scripted city with the columns and counters of wear, sickness and discontent, all at rest: a town of data set 1 has none of these rules; `tests/scenarios/risks.test.ts` saves and loads a town in the middle of them |
| `v14-scripted-city.rcsave` | 14 | `pnpm --filter @rc/save fixture` | the same city with a caravan standing by the granary when the save is taken: five units of barley were sold to it, a jar of dates and a pack donkey bought. The treat is still at work, the donkey lives in the granary's yard, and the caravan's purse holds 205 rings |
| `v14-mission-2.rcsave` | 14 | `pnpm --filter @rc/settler scenes2`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/families.rcsave`, run before version 15 | a town of mission 2 (the scripted settler, seed 1) at tick 30,760, 310 residents: the last on which no caravan called. Its save gets the caravan from Naveth (`migrations/v14_to_v15.ts`) |
| `v15-scripted-city.rcsave` | 15 | `pnpm --filter @rc/save fixture` | the same city as at version 14. Its caravan brings nothing for the stores, so what version 15 added is at rest |
| `v15-mission-2.rcsave` | 15 | `pnpm --filter @rc/settler own-caravan-scenes`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/own-bought.rcsave` | a town of mission 2 with the caravan from Naveth by its granary: the first sack, a gift, was handed over, and 15 units of barley were bought |
| `v16-scripted-city.rcsave` | 16 | `pnpm --filter @rc/save fixture` | the same city as at version 15. Its one caravan is now the first of a list of callers |
| `v16-mission-2.rcsave` | 16 | `pnpm --filter @rc/settler own-caravan-scenes`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/own-bought.rcsave` | the same kind of town of mission 2 as at version 15 |
| `v16-naveth-visited.rcsave` | 16 | `pnpm --filter @rc/settler later-caravan-scenes`, then `pnpm --filter @rc/save fixture naveth-visited --from <folder>/later-traded.rcsave` | a won town of mission 1 that is governed on and has two callers: the caravan from Soku Bend stands by the granary, barley was sold to it and pottery bought, and the other caravan waits outside until it has gone |
| `v17-scripted-city.rcsave` | 17 | `pnpm --filter @rc/save fixture` | the same city as at version 16. No guests come to it: the new section is empty |
| `v17-mission-2.rcsave` | 17 | `pnpm --filter @rc/settler own-caravan-scenes`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/own-bought.rcsave` | the same kind of town of mission 2 as at version 16. Its three peoples have not come yet |
| `v17-guests-mission-2.rcsave` | 17 | `pnpm --filter @rc/settler far-guests-scenes`, then `pnpm --filter @rc/save fixture guests-mission-2 --from <folder>/guests-planted.rcsave` | a town of mission 2 in year 4 with the Dorruvan by its granary: 20 units of barley were given to them and the sapling stands. The tool wrote down that the other two peoples had been there, so that these are the ones who come |
| `v18-scripted-city.rcsave` | 18 | `pnpm --filter @rc/save fixture` | the same city as at version 17. No Keeper has arrived in it: the new section is empty |
| `v18-mission-2.rcsave` | 18 | `pnpm --filter @rc/settler own-caravan-scenes`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/own-bought.rcsave` | the same kind of town of mission 2 as at version 17, without Keepers as well. No mission of the game has them yet, so no file can hold one; the first mission that brings them adds it. Until then `tests/scenarios/keepers.test.ts` saves and loads towns that have them |
| `v19-scripted-city.rcsave` | 19 | `pnpm --filter @rc/save fixture` | the same city as at version 18. Mission 1 has no families and ages: the new section is off and empty |
| `v19-mission-2.rcsave` | 19 | `pnpm --filter @rc/settler own-caravan-scenes`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/own-bought.rcsave` | the same kind of town of mission 2 as at version 18. It is in its third year, so the offer to raise its own does not stand yet |
| `v19-families-mission-2.rcsave` | 19 | `pnpm --filter @rc/settler families-scenes`, then `pnpm --filter @rc/save fixture families-mission-2 --from <folder>/fam-raised.rcsave` | a won town of mission 2 that raises its own, at the turn of year 9: 760 residents, 137 of them children and 137 old, children born here, and 8 grown people who look for a home |
| `v20-scripted-city.rcsave` | 20 | `pnpm --filter @rc/save fixture` | the same city as at version 19. Mission 1 has no great works: the new section is off and empty |
| `v20-mission-2.rcsave` | 20 | `pnpm --filter @rc/settler own-caravan-scenes`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/own-bought.rcsave` | the same kind of town of mission 2 as at version 19; its section of great works is off and empty too |
| `v20-mission-3.rcsave` | 20 | `pnpm --filter @rc/settler works-scenes`, then `pnpm --filter @rc/save fixture mission-3 --from <folder>/works-crews.rcsave` | a town of mission 3 in year 9: 885 residents, fields under barley, lentils and sesame, crews on the road with blocks, the first stage of the Marker Stair done and the second begun |
| `v21-scripted-city.rcsave` | 21 | `pnpm --filter @rc/save fixture` | the same city, whose mission now names a share of 40 percent and one request: Naveth's forty units of barley, taken on in year 2 and four of them sent. Mission 1 has no tax, so no share was ever due. One trade route that nothing there can receive, and a rule to sell barley above 90 |
| `v21-mission-2.rcsave` | 21 | `pnpm --filter @rc/settler own-caravan-scenes`, then `pnpm --filter @rc/save fixture mission-2 --from <folder>/own-bought.rcsave` | the same kind of town of mission 2 as at version 20. Mission 2 has no share, requests or routes: the two new sections hold no rows |
| `v21-mission-3.rcsave` | 21 | `pnpm --filter @rc/settler works-scenes`, then `pnpm --filter @rc/save fixture mission-3 --from <folder>/works-crews.rcsave` | the same kind of town of mission 3 as at version 20, with its great works. Mission 3 has no share, requests or routes either: the two sections of version 21 hold no rows |
| `v21-mission-4.rcsave` | 21 | `pnpm --filter @rc/settler trade-scenes`, then `pnpm --filter @rc/save fixture mission-4 --from <folder>/dalmuth-trade.rcsave` | a town of mission 4 in year 9: 946 residents, the routes to the Hollow of Imrel and to Upper Nabet open, a boat at the dock, rules for four goods, promises kept and broken, prices that have changed, Dovar among the Keepers, a request of Upper Nabet taken on, and eight years of the valley's share |
| `v21-mission-5.rcsave` | 21 | `pnpm --filter @rc/settler marsh-scenes`, then `pnpm --filter @rc/save fixture mission-5 --from <folder>/marsh-thin.rcsave` | a town of mission 5 in the second of its two thin years, year 7: 625 residents, young groves, a silt yard with silt promised to the fields, food kept back in the granaries, a drying floor, a story court with its teller on the way, a pool, a river dock and the shrines of all four Keepers |

All of it is this project's own: a map and a list of orders written for this purpose.

The files up to version 5 were written when the goods list had 24 goods (fowl and jewellery among them), and their id
tables say so. The list has 25 since D_goods_own_chains. `tests/scenarios/goods-list.test.ts` loads
each fixture under the old list and under today's, steps both 1,000 ticks and requires the same city.
A save that holds stock of a good which no longer exists loses that stock on load, and the count is
reported: `src/retired-goods.ts`.

The script in `src/fixtures/city.ts` changes with the save version, so that a new fixture uses
what the version added; the files of earlier versions stay as they were written.

## A fixture of the current version

```
pnpm --filter @rc/save fixture                             # v<version>-scripted-city.rcsave
pnpm --filter @rc/save fixture internal-1 --from my.rcsave # an exported save, as v<version>-internal-1.rcsave
```

The tool checks the save as the test does before it writes the file, refuses a save in which
developer commands were used (FR-SAVE-16), and never writes over an existing fixture. Add a
fixture with every new save version (the test asks for one) and at every internal milestone.

## How the version 1 file was made

`6020356d69d3ebfa02129840a805840a69a4625c` is the last commit that wrote save version 1 (its
child `e8a3e80` raised it to 2). The file was written by the code of that commit, unchanged,
plus the one script below (Node 22.24.0, 23 December 2026):

```
git archive 6020356 | tar -x -C <empty folder>
cd <empty folder> && pnpm install --frozen-lockfile
# save the script below as packages/save/src/make-v1-fixture.ts, then
npx tsx packages/save/src/make-v1-fixture.ts v1-scripted-city.rcsave
```

It printed `version 1, 1728 bytes, state hash 0x3252cf08, payload hash 0xfb7905fc`. The state
hash is that of the version 1 core and cannot be compared with hashes of later versions. A
different zlib may compress to other bytes; the payload hash is of the uncompressed payload
and stays the same.

```ts
import { writeFileSync } from "node:fs";
import { loadBaseContent } from "@rc/content";
import { createSim } from "@rc/sim-core";
import type { Command } from "@rc/sim-core";
import { detectCompression } from "./compression";
import { sealEnvelope } from "./envelope";
import { envelopeToFile } from "./file";

const W = 40;
const H = 32;
const terrain = new Uint8Array(W * H); // 0 land
const height = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const t = y * W + x;
    if (x >= 34) terrain[t] = 2; // river
    else if (x >= 28) terrain[t] = 1; // floodplain
    else if (x < 3 && y > 26) terrain[t] = 4; // dune
    height[t] = x >= 34 ? 0 : x >= 28 ? 1 + ((33 - x) >> 1) : 4;
  }
}
const map = {
  id: "fixture-valley", width: W, height: H,
  terrainIds: ["land", "floodplain", "river", "rock", "dune", "marsh"],
  layers: { terrain, height },
};
const road = (kind: string, x0: number, y0: number, x1: number, y1: number): Command => {
  const path: number[] = [];
  const dx = Math.sign(x1 - x0);
  const dy = Math.sign(y1 - y0);
  for (let x = x0, y = y0; ; x += dx, y += dy) {
    path.push(x, y);
    if (x === x1 && y === y1) break;
  }
  return { kind: "placeRoad", road: kind, path };
};
const build = (building: string, x: number, y: number): Command => ({ kind: "placeBuilding", building, x, y });

const sim = createSim(loadBaseContent(), map, { id: "fixture-mission" }, 411);
const script: Record<number, Command[]> = {
  0: [
    road("road_dirt", 2, 8, 30, 8), road("road_paved", 2, 16, 26, 16),
    road("road_dirt", 6, 4, 6, 22), road("road_dirt", 18, 4, 18, 22),
    build("watch_post", 7, 7), build("watch_post", 19, 15), build("well", 5, 7),
    build("house_lot", 8, 9), build("house_lot", 11, 9), build("house_lot", 14, 9), build("granary", 20, 9),
  ],
  400: [build("house_lot", 8, 17), build("house_lot", 11, 17), build("watch_post", 17, 7)],
  700: [{ kind: "demolishArea", x0: 11, y0: 9, x1: 14, y1: 10 }],
  900: [build("well", 11, 9)],
};
for (let tick = 0; tick < 1310; tick++) {
  for (const command of script[tick] ?? []) sim.enqueue(command);
  const { rejected } = sim.step();
  if (rejected.length > 0) throw new Error(JSON.stringify(rejected));
}
// Two orders still waiting when the save is taken.
sim.enqueue(build("house_lot", 21, 17));
sim.enqueue(road("road_dirt", 10, 16, 10, 20));

const { yearIndex, monthIndex, dayIndex } = sim.view.date();
const sealed = await sealEnvelope(sim.serialize(), {
  gameVersion: "0.0.0-m0", createdAt: 1797984000000, slotKind: "manual",
  calendar: { yearIndex, monthIndex, dayIndex }, population: 0, playtimeMs: 131000, devCommandsUsed: false,
}, { compression: detectCompression() });
if (!sealed.ok) throw new Error(sealed.reason);
const file = envelopeToFile(sealed.value);
if (!file.ok) throw new Error(file.reason);
writeFileSync(process.argv[2] as string, file.value);
console.log(`version ${String(sealed.value.saveVersion)}, ${String(file.value.byteLength)} bytes, state hash 0x${sim.hash().toString(16)}, payload hash 0x${sealed.value.payloadHash.toString(16)}`);
```
