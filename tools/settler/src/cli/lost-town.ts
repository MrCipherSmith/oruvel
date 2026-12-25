// `pnpm --filter @rc/settler lost-town [--seeds 3] [--years 8] [--first-seed 1] [--only a,b] [--series] [--facts] [--out FILE]`
// The measurements behind docs/planning/town-lost.md: what each trouble does to a town of
// mission 1. The scripted settler builds the town; a scenario takes something away from it
// (a kind it never builds, a kind that is cleared on a day, its own attention from a day
// on), and the run is watched through the public API alone, until the town is lost or the
// years are over.
//
// Printed for every scenario and seed: the most residents, the fewest after that and when,
// the residents at the end, how many came and how many left by cause, and the days on which
// the town stood, had few people and was lost (sim-core systems/mission/trouble.ts).
// `--stood`, `--few`, `--months` try other values of the rule (data/trouble.json); no file is
// touched. `--series` prints the residents at the end of every month, `--facts` a line for
// every month in which something happened: the raw matter of a chronicle.
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { RUIN_RUBBLE, createSim } from "@rc/sim-core";
import type { Command, SimEvent } from "@rc/sim-core";
import { planVariant } from "../plan";
import type { SettlerPlan } from "../plan";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "3" }, years: { type: "string", default: "8" }, "first-seed": { type: "string", default: "1" },
    only: { type: "string", default: "" }, series: { type: "boolean", default: false }, facts: { type: "boolean", default: false }, out: { type: "string", default: "" },
    stood: { type: "string", default: "" }, few: { type: "string", default: "" }, months: { type: "string", default: "" },
  },
});
const whole = (text: string): number => {
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0) throw new Error(`"${text}" is not a whole number from 0`);
  return value;
};
const YEARS = whole(values.years);
const world = await loadWorld();
const { map, mission } = world.start;
const shipped = world.start.content.trouble;
const STOOD = values.stood === "" ? shipped.stoodAt : whole(values.stood);
const FEW = values.few === "" ? shipped.fewResidents : whole(values.few);
const MONTHS = values.months === "" ? shipped.fewMonths : whole(values.months);
const content = { ...world.start.content, trouble: { ...shipped, stoodAt: STOOD, fewResidents: FEW, fewMonths: MONTHS } };
const calendar = content.calendar;
const TICKS_PER_DAY = calendar.ticksPerDay;
const DAYS_PER_YEAR = calendar.daysPerMonth * calendar.months.length;

interface Scenario {
  readonly name: string;
  readonly about: string;
  readonly plan?: (plan: SettlerPlan) => SettlerPlan;
  /** Kinds the settler is never allowed to build. */
  readonly never?: readonly string[];
  /** Day of play from which nobody gives an order any more. */
  readonly leaveDay?: number;
  /** Kinds cleared on `clearDay` (and refused from then on). */
  readonly clear?: readonly string[];
  readonly clearDay?: number;
  /** The settler comes back this many months after the residents were first seen under the line, and builds what was cleared where it stood. */
  readonly backAfterFewMonths?: number;
  /** From this day on the settler plays with other careless habits: the act that would have helped. */
  readonly mend?: { readonly day: number; readonly careless: NonNullable<SettlerPlan["careless"]> };
}

/** After the first harvest of the second year: the shipped plan's town has about 200 residents. */
const GROWN = 480;
/** All of the purse and all of the debt on the first days, whatever hands and people there are. */
const allAtOnce = (plan: SettlerPlan): SettlerPlan => ({
  ...plan, reserveFunds: content.economy.debtLimit, labourSlack: 1000, commandsPerDay: 200,
  lots: { ...plan.lots, vacancyBelow: 100000 }, plots: { ...plan.plots, atStart: plan.plots.max },
  services: { ...plan.services, firstPostAtResidents: 0, firstStallAtResidents: 0 },
});
const careless = (plan: SettlerPlan): SettlerPlan => planVariant(plan, "no-post", false);

const SCENARIOS: readonly Scenario[] = [
  { name: "good", about: "the shipped plan, played to the end" },
  { name: "no-food", about: "no field, no stall, no granary, ever; wells and posts as planned", never: ["flood_plot", "food_stall", "granary"] },
  { name: "few-fields", about: "two fields for the whole town, everything else as planned", plan: (plan) => ({ ...plan, plots: { ...plan.plots, max: 2 } }) },
  { name: "no-water", about: "no well, ever; food as planned", never: ["well"] },
  { name: "nothing", about: "houses alone: no well, no food", never: ["well", "flood_plot", "food_stall", "granary"] },
  { name: "no-post", about: "no watch post, rubble left lying", plan: careless },
  { name: "no-post-mend-360", about: "as no-post; from the first fire marks (day 360) posts are built as planned", plan: careless, mend: { day: 360, careless: { rebuild: false } } },
  { name: "no-post-mend-768", about: "as no-post; from the fires of day 768 on rubble is rebuilt, still no post", plan: careless, mend: { day: 768, careless: { maxPosts: 0 } } },
  { name: "no-post-mend-1152", about: "as no-post; when hardly anyone is left (day 1152) rubble is rebuilt and posts are built", plan: careless, mend: { day: 1152, careless: {} } },
  { name: "all-at-once", about: "everything built on the first days on debt, then left alone from day 60", plan: allAtOnce, leaveDay: 60 },
  { name: "left-grown", about: "a grown town left alone from day 480", leaveDay: GROWN },
  { name: "stalls-gone", about: "a grown town loses every stall on day 480 and nothing is built after", clear: ["food_stall"], clearDay: GROWN, leaveDay: GROWN + 1 },
  { name: "wells-gone", about: "a grown town loses every well on day 480 and nothing is built after", clear: ["well"], clearDay: GROWN, leaveDay: GROWN + 1 },
  { name: "both-gone", about: "a grown town loses wells and stalls on day 480 and nothing is built after", clear: ["well", "food_stall"], clearDay: GROWN, leaveDay: GROWN + 1 },
  { name: "posts-gone", about: "a grown town loses every post on day 480 and nothing is built after", clear: ["watch_post"], clearDay: GROWN, leaveDay: GROWN + 1 },
  { name: "all-gone", about: "a grown town loses posts, stalls and wells on day 480 and nothing is built after", clear: ["watch_post", "food_stall", "well"], clearDay: GROWN, leaveDay: GROWN + 1 },
  { name: "both-back-0", about: "as both-gone, and the settler is back in the month in which few are left", clear: ["well", "food_stall"], clearDay: GROWN, leaveDay: GROWN + 1, backAfterFewMonths: 0 },
  { name: "both-back-3", about: "as both-gone, and the settler is back three months later", clear: ["well", "food_stall"], clearDay: GROWN, leaveDay: GROWN + 1, backAfterFewMonths: 3 },
  { name: "stalls-back-0", about: "as stalls-gone, back in the month in which few are left", clear: ["food_stall"], clearDay: GROWN, leaveDay: GROWN + 1, backAfterFewMonths: 0 },
  { name: "stalls-back-3", about: "as stalls-gone, back three months later", clear: ["food_stall"], clearDay: GROWN, leaveDay: GROWN + 1, backAfterFewMonths: 3 },
  { name: "posts-back-3", about: "as posts-gone, back three months after few were left; rubble is rebuilt", clear: ["watch_post"], clearDay: GROWN, leaveDay: GROWN + 1, backAfterFewMonths: 3 },
];

interface Result {
  readonly scenario: string; readonly seed: number;
  readonly peak: number; readonly peakDay: number; readonly low: number; readonly lowDay: number; readonly end: number;
  readonly came: number; readonly leftHunger: number; readonly leftFire: number; readonly leftStep: number; readonly leftOther: number;
  readonly fires: number; readonly burnt: number; readonly lots: number; readonly rubbleLots: number; readonly funds: number; readonly mood: number;
  readonly wonDay: number | null;
  /** The longest time any lived-in house stood without food and without water, in days. */
  readonly longestHungry: number; readonly longestDry: number;
  readonly stoodDay: number | null; readonly fewDay: number | null; readonly lostDay: number | null;
  readonly months: readonly number[];
  readonly fedPercent: readonly number[];
  readonly cameByMonth: readonly number[];
  readonly facts: readonly string[];
}

function play(scenario: Scenario, seed: number): Result {
  const sim = createSim(content, map, mission, seed);
  // A copy of its own: a scenario may change the habits on the way.
  const plan = { ...(scenario.plan?.(world.plan) ?? world.plan) } as { -readonly [K in keyof SettlerPlan]: SettlerPlan[K] };
  const settler = createSettler(content, mission, plan, seed);
  const view = sim.view;
  const firstDay = Math.trunc(view.start.startTick / TICKS_PER_DAY);
  const cleared = new Set<string>();
  const stoodAt: { readonly building: string; readonly x: number; readonly y: number }[] = [];
  let peak = 0, peakDay = 0, low = 0, lowDay = 0, came = 0, leftHunger = 0, leftFire = 0, leftStep = 0, leftOther = 0, fires = 0, burnt = 0, cameThisMonth = 0;
  let wonDay: number | null = null, stoodDay: number | null = null, fewDay: number | null = null, lostDay: number | null = null;
  let longestHungry = 0, longestDry = 0;
  const hungry = new Map<number, number>();
  const dry = new Map<number, number>();
  const months: number[] = [];
  const fedPercent: number[] = [];
  const cameByMonth: number[] = [];
  const facts: string[] = [];
  /** What happened this month, by a short label. */
  const happened = new Map<string, number>();
  const note = (what: string, by = 1): void => { happened.set(what, (happened.get(what) ?? 0) + by); };
  const nameOf = (kind: number): string => content.buildings[kind]?.id ?? "?";
  const dateOf = (day: number): string => {
    const at = firstDay + day;
    const month = Math.trunc(at / calendar.daysPerMonth);
    return `year ${String(Math.trunc(month / calendar.months.length) + 1)}, ${calendar.months[month % calendar.months.length]?.id ?? "?"} ${String((at % calendar.daysPerMonth) + 1)}`;
  };

  const watch = (events: readonly SimEvent[], day: number): void => {
    const abandoned = new Set<number>(), fell = new Set<number>(), burning = new Set<number>();
    for (const event of events) {
      if (event.kind === "houseAbandoned") abandoned.add(event.id);
      if (event.kind === "houseTierChanged" && event.tier < event.previous) fell.add(event.id);
      if (event.kind === "buildingBurnt") { burning.add(event.previous); burnt++; }
      if (event.kind === "fireStarted") fires++;
      if (event.kind === "fireRiskMarked") note(`marked ${nameOf(event.building)}`);
      if (event.kind === "fireStarted") note(event.spreadFrom >= 0 ? "caught from a neighbour" : "fire");
      if (event.kind === "buildingBurnt") note(`burnt ${nameOf(event.building)}`);
      if (event.kind === "plotHarvested") note("harvest units", event.amount);
      if (event.kind === "residentsChanged") note(event.change > 0 ? "came" : "left", Math.abs(event.change));
      if (event.kind === "missionWon") wonDay = day;
      if (event.kind === "townFew" && event.months === 1) fewDay ??= day;
      if (event.kind === "townLost") lostDay = day;
    }
    for (const event of events) {
      if (event.kind !== "residentsChanged") continue;
      if (event.change > 0) { came += event.change; cameThisMonth += event.change; }
      else if (burning.has(event.id)) leftFire -= event.change;
      else if (abandoned.has(event.id)) leftHunger -= event.change;
      else if (fell.has(event.id)) leftStep -= event.change;
      else leftOther -= event.change;
    }
  };

  const give = (command: Command, day: number): string | null => {
    if ((command.kind === "placeBuilding" || command.kind === "placePlot") && ((scenario.never ?? []).includes(command.building) || cleared.has(command.building))) return "scenario.never";
    const receipt = sim.enqueue(command);
    if (!receipt.queued) return receipt.reason;
    const applied = sim.applyCommands();
    watch(applied.events, day);
    return applied.rejected[0]?.reason ?? null;
  };

  for (let day = 0; day < YEARS * DAYS_PER_YEAR && lostDay === null; day++) {
    if (day === scenario.clearDay) {
      for (const id of scenario.clear ?? []) cleared.add(id);
      for (let i = 0; i < view.buildings.slots; i++) {
        const building = content.buildings[view.buildings.kind[i] as number]?.id ?? "";
        if (view.buildings.alive[i] !== 1 || !cleared.has(building)) continue;
        const x = view.buildings.x[i] as number, y = view.buildings.y[i] as number;
        stoodAt.push({ building, x, y });
        give({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y }, day);
      }
    }
    if (scenario.mend !== undefined && day === scenario.mend.day) plan.careless = scenario.mend.careless;
    const back = scenario.backAfterFewMonths !== undefined && fewDay !== null && day > fewDay + scenario.backAfterFewMonths * calendar.daysPerMonth;
    if (back) {
      cleared.clear();
      for (const lost of stoodAt.splice(0)) give({ kind: "placeBuilding", ...lost }, day);
    }
    if (scenario.leaveDay === undefined || day < scenario.leaveDay || back) settler.decide({ view, give: (command) => give(command, day) });
    for (let tick = 0; tick < TICKS_PER_DAY; tick++) watch(sim.step().events, day);
    const city = view.city();
    if (city.population > peak) { peak = city.population; peakDay = day; low = peak; lowDay = day; }
    if (city.population < low) { low = city.population; lowDay = day; }
    for (let i = 0; i < view.buildings.slots; i++) {
      const house = view.buildings.alive[i] === 1 ? view.house(i) : null;
      const id = view.buildings.idAt(i);
      if (house === null || house.residents === 0) { hungry.delete(id); dry.delete(id); continue; }
      const h = house.larder.length > 0 ? 0 : (hungry.get(id) ?? 0) + 1;
      const d = house.waterLevel > 0 ? 0 : (dry.get(id) ?? 0) + 1;
      hungry.set(id, h);
      dry.set(id, d);
      if (h > longestHungry) longestHungry = h;
      if (d > longestDry) longestDry = d;
    }
    if ((firstDay + day + 1) % calendar.daysPerMonth !== 0) continue;
    months.push(city.population);
    fedPercent.push(city.population === 0 ? 0 : Math.trunc((city.fedResidents * 100) / city.population));
    cameByMonth.push(cameThisMonth);
    cameThisMonth = 0;
    if (happened.size > 0) facts.push(`${dateOf(day)} (day ${String(day)}): ${String(city.population)} residents, fed ${String(fedPercent.at(-1))}%; ${[...happened].map(([what, n]) => `${what} ${String(n)}`).join(", ")}`);
    happened.clear();
    if (stoodDay === null && view.trouble.stood) stoodDay = day;
  }
  let lots = 0, rubbleLots = 0;
  for (let i = 0; i < view.buildings.slots; i++) {
    if (view.buildings.alive[i] !== 1 || content.buildings[view.buildings.kind[i] as number]?.role !== "house") continue;
    if (view.buildings.ruin[i] === RUIN_RUBBLE) rubbleLots++; else lots++;
  }
  return {
    scenario: scenario.name, seed, peak, peakDay, low, lowDay, end: view.city().population, came, leftHunger, leftFire, leftStep, leftOther,
    fires, burnt, lots, rubbleLots, funds: view.funds, mood: view.city().mood, wonDay, longestHungry, longestDry, stoodDay, fewDay, lostDay, months, fedPercent, cameByMonth, facts,
  };
}

const only = values.only === "" ? [] : values.only.split(",");
for (const name of only) if (!SCENARIOS.some((s) => s.name === name)) throw new Error(`no scenario "${name}"; there are ${SCENARIOS.map((s) => s.name).join(", ")}`);
const results: Result[] = [];
console.log(`${mission.id}, ${String(YEARS)} years of play; lost = under ${String(FEW)} residents at ${String(MONTHS)} month ends in a row, once ${String(STOOD)} have lived there`);
for (const scenario of SCENARIOS) {
  if (only.length > 0 && !only.includes(scenario.name)) continue;
  console.log(`\n${scenario.name}: ${scenario.about}`);
  for (let seed = whole(values["first-seed"]); seed < whole(values["first-seed"]) + whole(values.seeds); seed++) {
    const r = play(scenario, seed);
    results.push(r);
    console.log(`  seed ${String(seed)}: most ${String(r.peak)} (day ${String(r.peakDay)}), fewest after ${String(r.low)} (day ${String(r.lowDay)}), end ${String(r.end)}; came ${String(r.came)}; `
      + `left: hunger and thirst ${String(r.leftHunger)}, fire ${String(r.leftFire)}, a step down ${String(r.leftStep)}, other ${String(r.leftOther)}; fires ${String(r.fires)}, burnt ${String(r.burnt)}; lots ${String(r.lots)} + ${String(r.rubbleLots)} rubble; `
      + `funds ${String(r.funds)}, mood ${String(r.mood)}, won ${String(r.wonDay)}; longest without food ${String(r.longestHungry)} d, without water ${String(r.longestDry)} d; stood ${String(r.stoodDay)}, few ${String(r.fewDay)}, lost ${String(r.lostDay)}`);
    if (values.series) console.log(`    residents by month: ${r.months.join(" ")}\n    fed, percent: ${r.fedPercent.join(" ")}\n    came: ${r.cameByMonth.join(" ")}`);
    if (values.facts) for (const line of r.facts) console.log(`    ${line}`);
  }
}
if (values.out !== "") writeFileSync(values.out, `${JSON.stringify(results)}\n`);
