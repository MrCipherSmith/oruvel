// M1-18, labour pool v1 (PRD 7.4: FR-LABR-01, 02, 03 with the default sector order, 04, and
// the seasonal hands of FR-FARM-03). The player's own sector order, switching buildings
// off and wages arrive with the Hands page; nothing here depends on them.
//
// The PRD's criterion "with a workforce of 50 and demand of 80 sectors are staffed in
// priority order and the totals equal the sum of building staffing" is played at the scale
// of the small town: a workforce of 7 to 18 against 26 to 30 jobs.
import { describe, expect, it } from "vitest";
import { PLOT_CUT, PLOT_IDLE, PLOT_SOWN, RUIN_RUBBLE, createSim } from "../../packages/sim-core/src/index";
import type { SimView } from "../../packages/sim-core/src/index";
import { placeBuilding, placeLots, placeRoad, slotAt } from "./dsl";
import {
  MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TOWN, content, foundTown, monthStart, slotsOf, strictMission, tierIndex, townOf, townSlot, valley,
} from "./town";

const labour = content.labour;
const SHELTER = tierIndex("reed_shelter");

/** Slots of every building that is not a house, in slot order. */
function workplaces(view: SimView): number[] {
  const slots: number[] = [];
  for (let slot = 0; slot < view.buildings.slots; slot++) {
    if (view.buildings.alive[slot] === 1 && content.buildings[view.buildings.kind[slot] ?? -1]?.role !== "house") slots.push(slot);
  }
  return slots;
}

/** True when any tile of a building lies under water. */
function underWater(view: SimView, slot: number): boolean {
  const b = view.buildings;
  for (let y = b.y[slot] ?? 0; y < (b.y[slot] ?? 0) + (b.h[slot] ?? 0); y++) {
    for (let x = b.x[slot] ?? 0; x < (b.x[slot] ?? 0) + (b.w[slot] ?? 0); x++) if ((view.grid.layers.flood[y * view.grid.width + x] ?? 0) !== 0) return true;
  }
  return false;
}

/**
 * True when a crop waits (the harvest hands of systems/city/labour.ts): a plot with road
 * access and no water on it holds goods, has a carter out, or is sown in its harvest month.
 */
function cropWaits(view: SimView): boolean {
  const b = view.buildings;
  const month = Math.floor(view.tick / TICKS_PER_MONTH) % MONTHS.length;
  return workplaces(view).some((slot) => {
    const plot = content.buildings[b.kind[slot] ?? -1]?.plot ?? null;
    if (plot === null || !b.hasRoadAccess(slot) || underWater(view, slot)) return false;
    return b.stockTotal(slot) > 0 || (b.walkersOut[slot] ?? 0) > 0 || (b.state[slot] === PLOT_SOWN && month === plot.harvestMonth);
  });
}

const smallestCrew = (view: SimView, slot: number): number => Math.max(1, Math.ceil((view.buildings.workersNeeded(slot) * labour.minEfficiencyPercent) / 100));

/** What the food hands rule looks at, as the town stands: per stall, whether it holds goods, and the store it would buy from. */
interface FoodPlan { readonly stall: number; readonly holds: boolean; readonly store: number | undefined }

function foodPlan(view: SimView): FoodPlan[] {
  const b = view.buildings;
  const kind = (slot: number) => content.buildings[b.kind[slot] ?? -1];
  const places = workplaces(view).filter((slot) => b.hasRoadAccess(slot) && b.ruin[slot] !== RUIN_RUBBLE);
  return places.filter((slot) => kind(slot)?.vendor != null).map((stall) => {
    const vendor = kind(stall)?.vendor;
    const carry = content.walkers.kinds[vendor?.buyerWalker ?? -1]?.carry ?? 0;
    const room = vendor != null && carry > 0 && vendor.stockRoom - b.stockTotal(stall) >= carry;
    const stores = places
      .filter((slot) => kind(slot)?.storage != null && content.goods.some((good, g) => vendor?.sells.includes(good.category) === true && b.stock(slot, g) > 0))
      .sort((p, q) => (b.builtDay[p] ?? 0) - (b.builtDay[q] ?? 0) || p - q);
    return { stall, holds: b.stockTotal(stall) > 0, store: room ? stores[0] : undefined };
  });
}

/**
 * The food hands rule (systems/city/labour.ts) written out a second time: `staff` holds
 * what the harvest hands gave; returns what is left of the pool.
 *   1. a stall that holds goods of its own gets its smallest crew;
 *   2. a stall with room for a buyer's load and the oldest store holding what it sells get
 *      their smallest crews together, or neither does.
 */
function foodHands(view: SimView, plan: readonly FoodPlan[], staff: Map<number, number>, workforce: number): number {
  const lacks = (slot: number): number => ((staff.get(slot) ?? 0) > 0 ? 0 : smallestCrew(view, slot));
  let pool = workforce;
  for (const { stall, holds } of plan) {
    if (!holds || lacks(stall) === 0 || lacks(stall) > pool) continue;
    pool -= lacks(stall);
    staff.set(stall, smallestCrew(view, stall));
  }
  for (const { stall, store } of plan) {
    if (store === undefined) continue;
    const both = lacks(stall) + lacks(store);
    if (both > pool) continue;
    pool -= both;
    staff.set(stall, smallestCrew(view, stall));
    staff.set(store, smallestCrew(view, store));
  }
  return pool;
}

/**
 * The rule of FR-LABR-03 written out a second time: sector by sector in the data's order,
 * the older building first (the day it was placed, then its slot), each filled whole. And
 * before that, while a crop waits (`cropWaited`, as the town stood before the sharing):
 * every store with room gets the smallest crew at which it works, if the pool still has it;
 * and then the food hands (`foodHands` above, with the town as it stood before the sharing).
 */
function expectedStaff(view: SimView, workforce: number, cropWaited: boolean, food: readonly FoodPlan[]): Map<number, number> {
  const asking = workplaces(view).filter((slot) => view.buildings.workersNeeded(slot) > 0 && view.buildings.hasRoadAccess(slot));
  asking.sort((p, q) => {
    const sector = (slot: number): number => content.buildings[view.buildings.kind[slot] ?? -1]?.sector ?? 0;
    return sector(p) - sector(q) || (view.buildings.builtDay[p] ?? 0) - (view.buildings.builtDay[q] ?? 0) || p - q;
  });
  const staff = new Map<number, number>();
  let pool = workforce;
  if (cropWaited) {
    for (const slot of asking) {
      const storage = content.buildings[view.buildings.kind[slot] ?? -1]?.storage ?? null;
      if (storage === null || view.buildings.stockTotal(slot) >= storage.capacity) continue;
      const crew = Math.max(1, Math.ceil((view.buildings.workersNeeded(slot) * labour.minEfficiencyPercent) / 100));
      if (crew > pool) continue;
      staff.set(slot, crew);
      pool -= crew;
    }
  }
  pool = foodHands(view, food, staff, pool);
  for (const slot of asking) {
    const had = staff.get(slot) ?? 0;
    const given = Math.min(pool, view.buildings.workersNeeded(slot) - had);
    staff.set(slot, had + given);
    pool -= given;
  }
  return staff;
}

describe("labour: data", () => {
  it("reads its numbers from data", () => {
    expect(labour.minEfficiencyPercent).toBe(25);
    expect(labour.sectors.slice(0, 3).map((sector) => sector.id)).toEqual(["water_food", "safety_health", "storage_trade"]);
    const needs = (id: string): [number, string | undefined] => {
      const kind = content.buildings.find((b) => b.id === id);
      return [kind?.workers ?? -1, labour.sectors[kind?.sector ?? -1]?.id];
    };
    expect([needs("watch_post"), needs("granary"), needs("food_stall")]).toEqual([[3, "safety_health"], [6, "storage_trade"], [2, "storage_trade"]]);
    expect(content.housing.tiers[SHELTER]?.workforcePercent).toBe(30);
  });
});

describe("a town with more jobs than workers (PRD 7.4)", () => {
  // The small town, its housing held at the first tier, plus a second watch post and two
  // more granaries, placed on later days: 26 jobs, 30 while the plot is sown.
  const town = foundTown(strictMission(3000, "fair", SHELTER));
  const view = town.view;
  town.run(2 * TICKS_PER_DAY);
  expect(town.order(placeBuilding("watch_post", 5, 6), placeBuilding("granary", 18, 8))).toEqual([]);
  town.run(4 * TICKS_PER_DAY);
  expect(town.order(placeBuilding("granary", 4, 8), placeBuilding("granary", 2, 1))).toEqual([]);
  const plot = townSlot(town, TOWN.plot);
  const postA = townSlot(town, TOWN.post);
  const postB = slotAt(view, 5, 6);
  const granaryA = townSlot(town, TOWN.granary);
  const granaryB = slotAt(view, 18, 8);
  const granaryC = slotAt(view, 4, 8);
  const offRoad = slotAt(view, 2, 1);
  const stall = townSlot(town, TOWN.stall);
  const staffNow = (): number[] => [plot, postA, postB, granaryA, stall, granaryB, granaryC].map((slot) => view.buildings.workers(slot));

  /** Days on which the daily sharing was compared with the rule written out above. */
  let compared = 0;
  let totalsHold = true;
  let ruleHolds = true;
  const seen: { tick: number; workforce: number; staff: number[] }[] = [];
  function play(untilTick: number): void {
    while (view.tick < untilTick) {
      const tick = view.tick;
      const before = view.city().workforce;
      const cropWaited = cropWaits(view);
      const food = foodPlan(view);
      town.run(tick + 1);
      const city = view.city();
      const places = workplaces(view);
      const staffed = places.reduce((sum, slot) => sum + view.buildings.workers(slot), 0);
      const jobs = places.reduce((sum, slot) => sum + (view.buildings.hasRoadAccess(slot) ? view.buildings.workersNeeded(slot) : 0), 0);
      if (city.employed !== staffed || city.jobs !== jobs || staffed > city.workforce) totalsHold = false;
      // The pool is shared out on the first tick of a day. A family that moves in on that
      // very tick is counted from the next day, so such days are left out.
      if (tick % TICKS_PER_DAY !== 0 || city.workforce !== before) continue;
      compared++;
      const expected = expectedStaff(view, before, cropWaited, food);
      for (const slot of places) if (view.buildings.workers(slot) !== (expected.get(slot) ?? 0)) ruleHolds = false;
      if (seen.at(-1)?.workforce !== before || seen.at(-1)?.staff.join() !== staffNow().join()) seen.push({ tick, workforce: before, staff: staffNow() });
    }
  }
  play(monthStart("dust") + TICKS_PER_MONTH);

  it("FR-LABR-01: the workforce is the residents' share by tier, one pool for the city", () => {
    const lots = slotsOf(view, "house_lot");
    const residents = lots.reduce((sum, slot) => sum + (view.buildings.residents[slot] ?? 0), 0);
    expect(residents).toBe(60);
    expect(view.city()).toMatchObject({ population: 60, workforce: Math.floor((60 * 30) / 100) });
  });

  it("PRD 7.4: with more demand than workforce, sectors are staffed in the data's order and the older building first, every day of the year", () => {
    expect(compared).toBeGreaterThan(200);
    expect(ruleHolds).toBe(true);
  });

  it("PRD 7.4: the city's totals equal the sum of building staffing on every tick", () => {
    expect(totalsHold).toBe(true);
    expect(view.city().employed).toBeLessThanOrEqual(view.city().workforce);
  });

  it("shows the order in plain numbers: plot, the two watch posts by age, then the stores by age", () => {
    const at = (workforce: number, sown: boolean): number[] | undefined =>
      seen.find((s) => s.workforce === workforce && (s.staff[0] ?? 0) > 0 === sown && s.tick > 6 * TICKS_PER_DAY)?.staff;
    //                     plot  postA postB granA stall granB granC
    expect(at(7, false)).toEqual([0, 3, 3, 1, 0, 0, 0]); // before the sowing: safety first, the old granary gets the last hand
    expect(at(7, true)).toEqual([4, 3, 0, 0, 0, 0, 0]); // the sown plot comes first: the younger post loses its wardens
    expect(at(16, true)).toEqual([4, 3, 3, 6, 0, 0, 0]);
    expect(at(18, false)).toEqual([0, 3, 3, 6, 2, 4, 0]); // the stall was placed on day 0, the other granaries later
  });

  it("FR-LABR-04: efficiency is staffed / needed; below labour.minEfficiency the building is idle and says so; with nobody it says 'no workers'", () => {
    expect(view.city().workforce).toBe(18);
    expect(staffNow()).toEqual([0, 3, 3, 6, 2, 4, 0]);
    expect([granaryA, granaryB, granaryC].map((slot) => view.buildings.efficiency(slot))).toEqual([100, 66, 0]);
    expect([granaryA, granaryB, granaryC].map((slot) => view.buildings.report(slot))).toEqual([null, null, "report.noWorkers"]);
    // One hand of six is 16 %: under the threshold of 25 %.
    const lone = seen.find((s) => s.staff[3] === 1);
    expect(lone).toBeDefined();
    const replay = foundTown(strictMission(3000, "fair", SHELTER));
    replay.run(2 * TICKS_PER_DAY);
    replay.order(placeBuilding("watch_post", 5, 6), placeBuilding("granary", 18, 8));
    replay.run((lone?.tick ?? 0) + 1);
    expect(replay.view.buildings.workers(granaryA)).toBe(1);
    expect(replay.view.buildings.efficiency(granaryA)).toBe(16);
    expect(replay.view.buildings.report(granaryA)).toBe("report.idle");
  });

  it("FR-LABR-02: a building without road access gets no workers and is not counted among the jobs", () => {
    expect(view.buildings.hasRoadAccess(offRoad)).toBe(false);
    expect(view.buildings.workersNeeded(offRoad)).toBe(6);
    expect(view.buildings.workers(offRoad)).toBe(0);
    expect(view.buildings.efficiency(offRoad)).toBe(0);
    expect(view.buildings.report(offRoad)).toBe("report.noRoad");
    expect(view.city().jobs).toBe(3 + 3 + 6 + 2 + 6 + 6);
    // A road beside it and it joins the queue at the next daily sharing: last, as the youngest granary but one.
    expect(town.order(placeRoad("road_dirt", [0, 2], [0, 6]), placeRoad("road_dirt", [0, 2], [1, 2]))).toEqual([]);
    expect(view.buildings.hasRoadAccess(offRoad)).toBe(true);
    expect(view.city().jobs).toBe(3 + 3 + 6 + 2 + 6 + 6 + 6);
    town.run(view.tick + TICKS_PER_DAY);
    expect(view.buildings.workers(offRoad)).toBe(0);
    expect(view.buildings.report(offRoad)).toBe("report.noWorkers");
  });

  it("FR-FARM-03: field hands hold their job from the sowing until the harvest is carted, and are free for the rest of the year", () => {
    const changes = town.eventsOf("plotChanged");
    expect(changes.map((e) => e.state)).toEqual([PLOT_SOWN, PLOT_CUT, PLOT_IDLE]);
    const [sown, cut, carted] = changes.map((e) => e.tick) as [number, number, number];
    expect(Math.floor(sown / TICKS_PER_MONTH)).toBe(3); // Mudfoot
    expect(Math.floor(cut / TICKS_PER_MONTH)).toBe(7); // Sickle
    expect(Math.floor(carted / TICKS_PER_MONTH)).toBe(7); // the granary is near enough to clear it within the month
    const withHands = seen.filter((s) => (s.staff[0] ?? 0) > 0);
    // They are on the plot from the daily sharing after the sowing...
    expect(withHands[0]?.tick).toBe((Math.floor(sown / TICKS_PER_DAY) + 1) * TICKS_PER_DAY);
    expect(withHands.every((s) => s.staff[0] === 4 && s.tick > sown && s.tick <= carted)).toBe(true);
    // ...and from the one after the last cart comes home the same people staff the stores.
    const after = seen.find((s) => s.tick > carted);
    expect(after?.tick).toBe((Math.floor(carted / TICKS_PER_DAY) + 1) * TICKS_PER_DAY);
    expect(after?.staff[0]).toBe(0);
    expect(view.buildings.workersNeeded(plot)).toBe(0);
    expect(view.buildings.state[plot]).toBe(PLOT_IDLE);
  });
});

describe("efficiency and patrol frequency (FR-LABR-04)", () => {
  it("a watch post with a third of its wardens sends its walker a third as often", () => {
    // Three lots hold 15 residents, 4 workers: the older post has its 3, the younger 1 of 3.
    const town = townOf(createSim(content, valley(20, 6, 14), strictMission(1500, "fair", SHELTER), 3));
    expect(town.order(
      placeRoad("road_dirt", [0, 7], [19, 7]), placeLots("house_lot", 10, 5, 15, 6), placeBuilding("well", 12, 8),
      placeBuilding("watch_post", 4, 6), placeBuilding("watch_post", 7, 6),
    )).toEqual([]);
    const older = slotAt(town.view, 4, 6);
    const younger = slotAt(town.view, 7, 6);
    town.run(9 * TICKS_PER_MONTH);
    expect(town.view.city()).toMatchObject({ population: 15, workforce: 4, jobs: 6, employed: 4 });
    expect([town.view.buildings.workers(older), town.view.buildings.workers(younger)]).toEqual([3, 1]);
    expect([town.view.buildings.efficiency(older), town.view.buildings.efficiency(younger)]).toEqual([100, 33]);
    expect([town.view.buildings.report(older), town.view.buildings.report(younger)]).toEqual([null, null]);
    const interval = content.buildings[town.view.buildings.kind[older] ?? -1]?.patrol?.intervalDays ?? 0;
    expect(interval).toBe(16);
    const wardens = town.eventsOf("walkerSpawned").filter((e) => content.walkers.kinds[e.walker]?.id === "warden" && e.tick > 3 * TICKS_PER_MONTH);
    const gaps = (x: number): number[] => {
      const ticks = wardens.filter((e) => e.x === x).map((e) => e.tick);
      return ticks.slice(1).map((tick, i) => (tick - (ticks[i] ?? 0)) / TICKS_PER_DAY);
    };
    // Each post's walker starts on the road tile beside it.
    const olderGaps = gaps(4);
    const youngerGaps = gaps(7);
    expect(olderGaps.length).toBeGreaterThanOrEqual(6);
    expect(youngerGaps.length).toBeGreaterThanOrEqual(2);
    expect(new Set(olderGaps)).toEqual(new Set([interval]));
    expect(new Set(youngerGaps)).toEqual(new Set([interval * 3]));
  });
});
