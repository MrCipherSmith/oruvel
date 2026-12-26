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

/** A building of the stand-in: only what the voice asks of one. Its id is its place in the list. */
export interface FakeBuilding {
  readonly kind: string;
  /** Units of barley it holds. */
  stock?: number;
  builtDay?: number;
  /** A watch post: whether it works, and the road steps from it to any other building (-1: no road). */
  works?: boolean;
  steps?: number;
}

export interface FakeTown {
  readonly view: SimView;
  tick: number;
  population: number;
  /** What the population goal counts, and the stock goal. */
  residents: number;
  barley: number;
  status: MissionStatus;
  funds: number;
  /** What the Council still holds or sends. */
  rescueGift: number;
  allowance: number;
  grainWaiting: number;
  /** Residents with food at home. */
  fed: number;
  readonly buildings: FakeBuilding[];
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
    funds: 1500,
    rescueGift: 1500,
    allowance: 130,
    grainWaiting: 20,
    fed: 0,
    buildings: [],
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
          { kind: "population", good: -1, tier: -1, strand: -1, knot: -1, building: -1, current: town.residents, target: 250, met: town.residents >= 250 },
          { kind: "stock", good: BARLEY, tier: -1, strand: -1, knot: -1, building: -1, current: town.barley, target: 60, met: town.barley >= 60 },
        ];
      },
      start: { startTick: 3 * DAYS_PER_MONTH * TICKS_PER_DAY },
      get mission() { return { status: town.status, yearlyAllowance: town.allowance, rescueGiftWaiting: town.rescueGift, councilGrainWaiting: town.grainWaiting }; },
      city: () => ({ population: town.population, funds: town.funds, debtLimit: -2000, fedResidents: town.fed }),
      buildings: {
        get slots() { return town.buildings.length; },
        get alive() { return town.buildings.map(() => 1); },
        get ruin() { return town.buildings.map(() => 0); },
        get kind() { return town.buildings.map((building) => kindOf(building.kind)); },
        get builtDay() { return town.buildings.map((building) => building.builtDay ?? 0); },
        slotOf: (id: number) => (id < town.buildings.length ? id : -1),
        stockTotal: (slot: number) => town.buildings[slot]?.stock ?? 0,
        stock: (slot: number, good: number) => (good === BARLEY ? (town.buildings[slot]?.stock ?? 0) : 0),
        workers: (slot: number) => (town.buildings[slot]?.works === true ? 1 : 0),
        workersNeeded: () => 1,
        patrol: (slot: number) => (town.buildings[slot]?.kind === "watch_post" ? { block: town.buildings[slot]?.works === true ? "none" : "hands", stepBudget: 34, intervalNow: 16 } : null),
        roundStepsTo: (slot: number) => town.buildings[slot]?.steps ?? -1,
      },
      flood: { active: true, strengths: content.flood.strengths, lowWaterLevel: 0, get levelFp() { return level(town.tick); }, levelFpAt: (tick: number) => level(tick) },
    } as unknown as SimView,
  };
  return town;
}
