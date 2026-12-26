// `pnpm --filter @rc/settler great [--mission m03_keepers_hill] [--seeds 10] [--first-seed 1] [--years 14] [--play-on] [--detail] [--plan file.json] [--what-if '{"…":…}']`
// Can a mission of great works be won (D_mission_3)? One line a seed: the victory, the day of every goal, how the thin year went, the
// stages of the monument, the longest hunger, the lowest purse. --plan lays the fields of a file over the mission's own plan.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { measureCrown } from "../crown";
import { parsePlan } from "../plan";
import { loadWorld, whatIf } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    mission: { type: "string", default: "m03_keepers_hill" }, seeds: { type: "string", default: "10" }, "first-seed": { type: "string", default: "1" }, years: { type: "string", default: "14" },
    "play-on": { type: "boolean", default: false }, detail: { type: "boolean", default: false }, plan: { type: "string" }, "what-if": { type: "string" },
  },
});
const world = whatIf(await loadWorld(values.mission), values["what-if"]);
const plan = values.plan === undefined ? world.plan : parsePlan({ ...world.plan, ...(JSON.parse(readFileSync(values.plan, "utf8")) as object) });
const { calendar, goods } = world.start.content;
const YEAR = calendar.daysPerMonth * calendar.months.length;
const years = (day: number | null): string => (day === null ? "-" : ((day + 1) / YEAR).toFixed(1));
const won: number[] = [];
const first = Number(values["first-seed"]);
for (let seed = first; seed < first + Number(values.seeds); seed++) {
  const r = measureCrown(world, seed, Number(values.years), { plan, playOn: values["play-on"] });
  const { report } = r;
  if (report.wonDay !== null) won.push(report.wonDay);
  console.log(`seed ${String(seed)}: ${r.status} ${years(report.wonDay)}; goals ${report.goals.map((goal) => `${goal.kind} ${String(goal.best)}/${String(goal.atLeast)} at ${years(goal.day)}`).join(", ")}; stages ${r.stages.map((day) => years(day)).join(" ")}; thin year ${r.lowYear.join(" ") || "none"}; hunger ${String(r.hungerMonths)}; lowest purse ${String(report.lowestFunds)}, debt ${r.debts.join("+") || "0"}; residents ${String(r.endResidents)} (most ${String(r.peakResidents)})`);
  const problems = [...report.invariantProblems, ...Object.entries(report.refusedCommands).map(([why, n]) => `${why} ${String(n)}`)];
  if (problems.length > 0) console.log(`  PROBLEMS ${problems.join("; ")}`);
  if (!values.detail) continue;
  console.log(`  blocked ${JSON.stringify(report.blockedRules)}`);
  console.log(`  knots ${r.knots.map((k) => `${k.knot} from ${String(k.firstMonth)} for ${String(k.months)} (${Object.entries(k.holds).map(([why, n]) => `${why} ${String(n)}`).join(", ")})`).join("; ")}`);
  for (const year of report.yearly) console.log(`  y${String(year.year)} ${year.flood}: ${String(year.population)} in ${String(year.lots)} lots, tiers ${year.tiers.join("/")}, purse ${String(year.funds)}, hands ${String(year.employed)}/${String(year.workforce)} for ${String(year.jobs)}, mood ${String(year.mood)}, stored ${String(year.stored)}, plots ${String(year.plots)}, harvested ${String(year.harvested)}, need ${String(year.need)}`);
  console.log(`  standing ${JSON.stringify(r.standing)}; stores ${goods.map((good, i) => `${good.id} ${String(r.stores[i] ?? 0)}`).filter((row) => !row.endsWith(" 0")).join(", ")}`);
}
won.sort((a, b) => a - b);
const middle = won.length === 0 ? null : Math.trunc(((won[Math.trunc((won.length - 1) / 2)] as number) + (won[Math.trunc(won.length / 2)] as number)) / 2);
console.log(`won ${String(won.length)} of ${values.seeds}, median ${years(middle)}, from ${years(won[0] ?? null)} to ${years(won.at(-1) ?? null)}`);
