// `pnpm --filter @rc/settler probes`
// The demonstrations behind docs/playtest/headless-round-1.md: the settler under forced
// flood strengths and with altered plans, and a few direct questions to the simulation.
// Everything goes through the public API; every line names its seed and tick.
import { roadDragPath, createSim } from "@rc/sim-core";
import type { SettlerPlan } from "../plan";
import { band } from "../report";
import { runSettler } from "../run";
import type { RunReport } from "../run";
import { loadWorld } from "../world";
import type { World } from "../world";

const world = await loadWorld();
const { content, map, mission } = world.start;
const YEARS = 6;
const SEEDS = [1, 2, 3, 4, 5];
const middle = (values: readonly number[]): number => band(values)?.median ?? 0;

function sweep(label: string, on: World, plan: SettlerPlan = world.plan): RunReport[] {
  const reports = SEEDS.map((seed) => runSettler(on, seed, { years: YEARS, plan, told: mission }).report);
  const goal = (i: number): number[] => reports.flatMap((r) => (r.goals[i]?.day === null || r.goals[i] === undefined ? [] : [r.goals[i].day as number]));
  const won = reports.flatMap((r) => (r.wonDay === null ? [] : [r.wonDay]));
  const last = reports.map((r) => r.yearly[YEARS - 1]);
  console.log(`${label.padEnd(34)} won ${String(won.length)}/${String(SEEDS.length)} median day ${won.length === 0 ? "-" : String(middle(won))}`
    + ` | population goal ${String(goal(0).length)}/5, store goal ${String(goal(1).length)}/5`
    + ` | y${String(YEARS)} residents ${String(middle(last.map((y) => y?.population ?? 0)))}, stored ${String(middle(last.map((y) => y?.stored ?? 0)))}, surplus ${String(middle(last.map((y) => y?.surplus ?? 0)))}`
    + ` | falls ${String(reports.reduce((s, r) => s + r.houseFalls, 0))}, stranded ${String(reports.reduce((s, r) => s + r.stranded.length, 0))}`);
  return reports;
}

console.log(`A. the same flood every year, seeds ${SEEDS.join(" ")}, ${String(YEARS)} years`);
content.flood.strengths.forEach((strength, s) => {
  const forced = { ...mission, firstFloodStrength: s, floodWeights: content.flood.strengths.map((_, i) => (i === s ? 1 : 0)) };
  // The settler is told the mission's own weights, so it is not warned and draws its plots as in the sweep.
  const reports = sweep(`flood ${strength.id}`, { ...world, start: { ...world.start, mission: forced } });
  const full = reports.flatMap((r) => r.harvests.filter((h) => h.staffingPermille >= 980 && h.year > 1));
  console.log(`    fully staffed 4x4 harvests from year 2: ${String(full.length)}, median ${String(middle(full.map((h) => h.units)))} units at ${String(middle(full.map((h) => h.fertilityPermille)))} permille fertility`);
});

console.log("\nB. altered build plans on the mission's own floods");
sweep("plan as shipped", world);
sweep("no road to the entry", world, { ...world.plan, site: { ...world.plan.site, roadFromEntry: false } });
for (const vacancyBelow of [24, 48]) sweep(`lots while under ${String(vacancyBelow)} places free`, world, { ...world.plan, lots: { ...world.plan.lots, vacancyBelow } });
for (const plots of [4, 6, 8]) {
  const reports = sweep(`${String(plots)} plots on day 1`, world, { ...world.plan, plots: { ...world.plan.plots, atStart: plots } });
  for (const r of reports) {
    for (const s of r.stranded.slice(0, 1)) console.log(`    seed ${String(r.seed)}: ${String(s.units)} units left on the plot at ${s.at.join(",")} at tick ${String(s.tick)}; stored at the end of year 1: ${String(r.yearly[0]?.stored)}`);
  }
}

{
  // The sweep never sees a fire, because its posts watch every house. Without posts:
  const reports = sweep("no watch post at all", world, { ...world.plan, services: { ...world.plan.services, firstPostAtResidents: 100000 } });
  for (const r of reports) {
    const f = r.fires;
    console.log(`    seed ${String(r.seed)}: ${String(f.marked)} marked, ${String(f.started)} fires (${String(f.spread)} spread), ${String(f.putOut)} put out, ${String(f.burnt)} burnt, ${String(f.rebuilt)} rebuilt;`
      + ` repairs ${String(r.yearly.reduce((sum, y) => sum + (y.ledger["repairs"] ?? 0), 0))} rings, lowest purse ${String(r.lowestFunds)}`);
  }
}

console.log("\nC. direct questions, seed 1");
{
  const sim = createSim(content, map, mission, 1);
  const date = sim.view.date();
  console.log(`start date: month ${content.calendar.months[date.monthIndex]?.id ?? "?"}, day ${String(date.dayIndex + 1)}; the mission file says ${content.calendar.months[mission.startMonth]?.id ?? "?"}, day ${String(mission.startDay + 1)}`);
}
{
  const sim = createSim(content, map, mission, 1);
  let accepted = 0;
  for (let y = 10; y < 90; y += 4) {
    for (let x = 50; x < 80; x += 3) {
      if (sim.view.canPlaceBuilding("granary", x, y) !== null) continue;
      sim.enqueue({ kind: "placeBuilding", building: "granary", x, y });
      if (sim.applyCommands().rejected.length === 0) accepted++;
    }
  }
  const low = sim.view.funds;
  const reason = sim.view.canPlaceBuilding("granary", 47, 90);
  while (sim.view.tick < sim.view.start.startTick + 4 * 240 * 40) sim.step();
  console.log(`debt: ${String(accepted)} granaries accepted at tick 0, purse ${String(low)}, the next one answers ${String(reason)}; after 4 years the purse is ${String(sim.view.funds)}, ${String(sim.view.city().population)} residents`);
}
{
  const sim = createSim(content, map, mission, 1);
  sim.enqueue({ kind: "placeRoad", road: "road_dirt", path: roadDragPath(46, 20, 59, 20, false) });
  sim.enqueue({ kind: "placeLots", building: "house_lot", x0: 52, y0: 18, x1: 57, y1: 19 });
  sim.enqueue({ kind: "placeBuilding", building: "food_stall", x: 60, y: 26 });
  const refused = sim.applyCommands().rejected.map((r) => r.reason);
  while (sim.view.tick < sim.view.start.startTick + 240 * 40) sim.step();
  const at = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[26 * sim.view.grid.width + 60] ?? -1);
  console.log(`stall five tiles from any road: refusals [${refused.join(", ")}]; after a year it reports ${String(sim.view.buildings.report(at))}, staff ${String(sim.view.buildings.workers(at))}, unemployed ${String(sim.view.city().workforce - sim.view.city().employed)}`);
}
{
  // Where can a house get water at all?
  const sim = createSim(content, map, mission, 1);
  const wet = sim.view.groundwater();
  const { width } = sim.view.grid;
  const row = 20;
  let plain = -1;
  let last = -1;
  for (let x = 0; x < width; x++) {
    if (content.terrain[sim.view.grid.layers.terrain[row * width + x] ?? -1]?.id === "floodplain") plain = x;
    if (wet[row * width + x] === 1) last = x;
  }
  console.log(`row ${String(row)}: plain ends at column ${String(plain)}, last well tile ${String(last)}, a well there serves houses that touch column ${String(last + (content.buildings.find((b) => b.id === "well")?.water?.radius ?? 0))}`);
}
