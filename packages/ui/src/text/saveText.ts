// Texts of a save record: the in-game date, the time played and the real date. Plain
// functions that read the current language, so a component that calls them during render
// follows a language switch like any other text.

import type { CalendarDef } from "@rc/content";

import { dateParts } from "../calendarDate";
import { language, num, t } from "./runtime";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/** "Day 14 · Sprout": the same wording as the status cluster. */
export function gameDayText(calendar: CalendarDef, dayOfYear: number): string {
  const { day, month } = dateParts(calendar, dayOfYear);
  return month === null ? t("ui.saves.unknown") : t("ui.date.short", { day, month: { key: month.nameKey } });
}

/** "Greening · year 6". */
export function gameSeasonText(calendar: CalendarDef, year: number, dayOfYear: number): string {
  const { season } = dateParts(calendar, dayOfYear);
  return season === null ? t("ui.saves.unknown") : t("ui.date.seasonYear", { season: { key: season.nameKey }, year });
}

/** "Day 14 · Sprout · year 6": the date on one line. */
export function gameDateText(calendar: CalendarDef, year: number, dayOfYear: number): string {
  const { day, month } = dateParts(calendar, dayOfYear);
  return month === null ? t("ui.saves.unknown") : t("ui.date.dayMonthYear", { day, month: { key: month.nameKey }, year });
}

/** Id of the season a day falls in, for the season colour; null with an empty calendar. */
export function seasonId(calendar: CalendarDef, dayOfYear: number): string | null {
  return dateParts(calendar, dayOfYear).season?.id ?? null;
}

/** Time played, in whole minutes: "2 h 40 min", or "40 min" under an hour. */
export function playTimeText(playSeconds: number): string {
  const totalMinutes = Math.max(0, Math.floor(playSeconds / SECONDS_PER_MINUTE));
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes - hours * MINUTES_PER_HOUR;
  if (hours === 0) return t("ui.saves.playTime.m", { minutes: num(minutes) });
  return t("ui.saves.playTime.hm", { hours: num(hours), minutes: String(minutes).padStart(2, "0") });
}

const formats = new Map<string, Intl.DateTimeFormat>();

/**
 * The real date and time of a save in the language's own order. `timeZone` is the player's
 * zone when left out; tests and the demo page name one so that their output does not depend
 * on the machine.
 */
export function realDateText(savedAtMs: number, timeZone?: string): string {
  const id = `${language.value}/${timeZone ?? ""}`;
  let format = formats.get(id);
  if (format === undefined) {
    format = new Intl.DateTimeFormat(language.value, {
      day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
      ...(timeZone === undefined ? {} : { timeZone }),
    });
    formats.set(id, format);
  }
  return format.format(savedAtMs);
}

/** The same moment in the machine-readable form of a `<time>` element. */
export const realDateIso = (savedAtMs: number): string => new Date(savedAtMs).toISOString();
