// A day of the year in calendar terms. Season lengths and the month count are data
// (`calendar.json`): nothing here assumes equal seasons or a fixed number of months.

import type { CalendarDef, MonthDef, SeasonDef } from "@rc/content";

export interface DateParts {
  /** Day of the month, counted from 1. */
  readonly day: number;
  readonly month: MonthDef | null;
  readonly season: SeasonDef | null;
  /** Days until the first day of the next season. */
  readonly daysToNextSeason: number;
}

export const daysPerYear = (calendar: CalendarDef): number => calendar.months.length * calendar.daysPerMonth;

export function dateParts(calendar: CalendarDef, dayOfYear: number): DateParts {
  const lastDay = Math.max(0, daysPerYear(calendar) - 1);
  const dayIndex = Math.min(lastDay, Math.max(0, Math.floor(dayOfYear)));
  const monthIndex = Math.floor(dayIndex / calendar.daysPerMonth);
  const month = calendar.months[monthIndex] ?? null;
  const season = month === null ? null : (calendar.seasons[month.season] ?? null);
  const seasonEnd = season === null ? dayIndex + 1 : (season.firstMonth + season.monthCount) * calendar.daysPerMonth;
  return { day: dayIndex - monthIndex * calendar.daysPerMonth + 1, month, season, daysToNextSeason: seasonEnd - dayIndex };
}
