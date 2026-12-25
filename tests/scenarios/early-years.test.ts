// The first years of mission 2 (decision D_m2_early_years): the families who come with the
// founding, and the smallest crews the hall and the reckoner get out of turn. Paving as far as
// it may go is in streets.test.ts.
import { describe, expect, it } from "vitest";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import { placeBuilding, placeLots, placeRoad } from "./dsl";
import { AT, content2, mission2, playMonths, purseTown, shipped2, slotOf2 } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, content, townOf, valley } from "./town";
import type { Town } from "./town";

const FOUNDERS = 12;
const found = (more: object = {}, seed = 3): Town => townOf(createSim(content2, valley(34, 6, 14), mission2({ foundingFamilies: FOUNDERS, ...more }), seed), content2);
const lots = (count: number): Parameters<Town["order"]> => [placeRoad("road_dirt", [0, 7], [33, 7]), placeLots("house_lot", 2, 5, 2 * count + 1, 6)];
const setOut = (town: Town): number => town.eventsOf("walkerSpawned").filter((event) => content2.walkers.kinds[event.walker]?.id === "migrant_family").length;

describe("families who come with the founding", () => {
  it("are as many as the mission says, and mission 1 has none", () => {
    expect(shipped2.foundingFamilies).toBe(FOUNDERS);
    expect(content.missions.map((mission) => mission.foundingFamilies)).toEqual([0]);
    expect(found().view.arrivals()).toMatchObject({ due: FOUNDERS, founders: true });
    expect(found({ foundingFamilies: 0 }).view.arrivals()).toMatchObject({ due: 0, founders: false });
  });

  it("wait for their lots, set out one a day once lots stand, and need no new month for it", () => {
    const town = found();
    town.run(town.view.tick + 5 * TICKS_PER_DAY);
    expect([town.view.arrivals().due, setOut(town)]).toEqual([FOUNDERS, 0]);
    expect(town.order(...lots(4))).toEqual([]);
    for (let day = 0; day < 3; day++) {
      const before = setOut(town);
      town.run(town.view.tick + TICKS_PER_DAY);
      expect(setOut(town)).toBe(before + 1);
    }
    // Four lots do not hold twelve families: the others wait on, and more lots bring them.
    town.run(town.view.tick + 9 * TICKS_PER_DAY);
    const settled = setOut(town);
    expect(settled).toBeLessThan(FOUNDERS);
    expect(town.view.arrivals()).toMatchObject({ due: FOUNDERS - settled, founders: true });
    expect(town.order(placeLots("house_lot", 2, 8, 17, 9))).toEqual([]);
    town.run(town.view.tick + 4 * TICKS_PER_DAY);
    expect(setOut(town)).toBe(FOUNDERS);
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("go elsewhere when the first month is over and there was no place for them; a month then brings whom the mood brings", () => {
    const town = found();
    expect(town.order(...lots(4))).toEqual([]);
    town.run(town.view.tick + 20 * TICKS_PER_DAY);
    expect(town.view.arrivals().founders).toBe(true);
    town.run(town.view.tick + 10 * TICKS_PER_DAY);
    expect(town.view.arrivals()).toMatchObject({ due: 0, founders: false });
    expect(setOut(town)).toBeLessThan(FOUNDERS);
  });

  it("wait past the first month while nobody has come at all: a slow start loses nobody", () => {
    const town = found();
    town.run(town.view.tick + 2 * TICKS_PER_MONTH + 3 * TICKS_PER_DAY);
    expect(town.view.arrivals()).toMatchObject({ due: FOUNDERS, founders: true });
    expect(town.order(...lots(FOUNDERS))).toEqual([]);
    town.run(town.view.tick + 5 * TICKS_PER_DAY);
    expect(setOut(town)).toBeGreaterThanOrEqual(4);
  });

  it("come to the same number whether the first lots are marked before the clock runs or after", () => {
    const [before, after] = [found(), found()];
    expect(before.order(...lots(FOUNDERS + 3))).toEqual([]);
    after.run(after.view.tick + 1);
    expect(after.order(...lots(FOUNDERS + 3))).toEqual([]);
    for (const town of [before, after]) town.run(town.view.tick + 20 * TICKS_PER_DAY);
    expect([setOut(before), setOut(after)]).toEqual([FOUNDERS, FOUNDERS]);
  });

  it("are kept by a save in the middle of the wait", () => {
    const town = found();
    expect(town.order(...lots(2))).toEqual([]);
    town.run(town.view.tick + 6 * TICKS_PER_DAY);
    const again = townOf(loadSim(content2, town.sim.serialize()), content2);
    for (const one of [town, again]) one.run(one.view.tick + TICKS_PER_MONTH);
    expect(again.sim.hash()).toBe(town.sim.hash());
  });
});

describe("hands for the tax", () => {
  const staff = (town: Town, at: readonly [number, number]): number => town.view.buildings.staff[slotOf2(town, at)] ?? Number.NaN;
  const tax = (town: Town): number => town.view.ledger().lines.filter(({ line }) => line === "ledger.tax").reduce((sum, row) => sum + row.thisYear + row.lastYear, 0);
  /** More jobs before the hall's turn than the young town has hands. */
  const short = (parts: object = {}): Town => {
    const town = purseTown({}, parts);
    expect(town.order(placeBuilding("goods_yard", 0, 3), placeBuilding("basket_weaver", 4, 5), placeBuilding("trading_court", 8, 4))).toEqual([]);
    return town;
  };
  const openBefore = (town: Town): number => {
    const { sectors } = town.view.labour();
    const own = sectors.findIndex((row) => content2.labour.sectors[row.sector]?.id === "administration");
    return sectors.slice(0, own).reduce((open, row) => open + row.jobs - row.employed, 0);
  };

  it("give the hall and one reckoner their smallest crews before the workshops, and a tax comes in while the workshops still want hands", () => {
    const town = short();
    playMonths(town, 4);
    expect(openBefore(town)).toBeGreaterThan(0);
    expect([staff(town, AT.hall), staff(town, AT.reckoner)]).toEqual([3, 1]);
    expect(town.view.treasury()?.hall).toBe("working");
    playMonths(town, 1);
    const first = tax(town);
    expect(first).toBeGreaterThan(0);
    // The crews stay after the first tax: the next months bring more.
    playMonths(town, 1);
    expect(tax(town)).toBeGreaterThan(first);
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("are for both or for neither: a hall without a reckoner waits its turn", () => {
    const town = short({ reckoner: false });
    playMonths(town, 4);
    expect(openBefore(town)).toBeGreaterThan(0);
    expect(staff(town, AT.hall)).toBe(0);
  });

  it("are given to nobody who is switched off", () => {
    const town = short();
    expect(town.order({ kind: "switchBuilding", x: AT.hall[0], y: AT.hall[1], on: false })).toEqual([]);
    playMonths(town, 4);
    expect([staff(town, AT.hall), staff(town, AT.reckoner)]).toEqual([0, 0]);
  });
});
