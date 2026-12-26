// How old a grove is (see grove.ts). Apart from it, because the rule of the hands
// (systems/city/rules.ts) asks as well, and grove.ts asks that rule.
import type { ContentDb, GroveDef } from "@rc/content";
import { daysPerYear } from "../../kernel/calendar";

/** Whole years of a grove planted on `builtDay`, counted from the city's first day; it stops at the age at which it bears. */
export function groveAge(content: ContentDb, grove: GroveDef, builtDay: number, tick: number): number {
  const { calendar } = content;
  const year = daysPerYear(calendar);
  const today = (tick / calendar.ticksPerDay) | 0;
  const growDay = grove.growsInMonth * calendar.daysPerMonth;
  // The first day on which it could grow older is the first growing day at or after this one.
  const ready = builtDay + grove.fullYearMonths * calendar.daysPerMonth;
  const wait = (((growDay - ready) % year) + year) % year;
  const first = ready + wait;
  if (today < first) return 0;
  const age = (((today - first) / year) | 0) + 1;
  return age < grove.bearsFromAge ? age : grove.bearsFromAge;
}
