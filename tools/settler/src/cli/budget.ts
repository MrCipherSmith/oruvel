// `pnpm budget [--seeds 3] [--first-seed 1] [--years 9] [--out budget-out]`
//
// The full settler runs of tier 2 (TR-02, TR-10): every mission that has a settler's plan is
// played over a few seeds, and the run fails when
//   - a town does not reach its mission's goals, or breaks a rule of the simulation;
//   - a town peaks above the design's share of a cap: building instances or rendered figures.
// The towns play on after the victory to the end of the last year, which asks more than the
// specification does: a town grows while it is governed on. The peak at the victory is listed too.
// Nine years are enough for the slowest of forty seeds of mission 2 that win at all, in its ninth (day 1,981, seed 3, the
// caravan from Naveth unheard; D_naveth_caravan). It was eight before that caravan: the same seed won on day 1,489.
// A plan may name towns and years of its own (`budgetRuns`): the settler wins mission 3 from five seeds of ten, and later
// (D_mission_3). The limits are the same. --seeds, --first-seed or --years on the command line come before the plan's.
// Writes <out>/budget.json: the verdicts and the whole report of every run. The balance tool
// (`pnpm balance`) is for the bands over many seeds; this is a yes or a no.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadDesignCap } from "@rc/content";
import { budgetOf, budgetText, worstOf } from "../budget";
import { runSettler } from "../run";
import type { RunReport } from "../run";
import { REPO_ROOT, loadWorld, plannedMissions } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string" }, "first-seed": { type: "string" }, years: { type: "string" }, out: { type: "string", default: "budget-out" },
  },
});
const whole = (name: string, text: string, low: number, high: number): number => {
  const value = Number(text);
  if (!Number.isInteger(value) || value < low || value > high) throw new Error(`--${name} must be a whole number from ${String(low)} to ${String(high)}`);
  return value;
};
const seeds = whole("seeds", values.seeds ?? "3", 1, 1000);
const firstSeed = whole("first-seed", values["first-seed"] ?? "1", 0, 0x7fffffff - seeds);
const years = whole("years", values.years ?? "9", 1, 200);

const asked = values.seeds !== undefined || values["first-seed"] !== undefined || values.years !== undefined;

const cap = loadDesignCap();
const missions = [];
const problems: string[] = [];
for (const mission of plannedMissions()) {
  const world = await loadWorld(mission);
  const runs: RunReport[] = [];
  const own = asked ? undefined : world.plan.budgetRuns;
  const played = own?.seeds ?? Array.from({ length: seeds }, (_, index) => firstSeed + index);
  const span = own?.years ?? years;
  console.log(`${mission}: seeds ${played.join(", ")}, ${String(span)} years each`);
  for (const seed of played) {
    const { report } = runSettler(world, seed, { years: span });
    const { peakFigures: figures, peakAtVictory: then } = report;
    runs.push(report);
    console.log(`  seed ${String(seed)}: won on day ${String(report.wonDay)}; ${String(report.peakPopulation)} residents at most; ${String(report.peakBuildings)} building instances; `
      + `${String(figures.all)} figures (${String(figures.townspeople)} townspeople, ${String(figures.walkers)} of walkers, ${String(figures.posts)} at posts)`
      + `${then === null ? "" : `; up to the victory ${String(then.buildings)} and ${String(then.figures)}`}`);
    if (report.wonDay === null) problems.push(`${mission}, seed ${String(seed)}: the goals were not reached in ${String(span)} years`);
    for (const problem of report.invariantProblems) problems.push(`${mission}, seed ${String(seed)}: ${problem}`);
  }
  const budget = budgetOf(worstOf(runs), cap);
  for (const line of budget) {
    console.log(`  ${budgetText(line)}`);
    if (line.over) problems.push(`${mission}: ${budgetText(line)}`);
  }
  missions.push({ mission, contentVersion: world.start.content.dataVersion, budget, seeds: played, years: span, runs });
}
const folder = resolve(REPO_ROOT, values.out);
mkdirSync(folder, { recursive: true });
writeFileSync(resolve(folder, "budget.json"), `${JSON.stringify({ cap, firstSeed, seeds, years, problems, missions }, null, 1)}\n`);
for (const problem of problems) console.log(`PROBLEM ${problem}`);
console.log(`budget test (TR-10): ${problems.length === 0 ? "PASS" : "FAIL"}; written: ${values.out}/budget.json`);
if (problems.length > 0) process.exitCode = 1;
