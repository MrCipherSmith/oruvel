// `pnpm --filter @rc/settler crown [--case normal] [--seeds 20] [--first-seed 1] [--years 10] [--play-on] [--detail]
//          [--trade off|need|button|load|wares|grain|strip] [--no-caravan | --barley-only | --buys baskets=5,pottery=6] [--short]`
// CHECK 2 of docs/planning/m2-build-plan.md: mission 2 can be won. A case is one of CROWN_VARIANTS
// in plan.ts, or "low-floods": the good plan with a Low flood in its second and its third year.
// --trade: what the settler buys of Naveth's caravan (trade.ts; decision D_naveth_caravan); without it nobody trades. --no-caravan: none comes. --barley-only: it buys
// nothing, as before D_naveth_buys_wares. --buys: it buys these goods at these prices, with the purse of the mission. --short: the sums alone.
import { parseArgs } from "node:util";
import { measureCrown } from "../crown";
import { CROWN_VARIANTS, crownVariant } from "../plan";
import { TRADE_POLICIES, tradeLines } from "../trade";
import type { VisitResult } from "../trade";
import { loadWorld, whatIf } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    case: { type: "string", default: "normal" }, seeds: { type: "string", default: "20" }, "first-seed": { type: "string", default: "1" }, years: { type: "string", default: "10" },
    "play-on": { type: "boolean", default: false }, detail: { type: "boolean", default: false }, "what-if": { type: "string" },
    trade: { type: "string" }, "no-caravan": { type: "boolean", default: false }, "barley-only": { type: "boolean", default: false }, buys: { type: "string" }, short: { type: "boolean", default: false },
  },
});
const shipped = whatIf(await loadWorld("m02_clay_and_reed"), values["what-if"]);
const own = shipped.start.mission.visitors;
const goodCalled = (id: string): number => {
  const good = shipped.start.content.goods.findIndex((entry) => entry.id === id);
  if (good < 0) throw new Error(`--buys: no good "${id}"`);
  return good;
};
const priced = values.buys?.split(",").map((pair) => ({ good: goodCalled(pair.split("=")[0] ?? ""), price: Number(pair.split("=")[1]) }));
const caravan = own === null || values["no-caravan"] ? null : values["barley-only"] ? { ...own, buys: [], purseFirst: 0, purseStep: 0, purseMost: 0 } : { ...own, buys: priced ?? own.buys };
const world = { ...shipped, start: { ...shipped.start, mission: { ...shipped.start.mission, visitors: caravan } } };
const trade = TRADE_POLICIES.find((name) => name === values.trade);
if (values.trade !== undefined && trade === undefined) throw new Error(`--trade must be one of ${TRADE_POLICIES.join(", ")}`);
const low = values.case === "low-floods";
const variant = CROWN_VARIANTS.find((name) => name === values.case);
if (variant === undefined && !low) throw new Error(`no case "${values.case}": ${CROWN_VARIANTS.join(", ")}, low-floods`);
const plan = { ...crownVariant(world.plan, variant ?? "normal"), ...(trade === undefined ? {} : { trade }) };
const first = Number(values["first-seed"]);
const tenths = (value: number | null): string => (value === null ? "-" : (value / 10).toFixed(1));
const won: number[] = [];
const wonDays: number[] = [];
const towns: { hunger: number; spent: number; order: number; purse: number; sold: number; debts: readonly number[]; visits: readonly VisitResult[] }[] = [];
let lowest = 0;
let shortMonths = 0;
let monthsAfter = 0;
let without = 0;

for (let seed = first; seed < first + Number(values.seeds); seed++) {
  const r = measureCrown(world, seed, Number(values.years), { plan, playOn: values["play-on"], ...(low ? { floods: [{ year: 2, strength: "low" }, { year: 3, strength: "low" }] } : {}) });
  if (r.wonYearsTenths !== null) won.push(r.wonYearsTenths);
  if (r.report.wonDay !== null) wonDays.push(r.report.wonDay);
  towns.push({ hunger: r.hungerMonths, spent: r.report.visits.reduce((sum, visit) => sum + visit.bought, 0), order: r.orders.reduce((sum, order) => sum + order.rings, 0), purse: r.report.finalFunds, sold: r.report.visits.reduce((sum, visit) => sum + visit.sold, 0), debts: r.debts, visits: r.report.visits });
  lowest = Math.min(lowest, r.report.lowestFunds);
  shortMonths += r.shortMonths;
  monthsAfter += r.monthsAfter;
  if (r.shortMonths === 0) without++;
  if (values.short) {
    console.log(`seed ${String(seed)}: ${r.status} ${String(r.report.wonDay)}, lowest ${String(r.report.lowestFunds)}, debts ${r.debts.join("+") || "0"}${r.endedInDebt ? " open" : ""}, unpaid ${String(r.longestAtFloor)}, order ${String(towns.at(-1)?.order)}, caravan ${String(towns.at(-1)?.sold)}, residents ${String(r.endResidents)}, hunger ${String(r.hungerMonths)}`);
    continue;
  }
  console.log(`seed ${String(seed)}: ${r.status}, won after ${tenths(r.wonYearsTenths)} years; lowest purse ${String(r.report.lowestFunds)}, ${String(r.longestAtFloor)} months unpaid, tax short ${String(r.shortMonths)}/${String(r.monthsAfter)}; residents ${String(r.endResidents)} (most ${String(r.peakResidents)}, least after 100 ${String(r.lowestAfterHundred)}), best tier ${String(r.endOfBest)} (most ${String(r.mostOfBest)}); idle ${String(r.longestIdle)}d from day ${String(r.longestIdleFromDay)}; purse ${String(r.report.finalFunds)}`);
  console.log(`  goals ${r.report.goals.map((goal) => `${goal.kind} ${String(goal.best)}/${String(goal.atLeast)} on ${String(goal.day)}`).join("; ")}; wave ${r.wave === null ? "none" : `${String(r.wave.came)} of ${String(r.wave.told)}, told on ${String(r.wave.toldDay)}, day ${String(r.wave.cameDay)}`}; orders ${r.orders.map((o) => `y${String(o.year)} ${String(o.sent)}/${String(o.taken)} of ${String(o.asked)} for ${String(o.rings)}`).join(", ")}`);
  console.log(`  knots ${r.knots.map((k) => `${k.knot} from ${String(k.firstMonth)} for ${String(k.months)} (${Object.entries(k.holds).map(([why, n]) => `${why} ${String(n)}`).join(", ")})`).join("; ")}; tax hands short ${String(r.taxHandsShortMonths)}`);
  const problems = [...r.report.invariantProblems, ...Object.keys(r.report.refusedCommands)];
  console.log(`  won on day ${String(r.report.wonDay)}; hunger ${String(r.hungerMonths)} months; caravan: ${r.report.visits.map((visit) => `y${String(visit.year)}m${String(visit.monthIndex + 1)} ${String(visit.bread)}${visit.gift > 0 ? `+${String(visit.gift)}` : ""}`).join(", ")}`);
  if (problems.length > 0) console.log(`  PROBLEMS ${problems.join("; ")}`);
  if (!values.detail) continue;
  console.log(`  steps ${r.report.steps.map((step) => `${step.kind} ${String(step.target)} on day ${String(step.day)}`).join("; ")}; blocked ${JSON.stringify(r.report.blockedRules)}`);
  for (const year of r.report.yearly) console.log(`  year ${String(year.year)}: ${String(year.population)} residents in ${String(year.lots)} lots, tiers ${year.tiers.join("/")}, purse ${String(year.funds)}, hands ${String(year.employed)}/${String(year.workforce)}, jobs ${String(year.jobs)}, mood ${String(year.mood)}, stored ${String(year.stored)}, plots ${String(year.plots)}, harvested ${String(year.harvested)}, need ${String(year.need)}, flood ${year.flood}, ${JSON.stringify(year.ledger)}`);
}
won.sort((a, b) => a - b);
const middle = won.length === 0 ? null : ((won[Math.trunc((won.length - 1) / 2)] as number) + (won[Math.trunc(won.length / 2)] as number)) / 2;
console.log(`${values.case}: ${String(won.length)} of ${values.seeds} won, median ${tenths(middle)}, from ${tenths(won[0] ?? null)} to ${tenths(won.at(-1) ?? null)}; lowest purse ${String(lowest)}; tax short in ${String(shortMonths)} of ${String(monthsAfter)} months, never in ${String(without)} seeds`);
const median = (list: readonly number[]): string => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length === 0 ? "-" : String(((sorted[Math.trunc((sorted.length - 1) / 2)] as number) + (sorted[Math.trunc(sorted.length / 2)] as number)) / 2);
};
console.log(`day of the victory: median ${median(wonDays)}, latest ${String(Math.max(...wonDays))}; hunger: ${String(towns.filter((town) => town.hunger > 0).length)} towns, ${String(towns.reduce((sum, town) => sum + town.hunger, 0))} months; rings for bread: median ${median(towns.map((town) => town.spent))}, most ${String(Math.max(...towns.map((town) => town.spent)))}; from the order: median ${median(towns.map((town) => town.order))}; purse at the end: median ${median(towns.map((town) => town.purse))}`);
for (const line of tradeLines(towns)) console.log(`  ${line}`);
const debts = towns.flatMap((town) => town.debts);
console.log(`debt: ${String(towns.filter((town) => town.debts.length > 0).length)} towns, ${String(debts.reduce((a, b) => a + b, 0))} months in ${String(debts.length)} spells, median spell ${median(debts)}, longest ${String(Math.max(0, ...debts))}; from the caravan: median ${median(towns.map((town) => town.sold))}, most ${String(Math.max(...towns.map((town) => town.sold)))}`);
