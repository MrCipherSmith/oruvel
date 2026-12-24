// Food hands (rule in sim-core systems/city/labour.ts; the owner's decision "milder fire and
// grain from the Council"): food that lies in a store reaches the houses although fields,
// the watch and an older granary come before a stall in the sector order.
//
// The towns are the short-handed street of harvest-hands.test.ts: house lots held at the
// first tier (two lots: 10 residents, 3 workers; one lot: 5 and 1), a well, a
// 4 x 4 plot (4 hands while sown), a watch post (3), a granary (6) and a food stall (2).
// The grain in the granary is the Council's: it arrives on the second day, long before any
// harvest, so nothing here depends on the harvest hands.
import { describe, expect, it } from "vitest";
import { createSim } from "../../packages/sim-core/src/index";
import type { MissionDef } from "../../packages/content/src/index";
import { placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import { TICKS_PER_DAY, buildingKind, content, goodIndex, monthStart, strictMission, tierIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const SHELTER = tierIndex("reed_shelter");
const STALL = buildingKind("food_stall");
const LOAD = content.walkers.kinds[STALL.vendor?.buyerWalker ?? -1]?.carry ?? 0;
const ROOM = STALL.vendor?.stockRoom ?? 0;
const crew = (id: string): number => Math.max(1, Math.ceil((buildingKind(id).workers * content.labour.minEfficiencyPercent) / 100));

interface Parts { readonly lots?: 1 | 2; readonly stall?: boolean; readonly grain?: number; readonly stallRoad?: boolean }

function town({ lots = 2, stall = true, grain = 20, stallRoad = true }: Parts = {}): Town {
  const mission = { ...strictMission(3000, "fair", SHELTER), councilGrain: grain } as MissionDef;
  const made = townOf(createSim(content, valley(20, 6, 14), mission, 5));
  const refused = made.order(
    placeRoad("road_dirt", [0, 7], [19, 7]), placeLots("house_lot", 10, 5, lots === 2 ? 13 : 11, 6), placeBuilding("well", 12, 4),
    placeBuilding("watch_post", 4, 6), placePlot("flood_plot", 21, 5, 24, 8), placeBuilding("granary", 16, 8),
    ...(stall ? [placeBuilding("food_stall", 7, stallRoad ? 8 : 11)] : []),
  );
  if (refused.length > 0) throw new Error(refused.join());
  return made;
}

/** Staff of plot, watch post, granary and stall (the stall -1 when there is none). */
function staff(made: Town): number[] {
  const view = made.view;
  const stall = view.buildings.kind.findIndex((kind, slot) => view.buildings.alive[slot] === 1 && content.buildings[kind]?.id === "food_stall");
  return [slotAt(view, 21, 5), slotAt(view, 4, 6), slotAt(view, 16, 8)].map((slot) => view.buildings.workers(slot)).concat(stall < 0 ? -1 : view.buildings.workers(stall));
}

const stocks = (made: Town): number[] => {
  const view = made.view;
  const stall = view.buildings.kind.findIndex((kind, slot) => view.buildings.alive[slot] === 1 && content.buildings[kind]?.id === "food_stall");
  return [view.buildings.stock(slotAt(view, 16, 8), BARLEY), stall < 0 ? -1 : view.buildings.stock(stall, BARLEY)];
};

/** Runs day by day to `untilTick` and returns each different (workforce, staff, stocks) that was seen at a day's start. */
function watch(made: Town, untilTick: number): { day: number; workforce: number; staff: number[]; stocks: number[] }[] {
  const seen: { day: number; workforce: number; staff: number[]; stocks: number[] }[] = [];
  while (made.view.tick < untilTick) {
    made.run((Math.trunc(made.view.tick / TICKS_PER_DAY) + 1) * TICKS_PER_DAY + 1);
    const now = { day: Math.trunc(made.view.tick / TICKS_PER_DAY), workforce: made.view.city().workforce, staff: staff(made), stocks: stocks(made) };
    const last = seen.at(-1);
    if (last === undefined || last.workforce !== now.workforce || last.staff.join() !== now.staff.join() || last.stocks.join() !== now.stocks.join()) seen.push(now);
  }
  return seen;
}

describe("food hands: data", () => {
  it("has no number of its own: the smallest crews, the buyer's load and the stall's room come from the buildings and walkers", () => {
    expect([crew("granary"), crew("food_stall"), LOAD, ROOM]).toEqual([2, 1, 20, 40]);
  });
});

describe("food hands: grain in the granary reaches the houses of a town short of hands", () => {
  const made = town();
  const seen = watch(made, monthStart("mudfoot") + 60 * TICKS_PER_DAY);
  const fed = made.eventsOf("residentsChanged").length;

  it("three workers for fifteen jobs: by the sector order alone the plot and the watch would take them all", () => {
    expect(fed).toBeGreaterThan(0);
    expect(made.view.city()).toMatchObject({ population: 10, workforce: 3 });
    // Before the grain has come (it comes on the second day) nobody is kept for food.
    expect(seen.filter((s) => s.stocks[0] === 0 && s.stocks[1] === 0).every((s) => s.staff[2] === 0 && s.staff[3] === 0)).toBe(true);
  });

  it("while the granary holds the grain and the stall has room for a load, the stall and the granary get their smallest crews together", () => {
    // The last such day: on the first, the third worker had only just moved in and was not yet counted.
    const fetching = seen.filter((s) => s.workforce === 3 && s.stocks[0] === 20).at(-1);
    expect(fetching?.staff).toEqual([0, 0, crew("granary"), crew("food_stall")]);
  });

  it("the buyer fetches a load, and from then on the granary has no hands for food: it is empty; the stall keeps one, the rest go by the order", () => {
    const after = seen.find((s) => s.stocks[0] === 0 && (s.stocks[1] ?? 0) > 0 && s.workforce === 3);
    expect(after).toBeDefined();
    expect(after?.staff[2]).toBe(0);
    expect(after?.staff[3]).toBe(crew("food_stall"));
    expect((after?.staff[0] ?? 0) + (after?.staff[1] ?? 0)).toBe(2);
  });

  it("the vendor then feeds the houses: larders hold barley and every resident counts as fed", () => {
    const city = made.view.city();
    expect(city.fedResidents).toBe(city.population);
    expect(made.eventsOf("councilGrain").length).toBe(1);
  });
});

describe("food hands: what the rule does not do", () => {
  it("with too few hands for stall and granary together, neither gets any and the workers go by the order", () => {
    const made = town({ lots: 1 });
    const seen = watch(made, monthStart("mudfoot") + 40 * TICKS_PER_DAY);
    expect(made.view.city().workforce).toBe(1);
    expect(seen.filter((s) => s.workforce === 1).every((s) => s.staff[2] === 0 && s.staff[3] === 0 && s.stocks[0] === 20)).toBe(true);
    expect(seen.some((s) => s.workforce === 1 && (s.staff[0] ?? 0) + (s.staff[1] ?? 0) === 1)).toBe(true);
  });

  it("without a stall the granary gets no hands for its grain", () => {
    const made = town({ stall: false });
    const seen = watch(made, monthStart("mudfoot") + 40 * TICKS_PER_DAY);
    expect(seen.every((s) => s.staff[2] === 0)).toBe(true);
    expect(stocks(made)).toEqual([20, -1]);
  });

  it("a stall without road access counts for nothing", () => {
    const made = town({ stallRoad: false });
    const seen = watch(made, monthStart("mudfoot") + 40 * TICKS_PER_DAY);
    expect(seen.every((s) => s.staff[2] === 0 && s.staff[3] === 0)).toBe(true);
    expect(stocks(made)).toEqual([20, 0]);
  });

  it("when the stall has no room for another load the granary gives its hands back although it still holds grain", () => {
    // More grain than the stall takes: after two loads the stall is full.
    const made = town({ grain: 3 * LOAD });
    const seen = watch(made, monthStart("mudfoot") + 40 * TICKS_PER_DAY);
    const full = seen.filter((s) => s.workforce === 3 && (s.stocks[1] ?? 0) > ROOM - LOAD && (s.stocks[0] ?? 0) > 0);
    expect(full.length).toBeGreaterThan(0);
    expect(full.every((s) => s.staff[2] === 0 && s.staff[3] === crew("food_stall"))).toBe(true);
  });

  it("is the same on every run", () => {
    const a = town();
    const b = town();
    a.run(30 * TICKS_PER_DAY);
    b.run(30 * TICKS_PER_DAY);
    expect(a.sim.hash()).toBe(b.sim.hash());
  });
});
