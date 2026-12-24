// A stand-in for the simulation view in the voice tests: only what the voice reads, and every
// part of it can be set. The content is the shipped one. Not shipped.

import type { GoalAnswer, MissionStatus, SimView } from "@rc/sim-core";

import { content } from "../loop/testSupport";

const calendar = content.calendar;
export const TICKS_PER_DAY = calendar.ticksPerDay;
export const DAYS_PER_MONTH = calendar.daysPerMonth;
export const MONTHS = calendar.months.length;
export const TICKS_PER_YEAR = TICKS_PER_DAY * DAYS_PER_MONTH * MONTHS;
/** One height step in the unit of the flood level. */
const STEP = 1024;

export const BARLEY = content.goods.findIndex((good) => good.id === "barley");
export const kindOf = (id: string): number => content.buildings.findIndex((kind) => kind.id === id);

export interface FakeTown {
  readonly view: SimView;
  tick: number;
  population: number;
  /** What the population goal counts, and the stock goal. */
  residents: number;
  barley: number;
  status: MissionStatus;
  /** Deeds the Council would still pay for. */
  openDeeds: number;
  /** Moves the date on. */
  days(count: number): void;
  months(count: number): void;
}

/**
 * A town at the start of mission 1: day 1 of the fourth month of year 1, goals of 250
 * residents and 60 barley. Its river rises through the first month of a year, stands for the
 * second and falls through the third, as the shipped curve does.
 */
export function fakeTown(): FakeTown {
  const level = (tick: number): number => {
    const day = Math.floor((tick % TICKS_PER_YEAR) / TICKS_PER_DAY);
    if (day < DAYS_PER_MONTH) return Math.floor((4 * STEP * day) / DAYS_PER_MONTH);
    if (day < 2 * DAYS_PER_MONTH) return 4 * STEP;
    if (day < 3 * DAYS_PER_MONTH) return Math.floor((4 * STEP * (3 * DAYS_PER_MONTH - day)) / DAYS_PER_MONTH);
    return 0;
  };
  const town: FakeTown = {
    tick: 3 * DAYS_PER_MONTH * TICKS_PER_DAY,
    population: 0,
    residents: 0,
    barley: 0,
    status: "playing",
    openDeeds: 0,
    days(count) { town.tick += count * TICKS_PER_DAY; },
    months(count) { town.tick += count * DAYS_PER_MONTH * TICKS_PER_DAY; },
    view: {
      get tick() { return town.tick; },
      date() {
        const days = Math.floor(town.tick / TICKS_PER_DAY);
        const dayOfYear = days % (DAYS_PER_MONTH * MONTHS);
        return { yearIndex: Math.floor(days / (DAYS_PER_MONTH * MONTHS)), monthIndex: Math.floor(dayOfYear / DAYS_PER_MONTH), dayIndex: dayOfYear % DAYS_PER_MONTH };
      },
      goals(): GoalAnswer[] {
        return [
          { kind: "population", good: -1, tier: -1, current: town.residents, target: 250, met: town.residents >= 250 },
          { kind: "stock", good: BARLEY, tier: -1, current: town.barley, target: 60, met: town.barley >= 60 },
        ];
      },
      get mission() { return { status: town.status, councilSteps: () => Array.from({ length: town.openDeeds }, () => ({ open: true })) }; },
      city: () => ({ population: town.population }),
      flood: { active: true, lowWaterLevel: 0, get levelFp() { return level(town.tick); }, levelFpAt: (tick: number) => level(tick) },
    } as unknown as SimView,
  };
  return town;
}
