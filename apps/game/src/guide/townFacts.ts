// What the guide, the Herald and the house inspector need to know about the town, read
// from the simulation view and nothing else. Pure reading and counting: no rule lives here.
// The rules these facts are about are the core's (docs/playtest/owner-session-1.md lists
// them with the ticks that show them).

import type { BuildingKindDef, ContentDb, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type HouseAnswer, type SimView } from "@rc/sim-core";

import { fieldFeeds } from "./townSteps";

/** The town in the numbers the guide's steps are checked against. */
export interface TownFacts {
  readonly roadTiles: number;
  readonly houses: number;
  /** Houses with residents. */
  readonly homes: number;
  /** Houses, lived in or not, that no water source reaches: the lots whose panel says "water: no". */
  readonly housesWithoutWater: number;
  /** Those among them in which people live. */
  readonly homesWithoutWater: number;
  /** Lived-in houses with neither water nor food: the ones the Herald's card counts. */
  readonly homesDry: number;
  /** Of the houses without water, those that no well could ever reach: there is no groundwater near them. */
  readonly housesBeyondWells: number;
  /** Lived-in houses without water that a well could reach. */
  readonly homesWellCouldServe: number;
  /** Where the next families can go (`freeRoom`). */
  readonly room: FreeRoom;
  readonly wells: number;
  readonly plots: number;
  readonly storages: number;
  readonly stalls: number;
  /** Watch posts: other posts that send somebody round (healer, reckoner) are not among them. */
  readonly posts: number;
  /** Tiles under plots, and how many of each kind of building stand (rubble left out), by content id. */
  readonly fieldTiles: number;
  /** People those plots feed for a year (`townSteps.fieldFeeds`), and people who are walking to a house here now. */
  readonly fieldFeeds: number;
  readonly coming: number;
  readonly standing: ReadonlyMap<string, number>;
  /** Those of them no road touches: they stand and do nothing. */
  readonly offRoad: ReadonlyMap<string, number>;
  /** The highest fire risk of a building that stands (not rubble); 0 in a town where nothing can burn. */
  readonly fireRiskTop: number;
  /** Stores that take food: a yard for goods is none of them. Food in them; and in stalls, with what their buyers carry to them. */
  readonly storedFood: number;
  readonly stallFood: number;
  /** Storage buildings that work now (road and hands), and those among them with room. */
  readonly storagesWorking: number;
  readonly storagesWithRoom: number;
  /** Storage buildings with room, working or not; and those among them that a road reaches. */
  readonly storagesRoomy: number;
  readonly storagesRoomyByRoad: number;
}

/**
 * What a house has of the two things that keep its people. THE ONE SOURCE for the guide's
 * line, the Herald's card and the house's panel, so that the three can never give
 * different counts on one screen (docs/playtest/browser-round-1/breaker.md, D-5):
 *   - "without water": `!water`, lived in or not (the panel's "water: no", the guide's count);
 *   - "dry": lived in, `!water` and `!food` (the Herald's "without water and food").
 */
export interface HouseSupply {
  readonly lived: boolean;
  readonly water: boolean;
  readonly food: boolean;
  /** Lived in, with neither water nor food: its people will leave. */
  readonly dry: boolean;
}

export function houseSupply(house: HouseAnswer, content: ContentDb): HouseSupply {
  const lived = house.residents > 0;
  const water = house.waterLevel > 0;
  const food = house.larder.some((held) => content.goods[held.good]?.category === "food");
  return { lived, water, food, dry: lived && !water && !food };
}

const kindAt = (view: SimView, content: ContentDb, slot: number): BuildingKindDef | undefined =>
  view.buildings.alive[slot] === 1 ? content.buildings[view.buildings.kind[slot] ?? -1] : undefined;

/** Whether a kind is a store that takes food: a granary, not a yard for the goods of workshops. */
export const storesFood = (kind: Pick<BuildingKindDef, "role" | "storage">): boolean => kind.role === "storage" && (kind.storage?.accepts.includes("food") ?? true);

const foodIn = (view: SimView, content: ContentDb, slot: number): number => {
  let total = 0;
  for (let good = 0; good < content.goods.length; good++) {
    if (content.goods[good]?.category === "food") total += view.buildings.stock(slot, good);
  }
  return total;
};

/** The widest reach of a water source the content has: a well's, in mission 1. */
export function waterReach(content: ContentDb): number {
  return content.buildings.reduce((most, kind) => Math.max(most, kind.water?.radius ?? 0), 0);
}

/** True when a well dug somewhere could reach this footprint. */
export type WellCouldReach = (x: number, y: number, w: number, h: number) => boolean;

/**
 * The free places of a town by what the ground gives them. Families take the lots with water
 * first, and a town that has stood sends nobody to a dry one (the core's migration.ts), so
 * water keeps people away only when no place with water is free. THE ONE SOURCE for the
 * guide's step of the well and for the advice about missing hands: one empty lot beside a
 * well's reach is no trouble of a town with thirty places by the water (browser round 3,
 * efficiency player D-2).
 */
export interface FreeRoom {
  /** Places in houses that have water. */
  readonly watered: number;
  /** Houses with a free place and no water: those a well could reach, and those beyond any well. */
  readonly dryLots: number;
  readonly dryLotsBeyond: number;
  /** The empty ones among `dryLots`: nobody lives there and nobody is on the way. */
  readonly emptyDryLots: number;
}

/** Whether this mission has carriers whose water a lot nobody lives in keeps too (D_water_for_empty_lots): then a lot beyond every well is not lost. */
export function carriersWaterLots(view: SimView, content: ContentDb): boolean {
  return content.buildings.some((kind) => kind.watersEmptyLots && view.mission.allowsBuilding(kind.id));
}

/** Counts only what a family could be sent to: a lot by a road, not in rubble, with a way to it. */
export function freeRoom(view: SimView, content: ContentDb, wellCouldReach: WellCouldReach = () => true): FreeRoom {
  const b = view.buildings;
  let watered = 0;
  let dryLots = 0;
  let dryLotsBeyond = 0;
  let emptyDryLots = 0;
  for (let slot = 0; slot < b.slots; slot++) {
    if (kindAt(view, content, slot)?.role !== "house" || b.report(slot) !== null || !b.hasRoadAccess(slot)) continue;
    const house = view.house(slot);
    const free = house === null ? 0 : house.capacity - house.residents - house.arriving;
    if (house === null || free <= 0) continue;
    if (house.waterLevel > 0) watered += free;
    else if (!wellCouldReach(b.x[slot] ?? 0, b.y[slot] ?? 0, b.w[slot] ?? 1, b.h[slot] ?? 1)) dryLotsBeyond += 1;
    else {
      dryLots += 1;
      if (house.residents === 0 && house.arriving === 0) emptyDryLots += 1;
    }
  }
  return { watered, dryLots, dryLotsBeyond, emptyDryLots };
}

/** Without `wellCouldReach` every house counts as one a well could reach. */
export function townFacts(view: SimView, content: ContentDb, wellCouldReach: WellCouldReach = () => true): TownFacts {
  const buildings = view.buildings;
  let houses = 0;
  let homes = 0;
  let housesWithoutWater = 0;
  let homesWithoutWater = 0;
  let homesDry = 0;
  let housesBeyondWells = 0;
  let homesWellCouldServe = 0;
  let wells = 0;
  let plots = 0;
  let storages = 0;
  let stalls = 0;
  let posts = 0;
  let fieldTiles = 0;
  let coming = 0;
  const standing = new Map<string, number>();
  const offRoad = new Map<string, number>();
  let fireRiskTop = 0;
  let storedFood = 0;
  let stallFood = 0;
  let storagesWorking = 0;
  let storagesWithRoom = 0;
  let storagesRoomy = 0;
  let storagesRoomyByRoad = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = kindAt(view, content, slot);
    if (kind === undefined) continue;
    // Rubble is counted as what it was: a burnt house is still a lot to rebuild. Its risk is spent.
    if (buildings.ruin[slot] !== RUIN_RUBBLE) {
      fireRiskTop = Math.max(fireRiskTop, buildings.fireRisk[slot] ?? 0);
      standing.set(kind.id, (standing.get(kind.id) ?? 0) + 1);
      if (buildings.report(slot) === "report.noRoad") offRoad.set(kind.id, (offRoad.get(kind.id) ?? 0) + 1);
    }
    switch (kind.role) {
      case "house": {
        houses += 1;
        coming += buildings.arriving[slot] ?? 0;
        // The core's own answer, so that the guide can never disagree with the house's inspector.
        const house = view.house(slot);
        const supply = house === null ? null : houseSupply(house, content);
        if (supply?.lived === true) homes += 1;
        if (supply?.dry === true) homesDry += 1;
        if (supply?.water !== true) {
          housesWithoutWater += 1;
          if (supply?.lived === true) homesWithoutWater += 1;
          if (!wellCouldReach(buildings.x[slot] ?? 0, buildings.y[slot] ?? 0, buildings.w[slot] ?? 1, buildings.h[slot] ?? 1)) housesBeyondWells += 1;
          else if (supply?.lived === true) homesWellCouldServe += 1;
        }
        break;
      }
      case "water_source":
        wells += 1;
        break;
      case "farm_plot":
        plots += 1;
        fieldTiles += (buildings.w[slot] ?? 1) * (buildings.h[slot] ?? 1);
        break;
      case "storage": {
        if (!storesFood(kind)) break;
        storages += 1;
        storedFood += foodIn(view, content, slot);
        const working = buildings.hasRoadAccess(slot) && (buildings.workersNeeded(slot) === 0 || buildings.efficiency(slot) >= content.labour.minEfficiencyPercent);
        const roomy = kind.storage !== null && buildings.stockTotal(slot) < kind.storage.capacity;
        if (roomy) {
          storagesRoomy += 1;
          if (buildings.hasRoadAccess(slot)) storagesRoomyByRoad += 1;
        }
        if (working) {
          storagesWorking += 1;
          if (roomy) storagesWithRoom += 1;
        }
        break;
      }
      case "vendor":
        stalls += 1;
        break;
      case "service_post":
        if (kind.service === content.risk.fireService) posts += 1;
        break;
      default:
    }
  }
  stallFood = stallGoods(view, content, -1);
  const road = view.grid.layers.road;
  let roadTiles = 0;
  for (let t = 0; t < view.grid.width * view.grid.height; t++) if ((road[t] ?? 0) !== 0) roadTiles += 1;
  return { roadTiles, houses, homes, housesWithoutWater, homesWithoutWater, homesDry, housesBeyondWells, homesWellCouldServe, room: freeRoom(view, content, wellCouldReach), wells, plots, storages, stalls, posts, fieldTiles, fieldFeeds: fieldFeeds(view, content), coming, standing, offRoad, fireRiskTop, storedFood, stallFood, storagesWorking, storagesWithRoom, storagesRoomy, storagesRoomyByRoad };
}

/** A counted noun as a text parameter: "5 клеток", "2 месяца". */
export const span = (unit: "months" | "days" | "tiles" | "houses", count: number): { readonly key: string; readonly count: number } => ({ key: `guide.span.${unit}`, count });

/**
 * Units of a good (of every food, for -1) that the stalls have: what stands in them and what
 * their buyers carry to them. A buyer's load is the stalls' already: it left the store, and
 * without it the town would read as empty for the hours of the buyer's walk. The goal's note,
 * the Herald's card about empty stores and a house's panel all count by this.
 */
export function stallGoods(view: Pick<SimView, "buildings" | "walkers">, content: ContentDb, good: number): number {
  const { buildings, walkers } = view;
  const wanted = (index: number): boolean => (good >= 0 ? index === good : content.goods[index]?.category === "food");
  const isStall = (slot: number): boolean => slot >= 0 && buildings.alive[slot] === 1 && content.buildings[buildings.kind[slot] ?? -1]?.role === "vendor";
  let total = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (!isStall(slot)) continue;
    for (let index = 0; index < content.goods.length; index++) if (wanted(index)) total += buildings.stock(slot, index);
  }
  for (let slot = 0; slot < walkers.slots; slot++) {
    if (walkers.alive[slot] !== 1 || (walkers.amount[slot] ?? 0) <= 0) continue;
    // A vendor's amount is an allowance on its stall's stock, not goods in hand.
    if (content.walkers.kinds[walkers.kind[slot] ?? -1]?.behaviour === "patrol") continue;
    const owner = walkers.ownerOf(slot);
    if (!isStall(owner < 0 ? -1 : buildings.slotOf(owner))) continue;
    if (wanted(walkers.goodOf(slot))) total += walkers.amount[slot] ?? 0;
  }
  return total;
}

/** The name of the month in which the first plot kind of the content is cut, or null. */
export function harvestMonthKey(content: ContentDb): TextKey | null {
  const plot = content.buildings.find((kind) => kind.plot !== null)?.plot;
  return plot == null ? null : (content.calendar.months[plot.harvestMonth]?.nameKey ?? null);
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

/**
 * Where a well could reach. The ground does not change in a mission, so it is asked once.
 * The answer is true when a tile within `reach` tiles of the footprint lies over
 * groundwater: a well dug there would give the footprint water.
 */
export function createGroundwater(view: SimView, reach: number): WellCouldReach {
  let wet: Uint8Array | null = null;
  return (x, y, w, h) => {
    wet ??= view.groundwater();
    const { width, height } = view.grid;
    for (let ty = Math.max(0, y - reach); ty <= Math.min(height - 1, y + h - 1 + reach); ty++) {
      for (let tx = Math.max(0, x - reach); tx <= Math.min(width - 1, x + w - 1 + reach); tx++) {
        if (wet[ty * width + tx] === 1) return true;
      }
    }
    return false;
  };
}
