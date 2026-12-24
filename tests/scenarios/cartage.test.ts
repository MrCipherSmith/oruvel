// M1-20: well, granary, cartage and the food stall (PRD 7.5: FR-STOR-01, 04, 06; FR-WALK-07;
// FR-WATR-01, 02; the cartage criteria of PRD 7.1 and 7.5).
//
// The PRD's criterion "with a flooded road tile on the only route a carter does not depart
// and the sending building reports 'road under water'" is played with a stall's buyer: the
// harvest carter only works in Sickle, when no flood stands on the plain. Both are sent by
// the same rule.
import { describe, expect, it } from "vitest";
import { createSim } from "../../packages/sim-core/src/index";
import { demolishArea, mapFromRows, placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import {
  TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_TILE, TOWN, buildingKind, content, foundTown, goodIndex, goodsInTrade, monthStart,
  sandboxMission, slotsOf, strictMission, townOf, townSlot, valley,
} from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const CAPACITY = buildingKind("granary").storage?.capacity ?? 0;
const STALL_ROOM = buildingKind("food_stall").vendor?.stockRoom ?? 0;
const walkerKind = (id: string): number => content.walkers.kinds.findIndex((kind) => kind.id === id);
const CARTER_LOAD = content.walkers.kinds[walkerKind("carter")]?.carry ?? 0;
const BUYER_LOAD = content.walkers.kinds[walkerKind("buyer")]?.carry ?? 0;
const SICKLE = monthStart("sickle");
const THRESH = monthStart("thresh");

describe("cartage: data", () => {
  it("reads its numbers from data", () => {
    expect([CAPACITY, STALL_ROOM, CARTER_LOAD, BUYER_LOAD, content.walkers.cartSearchLimit]).toEqual([600, 40, 12, 20, 80]);
    expect(buildingKind("flood_plot").plot?.tilesPerCarter).toBe(4);
    expect([buildingKind("well").water?.radius, content.flood?.groundwaterDistance]).toEqual([5, 8]);
  });
});

describe("wells (FR-WATR-01, FR-WATR-02)", () => {
  // 20 columns of land, then the plain: groundwater reaches 8 tiles inland, to column 12.
  const town = townOf(createSim(content, valley(20, 6, 14), strictMission(1500), 4));

  it("can be dug only where groundwater is near, and the answer names the reason", () => {
    const groundwater = town.view.groundwater();
    expect([...groundwater.subarray(0, 29)].join("")).toBe("0".repeat(12) + "1".repeat(17));
    expect(town.view.canPlaceBuilding("well", 12, 3)).toBeNull();
    expect(town.view.canPlaceBuilding("well", 11, 3)).toBe("reject.building.groundwater");
    expect(town.order(placeBuilding("well", 11, 3))).toEqual(["reject.building.groundwater"]);
    expect(town.view.buildings.count).toBe(0);
  });

  it("needs no road and no workers, and gives water to houses within its radius only", () => {
    expect(town.order(placeRoad("road_dirt", [0, 7], [19, 7]), placeLots("house_lot", 4, 5, 15, 6), placeBuilding("well", 12, 1))).toEqual([]);
    const well = slotAt(town.view, 12, 1);
    expect(town.view.buildings.hasRoadAccess(well)).toBe(true);
    expect(town.view.buildings.workersNeeded(well)).toBe(0);
    expect(town.view.buildings.report(well)).toBeNull();
    expect(buildingKind("well").fireRisePerMonth).toBe(0); // no warden can be sent to it, so it must not burn
    // Lots are 2 x 2 from column 4 on; the well at (12, 1) reaches 5 tiles, to columns 7..17 and row 6.
    const levels = slotsOf(town.view, "house_lot").map((slot) => [town.view.buildings.x[slot], town.view.house(slot)?.waterLevel]);
    expect(levels).toEqual([[4, 0], [6, 1], [8, 1], [10, 1], [12, 1], [14, 1]]);
  });
});

/** A 4 x 4 plot at the east end of a street and a granary whose road tile is `tiles` road tiles from the plot's. */
function longStreet(tiles: number): Town {
  const town = townOf(createSim(content, valley(40, 6, 10), sandboxMission("fair"), 4));
  const refused = town.order(
    placeRoad("road_dirt", [0, 5], [41, 5]), placePlot("flood_plot", 40, 1, 43, 4), placeBuilding("granary", 41 - tiles, 6),
  );
  if (refused.length > 0) throw new Error(refused.join());
  return town;
}

describe("the harvest carters (FR-WALK-07, FR-STOR-04)", () => {
  it("a 4 x 4 harvest is in a granary 21 road tiles away, and the field hands are home, within the harvest month", () => {
    const town = longStreet(21);
    town.run(THRESH);
    const plot = slotsOf(town.view, "flood_plot")[0] ?? -1;
    const granary = slotsOf(town.view, "granary")[0] ?? -1;
    expect(town.eventsOf("plotHarvested").map((e) => [e.tick, e.amount])).toEqual([[SICKLE, 96]]);
    // One carter per 4 tiles sets out on the tick of the harvest, from the road tile at the plot.
    const carters = town.eventsOf("walkerSpawned").filter((e) => e.walker === walkerKind("carter"));
    expect(carters.map((e) => [e.tick, e.x, e.y])).toEqual(new Array(4).fill([SICKLE, 41, 5]));
    // 21 tiles there, 21 back, 21 there again: each trip puts down four loads of 12.
    const stored = town.eventsOf("goodsStored");
    const first = SICKLE + 21 * TICKS_PER_TILE + 1;
    expect(stored.map((e) => [e.tick, e.amount, e.good])).toEqual([
      ...new Array<number[]>(4).fill([first, CARTER_LOAD, BARLEY]), ...new Array<number[]>(4).fill([first + 42 * TICKS_PER_TILE + 2, CARTER_LOAD, BARLEY]),
    ]);
    expect(town.view.buildings.stock(granary, BARLEY)).toBe(96);
    expect(town.view.buildings.stock(plot, BARLEY)).toBe(0);
    // The carters are the field hands: the plot lets them go on its daily turn after they are home.
    const idle = town.eventsOf("plotChanged").at(-1);
    expect(idle?.tick).toBeLessThan(THRESH);
    expect(idle?.tick).toBeGreaterThan(first + 63 * TICKS_PER_TILE);
    expect(town.view.buildings.workersNeeded(plot)).toBe(0);
    expect(town.view.walkers.count).toBe(0);
  });

  it("with the granary 33 road tiles away the carters go on into Thresh until the plot is cleared, and nothing is lost", () => {
    const town = longStreet(33);
    town.run(THRESH);
    const plot = slotsOf(town.view, "flood_plot")[0] ?? -1;
    const granary = slotsOf(town.view, "granary")[0] ?? -1;
    expect(town.view.buildings.stock(granary, BARLEY)).toBe(48);
    expect(goodsInTrade(town.view, BARLEY)).toBe(96);
    expect(town.view.buildings.workersNeeded(plot)).toBe(4);
    town.run(THRESH + TICKS_PER_MONTH);
    expect(town.view.buildings.stock(granary, BARLEY)).toBe(96);
    expect(town.view.buildings.workersNeeded(plot)).toBe(0);
    expect(town.eventsOf("plotHarvested")).toHaveLength(1);
  });

  it("goods go to the nearest store with room; a full granary takes no more and the rest goes on to the next", () => {
    // Three 6 x 6 plots give 648 units; the near granary holds 600.
    const town = townOf(createSim(content, valley(12, 6, 20), sandboxMission("fair"), 4));
    expect(town.order(
      placeRoad("road_dirt", [11, 0], [11, 19]), placeRoad("road_dirt", [0, 9], [11, 9]),
      placePlot("flood_plot", 12, 0, 17, 5), placePlot("flood_plot", 12, 6, 17, 11), placePlot("flood_plot", 12, 12, 17, 17),
      placeBuilding("granary", 8, 10), placeBuilding("granary", 1, 10),
    )).toEqual([]);
    const near = slotAt(town.view, 8, 10);
    const far = slotAt(town.view, 1, 10);
    let most = 0;
    let firstToFar = -1;
    while (town.view.tick < THRESH) {
      town.run(town.view.tick + 1);
      most = Math.max(most, town.view.buildings.stockTotal(near));
      if (firstToFar < 0 && town.view.buildings.stockTotal(far) > 0) firstToFar = town.view.buildings.stockTotal(near);
      if (town.view.tick > SICKLE + 3) expect(goodsInTrade(town.view, BARLEY)).toBe(648);
    }
    expect(town.eventsOf("plotHarvested").map((e) => e.amount)).toEqual([216, 216, 216]);
    // Nothing went to the far granary while the near one had room.
    expect(firstToFar).toBe(CAPACITY);
    expect(most).toBe(CAPACITY);
    expect([town.view.buildings.stockTotal(near), town.view.buildings.stockTotal(far)]).toEqual([CAPACITY, 48]);
    expect(town.eventsOf("goodsStored").reduce((sum, e) => sum + e.amount, 0)).toBe(648);
    // Next year both are full before the last plot is cleared: its rest stays on the plot, which says why.
    town.run(monthStart("dust", 1));
    const last = slotsOf(town.view, "flood_plot")[2] ?? -1;
    expect([town.view.buildings.stockTotal(near), town.view.buildings.stockTotal(far)]).toEqual([CAPACITY, CAPACITY]);
    expect(town.view.buildings.stock(last, BARLEY)).toBe(2 * 648 - 2 * CAPACITY);
    expect(town.view.buildings.report(last)).toBe("report.cart.nowhere");
    expect(goodsInTrade(town.view, BARLEY)).toBe(2 * 648);
  });

  describe("PRD 7.5: removing the destination while the carters are on the way", () => {
    function removeOnTheWay(withSecondGranary: boolean): { town: Town; steady: boolean } {
      const town = longStreet(21);
      if (withSecondGranary) town.order(placeBuilding("granary", 4, 6));
      town.run(SICKLE + 100);
      expect(town.view.walkers.count).toBe(4);
      expect(goodsInTrade(town.view, BARLEY)).toBe(96);
      expect(town.order(demolishArea(20, 6, 21, 8))).toEqual([]);
      let steady = true;
      while (town.view.tick < monthStart("dust")) {
        town.run(town.view.tick + 1);
        if (goodsInTrade(town.view, BARLEY) !== 96) steady = false;
      }
      return { town, steady };
    }

    it("with no other store they carry the loads back, and the total of goods never changes", () => {
      const { town, steady } = removeOnTheWay(false);
      const plot = slotsOf(town.view, "flood_plot")[0] ?? -1;
      expect(steady).toBe(true);
      expect(town.eventsOf("goodsStored")).toEqual([]);
      expect(town.view.buildings.stock(plot, BARLEY)).toBe(96);
      expect(town.view.buildings.report(plot)).toBe("report.cart.nowhere");
      expect(town.view.walkers.count).toBe(0);
      // They had walked 10 tiles when the granary went, and walked on to where it stood before turning home.
      expect(new Set(town.eventsOf("walkerDespawned").map((e) => e.tick))).toEqual(new Set([SICKLE + 42 * TICKS_PER_TILE + 2]));
    });

    it("with another store in reach they go on to it, and the total of goods never changes", () => {
      const { town, steady } = removeOnTheWay(true);
      const plot = slotsOf(town.view, "flood_plot")[0] ?? -1;
      const other = slotAt(town.view, 4, 6);
      expect(steady).toBe(true);
      expect(town.view.buildings.stock(other, BARLEY)).toBe(96);
      expect(town.view.buildings.stock(plot, BARLEY)).toBe(0);
      expect(town.view.buildings.report(plot)).toBeNull();
      expect(new Set(town.eventsOf("goodsStored").map((e) => e.id))).toEqual(new Set([town.view.buildings.idAt(other)]));
    });
  });
});

describe("the stall's buyer and the road under water (PRD 7.1)", () => {
  // West land, a strip of floodplain, east land with the granary, the plain with the plot.
  const WIDTH = 29;
  const town = townOf(createSim(content, mapFromRows("strip", new Array<string>(10).fill("........ffff........ffffff~~~")), sandboxMission("fair"), 4));
  town.order(placeRoad("road_dirt", [0, 5], [21, 5]), placePlot("flood_plot", 20, 1, 23, 4), placeBuilding("granary", 14, 6));
  const granary = slotAt(town.view, 14, 6);
  const stripFlooded = (): boolean => (town.view.grid.layers.flood[5 * WIDTH + 9] ?? 0) > 0;

  it("a stall with nothing to fetch anywhere says so", () => {
    expect(town.order(placeBuilding("food_stall", 16, 4))).toEqual([]);
    const early = slotAt(town.view, 16, 4);
    town.run(2 * TICKS_PER_DAY);
    expect(town.view.buildings.report(early)).toBe("report.store.nothing");
    expect(town.view.walkers.count).toBe(0);
    town.order(demolishArea(16, 4, 16, 4));
  });

  it("with the only road under water the buyer does not set out and the stall reports it; when the water has left it goes", () => {
    town.run(monthStart("brim", 1));
    expect(town.view.buildings.stock(granary, BARLEY)).toBe(96);
    expect(stripFlooded()).toBe(true);
    expect(town.order(placeBuilding("food_stall", 3, 4))).toEqual([]);
    const stall = slotAt(town.view, 3, 4);
    let dryAt = -1;
    while (stripFlooded()) {
      town.run(town.view.tick + 1);
      if (town.view.tick > monthStart("brim", 1) + TICKS_PER_DAY) expect(town.view.buildings.report(stall)).toBe("report.route.flooded");
      expect(town.view.walkers.count).toBe(0);
      dryAt = town.view.tick;
    }
    expect(town.view.buildings.stock(stall, BARLEY)).toBe(0);
    // The stall looks once a day: within a day of the road falling dry its buyer is on the way and the report is gone.
    town.run(dryAt + TICKS_PER_DAY);
    const buyers = town.eventsOf("walkerSpawned").filter((e) => e.walker === walkerKind("buyer"));
    expect(buyers).toHaveLength(1);
    expect(buyers[0]?.tick).toBeGreaterThanOrEqual(dryAt - 1);
    expect([buyers[0]?.x, buyers[0]?.y]).toEqual([3, 5]);
    expect(town.view.buildings.report(stall)).toBeNull();
    // It brings one load, never more than the stall has room for, and fetches again while a whole load fits.
    town.run(dryAt + 20 * TICKS_PER_DAY);
    expect(town.view.buildings.stock(stall, BARLEY)).toBe(STALL_ROOM);
    expect(town.view.buildings.stock(granary, BARLEY)).toBe(96 - STALL_ROOM);
    expect(town.eventsOf("walkerSpawned").filter((e) => e.walker === walkerKind("buyer"))).toHaveLength(STALL_ROOM / BUYER_LOAD);
    expect(goodsInTrade(town.view, BARLEY)).toBe(96);
  });
});

describe("granary, stall and larders in the small town (FR-STOR-01, FR-STOR-06)", () => {
  const town = foundTown();
  const view = town.view;
  const granary = townSlot(town, TOWN.granary);
  const stall = townSlot(town, TOWN.stall);
  const lots = slotsOf(view, "house_lot");
  const perUnit = content.housing.foodResidentsPerUnitMonth;
  let stallMost = 0;
  let buyerSetOutWithRoomFor = Infinity;
  let larderOver = false;
  let soldUnits = 0;
  let boughtTenths = 0;
  let trade = 0;
  const larders = lots.map(() => 0);
  let buyersSeen = 0;
  while (view.tick < monthStart("firstwater", 1)) {
    const stallBefore = view.buildings.stock(stall, BARLEY);
    town.run(view.tick + 1);
    stallMost = Math.max(stallMost, view.buildings.stock(stall, BARLEY));
    const buyers = town.eventsOf("walkerSpawned").filter((e) => e.walker === walkerKind("buyer")).length;
    if (buyers > buyersSeen) buyerSetOutWithRoomFor = Math.min(buyerSetOutWithRoomFor, STALL_ROOM - stallBefore);
    buyersSeen = buyers;
    const now = goodsInTrade(view, BARLEY);
    if (now < trade) soldUnits += trade - now;
    trade = now;
    lots.forEach((slot, i) => {
      const held = view.buildings.stock(slot, BARLEY);
      if (held > (larders[i] ?? 0)) boughtTenths += held - (larders[i] ?? 0);
      if (held > content.housing.larderMaxMonths * (view.buildings.residents[slot] ?? 0)) larderOver = true;
      larders[i] = held;
    });
  }

  it("the harvest reaches the granary, the buyer brings it to the stall, the vendor to the larders", () => {
    expect(town.eventsOf("plotHarvested").map((e) => e.amount)).toEqual([95]);
    expect(town.eventsOf("goodsStored").reduce((sum, e) => sum + e.amount, 0)).toBe(95);
    expect(buyersSeen).toBeGreaterThanOrEqual(2);
    expect(soldUnits).toBeGreaterThan(0);
    expect(lots.every((slot) => view.buildings.stock(slot, BARLEY) > 0)).toBe(true);
  });

  it("the stall never holds more than its room, and its buyer sets out only when a whole load fits", () => {
    expect(stallMost).toBeLessThanOrEqual(STALL_ROOM);
    expect(stallMost).toBeGreaterThan(0);
    expect(buyerSetOutWithRoomFor).toBeGreaterThanOrEqual(BUYER_LOAD);
  });

  it("what leaves the stall is what the larders gain: one unit of food is foodResidentsPerUnitMonth resident-months", () => {
    expect(boughtTenths).toBe(soldUnits * perUnit);
    expect(95 - soldUnits).toBe(goodsInTrade(view, BARLEY));
    expect(view.buildings.stock(granary, BARLEY) + view.buildings.stock(stall, BARLEY)).toBeLessThanOrEqual(goodsInTrade(view, BARLEY));
  });

  it("a larder is topped up to at most larderMaxMonths of its residents' food", () => {
    expect(larderOver).toBe(false);
    expect(Math.max(...larders)).toBeGreaterThan(perUnit);
  });
});
