// Goods that are made, carried, kept and used (docs/planning/m2-build-plan.md, line 2; decision
// D_m2_chains; PRD 7.1, 7.5): the site rule, the cycle of a producer and its one main reason to
// stand still, the carters between pit, workshop and yard, the steward's rules for a yard, the
// court with its two vendors, and a house of tier 3 that lives on it. The ground is chain-town.ts.
import { describe, expect, it } from "vitest";
import type { ContentDb } from "../../packages/content/src/index";
import { RUIN_RUBBLE, WALKER_CART, WALKER_PATROL, WALKER_RETURN, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, GoodPolicy } from "../../packages/sim-core/src/index";
import { SPOT, STREET, at, bookRow, bookkeeper, chainMap, chainTown, content2, days, goodOf, sandbox2, stockAt } from "./chain-town";
import { demolishArea, placeBuilding, placeLots, placeRoad, slotAt, walkerSlots } from "./dsl";
import type { Point } from "./dsl";
import { fillGranary, mission2, purseTown } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, foundTown, townOf, valley } from "./town";
import type { Town } from "./town";

const producerOf = (town: Town, spot: Point) => {
  const answer = town.view.buildings.producer(at(town, spot));
  if (answer === null) throw new Error("no producer there");
  return answer;
};
const report = (town: Town, spot: Point): string | null => town.view.buildings.report(at(town, spot));
const policy = (spot: Point, good: string, rule: GoodPolicy, limit = 0): Command => ({ kind: "setGoodPolicy", x: spot[0], y: spot[1], good, policy: rule, limit });
const turn = (spot: Point, on: boolean): Command => ({ kind: "switchBuilding", x: spot[0], y: spot[1], on });
/** Puts goods into a yard as a developer order does: the room that is left, of one good. */
const fill = (spot: Point, good: string): Command => ({ kind: "devFillStorage", x: spot[0], y: spot[1], good });
/** Steps until something holds, and fails when it never does. */
const runUntil = (town: Town, most: number, holds: () => boolean, step = 1): void => {
  const end = town.view.tick + most;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error(`it did not happen within ${String(most)} ticks`);
    town.run(town.view.tick + step);
  }
};
const cartersOf = (town: Town, spot: Point): number[] => {
  const id = town.view.buildings.idAt(at(town, spot));
  return walkerSlots(town.view).filter((w) => town.view.walkers.ownerOf(w) === id && town.view.walkers.state[w] === WALKER_CART);
};

describe("the site rule (FR-PROD-01)", () => {
  it("lets a pit stand beside clay, a camp beside reeds or a marsh, and the carriers near the river, and says what is missing", () => {
    const town = townOf(createSim(content2, chainMap(), sandbox2(), 5), content2);
    expect(town.order(placeRoad("road_dirt", [2, STREET], [33, STREET]))).toEqual([]);
    for (const [kind, x, y, reason] of [
      ["clay_pit", 2, 5, null], ["clay_pit", 3, 5, "reject.building.siteClay"], ["clay_pit", 2, 8, "reject.building.siteClay"], ["clay_pit", 20, 5, "reject.building.siteClay"],
      ["reed_camp", 2, 8, null], ["reed_camp", 3, 8, "reject.building.siteReeds"], ["reed_camp", 2, 4, "reject.building.siteReeds"],
      // Six columns of plain lie between the land and the river here.
      ["carrier_station", 32, 5, "reject.building.siteRiver"], ["kiln", 20, 5, null],
    ] as const) {
      expect([kind, x, y, town.view.canPlaceBuilding(kind, x, y)]).toEqual([kind, x, y, reason]);
    }
    expect(town.order(placeBuilding("clay_pit", 20, 5))).toEqual(["reject.building.siteClay"]);
    // With a narrower plain the river is within reach.
    const near = townOf(createSim(content2, valley(20, 5, 14), sandbox2(), 5), content2);
    expect(near.order(placeRoad("road_dirt", [2, 7], [19, 7]), placeBuilding("carrier_station", 18, 5), placeBuilding("carrier_station", 16, 5))).toEqual(["reject.building.siteRiver"]);
  });

  it("asks a marsh of a camp as well as reeds (the data names both)", () => {
    const land = valley(20, 5, 14);
    const marsh = land.terrainIds.indexOf("marsh");
    const terrain = land.layers.terrain.slice();
    terrain[9 * land.width + 4] = marsh;
    const town = townOf(createSim(content2, { ...land, layers: { ...land.layers, terrain } }, sandbox2(), 5), content2);
    expect(town.order(placeRoad("road_dirt", [2, 7], [19, 7]), placeBuilding("reed_camp", 5, 8), placeBuilding("reed_camp", 8, 8))).toEqual(["reject.building.siteReeds"]);
  });
});

describe("a producer's cycle (FR-PROD-02)", () => {
  it("makes its output every cycle of working days, from nothing for a pit, and stops when its room is full", () => {
    const town = chainTown(["clay_pit"]);
    const pit = content2.buildings.find((kind) => kind.id === "clay_pit")?.producer;
    const cycle = pit?.recipes[0]?.cycleDays ?? 0;
    const each = pit?.recipes[0]?.output.units ?? 0;
    town.run(days(cycle) + TICKS_PER_DAY);
    expect(stockAt(town, SPOT.clay_pit, "clay")).toBe(each);
    town.run(days(cycle * 5) + TICKS_PER_DAY);
    expect(stockAt(town, SPOT.clay_pit, "clay")).toBe(5 * each);
    expect(producerOf(town, SPOT.clay_pit)).toMatchObject({ recipe: 0, inputs: [], output: { good: goodOf("clay"), units: 5 * each, room: 24 }, idle: null, waitsFor: -1 });
    town.run(days(cycle * 14));
    // Nobody takes clay in this town: the room is full, and the reason is the missing store.
    expect(stockAt(town, SPOT.clay_pit, "clay")).toBe(24);
    expect(report(town, SPOT.clay_pit)).toBe("report.producer.outputFull");
    expect(producerOf(town, SPOT.clay_pit)).toMatchObject({ idle: "outputFull", progressPercent: 0, block: { reason: "report.output.noStore", store: -1 } });
  });

  it("takes twice the days with half its hands", () => {
    // Three lots bring fifteen people and four hands, and the pit, which wants six, is all the work there is.
    const town = townOf(createSim(content2, chainMap(), mission2({ startMonth: 0 }), 5), content2);
    expect(town.order(placeRoad("road_dirt", [0, STREET], [33, STREET]), placeBuilding("clay_pit", 2, 5), placeLots("house_lot", 24, 5, 29, 6), placeBuilding("well", 26, 4))).toEqual([]);
    const slot = at(town, SPOT.clay_pit);
    const needed = town.view.buildings.workersNeeded(slot);
    runUntil(town, days(400), () => town.view.buildings.workers(slot) * 2 >= needed, TICKS_PER_DAY);
    expect(town.view.buildings.workers(slot)).toBeLessThan(needed);
    // A day adds the hands of that day to the cycle, and a cycle takes its days times the whole crew.
    const work = (): number => town.sim.serialize().buildings.columns["work"]?.[slot] ?? 0;
    let worked = 0;
    let made = 0;
    const before = work();
    const held = stockAt(town, SPOT.clay_pit, "clay");
    for (let day = 0; day < 16; day++) {
      town.run(town.view.tick + TICKS_PER_DAY);
      worked += town.view.buildings.workers(slot);
      made = stockAt(town, SPOT.clay_pit, "clay") - held;
      expect(work() + (made / 2) * 4 * needed).toBe(before + worked);
    }
    expect(made).toBeLessThan(8);
    expect(made).toBeGreaterThanOrEqual(4);
  });
});

describe("one main reason for a workshop that stands still (FR-PROD-02)", () => {
  it("switched off, no road, no workers, no input, output full: each alone, each with its way out", () => {
    const town = chainTown(["basket_weaver", "goods_yard"], [placeBuilding("kiln", 20, 9)]);
    town.run(days(2));
    // No input: nobody makes reeds here and no yard holds any.
    expect(producerOf(town, SPOT.basket_weaver)).toMatchObject({ idle: "noInput", waitsFor: goodOf("reeds"), block: { reason: "report.input.noStore", store: -1 } });
    expect(report(town, SPOT.basket_weaver)).toBe("report.producer.noInput");
    // No road.
    const kiln = at(town, [20, 9]);
    expect(town.view.buildings.producer(kiln)?.idle).toBe("noRoad");
    expect(town.view.buildings.report(kiln)).toBe("report.noRoad");
    // Switched off comes before all of it.
    expect(town.order(turn(SPOT.basket_weaver, false))).toEqual([]);
    expect(producerOf(town, SPOT.basket_weaver).idle).toBe("switchedOff");
    expect(report(town, SPOT.basket_weaver)).toBe("report.switchedOff");
    expect(town.order(turn(SPOT.basket_weaver, true))).toEqual([]);
    // Reeds come into the yard: its carter brings them, and the weaver works.
    expect(town.order(fill(SPOT.goods_yard, "reeds"))).toEqual([]);
    expect(producerOf(town, SPOT.basket_weaver)).toMatchObject({ idle: "noInput", block: null });
    town.run(town.view.tick + days(8));
    expect(producerOf(town, SPOT.basket_weaver).idle).toBeNull();
    expect(report(town, SPOT.basket_weaver)).toBeNull();
    // The yard takes no baskets: they pile up, the room fills, and the yard is named.
    expect(town.order(policy(SPOT.goods_yard, "baskets", "refuse"))).toEqual([]);
    town.run(town.view.tick + days(80));
    expect(producerOf(town, SPOT.basket_weaver)).toMatchObject({
      idle: "outputFull", output: { units: 24, room: 24 }, block: { reason: "report.output.storeFull", store: town.view.buildings.idAt(at(town, SPOT.goods_yard)) },
    });
    expect(town.order(policy(SPOT.goods_yard, "baskets", "take"))).toEqual([]);
    town.run(town.view.tick + days(8));
    expect(producerOf(town, SPOT.basket_weaver).idle).toBeNull();
  });

  it("no workers: a town without people, and a yard that nobody works in is named as the place at fault", () => {
    const town = townOf(createSim(content2, chainMap(), mission2({ startMonth: 0 }), 5), content2);
    expect(town.order(placeRoad("road_dirt", [2, STREET], [33, STREET]), placeBuilding("basket_weaver", 5, 8))).toEqual([]);
    town.run(days(3));
    expect(producerOf(town, SPOT.basket_weaver)).toMatchObject({ idle: "noWorkers", progressPercent: 0 });
    expect(report(town, SPOT.basket_weaver)).toBe("report.noWorkers");
  });

  it("leads to the place at fault: a maker without a road, one switched off, roads that do not meet", () => {
    const town = chainTown(["basket_weaver"], [placeBuilding("reed_camp", 2, 9)], content2, 12);
    const camp = town.view.buildings.idAt(at(town, [2, 9]));
    town.run(days(2));
    expect(producerOf(town, SPOT.basket_weaver).block).toEqual({ reason: "report.input.storeNoRoad", store: camp });
    // A road of its own that does not meet the weaver's street.
    expect(town.order(placeRoad("road_dirt", [2, 11], [4, 11]))).toEqual([]);
    expect(producerOf(town, SPOT.basket_weaver).block).toEqual({ reason: "report.input.apart", store: camp });
    expect(town.view.buildings.roadGap(at(town, SPOT.basket_weaver), at(town, [2, 9]))?.tiles).toBeGreaterThan(0);
    expect(town.order(placeRoad("road_dirt", [4, 11], [4, 7]), turn([2, 9], false))).toEqual([]);
    expect(producerOf(town, SPOT.basket_weaver).block).toEqual({ reason: "report.input.storeNoWorkers", store: camp });
    expect(town.order(turn([2, 9], true))).toEqual([]);
    town.run(town.view.tick + days(2));
    // Nothing stands in the way now: the first load is only not ready yet.
    expect(producerOf(town, SPOT.basket_weaver)).toMatchObject({ idle: "noInput", block: null });
  });
});

describe("carters between ground, workshop and yard (FR-PROD-03, 04)", () => {
  it("runs both chains from data alone: clay to pottery, reeds to baskets, and the yard holds them", () => {
    const town = chainTown(["clay_pit", "reed_camp", "kiln", "basket_weaver", "goods_yard"]);
    const book = bookkeeper(town);
    book.run(6 * TICKS_PER_MONTH + 1);
    expect(stockAt(town, SPOT.goods_yard, "pottery")).toBeGreaterThanOrEqual(24);
    expect(stockAt(town, SPOT.goods_yard, "baskets")).toBeGreaterThanOrEqual(24);
    // What the ground gave went to the workshops first: a cycle of 4 days gives 12 units a month.
    expect(book.sum.made[goodOf("clay")]).toBeGreaterThanOrEqual(60);
    expect(book.sum.used[goodOf("clay")]).toBe(book.sum.made[goodOf("pottery")]);
    expect(bookRow(town.view, "baskets")).toMatchObject({ made: 12, used: 0 });
  });

  it("sends at half of the output room, to the workshop that asks before a nearer store, and no more than it has room for", () => {
    const town = chainTown(["reed_camp", "basket_weaver"], [placeBuilding("goods_yard", 3, 3), placeRoad("road_dirt", [4, 7], [4, 6])]);
    runUntil(town, days(60), () => cartersOf(town, SPOT.reed_camp).length > 0);
    const first = cartersOf(town, SPOT.reed_camp)[0] ?? -1;
    expect(town.view.tick).toBeLessThanOrEqual(days(26));
    expect(town.view.walkers.amount[first]).toBe(12);
    expect(town.view.walkers.targetOf(first)).toBe(town.view.buildings.idAt(at(town, SPOT.basket_weaver)));
    expect(town.view.buildings.incoming(at(town, SPOT.basket_weaver), goodOf("reeds"))).toBe(12);
    town.run(town.view.tick + TICKS_PER_YEAR);
    expect(stockAt(town, SPOT.basket_weaver, "reeds")).toBeLessThanOrEqual(24);
  });

  it("turns a carter whose workshop is gone to the yard, and one with no taker at all back home; not a unit is lost", () => {
    for (const yard of [true, false]) {
      const town = chainTown(yard ? ["reed_camp", "goods_yard"] : ["reed_camp"], [placeBuilding("basket_weaver", 30, 8)]);
      const book = bookkeeper(town);
      while (cartersOf(town, SPOT.reed_camp).length === 0 && town.view.tick < days(60)) book.run(town.view.tick + 1);
      const units = 12;
      book.run(town.view.tick + 60);
      expect(town.order(demolishArea(30, 8, 31, 9))).toEqual([]);
      book.check();
      book.run(town.view.tick + days(20));
      book.check();
      expect(bookRow(town.view, "reeds").cleared).toBe(0);
      if (yard) expect(stockAt(town, SPOT.goods_yard, "reeds")).toBe(units);
      else expect(stockAt(town, SPOT.reed_camp, "reeds")).toBeGreaterThanOrEqual(units);
    }
  });

  it("a chain that only the data knows works without a line of code (PRD 7.5)", () => {
    const buildings = content2.buildings.map((kind) => {
      if (kind.id !== "kiln" || kind.producer === null) return kind;
      const recipe = { cycleDays: 2, inputs: [{ good: goodOf("clay"), units: 1 }, { good: goodOf("reeds"), units: 3 }], output: { good: goodOf("bricks"), units: 5 } };
      return { ...kind, producer: { ...kind.producer, recipes: [recipe] } };
    });
    const db = { ...content2, buildings } as ContentDb;
    const town = chainTown(["clay_pit", "reed_camp", "kiln", "goods_yard"], [], db);
    const book = bookkeeper(town, db);
    book.run(5 * TICKS_PER_MONTH + 1);
    const [bricks, clay, reeds] = [book.sum.made[goodOf("bricks")] ?? 0, book.sum.used[goodOf("clay")] ?? 0, book.sum.used[goodOf("reeds")] ?? 0];
    expect(bricks).toBeGreaterThanOrEqual(20);
    expect([clay * 5, reeds * 5]).toEqual([bricks, bricks * 3]);
  });
});

describe("the steward's rules for a yard (FR-STOR-02; PRD 7.5)", () => {
  it("keeps at most 40 clay however many carters come, and other goods have the rest of the room", () => {
    const town = chainTown(["clay_pit", "goods_yard", "reed_camp"]);
    expect(town.order(policy(SPOT.goods_yard, "clay", "limit", 40))).toEqual([]);
    expect(town.view.buildings.goodPolicy(at(town, SPOT.goods_yard), goodOf("clay"))).toEqual({ policy: "limit", limit: 40 });
    let most = 0;
    while (town.view.tick < TICKS_PER_YEAR) {
      town.run(town.view.tick + 7);
      most = Math.max(most, stockAt(town, SPOT.goods_yard, "clay"));
      expect(stockAt(town, SPOT.goods_yard, "clay")).toBeLessThanOrEqual(40);
    }
    expect(most).toBe(40);
    expect(stockAt(town, SPOT.goods_yard, "reeds")).toBeGreaterThan(40);
    expect(producerOf(town, SPOT.clay_pit).idle).toBe("outputFull");
  });

  it("never holds more than its capacity of all goods together", () => {
    const small = { ...content2, buildings: content2.buildings.map((kind) => (kind.id === "goods_yard" && kind.storage !== null ? { ...kind, storage: { ...kind.storage, capacity: 100 } } : kind)) } as ContentDb;
    const town = chainTown(["clay_pit", "reed_camp", "kiln", "goods_yard"], [], small);
    const book = bookkeeper(town, small);
    let most = 0;
    while (town.view.tick < 2 * TICKS_PER_YEAR) {
      book.run(town.view.tick + 13);
      most = Math.max(most, town.view.buildings.stockTotal(at(town, SPOT.goods_yard)));
      expect(town.view.buildings.stockTotal(at(town, SPOT.goods_yard))).toBeLessThanOrEqual(100);
    }
    expect(most).toBe(100);
    book.check();
  });

  it("empties a good out while another yard takes it, and says so when none does", () => {
    const second: Point = [20, 8];
    const town = chainTown(["goods_yard"], [placeBuilding("goods_yard", second[0], second[1]), fill(SPOT.goods_yard, "clay")]);
    const book = bookkeeper(town);
    expect(town.order(policy(second, "clay", "refuse"), policy(SPOT.goods_yard, "clay", "empty"))).toEqual([]);
    book.run(days(5));
    expect([stockAt(town, SPOT.goods_yard, "clay"), stockAt(town, second, "clay")]).toEqual([400, 0]);
    expect(report(town, SPOT.goods_yard)).toBe("report.yard.nowhere");
    expect(town.view.buildings.sendBlock(at(town, SPOT.goods_yard))).toEqual({ reason: "report.output.storeFull", store: town.view.buildings.idAt(at(town, second)) });
    expect(town.order(policy(second, "clay", "take"))).toEqual([]);
    expect(report(town, SPOT.goods_yard)).toBeNull();
    // The other yard goes away in the middle of it: the loads turn round, and the total stays.
    book.run(town.view.tick + days(20));
    expect(town.view.walkers.count).toBeGreaterThan(0);
    const third: Point = [26, 8];
    const there = stockAt(town, second, "clay");
    expect(town.order(placeBuilding("goods_yard", third[0], third[1]), demolishArea(20, 8, 23, 10))).toEqual([]);
    book.check();
    expect(bookRow(town.view, "clay").stored + bookRow(town.view, "clay").elsewhere).toBe(400 - there);
    book.run(town.view.tick + days(220));
    expect(stockAt(town, SPOT.goods_yard, "clay")).toBe(0);
    expect(stockAt(town, third, "clay")).toBe(400 - there);
    book.check();
  });

  it("sends what is over a lowered limit away, and keeps the rest", () => {
    const second: Point = [20, 8];
    const town = chainTown(["goods_yard"], [placeBuilding("goods_yard", second[0], second[1]), fill(SPOT.goods_yard, "reeds"), policy(SPOT.goods_yard, "reeds", "limit", 390)]);
    town.run(days(30));
    expect([stockAt(town, SPOT.goods_yard, "reeds"), stockAt(town, second, "reeds")]).toEqual([390, 10]);
  });

  it("answers an order it cannot follow with a reason, and mission 1 has no such rules", () => {
    const town = chainTown(["goods_yard", "clay_pit", "trading_court"], [placeBuilding("granary", 14, 8)]);
    expect(town.order(
      policy([20, 2], "clay", "refuse"), policy(SPOT.clay_pit, "clay", "refuse"), policy(SPOT.goods_yard, "barley", "refuse"), policy(SPOT.goods_yard, "gold", "refuse"),
      policy(SPOT.goods_yard, "clay", "limit", 401), policy(SPOT.goods_yard, "clay", "limit", -1), policy([14, 8], "barley", "empty"), policy(SPOT.trading_court, "baskets", "limit", 5), policy([99, 2], "clay", "take"),
    )).toEqual([
      "reject.policy.noStore", "reject.policy.noStore", "reject.policy.notKept", "reject.policy.notKept", "reject.policy.badLimit", "reject.policy.badLimit", "reject.policy.noCarters", "reject.policy.noStore", "reject.place.outOfBounds",
    ]);
    expect(town.order(policy([14, 8], "barley", "limit", 100), policy(SPOT.trading_court, "barley", "refuse"))).toEqual([]);
    const first = foundTown();
    expect(first.order(policy([2, 8], "barley", "refuse"))).toEqual(["reject.town.noRules"]);
    expect(first.view.goodsBook()).toEqual([]);
  });
});

describe("the trading court and the larder (FR-STOR-04, FR-WALK-08)", () => {
  const street = [placeLots("house_lot", 20, 5, 29, 6), placeLots("house_lot", 20, 8, 29, 9), placeBuilding("granary", 14, 8), placeBuilding("well", 24, 4), placeBuilding("well", 24, 10), placeRoad("road_dirt", [0, STREET], [2, STREET])];

  it("keeps up to two vendors out, buys the good it has least of, and shares its room between food and household goods", () => {
    const town = chainTown(["goods_yard", "trading_court"], [...street, fill([14, 8], "barley"), fill(SPOT.goods_yard, "baskets")]);
    const court = at(town, SPOT.trading_court);
    const id = town.view.buildings.idAt(court);
    let both = 0;
    let most = 0;
    let food = 0;
    let household = 0;
    while (town.view.tick < 7 * TICKS_PER_MONTH) {
      town.run(town.view.tick + 5);
      const out = walkerSlots(town.view).filter((w) => town.view.walkers.ownerOf(w) === id && [WALKER_PATROL, WALKER_RETURN].includes(town.view.walkers.state[w] ?? -1)).length;
      most = Math.max(most, out);
      if (out === 2) both++;
      food = Math.max(food, stockAt(town, SPOT.trading_court, "barley"));
      household = Math.max(household, stockAt(town, SPOT.trading_court, "baskets"));
      expect(town.view.buildings.stockTotal(court)).toBeLessThanOrEqual(80);
    }
    expect(most).toBe(2);
    expect(both).toBeGreaterThan(0);
    expect([food, household]).toEqual([40, 40]);
    // The larders of the huts have both: a hut uses no basket yet, but the house it could become does.
    const homes = Array.from({ length: town.view.buildings.slots }, (_, slot) => town.view.house(slot)).filter((house) => house !== null && house.tier === 1);
    expect(homes.length).toBeGreaterThanOrEqual(8);
    const holds = (good: string): number => homes.filter((house) => house?.larder.some((line) => line.good === goodOf(good))).length;
    expect(holds("barley")).toBe(homes.length);
    expect(holds("baskets")).toBeGreaterThanOrEqual(homes.length - 2);
  });

  it("writes down the round of each of two vendors who are out together as a way of its own (breaker D-2 of mission 2)", () => {
    const town = chainTown(["goods_yard", "trading_court"], [...street, placeRoad("road_dirt", [12, 8], [12, 13]), placeRoad("road_dirt", [18, 1], [18, 6]), fill([14, 8], "barley"), fill(SPOT.goods_yard, "baskets")]);
    const { view } = town;
    const court = at(town, SPOT.trading_court);
    const id = view.buildings.idAt(court);
    const width = chainMap().width;
    const touch = (a: number, b: number): boolean => Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width)) === 1;
    /** What each vendor that is out was seen to walk, by its id, in the order they left. */
    const out = new Map<number, number[]>();
    let together = 0;
    let finished = 0;
    while (view.tick < 7 * TICKS_PER_MONTH) {
      town.run(view.tick + 1);
      const now = new Set<number>();
      for (const w of walkerSlots(view)) {
        if (view.walkers.ownerOf(w) !== id || ![WALKER_PATROL, WALKER_RETURN].includes(view.walkers.state[w] ?? -1)) continue;
        const walker = view.walkers.idAt(w);
        now.add(walker);
        const way = out.get(walker) ?? [];
        out.set(walker, way);
        const tile = view.walkers.fromTile[w] ?? -1;
        if (way[way.length - 1] !== tile) way.push(tile);
      }
      const traces = view.buildings.traces(court);
      for (const trace of traces) for (let k = 1; k < trace.length; k++) if (!touch(trace[k - 1] ?? -1, trace[k] ?? -1)) throw new Error(`tick ${String(view.tick)}: a way jumps from ${String(trace[k - 1])} to ${String(trace[k])}`);
      for (const [walker, way] of out) {
        if (now.has(walker)) {
          // A vendor that has only just been sent stands on its first tile and has not looked around yet.
          if (way.length > 1) expect(traces).toContainEqual(way);
          continue;
        }
        // Home: its last step was to the road tile it had set out from.
        expect(traces).toContainEqual([...way, way[0]]);
        out.delete(walker);
        finished++;
      }
      if (now.size === 2) together++;
      expect(traces.length).toBeLessThanOrEqual(content2.walkers.traceCount);
    }
    expect(together).toBeGreaterThan(200);
    expect(finished).toBeGreaterThan(6);
  });

  it("a court full of grain without a basket gets the yard's hands before the hall has its own, when the yard has baskets", () => {
    const yard: Point = [10, 8];
    const court: Point = [8, 5];
    const handsOfYard = (baskets: boolean): { yard: number; court: number; hall: number; short: boolean } => {
      const town = purseTown({}, { hall: true });
      expect(town.order(placeBuilding("goods_yard", yard[0], yard[1]), placeBuilding("trading_court", court[0], court[1]))).toEqual([]);
      const sectors = town.view.labour().sectors.map((row) => row.sector);
      const hall = content2.buildings.find((kind) => kind.id === "steward_hall")?.sector ?? -1;
      expect(town.order({ kind: "setSectorOrder", order: [hall, ...sectors.filter((sector) => sector !== hall)].map((sector) => content2.labour.sectors[sector]?.id ?? "?") })).toEqual([]);
      // Bread first, so that people come; the baskets when hands are short and the court's shelf of grain is full.
      for (let month = 0; month < 5; month++) { fillGranary(town); town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1); }
      if (baskets) expect(town.order(fill(yard, "baskets"))).toEqual([]);
      town.run(town.view.tick + days(1));
      const b = town.view.buildings;
      expect(town.view.labour().sectors[0]?.sector).toBe(hall);
      return { yard: b.workers(at(town, yard)), court: b.workers(at(town, court)), hall: b.workers(slotAt(town.view, 4, 8)), short: town.view.labour().openJobs > 0 };
    };
    const without = handsOfYard(false);
    const having = handsOfYard(true);
    expect([without.short, having.short]).toEqual([true, true]);
    expect(without.yard).toBe(0);
    expect(having.yard).toBeGreaterThan(0);
    expect(having.court).toBeGreaterThan(0);
  });

  it("fetches and hands out nothing it is told to refuse", () => {
    const town = chainTown(["goods_yard", "trading_court"], [...street, fill([14, 8], "barley"), fill(SPOT.goods_yard, "baskets"), policy(SPOT.trading_court, "baskets", "refuse")]);
    town.run(5 * TICKS_PER_MONTH);
    expect([stockAt(town, SPOT.goods_yard, "baskets"), stockAt(town, SPOT.trading_court, "baskets")]).toEqual([400, 0]);
    expect(stockAt(town, SPOT.trading_court, "barley")).toBeGreaterThan(0);
    // The same with grain: the stores have it, and the court's shelf of food stays bare.
    expect(town.order(policy(SPOT.trading_court, "baskets", "take"), policy(SPOT.trading_court, "barley", "refuse"))).toEqual([]);
    const grain = stockAt(town, [14, 8], "barley");
    town.run(town.view.tick + 2 * TICKS_PER_MONTH);
    expect(stockAt(town, [14, 8], "barley")).toBe(grain);
    expect(stockAt(town, SPOT.goods_yard, "baskets")).toBeLessThan(400);
  });

  it("buys no pots while no house uses any, so that they never fill the shelf of the baskets", () => {
    const town = chainTown(["goods_yard", "trading_court"], [...street, fill([14, 8], "barley"), fill(SPOT.goods_yard, "pottery")]);
    town.run(5 * TICKS_PER_MONTH);
    expect([stockAt(town, SPOT.goods_yard, "pottery"), stockAt(town, SPOT.trading_court, "pottery")]).toEqual([400, 0]);
  });
});

describe("a house of tier 3 (PRD 7.1)", () => {
  /** The purse's town with a court and a yard full of baskets beside the street, and no healer yet. */
  const cottageTown = (healer: boolean): Town => {
    const town = purseTown({ startFunds: 6000 }, { hall: false, healer });
    expect(town.order(placeBuilding("trading_court", 12, 5), placeBuilding("goods_yard", 11, 8), placeBuilding("carrier_station", 32, 5))).toEqual(["reject.building.siteRiver"]);
    return town;
  };
  const tiers = (town: Town): number[] => {
    const out: number[] = [];
    const b = town.view.buildings;
    for (let slot = 0; slot < b.slots; slot++) if (b.alive[slot] === 1 && content2.buildings[b.kind[slot] ?? -1]?.role === "house") out.push(b.tier[slot] ?? 0);
    return out;
  };
  const YARD: Point = [11, 8];

  it("rises on baskets and a healer, falls after exactly the months of grace without baskets, keeps its tier when they come back in time, and uses a basket for 40 resident-months", () => {
    const town = cottageTown(true);
    const month = (): void => {
      fillGranary(town);
      town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
    };
    for (let m = 0; m < 9; m++) month();
    // Fed, watered and in a healer's care, but no basket: nobody rises above a hut.
    expect(Math.max(...tiers(town))).toBe(1);
    expect(town.order(fill(YARD, "baskets"))).toEqual([]);
    for (let m = 0; m < 10 && !tiers(town).includes(2); m++) month();
    for (let m = 0; m < 5; m++) month();
    const cottages = tiers(town).filter((tier) => tier === 2).length;
    expect(cottages).toBeGreaterThanOrEqual(8);

    // From here on no basket comes to the houses: the court is told to refuse them.
    const cut = town.fork();
    expect(cut.order(policy([12, 5], "baskets", "refuse"))).toEqual([]);
    const b = cut.view.buildings;
    let watched = -1;
    let failed = 0;
    let fell = -1;
    const grace = content2.housing.fallGraceMonths;
    let saved: Town | null = null;
    for (let tick = 0; tick < 14 * TICKS_PER_MONTH && fell < 0; tick++) {
      if (cut.view.tick % TICKS_PER_MONTH === 1) fillGranary(cut);
      cut.run(cut.view.tick + 1);
      if (watched < 0) {
        for (let slot = 0; slot < b.slots && watched < 0; slot++) if (b.alive[slot] === 1 && b.tier[slot] === 2 && cut.view.house(slot)?.checksUntilFall === grace - 1 && cut.view.house(slot)?.failingNeed === "need.good") watched = slot;
        if (watched >= 0) {
          failed = cut.view.tick;
          saved = cut.fork();
        }
      } else if (b.tier[watched] === 1) fell = cut.view.tick;
    }
    // The first failed evaluation is the first of three; the house falls at the third.
    expect(fell - failed).toBe((grace - 1) * TICKS_PER_MONTH);

    // The same house, with baskets back within the grace: it never falls.
    const back = saved as unknown as Town;
    expect(back.order(policy([12, 5], "baskets", "take"))).toEqual([]);
    while (back.view.tick < fell + 2 * TICKS_PER_MONTH) {
      if (back.view.tick % TICKS_PER_MONTH === 1) fillGranary(back);
      back.run(back.view.tick + 1);
      expect(back.view.buildings.tier[watched]).toBe(2);
    }
    expect(back.view.house(watched)).toMatchObject({ warning: false, failingNeed: null });
  });

  it("stays a hut without a healer, however many baskets there are", () => {
    const town = cottageTown(false);
    expect(town.order(fill(YARD, "baskets"))).toEqual([]);
    for (let m = 0; m < 12; m++) {
      fillGranary(town);
      town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
    }
    expect(tiers(town).filter((tier) => tier === 1).length).toBeGreaterThan(6);
    expect(Math.max(...tiers(town))).toBe(1);
  });
});

describe("no unit is lost and none comes from nothing", () => {
  it("made = used + stored + under way + burnt + cleared, through a year of a living town with both chains, a fire and a yard torn down; and a save in the middle plays on the same", () => {
    const map = chainMap();
    const town = townOf(createSim(content2, map, mission2({ startFunds: 9000 }), 21), content2);
    const refused = town.order(
      placeRoad("road_dirt", [0, STREET], [33, STREET]),
      ...(["clay_pit", "reed_camp", "kiln", "basket_weaver", "goods_yard", "trading_court"] as const).map((kind) => placeBuilding(kind, SPOT[kind][0], SPOT[kind][1])),
      placeBuilding("goods_yard", 12, 8), placeBuilding("granary", 16, 8), placeBuilding("food_stall", 16, 6), placeBuilding("healer_hut", 17, 6),
      placeRoad("road_dirt", [19, STREET], [19, 12], [33, 12]), placeLots("house_lot", 20, 5, 31, 6), placeLots("house_lot", 20, 8, 31, 9),
      placeLots("house_lot", 20, 10, 31, 11), placeLots("house_lot", 20, 13, 31, 14), placeBuilding("well", 26, 4), placeBuilding("well", 32, 9), placeBuilding("well", 26, 15), placeBuilding("well", 32, 13),
      { kind: "placePlot", building: "flood_plot", x0: 35, y0: 5, x1: 38, y1: 8 }, fill([16, 8], "barley"),
    );
    expect(refused).toEqual([]);
    const book = bookkeeper(town);
    book.run(town.view.tick + 5 * TICKS_PER_MONTH + 500);
    const twin = town.fork();
    expect(twin.sim.hash()).toBe(town.sim.hash());
    expect(town.order(demolishArea(12, 8, 15, 10), policy(SPOT.goods_yard, "pottery", "limit", 20))).toEqual([]);
    expect(twin.order(demolishArea(12, 8, 15, 10), policy(SPOT.goods_yard, "pottery", "limit", 20))).toEqual([]);
    book.run(town.view.tick + TICKS_PER_YEAR + 1);
    twin.run(town.view.tick);
    expect(twin.sim.hash()).toBe(town.sim.hash());
    for (const good of ["clay", "reeds", "baskets", "pottery", "barley"]) expect(book.sum.made[goodOf(good)], good).toBeGreaterThan(0);
    expect(book.sum.used[goodOf("baskets")]).toBeGreaterThan(0);
  });

  it("writes what burns and what is cleared into the book: a yard takes its goods with it", () => {
    const town = chainTown(["goods_yard"], [fill(SPOT.goods_yard, "clay")]);
    expect(bookRow(town.view, "clay")).toMatchObject({ madeNow: 400, stored: 400 });
    // The same town with the yard on fire, on its last day: a save with one number changed.
    const doc = town.sim.serialize();
    (doc.buildings.columns["burnDays"] as Uint8Array)[at(town, SPOT.goods_yard)] = 1;
    const burning = townOf(loadSim(content2, doc), content2);
    burning.run(TICKS_PER_MONTH + 1);
    expect(burning.view.buildings.ruin[at(burning, SPOT.goods_yard)]).toBe(RUIN_RUBBLE);
    expect(bookRow(burning.view, "clay")).toMatchObject({ made: 400, burnt: 400, cleared: 0, stored: 0, elsewhere: 0 });
    expect(town.order(demolishArea(8, 8, 11, 10))).toEqual([]);
    town.run(TICKS_PER_MONTH + 1);
    expect(bookRow(town.view, "clay")).toMatchObject({ made: 400, cleared: 400, burnt: 0, stored: 0, elsewhere: 0 });
  });
});
