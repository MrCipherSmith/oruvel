// What a town does before and in a lean year: a reserve of food the stalls may not touch (D_granary_reserve) and silt on the
// fields the flood missed (D_silt_on_the_fields). No shipped mission has them, so both are laid over mission 3's documents here.
import { describe, expect, it } from "vitest";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb } from "../../packages/content/src/index";
import { rawMission3Content } from "../../packages/content/src/mission3";
import { loadSim } from "../../packages/sim-core/src/index";
import type { Command, SimEvent } from "../../packages/sim-core/src/index";
import { placeBuilding, placePlot } from "./dsl";
import { AT, LAND, STREET, changed, give, good3, peopledTown, plain3, run, slotOf, worksTown } from "./works-town";
import { TICKS_PER_DAY, TICKS_PER_YEAR, floodAlways, monthStart, townOf } from "./town";
import type { Town } from "./town";

type Json = Record<string, unknown>;
const SPREAD = { good: "silt", unitsPerTile: 1, fertility: 120, months: ["mudfoot", "sprout"] };
const withRules = compileContent({
  ...rawMission3Content,
  buildingRules: rawMission3Content.buildingRules.map((file) => {
    const rules = file as { kinds: Json[] };
    return { ...rules, kinds: rules.kinds.map((kind) => (
      kind["id"] === "granary" ? { ...kind, storage: { ...(kind["storage"] as Json), reserve: { askAtPercent: 10 } } }
        : kind["id"] === "flood_plot" ? { ...kind, plot: { ...(kind["plot"] as Json), spread: SPREAD } } : kind)) };
  }),
});
/** As `plain3`: nobody falls ill, nothing falls down, no script. */
const lean: ContentDb = { ...withRules, townRisk: plain3.townRisk, missions: withRules.missions.map((mission) => ({ ...mission, lowYear: null })) };

const GRANARY = [20, 9] as const;
const STALL = [16, 9] as const;
const reserve = (units: number): Command => ({ kind: "setReserve", x: GRANARY[0], y: GRANARY[1], units });
const open = (yes = true): Command => ({ kind: "openReserves", open: yes });
const held = (town: Town, at: readonly [number, number]): number => town.view.buildings.stock(slotOf(town, at), good3("barley"));
const store = (units: number, more: readonly Command[] = []): Town =>
  give(worksTown([placeBuilding("granary", ...GRANARY), placeBuilding("food_stall", ...STALL), ...more], {}, lean), GRANARY, "barley", units, lean);

describe("a reserve in the granary (D_granary_reserve)", () => {
  it("lets a buyer take only what lies above it", () => {
    const town = store(210);
    expect(town.order(reserve(200))).toEqual([]);
    run(town, 20);
    expect([held(town, GRANARY), held(town, STALL)]).toEqual([200, 10]);
    expect(town.view.works.reserve(slotOf(town, GRANARY))).toEqual({ units: 200, most: 600, food: 200, held: 200 });
  });

  it("a stall that finds only held food says so and never that the stores are empty; opened, it is served", () => {
    const town = store(150);
    town.order(reserve(200));
    run(town, 5);
    const stall = slotOf(town, STALL);
    expect(town.view.buildings.report(stall)).toBe("report.store.held");
    expect(held(town, STALL)).toBe(0);
    expect(town.view.works.reserves()).toEqual({ open: false, units: 200, filled: 150 });
    expect(town.order(open())).toEqual([]);
    expect(town.view.buildings.report(stall)).toBeNull();
    run(town, 5);
    expect(held(town, STALL)).toBeGreaterThan(0);
    expect(town.view.works.reserves()?.open).toBe(true);
    // Closed again by hand: what is left stays.
    town.order(open(false));
    run(town, 5);
    const left = held(town, GRANARY);
    run(town, 20);
    expect(held(town, GRANARY)).toBe(left);
  });

  it("without a reserve, and in a town whose stores keep none, nothing is held back", () => {
    const town = store(30);
    run(town, 20);
    expect(held(town, GRANARY)).toBeLessThan(30);
    const other = worksTown([placeBuilding("granary", ...GRANARY)]);
    expect(other.view.works.reserves()).toBeNull();
    expect(other.view.works.reserve(slotOf(other, GRANARY))).toBeNull();
    expect(other.order(reserve(10), open())).toEqual(["reject.policy.noStore", "reject.town.noRules"]);
  });

  it("refuses more than the room of the store, and a building that is no store", () => {
    const town = store(0);
    expect(town.order(reserve(601), reserve(-1), { kind: "setReserve", x: STALL[0], y: STALL[1], units: 5 })).toEqual(["reject.policy.badLimit", "reject.policy.badLimit", "reject.policy.noStore"]);
  });

  it("opened reserves close by themselves when a harvest has filled them, and not before", () => {
    const field = placePlot("flood_plot", LAND + 1, STREET + 1, LAND + 6, STREET + 6);
    const town = store(150, [field]);
    town.order(reserve(100), open());
    run(town, 30);
    // Full, but nothing was cut since the order.
    expect(town.view.works.reserves()).toMatchObject({ open: true, filled: 100 });
    town.run(2 * TICKS_PER_YEAR - TICKS_PER_DAY);
    expect(town.view.works.reserves()).toMatchObject({ open: false, filled: 100 });
    expect(town.eventsOf("reservesClosed")).toMatchObject([{ units: 100 }]);
  });

  it("the Herald asks once a year while homes run short and food is held", () => {
    const town = give(peopledTown(200, [placeBuilding("granary", 26, 9)], {}, { ...lean, townRisk: null }), [26, 9], "barley", 100, lean);
    town.order({ kind: "setReserve", x: 26, y: 9, units: 100 });
    run(town, 40);
    const asked = town.eventsOf("reserveAsked") as Extract<SimEvent, { kind: "reserveAsked" }>[];
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ units: 100 });
    expect(asked[0]?.short).toBeGreaterThan(20);
  });

  it("is saved, and the loaded town goes on the same way", () => {
    const town = store(210);
    town.order(reserve(200), open());
    run(town, 3);
    const twin = townOf(loadSim(lean, town.sim.serialize()), lean);
    run(town, 40);
    run(twin, 40);
    expect(twin.sim.hash()).toBe(town.sim.hash());
  });
});

describe("silt on the fields (D_silt_on_the_fields)", () => {
  const FIELD = [LAND + 1, STREET + 1] as const;
  const field = placePlot("flood_plot", ...FIELD, FIELD[0] + 3, FIELD[1] + 3);
  const first = (fields: boolean): Command => ({ kind: "setSiltFirst", fields });
  const own = (spread: boolean): Command => ({ kind: "setPlotSilt", x: FIELD[0], y: FIELD[1], spread });
  const YARD = placeBuilding("goods_yard", ...AT.goodsYard);
  /** A field on ground the river never reaches this year, at fertility 60, and so many units of silt in the goods yard. */
  const dry = (units: number, more: readonly Command[] = [], startMonth = 3): Town => {
    const town = worksTown([field, YARD, ...more], { startMonth, ...floodAlways("meagre") }, lean);
    const poor = changed(town, ({ grid }) => {
      const { width, layers } = grid;
      for (let y = FIELD[1]; y < FIELD[1] + 4; y++) for (let x = FIELD[0]; x < FIELD[0] + 4; x++) { layers.fertility[y * width + x] = 60; layers.height[y * width + x] = 9; }
    }, lean);
    return give(poor, AT.goodsYard, "silt", units, lean);
  };
  const tiles = (town: Town): number[] => {
    const { width, layers } = town.view.grid;
    return Array.from({ length: 16 }, (_, i) => layers.fertility[(FIELD[1] + (i >> 2)) * width + FIELD[0] + (i & 3)] as number);
  };
  const answer = (town: Town) => town.view.works.spread(slotOf(town, FIELD));

  it("a dry field told to have it takes one unit a tile, and each tile gains the fertility of the data", () => {
    const town = dry(40);
    expect(answer(town)).toMatchObject({ on: false, tiles: 16, dry: 16, done: 0, needs: 16, season: "now" });
    expect(town.order(own(true))).toEqual([]);
    run(town, 30);
    expect(tiles(town)).toEqual(new Array(16).fill(180));
    expect(answer(town)).toMatchObject({ on: true, ownWord: true, done: 16, spread: 16, coming: 0 });
    expect(town.view.buildings.stock(slotOf(town, AT.goodsYard), good3("silt"))).toBe(24);
  });

  it("too little of it goes to the first tiles, in their order", () => {
    const town = dry(5);
    town.order(own(true));
    run(town, 30);
    expect(tiles(town)).toEqual([180, 180, 180, 180, 180, ...new Array<number>(11).fill(60)]);
  });

  it("without the town's word or its own a field gets none; the town's word reaches every field but the one told no", () => {
    const none = dry(20);
    run(none, 20);
    expect(answer(none)).toMatchObject({ on: false, spread: 0 });
    const all = dry(20);
    all.order(first(true));
    expect([all.view.works.fieldsFirst, answer(all)?.on, answer(all)?.ownWord]).toEqual([true, true, false]);
    all.order(own(false));
    run(all, 20);
    expect(answer(all)).toMatchObject({ on: false, ownWord: true, spread: 0 });
    // Told what the town says anyway, it follows the town again.
    all.order(own(true));
    expect(answer(all)).toMatchObject({ on: true, ownWord: false });
  });

  it("comes only in its months", () => {
    const town = dry(20, [], 5);
    town.order(own(true));
    run(town, 20);
    expect(answer(town)).toMatchObject({ spread: 0, season: "over" });
  });

  it("with too little for both, the town's choice says who is served", () => {
    const brickyard = placeBuilding("brickyard", ...AT.brickyard);
    const served = (fields: boolean) => {
      const town = dry(12, [brickyard]);
      town.order(first(fields), own(true));
      run(town, 8);
      return answer(town)?.spread;
    };
    expect(served(true)).toBe(12);
    expect(served(false)).toBe(0);
  });

  it("is refused where no field is, and in a town whose fields take none", () => {
    expect(dry(0).order({ kind: "setPlotSilt", x: AT.goodsYard[0], y: AT.goodsYard[1], spread: true })).toEqual(["reject.crop.noPlot"]);
    const other = worksTown([field]);
    expect(other.view.works.fieldsFirst).toBeNull();
    expect(other.order(first(true), own(true))).toEqual(["reject.town.noRules", "reject.town.noRules"]);
  });

  it("is counted anew every year, and the fertility goes the way of the river's own", () => {
    const town = dry(20);
    town.order(own(true));
    town.run(monthStart("stalk"));
    expect(answer(town)?.done).toBe(16);
    town.run(TICKS_PER_YEAR + 2 * TICKS_PER_DAY);
    expect(answer(town)).toMatchObject({ done: 0, season: "before" });
    // Half spent by the harvest, and of that the share the flood data keep.
    expect(tiles(town).every((value) => value === Math.floor((90 * (lean.flood.fertilityCarryOverPercent)) / 100))).toBe(true);
  });
});
