// The steward's say in who works where (PRD 7.4, FR-LABR-03, FR-LABR-05, FR-LABR-06;
// decision D_m2_purse): the order of the nine sectors, the switches of a sector and of a
// building, and the hands of the field between harvest and sowing. The town is that of
// purse-town.ts in its early months, when there are more jobs than people.
import { describe, expect, it } from "vitest";
import type { SectorAnswer, SimView } from "../../packages/sim-core/src/index";
import { placeBuilding, walkerSlots } from "./dsl";
import { AT, content2, fillGranary, playMonths, purseTown, slotOf2 } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, serviceIndex } from "./town";
import type { Town } from "./town";

const SECTORS = content2.labour.sectors.map((sector) => sector.id);
const sectorAt = (view: SimView, id: string): SectorAnswer => {
  const row = view.labour().sectors.find((entry) => entry.sector === SECTORS.indexOf(id));
  if (row === undefined) throw new Error(`no sector ${id}`);
  return row;
};
/** The sectors with these first, the others in the order of the data. */
const first = (...ids: string[]): string[] => [...ids, ...SECTORS.filter((id) => !ids.includes(id))];
const staff = (town: Town, at: readonly [number, number]): number => town.view.buildings.staff[slotOf2(town, at)] ?? Number.NaN;
/** The next daily sharing, and a day more. */
const nextDay = (town: Town): void => town.run(town.view.tick + 2 * TICKS_PER_DAY);

// Some months in: about two in three jobs filled.
const young = purseTown();
playMonths(young, 5);

describe("the order of the sectors (FR-LABR-05)", () => {
  it("is the data's in a new town, and hands go to the first sectors first", () => {
    const labour = young.view.labour();
    expect(labour.open).toBe(true);
    expect(labour.sectors.map((row) => SECTORS[row.sector])).toEqual(SECTORS);
    expect(labour.openJobs).toBeGreaterThan(0);
    expect(labour.employed).toBe(labour.workforce);
    expect(labour.sectors.reduce((all, row) => all + row.employed, 0)).toBe(labour.employed);
    expect(labour.sectors.reduce((all, row) => all + row.jobs, 0)).toBe(young.view.city().jobs);
    // The hall is of the sixth sector and the youngest of the town's needs: it goes short.
    expect(sectorAt(young.view, "administration").employed).toBeLessThan(sectorAt(young.view, "administration").jobs);
  });

  it("does what the steward set: the sector put first is filled whole, at the next daily sharing", () => {
    const town = young.fork();
    const before = staff(town, AT.hall);
    expect(town.order({ kind: "setSectorOrder", order: first("administration") })).toEqual([]);
    expect(staff(town, AT.hall)).toBe(before);
    expect(town.view.labour().sectors.map((row) => SECTORS[row.sector])).toEqual(first("administration"));
    nextDay(town);
    expect(staff(town, AT.hall)).toBe(10);
    expect(staff(town, AT.reckoner)).toBe(Math.min(4, town.view.city().workforce - 10));
    expect(town.view.city().employed).toBe(young.view.city().employed);
    // And back again.
    expect(town.order({ kind: "setSectorOrder", order: SECTORS })).toEqual([]);
    nextDay(town);
    expect(staff(town, AT.hall)).toBeLessThan(10);
  });

  it("refuses an order that is not each sector once", () => {
    const town = young.fork();
    const hash = town.sim.hash();
    expect(town.order({ kind: "setSectorOrder", order: SECTORS.slice(1) })).toEqual(["reject.town.badOrder"]);
    expect(town.order({ kind: "setSectorOrder", order: [...SECTORS.slice(1), SECTORS[1] as string] })).toEqual(["reject.town.badOrder"]);
    expect(town.order({ kind: "setSectorOrder", order: [...SECTORS.slice(1), "fishing"] })).toEqual(["reject.town.unknownSector"]);
    expect(town.order({ kind: "switchSector", sector: "fishing", on: false })).toEqual(["reject.town.unknownSector"]);
    expect(town.view.labour()).toEqual(young.view.labour());
    expect(hash).toBe(young.sim.hash());
  });
});

describe("the switches (FR-LABR-05)", () => {
  it("a sector that is off has no hands and no jobs, does not work and says why; its hands go to the others", () => {
    const town = young.fork();
    expect(staff(town, AT.post)).toBeGreaterThan(0);
    expect(town.order({ kind: "switchSector", sector: "safety_health", on: false })).toEqual([]);
    nextDay(town);
    const row = sectorAt(town.view, "safety_health");
    expect(row).toEqual({ sector: SECTORS.indexOf("safety_health"), on: false, jobs: 0, employed: 0, jobsOff: 3, buildings: 1 });
    const slot = slotOf2(town, AT.post);
    expect(town.view.buildings.switchedOff(slot)).toBe("sector");
    expect(town.view.buildings.workersNeeded(slot)).toBe(0);
    expect(town.view.buildings.report(slot)).toBe("report.switchedOff");
    expect(staff(town, AT.hall) + staff(town, AT.reckoner)).toBeGreaterThan(staff(young, AT.hall) + staff(young, AT.reckoner));
    expect(town.view.city().employed).toBe(town.view.city().workforce);
    expect(town.order({ kind: "switchSector", sector: "safety_health", on: true })).toEqual([]);
    nextDay(town);
    expect(staff(town, AT.post)).toBe(3);
    expect(town.view.buildings.switchedOff(slot)).toBeNull();
  });

  it("a building has its own switch, which the sector's does not touch; nothing it holds is lost", () => {
    const town = young.fork();
    fillGranary(town);
    const slot = slotOf2(town, AT.granary);
    const held = town.view.buildings.stock(slot, 0);
    expect(held).toBeGreaterThan(0);
    expect(town.order({ kind: "switchBuilding", x: AT.granary[0] + 1, y: AT.granary[1], on: false })).toEqual([]);
    expect(town.view.buildings.switchedOff(slot)).toBe("building");
    for (const on of [false, true]) expect(town.order({ kind: "switchSector", sector: "storage_trade", on })).toEqual([]);
    nextDay(town);
    expect(town.view.buildings.switchedOff(slot)).toBe("building");
    expect([staff(town, AT.granary), staff(town, AT.stall) > 0]).toEqual([0, true]);
    // A granary that is switched off hands nothing out.
    const still = town.view.buildings.stock(slot, 0);
    town.run(town.view.tick + 12 * TICKS_PER_DAY);
    expect(town.view.buildings.stock(slot, 0)).toBe(still);
    expect(town.order({ kind: "switchBuilding", x: AT.granary[0], y: AT.granary[1], on: true })).toEqual([]);
    nextDay(town);
    expect(staff(town, AT.granary)).toBeGreaterThan(0);
  });

  it("a watch post that is off sends nobody out; a second one that is on does", () => {
    const town = young.fork();
    expect(town.order({ kind: "switchBuilding", x: AT.post[0], y: AT.post[1], on: false }, placeBuilding("watch_post", 18, 8))).toEqual([]);
    const [off, on] = [slotOf2(town, AT.post), slotOf2(town, [18, 8])];
    const out = { off: 0, on: 0 };
    town.run(town.view.tick + 20 * TICKS_PER_DAY);
    for (let day = 0; day < 40; day++) {
      town.run(town.view.tick + TICKS_PER_DAY);
      for (const walker of walkerSlots(town.view)) {
        const home = town.view.buildings.slotOf(town.view.walkers.ownerOf(walker));
        if (home === off) out.off += 1;
        if (home === on) out.on += 1;
      }
    }
    expect(out.off).toBe(0);
    expect(out.on).toBeGreaterThan(0);
  });

  it("only what employs hands can be switched", () => {
    const town = young.fork();
    expect(town.order({ kind: "switchBuilding", x: AT.lots[0], y: 5, on: false })).toEqual(["reject.town.nothingToSwitch"]);
    expect(town.order({ kind: "switchBuilding", x: 1, y: 1, on: false })).toEqual(["reject.town.nothingToSwitch"]);
    expect(town.order({ kind: "switchBuilding", x: -1, y: 1, on: false })).toEqual(["reject.place.outOfBounds"]);
  });

  it("a switched-off healer lets his care run out", () => {
    const town = purseTown({}, { healer: true });
    playMonths(town, 9);
    const healing = serviceIndex("healing");
    const slot = slotOf2(town, [AT.lots[0], 5]);
    expect(content2.services[healing]?.id).toBe("healing");
    expect(town.view.city().healedResidents).toBeGreaterThan(0);
    expect(town.view.buildings.kind[slot]).toBeGreaterThanOrEqual(0);
    expect(town.order({ kind: "switchBuilding", x: AT.healer[0], y: AT.healer[1], on: false })).toEqual([]);
    playMonths(town, 4);
    expect(town.view.city()).toMatchObject({ healedResidents: 0, moodHealer: 0 });
  });
});

describe("hands of the field between harvest and sowing (FR-LABR-06)", () => {
  it("are neither at work nor unemployed while their plot waits for the water, and are not paid", () => {
    // Everything but the plot is switched off, so that the field's hands are the only ones.
    const town = purseTown();
    playMonths(town, 13);
    for (const id of SECTORS.filter((sector) => sector !== "water_food")) expect(town.order({ kind: "switchSector", sector: id, on: false })).toEqual([]);
    const plot = slotOf2(town, AT.plot);
    const crew = town.view.buildings;
    const seen = { sown: 0, idle: 0 };
    for (let day = 0; day < 10 * 24; day++) {
      town.run(town.view.tick + TICKS_PER_DAY);
      const labour = town.view.labour();
      expect(labour.workforce).toBe(labour.employed + labour.seasonal + labour.unemployed);
      const needs = crew.workersNeeded(plot);
      if (crew.state[plot] === 0 && needs === 0) {
        seen.idle += 1;
        expect(labour).toMatchObject({ employed: 0, seasonal: 4 });
        expect(town.view.treasury()?.ifMonthEnded.wagesDue).toBe(0);
        const c = town.view.city();
        // They count as at work in the part for work: four of the workforce, not none.
        expect(c.moodWork).toBe(content2.mood.idlePenalty + Math.trunc(((content2.mood.employedBonus - content2.mood.idlePenalty) * 4) / c.workforce));
      } else if (crew.state[plot] === 1) {
        seen.sown += 1;
        expect(labour.seasonal).toBe(0);
      }
    }
    expect(seen.idle).toBeGreaterThan(24);
    expect(seen.sown).toBeGreaterThan(24);
    // With the field switched off as well, they are simply without work.
    expect(town.order({ kind: "switchSector", sector: "water_food", on: false })).toEqual([]);
    expect(town.view.labour()).toMatchObject({ employed: 0, seasonal: 0, unemployed: town.view.city().workforce, unemployedPercent: 100, manyUnemployed: true });
  });

  it("a shortage is told in jobs and percent, and above the warning level", () => {
    const { labour } = content2;
    const now = young.view.labour();
    const c = young.view.city();
    expect(now.openJobs).toBe(c.jobs - c.employed);
    expect(now.shortagePercent).toBe(Math.floor((now.openJobs * 100) / c.jobs));
    expect(now.manyOpenJobs).toBe(now.openJobs * 100 > labour.shortageWarnPercent * c.jobs);
    expect(now).toMatchObject({ manyOpenJobs: true, unemployed: 0, manyUnemployed: false });
    expect(young.view.tick).toBeGreaterThan(5 * TICKS_PER_MONTH);
  });
});
