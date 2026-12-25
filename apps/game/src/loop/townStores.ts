// The page of the stores in the town's sheet (D_stores_and_overview; PRD FR-STOR-05): will the
// food last until the harvest, and for every good how much lies in the stores, where the room
// ends, what a month brings and takes, and for how long it lasts. Pure reading and arithmetic.
//
// WHERE THE NUMBERS COME FROM. What was made, handed to the houses, sold and lost in the last
// month that is over: the core's book of goods. What lies in the stores: the same book, so that
// the page, the goals and the knot "A year in store" never differ. What a month needs is counted
// from the people who live here now, by the rules' own rates; for a material it is what the
// workshops took last month.
//
// BARLEY IS MADE ONCE A YEAR. "Made last month" would be nothing for nine months of ten: its row
// has the last harvest in that place, and its arrow sets that harvest against a year of eating.

import type { ContentDb, MissionSpec, TownSheetDef } from "@rc/content";
import { RUIN_RUBBLE, type AnnalMonth, type GoodFlowAnswer, type HouseAnswer, type SimView } from "@rc/sim-core";
import type { FoodOutlookSample, GoodRowSample, ReasonLine, StoresSample } from "@rc/ui";

import { stallGoods } from "../guide/townFacts";
import { fieldFeeds } from "../guide/townSteps";
import type { GoodPicture } from "./cityReadings";
import { highestTier, homeRole, makesGood, sellsGood, storesGood, usesGood } from "./goodChain";

export interface StoresReaderOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly mission: MissionSpec | null;
  readonly picture: GoodPicture;
  readonly tuning: TownSheetDef;
}

export interface Home {
  readonly slot: number;
  readonly house: HouseAnswer;
}

/** The homes people live in, with the core's answer for each. Asked once for a sample. */
export function livedHomes(view: SimView, content: ContentDb): Home[] {
  const { buildings } = view;
  const homes: Home[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || (buildings.residents[slot] ?? 0) === 0 || content.buildings[buildings.kind[slot] ?? -1]?.role !== "house") continue;
    const house = view.house(slot);
    if (house !== null) homes.push({ slot, house });
  }
  return homes;
}

const NO_FLOW: Omit<GoodFlowAnswer, "good"> = { made: 0, used: 0, stored: 0, elsewhere: 0, burnt: 0, cleared: 0, madeNow: 0, usedNow: 0, sold: 0, soldNow: 0, brought: 0, broughtNow: 0 };

/** Units cut in the newest year that had a harvest, and in the one before it; null where there was none. `running`: cut in the month that is not over. */
export function lastHarvests(annals: readonly AnnalMonth[], monthsPerYear: number, yearIndex: number, running: number): { readonly last: number | null; readonly before: number | null } {
  const byYear = new Map<number, number>([[yearIndex, running]]);
  for (const row of annals) {
    const year = Math.floor(row.month / monthsPerYear);
    byYear.set(year, (byYear.get(year) ?? 0) + row.harvestCut);
  }
  const cut = (year: number): number | null => {
    const units = byYear.get(year) ?? 0;
    return units > 0 ? units : null;
  };
  const newest = cut(yearIndex) === null ? yearIndex - 1 : yearIndex;
  return { last: cut(newest), before: cut(newest - 1) };
}

/** Tenths of a month until the first day of the harvest month; 0 during it. */
export function tenthsToHarvest(content: ContentDb, date: { readonly monthIndex: number; readonly dayIndex: number }): number | null {
  const plot = content.buildings.find((kind) => kind.plot !== null)?.plot;
  if (plot == null) return null;
  const { months, daysPerMonth } = content.calendar;
  if (date.monthIndex === plot.harvestMonth) return 0;
  const whole = (plot.harvestMonth - date.monthIndex + months.length) % months.length;
  // Rounded up: a harvest is never called nearer than it is.
  return Math.ceil(((whole * daysPerMonth - date.dayIndex) * 10) / daysPerMonth);
}

export function createStoresReader({ view, content, mission, picture, tuning }: StoresReaderOptions): (homes?: readonly Home[]) => StoresSample {
  const { buildings } = view;
  const { housing, calendar } = content;
  const highest = highestTier(content, mission);
  const kindAt = (slot: number): ContentDb["buildings"][number] | undefined => content.buildings[buildings.kind[slot] ?? -1];
  const stands = (slot: number): boolean => buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE;
  const allowed = content.buildings.filter((_, index) => mission === null || mission.allowedBuildings.includes(index));
  const isFood = (good: number): boolean => content.goods[good]?.category === "food";
  /** Cut once a year on the plots. */
  const yearly = (good: number): boolean => content.buildings.some((kind) => kind.plot?.crops.some((crop) => crop.good === good) === true);
  /** What this mission can make, whether it is made yet or not. */
  const possible = content.goods.map((_, good) => good).filter((good) => allowed.some((kind) => makesGood(kind, good)));
  const nameOf = (test: (kind: ContentDb["buildings"][number]) => boolean): { key: string } => ({ key: allowed.find(test)?.nameKey ?? "" });
  const anyStands = (test: (kind: ContentDb["buildings"][number]) => boolean): boolean => {
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = kindAt(slot);
      if (stands(slot) && kind !== undefined && test(kind)) return true;
    }
    return false;
  };

  /** Units the standing stores would still take of a good, each by what it was told to do with it; null without such a store. */
  const roomFor = (good: number): number | null => {
    let room: number | null = null;
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = kindAt(slot);
      if (!stands(slot) || kind?.storage == null || !storesGood(kind, content, good)) continue;
      const free = Math.max(0, kind.storage.capacity - buildings.stockTotal(slot));
      const told = buildings.goodPolicy(slot, good);
      const takes = told === null || told.policy === "take" ? free : told.policy === "limit" ? Math.min(free, Math.max(0, told.limit - buildings.stock(slot, good))) : 0;
      room = (room ?? 0) + takes;
    }
    return room;
  };

  const foodOf = (homes: readonly Home[], stored: number, people: number): FoodOutlookSample => {
    const perUnit = housing.foodResidentsPerUnitMonth;
    const tenths = (residentMonths: number): number => Math.floor((residentMonths * 10) / people);
    let atHome = 0;
    for (const { slot } of homes) for (let good = 0; good < content.goods.length; good++) if (isFood(good)) atHome += buildings.stock(slot, good);
    const stalls = stallGoods(view, content, -1);
    const feeds = fieldFeeds(view, content);
    const fields: ReasonLine = feeds === 0 ? { key: "council.stores.fields.none" } : { key: feeds < people ? "council.stores.fields.short" : "council.stores.fields", params: { feeds: { key: "council.span.people", count: feeds }, people } };
    if (people === 0) return { state: "nobody", line: { key: "council.stores.food.nobody" }, storesTenths: 0, allTenths: 0, harvestTenths: null, fields: null, fieldsShort: false };
    const storesTenths = tenths(stored * perUnit);
    const allTenths = tenths((stored + stalls) * perUnit + atHome);
    const until = tenthsToHarvest(content, view.date());
    const more = { storesTenths, allTenths, harvestTenths: until, fields, fieldsShort: feeds < people };
    if (until === 0) {
      const year = calendar.months.length;
      const lasts = storesTenths >= year * 10;
      return { state: "harvest", line: { key: lasts ? "council.stores.food.harvest.enough" : "council.stores.food.harvest", params: { need: Math.ceil((people * year) / perUnit), have: stored } }, ...more };
    }
    if (until === null || allTenths >= until + tuning.harvestSpareTenths) return { state: "lasts", line: { key: "council.stores.food.lasts" }, ...more };
    if (allTenths >= until) return { state: "close", line: { key: "council.stores.food.close" }, ...more };
    const { monthIndex, dayIndex } = view.date();
    const ends = Math.floor((monthIndex * 10 + (dayIndex * 10) / calendar.daysPerMonth + allTenths) / 10) % calendar.months.length;
    return {
      state: "short",
      line: allTenths === 0 ? { key: "council.stores.food.gone" } : { key: "council.stores.food.short", params: { month: { key: calendar.months[ends]?.nameKey ?? "" } } }, ...more,
    };
  };

  const rowOf = (good: number, flow: Omit<GoodFlowAnswer, "good">, homes: readonly Home[], people: number, harvest: number | null): GoodRowSample => {
    const def = content.goods[good];
    const room = roomFor(good);
    const once = yearly(good);
    const lost = flow.burnt + flow.cleared;
    const atStalls = stallGoods(view, content, good);
    const waiting = homes.filter(({ house }) => homeRole(house, content, good, highest) === "waits").length;
    // What a month takes, in tenths of a unit: by the people who use it, or by what the workshops took.
    const users = isFood(good) ? people : homes.reduce((sum, { house }) => sum + (housing.tiers[house.tier]?.goods.includes(good) === true ? house.residents : 0), 0);
    const byWorkshops = content.buildings.some((kind) => usesGood(kind, good));
    const needTenths = isFood(good) ? (users * 10) / housing.foodResidentsPerUnitMonth : users > 0 ? (users * 10) / housing.goodResidentsPerUnitMonth : byWorkshops ? flow.used * 10 : 0;
    const monthsTenths = needTenths === 0 ? null : Math.floor(((flow.stored + atStalls) * 100) / needTenths);
    const change = once ? (harvest === null ? null : harvest - (needTenths * calendar.months.length) / 10) : flow.made + flow.brought - flow.used - flow.sold - lost;
    const still = !once && flow.made + flow.brought + flow.used + flow.sold + lost === 0;
    const maker = anyStands((kind) => makesGood(kind, good));
    const waitingShops = byWorkshops ? countWaitingShops(good) : 0;
    const gap: ReasonLine | null =
      !maker && flow.stored === 0 && possible.includes(good) ? { key: "council.stores.gap.nobody", params: { building: nameOf((kind) => makesGood(kind, good)) } }
        : room === null ? { key: "council.stores.gap.noStore", params: { building: nameOf((kind) => storesGood(kind, content, good)) } }
          : room === 0 ? { key: "council.stores.gap.full" }
            : waiting > 0 && !anyStands((kind) => sellsGood(kind, content, good)) ? { key: "council.stores.gap.noSeller", params: { building: nameOf((kind) => sellsGood(kind, content, good)) } }
              : waiting > 0 ? { key: isFood(good) ? "council.stores.gap.hungry" : "council.stores.gap.homes", params: { homes: waiting } }
                : waitingShops > 0 ? { key: "council.stores.gap.workshops", params: { shops: waitingShops } }
                  : null;
    return {
      good: def?.id ?? "", nameKey: def?.nameKey ?? "", picture: picture(def?.id ?? ""), stored: flow.stored, room, waiting,
      trend: change === null || still ? null : Math.abs(change) <= tuning.trendUnits ? "even" : change > 0 ? "up" : "down",
      harvest: once, made: once ? (harvest ?? 0) : flow.made, used: flow.used, usedBy: users > 0 || !byWorkshops ? "homes" : "workshops", sold: flow.sold, lost,
      monthsTenths, overYear: monthsTenths !== null && monthsTenths > calendar.months.length * 10, gap,
    };
  };
  const countWaitingShops = (good: number): number => {
    let count = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (!stands(slot) || kindAt(slot)?.producer == null) continue;
      const now = buildings.producer(slot);
      if (now?.idle === "noInput" && now.waitsFor === good) count += 1;
    }
    return count;
  };

  return (homes = livedHomes(view, content)) => {
    const book = new Map(view.goodsBook().map((row) => [row.good, row]));
    const goods = content.goods.map((_, good) => good).filter((good) => possible.includes(good) || book.has(good));
    const people = view.city().population;
    const { yearIndex } = view.date();
    const running = goods.reduce((sum, good) => sum + (yearly(good) ? (book.get(good)?.madeNow ?? 0) : 0), 0);
    const { last } = lastHarvests(view.annals(), calendar.months.length, yearIndex, inHarvest() ? running : 0);
    const stored = goods.reduce((sum, good) => sum + (isFood(good) ? (book.get(good)?.stored ?? 0) : 0), 0);
    return { food: foodOf(homes, stored, people), goods: goods.map((good) => rowOf(good, book.get(good) ?? NO_FLOW, homes, people, last)) };
  };

  function inHarvest(): boolean {
    return tenthsToHarvest(content, view.date()) === 0;
  }
}
