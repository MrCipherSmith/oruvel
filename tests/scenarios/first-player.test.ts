// What the first-time player found (docs/playtest/browser-round-1/first-time-player.md), as
// rules of the core:
//
//   D-1  the preview, the placement rule and the working rule agree for every building
//        kind (PRD FR-ROAD-03, FR-UI-03): a kind that needs a road beside it is accepted
//        away from a road WITH A WARNING and then does not work; a kind served from a
//        distance is refused beyond it; a kind that needs no road is never warned.
//   D-2  a crop that cannot leave its plot names its true cause and the store at fault.
//   D-4  an arriving family takes a lot that has water before one that has none.
//   D-9  the ground a well reaches is the ground on which a house gets its water.
import { describe, expect, it } from "vitest";
import { CART_BLOCKS, PLACEMENT_WARNINGS, createSim } from "../../packages/sim-core/src/index";
import type { MissionDef } from "../../packages/content/src/index";
import { SANDBOX_MISSION, mapFromRows, openLand, placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import {
  TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, buildingKind, content, floodAlways, foundTown, goodIndex, slotsOf, strictMission,
  tierIndex, townOf, valley, withFertility,
} from "./town";

const BARLEY = goodIndex("barley");
const SHELTER = tierIndex("reed_shelter");

describe("D-1: the preview, the placement rule and the working rule agree for every building kind", () => {
  // Land in the west, floodplain in the east, one road along row 8 across both.
  const rows = new Array<string>(18).fill(`${".".repeat(12)}${"f".repeat(12)}`);
  const ROAD_ROW = 8;
  /** Every kind is tried in every row of two columns: one on land, one on the plain. */
  const columns = [4, 16];
  const seen = { accepted: 0, warned: 0, refusedFar: 0 };

  for (const kind of content.buildings) {
    it(`${kind.id} (road access "${kind.roadAccess}")`, () => {
      for (const x of columns) {
        for (let y = 0; y + kind.h <= rows.length; y++) {
          const sim = createSim(content, mapFromRows("agree", rows), SANDBOX_MISSION, 1);
          sim.enqueue(placeRoad("road_dirt", [0, ROAD_ROW], [23, ROAD_ROW]));
          sim.applyCommands();
          const view = sim.view;
          const refusal = view.canPlaceBuilding(kind.id, x, y);
          const warning = view.placementWarning(kind.id, x, y);
          sim.enqueue(placeBuilding(kind.id, x, y));
          const applied = sim.applyCommands();
          // The preview's verdict is the command's verdict.
          expect(applied.rejected.map((r) => r.reason)).toEqual(refusal === null ? [] : [refusal]);
          if (kind.roadAccess === "none") expect(warning).toBeNull();
          if (kind.roadAccess === "within") {
            // Never a warning: a place too far from a road is refused outright.
            expect(warning).toBeNull();
            const gap = y > ROAD_ROW ? y - ROAD_ROW : ROAD_ROW - (y + kind.h - 1);
            if (refusal === "reject.building.tooFarFromRoad") {
              expect(gap).toBeGreaterThan(kind.roadDistance);
              seen.refusedFar += 1;
            } else if (refusal === null) {
              expect(gap).toBeLessThanOrEqual(kind.roadDistance);
            }
          }
          if (refusal !== null) continue;
          seen.accepted += 1;
          const slot = slotAt(view, x, y);
          // What the preview promised is what the building has on its first day and a month on.
          expect(view.buildings.hasRoadAccess(slot)).toBe(warning === null);
          if (warning !== null) {
            seen.warned += 1;
            expect(warning).toBe("warn.building.noRoadBeside");
            expect(kind.roadAccess).toBe("adjacent");
            expect(view.buildings.report(slot)).toBe("report.noRoad");
            expect(view.buildings.workers(slot)).toBe(0);
          } else if (kind.roadAccess !== "none") {
            expect(view.buildings.report(slot)).not.toBe("report.noRoad");
          }
        }
      }
    });
  }

  it("every case was met: accepted places, warned places and places refused as too far", () => {
    expect(seen.accepted).toBeGreaterThan(40);
    expect(seen.warned).toBeGreaterThan(20);
    expect(seen.refusedFar).toBeGreaterThan(10);
    expect([...PLACEMENT_WARNINGS]).toEqual(["warn.building.noRoadBeside"]);
  });

  it("a road laid to a warned building takes the warning's cause away: it works", () => {
    const sim = createSim(content, openLand(12, 10), SANDBOX_MISSION, 1);
    sim.enqueue(placeRoad("road_dirt", [0, 5], [11, 5]));
    sim.enqueue(placeBuilding("granary", 4, 1)); // rows 1..3: one free row before the road
    sim.applyCommands();
    const granary = slotAt(sim.view, 4, 1);
    expect(sim.view.placementWarning("granary", 4, 1)).toBe("warn.building.noRoadBeside");
    expect(sim.view.buildings.hasRoadAccess(granary)).toBe(false);
    sim.enqueue(placeRoad("road_dirt", [4, 4], [4, 5]));
    sim.applyCommands();
    expect(sim.view.buildings.hasRoadAccess(granary)).toBe(true);
    expect(sim.view.buildings.report(granary)).toBeNull();
    // Beside the road there is nothing to warn about, and off the map nothing to say.
    expect(sim.view.placementWarning("granary", 6, 6)).toBeNull();
    expect(sim.view.placementWarning("granary", 11, 9)).toBeNull();
    expect(sim.view.placementWarning("no_such_kind", 1, 1)).toBeNull();
  });
});

describe("D-4: an arriving family takes a lot that can keep it", () => {
  // A valley 30 wide: land, then the plain and the river in the east. Wells need groundwater
  // (within the flood data's distance of the plain), so the west end can never have water.
  const mission = strictMission(3000, "fair", SHELTER);
  const town = townOf(createSim(content, valley(24, 3, 12), mission, 3));
  const view = town.view;
  // The dry lots are marked FIRST: they hold the lowest slots, which the old rule filled first.
  const refused = town.order(
    placeRoad("road_dirt", [0, 6], [23, 6]),
    placeLots("house_lot", 2, 4, 7, 5), // three lots no well can reach
    placeLots("house_lot", 16, 4, 21, 5), // three lots beside the well
    placeBuilding("well", 22, 5),
  );
  const lots = slotsOf(view, "house_lot");
  const dry = lots.filter((slot) => view.house(slot)?.waterLevel === 0);
  const wet = lots.filter((slot) => (view.house(slot)?.waterLevel ?? 0) > 0);
  /** For every day on which a family was promised a lot: was a watered lot with room passed over for a dry one? */
  let passedOver = 0;
  const promised: number[] = [];
  const room = (slot: number): number => (view.house(slot)?.capacity ?? 0) - (view.buildings.residents[slot] ?? 0) - (view.buildings.arriving[slot] ?? 0);
  while (view.tick < 3 * TICKS_PER_MONTH) {
    const before = lots.map((slot) => view.buildings.arriving[slot] ?? 0);
    const wetRoom = wet.some((slot) => room(slot) > 0);
    town.run(view.tick + 1);
    lots.forEach((slot, index) => {
      if ((view.buildings.arriving[slot] ?? 0) > (before[index] ?? 0)) {
        promised.push(slot);
        if (wetRoom && dry.includes(slot)) passedOver += 1;
      }
    });
  }

  it("the town stands as described: three dry lots in the lowest slots, three watered ones after them", () => {
    expect(refused).toEqual([]);
    expect(dry).toEqual(lots.slice(0, 3));
    expect(wet).toEqual(lots.slice(3));
  });

  it("the first families go to the watered lots, lowest slot first, although the dry lots have lower slots", () => {
    expect(promised.slice(0, 3)).toEqual([wet[0], wet[0], wet[1]]);
    expect(passedOver).toBe(0);
  });

  it("every family of the first month goes to a watered lot: no dry lot is promised while a watered one has room", () => {
    expect(promised.length).toBeGreaterThan(3);
    expect(promised.every((slot) => wet.includes(slot))).toBe(true);
    expect(dry.map((slot) => view.buildings.residents[slot])).toEqual([0, 0, 0]);
    expect(wet.reduce((sum, slot) => sum + (view.buildings.residents[slot] ?? 0), 0)).toBeGreaterThan(8);
  });

  it("a lot without water is still settled when nothing better is free", () => {
    const poor = townOf(createSim(content, valley(24, 3, 12), mission, 3));
    expect(poor.order(placeRoad("road_dirt", [0, 6], [23, 6]), placeLots("house_lot", 2, 4, 7, 5))).toEqual([]);
    poor.run(2 * TICKS_PER_DAY);
    // Ties go to the lower slot: a family of four, then one more into the same lot.
    expect(slotsOf(poor.view, "house_lot").map((slot) => poor.view.buildings.arriving[slot])).toEqual([5, 0, 0]);
  });

  it("among watered lots one whose larder holds food comes first, whatever its slot", () => {
    // The small town of the scenarios (twelve watered lots, a stall, a granary, a plot),
    // played until, in the middle of a month, a house has risen, holds food and has room.
    const town2 = foundTown();
    const v = town2.view;
    const houses = slotsOf(v, "house_lot");
    const roomOf = (slot: number): number => (v.house(slot)?.capacity ?? 0) - (v.buildings.residents[slot] ?? 0) - (v.buildings.arriving[slot] ?? 0);
    const fedWithRoom = (): number[] => houses.filter((slot) => roomOf(slot) > 0 && v.buildings.stock(slot, BARLEY) > 0 && v.city().familiesDue === 0);
    let fed: number[] = [];
    while (v.tick < 2 * TICKS_PER_YEAR && fed.length === 0) {
      town2.run(v.tick + TICKS_PER_DAY);
      const dayOfMonth = Math.floor(v.tick / TICKS_PER_DAY) % (TICKS_PER_MONTH / TICKS_PER_DAY);
      if (dayOfMonth >= 2 && dayOfMonth <= 20) fed = fedWithRoom().filter((slot) => slot > (houses[0] ?? 0));
    }
    expect(fed.length).toBeGreaterThan(0);
    // The lot in the lowest slot is cleared and marked again: an empty lot with water and no food, in a lower slot.
    const first = houses[0] ?? -1;
    const [x, y] = [v.buildings.x[first] ?? 0, v.buildings.y[first] ?? 0];
    expect(town2.order({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y }, placeBuilding("house_lot", x, y))).toEqual([]);
    const fresh = slotAt(v, x, y);
    expect(fresh).toBeLessThan(fed[0] ?? -1);
    expect(v.house(fresh)).toMatchObject({ residents: 0, waterLevel: 1 });
    expect(v.buildings.stock(fresh, BARLEY)).toBe(0);
    // The next family that sets out is promised the fed house.
    const before = houses.map((slot) => v.buildings.arriving[slot] ?? 0);
    let promisedTo = -1;
    while (promisedTo < 0 && v.tick < 3 * TICKS_PER_YEAR) {
      town2.run(v.tick + 1);
      promisedTo = [...new Set([...houses, fresh])].find((slot) => (v.buildings.arriving[slot] ?? 0) > (slot === fresh ? 0 : (before[houses.indexOf(slot)] ?? 0))) ?? -1;
    }
    expect(fed).toContain(promisedTo);
  });
});

describe("D-2: a crop that cannot leave its plot names the true cause and the store at fault", () => {
  it("the causes are ruled out in one order, and text keys name them", () => {
    expect([...CART_BLOCKS]).toEqual(["report.cart.noStore", "report.cart.storeNoRoad", "report.cart.storeNoWorkers", "report.cart.storeFull", "report.cart.far", "report.cart.flooded", "report.cart.apart"]);
  });

  // A meagre flood does not reach the plain of the test valley, so the plot is never under water.
  const mission = { ...strictMission(3000, "meagre", SHELTER), ...floodAlways("meagre") } as MissionDef;
  const town = townOf(createSim(content, withFertility(valley(20, 6, 14), 200), mission, 5));
  const view = town.view;
  const refused = town.order(
    placeRoad("road_dirt", [0, 7], [19, 7]), placeLots("house_lot", 10, 5, 13, 6), placeBuilding("well", 12, 4),
    placePlot("flood_plot", 21, 5, 24, 8),
  );
  const plot = slotAt(view, 21, 5);
  town.run(TICKS_PER_YEAR + 2 * TICKS_PER_DAY);
  const amount = view.buildings.stock(plot, BARLEY);

  it("no store at all", () => {
    expect(refused).toEqual([]);
    expect(amount).toBeGreaterThan(20);
    expect(view.buildings.report(plot)).toBe("report.cart.nowhere");
    expect(view.buildings.cartBlock(plot)).toEqual({ reason: "report.cart.noStore", store: -1 });
  });

  it("a granary one tile off the road: 'the store has no road', and the store is named", () => {
    // Rows 9..11; the road runs in row 7, so row 8 lies free between them.
    expect(view.placementWarning("granary", 16, 9)).toBe("warn.building.noRoadBeside");
    expect(town.order(placeBuilding("granary", 16, 9))).toEqual([]);
    const granary = slotAt(view, 16, 9);
    town.run(view.tick + TICKS_PER_DAY);
    expect(view.buildings.report(granary)).toBe("report.noRoad");
    expect(view.buildings.report(plot)).toBe("report.cart.nowhere");
    expect(view.buildings.cartBlock(plot)).toEqual({ reason: "report.cart.storeNoRoad", store: view.buildings.idAt(granary) });
    // A second granary that is full does not hide the first cause: the one with room is the one to fix.
    expect(town.order(placeBuilding("granary", 2, 8), { kind: "devFillStorage", x: 2, y: 8, good: "barley" })).toEqual([]);
    expect(view.buildings.cartBlock(plot)).toEqual({ reason: "report.cart.storeNoRoad", store: view.buildings.idAt(granary) });
  });

  it("only a full store left: 'every store is full'", () => {
    const off = slotAt(view, 16, 9);
    expect(town.order({ kind: "demolishArea", x0: 16, y0: 9, x1: 16, y1: 9 })).toEqual([]);
    expect(view.buildings.alive[off]).not.toBe(1);
    expect(view.buildings.cartBlock(plot)).toEqual({ reason: "report.cart.storeFull", store: view.buildings.idAt(slotAt(view, 2, 8)) });
  });

  it("one road tile to a granary with room: the plot takes its word back at once, and the crop comes in", () => {
    expect(town.order(placeBuilding("granary", 16, 9), placeRoad("road_dirt", [16, 8], [16, 8]))).toEqual([]);
    const granary = slotAt(view, 16, 9);
    expect(view.buildings.hasRoadAccess(granary)).toBe(true);
    // Until the day's labour round the store has no hands: that is then the cause.
    expect(view.buildings.cartBlock(plot)).toEqual({ reason: "report.cart.storeNoWorkers", store: view.buildings.idAt(granary) });
    town.run(view.tick + 8 * TICKS_PER_DAY);
    // Three workers cart it load by load: most of it is in, and nothing blocks the rest.
    expect(view.buildings.stock(granary, BARLEY)).toBeGreaterThan(amount / 2);
    expect(view.buildings.stock(granary, BARLEY) + view.buildings.stock(plot, BARLEY)).toBeLessThanOrEqual(amount);
    expect(view.buildings.cartBlock(plot)).toBeNull();
    expect(view.buildings.report(plot)).not.toBe("report.cart.nowhere");
  });
});

describe("D-9: the ground a well reaches is the ground on which a house gets its water", () => {
  const radius = buildingKind("well").water?.radius ?? 0;
  const lot = buildingKind("house_lot");

  it("reads the reach from data", () => {
    expect(radius).toBe(5);
  });

  it("a lot gets water exactly when one of its tiles lies in the well's reach, on every side", () => {
    const WELL = [14, 14] as const;
    const reach = createSim(content, openLand(30, 30), SANDBOX_MISSION, 1).view.reachAt("well", WELL[0], WELL[1]);
    expect(reach).toEqual({ x: WELL[0] - radius, y: WELL[1] - radius, w: 2 * radius + 1, h: 2 * radius + 1 });
    if (reach === null) return;
    let inside = 0;
    let outside = 0;
    for (let y = 4; y <= 22; y += 1) {
      for (const x of [4, 7, 8, 9, 13, 19, 20, 21, 24]) {
        const sim = createSim(content, openLand(30, 30), SANDBOX_MISSION, 1);
        // A road beside the lot, so that it may stand; the well in the middle.
        sim.enqueue(placeRoad("road_dirt", [x - 1, y], [x - 1, y + 1]));
        sim.enqueue(placeBuilding("well", WELL[0], WELL[1]));
        sim.enqueue(placeBuilding("house_lot", x, y));
        if (sim.applyCommands().rejected.length > 0) continue;
        const touches = x <= reach.x + reach.w - 1 && x + lot.w - 1 >= reach.x && y <= reach.y + reach.h - 1 && y + lot.h - 1 >= reach.y;
        const house = slotAt(sim.view, x, y);
        expect((sim.view.house(house)?.waterLevel ?? 0) > 0).toBe(touches);
        expect(sim.view.buildings.housesServed(slotAt(sim.view, WELL[0], WELL[1]))).toBe(touches ? 1 : 0);
        expect(sim.view.buildings.reach(slotAt(sim.view, WELL[0], WELL[1]))).toEqual(reach);
        if (touches) inside += 1;
        else outside += 1;
      }
    }
    expect(inside).toBeGreaterThan(20);
    expect(outside).toBeGreaterThan(20);
  });

  it("the reach is cut at the valley's edge, and only a water source has one", () => {
    const view = createSim(content, openLand(12, 12), SANDBOX_MISSION, 1).view;
    expect(view.reachAt("well", 1, 10)).toEqual({ x: 0, y: 5, w: 7, h: 7 });
    expect(view.reachAt("granary", 4, 4)).toBeNull();
    expect(view.reachAt("house_lot", 4, 4)).toBeNull();
  });
});
