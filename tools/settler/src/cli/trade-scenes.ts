// `pnpm --filter @rc/settler trade-scenes --out <folder> [--seed 5]`
// Writes towns of mission 4 (decision D_mission_4), as the browser walks open them:
//
//   dalmuth-trade.json          both routes open and a boat at the dock, while a neighbour waits for what was promised
//   dalmuth-trade.rcsave        that town as a save, for `pnpm --filter @rc/save fixture mission-4 --from`
//   dalmuth-bridge.json         that town with rings to spare, a footbridge, a field on the west bank and a shrine of Dovar, two months later
//   dalmuth-won.json            the same town on the day the mission is won
//   dalmuth-places.json         where its buildings of trade stand: the middle of each, for the camera
//   first-boat.replay.json      its orders up to the first trade with a boat, the record behind tests/replays/m4-first-boat.replay.json
//
// Played by the scripted settler with ordinary commands in the real core, without developer commands. The settler builds no bridge, so the
// orders of that scene are given here; its rings are the only thing written into a town.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim, loadSim, recordReplay } from "@rc/sim-core";
import type { Command, ReplayCheckpoint } from "@rc/sim-core";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "5" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld("m04_road_keepers_port");
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const write = sceneWriter(content, out);
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const YEAR = ticksPerDay * daysPerMonth * months.length;
/** Years until the town must be won. */
const YEARS = 13;

const sim = createSim(content, map, mission, seed);
const { view } = sim;
const settler = createSettler(content, mission, world.plan, seed);
const checkpoints: ReplayCheckpoint[] = [];
const keep = (): Kept => ({ doc: sim.serialize(), population: view.city().population, calendar: view.date() });
/** Partners by river whose boat has done its trade here. */
const boats = new Set<string>();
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
    for (const event of sim.step().events) {
      if (event.kind === "routeTraded" && view.mission.trade()?.routes.find((route) => route.partner === event.partner)?.kind === "river") boats.add(event.partner);
    }
    if (view.tick % (YEAR / 2) === 0) checkpoints.push({ tick: view.tick, hash: sim.hash() });
  }
};

play("past the first boat", () => boats.size > 0 && view.tick % ticksPerDay === 1);
writeFileSync(resolve(out, "first-boat.replay.json"), JSON.stringify(recordReplay(sim, checkpoints)));

const boatHere = (): boolean => view.mission.trade()?.routes.some((route) => route.kind === "river" && route.here) === true;
play("with a boat and an open promise", () => {
  const request = view.mission.request();
  return boatHere() && request?.taken === true && view.tick % ticksPerDay === 1;
});
const trade = keep();
await write("dalmuth-trade", trade);
const places: Record<string, { x: number; y: number }> = {};
const b = view.buildings;
for (let slot = 0; slot < b.slots; slot++) {
  if (b.alive[slot] === 1) places[content.buildings[b.kind[slot] ?? -1]?.id ?? ""] = { x: (b.x[slot] ?? 0) + (b.w[slot] ?? 1) / 2, y: (b.y[slot] ?? 0) + (b.h[slot] ?? 1) / 2 };
}
writeFileSync(resolve(out, "dalmuth-places.json"), JSON.stringify(places));
const packed = await sealEnvelope(trade.doc, {
  gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: trade.calendar, population: trade.population, playtimeMs: 0, devCommandsUsed: false, start: view.start,
}, { compression: detectCompression() });
if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
const file = envelopeToFile(packed.value);
if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
writeFileSync(resolve(out, "dalmuth-trade.rcsave"), file.value);
console.log(`trade: year ${String(trade.calendar.yearIndex + 1)}, ${String(trade.population)} residents, ${String(view.mission.request()?.from)}`);

// ---- The other bank ----
const rich = loadSim(content, { ...trade.doc, city: { ...trade.doc.city, funds: 4000 } });
const order = (command: Command): string | null => {
  const receipt = rich.enqueue(command);
  return receipt.queued ? (rich.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
};
const { width, height, layers } = rich.view.grid;
const line = (x0: number, y0: number, x1: number, y1: number): number[] => {
  const path = [x0, y0];
  while (x0 !== x1) path.push(x0 += Math.sign(x1 - x0), y0);
  while (y0 !== y1) path.push(x0, y0 += Math.sign(y1 - y0));
  return path;
};
/** The southernmost narrow place that a path can join to the town's roads: the bridge, the path to it, and one on the other bank. */
const bridgeAt = ((): { x: number; y: number } => {
  for (let y = 88; y <= 98; y++) {
    for (let x = 1; x < width - 6; x++) {
      if (layers.road[y * width + x] !== 0 || rich.view.canPlaceRoad("road_footbridge", line(x, y, x + 5, y)).reason !== null) continue;
      for (let ny = y; ny > y - 30; ny--) {
        for (let nx = x + 5; nx < x + 40; nx++) {
          if (layers.road[ny * width + nx] === 0) continue;
          const toTown = line(x + 5, y, nx, ny);
          if (rich.view.canPlaceRoad("road_dirt", toTown).reason !== null) continue;
          const refused = [order({ kind: "placeRoad", road: "road_footbridge", path: line(x, y, x + 5, y) }), order({ kind: "placeRoad", road: "road_dirt", path: toTown }), order({ kind: "placeRoad", road: "road_dirt", path: line(x, y, x - 6, y) }), order({ kind: "placePlot", building: "flood_plot", x0: x - 6, y0: y - 4, x1: x - 3, y1: y - 1 })].filter((reason) => reason !== null);
          if (refused.length > 0) throw new Error(`the other bank: ${refused.join(", ")}`);
          return { x: x + 3, y };
        }
      }
    }
  }
  throw new Error("no place for a bridge");
})();
const shrineAt = ((): { x: number; y: number } => {
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (rich.view.placementWarning("shrine_dovar", x, y) === null && order({ kind: "placeBuilding", building: "shrine_dovar", x, y }) === null) return { x: x + 0.5, y: y + 1 };
  }
  throw new Error("no place for the shrine");
})();
for (const end = rich.view.tick + 2 * daysPerMonth * ticksPerDay; rich.view.tick < end;) rich.step();
await write("dalmuth-bridge", { doc: rich.serialize(), population: rich.view.city().population, calendar: rich.view.date() }, bridgeAt);
writeFileSync(resolve(out, "dalmuth-places.json"), JSON.stringify({ ...places, footbridge: bridgeAt, shrine_dovar: shrineAt }));

play("won", () => view.mission.status !== "playing");
await write("dalmuth-won", keep());
