// `pnpm --filter @rc/settler crown [--case normal] [--seeds 20] [--first-seed 1] [--years 10] [--play-on] [--detail]`
// CHECK 2 of docs/planning/m2-build-plan.md: mission 2 can be won. A case is one of CROWN_VARIANTS
// in plan.ts, or "low-floods": the good plan with a Low flood in its second and its third year.
import { parseArgs } from "node:util";
import { measureCrown } from "../crown";
import { CROWN_VARIANTS, crownVariant } from "../plan";
import { loadWorld, whatIf } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    case: { type: "string", default: "normal" }, seeds: { type: "string", default: "20" }, "first-seed": { type: "string", default: "1" }, years: { type: "string", default: "10" },
    "play-on": { type: "boolean", default: false }, detail: { type: "boolean", default: false }, "what-if": { type: "string" },
  },
});
const world = whatIf(await loadWorld("m02_clay_and_reed"), values["what-if"]);
const low = values.case === "low-floods";
const variant = CROWN_VARIANTS.find((name) => name === values.case);
if (variant === undefined && !low) throw new Error(`no case "${values.case}": ${CROWN_VARIANTS.join(", ")}, low-floods`);
const plan = crownVariant(world.plan, variant ?? "normal");
const first = Number(values["first-seed"]);
const tenths = (value: number | null): string => (value === null ? "-" : (value / 10).toFixed(1));
const won: number[] = [];
let lowest = 0;
let shortMonths = 0;
let monthsAfter = 0;
let without = 0;

for (let seed = first; seed < first + Number(values.seeds); seed++) {
  const r = measureCrown(world, seed, Number(values.years), { plan, playOn: values["play-on"], ...(low ? { floods: [{ year: 2, strength: "low" }, { year: 3, strength: "low" }] } : {}) });
  if (r.wonYearsTenths !== null) won.push(r.wonYearsTenths);
  lowest = Math.min(lowest, r.report.lowestFunds);
  shortMonths += r.shortMonths;
  monthsAfter += r.monthsAfter;
  if (r.shortMonths === 0) without++;
  console.log(`seed ${String(seed)}: ${r.status}, won after ${tenths(r.wonYearsTenths)} years; lowest purse ${String(r.report.lowestFunds)}, ${String(r.longestAtFloor)} months unpaid, tax short ${String(r.shortMonths)}/${String(r.monthsAfter)}; residents ${String(r.endResidents)} (most ${String(r.peakResidents)}, least after 100 ${String(r.lowestAfterHundred)}), best tier ${String(r.endOfBest)} (most ${String(r.mostOfBest)}); idle ${String(r.longestIdle)}d from day ${String(r.longestIdleFromDay)}; purse ${String(r.report.finalFunds)}`);
  console.log(`  goals ${r.report.goals.map((goal) => `${goal.kind} ${String(goal.best)}/${String(goal.atLeast)} on ${String(goal.day)}`).join("; ")}; wave ${r.wave === null ? "none" : `${String(r.wave.came)} of ${String(r.wave.told)}, told on ${String(r.wave.toldDay)}, day ${String(r.wave.cameDay)}`}; orders ${r.orders.map((o) => `y${String(o.year)} ${String(o.sent)}/${String(o.taken)} of ${String(o.asked)} for ${String(o.rings)}`).join(", ")}`);
  console.log(`  knots ${r.knots.map((k) => `${k.knot} from ${String(k.firstMonth)} for ${String(k.months)} (${Object.entries(k.holds).map(([why, n]) => `${why} ${String(n)}`).join(", ")})`).join("; ")}; tax hands short ${String(r.taxHandsShortMonths)}`);
  const problems = [...r.report.invariantProblems, ...Object.keys(r.report.refusedCommands)];
  if (problems.length > 0) console.log(`  PROBLEMS ${problems.join("; ")}`);
  if (!values.detail) continue;
  console.log(`  steps ${r.report.steps.map((step) => `${step.kind} ${String(step.target)} on day ${String(step.day)}`).join("; ")}; blocked ${JSON.stringify(r.report.blockedRules)}`);
  for (const year of r.report.yearly) console.log(`  year ${String(year.year)}: ${String(year.population)} residents in ${String(year.lots)} lots, tiers ${year.tiers.join("/")}, purse ${String(year.funds)}, hands ${String(year.employed)}/${String(year.workforce)}, jobs ${String(year.jobs)}, mood ${String(year.mood)}, stored ${String(year.stored)}, plots ${String(year.plots)}, harvested ${String(year.harvested)}, need ${String(year.need)}, flood ${year.flood}, ${JSON.stringify(year.ledger)}`);
}
won.sort((a, b) => a - b);
const middle = won.length === 0 ? null : ((won[Math.trunc((won.length - 1) / 2)] as number) + (won[Math.trunc(won.length / 2)] as number)) / 2;
console.log(`${values.case}: ${String(won.length)} of ${values.seeds} won, median ${tenths(middle)}, from ${tenths(won[0] ?? null)} to ${tenths(won.at(-1) ?? null)}; lowest purse ${String(lowest)}; tax short in ${String(shortMonths)} of ${String(monthsAfter)} months, never in ${String(without)} seeds`);
