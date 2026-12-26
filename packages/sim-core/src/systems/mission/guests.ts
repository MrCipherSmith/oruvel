// Guests from far lands (PRD FR-TRAD-14; decision D_far_guests).
//
// WHEN. A mission may name `guests`: some peoples, a month, the years between which the first of them come and the years
// from one visit to the next. On the first day of that month in such a year one people falls due. NOBODY COMES A
// SECOND TIME before all have come, and nobody twice in a row. Year and people are drawn (guest-calendar.ts). A people
// the town cannot receive goes on without a word and tries again the next year; only a visit that took place counts.
//
// HOW THEY COME is what every caravan does (visitors.ts): they need enough residents, nothing burning, no month of
// hunger or thirst counted and a sound store on a road that keeps food; they walk in, stand by the oldest one
// and leave when their days are over. While a caravan is here they wait outside, and a caravan waits for them.
//
// THE CHOICE ("answerGuests") is made once in a visit, while they stand. There are two, and doing nothing is
// the third: they rest and move on, and that costs nothing. What a choice does:
//   slow_fire  for `days` days the risk of fire rises by `amount` percent less in every building;
//   mood       for `days` days the mood is `amount` higher, for everybody: it is a sight or a tale, not a ware;
//   harvest    every plot that is cut within `days` days gives `amount` percent more;
//   sell       they take `units` of a good out of the stores and pay `amount` rings;
//   tree       they take `units` of a good and leave a sapling.
// ONE GIFT LASTS AT A TIME. A new one takes the place of the old one; the content sees to it that the old one is
// over before the next guests can come.
//
// THE SAPLING is planted at once, beside the newest garden without one, and where there is no garden beside the store
// they stand by. The page says so beforehand. Whoever wants it elsewhere builds a garden bed there first: that
// is the build tool everybody knows already, and on a phone it is easier than one more way of placing something.
import type { AnswerGuestsCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { idOfSlot } from "../../entities/stores";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { kindOf } from "../city/rules";
import {
  CHOICE_AMOUNT, CHOICE_DAYS, CHOICE_FIELDS, CHOICE_GOOD_PLUS_ONE, CHOICE_REACH, CHOICE_UNITS, GIFT_SELL, GIFT_TREE, GUEST_CHOICES, peopleNow, treeAt,
} from "./guest-state";
import type { PeopleState } from "./guest-state";
import { LEDGER_TRADE, bookIncome, unitsInStores } from "./mission";
import { plantTree } from "./trees";
import { TERM_WALKER, VISIT_STANDING } from "./visitor-state";
import { takeFromStores } from "./visitors";

/** Id of the building a sapling would be planted beside now, or -1: see THE SAPLING. */
export function placeForTree(ctx: SimContext): number {
  const { state, content } = ctx;
  const b = state.buildings;
  let garden = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).role !== "garden" || treeAt(state.guests, idOfSlot(b, i)) !== null) continue;
    if (garden < 0 || (b.builtDay[i] as number) >= (b.builtDay[garden] as number)) garden = i;
  }
  if (garden >= 0) return idOfSlot(b, garden);
  const store = state.visitors.storePlusOne - 1;
  return store >= 0 && treeAt(state.guests, store) === null ? store : -1;
}

/** Null when a choice (0 or 1) could be made now. Shared with the view. */
export function checkAnswer(ctx: SimContext, choice: number): Failure | null {
  const { guests, visitors } = ctx.state;
  const people = peopleNow(guests, visitors);
  if (people === null || visitors.stage !== VISIT_STANDING) return fail("reject.guests.none", -1, -1);
  if (guests.answered !== 0) return fail("reject.guests.answered", -1, -1);
  const row = choice * CHOICE_FIELDS;
  const units = people.choices[row + CHOICE_UNITS] as number;
  if (units > 0 && unitsInStores(ctx, (people.choices[row + CHOICE_GOOD_PLUS_ONE] as number) - 1) < units) return fail("reject.guests.stores", -1, -1);
  return people.choices[row] === GIFT_TREE && placeForTree(ctx) < 0 ? fail("reject.guests.noPlace", -1, -1) : null;
}

export function answerGuests(ctx: SimContext, cmd: AnswerGuestsCommand): Failure | null {
  if (cmd.choice < 0 || cmd.choice >= GUEST_CHOICES) return fail("reject.command.malformed", -1, -1);
  const refused = checkAnswer(ctx, cmd.choice);
  if (refused !== null) return refused;
  const { state, content } = ctx;
  const { guests, visitors } = state;
  const people = peopleNow(guests, visitors) as PeopleState;
  const row = cmd.choice * CHOICE_FIELDS;
  const gift = people.choices[row] as number;
  const amount = people.choices[row + CHOICE_AMOUNT] as number;
  const units = people.choices[row + CHOICE_UNITS] as number;
  let place = -1;
  if (units > 0) takeFromStores(ctx, (people.choices[row + CHOICE_GOOD_PLUS_ONE] as number) - 1, units);
  if (gift === GIFT_SELL) bookIncome(state, LEDGER_TRADE, amount);
  else if (gift === GIFT_TREE) {
    place = placeForTree(ctx);
    plantTree(state, { building: place, amount, reach: people.choices[row + CHOICE_REACH] as number });
  } else {
    guests.giftPlusOne = gift + 1;
    guests.giftAmount = amount;
    guests.giftUntil = state.tick + (people.choices[row + CHOICE_DAYS] as number) * content.calendar.ticksPerDay;
  }
  guests.answered = cmd.choice + 1;
  ctx.events.push({ kind: "guestsAnswered", walkerKind: ctx.state.visitors.callers[people.caller]?.terms[TERM_WALKER] ?? -1, choice: cmd.choice, place, units, rings: gift === GIFT_SELL ? amount : 0 });
  return null;
}
