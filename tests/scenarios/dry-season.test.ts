// A workshop with a season that takes the food of the stalls (D_dry_season): a drying floor. No shipped mission has one, so the
// weaver of mission 3 is made into one here, and the goods yard keeps food, because its carters bring a workshop what it asks for.
import { describe, expect, it } from "vitest";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb } from "../../packages/content/src/index";
import { rawMission3Content } from "../../packages/content/src/mission3";
import { loadSim } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { placeBuilding } from "./dsl";
import { monthStart, townOf } from "./town";
import type { Town } from "./town";
import { AT, give, good3, plain3, run, slotOf, worksTown } from "./works-town";

type Json = Record<string, unknown>;
const FISH = { good: "fish", units: 20 };
const FLOOR = {
  recipes: [{ cycleDays: 8, inputs: [{ good: "fish", units: 2 }], output: { good: "dried_fish", units: 2 } }], inputRoom: 24, outputRoom: 24, carter: "carter", carters: 1,
  months: ["stalk", "ear", "sickle", "thresh", "dust"], leaves: FISH,
};
const compile = (floor: Json): ContentDb => compileContent({
  ...rawMission3Content,
  buildingRules: rawMission3Content.buildingRules.map((file) => {
    const rules = file as { kinds: Json[] };
    return { ...rules, kinds: rules.kinds.map((kind) => (
      kind["id"] === "basket_weaver" ? { ...kind, producer: floor }
        : kind["id"] === "goods_yard" ? { ...kind, storage: { ...(kind["storage"] as Json), accepts: ["material", "crafted", "luxury", "food"] } } : kind)) };
  }),
});
const base = compile(FLOOR);
const dry: ContentDb = { ...base, townRisk: plain3.townRisk, missions: base.missions.map((mission) => ({ ...mission, lowYear: null })) };

const YARD = AT.goodsYard;
const PLACE = [18, 9] as const;
const leave = (units: number): Command => ({ kind: "setLeaves", x: PLACE[0], y: PLACE[1], units });
const held = (town: Town, at: readonly [number, number], good = "fish"): number => town.view.buildings.stock(slotOf(town, at), good3(good));
const floor = (town: Town): number => slotOf(town, PLACE);
/** The town on the first day of a month of its first year, with so much fish in the yard. */
const inMonth = (month: string, fish: number): Town => {
  const town = worksTown([placeBuilding("goods_yard", ...YARD), placeBuilding("basket_weaver", ...PLACE)], {}, dry);
  town.run(monthStart(month));
  return give(town, YARD, "fish", fish, dry);
};
const [SPROUT, STALK] = ["sprout", "stalk"];

describe("a workshop with working months that takes food", () => {
  it("takes in nothing and asks for nobody before its season, and on its first day asks for both", () => {
    const town = inMonth(SPROUT, 100);
    run(town, 10);
    expect([held(town, PLACE), held(town, PLACE, "dried_fish"), town.view.buildings.workersNeeded(floor(town))]).toEqual([0, 0, 0]);
    expect(town.view.buildings.report(floor(town))).toBe("report.season.out");
    town.run(monthStart(STALK));
    run(town, 1);
    expect(town.view.buildings.workersNeeded(floor(town))).toBeGreaterThan(0);
    run(town, 20);
    expect(held(town, YARD)).toBeLessThan(100);
  });

  it("asks for none while the stores have less than it leaves to the stalls", () => {
    const town = inMonth(STALK, 15);
    run(town, 15);
    expect([held(town, YARD), held(town, PLACE)]).toEqual([15, 0]);
    expect(town.view.works.leaves(floor(town))).toEqual({ good: good3("fish"), units: 20, stored: 15 });
    // Told to leave nothing, it takes them.
    expect(town.order(leave(0))).toEqual([]);
    run(town, 15);
    expect(held(town, YARD)).toBeLessThan(15);
  });

  it("keeps its number in a save, zero as well as another", () => {
    for (const units of [0, 60]) {
      const town = inMonth(STALK, 15);
      town.order(leave(units));
      const again = townOf(loadSim(dry, town.sim.serialize()), dry);
      expect(again.view.works.leaves(floor(again))?.units).toBe(units);
      expect(again.sim.hash()).toBe(town.sim.hash());
    }
  });

  it("refuses a number that cannot be, and one for a building that leaves nothing", () => {
    const town = inMonth(STALK, 15);
    expect(town.order(leave(-1), leave(1001), { kind: "setLeaves", x: YARD[0], y: YARD[1], units: 5 })).toEqual(["reject.policy.badLimit", "reject.policy.badLimit", "reject.recipe.none"]);
    expect(town.view.works.leaves(slotOf(town, YARD))).toBeNull();
  });

  it("the data refuse a good it does not take, and one that is no food", () => {
    expect(() => compile({ ...FLOOR, leaves: { good: "barley", units: 20 } })).toThrow(/leaves\.good/);
    expect(() => compile({ ...FLOOR, recipes: [{ cycleDays: 8, inputs: [{ good: "reeds", units: 2 }], output: { good: "baskets", units: 2 } }], leaves: { good: "reeds", units: 20 } })).toThrow(/leaves\.good/);
  });
});
