// `pnpm --filter @rc/settler town2-scene --out <file> [--seed 1] [--years 2]`
// Writes the town of mission 2 that `pnpm shot --mission2` looks at: the commands of the
// settler's own play and of one workshop, yard and service of each kind beside its streets,
// with the tick of each. The walk gives them to the same city in the page, so that it needs no
// save of a mission the game cannot open yet. The purse is made large enough for all of it.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

/** The kinds the settler's plan does not have yet, with how many of each; the pit and the camp stand by their ground. */
const MORE: readonly (readonly [id: string, count: number])[] = [
  ["goods_yard", 1], ["trading_court", 1], ["carrier_station", 1], ["healer_hut", 1], ["reed_camp", 1], ["clay_pit", 1], ["basket_weaver", 2], ["kiln", 1], ["palm_row", 2], ["garden_bed", 2],
];
const FUNDS = 4000;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" }, years: { type: "string", default: "2" } } });
if (values.out === undefined) throw new Error("--out <file> is missing");
const { start, plan } = await loadWorld("m02_clay_and_reed");
const { content, map } = start;
const mission = { ...start.mission, startFunds: FUNDS };
const seed = Number(values.seed);
const sim: Sim = createSim(content, map, mission, seed);
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const settler = createSettler(content, mission, plan, seed);
const journal: (readonly [tick: number, command: Command])[] = [];

const give = (command: Command): string | null => {
  const { tick } = sim.view;
  const receipt = sim.enqueue(command);
  const reason = receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
  if (reason === null) journal.push([tick, command]);
  return reason;
};
const play = (untilTick: number): void => {
  while (sim.view.tick < untilTick) {
    if (sim.view.tick % ticksPerDay === 0) settler.decide({ view: sim.view, give });
    sim.step();
  }
};

const end = Number(values.years) * months.length * daysPerMonth * ticksPerDay;
// Half a year before the end the rest is built, so that its hands and its walkers are at work.
play(end - 6 * daysPerMonth * ticksPerDay);
const { buildings, grid } = sim.view;
/** Tiles that touch the footprint of size `w` by `h` at x, y and carry a road. */
const byRoad = (x: number, y: number, w: number, h: number): boolean => {
  for (let ty = y - 1; ty <= y + h; ty++) {
    for (let tx = x - 1; tx <= x + w; tx++) {
      const inside = tx >= x && tx < x + w;
      const beside = ty >= y && ty < y + h;
      if (inside !== beside && tx >= 0 && ty >= 0 && tx < grid.width && ty < grid.height && grid.layers.road[ty * grid.width + tx] !== 0) return true;
    }
  }
  return false;
};
const homes: number[] = [];
for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && content.buildings[buildings.kind[slot] ?? -1]?.role === "house") homes.push(slot);
const mean = (column: ArrayLike<number>): number => Math.round(homes.reduce((sum, slot) => sum + (column[slot] ?? 0), 0) / Math.max(1, homes.length));
const middle = { x: mean(buildings.x), y: mean(buildings.y) };
const tiles = Array.from({ length: grid.width * grid.height }, (_, tile) => ({ x: tile % grid.width, y: Math.floor(tile / grid.width) }))
  .sort((a, b) => Math.abs(a.x - middle.x) + Math.abs(a.y - middle.y) - Math.abs(b.x - middle.x) - Math.abs(b.y - middle.y));
for (const [id, count] of MORE) {
  const kind = content.buildings.find((known) => known.id === id);
  if (kind === undefined) throw new Error(`the content has no ${id}`);
  let left = count;
  let last = "no place by a road";
  // By a road first; a pit or a camp whose ground lies farther off gets a path of its own below.
  for (const roadside of [true, false]) {
    for (const { x, y } of tiles) {
      if (left === 0) break;
      if (roadside && !byRoad(x, y, kind.w, kind.h)) continue;
      const reason = give({ kind: "placeBuilding", building: id, x, y } as Command);
      if (reason === null) left -= 1;
      else last = reason;
    }
  }
  if (left > 0) console.log(`${id}: ${String(left)} not built (${last})`);
}
play(end);

const placed: Record<string, { x: number; y: number }> = {};
for (let slot = 0; slot < buildings.slots; slot++) {
  const id = content.buildings[buildings.kind[slot] ?? -1]?.id;
  if (buildings.alive[slot] === 1 && id !== undefined) placed[id] ??= { x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0 };
}
const file = resolve(values.out);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify({ seed, funds: FUNDS, ticks: sim.view.tick, middle, placed, journal }));
const city = sim.view.city();
console.log(`${file}: ${String(journal.length)} commands, ${String(city.population)} people, ${String(city.funds)} rings, hands ${String(city.employed)} of ${String(city.workforce)}, jobs ${String(city.jobs)}`);
console.log(JSON.stringify(placed));
console.log(JSON.stringify(sim.view.treasury()));
