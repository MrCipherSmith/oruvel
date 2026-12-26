// Good streets (PRD FR-WATR-02, FR-HOUS-09, FR-ROAD-02, 7.1; docs/planning/m2-build-plan.md, line 3,
// tasks 3.1 to 3.4; decision D_m2_streets_and_crown): carried water, how wanted a place is, paving,
// the courtyard house; and the loan that keeps a town without a tax hall from being stuck.
import { describe, expect, it } from "vitest";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { content2, sandbox2 } from "./chain-town";
import { demolishArea, placeBuilding, placeLots, placeRoad, roadAt, slotAt, undoLastPlacement } from "./dsl";
import { AT, onLine, playMonths, purseTown, slotOf2, withFunds } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, content, foundTown, tierIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const COURTYARD = tierIndex("courtyard_house");
const CLEAN_WATER = content2.services.findIndex((service) => service.id === "clean_water");
const STATION = [28, 5] as const;
const fill = (at: readonly [number, number], good: string): Command => ({ kind: "devFillStorage", x: at[0], y: at[1], good });

/** A sandbox street on data set 2 with the river near its east end: six lots a side, columns 12 to 23, one well. */
function street(more: readonly Command[] = []): Town {
  const town = townOf(createSim(content2, valley(30, 3, 14), sandbox2(), 5), content2);
  expect(town.order(
    placeRoad("road_dirt", [0, 7], [29, 7]), placeLots("house_lot", 12, 5, 23, 6), placeLots("house_lot", 12, 8, 23, 9),
    placeBuilding("well", 17, 4), placeBuilding("well", 17, 10), placeBuilding("granary", 0, 8), placeBuilding("food_stall", 3, 6), ...more,
  )).toEqual([]);
  return town;
}

/** The same town with a tier of our choice in some of its houses, by the north-west corner. */
function withTier(town: Town, at: readonly (readonly [number, number])[], tier: number): Town {
  const doc = town.sim.serialize();
  const tiers = doc.buildings.columns["tier"] as Uint8Array;
  for (const [x, y] of at) tiers[slotAt(town.view, x, y)] = tier;
  return townOf(loadSim(content2, doc), content2);
}
const wanted = (town: Town, x: number, y: number): number => town.view.grid.layers.desirability[y * town.view.grid.width + x] as number;
const house = (town: Town, x: number, y: number): NonNullable<ReturnType<Town["view"]["house"]>> => {
  const answer = town.view.house(slotAt(town.view, x, y));
  if (answer === null) throw new Error(`no house at ${String(x)}, ${String(y)}`);
  return answer;
};
const toMonth = (town: Town, months: number): void => {
  for (let m = 0; m < months; m++) {
    town.order(fill([0, 8], "barley"));
    town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
  }
};

describe("carried water (task 3.1)", () => {
  it("a well stays at level 1; where a carrier passed it is level 2 for as long as the service lasts, and then the well's again", () => {
    const town = street([placeBuilding("carrier_station", STATION[0], STATION[1])]);
    toMonth(town, 3);
    const near = slotAt(town.view, 22, 5);
    expect(town.view.buildings.serviceTicksLeft(near, CLEAN_WATER)).toBeGreaterThan(0);
    expect(house(town, 22, 5).waterLevel).toBe(2);
    expect(town.order(demolishArea(28, 5, 29, 6))).toEqual([]);
    const last = town.view.tick + town.view.buildings.serviceTicksLeft(near, CLEAN_WATER);
    town.run(last - 1);
    expect(house(town, 22, 5).waterLevel).toBe(2);
    town.run(last);
    expect(house(town, 22, 5).waterLevel).toBe(1);
  });

  it("carriers alone water a town: its people are not dry, and nobody leaves for thirst", () => {
    const town = street([placeBuilding("carrier_station", STATION[0], STATION[1])]);
    toMonth(town, 4);
    const people = town.view.city().population;
    expect(people).toBeGreaterThan(20);
    expect(town.order(demolishArea(17, 4, 17, 4), demolishArea(17, 10, 17, 10))).toEqual([]);
    toMonth(town, 1);
    const watered = town.view.city().population - town.view.city().dryResidents;
    expect(watered).toBeGreaterThan(20);
    expect(town.view.trouble.hasWater()).toBe(true);
  });
});

describe("how wanted a place is (task 3.2)", () => {
  it("a garden and a paved tile add what their preview says, tile by tile, and take it away with them", () => {
    const town = street();
    const bed = town.view.stamp("garden_bed");
    expect(bed).toEqual({ amount: 8, reach: 4, byDistance: [8, 6, 4, 3, 1] });
    expect(town.view.stamp("road_paved")).toEqual({ amount: 3, reach: 2, byDistance: [3, 2, 1] });
    expect([town.view.stamp("road_dirt"), town.view.stamp("house_lot"), town.view.stamp("nothing")]).toEqual([null, null, null]);
    expect(town.order(placeBuilding("garden_bed", 26, 3))).toEqual([]);
    expect([0, 1, 2, 3, 4, 5].map((d) => wanted(town, 26 - d, 3))).toEqual([8, 6, 4, 3, 1, 0]);
    expect(town.sim.debugCheck()).toEqual([]);
    expect(town.order(demolishArea(26, 3, 26, 3))).toEqual([]);
    expect(wanted(town, 26, 3)).toBe(0);
  });

  it("the layer equals its rebuild after paving, taking it back, clearing and fire", () => {
    let town = street([placeBuilding("garden_bed", 24, 6), placeBuilding("basket_weaver", 6, 5)]);
    toMonth(town, 2);
    town = withTier(town, [[12, 5], [16, 5]], COURTYARD);
    const flat = Array.from(town.view.grid.layers.desirability);
    expect(town.order(placeRoad("road_paved", [12, 7], [18, 7]))).toEqual([]);
    // Each paved tile stamps by itself: the middle of the street has five of them within two tiles.
    expect(wanted(town, 15, 7) - (flat[7 * town.view.grid.width + 15] as number)).toBe(3 + 2 + 2 + 1 + 1);
    expect(town.sim.debugCheck()).toEqual([]);
    expect(town.fork().view.grid.layers.desirability).toEqual(town.view.grid.layers.desirability);
    expect(town.order(undoLastPlacement())).toEqual([]);
    expect(Array.from(town.view.grid.layers.desirability)).toEqual(flat);
    expect(town.order(placeRoad("road_paved", [12, 7], [18, 7]), demolishArea(14, 7, 15, 7), placeRoad("road_dirt", [16, 7], [18, 7]))).toEqual([]);
    expect(town.sim.debugCheck()).toEqual([]);
    // The weaver burns down: its rubble weighs on the street as it did, until it is cleared.
    const doc = town.sim.serialize();
    (doc.buildings.columns["burnDays"] as Uint8Array)[slotAt(town.view, 6, 5)] = 1;
    const burning = townOf(loadSim(content2, doc), content2);
    const before = wanted(burning, 6, 5);
    burning.run(burning.view.tick + 2 * TICKS_PER_DAY);
    expect(burning.eventsOf("buildingBurnt").length).toBe(1);
    expect(burning.sim.debugCheck()).toEqual([]);
    expect(wanted(burning, 6, 5)).toBe(before);
    expect(burning.order(demolishArea(6, 5, 6, 5))).toEqual([]);
    expect(wanted(burning, 6, 5)).toBeGreaterThan(before);
    expect(burning.sim.debugCheck()).toEqual([]);
  });
});

describe("paving (task 3.3)", () => {
  it("is laid over a path near a courtyard house with people in it, and is refused with the reason and the tile elsewhere", () => {
    const early = street();
    toMonth(early, 2);
    expect(early.view.canPlaceRoad("road_paved", [12, 7, 13, 7])).toMatchObject({ reason: "reject.road.pavingNeedsHouses", x: 12, y: 7 });
    const town = withTier(early, [[12, 5]], COURTYARD);
    // The house covers columns 12 and 13; four tiles beyond it the ground is still its neighbourhood.
    expect(town.view.canPlaceRoad("road_paved", [12, 7, 13, 7, 14, 7, 15, 7, 16, 7, 17, 7])).toMatchObject({ reason: null, cost: 54, count: 6 });
    // A stretch that leads on past the neighbourhood is paved, and paid for, as far as it may be; one with no tile near a house is refused.
    expect(town.view.canPlaceRoad("road_paved", [16, 7, 17, 7, 18, 7])).toMatchObject({ reason: null, cost: 18, count: 2 });
    expect(town.view.canPlaceRoad("road_paved", [18, 7, 19, 7])).toMatchObject({ reason: "reject.road.pavingNeedsHouses", x: 18, y: 7 });
    expect(town.view.canPlaceRoad("road_paved", [12, 3, 13, 3])).toMatchObject({ reason: "reject.road.pavingNeedsRoad", x: 12, y: 3 });
    // A tile without a path refuses the whole stretch, wherever it lies: that is not a matter of the neighbourhood.
    expect(town.view.canPlaceRoad("road_paved", [16, 7, 17, 7, 18, 7, 18, 6, 18, 5, 18, 4, 18, 3])).toMatchObject({ reason: expect.stringMatching(/^reject\.road\./) as unknown as string });
    expect(town.order(placeRoad("road_paved", [12, 7], [22, 7]))).toEqual([]);
    expect([roadAt(town.view, content2, 17, 7), roadAt(town.view, content2, 18, 7)]).toEqual(["road_paved", "road_dirt"]);
    // What is paved already is passed over and costs nothing again.
    expect(town.view.canPlaceRoad("road_paved", [16, 7, 17, 7])).toMatchObject({ reason: "reject.road.nothingToDo" });
    // It stays when the house is gone.
    expect(town.order(demolishArea(12, 5, 13, 6))).toEqual([]);
    toMonth(town, 1);
    expect(roadAt(town.view, content2, 14, 7)).toBe("road_paved");
  });

  it("an empty courtyard house is no neighbourhood, and data set 1 lays the same road wherever a road may lie", () => {
    const town = withTier(street(), [[12, 5]], COURTYARD);
    expect(town.view.canPlaceRoad("road_paved", [12, 7, 13, 7])).toMatchObject({ reason: "reject.road.pavingNeedsHouses" });
    const first = townOf(createSim(content, valley(30, 3, 14), { id: "town-sandbox" } as never, 5));
    expect(first.order(placeRoad("road_paved", [0, 3], [5, 3]))).toEqual([]);
    expect(Array.from(first.view.grid.layers.desirability).every((value) => value === 0)).toBe(true);
  });

  it("can be taken back while people walk on it, for as long as clearing gives the whole price back (breaker D-6 of mission 2)", () => {
    const town = withTier(((built) => { toMonth(built, 2); return built; })(street()), [[12, 5], [16, 5], [20, 5]], COURTYARD);
    const { walkers, grid } = town.view;
    const onStreet = (tile: number | undefined): boolean => tile !== undefined && Math.floor(tile / grid.width) === 7 && tile % grid.width >= 12 && tile % grid.width <= 22;
    const walking = (): number => { let count = 0; for (let w = 0; w < walkers.slots; w++) if (walkers.alive[w] === 1 && (onStreet(walkers.fromTile[w]) || onStreet(walkers.toTile[w]))) count++; return count; };
    while (walking() === 0) town.run(town.view.tick + 1);
    const funds = town.view.funds;
    const streetNow = (): (string | null)[] => Array.from({ length: 11 }, (_, i) => roadAt(town.view, content2, 12 + i, 7));
    const before = streetNow();
    // At once, as in the pause, with somebody on the street.
    expect(town.order(placeRoad("road_paved", [12, 7], [22, 7]))).toEqual([]);
    expect(town.view.funds).toBeLessThan(funds);
    expect(town.view.canUndo()).toBeNull();
    expect(town.order(undoLastPlacement())).toEqual([]);
    expect([town.view.funds, streetNow()]).toEqual([funds, before]);
    expect(town.sim.debugCheck()).toEqual([]);
    // Some days later, with people having walked on the paving; they walk on where they are.
    const kept = town.fork();
    expect(kept.order(placeRoad("road_paved", [12, 7], [22, 7]))).toEqual([]);
    const paid = funds - kept.view.funds;
    const laid = kept.view.tick;
    let used = false;
    while (kept.view.tick < laid + 3 * TICKS_PER_DAY) {
      kept.run(kept.view.tick + 1);
      for (let w = 0; w < kept.view.walkers.slots; w++) used ||= kept.view.walkers.alive[w] === 1 && onStreet(kept.view.walkers.fromTile[w]);
    }
    expect(used).toBe(true);
    const late = kept.fork();
    const count = kept.view.walkers.count;
    const purse = kept.view.funds;
    // Undoing never pays more than clearing the same tiles would.
    expect(kept.view.canDemolish(12, 7, 22, 7).refund).toBeGreaterThanOrEqual(paid);
    expect(kept.order(undoLastPlacement())).toEqual([]);
    expect([kept.view.funds, roadAt(kept.view, content2, 17, 7), kept.view.walkers.count]).toEqual([purse + paid, "road_dirt", count]);
    expect(kept.sim.debugCheck()).toEqual([]);
    kept.run(kept.view.tick + 30 * TICKS_PER_DAY);
    expect(kept.sim.debugCheck()).toEqual([]);
    // When clearing gives only a part back, the undo is over.
    late.run(laid + content2.economy.fullRefundDays * TICKS_PER_DAY);
    expect(late.view.canUndo()).toBe("reject.undo.used");
    expect(late.order(undoLastPlacement())).toEqual(["reject.undo.used"]);
  });

  it("a walker is a fifth faster on it", () => {
    const base = withTier(((town) => { toMonth(town, 2); return town; })(street()), [[12, 5], [16, 5], [20, 5], [12, 8], [16, 8], [20, 8]], COURTYARD);
    const paved = base.fork();
    expect(paved.order(placeRoad("road_paved", [12, 7], [24, 7]))).toEqual([]);
    /** Ticks on the way from tile to tile along columns 13 to 23, and the tiles walked. */
    const pace = (town: Town): number => {
      let ticks = 0;
      let tiles = 0;
      let last = new Map<number, number>();
      for (let i = 0; i < 6 * TICKS_PER_MONTH; i++) {
        const { walkers } = town.view;
        const now = new Map<number, number>();
        for (let w = 0; w < walkers.slots; w++) {
          if (walkers.alive[w] !== 1 || walkers.fromTile[w] === walkers.toTile[w]) continue;
          const to = walkers.toTile[w] as number;
          const x = to % town.view.grid.width;
          if (((to / town.view.grid.width) | 0) !== 7 || x < 13 || x > 23) continue;
          ticks++;
          now.set(walkers.idAt(w), to);
          if (last.get(walkers.idAt(w)) !== to) tiles++;
        }
        last = now;
        town.sim.step();
      }
      expect(tiles).toBeGreaterThan(200);
      return ticks / tiles;
    };
    const ratio = pace(base) / pace(paved);
    expect(ratio).toBeGreaterThan(1.15);
    expect(ratio).toBeLessThan(1.25);
  });
});

describe("a courtyard house (task 3.4)", () => {
  const full: readonly Command[] = [
    placeBuilding("carrier_station", STATION[0], STATION[1]), placeBuilding("goods_yard", 3, 8), placeBuilding("goods_yard", 7, 8), placeBuilding("trading_court", 5, 5), placeBuilding("healer_hut", 9, 6),
  ];
  const beds: readonly Command[] = [...[12, 14, 16, 18, 20, 22].map((x) => placeBuilding("garden_bed", x, 4)), ...[13, 15, 18, 19, 21, 23].map((x) => placeBuilding("garden_bed", x, 10))];
  /** Months with grain in the granary and each of the goods in a yard of its own. */
  const play = (more: readonly Command[], goods: readonly string[], months = 16): Town => {
    const town = street(more);
    for (let m = 0; m < months; m++) {
      goods.forEach((good, i) => town.order(fill([i === 0 ? 3 : 7, 8], good)));
      toMonth(town, 1);
    }
    return town;
  };
  const best = (town: Town): number => Math.max(...[12, 14, 16, 18, 20, 22].flatMap((x) => [house(town, x, 5).tier, house(town, x, 8).tier]));
  it("rises with pots, carried water and gardens, and holds fourteen people", () => {
    const town = play([...full, ...beds], ["baskets", "pottery"]);
    expect(best(town)).toBe(COURTYARD);
    expect(content2.housing.tiers[COURTYARD]?.capacity).toBe(14);
    expect(town.view.canPlaceRoad("road_paved", [18, 7, 19, 7]).reason).toBeNull();
  });

  it("stays a cottage while one of the three is missing, and the house names it", () => {
    const lacks = (town: Town): string[] => [...new Set([12, 14, 16, 18, 20, 22].flatMap((x) => (house(town, x, 5).nextNeeds ?? []).filter((line) => !line.met).map((line) => line.need)))];
    const noPots = play([...full, ...beds], ["baskets"]);
    const noBeds = play([...full], ["baskets", "pottery"]);
    const noCarrier = play([...full.slice(1), ...beds], ["baskets", "pottery"]);
    expect([best(noPots), best(noBeds), best(noCarrier)]).toEqual([COURTYARD - 1, COURTYARD - 1, COURTYARD - 1]);
    expect(lacks(noPots)).toContain("need.good");
    expect(lacks(noBeds)).toEqual(["need.desirability"]);
    expect(lacks(noCarrier)).toEqual(["need.water"]);
  });
});

describe("a town at its limit is never stuck (D_m2_streets_and_crown)", () => {
  const terms = { startFunds: 2000, debtLimit: -300, debtOnlyFor: ["well", "steward_hall", "reckoner_office"].map((id) => content2.buildings.findIndex((kind) => kind.id === id)) };
  const HALL = 300;
  const OFFICE = 70;
  const at = (funds: number, parts: Parameters<typeof purseTown>[1] = {}): Town => withFunds(purseTown(terms, parts), funds);

  it("at the floor without a hall and an office the Council lends for both, and for nothing it has already", () => {
    const town = at(-300, { hall: false, reckoner: false });
    expect([town.view.spendable("steward_hall"), town.view.spendable("reckoner_office"), town.view.spendable("well"), town.view.spendable("house_lot"), town.view.spendable(null)]).toEqual([HALL, OFFICE, 0, -300, -300]);
    expect(town.order(placeBuilding("well", 30, 3))).toEqual(["reject.funds.short"]);
    expect(town.order(placeBuilding("steward_hall", AT.hall[0], AT.hall[1]))).toEqual([]);
    expect(town.view.funds).toBe(-600);
    expect(town.order(placeBuilding("reckoner_office", AT.reckoner[0], AT.reckoner[1]))).toEqual([]);
    expect(town.view.funds).toBe(-670);
    // It is owed: the first is one per town, a second office is not lent for, and everything else waits.
    expect(town.order(placeBuilding("reckoner_office", AT.farReckoner[0], AT.farReckoner[1]))).toEqual(["reject.funds.short"]);
    expect([town.view.spendable("reckoner_office"), town.view.spendable("well")]).toEqual([-370, -370]);
  });

  it("lends for a building beside a road only: paths are not lent for, so one off the road could never be joined", () => {
    const town = at(100, { hall: false, reckoner: false });
    // No road touches it: the purse may not go below nothing for it, and the place is marked as one that lacks a road.
    expect(town.order(placeBuilding("steward_hall", AT.hall[0], AT.hall[1] + 1))).toEqual(["reject.funds.lentByRoad"]);
    expect(town.view.funds).toBe(100);
    expect(town.order(placeBuilding("steward_hall", AT.hall[0], AT.hall[1]))).toEqual([]);
    expect(town.order(placeRoad("road_dirt", [8, 6], [9, 6]))).toEqual(["reject.funds.short"]);
    // With the rings at hand it may stand there, with the warning mission 1 knows.
    expect(at(2000, { hall: false }).order(placeBuilding("steward_hall", AT.hall[0], AT.hall[1] + 1))).toEqual([]);
  });

  it("the tax of a town of huts then pays the loan back", () => {
    const town = at(-300, { hall: false, reckoner: false });
    playMonths(town, 8);
    const stuck = town.fork();
    playMonths(stuck, 5);
    expect([stuck.view.funds, onLine(stuck.view, "ledger.tax").thisYear]).toEqual([-300, 0]);
    expect(town.order(placeBuilding("steward_hall", AT.hall[0], AT.hall[1]), placeBuilding("reckoner_office", AT.reckoner[0], AT.reckoner[1]))).toEqual([]);
    const low = town.view.funds;
    expect(low).toBe(-670);
    // No wages are paid below the limit, so all of the tax pays the debt, and the mood tells what it costs.
    playMonths(town, 4);
    expect(town.view.treasury()?.wagesUnpaid).toBe(true);
    expect(town.view.city().moodUnpaid).toBeLessThan(0);
    expect(town.view.funds).toBeGreaterThan(low);
    playMonths(town, 26);
    expect(town.view.funds).toBeGreaterThanOrEqual(-300);
  });

  it("a hall that burnt down and the last office count as gone; a second office does not", () => {
    const town = at(-300);
    expect([town.view.spendable("steward_hall"), town.view.spendable("reckoner_office")]).toEqual([0, 0]);
    const doc = town.sim.serialize();
    for (const spot of [AT.hall, AT.reckoner]) (doc.buildings.columns["burnDays"] as Uint8Array)[slotOf2(town, spot)] = 1;
    const burnt = townOf(loadSim(content2, doc), content2);
    burnt.run(burnt.view.tick + 2 * TICKS_PER_DAY);
    expect(burnt.eventsOf("buildingBurnt").length).toBe(2);
    const funds = burnt.view.funds;
    const share = content2.risk.rebuildCostPercent;
    expect(burnt.view.canRebuild(AT.hall[0], AT.hall[1])).toEqual({ reason: null, cost: Math.floor((HALL * share) / 100) });
    expect(burnt.order({ kind: "rebuild", x: AT.hall[0], y: AT.hall[1] }, { kind: "rebuild", x: AT.reckoner[0], y: AT.reckoner[1] })).toEqual([]);
    expect(burnt.view.funds).toBe(funds - Math.floor((HALL * share) / 100) - Math.floor((OFFICE * share) / 100));
    const pair = withFunds(((two) => { expect(two.order(placeBuilding("reckoner_office", AT.farReckoner[0], AT.farReckoner[1]))).toEqual([]); return two; })(purseTown(terms)), -300);
    expect(pair.order(demolishArea(AT.reckoner[0], AT.reckoner[1], AT.reckoner[0], AT.reckoner[1]))).toEqual([]);
    expect(pair.view.spendable("reckoner_office")).toBe(pair.view.funds + 300);
  });

  it("below the floor it still lends for the first well, granary, stall and watch post, and for no second one", () => {
    const town = at(-500);
    const cost = (id: string): number => town.view.placementCost(id);
    // Both wells stand; the only watch post is gone.
    expect(town.view.spendable("watch_post")).toBe(-500);
    expect(town.order(demolishArea(AT.post[0], AT.post[1], AT.post[0], AT.post[1]))).toEqual([]);
    const from = town.view.funds;
    expect(town.view.spendable("watch_post")).toBe(cost("watch_post"));
    expect([town.view.spendable("well"), town.view.spendable("house_lot")]).toEqual([from + 300, from]);
    expect(town.order(placeBuilding("watch_post", AT.post[0], AT.post[1]))).toEqual([]);
    expect(town.view.funds).toBe(from - cost("watch_post"));
    expect(town.view.spendable("watch_post")).toBe(town.view.funds);
    // The eight together bound how deep a town with none of them can go.
    const named = (content2.town?.lentWhenNone ?? []).map((kind) => content2.buildings[kind]?.id ?? "");
    expect(named.slice().sort()).toEqual(["food_stall", "goods_yard", "granary", "mender_yard", "reckoner_office", "steward_hall", "watch_post", "well"]);
    expect(named.reduce((all, id) => all + cost(id), 0)).toBeLessThanOrEqual(700);
  });

  it("building on it again and again earns nothing", () => {
    const town = at(-300, { hall: false });
    let least = town.view.funds;
    for (let i = 0; i < 4; i++) {
      expect(town.order(placeBuilding("steward_hall", AT.hall[0], AT.hall[1]))).toEqual([]);
      expect(town.view.spendable("house_lot")).toBeLessThan(0);
      expect(town.order(demolishArea(AT.hall[0], AT.hall[1], AT.hall[0], AT.hall[1]))).toEqual([]);
      expect(town.view.funds).toBeLessThanOrEqual(least);
      least = town.view.funds;
    }
  });

  it("mission 1 knows nothing of it: its purse stops where it did", () => {
    const town = foundTown();
    expect(town.view.spendable("well")).toBe(town.view.funds - town.view.city().debtLimit);
  });
});
