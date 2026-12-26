// The caravan rest and the river dock (D_trade_routes; content routesSet.ts, sim-core systems/trade/open-water.ts):
// what they add to a set, where a dock may stand, and that each receives its own kind of route.
import { describe, expect, it } from "vitest";
import { ContentError, compileContent, contentTextKeys, loadBuildingModels, loadContentFor, missingTextKeys, textCatalogues } from "../../packages/content/src/index";
import type { ContentDb, MapDoc, MissionDef, RawContent, TradeRouteDef } from "../../packages/content/src/index";
import { rawMission2Content } from "../../packages/content/src/mission2";
import { routeTexts, withRoutes } from "../../packages/content/src/routesSet";
import { createSim } from "../../packages/sim-core/src/index";
import type { Point } from "./dsl";
import { mapFromRows, placeBuilding, placeRoad } from "./dsl";
import { mission2, quiet2 } from "./purse-town";
import { goodIndex, townOf } from "./town";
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
    const town = townOn(RIVER, [[0, 2], [15, 2]], { trade: { routes: [partner("karsh_heights", "land"), partner("upper_nabet", "river")], closures: [] } });
    const open = (id: string): readonly string[] => town.order({ kind: "openRoute", partner: id });
    expect([open("karsh_heights"), open("upper_nabet")]).toEqual([["reject.route.noRest"], ["reject.route.noDock"]]);
    expect(town.order(placeBuilding("river_dock", 13, 0))).toEqual([]);
    expect([open("karsh_heights"), open("upper_nabet")]).toEqual([["reject.route.noRest"], []]);
    expect(town.order(placeBuilding("caravan_rest", 8, 3))).toEqual([]);
    expect(open("karsh_heights")).toEqual([]);
  });
});
