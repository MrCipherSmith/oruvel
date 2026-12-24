// `pnpm balance [--seeds 20] [--years 6] [--first-seed 1] [--mission m01_first_furrow] [--out balance-out]`
//
// Plays the settler over many seeds and writes, into the output folder:
//   m01.csv, m01.json    everything measured; byte-identical for the same options and code
//   m01.timing.csv       step times, which differ from run to run
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { balanceCsv, band, printSummary, summarise, timingCsv, totals } from "../report";
import type { TimedSeed } from "../report";
import { runSettler } from "../run";
import type { RunReport } from "../run";
import { DEFAULT_MISSION, REPO_ROOT, loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "20" }, years: { type: "string", default: "6" }, "first-seed": { type: "string", default: "1" },
    mission: { type: "string", default: DEFAULT_MISSION }, out: { type: "string", default: "balance-out" },
  },
});
const whole = (name: string, text: string, low: number, high: number): number => {
  const value = Number(text);
  if (!Number.isInteger(value) || value < low || value > high) throw new Error(`--${name} must be a whole number from ${String(low)} to ${String(high)}`);
  return value;
};
const seeds = whole("seeds", values.seeds, 1, 10000);
const years = whole("years", values.years, 1, 200);
const firstSeed = whole("first-seed", values["first-seed"], 0, 0x7fffffff - seeds);

const world = loadWorld(values.mission);
const calendar = world.start.content.calendar;
const reports: RunReport[] = [];
const timings: TimedSeed[] = [];
for (let seed = firstSeed; seed < firstSeed + seeds; seed++) {
  const { report, timing } = runSettler(world, seed, { years, clock: () => performance.now() });
  reports.push(report);
  timings.push({ seed, timing });
  console.log(`seed ${String(seed)}: goals on day ${report.goals.map((g) => String(g.day)).join(", ")}; all at once ${String(report.wonDay)}; `
    + `${String(report.yearly.at(-1)?.population)} residents; hash ${report.hash}; ${timing?.meanStepMs.toFixed(3) ?? "-"} ms a step`);
}

const lines = summarise(reports, calendar.daysPerMonth * calendar.months.length);
const refusals = totals(reports, (r) => r.refusedPlaces);
const blockedRules = totals(reports, (r) => r.blockedRules);
const folder = resolve(REPO_ROOT, values.out);
const name = values.mission.split("_")[0] as string;
mkdirSync(folder, { recursive: true });
writeFileSync(resolve(folder, `${name}.csv`), balanceCsv(reports));
writeFileSync(resolve(folder, `${name}.json`), `${JSON.stringify({
  mission: values.mission, contentVersion: world.start.content.dataVersion, firstSeed, seeds, years, summary: lines, refusedPlaces: refusals, blockedRules, runs: reports,
}, null, 1)}\n`);
writeFileSync(resolve(folder, `${name}.timing.csv`), timingCsv(timings));

console.log(`\n${values.mission}: ${String(seeds)} seeds, ${String(years)} years each\n`);
console.log(printSummary(lines));
console.log("\nplaces the view refused, by reason (all seeds)");
for (const [reason, count] of refusals.slice(0, 10)) console.log(`  ${String(count).padStart(7)}  ${reason}`);
console.log("wishes that stayed blocked, by rule and reason (all seeds)");
for (const [reason, count] of blockedRules.slice(0, 10)) console.log(`  ${String(count).padStart(7)}  ${reason}`);
const mean = band(timings.flatMap(({ timing }) => (timing === null ? [] : [timing.meanStepMs])));
if (mean !== null) console.log(`\nmean step time in ms (min, median, max over seeds): ${mean.min.toFixed(3)}, ${mean.median.toFixed(3)}, ${mean.max.toFixed(3)}`);
console.log(`written: ${values.out}/${name}.csv, ${name}.json, ${name}.timing.csv`);
