// Groves (PRD FR-FARM-05): producers that grow for years before they give, and then give once a year.
// Months, ages and hands are data (`kind.producer.grove`); what is picked is the kind's one recipe.
//
// AGE. On the first day of `growsInMonth` a grove is a year older if it has stood for
// `fullYearMonths` months by then. So the age follows from the day it was planted and today, and
// nothing about it is saved. A grove rebuilt from rubble stands anew from that day: its palms are
// young again.
//
// THE YEAR'S WORK. Every day adds its hands to `work`, as shares of the full crew: the hand that a
// young grove asks for counts as much as the three of a grown one. On the first day of
// `picksInMonth` a grove that is old enough gives
//     units of the recipe x work / (full crew x days of a year),
// rounded down, and the count begins again, in a young grove as well. The flood has no part in it.
//
// The fruit lies in the grove until its carter has brought all of it away. What no store takes
// stays there: a year's fruit is never refused for want of room.
import type { BuildingKindDef, ContentDb, GroveDef, RecipeDef } from "@rc/content";
import { dateAtTickInto, daysPerYear } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import { mulDiv } from "../../kernel/fixed";
import type { SimContext } from "../../kernel/state";
import { isWorking, staffOf, workersNeededBy } from "../city/rules";
import { moreWork } from "../keepers/boons";
import { BOOK_MADE, enter } from "./book";
import { groveAge } from "./groveage";

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** One day of a grove; called once a day for every grove that is not rubble. */
export function tendGrove(ctx: SimContext, slot: number, kind: BuildingKindDef, grove: GroveDef, recipe: RecipeDef): void {
  const { state, content } = ctx;
  const b = state.buildings;
  const good = recipe.output.good;
  dateAtTickInto(content.calendar, state.tick, date);
  if (date.monthIndex === grove.picksInMonth && date.dayIndex === 0) {
    if (groveAge(content, grove, b.builtDay[slot] as number, state.tick) >= grove.bearsFromAge) {
      const units = mulDiv(recipe.output.units, b.work[slot] as number, kind.workers * daysPerYear(content.calendar));
      const cell = slot * state.stock.width + good;
      const room = 0xffff - (state.stock.data[cell] as number);
      const picked = units < room ? units : room;
      if (picked > 0) {
        state.stock.data[cell] = (state.stock.data[cell] as number) + picked;
        enter(ctx, BOOK_MADE, good, picked);
      }
    }
    b.work[slot] = 0;
  }
  if (!isWorking(ctx, slot)) return;
  const needed = workersNeededBy(ctx, slot);
  const hands = needed === 0 ? kind.workers : ((staffOf(ctx, slot) * kind.workers) / needed) | 0;
  const work = (b.work[slot] as number) + hands + moreWork(ctx, good, hands);
  b.work[slot] = work > 0xffff ? 0xffff : work;
}

/** What the inspector and the picture ask about a grove. */
export interface GroveAnswer {
  /** Whole years, up to the age at which it bears. */
  readonly age: number;
  readonly bears: boolean;
  /** Month (index into the calendar) and year (from 0) of the next picking that gives fruit. */
  readonly nextMonth: number;
  readonly nextYear: number;
}

/** The answer for a grove planted on `builtDay`. */
export function groveAnswer(content: ContentDb, grove: GroveDef, builtDay: number, tick: number): GroveAnswer {
  const { calendar } = content;
  const year = daysPerYear(calendar);
  const age = groveAge(content, grove, builtDay, tick);
  const today = (tick / calendar.ticksPerDay) | 0;
  // The first picking that is still to come, then on, year by year, to the first one at which it is old enough.
  const pickDay = grove.picksInMonth * calendar.daysPerMonth;
  let nextYear = ((today - pickDay + year) / year) | 0;
  while (groveAge(content, grove, builtDay, (nextYear * year + pickDay) * calendar.ticksPerDay) < grove.bearsFromAge) nextYear++;
  return { age, bears: age >= grove.bearsFromAge, nextMonth: grove.picksInMonth, nextYear };
}
