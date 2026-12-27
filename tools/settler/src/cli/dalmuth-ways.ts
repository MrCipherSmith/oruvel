// `pnpm --filter @rc/settler dalmuth-ways [--seeds 1,2,3] [--years 15] [--ways shipped,bridge,dovar,feasts,great,bridge-dovar,bridge-feasts,bridge-brewery,bridge-great] [--out rows.jsonl]`
// What the footbridge, Dovar and the feasts do to a played town of mission 4 (newWays.ts): one line for every town, and with `--out` the
// same as a JSON row added to a file, so that several of these can run side by side.
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { NEW_WAYS, newWayPlan, type NewWay } from "../newWays";
import { runSettler } from "../run";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { seeds: { type: "string", default: "1,2,3,4,5" }, years: { type: "string", default: "15" }, ways: { type: "string", default: NEW_WAYS.join(",") }, out: { type: "string" } },
});
const world = await loadWorld("m04_road_keepers_port");
const { content } = world.start;
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const DAYS = daysPerMonth * months.length;
for (const seed of values.seeds.split(",").map(Number)) for (const way of values.ways.split(",") as NewWay[]) {
  const yearly: { people: number; funds: number; mood: number; river: number; cords: number[]; westPlots: number; plots: number; food: number }[] = [];
  const tally = { small: 0, great: 0, feastRings: 0, sold: 0, bought: 0, kept: 0, broken: 0, bridgeYear: 0 };
  const boons: Record<string, number> = {};
  const cords: number[] = [];
  let mood = 0;
  let days = 0;
  /** The last day looked at: a day on which orders are given is reported more than once. */
  let seen = -1;
  const { report, log } = runSettler(world, seed, {
    years: Number(values.years), plan: newWayPlan(world.plan, way), onStep: (events, view) => {
      for (const event of events) {
        if (event.kind === "feastSet") { tally.feastRings += event.rings; if (event.rings === content.keepers?.feast.great?.rings) tally.great++; else tally.small++; }
        else if (event.kind === "routeTraded") { for (const row of event.sold) tally.sold += row.rings; for (const row of event.bought) tally.bought += row.rings; }
        else if (event.kind === "requestKept") tally.kept++;
        else if (event.kind === "requestBroken") tally.broken++;
      }
      if (view.tick % ticksPerDay !== 0) return;
      const day = view.tick / ticksPerDay;
      if (day === seen) return;
      seen = day;
      mood += view.city().mood;
      days++;
      for (const { keeper, bond: tied, boons: list } of view.mission.keepers()) {
        cords[keeper] = tied;
        for (const boon of list) if (boon.active) boons[boon.what] ??= Math.trunc(day / DAYS) + 1;
      }
      if (day % DAYS !== 0) return;
      const b = view.buildings;
      let [plots, westPlots, food] = [0, 0, 0];
      const { width, layers } = view.grid;
      const river = content.terrain.findIndex(({ id }) => id === "river");
      for (let i = 0; i < b.slots; i++) {
        if (b.alive[i] !== 1) continue;
        content.goods.forEach((good, g) => { if (good.category === "food") food += b.stock(i, g); });
        if (content.buildings[b.kind[i] ?? -1]?.plot == null) continue;
        plots++;
        // On the other bank: the river lies between the plot and the town, which stands to the east.
        let west = false;
        for (let x = b.x[i] ?? 0; x < width; x++) if (layers.terrain[(b.y[i] ?? 0) * width + x] === river) { west = true; break; }
        if (west) westPlots++;
      }
      yearly.push({ people: view.city().population, funds: view.funds, mood: Math.round(mood / days), river: view.goals().find(({ kind }) => kind === "strand")?.current ?? 0, cords: [...cords], westPlots, plots, food });
      [mood, days] = [0, 0];
    },
  });
  for (const { rule, applied, command, tick } of log) if (rule === "bridge" && applied === null && command?.kind === "placeRoad" && command.road !== world.plan.road) tally.bridgeYear = Math.trunc(tick / ticksPerDay / DAYS) + 1;
  const row = {
    seed, way, won: report.wonDay === null ? null : Number((report.wonDay / DAYS).toFixed(1)), peak: report.peakPopulation, lowest: report.lowestFunds, ...tally, boons,
    goals: report.goals.map(({ kind, best }) => `${kind} ${String(best)}`).join(", "), problems: report.invariantProblems, yearly,
  };
  if (values.out !== undefined) appendFileSync(values.out, `${JSON.stringify(row)}\n`);
  const last = yearly.at(-1);
  console.log(`seed ${String(seed)} ${way}: won ${String(row.won)}, peak ${String(row.peak)}, feasts ${String(tally.small)}+${String(tally.great)} for ${String(tally.feastRings)}, bridge y${String(tally.bridgeYear)}, west ${String(last?.westPlots)}/${String(last?.plots)}, cords ${String(last?.cords)}, boons ${JSON.stringify(boons)}; ${row.goals}`);
}
