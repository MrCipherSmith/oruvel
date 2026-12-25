// Who is expected and what holds more families back (D_families_and_waiting): the core's
// read-only answer `SimView.arrivals`, held against what the rules then do.
import { describe, expect, it } from "vitest";
import { createSim } from "../../packages/sim-core/src/index";
import { placeBuilding, placeLots, placeRoad, slotAt } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_MONTH, content, foundTown, strictMission, townOf, valley } from "./town";
import type { Town } from "./town";

const { migrationMaxFamiliesPerMonth: MOST, migrationArriveWalker: ARRIVE } = content.housing;
const spawnedFamilies = (town: Town, from: number): number => town.eventsOf("walkerSpawned").filter((event) => event.tick >= from && event.walker === ARRIVE).length;
const nextMonth = (town: Town): number => (Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH;
/** Land, then a narrow plain in the east: a well finds water only near the plain. */
const land = (seed = 3): Town => townOf(createSim(content, valley(24, 3, 12), strictMission(9000, "fair"), seed));

describe("arrivals: what is promised is what comes", () => {
  it("through a town's first two years the number told on the last day of a month is the number of families that set out in the next", () => {
    const town = foundTown();
    const told: number[] = [];
    const came: number[] = [];
    for (let month = 0; month < 20; month++) {
      town.run(nextMonth(town));
      const at = town.view.tick;
      const before = town.sim.hash();
      told.push(town.view.arrivals().ifMonthBegan);
      expect(town.sim.hash()).toBe(before);
      town.run(at + TICKS_PER_MONTH - 1);
      came.push(spawnedFamilies(town, at));
    }
    expect(told.some((count) => count > 0)).toBe(true);
    expect(told).toEqual(came);
  });

  it("counts those still to set out and those on the way, and both come to nothing at the month's end", () => {
    const town = land();
    expect(town.order(placeRoad("road_dirt", [0, 6], [23, 6]), placeLots("house_lot", 10, 4, 21, 5), placeBuilding("well", 22, 5))).toEqual([]);
    // The first tick of the city is the first day of a month.
    const { ifMonthBegan } = town.view.arrivals();
    expect(ifMonthBegan).toBeGreaterThan(1);
    town.run(town.view.tick + 1);
    const first = town.view.arrivals();
    expect(first.onTheWay + first.due).toBe(ifMonthBegan);
    expect(first.onTheWay).toBe(1);
    town.run(nextMonth(town) - 1);
    expect(town.view.arrivals()).toMatchObject({ onTheWay: 0, due: 0 });
    expect(town.view.city().population).toBeGreaterThan(0);
  });
});

describe("arrivals: the one thing that holds more back", () => {
  const street = placeRoad("road_dirt", [0, 6], [23, 6]);

  it("no lot, then too few places, then the mood", () => {
    const town = land();
    expect(town.view.arrivals()).toEqual({ most: housing.migrationMaxFamiliesPerMonth, onTheWay: 0, due: 0, ifMonthBegan: 0, hold: "noLots" });
    expect(town.order(street, placeLots("house_lot", 20, 4, 21, 5))).toEqual([]);
    expect(town.view.arrivals()).toMatchObject({ ifMonthBegan: 2, hold: "fewLots" });
    expect(town.order(placeLots("house_lot", 2, 4, 19, 5))).toEqual([]);
    const { ifMonthBegan, hold } = town.view.arrivals();
    expect(hold).toBe("mood");
    expect(ifMonthBegan).toBeGreaterThan(2);
    expect(ifMonthBegan).toBeLessThan(MOST);
  });

  it("a low mood stops everybody: people in lots without water", () => {
    const town = land();
    expect(town.order(street, placeLots("house_lot", 0, 4, 5, 5), placeLots("house_lot", 0, 7, 5, 8))).toEqual([]);
    let seen = false;
    for (let day = 0; day < 60 && !seen; day++) {
      town.run(town.view.tick + TICKS_PER_DAY);
      if (town.view.city().population > 0 && town.view.city().mood < content.housing.migrationMinMood) {
        seen = true;
        expect(town.view.arrivals()).toMatchObject({ ifMonthBegan: 0, hold: "lowMood" });
      }
    }
    expect(seen).toBe(true);
  });

  it("a town that has stood: free places without water bring nobody, though the city's own count promises families", () => {
    const town = foundTown();
    while (!(town.view.trouble.stood && town.view.trouble.hasFood() && town.view.arrivals().hold === "noLots") && town.view.tick < 30 * TICKS_PER_MONTH) town.run(town.view.tick + TICKS_PER_DAY);
    expect(town.view.arrivals()).toMatchObject({ ifMonthBegan: 0, hold: "noLots" });
    // East of both wells' reach, beside the street.
    expect(town.order(placeLots("house_lot", 18, 5, 19, 6))).toEqual([]);
    expect(town.view.house(slotAt(town.view, 18, 5))?.waterLevel).toBe(0);
    expect(town.view.city().familiesIfMonthBegan).toBeGreaterThan(0);
    expect(town.view.arrivals()).toMatchObject({ ifMonthBegan: 0, hold: "dryLots" });
  });

  it("a town that has stood: hunger and thirst stop everybody", () => {
    const town = foundTown();
    while (!town.view.trouble.stood && town.view.tick < 20 * TICKS_PER_MONTH) town.run(town.view.tick + TICKS_PER_DAY);
    expect(town.view.trouble.stood).toBe(true);
    const holds = new Set<string>();
    for (let day = 0; day < 480; day++) {
      town.run(town.view.tick + TICKS_PER_DAY);
      const { hold, ifMonthBegan } = town.view.arrivals();
      holds.add(hold);
      const { trouble } = town.view;
      if (!trouble.hasFood()) expect([hold, ifMonthBegan]).toEqual(["food", 0]);
      else if (!trouble.hasWater()) expect([hold, ifMonthBegan]).toEqual(["water", 0]);
      else expect(["food", "water"]).not.toContain(hold);
    }
    expect(holds.size).toBeGreaterThan(1);
  });
});
