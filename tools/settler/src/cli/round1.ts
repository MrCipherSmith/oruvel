// `pnpm --filter @rc/settler round1 [--seeds 20] [--years 6]`
// Two questions of docs/playtest/browser-round-1 (the efficiency player), asked of the
// settler through the public API alone:
//
//  A. FIRE WITHOUT A WATCH. The settler builds no watch post and, in the second sweep,
//     also leaves rubble as it lies. How far and how fast does a town fall?
//  B. THE COUNCIL'S GIFT. On the third day of play the settler lays roads it does not need
//     until the purse stands below zero, takes the gift on the next tick and clears the
//     roads again inside the refund window, so that the gift is pure profit. Does a town
//     that dips on purpose win sooner than one that never does?
//     (Since decision D_council_pays_for_deeds mission 1 sends no such gift and lends nothing for
//     roads: today both sweeps of a pair play the same town but for the roads laid and cleared.)
//
// Every number comes from the events and the view; nothing here is a game rule.
import { parseArgs } from "node:util";
import { createSim, roadDragPath } from "@rc/sim-core";
import type { Command, Sim, SimEvent } from "@rc/sim-core";
import type { SettlerPlan } from "../plan";
import { band } from "../report";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { seeds: { type: "string", default: "20" }, years: { type: "string", default: "6" } },
});
const SEEDS = Number(values.seeds);
const YEARS = Number(values.years);

const world = await loadWorld();
const { content, map, mission } = world.start;
const calendar = content.calendar;
const ticksPerDay = calendar.ticksPerDay;
const daysPerMonth = calendar.daysPerMonth;
const daysPerYear = daysPerMonth * calendar.months.length;

interface Played {
  readonly seed: number;
  readonly wonDay: number | null;
  readonly populationDay: number | null;
  readonly peak: number;
  readonly peakDay: number;
  /** The lowest population after the peak, and the day of it. */
  readonly trough: number;
  readonly troughDay: number;
  /** The largest loss of residents within any 86 days (the stretch the player watched), as peak and low. */
  readonly worstFrom: number;
  readonly worstTo: number;
  readonly firstFireDay: number | null;
  readonly burnt: number;
  readonly end: number;
  readonly gift: number;
  readonly fundsEnd: number;
  readonly spent: number;
}

interface Options {
  readonly plan: SettlerPlan;
  /** False: "rebuild" commands of the settler are not given. */
  readonly rebuild: boolean;
  /** Day of play on which the purse is dipped below zero on purpose, or -1. */
  readonly dipDay: number;
  /** Values of the risk data to try in place of the shipped ones: a what-if, nothing is written. */
  readonly risk?: Partial<typeof content.risk>;
}

/** Lays roads on open land until the purse is below zero; returns the paths laid. */
function dip(sim: Sim): number[][] {
  const laid: number[][] = [];
  const { width, height } = sim.view.grid;
  for (let y = height - 4; y > 4 && sim.view.funds >= 0; y -= 2) {
    for (let x = width - 34; x > 40 && sim.view.funds >= 0; x -= 32) {
      const path = roadDragPath(x, y, x + 30, y, false);
      if (sim.view.canPlaceRoad("road_dirt", path).reason !== null) continue;
      sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
      if (sim.applyCommands().rejected.length === 0) laid.push(path);
    }
  }
  return laid;
}

function play(seed: number, options: Options): Played {
  const sim = createSim(options.risk === undefined ? content : { ...content, risk: { ...content.risk, ...options.risk } }, map, mission, seed);
  const settler = createSettler(content, mission, options.plan, seed);
  const ticks = YEARS * daysPerYear * ticksPerDay;
  const firstDay = Math.trunc(sim.view.start.startTick / ticksPerDay);
  let wonDay: number | null = null;
  let populationDay: number | null = null;
  let firstFireDay: number | null = null;
  let burnt = 0;
  let gift = 0;
  let cleared: number[][] = [];
  const byDay: number[] = [];
  const watch = (events: readonly SimEvent[], day: number): void => {
    for (const event of events) {
      if (event.kind === "missionWon" && wonDay === null) wonDay = day;
      if (event.kind === "fireStarted" && firstFireDay === null) firstFireDay = day;
      if (event.kind === "buildingBurnt") burnt++;
      if (event.kind === "councilGift" && event.reason === "council.gift.rescue") gift += event.amount;
    }
  };
  while (sim.view.tick < ticks) {
    const tick = sim.view.tick;
    const day = Math.trunc(tick / ticksPerDay) - firstDay;
    if (tick % ticksPerDay === 0) {
      settler.decide({
        view: sim.view,
        give(command: Command) {
          if (!options.rebuild && command.kind === "rebuild") return "round1.noRebuild";
          const receipt = sim.enqueue(command);
          if (!receipt.queued) return receipt.reason;
          const applied = sim.applyCommands();
          watch(applied.events, day);
          return applied.rejected[0]?.reason ?? null;
        },
      });
      if (day === options.dipDay) cleared = dip(sim);
      if (day === options.dipDay + 1 && cleared.length > 0) {
        // The gift came with the first tick below zero. The roads go back for their full price.
        for (const path of cleared) {
          const xs = path.filter((_, i) => i % 2 === 0);
          const ys = path.filter((_, i) => i % 2 === 1);
          sim.enqueue({ kind: "demolishArea", x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
        }
        sim.applyCommands();
        cleared = [];
      }
    }
    watch(sim.step().events, day);
    if (sim.view.tick % ticksPerDay !== 0) continue;
    const population = sim.view.city().population;
    byDay.push(population);
    if (populationDay === null && population >= 250) populationDay = day;
  }
  let peak = 0;
  let peakDay = 0;
  byDay.forEach((value, day) => {
    if (value > peak) { peak = value; peakDay = day; }
  });
  let trough = peak;
  let troughDay = peakDay;
  for (let day = peakDay; day < byDay.length; day++) {
    if ((byDay[day] as number) < trough) { trough = byDay[day] as number; troughDay = day; }
  }
  let worstFrom = 0;
  let worstTo = 0;
  for (let day = 0; day < byDay.length; day++) {
    const to = Math.min(byDay.length - 1, day + 86);
    let low = byDay[day] as number;
    for (let k = day; k <= to; k++) if ((byDay[k] as number) < low) low = byDay[k] as number;
    if ((byDay[day] as number) - low > worstFrom - worstTo) { worstFrom = byDay[day] as number; worstTo = low; }
  }
  const ledger = sim.view.ledger();
  return {
    seed, wonDay, populationDay, peak, peakDay, trough, troughDay, worstFrom, worstTo, firstFireDay, burnt, end: byDay.at(-1) ?? 0, gift,
    fundsEnd: sim.view.funds, spent: -(ledger.lines.find((line) => line.line === "ledger.construction")?.thisYear ?? 0),
  };
}

const three = (list: readonly (number | null)[]): string => {
  const known = list.filter((value): value is number => value !== null);
  const b = band(known);
  return b === null ? "-" : `${String(b.min)} / ${String(b.median)} / ${String(b.max)}${known.length === list.length ? "" : ` (${String(known.length)} of ${String(list.length)})`}`;
};

function sweep(label: string, options: Options): Played[] {
  const runs: Played[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) runs.push(play(seed, options));
  console.log(`\n${label} (${String(SEEDS)} seeds, ${String(YEARS)} years; lowest / median / highest)`);
  console.log(`  won                          ${String(runs.filter((r) => r.wonDay !== null).length)} of ${String(runs.length)}; day ${three(runs.map((r) => r.wonDay))}`);
  console.log(`  day of 250 residents         ${three(runs.map((r) => r.populationDay))}`);
  console.log(`  peak residents               ${three(runs.map((r) => r.peak))} on day ${three(runs.map((r) => r.peakDay))}`);
  console.log(`  lowest after the peak        ${three(runs.map((r) => r.trough))} on day ${three(runs.map((r) => r.troughDay))}`);
  console.log(`  worst 86 days: from          ${three(runs.map((r) => r.worstFrom))} down to ${three(runs.map((r) => r.worstTo))}`);
  console.log(`  residents at the end         ${three(runs.map((r) => r.end))}`);
  console.log(`  first fire on day            ${three(runs.map((r) => r.firstFireDay))}; buildings burnt ${three(runs.map((r) => r.burnt))}`);
  console.log(`  gift taken                   ${three(runs.map((r) => r.gift))}; purse at the end ${three(runs.map((r) => r.fundsEnd))}`);
  return runs;
}

const noPosts: SettlerPlan = { ...world.plan, services: { ...world.plan.services, firstPostAtResidents: 100000 } };
console.log("A. Fire without a watch post");
sweep("the plan as shipped (posts)", { plan: world.plan, rebuild: true, dipDay: -1 });
sweep("no watch post, rubble rebuilt at once", { plan: noPosts, rebuild: true, dipDay: -1 });
sweep("no watch post, rubble left as it lies", { plan: noPosts, rebuild: false, dipDay: -1 });
// The numbers before the decision "milder fire and grain from the Council" (a fire started with
// 20% a month and leapt with 25% a day), for comparison; the data files are not touched.
sweep("as it was: no post, rubble left, fire leaps at 25% a day (shipped: 10)", { plan: noPosts, rebuild: false, dipDay: -1, risk: { fireSpreadPercentPerDay: 25 } });
sweep("as it was: no post, rubble left, a fire starts with 20% a month (shipped: 8)", { plan: noPosts, rebuild: false, dipDay: -1, risk: { eventChancePercentPerMonth: 20 } });
sweep("as it was: no post, rubble left, both", { plan: noPosts, rebuild: false, dipDay: -1, risk: { fireSpreadPercentPerDay: 25, eventChancePercentPerMonth: 20 } });

console.log("\nB. The Council's gift");
sweep("never in debt (the plan as shipped)", { plan: world.plan, rebuild: true, dipDay: -1 });
sweep("dips on purpose on day 3, the same plan", { plan: world.plan, rebuild: true, dipDay: 3 });
// A plan that spends what the gift brings: more lots at a time, more plots on the first day.
const greedy: SettlerPlan = { ...world.plan, lots: { ...world.plan.lots, perStep: 12, vacancyBelow: 48 }, plots: { ...world.plan.plots, atStart: 4 } };
sweep("never in debt, the spending plan", { plan: greedy, rebuild: true, dipDay: -1 });
sweep("dips on purpose on day 3, the spending plan", { plan: greedy, rebuild: true, dipDay: 3 });
