// `pnpm --filter @rc/settler purse [--mission m02_clay_and_reed] [--seeds 5] [--years 2]`
// The purse of a town that pays its own way, month by month, as the settler plays it: to hold
// against the paper of docs/planning/campaign-mechanics.md, section 6.3. Months are counted from
// the founding, and every figure but the first is the median over the seeds.
import { parseArgs } from "node:util";
import { runSettler } from "../run";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { mission: { type: "string", default: "m02_clay_and_reed" }, seeds: { type: "string", default: "5" }, years: { type: "string", default: "2" } },
});
const world = await loadWorld(values.mission);
const { calendar } = world.start.content;
const ticksPerMonth = calendar.ticksPerDay * calendar.daysPerMonth;

const runs = Array.from({ length: Number(values.seeds) }, (_, seed) => {
  const { sim, report, log } = runSettler(world, seed + 1, { years: Number(values.years) });
  const first = Math.trunc(sim.view.start.startTick / ticksPerMonth);
  const spent = new Map<number, number>();
  for (const entry of log) {
    if (entry.command === null || entry.applied !== null) continue;
    const month = Math.trunc(entry.tick / ticksPerMonth) - first;
    spent.set(month, (spent.get(month) ?? 0) + 1);
  }
  console.log(`seed ${String(seed + 1)}: lowest purse ${String(report.lowestFunds)}, at the end ${String(report.finalFunds)}, most residents ${String(report.peakPopulation)}, refused commands ${JSON.stringify(report.refusedCommands)}, problems ${String(report.invariantProblems.length)}, built ${JSON.stringify(report.built.at(-1)?.standing)}`);
  console.log(`  steps: ${report.steps.map((step) => `${step.kind} ${String(step.target)} on day ${String(step.day)}`).join("; ")}; houses rose ${String(report.houseRises)}, fell ${String(report.houseFalls)}; blocked ${JSON.stringify(report.blockedRules)}`);
  return sim.view.annals();
});

const median = (list: readonly number[]): number => [...list].sort((a, b) => a - b)[Math.trunc(list.length / 2)] ?? 0;
const months = Math.min(...runs.map((rows) => rows.length));
const names = Object.keys(runs[0]?.[0] ?? {}) as (keyof NonNullable<(typeof runs)[number][number]>)[];
console.table(Array.from({ length: months }, (_, m) => {
  const row: Record<string, number> = { months: m + 1 };
  for (const name of names) row[name] = median(runs.map((rows) => Number(rows[m]?.[name] ?? 0)));
  return row;
}));
