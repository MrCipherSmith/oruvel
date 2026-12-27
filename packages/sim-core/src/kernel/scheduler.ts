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
import { worksDaySystem } from "../systems/works/crews";
import { farmGrowSystem } from "../systems/farm/farm";
import { cartageSendSystem } from "../systems/goods/cartage";
import { goodsProduceSystem } from "../systems/goods/production";
import { economyMonthSystem } from "../systems/economy/month";
import { housingEvaluateSystem } from "../systems/housing/housing";
import { migrationSendSystem } from "../systems/housing/migration";
import { councilGrainSystem, councilPurseSystem, ledgerYearSystem, missionCheckSystem } from "../systems/mission/mission";
import { knotsMonthSystem } from "../systems/mission/knots";
import { orderWaresSystem } from "../systems/mission/order";
import { valleyShareSystem } from "../systems/economy/share";
import { tradeRoutesSystem } from "../systems/trade/routes";
import { valleyRequestsSystem } from "../systems/mission/requests";
import { councilQuestionSystem } from "../systems/mission/question";
import { councilStepsSystem } from "../systems/mission/steps";
import { troubleMonthSystem } from "../systems/mission/trouble";
import { familiesDaySystem } from "../systems/families/days";
import { keepersDaySystem } from "../systems/keepers/feast";
import { keepersMonthSystem } from "../systems/keepers/reckoning";
import { visitorsDaySystem } from "../systems/mission/visitors";
import { waveFamiliesSystem } from "../systems/mission/wave";
import { discontentMonthSystem } from "../systems/risk/discontent";
import { fireBurnSystem, fireRiskSystem } from "../systems/risk/fire";
import { healthCheckSystem, healthDaySystem, healthMonthSystem } from "../systems/risk/health";
import { wearRiseSystem } from "../systems/risk/wear";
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
 *   2. valley.share      first tick of a year                a part of the tax of the year that ended goes to the valley, where the mission says so
 *   3. flood.year        first tick of a year                the drawn strength takes effect; fertility carries over
 *   4. ledger.year       first tick of a year                this year's ledger lines become last year's
 *   5. council.purse     every tick                          the yearly allowance at a year's turn; the one rescue gift below zero, where the mission has one
 *   6. council.grain     first tick of a day                 the grain a mission promised goes to the first granary with a road, once
 *   7. council.question  first tick of a day                 the open question is answered, met or missed by its day; the year's question is put
 *   8. valley.requests   first tick of a day                 a neighbour's request is answered, or its time is over; the year's request is put, the turn foretold
 *   9. trade.routes      first tick of a day                 visits of the open trade routes fall due, trade once and leave; a closing is foretold; at the turn of a year the quotas are free again
 *  10. order.wares       first tick of a day                 Naveth's order is asked for, sent on its last day, and judged on the day after
 *  11. visitors.day      first tick of a day                 a visiting caravan falls due, sets out, stands by a store and leaves
 *  12. flood.silt        first tick of a day                 tiles under water gain fertility
 *  13. flood.reading     first tick of a day                 on the forecast day: next year's strength and the forecast
 *  14. roads.age         first tick of a day                 the refund days of fresh road tiles count down
 *  15. fire.burn         first tick of a day                 fires spread, burn a day shorter, and burn buildings down
 *  16. health.day        first tick of a day                 sick houses count a day down, may pass the sickness on, get well
 *  17. labour.assign     first tick of a day                 the workforce is shared out among the buildings
 *  18. works.day         first tick of a day                 crews go to the site, work and learn; stages end; the days of the scripted flood (sets with data/works.json only)
 *  19. trouble.month     first tick of a month               the month is written down; famine, thirst and an emptied town are counted
 *  20. keepers.month     first tick of a month               whose houses the shrine-keepers reached is added up, the notice of a Keeper's day, and the day with its three questions
 *  21. keepers.day       first tick of a day                 the feast of a Keeper: the procession sets out, and goes home when its days at the place are over
 *  22. health.month      first tick of a month               the health of the town is looked at: from the second low month on houses may fall sick
 *  23. discontent.month  first tick of a month               families leave a town that has been unhappy for two months
 *  24. knots.month       first tick of a month               the knots of the crown are looked at
 *  25. wave.families     first tick of a month               families who come together are announced, and set out
 *  26. families.day      first tick of a day                 at the turn of the year everybody is a year older and who waited a year for a home goes; a pair of the young moves into a free place
 *  27. migration.send    first tick of a day                 the month's families are set; one family sets out
 *  28. housing.evaluate  monthly, staggered by building slot houses check their needs, rise, fall, eat
 *  29. fire.risk         monthly, staggered by building slot fire risk rises; at the cap a fire may start
 *  30. wear.rise         monthly, staggered by building slot buildings wear; at the cap one may come down
 *  31. health.check      monthly, staggered by building slot houses without a healer may fall sick
 *  32. farm.grow         daily, staggered by building slot   plots are sown, grow and are cut
 *  33. goods.produce     daily, staggered by building slot   producers work a day; what they made is carted from the same day on (town rules only)
 *  34. paths.serve       every tick                          waiting path requests, within the tick's budget
 *  35. patrol.send       daily, staggered by building slot   buildings send their patrol walker
 *  36. cartage.send      daily, staggered by building slot   plots send carters, stalls their buyer, producers and goods yards their carters
 *  37. walkers.move      every tick                          walkers take their routes, advance, serve and hand over
 *  38. council.steps     every tick                          the steps of the mission the town has reached are paid, each once
 *  39. mission.check     every tick                          goals are counted; the tick they all hold is the victory
 *  40. flood.level       every tick, last                    the water takes the level of the NEXT tick
 *
 * A patrol walker sent in a tick therefore chooses its first direction in that same tick,
 * and a path request made in a tick is answered from the next tick on. New systems are
 * inserted here and nowhere else; changing this order changes replay hashes.
 *
 * The orders, the visitors, the knots and the families who come together (10, 11, 24, 25) do nothing
 * in a mission that has none of them. "visitors.day" stands after what the Council and Naveth take from
 * the stores and before "fire.burn" and "labour.assign": a caravan looks at the town as the day before left
 * it, and a store that falls today is noticed tomorrow. The knots are looked at when the month's
 * row is written; the families are sent before "migration.send" counts the places left.
 *
 * Wear, health and discontent (16, 22, 23, 30, 31; systems/risk) do nothing in content without
 * data/risk-2.json, so mission 1 has none of them. Health and discontent are looked at after the
 * month was written down, which also says whether the town has stood; families leave before
 * "migration.send" counts the places left. A house that fell sick is out of work from the next day on.
 *
 * "keepers.month" and "keepers.day" (20, 21; systems/keepers) do nothing in a town no Keeper has come to, so missions 1 and 2 have none of it.
 * That a feast counts is written down in the tick its procession arrives ("walkers.move"), so the order of these two decides nothing.
 *
 * "families.day" (26; systems/families) does nothing in a town that does not raise its own: mission 1, and mission 2 until the
 * steward takes the offer. It stands before "migration.send", so that the young of the town find a place before the families
 * from outside do. Births and farewells are part of a house's monthly check (28).
 *
 * "works.day" (18; systems/works) does nothing in a town without data/works.json: missions 1 and 2. It stands right behind the sharing of
 * hands, so that a crew that got its hands today sets out today.
 *
 * "valley.share" and "valley.requests" (2, 8; systems/economy/share.ts, systems/mission/requests.ts) do nothing in a mission without them.
 * "trade.routes" (9; systems/trade/routes.ts) does nothing in a mission without routes. It stands behind the requests, so that a promise made
 * today is counted out of what is sold today.
 * The share stands between the last tax of a year and the turn of the ledger, so it is a line of the year it was taken from.
 *
 * Carters of producers and buyers of household goods belong to "cartage.send" and what a
 * house uses up to "housing.evaluate": they are more work for these systems, not new ones.
 */
export const SYSTEM_ORDER: readonly SystemDef<SimContext>[] = [
  economyMonthSystem,
  valleyShareSystem,
  floodYearSystem,
  ledgerYearSystem,
  councilPurseSystem,
  councilGrainSystem,
  councilQuestionSystem,
  valleyRequestsSystem,
  tradeRoutesSystem,
  orderWaresSystem,
  visitorsDaySystem,
  floodSiltSystem,
  floodReadingSystem,
  roadsAgeSystem,
  fireBurnSystem,
  healthDaySystem,
  labourAssignSystem,
  worksDaySystem,
  troubleMonthSystem,
  keepersMonthSystem,
  keepersDaySystem,
  healthMonthSystem,
  discontentMonthSystem,
  knotsMonthSystem,
  waveFamiliesSystem,
  familiesDaySystem,
  migrationSendSystem,
  housingEvaluateSystem,
  fireRiskSystem,
  wearRiseSystem,
  healthCheckSystem,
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
