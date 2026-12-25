// `pnpm --filter @rc/settler upkeep [--seeds 20] [--first-seed 1] [--years 6] [--huts] [--detail]`
// CHECK 1 of docs/planning/m2-build-plan.md: a town of tier 3 pays for itself. --huts plays the
// same town without workshops, --detail prints the years and what stood in the way of each seed.
import { parseArgs } from "node:util";
import { UPKEEP_FROM, hutsPlan, measureUpkeep, upkeepWorld } from "../upkeep";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "20" }, "first-seed": { type: "string", default: "1" }, years: { type: "string", default: "6" },
    huts: { type: "boolean", default: false }, detail: { type: "boolean", default: false },
  },
});
const world = upkeepWorld(await loadWorld("m02_clay_and_reed"));
const plan = values.huts ? hutsPlan(world.plan) : world.plan;
const first = Number(values["first-seed"]);

for (let seed = first; seed < first + Number(values.seeds); seed++) {
  const r = measureUpkeep(world, seed, Number(values.years), plan);
  const makers = r.makers.map((m) => `${m.building} ${String(m.days)}d no carter ${String(m.noCarter)} (${Object.entries(m.idle).filter(([, n]) => n > 0).map(([why, n]) => `${why} ${String(n)}`).join(", ")})`).join("; ");
  console.log(`seed ${String(seed)}: gain in year ${String(r.gainYear)} (unhelped ${String(r.gainYearUnhelped)}); first of tier 3 on day ${String(r.firstHouseDay)} (month ${String(r.firstHouseMonth)}), ${String(UPKEEP_FROM)} in month ${String(r.upkeepFromMonth)}; tax short in ${String(r.shortMonths)} of ${String(r.monthsAfter)} months after (${String(r.taxAfter)} / ${String(r.wagesAfter)}); lowest purse ${String(r.report.lowestFunds)}, ${String(r.longestAtFloor)} months unpaid; residents ${String(r.endResidents)}, of tier 3 ${String(r.endOfTier)} (most ${String(r.mostOfTier)}), purse ${String(r.report.finalFunds)}`);
  console.log(`  ${makers}`);
  const problems = [...r.report.invariantProblems, ...Object.keys(r.report.refusedCommands)];
  if (problems.length > 0) console.log(`  PROBLEMS ${problems.join("; ")}`);
  if (!values.detail) continue;
  console.log(`  short ${r.short.map(([month, people, tax, wages]) => `m${String(month)} ${String(people)}p ${String(tax)}/${String(wages)}`).join(", ")}`);
  console.log(`  steps ${r.report.steps.map((step) => `${step.kind} ${String(step.target)} on day ${String(step.day)}`).join("; ")}`);
  console.log(`  blocked ${JSON.stringify(r.report.blockedRules)}; built ${JSON.stringify(r.report.built.at(-1)?.standing)}`);
  for (const year of r.report.yearly) console.log(`  year ${String(year.year)}: ${String(year.population)} residents, tiers ${year.tiers.join("/")}, purse ${String(year.funds)}, hands ${String(year.employed)}/${String(year.workforce)}, jobs ${String(year.jobs)}, mood ${String(year.mood)}, stored ${String(year.stored)}, plots ${String(year.plots)}, harvested ${String(year.harvested)}, need ${String(year.need)}, flood ${year.flood}, ${JSON.stringify(year.ledger)}`);
  console.log(`  ${r.report.troubles.slice(0, 12).map((t) => `${t.building} ${t.report} ${String(t.days)}d`).join("; ")}`);
}
