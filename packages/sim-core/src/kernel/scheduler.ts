// The scheduler (SIM-M8): the one place that says which systems run, in which order and
// how often. `SYSTEM_ORDER` at the end of this file is the single fixed order; the
// mechanism above it is generic so that it can be tested with stand-in systems.
//
// Cadences. A system declares one of four cadences. The length of each in ticks comes from
// calendar.json: tick = 1, daily = ticksPerDay, monthly = ticksPerDay * daysPerMonth,
// yearly = monthly * number of months.
//
// Two ways to use a cadence:
//  - A whole-city system (staggered: false) runs once per period, on the period's FIRST
//    tick (tick % period == 0). Tick 0 is the first tick of day, month and year 0, so such
//    systems also run when a new city takes its first step.
//  - A per-entity system (staggered: true) is called every tick with `phase = tick % period`
//    and handles only the entities whose slot index satisfies `index % period == phase`,
//    visiting them as index = phase, phase + period, phase + 2 * period ... Each entity is
//    then served exactly once per period and the work is spread evenly over the period.
//    Order within a tick is ascending index (SIM-M6).
import type { CalendarDef } from "@rc/content";
import { pathServeSystem } from "../routing/serve";
import { floodLevelSystem, floodReadingSystem, floodSiltSystem, floodYearSystem } from "../systems/flood/flood";
import { ageRoads } from "../systems/build/build";
import { labourAssignSystem } from "../systems/city/labour";
import { farmGrowSystem } from "../systems/farm/farm";
import { cartageSendSystem } from "../systems/goods/cartage";
import { goodsProduceSystem } from "../systems/goods/production";
import { economyMonthSystem } from "../systems/economy/month";
import { housingEvaluateSystem } from "../systems/housing/housing";
import { migrationSendSystem } from "../systems/housing/migration";
import { councilGrainSystem, councilPurseSystem, ledgerYearSystem, missionCheckSystem } from "../systems/mission/mission";
import { councilQuestionSystem } from "../systems/mission/question";
import { councilStepsSystem } from "../systems/mission/steps";
import { troubleMonthSystem } from "../systems/mission/trouble";
import { fireBurnSystem, fireRiskSystem } from "../systems/risk/fire";
import { patrolSendSystem, walkerMoveSystem } from "../systems/walkers/walkers";
import { ticksPerMonth, ticksPerYear } from "./calendar";
import type { SimContext } from "./state";

export type Cadence = "tick" | "daily" | "monthly" | "yearly";

export interface SystemDef<Ctx> {
  /** Stable name, used in documentation, profiling and error messages. */
  readonly id: string;
  readonly cadence: Cadence;
  readonly staggered: boolean;
  /**
   * `period` is the cadence in ticks and `phase` is `tick % period`. For an unstaggered
   * system `phase` is always 0.
   */
  readonly run: (ctx: Ctx, phase: number, period: number) => void;
}

/** Length of a cadence in ticks, from calendar data. */
export function cadenceTicks(calendar: CalendarDef, cadence: Cadence): number {
  switch (cadence) {
    case "tick": return 1;
    case "daily": return calendar.ticksPerDay;
    case "monthly": return ticksPerMonth(calendar);
    case "yearly": return ticksPerYear(calendar);
  }
}

/** True when the entity in slot `index` is served on this tick by a staggered system. */
export function isDue(tick: number, period: number, index: number): boolean {
  return tick % period === index % period;
}

/** A system order with its cadences resolved to tick counts for one calendar. */
export interface Schedule<Ctx> {
  readonly systems: readonly SystemDef<Ctx>[];
  readonly periods: Int32Array;
}

export function buildSchedule<Ctx>(systems: readonly SystemDef<Ctx>[], calendar: CalendarDef): Schedule<Ctx> {
  const periods = new Int32Array(systems.length);
  for (let i = 0; i < systems.length; i++) {
    periods[i] = cadenceTicks(calendar, (systems[i] as SystemDef<Ctx>).cadence);
  }
  return { systems, periods };
}

/** Runs every system that is due on `tick`, in the declared order. */
export function runSchedule<Ctx>(schedule: Schedule<Ctx>, tick: number, ctx: Ctx): void {
  const systems = schedule.systems;
  for (let i = 0; i < systems.length; i++) {
    const system = systems[i] as SystemDef<Ctx>;
    const period = schedule.periods[i] as number;
    const phase = tick % period;
    if (system.staggered) system.run(ctx, phase, period);
    else if (phase === 0) system.run(ctx, 0, period);
  }
}

/** First tick of a day: road tiles come a day nearer to the end of their refund (systems/build/build.ts). */
const roadsAgeSystem: SystemDef<SimContext> = { id: "roads.age", cadence: "daily", staggered: false, run: ageRoads };

/**
 * THE system order. Every tick, after queued commands were applied, the due systems run
 * in exactly this order:
 *
 *   1. economy.month     first tick of a month               the month that ended is settled: tax comes in, wages go out (town rules only)
 *   2. flood.year        first tick of a year                the drawn strength takes effect; fertility carries over
 *   3. ledger.year       first tick of a year                this year's ledger lines become last year's
 *   4. council.purse     every tick                          the yearly allowance at a year's turn; the one rescue gift below zero, where the mission has one
 *   5. council.grain     first tick of a day                 the grain a mission promised goes to the first granary with a road, once
 *   6. council.question  first tick of a day                 the open question is answered, met or missed by its day; the year's question is put
 *   7. flood.silt        first tick of a day                 tiles under water gain fertility
 *   8. flood.reading     first tick of a day                 on the forecast day: next year's strength and the forecast
 *   9. roads.age         first tick of a day                 the refund days of fresh road tiles count down
 *  10. fire.burn         first tick of a day                 fires spread, burn a day shorter, and burn buildings down
 *  11. labour.assign     first tick of a day                 the workforce is shared out among the buildings
 *  12. trouble.month     first tick of a month               the month is written down; famine, thirst and an emptied town are counted
 *  13. migration.send    first tick of a day                 the month's families are set; one family sets out
 *  14. housing.evaluate  monthly, staggered by building slot houses check their needs, rise, fall, eat
 *  15. fire.risk         monthly, staggered by building slot fire risk rises; at the cap a fire may start
 *  16. farm.grow         daily, staggered by building slot   plots are sown, grow and are cut
 *  17. goods.produce     daily, staggered by building slot   producers work a day; what they made is carted from the same day on (town rules only)
 *  18. paths.serve       every tick                          waiting path requests, within the tick's budget
 *  19. patrol.send       daily, staggered by building slot   buildings send their patrol walker
 *  20. cartage.send      daily, staggered by building slot   plots send carters, stalls their buyer, producers and goods yards their carters
 *  21. walkers.move      every tick                          walkers take their routes, advance, serve and hand over
 *  22. council.steps     every tick                          the steps of the mission the town has reached are paid, each once
 *  23. mission.check     every tick                          goals are counted; the tick they all hold is the victory
 *  24. flood.level       every tick, last                    the water takes the level of the NEXT tick
 *
 * A patrol walker sent in a tick therefore chooses its first direction in that same tick,
 * and a path request made in a tick is answered from the next tick on. New systems are
 * inserted here and nowhere else; changing this order changes replay hashes.
 *
 * PLACES KEPT for the systems of mission 2 that are still to come (docs/planning/m2-build-plan.md,
 * line 3). Each does nothing in content without town rules, so that taking its place
 * leaves mission 1 as it is:
 *
 *   order.wares      after 6, council.question     first tick of a day    Naveth's order is asked for, sent on its last day, judged
 *   knots.month      after 12, trouble.month       first tick of a month  the knots are looked at: the month's row is written, its families are not yet set
 *   wave.families    after knots.month             first tick of a month  the families who come together are announced, and come; before migration.send counts the places left
 *
 * Carters of producers and buyers of household goods belong to "cartage.send" (20) and what a
 * house uses up to "housing.evaluate" (14): they are more work for these systems, not new ones.
 */
export const SYSTEM_ORDER: readonly SystemDef<SimContext>[] = [
  economyMonthSystem,
  floodYearSystem,
  ledgerYearSystem,
  councilPurseSystem,
  councilGrainSystem,
  councilQuestionSystem,
  floodSiltSystem,
  floodReadingSystem,
  roadsAgeSystem,
  fireBurnSystem,
  labourAssignSystem,
  troubleMonthSystem,
  migrationSendSystem,
  housingEvaluateSystem,
  fireRiskSystem,
  farmGrowSystem,
  goodsProduceSystem,
  pathServeSystem,
  patrolSendSystem,
  cartageSendSystem,
  walkerMoveSystem,
  councilStepsSystem,
  missionCheckSystem,
  floodLevelSystem,
];
