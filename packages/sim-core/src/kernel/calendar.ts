// The calendar: pure functions from the integer tick counter to a date. Every length comes
// from CalendarDef (calendar.json): ticks per day, days per month, and the list of seasons
// with their months. Nothing here assumes equal seasons or a particular month count.
import type { CalendarDef } from "@rc/content";
import { checkedMul } from "./fixed";
import { SimInvariantError } from "./errors";

export function monthsPerYear(calendar: CalendarDef): number {
  return calendar.months.length;
}

export function daysPerYear(calendar: CalendarDef): number {
  return checkedMul(calendar.daysPerMonth, calendar.months.length);
}

export function ticksPerMonth(calendar: CalendarDef): number {
  return checkedMul(calendar.ticksPerDay, calendar.daysPerMonth);
}

export function ticksPerYear(calendar: CalendarDef): number {
  return checkedMul(ticksPerMonth(calendar), calendar.months.length);
}

/** Ticks in one season: its month count times the month length. */
export function ticksPerSeason(calendar: CalendarDef, seasonIndex: number): number {
  const season = calendar.seasons[seasonIndex];
  if (season === undefined) throw new SimInvariantError(`no season ${String(seasonIndex)}`);
  return checkedMul(ticksPerMonth(calendar), season.monthCount);
}

/**
 * A date. All fields are zero-based indices: the first day of the first month of the first
 * year is { yearIndex: 0, monthIndex: 0, dayIndex: 0 }. The interface adds 1 for display
 * and looks the month and season names up by their text keys.
 */
export interface CalendarDate {
  yearIndex: number;
  /** Index into CalendarDef.months. */
  monthIndex: number;
  /** Index into CalendarDef.seasons. */
  seasonIndex: number;
  /** Day within the month. */
  dayIndex: number;
  /** Day within the year. */
  dayOfYear: number;
  /** Tick within the day. */
  tickOfDay: number;
}

/** Writes the date of a tick into `out` (no allocation) and returns it. */
export function dateAtTickInto(calendar: CalendarDef, tick: number, out: CalendarDate): CalendarDate {
  if ((tick | 0) !== tick || tick < 0) throw new SimInvariantError(`bad tick ${String(tick)}`);
  const perDay = calendar.ticksPerDay;
  const perMonth = ticksPerMonth(calendar);
  const perYear = ticksPerYear(calendar);
  const tickOfYear = tick % perYear;
  const monthIndex = (tickOfYear / perMonth) | 0;
  const month = calendar.months[monthIndex];
  if (month === undefined) throw new SimInvariantError(`no month ${String(monthIndex)}`);
  const tickOfMonth = tickOfYear % perMonth;
  out.yearIndex = (tick / perYear) | 0;
  out.monthIndex = monthIndex;
  out.seasonIndex = month.season;
  out.dayIndex = (tickOfMonth / perDay) | 0;
  out.dayOfYear = (tickOfYear / perDay) | 0;
  out.tickOfDay = tickOfMonth % perDay;
  return out;
}

export function dateAtTick(calendar: CalendarDef, tick: number): CalendarDate {
  return dateAtTickInto(calendar, tick, {
    yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0,
  });
}

/** The first tick of a given day; the inverse of dateAtTick for tickOfDay 0. */
export function tickAtDate(calendar: CalendarDef, yearIndex: number, monthIndex: number, dayIndex: number): number {
  if (monthIndex < 0 || monthIndex >= calendar.months.length || dayIndex < 0 || dayIndex >= calendar.daysPerMonth || yearIndex < 0) {
    throw new SimInvariantError("tickAtDate: no such date");
  }
  const days = checkedMul(yearIndex, daysPerYear(calendar)) + checkedMul(monthIndex, calendar.daysPerMonth) + dayIndex;
  return checkedMul(days, calendar.ticksPerDay);
}
