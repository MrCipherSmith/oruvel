// The purse of a town that pays its own way (PRD 7.10; FR-ECON-02 to 06; decisions
// D_campaign_arc, D_m2_purse). It works only in content with town rules (`ContentDb.town`) and
// in a city that is held to a purse; in mission 1 this file does nothing.
//
// "economy.month" runs on the first tick of every month, before every other system, and
// settles the month that has just ended with the town as that month left it. It comes before
// "ledger.year", so the last month of a year is booked in the year in which it was earned, and
// before "trouble.month", so its figures stand in the row of the month they belong to. The
// founding tick has no month before it. First the tax comes in, then the wages go out, because
// the wages may be paid out of the tax of the same month.
//
// TAX. A house pays while it is ON THE CORD: the reckoner has passed it, and the service it
// brings (`town.taxService`) has not run out. Nothing else remembers the visit, and a house he
// never passes pays nothing. Without a working hall (`town.taxHall`) nobody gathers what is
// owed, and it is not owed later. A house owes
//     residents / 10 x taxPerTenResidents of its tier x percent of the tax step,
// which is a whole number of thousandths of a ring. The thousandths of all houses are added
// up and only the sum is rounded, down, when it goes into the purse. Rounding house by house
// would be a rule of its own: a full hut owes 1.6 rings, and as 2 it would pay a quarter more.
//
// WAGES. Every filled job costs `wageSteps[step] / wageWorkers` rings a month (the whole
// workforce, were `wagesForFilledJobsOnly` false); the sum is rounded down once. Where the
// Council pays the wages nothing is owed.
//
// THE FLOOR (FR-ECON-06). Wages are paid as far as the purse goes: to the debt limit and not
// below. What it cannot pay is lost to the hands, never carried over, and is written into the
// annals (`wagesUnpaid`). The hands stay at work all the same: a hall and a reckoner who
// went home would leave a town that can never gather tax, and so never pay, again. The price is
// the mood: until a month is paid in full it counts `town.unpaidWagesMood` (systems/city/census.ts).
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { emptyCensus, takeCensus } from "../city/census";
import type { Census } from "../city/census";
import { isWorking, kindOf } from "../city/rules";
import { closeBook } from "../goods/book";
import { ANNAL_TAX, ANNAL_WAGES, ANNAL_WAGES_UNPAID, tally } from "../mission/annals";
import { LEDGER_TAX, LEDGER_WAGES, book, bookIncome } from "../mission/mission";

/** Parts of a ring the tax of a house is counted in: residents / 10 x percent / 100. */
export const TAX_PARTS = 1000;

/** The tax hall as it stands: "none" (or rubble), "idle" (no road, too few hands, switched off) or "working". */
export type HallState = "none" | "idle" | "working";

export function hallState(ctx: SimContext): HallState {
  const town = ctx.content.town;
  const b = ctx.state.buildings;
  if (town === null) return "none";
  let found: HallState = "none";
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.kind[i] !== town.taxHall || b.ruin[i] === RUIN_RUBBLE) continue;
    if (isWorking(ctx, i)) return "working";
    found = "idle";
  }
  return found;
}

/** Ticks for which a house is still on the reckoner's cord; 0 when it is not, or where no tax is known. */
export function cordTicksLeft(ctx: SimContext, slot: number): number {
  const town = ctx.content.town;
  if (town === null) return 0;
  const timers = ctx.state.serviceUntil;
  const left = (timers.data[slot * timers.width + town.taxService] as number) - ctx.state.tick;
  return left > 0 ? left : 0;
}

/** What a house owes for a month as it stands, in thousandths of a ring: 0 when it is off the cord. */
export function houseTaxParts(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  const residents = b.residents[slot] as number;
  if (residents === 0 || b.ruin[slot] === RUIN_RUBBLE || cordTicksLeft(ctx, slot) === 0) return 0;
  const yieldPer10 = ctx.content.housing.tiers[b.tier[slot] as number]?.taxPerTenResidents ?? 0;
  return residents * yieldPer10 * (ctx.content.economy.taxStepsPercent[ctx.state.taxStep] as number);
}

/** True in a town that settles its own months. */
export function paysItsWay(ctx: SimContext): boolean {
  return ctx.content.town !== null && ctx.state.sandbox === 0;
}

/** A month's figures in rings. `wagesDue` is `wagesPaid + wagesUnpaid`. */
export interface MonthSum {
  tax: number;
  wagesDue: number;
  wagesPaid: number;
  wagesUnpaid: number;
}

/** What the month would come to if it ended with the town as it stands. Changes nothing. */
export function monthSum(ctx: SimContext, census: Census): MonthSum {
  const out: MonthSum = { tax: 0, wagesDue: 0, wagesPaid: 0, wagesUnpaid: 0 };
  const { state, content } = ctx;
  const town = content.town;
  if (town === null || !paysItsWay(ctx)) return out;
  if (hallState(ctx) === "working") {
    const b = state.buildings;
    let parts = 0;
    for (let i = 0; i < b.highWater; i++) {
      if (b.alive[i] === 1 && kindOf(content, b, i).role === "house") parts += houseTaxParts(ctx, i);
    }
    out.tax = (parts / TAX_PARTS) | 0;
  }
  if (state.councilPaysWages === 0) {
    const hands = town.wagesForFilledJobsOnly ? census.employed : census.workforce;
    out.wagesDue = ((hands * (content.labour.wageSteps[state.wageStep] as number)) / content.labour.wageWorkers) | 0;
    const purse = state.funds + out.tax - state.debtLimit;
    const able = purse > 0 ? purse : 0;
    out.wagesPaid = out.wagesDue < able ? out.wagesDue : able;
    out.wagesUnpaid = out.wagesDue - out.wagesPaid;
  }
  return out;
}

const census = emptyCensus();

function settleMonth(ctx: SimContext): void {
  const state = ctx.state;
  if (state.tick === state.startTick) return;
  // The book of goods turns its page with the month, also where nobody pays wages.
  if (ctx.content.town !== null) closeBook(state);
  if (!paysItsWay(ctx)) return;
  const sum = monthSum(ctx, takeCensus(ctx, census));
  if (bookIncome(state, LEDGER_TAX, sum.tax)) tally(state, ANNAL_TAX, sum.tax);
  book(state, LEDGER_WAGES, -sum.wagesPaid);
  tally(state, ANNAL_WAGES, sum.wagesPaid);
  tally(state, ANNAL_WAGES_UNPAID, sum.wagesUnpaid);
  ctx.events.push({ kind: "monthSettled", tax: sum.tax, wagesDue: sum.wagesDue, wagesPaid: sum.wagesPaid, funds: state.funds });
}

export const economyMonthSystem: SystemDef<SimContext> = { id: "economy.month", cadence: "monthly", staggered: false, run: settleMonth };
