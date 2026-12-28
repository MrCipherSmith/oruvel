// `pnpm --filter @rc/settler marsh-scenes --out <folder> [--seed 1]`
// Writes towns of mission 5 (decision D_mission_5), as the browser walk opens them:
//
//   marsh-told.json          the day the second thin year is foretold: a letter waits, young groves, silt for the fields and food kept back
//   marsh-thin.json          the second thin flood itself, with everything this mission can build that the settler did not have yet
//                            (dock, drying floor, pool, shrine of Nehiru, story court), and a teller on the way
//   marsh-thin.rcsave        that town as a save, for `pnpm --filter @rc/save fixture mission-5 --from`
//   marsh-won.json           the same town on the day the mission is won
//   marsh-places.json        where its buildings stand: the middle of the last of each kind, for the camera
//   thin-years.replay.json   its orders up to the second thin flood, the record behind tests/replays/m5-thin-years.replay.json
//
// Played by the scripted settler with ordinary commands in the real core, without developer commands. What the settler has not built by then
// is ordered here, on a copy of the town with rings to spare: they are the only thing written into it.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim, loadSim, recordReplay } from "@rc/sim-core";
import type { ReplayCheckpoint, Sim } from "@rc/sim-core";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld("m05_thin_water");
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const write = sceneWriter(content, out);
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const YEAR = ticksPerDay * daysPerMonth * months.length;
/** Years until the town must be won. */
const YEARS = 17;

const sim = createSim(content, map, mission, seed);
const { view } = sim;
const settler = createSettler(content, mission, world.plan, seed);
const checkpoints: ReplayCheckpoint[] = [];
const keptOf = (town: Sim): Kept => ({ doc: town.serialize(), population: town.view.city().population, calendar: town.view.date() });
/** What of the pair of thin years has come. */
const pair: string[] = [];
const play = (what: string, until: () => boolean): void => {
  while (!until()) {
    if (view.tick >= YEARS * YEAR) throw new Error(`seed ${String(seed)}: not ${what} in ${String(YEARS)} years`);
    if (view.tick % ticksPerDay === 0) {
      settler.decide({
        view,
        give: (command) => {
          const receipt = sim.enqueue(command);
          return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
        },
      });
    }
    for (const event of sim.step().events) if (event.kind === "thinPair") pair.push(event.moment);
    if (view.tick % (YEAR / 2) === 0) checkpoints.push({ tick: view.tick, hash: sim.hash() });
  }
};
const placesOf = (town: Sim): Record<string, { x: number; y: number }> => {
  const { buildings: b } = town.view;
  const places: Record<string, { x: number; y: number }> = {};
  for (let slot = 0; slot < b.slots; slot++) {
    if (b.alive[slot] === 1) places[content.buildings[b.kind[slot] ?? -1]?.id ?? ""] = { x: (b.x[slot] ?? 0) + (b.w[slot] ?? 1) / 2, y: (b.y[slot] ?? 0) + (b.h[slot] ?? 1) / 2 };
  }
  return places;
};

play("told of the second thin year", () => pair.includes("told") && view.tick % ticksPerDay === 1);
await write("marsh-told", keptOf(sim));
play("in the second thin year", () => pair.includes("second") && view.tick % ticksPerDay === 1);
writeFileSync(resolve(out, "thin-years.replay.json"), JSON.stringify(recordReplay(sim, checkpoints)));

// ---- What the town does not have yet ----
const thin = keptOf(sim);
const rich = loadSim(content, { ...thin.doc, city: { ...thin.doc.city, funds: 6000 } });
const home = placesOf(rich)["granary"] ?? { x: map.width / 2, y: map.height / 2 };
for (const building of ["story_court", "river_dock", "drying_floor", "pool", "shrine_nehiru"]) {
  if (placesOf(rich)[building] !== undefined) continue;
  // What has no front, such as the pool, cannot be turned and needs no road.
  const turns = building === "pool" ? [undefined] : [0, 1, 2, 3];
  const spots: { x: number; y: number; turn: number | undefined; far: number }[] = [];
  for (const turn of turns) for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (rich.view.canPlaceBuilding(building, x, y, turn) !== null) continue;
    if (building !== "pool" && rich.view.placementWarning(building, x, y, turn) !== null) continue;
    spots.push({ x, y, turn, far: Math.abs(x - home.x) + Math.abs(y - home.y) });
  }
  spots.sort((a, b) => a.far - b.far);
  const placed = spots.some(({ x, y, turn }) => {
    const receipt = rich.enqueue({ kind: "placeBuilding", building, x, y, ...(turn === undefined ? {} : { turn }) });
    return receipt.queued && rich.applyCommands().rejected.length === 0;
  });
  if (!placed) throw new Error(`no place for ${building}`);
}
const teller = content.walkers.kinds.findIndex(({ id }) => id === "storyteller");
const { walkers } = rich.view;
const onTheWay = (): boolean => {
  for (let slot = 0; slot < walkers.slots; slot++) if (walkers.alive[slot] === 1 && walkers.kind[slot] === teller) return true;
  return false;
};
for (const end = rich.view.tick + 2 * daysPerMonth * ticksPerDay; rich.view.tick < end && !onTheWay();) rich.step();
if (!onTheWay()) console.log("no storyteller set out within two months");
for (let i = 0; i < 2 * ticksPerDay; i++) rich.step();
const kept = keptOf(rich);
await write("marsh-thin", kept);
writeFileSync(resolve(out, "marsh-places.json"), JSON.stringify(placesOf(rich)));
const packed = await sealEnvelope(kept.doc, {
  gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: kept.calendar, population: kept.population, playtimeMs: 0, devCommandsUsed: false, start: view.start,
}, { compression: detectCompression() });
if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
const file = envelopeToFile(packed.value);
if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
writeFileSync(resolve(out, "marsh-thin.rcsave"), file.value);
console.log(`thin years: ${pair.join(", ")}; year ${String(kept.calendar.yearIndex + 1)}, ${String(kept.population)} residents`);

play("won", () => view.mission.status !== "playing");
await write("marsh-won", keptOf(sim));
console.log(`won in year ${String(view.date().yearIndex + 1)}`);
