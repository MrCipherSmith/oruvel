// `pnpm --filter @rc/settler owner-session [--seed 1] [--years 2] [--events]`
// The demonstrations behind docs/playtest/owner-session-1.md: a town like the one the owner
// built in the live game (streets that do not start at the entry tile, twenty house lots,
// granaries, stalls and watch posts, no harvest), with and without wells and plots, and the
// questions the session raised: do families need a road from the entry, why do residents
// leave, after how long, and what keeps them. Everything goes through the public API; a
// city begins at the mission's start date, as the game's does.
import { parseArgs } from "node:util";
import { createSim, roadDragPath } from "@rc/sim-core";
import type { Command, Sim, SimEvent } from "@rc/sim-core";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { seed: { type: "string", default: "1" }, years: { type: "string", default: "2" }, events: { type: "boolean", default: false } },
});
const SEED = Number(values.seed);
const YEARS = Number(values.years);

const world = await loadWorld();
const { content, map, mission } = world.start;
const calendar = content.calendar;
const TICKS_PER_DAY = calendar.ticksPerDay;
const TICKS_PER_MONTH = TICKS_PER_DAY * calendar.daysPerMonth;
const TICKS_PER_YEAR = TICKS_PER_MONTH * calendar.months.length;
const START_TICK = (((mission.startYear - 1) * calendar.months.length + mission.startMonth) * calendar.daysPerMonth + mission.startDay) * TICKS_PER_DAY;

interface Town {
  readonly label: string;
  readonly commands: readonly Command[];
}

const road = (x0: number, y0: number, x1: number, y1: number): Command => ({ kind: "placeRoad", road: "road_dirt", path: roadDragPath(x0, y0, x1, y1, false) });
const lots = (x0: number, y0: number, x1: number, y1: number): Command => ({ kind: "placeLots", building: "house_lot", x0, y0, x1, y1 });
const one = (building: string, x: number, y: number): Command => ({ kind: "placeBuilding", building, x, y });
const plot = (x0: number, y0: number, x1: number, y1: number): Command => ({ kind: "placePlot", building: "flood_plot", x0, y0, x1, y1 });

// Two streets (rows 20 and 26) joined by a road down column 60, twenty lots, two granaries,
// five stalls, two watch posts: 28 jobs. `fromEdge` says where the column road begins.
const streets = (fromY: number): Command[] => [road(60, fromY, 60, 26), road(46, 20, 60, 20), road(46, 26, 60, 26)];
const TOWN: Command[] = [
  lots(48, 18, 59, 19), lots(48, 21, 57, 22), lots(48, 24, 57, 25), lots(48, 27, 55, 28),
  one("granary", 61, 21), one("granary", 61, 24),
  one("food_stall", 61, 10), one("food_stall", 61, 12), one("food_stall", 61, 14), one("food_stall", 61, 16), one("food_stall", 61, 18),
  one("watch_post", 59, 10), one("watch_post", 59, 14),
];
const WELL_PART = [one("well", 47, 23)];
const WELLS_ALL = [one("well", 50, 23), one("well", 54, 23), one("well", 53, 17)];
const PLOTS = [road(40, 20, 46, 20), plot(40, 16, 43, 19), plot(40, 21, 43, 24), plot(36, 16, 39, 19), plot(36, 21, 39, 24)];

const TOWNS: Town[] = [
  { label: "A. the owner's town: road from the edge at 60,0 (the entry is 72,0), no well, no plot", commands: [...streets(0), ...TOWN] },
  { label: "B. as A, one well that reaches a part of the lots", commands: [...streets(0), ...TOWN, ...WELL_PART] },
  { label: "C. as A, wells that reach every lot", commands: [...streets(0), ...TOWN, ...WELLS_ALL] },
  { label: "D. as C, four flood plots of 4x4", commands: [...streets(0), ...TOWN, ...WELLS_ALL, ...PLOTS] },
  { label: "E. as D, the road does not reach any edge (begins at 60,8)", commands: [...streets(8), ...TOWN, ...WELLS_ALL, ...PLOTS] },
  { label: "F. as D, and a road from the entry tile 72,0 to the street", commands: [road(72, 0, 72, 8), road(60, 8, 72, 8), ...streets(8), ...TOWN, ...WELLS_ALL, ...PLOTS] },
];

const dayOf = (tick: number): number => Math.floor((tick - START_TICK) / TICKS_PER_DAY);

function found(town: Town): Sim {
  const sim = createSim(content, map, mission, SEED);
  while (sim.view.tick < START_TICK) sim.step();
  for (const command of town.commands) sim.enqueue(command);
  const refused = sim.applyCommands().rejected;
  for (const r of refused) console.log(`  REFUSED ${r.commandKind} at ${String(r.x)},${String(r.y)}: ${r.reason}`);
  return sim;
}

function play(town: Town): void {
  console.log(`\n${town.label}`);
  const sim = found(town);
  const view = sim.view;
  const kinds: Record<string, number> = {};
  for (let s = 0; s < view.buildings.slots; s++) {
    const id = view.buildings.alive[s] === 1 ? content.buildings[view.buildings.kind[s] ?? -1]?.id : undefined;
    if (id !== undefined) kinds[id] = (kinds[id] ?? 0) + 1;
  }
  console.log(`  placed at tick ${String(view.tick)}: ${Object.entries(kinds).map(([id, n]) => `${String(n)} ${id}`).join(", ")}; ${String(view.funds)} rings left`);
  let arrivals = 0;
  let arrived = 0;
  let departures = 0;
  let left = 0;
  let abandoned = 0;
  let falls = 0;
  let rises = 0;
  let firstArrival = -1;
  let firstAbandon = -1;
  let firstStored = -1;
  let councilGrain = -1;
  const settledAt = new Map<number, number>();
  const stays: number[] = [];
  const months: string[] = [];
  const end = START_TICK + YEARS * TICKS_PER_YEAR;
  const say = (text: string): void => {
    if (values.events) console.log(`    day ${String(dayOf(view.tick))} (tick ${String(view.tick)}): ${text}`);
  };
  const note = (event: SimEvent): void => {
    switch (event.kind) {
      case "residentsChanged":
        if (event.change > 0) {
          arrivals += 1;
          arrived += event.change;
          if (firstArrival < 0) firstArrival = dayOf(view.tick);
          if (!settledAt.has(event.id)) settledAt.set(event.id, view.tick);
          say(`a family of ${String(event.change)} settled in house ${String(event.id)}`);
        } else {
          departures += 1;
          left -= event.change;
          say(`${String(-event.change)} left house ${String(event.id)}`);
        }
        break;
      case "houseAbandoned": {
        abandoned += 1;
        if (firstAbandon < 0) firstAbandon = dayOf(view.tick);
        const since = settledAt.get(event.id);
        if (since !== undefined) stays.push(Math.round((view.tick - since) / TICKS_PER_DAY));
        settledAt.delete(event.id);
        say(`house ${String(event.id)} was abandoned: neither water nor food for ${String(content.housing.abandonMonths)} monthly checks`);
        break;
      }
      case "houseTierChanged":
        if (event.tier > event.previous) rises += 1; else falls += 1;
        say(`house ${String(event.id)} went from tier ${String(event.previous + 1)} to tier ${String(event.tier + 1)}`);
        break;
      case "plotHarvested":
        say(`plot ${String(event.id)} was cut: ${String(event.amount)} units`);
        break;
      case "councilGrain":
        // The Council's grain is reported as stored too; the line below is about the town's own first load.
        councilGrain = event.amount;
        break;
      case "goodsStored":
        if (councilGrain === event.amount) {
          councilGrain = -1;
          break;
        }
        if (firstStored < 0) firstStored = dayOf(view.tick);
        break;
      default:
    }
  };
  while (view.tick < end) {
    for (const event of sim.step().events) note(event);
    if ((view.tick - START_TICK) % TICKS_PER_MONTH === 0) {
      const city = view.city();
      months.push(`${String(city.population)}/${String(city.mood)}`);
    }
  }
  const city = view.city();
  let withWater = 0;
  let houses = 0;
  let noWay = 0;
  for (let s = 0; s < view.buildings.slots; s++) {
    const house = view.buildings.alive[s] === 1 ? view.house(s) : null;
    if (house === null) continue;
    houses += 1;
    if (house.waterLevel > 0) withWater += 1;
    if (view.buildings.report(s) === "report.route.none") noWay += 1;
  }
  stays.sort((a, b) => a - b);
  console.log(`  residents/mood at the end of each month: ${months.join(" ")}`);
  console.log(`  first family settled on day ${String(firstArrival)}; families settled ${String(arrivals)} (${String(arrived)} people); departures ${String(departures)} (${String(left)} people)`);
  console.log(`  houses abandoned ${String(abandoned)}, first on day ${String(firstAbandon)}; days from settling to abandonment: ${stays.length === 0 ? "-" : `${String(stays[0])} to ${String(stays[stays.length - 1])}, median ${String(stays[stays.length >> 1])}`}`);
  console.log(`  tier rises ${String(rises)}, falls ${String(falls)}; first goods in a store on day ${String(firstStored)}`);
  console.log(`  end of year ${String(YEARS)}: ${String(city.population)} residents in ${String(houses)} lots (${String(withWater)} with water, ${String(noWay)} report no way), mood ${String(city.mood)} (base ${String(city.moodBase)}, work ${String(city.moodWork)}, food ${String(city.moodFood)}, water ${String(city.moodWater)}), ${String(city.employed)} of ${String(city.workforce)} at work, ${String(city.jobs)} jobs`);
}

console.log(`mission ${mission.id}, seed ${String(SEED)}, ${String(YEARS)} years from tick ${String(START_TICK)} (day 0); a day is ${String(TICKS_PER_DAY)} ticks, a month ${String(calendar.daysPerMonth)} days`);
console.log(`entry tile ${String(createSim(content, map, mission, SEED).view.entryTile % map.width)},${String(Math.floor(createSim(content, map, mission, SEED).view.entryTile / map.width))}`);
for (const town of TOWNS) play(town);

// ---- Direct questions ----
console.log("\nG. is there a way for a family from the entry to a lot, with and without roads?");
{
  const sim = found({ label: "", commands: [...streets(8), ...TOWN] });
  const entry = sim.view.entryTile;
  const ex = entry % map.width;
  const ey = Math.floor(entry / map.width);
  const overLand = sim.view.route(ex, ey, 60, 8, true);
  const byRoad = sim.view.route(ex, ey, 60, 8, false);
  console.log(`  from the entry ${String(ex)},${String(ey)} to the road end 60,8: across open ground ${overLand.reason ?? `${String(overLand.steps)} steps`}; along roads only ${byRoad.reason ?? `${String(byRoad.steps)} steps`}`);
}
console.log("\nH. a house at the lowest tier: what the view says in the month before it is abandoned (town A)");
{
  const sim = found(TOWNS[0] as Town);
  const view = sim.view;
  let watched = -1;
  let settledTick = -1;
  for (;;) {
    const events = sim.step().events;
    for (const event of events) {
      if (event.kind === "residentsChanged" && event.change > 0 && watched < 0) {
        watched = event.id;
        settledTick = view.tick;
      }
      if (event.kind === "houseAbandoned" && event.id === watched) {
        console.log(`  house ${String(watched)}: settled at tick ${String(settledTick)} (day ${String(dayOf(settledTick))}), abandoned at tick ${String(view.tick)} (day ${String(dayOf(view.tick))})`);
        watched = -2;
      }
    }
    if (watched === -2 || view.tick > START_TICK + TICKS_PER_YEAR) break;
    if (watched >= 0 && (view.tick - settledTick) % TICKS_PER_MONTH === 0) {
      const slot = view.buildings.slotOf(watched);
      const house = view.house(slot);
      console.log(`  tick ${String(view.tick)}: tier ${String((house?.tier ?? 0) + 1)}, residents ${String(house?.residents)}, warning ${String(house?.warning)}, failingNeed ${String(house?.failingNeed)}, needs of the tier [${(house?.needs ?? []).map((n) => `${n.need}:${String(n.met)}`).join(", ")}], water ${String(house?.waterLevel)}, larder ${JSON.stringify(house?.larder)}, report ${String(view.buildings.report(slot))}, city mood ${String(view.city().mood)}`);
    }
  }
}
console.log("\nI. lots marked on the second day of a month instead of the first (town C): when does the first family set out?");
for (const waitDays of [0, 1, 12]) {
  const sim = createSim(content, map, mission, SEED);
  while (sim.view.tick < START_TICK + waitDays * TICKS_PER_DAY) sim.step();
  for (const command of (TOWNS[2] as Town).commands) sim.enqueue(command);
  sim.applyCommands();
  const placed = sim.view.tick;
  let setOut = -1;
  let settled = -1;
  while (settled < 0 && sim.view.tick < START_TICK + 3 * TICKS_PER_MONTH) {
    for (const event of sim.step().events) {
      if (event.kind === "walkerSpawned" && content.walkers.kinds[event.walker]?.id === content.walkers.kinds[content.housing.migrationArriveWalker]?.id && setOut < 0) setOut = sim.view.tick;
      if (event.kind === "residentsChanged" && event.change > 0) settled = sim.view.tick;
    }
  }
  console.log(`  placed on day ${String(dayOf(placed))} (tick ${String(placed)}): the first family sets out on day ${String(dayOf(setOut))} (tick ${String(setOut)}), ${String(Math.round((setOut - placed) / TICKS_PER_DAY))} days later, and settles on day ${String(dayOf(settled))}`);
}
console.log("\nJ. town D, year 1: where the first harvest goes");
{
  const sim = found(TOWNS[3] as Town);
  const view = sim.view;
  const barley = content.goods.findIndex((good) => good.id === "barley");
  const look = (): string => {
    const parts: string[] = [];
    for (let s = 0; s < view.buildings.slots; s++) {
      if (view.buildings.alive[s] !== 1) continue;
      const kind = content.buildings[view.buildings.kind[s] ?? -1];
      if (kind === undefined || (kind.role !== "farm_plot" && kind.role !== "storage" && kind.role !== "vendor")) continue;
      parts.push(`${kind.id}@${String(view.buildings.x[s])},${String(view.buildings.y[s])} staff ${String(view.buildings.workers(s))}/${String(view.buildings.workersNeeded(s))} holds ${String(view.buildings.stock(s, barley))} says ${String(view.buildings.report(s))}`);
    }
    const city = view.city();
    return `${String(city.population)} residents, ${String(city.employed)} of ${String(city.workforce)} at work, ${String(city.jobs)} jobs\n      ${parts.join("\n      ")}`;
  };
  for (const day of [60, 100, 130, 200]) {
    while (view.tick < START_TICK + day * TICKS_PER_DAY) sim.step();
    console.log(`  day ${String(day)} (tick ${String(view.tick)}): ${look()}`);
  }
}
