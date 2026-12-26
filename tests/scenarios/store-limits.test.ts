// The limits in a goods yard's panel (PRD FR-STOR-02, 03; roadmap M3-44), held to the core: what
// the panel is told, what a press on it orders, and what the yard then does.
import { describe, expect, it } from "vitest";
import { goodPolicyCommand, copyPolicies, storeLimits } from "../../apps/game/src/loop/storeLimits";
import { createTownBuildings } from "../../apps/game/src/loop/townBuildings";
import { loadTownSheet } from "../../packages/content/src/index";
import type { GoodPolicyAnswer } from "../../packages/sim-core/src/index";
import { SPOT, at, chainTown, days, goodOf, stockAt } from "./chain-town";
import { demolishArea, placeBuilding } from "./dsl";
import type { Point } from "./dsl";
import { content2, shipped2 } from "./purse-town";
import type { Town } from "./town";

const SECOND: Point = [20, 8];
const THIRD: Point = [26, 8];
const step = loadTownSheet().limitStep;
const limits = (town: Town, spot: Point) => storeLimits(town.view, content2, shipped2, () => null, at(town, spot), step);
const tell = (town: Town, spot: Point, good: string, policy: GoodPolicyAnswer["policy"], limit = 0): string[] =>
  town.order(goodPolicyCommand(town.view, at(town, spot), good, { policy, limit }));

describe("the limits of a goods yard", () => {
  it("lists what this mission can make, without a rule at first, and offers limits up to the yard's room", () => {
    const town = chainTown(["goods_yard"]);
    const said = limits(town, SPOT.goods_yard);
    expect(said?.rows.map((row) => row.good).sort()).toEqual(["baskets", "clay", "pottery", "reeds"]);
    expect(said?.rows.every((row) => row.limit === null && row.other === null)).toBe(true);
    expect([said?.choices[0], said?.choices.at(-1)]).toEqual([step, 400]);
    expect([said?.others, said?.differing]).toEqual([0, 0]);
  });

  it("belongs to the goods yard alone: a granary and a trading court have none", () => {
    const town = chainTown(["goods_yard", "trading_court"], [placeBuilding("granary", 14, 8)]);
    const panels = createTownBuildings(town.view, content2, shipped2, () => null);
    const panel = (spot: Point) => {
      const slot = at(town, spot);
      const kind = content2.buildings[town.view.buildings.kind[slot] ?? -1];
      if (kind === undefined) throw new Error("no building");
      return panels.store(slot, kind);
    };
    expect(panel(SPOT.goods_yard)?.limits).toBeDefined();
    expect(panel([14, 8])).not.toHaveProperty("limits");
    expect(panel(SPOT.trading_court)).not.toHaveProperty("limits");
  });

  it("says what the core says after every order, and takes a limit back", () => {
    const town = chainTown(["goods_yard"]);
    const clay = () => limits(town, SPOT.goods_yard)?.rows.find((row) => row.good === "clay");
    for (const limit of limits(town, SPOT.goods_yard)?.choices ?? []) {
      expect(tell(town, SPOT.goods_yard, "clay", "limit", limit)).toEqual([]);
      expect(clay()?.limit).toBe(limit);
      expect(town.view.buildings.goodPolicy(at(town, SPOT.goods_yard), goodOf("clay"))).toEqual({ policy: "limit", limit });
    }
    tell(town, SPOT.goods_yard, "clay", "empty");
    expect(clay()).toMatchObject({ limit: null, other: "empty" });
    tell(town, SPOT.goods_yard, "clay", "take");
    expect(clay()).toMatchObject({ limit: null, other: null });
  });

  it("holds a good at its limit while the pit goes on digging, so that the rest of the room stays free", () => {
    const town = chainTown(["goods_yard", "clay_pit"]);
    expect(tell(town, SPOT.goods_yard, "clay", "limit", step)).toEqual([]);
    town.run(days(400));
    expect(stockAt(town, SPOT.goods_yard, "clay")).toBe(step);
  });

  it("copies the rules to every standing yard, those that take a limit away as well, and orders nothing twice", () => {
    const town = chainTown(["goods_yard"], [placeBuilding("goods_yard", SECOND[0], SECOND[1]), placeBuilding("goods_yard", THIRD[0], THIRD[1]), placeBuilding("granary", 14, 8)]);
    tell(town, SPOT.goods_yard, "clay", "limit", 60);
    tell(town, SECOND, "reeds", "limit", 40);
    expect(limits(town, SPOT.goods_yard)).toMatchObject({ others: 2, differing: 2 });
    const orders = copyPolicies(town.view, content2, at(town, SPOT.goods_yard));
    expect(orders).toHaveLength(3);
    expect(town.order(...orders)).toEqual([]);
    const rules = (spot: Point) => limits(town, spot)?.rows.map((row) => [row.good, row.limit, row.other]);
    expect(rules(SECOND)).toEqual(rules(SPOT.goods_yard));
    expect(rules(THIRD)).toEqual(rules(SPOT.goods_yard));
    expect(limits(town, SPOT.goods_yard)?.differing).toBe(0);
    expect(copyPolicies(town.view, content2, at(town, SPOT.goods_yard))).toEqual([]);
    town.order(demolishArea(THIRD[0], THIRD[1], THIRD[0], THIRD[1]));
    expect(limits(town, SPOT.goods_yard)?.others).toBe(1);
  });
});
