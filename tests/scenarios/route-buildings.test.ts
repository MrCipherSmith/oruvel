// The caravan rest and the river dock (D_trade_routes; content routesSet.ts, sim-core systems/trade/open-water.ts):
// what they add to a set, where a dock may stand, and that each receives its own kind of route.
import { describe, expect, it } from "vitest";
import { ContentError, compileContent, contentTextKeys, loadBuildingModels, loadContentFor, missingTextKeys, textCatalogues } from "../../packages/content/src/index";
import type { ContentDb, MapDoc, MissionDef, RawContent, TradeRouteDef } from "../../packages/content/src/index";
import { rawMission2Content } from "../../packages/content/src/mission2";
import { routeTexts, withRoutes } from "../../packages/content/src/routesSet";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Point } from "./dsl";
import { mapFromRows, placeBuilding, placeRoad } from "./dsl";
import { mission2, quiet2 } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, goodIndex, townOf } from "./town";
import type { Town } from "./town";

const KINDS = ["caravan_rest", "river_dock"];
const set2 = compileContent(rawMission2Content);
const full = compileContent(withRoutes(rawMission2Content));
const db: ContentDb = { ...full, townRisk: quiet2.townRisk };
const kindOf = (id: string): ContentDb["buildings"][number] => {
  const kind = full.buildings.find((one) => one.id === id);
  if (kind === undefined) throw new Error(`test: no ${id}`);
  return kind;
};

/** Mission 2's rules on a map of the test's own, with both buildings allowed and a road drawn. */
function townOn(map: MapDoc, road: readonly Point[], more: object = {}): Town {
  const allowed = [...(mission2() as MissionDef & { readonly allowedBuildings: readonly number[] }).allowedBuildings, ...KINDS.map((id) => full.buildings.indexOf(kindOf(id)))];
  const town = townOf(createSim(db, map, mission2({ allowedBuildings: allowed, ...more }), 11), db);
  expect(town.order(placeRoad("road_dirt", ...road))).toEqual([]);
  return town;
}
const ROAD: readonly Point[] = [[0, 2], [11, 2]];
/** A river along the east side, and a pond inside the land that no boat can leave. */
const RIVER = mapFromRows("dock-river", [
  "................~~", "................~~", "................~~", "................~~", "...~~~..........~~", "...~~~..........~~", "................~~", "................~~",
]);

describe("the buildings of the routes laid over a set", () => {
  it("stand behind everything the set has, and missions 1 and 2 know neither", async () => {
    expect(full.buildings.slice(0, set2.buildings.length).map(({ id }) => id)).toEqual(set2.buildings.map(({ id }) => id));
    expect(full.buildings.slice(set2.buildings.length).map(({ id }) => id)).toEqual(KINDS);
    for (const mission of ["m01_first_furrow", "m02_clay_and_reed"]) {
      expect((await loadContentFor(mission)).buildings.filter(({ id }) => KINDS.includes(id))).toEqual([]);
    }
  });

  it("have their texts in both languages, none of them in the first download, and a model for each look", () => {
    const known = contentTextKeys(set2);
    const keys = [...contentTextKeys(full).filter((key) => !known.includes(key)), ...KINDS.map((id) => `building.${id}.purpose`)];
    expect(keys).toContain("building.river_dock.name");
    for (const language of ["ru", "en"] as const) {
      expect(missingTextKeys({ ...textCatalogues[language], ...routeTexts[language] }, keys)).toEqual([]);
      expect(Object.keys(routeTexts[language]).filter((key) => key in textCatalogues[language])).toEqual([]);
    }
    expect(Object.keys(routeTexts.ru).sort()).toEqual(Object.keys(routeTexts.en).sort());
    for (const id of KINDS) expect(loadBuildingModels()[id]?.stages).toHaveLength(2);
  });

  it("each receive one kind of route and hold two loads", () => {
    expect(KINDS.map((id) => kindOf(id).storage?.trades)).toEqual(["land", "river"]);
    expect(KINDS.map((id) => kindOf(id).storage?.capacity)).toEqual([120, 300]);
  });

  it("refuse a dock whose site names no water", () => {
    const raw = JSON.parse(JSON.stringify(withRoutes(rawMission2Content))) as RawContent;
    const dock = (raw.buildingRules.at(-1) as { kinds: Record<string, unknown>[] }).kinds[1] as Record<string, unknown>;
    delete dock["site"];
    expect(() => compileContent(raw)).toThrow(ContentError);
  });
});

describe("where a dock may stand", () => {
  it("is on the bank of a river that reaches the edge of the map", () => {
    const town = townOn(RIVER, [[0, 2], [15, 2]]);
    expect(town.order(placeBuilding("river_dock", 13, 0))).toEqual([]);
  });

  it("is not away from the river, and says so in its own words", () => {
    expect(townOn(RIVER, ROAD).order(placeBuilding("river_dock", 9, 3))).toEqual(["reject.route.bank"]);
  });

  it("is not by water no boat can leave", () => {
    expect(townOn(RIVER, ROAD).order(placeBuilding("river_dock", 6, 3))).toEqual(["reject.route.closedWater"]);
  });

  it("is not by water that touches the open river at a corner only: a boat does not pass there", () => {
    const corner = mapFromRows("dock-corner", ["..........~~", "..........~~", "........~~..", "............", "............", "............"]);
    const town = townOn(corner, [[0, 5], [9, 5]]);
    // The water at (8, 2) and (9, 2) meets the river at (10, 1) corner to corner.
    expect(town.order(placeBuilding("river_dock", 5, 3))).toEqual(["reject.route.closedWater"]);
    expect(town.order(placeBuilding("river_dock", 7, 0))).toEqual([]);
  });

  it("asks nothing of the kind from the caravan rest", () => {
    expect(townOn(RIVER, ROAD).order(placeBuilding("caravan_rest", 8, 3))).toEqual([]);
  });
});

describe("a route", () => {
  const partner = (id: string, kind: "land" | "river"): TradeRouteDef => ({
    partner: id, kind, cost: 100, months: [3], load: 60, stayDays: 4, sells: [{ good: goodIndex("dates"), price: 9, quota: 100 }], buys: [{ good: goodIndex("barley"), price: 3, quota: 100 }],
  });

  it("opens to the building of its own kind", () => {
    const town = townOn(RIVER, [[0, 2], [15, 2]], { trade: { routes: [partner("karsh_heights", "land"), partner("upper_nabet", "river")], closures: [], priceChanges: [] } });
    const open = (id: string): readonly string[] => town.order({ kind: "openRoute", partner: id });
    expect([open("karsh_heights"), open("upper_nabet")]).toEqual([["reject.route.noRest"], ["reject.route.noDock"]]);
    expect(town.order(placeBuilding("river_dock", 13, 0))).toEqual([]);
    expect([open("karsh_heights"), open("upper_nabet")]).toEqual([["reject.route.noRest"], []]);
    expect(town.order(placeBuilding("caravan_rest", 8, 3))).toEqual([]);
    expect(open("karsh_heights")).toEqual([]);
  });
});

describe("who comes", () => {
  const partner = (id: string, kind: "land" | "river", months = [3]): TradeRouteDef => ({
    partner: id, kind, cost: 100, months, load: 60, stayDays: 4, sells: [], buys: [{ good: goodIndex("barley"), price: 3, quota: 100 }],
  });
  /** A long river, so that there is a way to watch, and an entry in the west. */
  const LONG: MapDoc = { ...mapFromRows("dock-long", Array<string>(24).fill(`${".".repeat(20)}${"~".repeat(5)}##`)), entry: { x: 0, y: 12 } } as MapDoc;
  const DUE = 3 * TICKS_PER_MONTH;
  function routeTown(routes: readonly TradeRouteDef[], more: object = {}): Town {
    const town = townOn(LONG, [[0, 12], [19, 12]], { trade: { routes, closures: [], priceChanges: [] }, startFunds: 5000, ...more });
    expect(town.order(placeBuilding("caravan_rest", 8, 9), placeBuilding("river_dock", 17, 10), ...routes.map(({ partner: id }) => ({ kind: "openRoute" as const, partner: id })))).toEqual([]);
    return town;
  }
  const route = (town: Town, i = 0): NonNullable<ReturnType<Town["view"]["mission"]["trade"]>>["routes"][number] => {
    const row = town.view.mission.trade()?.routes[i];
    if (row === undefined) throw new Error("test: no route");
    return row;
  };
  const slotOf = (id: number): number => id % 65536;
  const tileOf = (town: Town, id: number): number => town.view.walkers.fromTile[slotOf(id)] as number;
  const untilDay = (town: Town, done: () => boolean): void => {
    for (let day = 0; day < 40 && !done(); day++) town.run(town.view.tick + TICKS_PER_DAY);
    expect(done()).toBe(true);
  };

  it("a caravan walks in from the entry, stands by the rest for its days and walks out again", () => {
    const town = routeTown([partner("karsh_heights", "land")]);
    town.run(DUE + 1);
    expect(route(town)).toMatchObject({ coming: true, here: false });
    const { caller } = route(town);
    expect(tileOf(town, caller)).toBe(12 * 27);
    untilDay(town, () => route(town).here);
    expect(town.eventsOf("routeArrived")).toMatchObject([{ partner: "karsh_heights", route: "land", id: caller }]);
    expect(route(town)).toMatchObject({ daysLeft: 4, caller });
    // By the road beside the rest.
    expect(Math.floor(tileOf(town, caller) / 27)).toBe(12);
    untilDay(town, () => !route(town).here);
    expect(town.view.walkers.alive[slotOf(caller)]).toBe(1);
    untilDay(town, () => town.view.walkers.alive[slotOf(caller)] === 0);
    expect(town.eventsOf("routeMissed")).toMatchObject([{ reason: "noHands" }]);
  });

  it("a boat stays on open water all the way, keeps to midstream and goes back the way it came", () => {
    const town = routeTown([partner("upper_nabet", "river")]);
    town.run(DUE + 1);
    const { caller } = route(town);
    const water = LONG.terrainIds.indexOf("river");
    const [way, back]: [number[], number[]] = [[], []];
    for (let tick = 0; tick < 40 * TICKS_PER_DAY && town.view.walkers.alive[slotOf(caller)] === 1; tick++) {
      const at = tileOf(town, caller);
      const list = route(town).here || back.length > 0 ? back : way;
      if (list.at(-1) !== at) list.push(at);
      town.run(town.view.tick + 1);
    }
    expect([...way, ...back].every((tile) => LONG.layers.terrain[tile] === water)).toBe(true);
    // It lies beside the quay, came over the edge of the map, and was off the banks (columns 20 and 24) in between.
    expect(Math.floor((way[0] ?? -1) / 27)).toBe(0);
    expect((way.at(-1) ?? 0) % 27).toBe(20);
    expect(way.filter((tile) => tile % 27 > 20 && tile % 27 < 24).length).toBeGreaterThan(5);
    // It is gone in the tick in which it reaches the last tile.
    expect(back).toEqual([...way].reverse().slice(0, -1));
  });

  it("a caravan whose way is cut off for good is missed, and says why", () => {
    const wall = mapFromRows("rest-behind-rock", Array<string>(8).fill("...##.........~~"));
    const town = townOn({ ...wall, entry: { x: 0, y: 2 } } as MapDoc, [[5, 2], [12, 2]], { trade: { routes: [partner("karsh_heights", "land")], closures: [], priceChanges: [] } });
    expect(town.order(placeBuilding("caravan_rest", 8, 3), { kind: "openRoute", partner: "karsh_heights" })).toEqual([]);
    town.run(DUE + 3 * TICKS_PER_DAY);
    expect(town.eventsOf("routeMissed")).toMatchObject([{ partner: "karsh_heights", reason: "noWay" }]);
    expect(route(town)).toMatchObject({ coming: false, here: false, caller: -1 });
  });

  it("with the building gone they wait outside for their days and are dropped", () => {
    const town = routeTown([partner("upper_nabet", "river")]);
    expect(town.order({ kind: "demolishArea", x0: 17, y0: 10, x1: 19, y1: 11 })).toEqual([]);
    town.run(DUE + 2 * TICKS_PER_DAY);
    expect(route(town)).toMatchObject({ coming: true, caller: -1 });
    town.run(DUE + 5 * TICKS_PER_DAY);
    expect(route(town).coming).toBe(false);
    expect(town.eventsOf("routeMissed")).toMatchObject([{ reason: "noPost" }]);
  });

  it("a closed month stops nobody who is on the way already", () => {
    const town = routeTown([partner("upper_nabet", "river")], { trade: { routes: [partner("upper_nabet", "river")], closures: [{ kind: "river", year: 1, months: [4], noticeMonths: 1 }], priceChanges: [] } });
    town.run(DUE + 1);
    untilDay(town, () => route(town).here);
  });

  it("go on from a save on their way as if nothing had happened", () => {
    const town = routeTown([partner("karsh_heights", "land"), partner("upper_nabet", "river")]);
    town.run(DUE + 2 * TICKS_PER_DAY);
    expect([route(town, 0).coming, route(town, 1).coming]).toEqual([true, true]);
    const again = townOf(loadSim(db, town.sim.serialize()), db);
    for (const each of [town, again]) each.run(DUE + 20 * TICKS_PER_DAY);
    expect(again.sim.hash()).toBe(town.sim.hash());
  });
});
