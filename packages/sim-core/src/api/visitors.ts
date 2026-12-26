// What the view says of a visiting caravan (systems/mission/visitors.ts).
import type { SimContext } from "../kernel/state";
import { dayOfTick } from "../systems/city/rules";
import type { VisitorOffer } from "../systems/mission/deal";
import { peopleNow } from "../systems/mission/guest-state";
import { BUY_FIELDS, TERM_WALKER, VISIT_COMING, VISIT_LEAVING, VISIT_STANDING, callerNow, treatMoodOf } from "../systems/mission/visitor-state";
import { offerOf } from "../systems/mission/visitors";

export interface VisitorsAnswer {
  /** "coming": on the way in, or to another store; "standing": it trades; "leaving": on the way out. */
  readonly stage: "coming" | "standing" | "leaving";
  /** Id of its walker, and of the store it stands by or walks to. */
  readonly walker: number;
  readonly store: number;
  /** The last day it stays, counted from tick 0, and the days until it leaves with today (1 on the last); 0 before it has arrived. */
  readonly lastDay: number;
  readonly daysLeft: number;
  /** What it offers now. Copied: it stays as it is. Null while it cannot be traded with. */
  readonly offer: VisitorOffer | null;
}

/** One caravan that calls on the town: the walker kind that leads it, and the months of its visits. */
export interface CallerAnswer {
  readonly walkerKind: number;
  readonly months: readonly number[];
  /** Goods they buy, as indices into ContentDb.goods. */
  readonly buys: readonly number[];
}

export interface TreatAnswer {
  /** Residents who had some, what the mood has of it now, and the days it still lasts (1 on the last). */
  readonly residents: number;
  readonly mood: number;
  readonly daysLeft: number;
}

export function visitorsAnswer(ctx: SimContext): VisitorsAnswer | null {
  const { state, content } = ctx;
  const v = state.visitors;
  const stage = v.stage === VISIT_COMING ? "coming" : v.stage === VISIT_STANDING ? "standing" : v.stage === VISIT_LEAVING ? "leaving" : null;
  // Guests from far lands have their own answer (guests.ts).
  if (stage === null || peopleNow(state.guests, v) !== null) return null;
  const daysLeft = v.lastDay === 0 ? 0 : v.lastDay + 1 - dayOfTick(content, state.tick);
  return {
    stage, walker: v.walkerPlusOne - 1, store: v.storePlusOne - 1, lastDay: v.lastDay, daysLeft: daysLeft > 0 ? daysLeft : 0,
    offer: stage === "standing" ? offerOf(ctx) : null,
  };
}

/**
 * Index of the walker kind of the caravan whose visit this is, or was last, by the town's own terms; -1 where none
 * calls. After guests from far lands it is the town's first caravan: guests are no caravan and have no shop.
 */
export function callerKind(ctx: SimContext): number {
  const v = ctx.state.visitors;
  const now = callerNow(v);
  const caravan = now !== null && now.months.length === 0 ? v.callers.find(({ months }) => months.length > 0) : now;
  return caravan?.terms[TERM_WALKER] ?? -1;
}

/** The caravans that call on this town, by the town's own terms; guests from far lands are not among them. */
export function callerAnswers(ctx: SimContext): CallerAnswer[] {
  return ctx.state.visitors.callers.filter(({ months }) => months.length > 0).map(({ terms, months, buys }) => ({
    walkerKind: terms[TERM_WALKER] as number, months: Array.from(months), buys: Array.from(buys).filter((_, k) => k % BUY_FIELDS === 0),
  }));
}

export function treatAnswer(ctx: SimContext): TreatAnswer | null {
  const { state, content } = ctx;
  const v = state.visitors;
  if (state.tick >= v.treatUntil || v.treated === 0) return null;
  let residents = 0;
  const b = state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1) residents += b.residents[i] as number;
  const ticks = content.calendar.ticksPerDay;
  return {
    residents: v.treated < residents ? v.treated : residents, mood: treatMoodOf(v, state.tick, residents),
    daysLeft: ((v.treatUntil - state.tick + ticks - 1) / ticks) | 0,
  };
}
