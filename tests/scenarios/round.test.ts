// The read-only answers about a patrol building's round (`buildings.patrol`, `roundSteps`,
// `roundStepsTo`), which the watch post's panel, a house's fire warning and the Almanac read.
// They are no rules: each test sets an answer beside what the rules of the walkers and of
// fire then do, so that the words built on the answers stay true to the play.
import { describe, expect, it } from "vitest";
import { createSim } from "../../packages/sim-core/src/index";
import { openLand, placeBuilding, placeLots, placeRoad, slotAt, SANDBOX_MISSION } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_MONTH, buildingKind, content, strictMission, townOf, valley } from "./town";

const post = buildingKind("watch_post");
const BUDGET = post.patrol?.stepBudget ?? 0;
const INTERVAL = post.patrol?.intervalDays ?? 0;
const RADIUS = content.walkers.serviceRadius;
const WIDTH = BUDGET + 10;

/** A straight street along row 2 with the post at its west end, a lot the round reaches and a lot beyond it. */
function longStreet() {
  const town = townOf(createSim(content, openLand(WIDTH, 5), SANDBOX_MISSION, 5));
  // The near lot's nearest road tile within the service radius is `BUDGET - 4`; the far lot's is one step beyond the round.
  const near = BUDGET - 4 + RADIUS;
  const far = BUDGET + 1 + RADIUS;
  expect(town.order(
    placeRoad("road_dirt", [0, 2], [WIDTH - 1, 2]),
    placeBuilding("watch_post", 0, 1),
    placeLots("house_lot", near, 0, near + 1, 1),
    placeLots("house_lot", far, 0, far + 1, 1),
    // Water, so that both keep their people: an empty lot gathers no risk.
    placeBuilding("well", near + 2, 1), placeBuilding("well", far + 2, 1),
  )).toEqual([]);
  return { town, postSlot: slotAt(town.view, 0, 1), nearSlot: slotAt(town.view, near, 0), farSlot: slotAt(town.view, far, 0) };
}

describe("the round of a patrol building", () => {
  it("answers from the data: the walker, its steps and its days", () => {
    const { town, postSlot, nearSlot } = longStreet();
    const answer = town.view.buildings.patrol(postSlot);
    expect(answer).toMatchObject({ stepBudget: BUDGET, intervalDays: INTERVAL, intervalNow: INTERVAL, block: "none", accessTile: 2 * WIDTH });
    expect(content.walkers.kinds[answer?.walkerKind ?? -1]?.id).toBe("warden");
    // A kind that sends nobody has no round.
    expect(town.view.buildings.patrol(nearSlot)).toBeNull();
  });

  it("counts road steps from the building's road tile, and none off the road", () => {
    const { town, postSlot } = longStreet();
    const steps = Array.from(town.view.buildings.roundSteps(postSlot) as ArrayLike<number>);
    for (let x = 0; x < WIDTH; x++) expect(steps[2 * WIDTH + x]).toBe(x);
    expect(steps.filter((value) => value >= 0)).toHaveLength(WIDTH);
  });

  it("the watchman stands on every road tile within its steps and on none beyond, and only what lies within the radius of those is looked after", () => {
    const { town, postSlot, nearSlot, farSlot } = longStreet();
    const b = town.view.buildings;
    expect(b.roundStepsTo(postSlot, nearSlot)).toBe(BUDGET - 4);
    expect(b.roundStepsTo(postSlot, farSlot)).toBe(BUDGET + 1);
    const stood = new Set<number>();
    const months = 6;
    // The first month brings the families.
    town.run(TICKS_PER_MONTH);
    expect([b.residents[nearSlot], b.residents[farSlot]].every((people) => (people ?? 0) > 0)).toBe(true);
    for (let day = 1 + content.calendar.daysPerMonth; day <= (1 + months) * content.calendar.daysPerMonth; day++) {
      town.run(day * TICKS_PER_DAY);
      for (const trace of b.traces(postSlot)) for (const tile of trace) stood.add(tile);
    }
    const steps = Array.from(b.roundSteps(postSlot) as ArrayLike<number>);
    const farthest = Math.max(...[...stood].map((tile) => steps[tile] ?? -1));
    expect(farthest).toBe(BUDGET);
    for (let x = 0; x <= BUDGET; x++) expect(stood.has(2 * WIDTH + x)).toBe(true);
    // The lot within reach was looked after at each round; the lot one step beyond gathered every month's risk.
    const rate = buildingKind("house_lot").fireRisePerMonth;
    expect(b.fireRisk[farSlot]).toBe(months * rate);
    expect(b.fireRisk[nearSlot] ?? 0).toBeLessThan(rate * 2);
  });

  it("a house on a street that does not join the post's road is out of every round", () => {
    const town = townOf(createSim(content, openLand(20, 9), SANDBOX_MISSION, 5));
    expect(town.order(
      placeRoad("road_dirt", [0, 2], [9, 2]),
      placeBuilding("watch_post", 0, 1),
      placeRoad("road_dirt", [0, 7], [9, 7]),
      placeLots("house_lot", 4, 5, 5, 6),
      placeBuilding("watch_post", 15, 4),
      placeBuilding("well", 6, 6),
    )).toEqual([]);
    const b = town.view.buildings;
    expect(b.roundStepsTo(slotAt(town.view, 0, 1), slotAt(town.view, 4, 5))).toBe(-1);
    // A post without a road: nobody leaves it, and it says why.
    const lone = slotAt(town.view, 15, 4);
    expect(b.patrol(lone)).toMatchObject({ block: "road", intervalNow: 0, accessTile: -1 });
    expect(b.roundStepsTo(lone, slotAt(town.view, 4, 5))).toBe(-1);
    town.run(2 * TICKS_PER_MONTH);
    expect(b.fireRisk[slotAt(town.view, 4, 5)]).toBeGreaterThan(0);
  });

  it("with a part of its hands the post says the longer wait the rule then sets", () => {
    // One lot: a family of the first tier gives one worker, a third of the post's crew.
    const town = townOf(createSim(content, valley(20, 6, 10), strictMission(1500), 11));
    expect(town.order(placeRoad("road_dirt", [0, 5], [19, 5]), placeLots("house_lot", 14, 3, 15, 4), placeBuilding("well", 14, 2), placeBuilding("watch_post", 4, 4))).toEqual([]);
    const b = town.view.buildings;
    const slot = slotAt(town.view, 4, 4);
    expect(b.patrol(slot)).toMatchObject({ block: "hands", intervalNow: 0 });
    let seen: { staff: number; need: number; timer: number; now: number } | null = null;
    for (let tick = 1; tick <= 3 * TICKS_PER_MONTH && seen === null; tick++) {
      town.run(tick);
      const answer = b.patrol(slot);
      if (answer?.out === true) seen = { staff: b.workers(slot), need: b.workersNeeded(slot), timer: answer.daysToNext, now: answer.intervalNow };
    }
    expect(seen).not.toBeNull();
    expect(seen?.staff).toBeLessThan(seen?.need ?? 0);
    // The timer the rule set when the watchman left is the interval the answer names.
    expect(seen?.timer).toBe(seen?.now);
    expect(seen?.now).toBe(Math.ceil((INTERVAL * (seen?.need ?? 0)) / (seen?.staff ?? 1)));
    expect(seen?.now).toBeGreaterThan(INTERVAL);
  });
});
