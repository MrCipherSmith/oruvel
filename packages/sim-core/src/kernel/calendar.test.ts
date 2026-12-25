import { compileContent, loadBaseContent, rawBaseContent } from "@rc/content";
import type { RawContent } from "@rc/content";
import { describe, expect, it } from "vitest";
import {
  dateAtTick, daysPerYear, monthsPerYear, tickAtDate, ticksPerMonth, ticksPerSeason, ticksPerYear,
} from "./calendar";

const calendar = loadBaseContent().calendar;

/** A copy of the shipped data with other season lengths: only the data differs. */
function contentWithSeasonLengths(lengths: readonly number[]): RawContent {
  const base = rawBaseContent.calendar as {
    seasons: { id: string; nameKey: string; months: { id: string; nameKey: string }[] }[];
  };
  const months = base.seasons.flatMap((s) => s.months);
  const extra = (n: number) => ({ id: `extra_${String(n)}`, nameKey: `calendar.month.extra_${String(n)}` });
  let next = 0;
  const seasons = base.seasons.map((season, s) => {
    const own: { id: string; nameKey: string }[] = [];
    for (let i = 0; i < (lengths[s] ?? 0); i++) own.push(months[next++] ?? extra(next));
    return { ...season, months: own };
  });
  return { ...rawBaseContent, calendar: { ...base, seasons } };
}

describe("calendar from calendar.json", () => {
  it("one year is 9,600 ticks: 40 ticks a day, 24 days a month, ten months", () => {
    expect(calendar.ticksPerDay).toBe(40);
    expect(calendar.daysPerMonth).toBe(24);
    expect(monthsPerYear(calendar)).toBe(10);
    expect(ticksPerMonth(calendar)).toBe(960);
    expect(daysPerYear(calendar)).toBe(240);
    expect(ticksPerYear(calendar)).toBe(9600);
  });

  it("has three seasons of 3, 4 and 3 months", () => {
    expect(calendar.seasons.map((s) => s.monthCount)).toEqual([3, 4, 3]);
    expect(calendar.seasons.map((s) => s.firstMonth)).toEqual([0, 3, 7]);
    expect(calendar.seasons.map((_, i) => ticksPerSeason(calendar, i))).toEqual([2880, 3840, 2880]);
    expect(calendar.months.map((m) => m.season)).toEqual([0, 0, 0, 1, 1, 1, 1, 2, 2, 2]);
  });

  it("names months and seasons by text key, never by text", () => {
    for (const month of calendar.months) expect(month.nameKey).toBe(`calendar.month.${month.id}`);
    for (const season of calendar.seasons) expect(season.nameKey).toBe(`calendar.season.${season.id}`);
  });

  it("turns ticks into dates", () => {
    expect(dateAtTick(calendar, 0)).toEqual({
      yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0,
    });
    expect(dateAtTick(calendar, 39).dayIndex).toBe(0);
    expect(dateAtTick(calendar, 40).dayIndex).toBe(1);
    expect(dateAtTick(calendar, 959)).toMatchObject({ monthIndex: 0, dayIndex: 23, tickOfDay: 39 });
    expect(dateAtTick(calendar, 960)).toMatchObject({ monthIndex: 1, dayIndex: 0, tickOfDay: 0 });
    // Season boundaries fall after months 3 and 7.
    expect(dateAtTick(calendar, 3 * 960 - 1).seasonIndex).toBe(0);
    expect(dateAtTick(calendar, 3 * 960).seasonIndex).toBe(1);
    expect(dateAtTick(calendar, 7 * 960 - 1).seasonIndex).toBe(1);
    expect(dateAtTick(calendar, 7 * 960).seasonIndex).toBe(2);
    // The year turns after its last day.
    expect(dateAtTick(calendar, 9599)).toMatchObject({ yearIndex: 0, monthIndex: 9, dayIndex: 23, dayOfYear: 239 });
    expect(dateAtTick(calendar, 9600)).toMatchObject({ yearIndex: 1, monthIndex: 0, dayIndex: 0, dayOfYear: 0 });
    // "day 14 of Sprout, year 6" in zero-based indices.
    const sprout = calendar.months.findIndex((m) => m.id === "sprout");
    const tick = tickAtDate(calendar, 5, sprout, 13);
    expect(dateAtTick(calendar, tick)).toMatchObject({ yearIndex: 5, monthIndex: sprout, dayIndex: 13, seasonIndex: 1 });
  });

  it("changing season lengths in data changes the calendar with no code change", () => {
    const altered = compileContent(contentWithSeasonLengths([2, 5, 4])).calendar;
    expect(altered.seasons.map((s) => s.monthCount)).toEqual([2, 5, 4]);
    expect(monthsPerYear(altered)).toBe(11);
    expect(ticksPerYear(altered)).toBe(11 * 960);
    expect(altered.seasons.map((_, i) => ticksPerSeason(altered, i))).toEqual([1920, 4800, 3840]);
    // The first season now ends after two months, the second after seven.
    expect(dateAtTick(altered, 2 * 960 - 1).seasonIndex).toBe(0);
    expect(dateAtTick(altered, 2 * 960).seasonIndex).toBe(1);
    expect(dateAtTick(altered, 7 * 960).seasonIndex).toBe(2);
    expect(dateAtTick(altered, 11 * 960).yearIndex).toBe(1);
    // The shipped calendar is untouched by the experiment.
    expect(ticksPerYear(loadBaseContent().calendar)).toBe(9600);
  });

  it("changing day and month lengths in data changes the calendar too", () => {
    // The flood curve names days of months, so it is cut to the shorter month as well. The caravan's visits
    // are counted in days and would run into each other: the missions are left without them.
    const flood = rawBaseContent.flood as { curve: { day: number }[] };
    const raw = {
      ...rawBaseContent,
      calendar: { ...(rawBaseContent.calendar as object), ticksPerDay: 50, daysPerMonth: 20 },
      flood: { ...flood, curve: flood.curve.map((point) => ({ ...point, day: Math.min(point.day, 20) })) },
      missions: rawBaseContent.missions.map((mission) => ({ ...(mission as object), visitors: null })),
    };
    const altered = compileContent(raw).calendar;
    expect(ticksPerMonth(altered)).toBe(1000);
    expect(ticksPerYear(altered)).toBe(10000);
    expect(dateAtTick(altered, 1000)).toMatchObject({ monthIndex: 1, dayIndex: 0 });
  });
});
