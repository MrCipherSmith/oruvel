// The shipped calendar for the demo page and the component tests, read straight from the
// raw `calendar.json` document. The game itself passes `ContentDb.calendar` to the bridge;
// this reader exists so that the interface can be shown and tested on its own, whatever the
// state of the other content tables. It does no validation: that is the content compiler's.

import { rawBaseContent, type CalendarDef, type MonthDef, type SeasonDef } from "@rc/content";

interface RawNamed {
  readonly id: string;
  readonly nameKey: string;
}

interface RawCalendar {
  readonly tickMs: number;
  readonly ticksPerDay: number;
  readonly daysPerMonth: number;
  readonly seasons: readonly (RawNamed & { readonly months: readonly RawNamed[] })[];
}

export function shippedCalendar(): CalendarDef {
  const raw = rawBaseContent.calendar as RawCalendar;
  const seasons: SeasonDef[] = [];
  const months: MonthDef[] = [];
  raw.seasons.forEach((season, index) => {
    seasons.push({ id: season.id, nameKey: season.nameKey, firstMonth: months.length, monthCount: season.months.length });
    for (const month of season.months) {
      months.push({ id: month.id, nameKey: month.nameKey, season: index });
    }
  });
  return { tickMs: raw.tickMs, ticksPerDay: raw.ticksPerDay, daysPerMonth: raw.daysPerMonth, seasons, months };
}
