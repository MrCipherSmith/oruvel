// `pnpm balance [--seeds 20] [--years 6] [--first-seed 1] [--mission m01_first_furrow] [--out balance-out]`
//                [--plan shipped|no-post|bad-post|newcomer|guided|no-stall|stalls-off|newcomer-stalls-off|
//                 spend-all-at-once|waste-all-at-once] [--no-rebuild]
//                [--questions decline|ignore|take|weigh] [--question-year N]
//                [--trade off|spare|treats|all|need|button|load] [--trade-keep <rings>] [--later <mission>]
//                [--what-if-fire-chance N] [--what-if-fire-spread N] [--what-if-council-grain N]
//                [--what-if-silt-kept N] [--what-if-harvest-spend N]
//
// Plays the settler over many seeds and writes, into the output folder:
//   m01.csv, m01.json    everything measured; byte-identical for the same options and code
//   m01.timing.csv       step times, which differ from run to run
//
// --plan plays a careless town instead of the mission's plan: "no-post" never builds a
// watch post, "bad-post" builds one and puts it at an end of a street; --no-rebuild leaves
// rubble as it lies. "newcomer" marks its plots on the green nearest the town and never
// looks at the flood (the guide's old wording taken literally), "guided" only on ground
// every flood covers (the new wording); "no-stall" never builds a food stall, and
// "stalls-off" clears the stalls for the harvest month while the goods goal is open
// (decision D_food_and_fields). --questions says how the Council's question of the year is
// answered (decision D_council_question; plan.ts, `questions`); without it no letter is
// answered, which declines it. --trade says how the settler deals with a caravan that visits
// (decision D_visiting_caravan; trade.ts); without it nobody trades. --trade-keep: rings that stay after a purchase.
// --later: that later mission is taken as won, so its caravan calls once this one is won and governed on (D_soku_bend_caravan; needs --trade). The --what-if options try a value in place of the shipped
// one (the monthly chance of a fire at full risk, the daily chance of a fire leaping to a
// neighbour, the units of grain the Council sends to the first granary, the percent of its
// fertility a tile keeps when the year turns, the percent a harvest spends); no data file
// is touched, and the printed header says what was tried.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { loadDesignCap } from "@rc/content";
import { budgetOf, budgetText, worstOf } from "../budget";
import { balanceCsv, band, printSummary, questionLines, summarise, timingCsv, totals } from "../report";
import type { TimedSeed } from "../report";
import { runSettler } from "../run";
import type { RunReport } from "../run";
import { PLAN_VARIANTS, QUESTION_POLICIES, planVariant } from "../plan";
import { TRADE_POLICIES, tradeLines } from "../trade";
import { DEFAULT_MISSION, REPO_ROOT, loadWorld } from "../world";
import type { World } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "20" }, years: { type: "string", default: "6" }, "first-seed": { type: "string", default: "1" },
    mission: { type: "string", default: DEFAULT_MISSION }, out: { type: "string", default: "balance-out" },
    plan: { type: "string", default: "shipped" }, "no-rebuild": { type: "boolean", default: false },
    "what-if-fire-chance": { type: "string" }, "what-if-fire-spread": { type: "string" }, "what-if-council-grain": { type: "string" },
    trade: { type: "string" }, "trade-keep": { type: "string" }, later: { type: "string" }, questions: { type: "string" }, "question-year": { type: "string" },
    "what-if-silt-kept": { type: "string" }, "what-if-harvest-spend": { type: "string" },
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

const variant = PLAN_VARIANTS.find((name) => name === values.plan);
if (variant === undefined) throw new Error(`--plan must be one of ${PLAN_VARIANTS.join(", ")}`);
const policy = values.questions === undefined ? undefined : QUESTION_POLICIES.find((name) => name === values.questions);
if (values.questions !== undefined && policy === undefined) throw new Error(`--questions must be one of ${QUESTION_POLICIES.join(", ")}`);
const trade = values.trade === undefined ? undefined : TRADE_POLICIES.find((name) => name === values.trade);
if (values.trade !== undefined && trade === undefined) throw new Error(`--trade must be one of ${TRADE_POLICIES.join(", ")}`);
const tradeKeep = values["trade-keep"] === undefined ? undefined : whole("trade-keep", values["trade-keep"], 0, 100000);
const onlyYear = values["question-year"] === undefined ? undefined : whole("question-year", values["question-year"], 1, 200);
const tried = (name: "what-if-fire-chance" | "what-if-fire-spread" | "what-if-council-grain" | "what-if-silt-kept" | "what-if-harvest-spend", high: number): number | null => {
  const text = values[name];
  return text === undefined ? null : whole(name, text, 0, high);
};
const fireChance = tried("what-if-fire-chance", 100);
const fireSpread = tried("what-if-fire-spread", 100);
const grain = tried("what-if-council-grain", 65535);
const siltKept = tried("what-if-silt-kept", 100);
const harvestSpend = tried("what-if-harvest-spend", 100);

const shipped = await loadWorld(values.mission);
const world: World = {
  plan: { ...planVariant(shipped.plan, variant, !values["no-rebuild"]), ...(policy === undefined ? {} : { questions: policy }), ...(trade === undefined ? {} : { trade }), ...(tradeKeep === undefined ? {} : { tradeKeep }), ...(values.later === undefined ? {} : { admit: values.later }), ...(onlyYear === undefined ? {} : { questionYear: onlyYear }) },
  start: {
    ...shipped.start,
    content: {
      ...shipped.start.content,
      risk: {
        ...shipped.start.content.risk,
        ...(fireChance === null ? {} : { eventChancePercentPerMonth: fireChance }),
        ...(fireSpread === null ? {} : { fireSpreadPercentPerDay: fireSpread }),
      },
      flood: siltKept === null ? shipped.start.content.flood : { ...shipped.start.content.flood, fertilityCarryOverPercent: siltKept },
      buildings: harvestSpend === null
        ? shipped.start.content.buildings
        : shipped.start.content.buildings.map((kind) => (kind.plot === null ? kind : { ...kind, plot: { ...kind.plot, harvestSpendPercent: harvestSpend } })),
    },
    mission: grain === null ? shipped.start.mission : { ...shipped.start.mission, councilGrain: grain },
  },
};
const whatIf = [
  fireChance === null ? "" : `fire chance ${String(fireChance)}% a month`, fireSpread === null ? "" : `fire spread ${String(fireSpread)}% a day`,
  grain === null ? "" : `Council's grain ${String(grain)}`,
  siltKept === null ? "" : `fertility kept at the turn of the year ${String(siltKept)}%`, harvestSpend === null ? "" : `fertility a harvest spends ${String(harvestSpend)}%`,
].filter((part) => part !== "");
const setup = `plan ${variant}${trade === undefined ? "" : `, trade: ${trade}${tradeKeep === undefined ? "" : ` keeping ${String(tradeKeep)}`}${values.later === undefined ? "" : `, the caravan of ${values.later}`}`}${policy === undefined ? "" : `, questions: ${policy}${onlyYear === undefined ? "" : ` in year ${String(onlyYear)} only`}`}${values["no-rebuild"] ? ", rubble left" : ""}${whatIf.length === 0 ? "" : `; what if: ${whatIf.join(", ")}`}`;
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
const budget = budgetOf(worstOf(reports), loadDesignCap());
const refusals = totals(reports, (r) => r.refusedPlaces);
const blockedRules = totals(reports, (r) => r.blockedRules);
const folder = resolve(REPO_ROOT, values.out);
const name = values.mission.split("_")[0] as string;
mkdirSync(folder, { recursive: true });
writeFileSync(resolve(folder, `${name}.csv`), balanceCsv(reports));
writeFileSync(resolve(folder, `${name}.json`), `${JSON.stringify({
  mission: values.mission, contentVersion: world.start.content.dataVersion, plan: variant, questions: policy ?? null, trade: trade ?? null, rebuild: !values["no-rebuild"],
  whatIf: { fireChancePercentPerMonth: fireChance, fireSpreadPercentPerDay: fireSpread, councilGrain: grain, fertilityCarryOverPercent: siltKept, harvestSpendPercent: harvestSpend }, firstSeed, seeds, years, budget, summary: lines, refusedPlaces: refusals, blockedRules, runs: reports,
}, null, 1)}\n`);
writeFileSync(resolve(folder, `${name}.timing.csv`), timingCsv(timings));

console.log(`\n${values.mission}: ${String(seeds)} seeds, ${String(years)} years each; ${setup}\n`);
const won = reports.filter((r) => r.wonDay !== null).length;
console.log(`won: ${String(won)} of ${String(reports.length)}\n`);
console.log(printSummary(lines));
console.log("\nthe design's caps, the fullest seed (TR-10; `pnpm budget` is the test)");
for (const line of budget) console.log(`  ${budgetText(line)}`);
console.log("\nplaces the view refused, by reason (all seeds)");
for (const [reason, count] of refusals.slice(0, 10)) console.log(`  ${String(count).padStart(7)}  ${reason}`);
console.log("wishes that stayed blocked, by rule and reason (all seeds)");
for (const [reason, count] of blockedRules.slice(0, 10)) console.log(`  ${String(count).padStart(7)}  ${reason}`);
console.log("the Council's questions, by kind (all seeds)");
for (const line of questionLines(reports)) console.log(`  ${line}`);
console.log("the visiting caravans (all seeds)");
for (const line of tradeLines(reports)) console.log(`  ${line}`);
const mean = band(timings.flatMap(({ timing }) => (timing === null ? [] : [timing.meanStepMs])));
if (mean !== null) console.log(`\nmean step time in ms (min, median, max over seeds): ${mean.min.toFixed(3)}, ${mean.median.toFixed(3)}, ${mean.max.toFixed(3)}`);
console.log(`written: ${values.out}/${name}.csv, ${name}.json, ${name}.timing.csv`);
