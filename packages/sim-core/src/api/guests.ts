// What the view says of the guests from far lands (systems/mission/guests.ts).
import type { SimContext } from "../kernel/state";
import { dayOfTick } from "../systems/city/rules";
import { CHOICE_FIELDS, GUEST_GIFTS, giftNow, peopleNow } from "../systems/mission/guest-state";
import type { GuestGift } from "../systems/mission/guest-state";
import { checkAnswer, placeForTree } from "../systems/mission/guests";
import { TERM_WALKER, VISIT_COMING, VISIT_LEAVING, VISIT_STANDING } from "../systems/mission/visitor-state";

export interface GuestChoiceAnswer {
  readonly gift: GuestGift;
  readonly amount: number;
  /** Days it lasts, tiles it reaches, the good they take (-1: none) and its units. */
  readonly days: number;
  readonly reach: number;
  readonly good: number;
  readonly units: number;
  /** Null while it can be chosen, else the reason code. */
  readonly refused: string | null;
}

export interface GuestsAnswer {
  readonly walkerKind: number;
  /** "coming": on the way in, or to another store; "standing": they can be asked; "leaving": on the way out. */
  readonly stage: "coming" | "standing" | "leaving";
  /** Id of their walker, and of the store they stand by or walk to. */
  readonly walker: number;
  readonly store: number;
  /** Their last day, counted from tick 0, and the days until they leave with today (1 on the last); 0 before they have arrived. */
  readonly lastDay: number;
  readonly daysLeft: number;
  /** How often this people has been here, this visit included once they stand. */
  readonly visits: number;
  /** What was asked of them on this visit, or -1. */
  readonly answered: number;
  readonly choices: readonly GuestChoiceAnswer[];
  /** Id of the building a sapling would be planted beside now, or -1. */
  readonly place: number;
}

/** One people of this town's calendar, and how often it has been here. */
export interface PeopleAnswer {
  readonly walkerKind: number;
  readonly visits: number;
}

/** A gift that lasts: how much it is, and the days it still works (1 on the last). */
export interface GiftAnswer {
  readonly gift: GuestGift;
  readonly amount: number;
  readonly daysLeft: number;
}

export interface SaplingAnswer {
  readonly building: number;
  readonly amount: number;
  readonly reach: number;
}

const kindOfCaller = (ctx: SimContext, caller: number): number => ctx.state.visitors.callers[caller]?.terms[TERM_WALKER] ?? -1;

export function guestsAnswer(ctx: SimContext): GuestsAnswer | null {
  const { state, content } = ctx;
  const { guests: g, visitors: v } = state;
  const people = peopleNow(g, v);
  const stage = v.stage === VISIT_COMING ? "coming" : v.stage === VISIT_STANDING ? "standing" : v.stage === VISIT_LEAVING ? "leaving" : null;
  if (people === null || stage === null) return null;
  const daysLeft = v.lastDay === 0 ? 0 : v.lastDay + 1 - dayOfTick(content, state.tick);
  const choices: GuestChoiceAnswer[] = [];
  for (let k = 0; k < people.choices.length; k += CHOICE_FIELDS) {
    const [gift, amount, days, reach, good, units] = Array.from(people.choices.subarray(k, k + CHOICE_FIELDS)) as [number, number, number, number, number, number];
    choices.push({ gift: GUEST_GIFTS[gift] as GuestGift, amount, days, reach, good: good - 1, units, refused: checkAnswer(ctx, k / CHOICE_FIELDS)?.reason ?? null });
  }
  return {
    walkerKind: kindOfCaller(ctx, people.caller), stage, walker: v.walkerPlusOne - 1, store: v.storePlusOne - 1, lastDay: v.lastDay, daysLeft: daysLeft > 0 ? daysLeft : 0,
    visits: people.visits, answered: g.answered - 1, choices, place: placeForTree(ctx),
  };
}

export function peopleAnswers(ctx: SimContext): PeopleAnswer[] {
  return ctx.state.guests.peoples.map(({ caller, visits }) => ({ walkerKind: kindOfCaller(ctx, caller), visits }));
}

export function giftAnswer(ctx: SimContext): GiftAnswer | null {
  const { state, content } = ctx;
  const g = state.guests;
  const amount = giftNow(g, g.giftPlusOne - 1, state.tick);
  if (amount === 0) return null;
  const ticks = content.calendar.ticksPerDay;
  return { gift: GUEST_GIFTS[g.giftPlusOne - 1] as GuestGift, amount, daysLeft: ((g.giftUntil - state.tick + ticks - 1) / ticks) | 0 };
}

export function saplingAnswers(ctx: SimContext): SaplingAnswer[] {
  return ctx.state.guests.trees.map((tree) => ({ ...tree }));
}
