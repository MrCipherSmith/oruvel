// The harvest comes home (defect D-1 of docs/playtest/owner-session-1.md; PRD FR-FARM-03,
// FR-PROD-03, FR-STOR-06, FR-LABR-03).
//
// Before this rule a town short of hands lost its first harvest for a year or more: fields
// come before stores in the sector order, so at the cut the granary had nobody, the carters
// found no working store, and once the season was over nothing looked at the plot again.
// Now: while a crop waits, every store that can take it gets its smallest working crew
// before the sector order is gone through; whatever lies on a plot is carted, in the season
// and after it; and a plot under water keeps its crop and waits.
import { describe, expect, it } from "vitest";
import { PLOT_IDLE, PLOT_SOWN, createSim } from "../../packages/sim-core/src/index";
import { placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import {
  TICKS_PER_DAY, TICKS_PER_YEAR, buildingKind, content, floodAlways, goodIndex, goodsInTrade, monthStart,
  strictMission, tierIndex, townOf, valley, withFertility,
} from "./town";
import type { Town } from "./town";
import type { MissionDef } from "../../packages/content/src/index";

const BARLEY = goodIndex("barley");
const SHELTER = tierIndex("reed_shelter");
const SICKLE = monthStart("sickle");
const THRESH = monthStart("thresh");
const GRANARY_CREW = buildingKind("granary").workers;
/** The fewest hands at which a granary works: labour.minEfficiencyPercent of its crew, rounded up. */
const SMALLEST_CREW = Math.ceil((GRANARY_CREW * content.labour.minEfficiencyPercent) / 100);

/**
 * A town short of hands: one street, two house lots held at the first tier (10 residents,
 * 3 workers), a well, a 4 x 4 plot (4 hands), a watch post (3) and, when asked for, one
 * granary (6) three road tiles from the plot. Thirteen jobs for three workers.
 */
function shortTown(mission: MissionDef, withGranary: boolean, map = valley(20, 6, 14)): Town {
  const town = townOf(createSim(content, map, mission, 5));
  const refused = town.order(
    placeRoad("road_dirt", [0, 7], [19, 7]), placeLots("house_lot", 10, 5, 13, 6), placeBuilding("well", 12, 4),
    placeBuilding("watch_post", 4, 6), placePlot("flood_plot", 21, 5, 24, 8),
    ...(withGranary ? [placeBuilding("granary", 16, 8)] : []),
  );
  if (refused.length > 0) throw new Error(refused.join());
  return town;
}

describe("harvest hands: data", () => {
  it("takes the smallest working crew from labour.minEfficiencyPercent, with no number of its own", () => {
    expect([GRANARY_CREW, content.labour.minEfficiencyPercent, SMALLEST_CREW]).toEqual([6, 25, 2]);
  });
});

describe("D-1, FR-FARM-03: a town with one granary, a plot and too few hands brings its first harvest in", () => {
  const town = shortTown(strictMission(3000, "fair", SHELTER), true);
  const view = town.view;
  const plot = slotAt(view, 21, 5);
  const post = slotAt(view, 4, 6);
  const granary = slotAt(view, 16, 8);
  const staff = (): number[] => [plot, post, granary].map((slot) => view.buildings.workers(slot));

  town.run(SICKLE - 1);
  const dayBefore = staff();
  const workforce = view.city().workforce;
  const reports = new Set<string>();
  let duringCarting: number[] | null = null;
  while (view.tick < THRESH) {
    town.run(view.tick + 1);
    const report = view.buildings.report(plot);
    if (report !== null) reports.add(report);
    if (duringCarting === null && view.tick > SICKLE + 1 && view.buildings.stock(granary, BARLEY) > 0) duringCarting = staff();
  }

  it("FR-LABR-03: all through the Greening the plot takes every hand and the store has none", () => {
    expect(workforce).toBe(3);
    expect(dayBefore).toEqual([3, 0, 0]);
  });

  it("on the day of the cut the granary already has its smallest working crew, and the plot keeps the rest as carters", () => {
    expect(duringCarting).toEqual([workforce - SMALLEST_CREW, 0, SMALLEST_CREW]);
  });

  it("the first barley is in the granary within the harvest month, and the plot never says 'nowhere to take the harvest'", () => {
    const harvested = town.eventsOf("plotHarvested");
    // Plots are looked at on their own tick of the day, so the cut falls on the first day of Sickle.
    expect(harvested.map((e) => Math.floor(e.tick / TICKS_PER_DAY))).toEqual([SICKLE / TICKS_PER_DAY]);
    const stored = town.eventsOf("goodsStored");
    expect(stored.length).toBeGreaterThan(0);
    expect(stored[0]?.tick).toBeGreaterThan(harvested[0]?.tick ?? 0);
    expect(stored[0]?.tick).toBeLessThan(SICKLE + 2 * TICKS_PER_DAY);
    expect([...reports]).toEqual([]);
  });

  it("FR-STOR-06: the whole crop is in the granary before the month is over, nothing is lost, and the hands go back to the sector order", () => {
    const amount = town.eventsOf("plotHarvested")[0]?.amount ?? 0;
    expect(amount).toBeGreaterThan(40);
    expect(view.buildings.stock(granary, BARLEY)).toBe(amount);
    expect(view.buildings.stock(plot, BARLEY)).toBe(0);
    expect(goodsInTrade(view, BARLEY)).toBe(amount);
    expect(view.buildings.state[plot]).toBe(PLOT_IDLE);
    // No crop waits any more: the watch post is served before the store again.
    expect(staff()).toEqual([0, 3, 0]);
  });
});

describe("D-1: a crop that could not be carted in its season is brought in when a store can take it", () => {
  it("with no flood on the plain: the plot asks for carters the day after a granary stands, and the crop is in within days", () => {
    // A meagre flood does not reach the plain of the test valley, so the plot is never under water.
    const mission = { ...strictMission(3000, "meagre", SHELTER), ...floodAlways("meagre") } as MissionDef;
    const town = shortTown(mission, false, withFertility(valley(20, 6, 14), 200));
    const view = town.view;
    const plot = slotAt(view, 21, 5);
    town.run(TICKS_PER_YEAR + 2 * TICKS_PER_DAY);
    const amount = town.eventsOf("plotHarvested")[0]?.amount ?? 0;
    expect(amount).toBeGreaterThan(20);
    // The season is over and no store exists: the crop lies on the idle plot, which holds no hands for it.
    expect(view.buildings.state[plot]).toBe(PLOT_IDLE);
    expect(view.buildings.stock(plot, BARLEY)).toBe(amount);
    expect(view.buildings.report(plot)).toBe("report.cart.nowhere");
    expect(view.buildings.workersNeeded(plot)).toBe(0);
    expect(view.buildings.workers(slotAt(view, 4, 6))).toBe(3);
    expect(town.eventsOf("goodsStored")).toEqual([]);

    expect(town.order(placeBuilding("granary", 16, 8))).toEqual([]);
    const granary = slotAt(view, 16, 8);
    const built = view.tick;
    // One carter per load that lies there, never more than the plot's carters.
    const loads = Math.ceil(amount / (content.walkers.kinds[buildingKind("flood_plot").plot?.carterWalker ?? -1]?.carry ?? 1));
    expect(view.buildings.workersNeeded(plot)).toBe(Math.min(4, loads));
    town.run(built + 12 * TICKS_PER_DAY);
    expect(town.eventsOf("goodsStored")[0]?.tick).toBeLessThan(built + 3 * TICKS_PER_DAY);
    expect(view.buildings.stock(granary, BARLEY)).toBe(amount);
    expect(view.buildings.stock(plot, BARLEY)).toBe(0);
    expect(view.buildings.workersNeeded(plot)).toBe(0);
    expect(view.buildings.report(plot)).toBeNull();
    expect(goodsInTrade(view, BARLEY)).toBe(amount);
  });

  it("FR-FARM-02: when the water returns the crop waits on the plot, whole, and is carted when the water has left", () => {
    const town = shortTown(strictMission(3000, "fair", SHELTER), false);
    const view = town.view;
    const plot = slotAt(view, 21, 5);
    town.run(monthStart("brim", 1));
    const amount = town.eventsOf("plotHarvested")[0]?.amount ?? 0;
    expect(amount).toBeGreaterThan(40);
    // The plot is under water: it holds its crop, asks for nobody and says so.
    expect(view.grid.layers.flood[5 * view.grid.width + 21]).not.toBe(0);
    expect(view.buildings.stock(plot, BARLEY)).toBe(amount);
    // A granary built during the flood changes nothing yet: no carter goes into the water.
    expect(town.order(placeBuilding("granary", 16, 8))).toEqual([]);
    const granary = slotAt(view, 16, 8);
    town.run(monthStart("ebb", 1));
    expect(view.buildings.stock(plot, BARLEY)).toBe(amount);
    expect(view.buildings.workersNeeded(plot)).toBe(0);
    expect(view.buildings.report(plot)).toBe("report.plot.underWater");
    expect(town.eventsOf("goodsStored")).toEqual([]);
    // The water leaves the plain late in Ebb. From the first dry day the idle plot asks for
    // carters and last year's crop goes to the granary; in Mudfoot the plot is sown as usual.
    const wet = (): boolean => {
      for (let y = 5; y <= 8; y++) for (let x = 21; x <= 24; x++) if ((view.grid.layers.flood[y * view.grid.width + x] ?? 0) !== 0) return true;
      return false;
    };
    while (wet()) town.run(view.tick + 1);
    const dry = view.tick;
    expect(dry).toBeGreaterThan(monthStart("ebb", 1));
    expect(dry).toBeLessThan(monthStart("mudfoot", 1));
    expect(town.eventsOf("goodsStored")).toEqual([]);
    town.run(monthStart("sprout", 1));
    expect(view.buildings.state[plot]).toBe(PLOT_SOWN);
    expect(view.buildings.stock(granary, BARLEY)).toBe(amount);
    expect(view.buildings.stock(plot, BARLEY)).toBe(0);
    expect(view.buildings.report(plot)).toBeNull();
    expect(town.eventsOf("goodsStored")[0]?.tick).toBeGreaterThan(dry);
    expect(town.eventsOf("goodsStored")[0]?.tick).toBeLessThan(dry + 3 * TICKS_PER_DAY);
    expect(goodsInTrade(view, BARLEY)).toBe(amount);
  });
});

describe("harvest hands are not taken where they can do nothing", () => {
  it("a full granary gets no crew ahead of the order, and the plot says why its crop stays", () => {
    const town = shortTown(strictMission(3000, "fair", SHELTER), true);
    const view = town.view;
    const plot = slotAt(view, 21, 5);
    const post = slotAt(view, 4, 6);
    const granary = slotAt(view, 16, 8);
    const capacity = buildingKind("granary").storage?.capacity ?? 0;
    town.run(SICKLE - TICKS_PER_DAY);
    expect(town.order({ kind: "devFillStorage", x: 16, y: 8, good: "barley" })).toEqual([]);
    town.run(SICKLE + 3 * TICKS_PER_DAY);
    expect(view.buildings.stockTotal(granary)).toBe(capacity);
    expect([plot, post, granary].map((slot) => view.buildings.workers(slot))).toEqual([3, 0, 0]);
    expect(view.buildings.report(plot)).toBe("report.cart.nowhere");
    expect(view.buildings.stock(plot, BARLEY)).toBe(town.eventsOf("plotHarvested")[0]?.amount);
  });
});
