// `pnpm --filter @rc/settler keepers [--seeds 1,2,3] [--years 9] [--budget 28] [--none] [--last] [--each 300] [--at 200] [--detail]`
// How many of the residents the shrines of the Keepers reach (D_keepers), by the size of the town and
// the number of shrines of one Keeper; and what they cost. `--none` plays the same town without a shrine; `--last`
// leaves the shrines where the order of the data has them, behind nearly all other work.
import { parseArgs } from "node:util";
import { SHRINE_PLAN, keepersWorld, measureKeepers, rawKeepersContent, shrinePlan } from "../keepers";
import type { TendedYear } from "../keepers";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "1,2,3" }, years: { type: "string", default: "9" }, budget: { type: "string", default: "28" }, none: { type: "boolean", default: false }, last: { type: "boolean", default: false },
    each: { type: "string", default: String(SHRINE_PLAN.residentsEach) }, at: { type: "string", default: String(SHRINE_PLAN.atResidents) }, detail: { type: "boolean", default: false },
  },
});
const stepBudget = Number(values.budget);
// A day after a full round, as for every post: budget / 4 tiles a day, out and back.
const world = await keepersWorld(rawKeepersContent({ patrol: { walker: "shrine_keeper", intervalDays: Math.ceil(stepBudget / 2) + 1, stepBudget } }));
const plan = shrinePlan(world.plan, values.none ? null : { ...SHRINE_PLAN, atResidents: Number(values.at), residentsEach: Number(values.each) }, !values.last);

const SIZES = [[100, 249], [250, 349], [350, 449], [450, 549], [550, 649], [650, 800]] as const;
const all: TendedYear[] = [];
const { content } = world.start;
const name = (keeper: number): string => content.keepers?.keepers[keeper]?.id ?? "";
const share = ({ served, all: people }: { readonly served: number; readonly all: number }): string => (people === 0 ? "0" : ((100 * served) / people).toFixed(0));
for (const seed of values.seeds.split(",").map(Number)) {
  const { report, months, years } = measureKeepers(world, seed, Number(values.years), plan);
  const last = months.at(-1);
  const won = report.goals.every((goal) => goal.day !== null) ? `won on day ${String(Math.max(...report.goals.map((goal) => goal.day ?? 0)))}` : "not won";
  console.log(`seed ${String(seed)}: ${String(last?.residents)} residents, lowest purse ${String(report.lowestFunds)}, purse at the end ${String(report.finalFunds)}, ${won}`);
  if (values.detail) {
    for (const row of months) console.log(`  month ${String(row.month)}: ${String(row.residents)} residents in ${String(row.houses)} houses, purse ${String(row.funds)}, ${row.keepers.map((k) => `${name(k.keeper)} ${String(k.manned)} of ${String(k.shrines)} shrines manned, ${share(k.now)} %`).join("; ")}`);
    for (const row of years) console.log(`  after month ${String(row.month)}, ${name(row.keeper)}: ${row.percent.toFixed(0)} % of ${String(row.residents)} residents, ${row.enough ? "tended" : "not tended"}`);
  }
  all.push(...years);
}
console.log(`\na Keeper's months together, in percent of the residents, by the shrines of that Keeper that stood all the time (${String(stepBudget)} steps)`);
console.table(SIZES.flatMap(([from, to]) => [1, 2, 3].flatMap((shrines) => (content.keepers?.keepers ?? []).flatMap((_, keeper) => {
  const rows = all.filter((row) => row.keeper === keeper && row.shrines === shrines && row.residents >= from && row.residents <= to);
  if (rows.length === 0) return [];
  const percents = rows.map((row) => Math.round(row.percent)).sort((p, q) => p - q);
  return [{
    residents: `${String(from)} to ${String(to)}`, shrines, keeper: name(keeper), years: rows.length, lowest: percents[0], middle: percents[percents.length >> 1],
    tended: `${String(rows.filter((row) => row.enough).length)} of ${String(rows.length)}`, "years with a month without hands": rows.filter((row) => row.bare > 0).length,
  }];
}))));
