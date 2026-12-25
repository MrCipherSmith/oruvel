// A town that pays its own way (PRD 7.10, 7.2, 7.5; docs/planning/m2-build-plan.md, line 1;
// decision D_m2_purse): tax and wages at the turn of the month, the purse floor, the tax that
// holds houses back, the parts of the mood, and the purse of mission 2. The town is that of
// purse-town.ts. Hands, their order and the switches are in labour-order.test.ts.
import { describe, expect, it } from "vitest";
import { LEDGER_LINES, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, SimView } from "../../packages/sim-core/src/index";
import { missingTextKeys, textCatalogues } from "../../packages/content/src/index";
import { demolishArea, placeBuilding, placeRoad } from "./dsl";
import { AT, content2, fillGranary, mission2, onLine, playMonths, purseTown, shipped2, slotOf2, withFunds } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, content, foundTown, tierIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const HUT = tierIndex("mud_hut");
const cityMood = (view: SimView): number[] => {
  const c = view.city();
  return [c.moodBase, c.moodWork, c.moodFood, c.moodWater, c.moodTax, c.moodWage, c.moodUnpaid, c.moodHealer, c.moodCut];
};
const sum = (parts: readonly number[]): number => parts.reduce((all, part) => all + part, 0);

// Twelve full huts with everybody on the cord, a working hall and a full granary: thirteen months in.
const grown = purseTown({}, {}, 7);
playMonths(grown, 13);

describe("the data set a town is played with (task 1.1)", () => {
  it("a town of mission 2 is not opened with the data of mission 1, nor the other way round", () => {
    const [first, second] = [foundTown().sim.serialize(), purseTown().sim.serialize()];
    expect(() => loadSim(content, second)).toThrow(/load\.otherContent/);
    expect(() => loadSim(content2, first)).toThrow(/load\.otherContent/);
    expect(loadSim(content2, second).view.treasury()).not.toBeNull();
    expect(loadSim(content, first).view.treasury()).toBeNull();
  });

  it("a town of mission 1 refuses the five orders and has nothing of the rules behind them", () => {
    const town = foundTown();
    const before = town.sim.hash();
    const orders: Command[] = [
      { kind: "setTaxStep", step: 4 }, { kind: "setWageStep", step: 0 }, { kind: "setSectorOrder", order: content.labour.sectors.map((s) => s.id).reverse() },
      { kind: "switchSector", sector: "water_food", on: false }, { kind: "switchBuilding", x: 2, y: 8, on: false },
    ];
    for (const order of orders) expect(town.order(order), order.kind).toEqual(["reject.town.noRules"]);
    town.run(TICKS_PER_YEAR);
    expect(town.eventsOf("monthSettled")).toEqual([]);
    expect(town.eventsOf("storesFull")).toEqual([]);
    const c = town.view.city();
    expect([c.moodTax, c.moodWage, c.moodUnpaid, c.moodHealer, c.moodCut, c.seasonalHands]).toEqual([0, 0, 0, 0, 0, 0]);
    // The refused orders left nothing behind: the town is the one that was never asked.
    const quiet = foundTown();
    quiet.run(1);
    const asked = foundTown();
    for (const order of orders) asked.order(order);
    asked.run(1);
    expect(asked.view.city()).toEqual(quiet.view.city());
    expect(before).toBe(foundTown().sim.hash());
  });

  it("a saved town of mission 2 goes on exactly as the one that was never saved, with all its choices", () => {
    const town = grown.fork();
    expect(town.order(
      { kind: "setTaxStep", step: 1 }, { kind: "setWageStep", step: 3 }, { kind: "switchSector", sector: "raw_materials", on: false },
      { kind: "switchBuilding", x: AT.post[0], y: AT.post[1], on: false }, { kind: "setSectorOrder", order: content2.labour.sectors.map((s) => s.id).reverse() },
    )).toEqual([]);
    const copy = town.fork();
    expect(copy.sim.hash()).toBe(town.sim.hash());
    expect(copy.view.treasury()).toEqual(town.view.treasury());
    expect(copy.view.labour()).toEqual(town.view.labour());
    const until = town.view.tick + TICKS_PER_MONTH + 7 * TICKS_PER_DAY;
    for (const each of [town, copy]) each.run(until);
    expect(copy.sim.hash()).toBe(town.sim.hash());
  });
});

describe("tax (FR-ECON-02, FR-ECON-03, FR-WALK-09)", () => {
  it("a full town of huts pays what its table says, once a month, rounded down for the town", () => {
    const town = grown.fork();
    const now = town.view.treasury();
    expect(now).toMatchObject({ hall: "working", taxPercent: 100, cord: { housesOff: 0, residentsOff: 0 } });
    const people = town.view.city().population;
    const perTen = content2.housing.tiers[HUT]?.taxPerTenResidents ?? 0;
    expect(now?.byTier).toEqual([{ tier: HUT, houses: 12, residents: people, taxThousandths: people * perTen * 100 }]);
    expect(now?.ifMonthEnded.tax).toBe(Math.floor((people * perTen) / 10));
    expect(town.eventsOf("monthSettled")).toEqual([]);
    playMonths(town, 1);
    expect(town.eventsOf("monthSettled").length).toBe(1);
    expect(town.eventsOf("monthSettled")[0]?.tax).toBe(Math.floor((town.view.city().population * perTen) / 10));
  });

  it("a house the reckoner never passes pays nothing, though the hall works", () => {
    const town = purseTown({}, { reckoner: false });
    playMonths(town, 11);
    expect(town.view.treasury()).toMatchObject({ hall: "working", cord: { housesOn: 0, housesOff: 12 }, byTier: [], ifMonthEnded: { tax: 0 } });
    expect(town.view.city().population).toBeGreaterThan(80);
    expect(town.eventsOf("monthSettled").every((month) => month.tax === 0)).toBe(true);
    expect(town.view.house(slotOf2(town, [AT.lots[0], 5]))).toMatchObject({ onCord: false, cordTicksLeft: 0, taxThousandths: 0 });
    // With his office on the street the same houses pay within two months.
    expect(town.order(placeBuilding("reckoner_office", AT.farReckoner[0], AT.farReckoner[1]))).toEqual([]);
    playMonths(town, 2);
    expect(town.view.treasury()?.cord).toMatchObject({ housesOn: 12, housesOff: 0 });
    expect(town.eventsOf("monthSettled").at(-1)?.tax).toBeGreaterThan(0);
  });

  it("a house leaves the cord when the reckoner stays away longer than his visit lasts", () => {
    const town = grown.fork();
    expect(town.order({ kind: "switchBuilding", x: AT.reckoner[0], y: AT.reckoner[1], on: false })).toEqual([]);
    const left = town.view.house(slotOf2(town, [AT.lots[0], 5]))?.cordTicksLeft ?? 0;
    expect(left).toBeGreaterThan(0);
    playMonths(town, 4);
    expect(town.view.treasury()).toMatchObject({ hall: "working", cord: { housesOn: 0, housesOff: 12 }, ifMonthEnded: { tax: 0 } });
  });

  it("without a working hall nothing comes in, and it is not owed later", () => {
    const [none, off] = [purseTown({}, { hall: false }), grown.fork()];
    playMonths(none, 11);
    expect(none.view.treasury()).toMatchObject({ hall: "none", ifMonthEnded: { tax: 0 } });
    expect(none.view.treasury()?.cord.housesOn).toBe(12);
    expect(onLine(none.view, "ledger.tax")).toEqual({ thisYear: 0, lastYear: 0 });
    const usual = off.view.treasury()?.ifMonthEnded.tax ?? 0;
    expect(usual).toBeGreaterThan(0);
    expect(off.order({ kind: "switchSector", sector: "administration", on: false })).toEqual([]);
    expect(off.view.treasury()).toMatchObject({ hall: "idle", ifMonthEnded: { tax: 0 } });
    playMonths(off, 1);
    expect(off.order({ kind: "switchSector", sector: "administration", on: true })).toEqual([]);
    playMonths(off, 1);
    const months = off.eventsOf("monthSettled").map((month) => month.tax);
    expect(months[0]).toBe(0);
    expect(months[1]).toBeLessThanOrEqual(usual + 1);
  });

  it("the five steps take 0, half, all, one and a half and twice of it", () => {
    const at = [0, 1, 2, 3, 4].map((step) => {
      const town = grown.fork();
      expect(town.order({ kind: "setTaxStep", step })).toEqual([]);
      return town.view.treasury()?.byTier.reduce((all, row) => all + row.taxThousandths, 0) ?? Number.NaN;
    });
    const full = at[2] as number;
    expect(at).toEqual([0, full / 2, full, (full * 3) / 2, full * 2]);
  });
});

describe("wages (FR-ECON-04)", () => {
  it("every filled job costs the wage step, after the tax has come in; the last month of a year is booked in that year", () => {
    const town = purseTown();
    while (town.view.date().yearIndex === 0) playMonths(town, 1);
    const months = town.eventsOf("monthSettled");
    // Founded on the first day of Mudfoot: nothing is settled for the founding day itself.
    expect(months[0]?.tick).toBe(town.view.start.startTick + TICKS_PER_MONTH);
    const { lastYear, thisYear } = onLine(town.view, "ledger.wages");
    expect([-lastYear, thisYear]).toEqual([sum(months.map((month) => month.wagesPaid)), 0]);
    expect(town.view.annals().slice(-months.length).map((row) => [row.tax, row.wages, row.wagesUnpaid])).toEqual(months.map((month) => [month.tax, month.wagesPaid, month.wagesDue - month.wagesPaid]));
    const employed = town.view.city().employed;
    for (const [step, rings] of content2.labour.wageSteps.entries()) {
      expect(town.order({ kind: "setWageStep", step })).toEqual([]);
      expect(town.view.treasury()).toMatchObject({ wageRings: rings, ifMonthEnded: { wagesDue: Math.floor((employed * rings) / content2.labour.wageWorkers) } });
    }
  });

  it("where the Council pays, there are none, no part of the mood, and no step to choose", () => {
    const town = purseTown({ councilPaysWages: true });
    expect(town.order({ kind: "setWageStep", step: 4 })).toEqual(["reject.town.noRules"]);
    playMonths(town, 4);
    expect(town.view.city().employed).toBeGreaterThan(0);
    expect(town.view.treasury()).toMatchObject({ paysWages: false, ifMonthEnded: { wagesDue: 0, wagesPaid: 0 } });
    expect(onLine(town.view, "ledger.wages")).toEqual({ thisYear: 0, lastYear: 0 });
    expect(town.view.city().moodWage).toBe(0);
  });
});

describe("the purse floor (FR-ECON-06)", () => {
  it("at the floor the hall still works, the mood takes it ill, and the town can pay again", () => {
    const limit = shipped2.debtLimit as number;
    const town = withFunds(grown, limit);
    // Tax comes in first and goes out as wages: a full town of huts takes in less than it owes.
    expect(town.order({ kind: "setWageStep", step: 4 })).toEqual([]);
    playMonths(town, 2);
    const [first, second] = town.eventsOf("monthSettled");
    for (const month of [first, second]) {
      expect(month?.tax).toBeGreaterThan(0);
      expect(month).toMatchObject({ wagesPaid: month?.tax, funds: limit });
      expect(month?.wagesDue).toBeGreaterThan(month?.wagesPaid ?? 0);
    }
    expect(town.view.funds).toBe(limit);
    expect(town.view.treasury()).toMatchObject({ hall: "working", wagesUnpaid: true, cord: { housesOn: 12 } });
    // The hands stay at work, and the mood counts the unpaid month in place of the high wage they were promised.
    expect(town.view.city().employed).toBeGreaterThanOrEqual(grown.view.city().employed);
    expect(town.view.city()).toMatchObject({ moodUnpaid: content2.town?.unpaidWagesMood, moodWage: 0 });
    // Lower wages are under the tax: paid in full, nothing of the old months is asked for, the purse climbs.
    expect(town.order({ kind: "setWageStep", step: 0 })).toEqual([]);
    playMonths(town, 1);
    const paid = town.eventsOf("monthSettled").at(-1);
    expect(paid?.wagesPaid).toBe(paid?.wagesDue);
    expect(town.view.funds).toBe(limit + (paid?.tax ?? 0) - (paid?.wagesPaid ?? 0));
    expect(town.view.funds).toBeGreaterThan(limit);
    expect(town.view.treasury()?.wagesUnpaid).toBe(false);
    expect(town.view.city()).toMatchObject({ moodUnpaid: 0, moodWage: -2 * content2.labour.moodPerWageStep });
  });

  it("wages never push the purse under the floor, wherever it stands", () => {
    const limit = shipped2.debtLimit as number;
    for (const above of [0, 1, 5, 40]) {
      const town = withFunds(grown, limit + above);
      expect(town.order({ kind: "setTaxStep", step: 0 }, { kind: "setWageStep", step: 4 })).toEqual([]);
      playMonths(town, 1);
      const [month] = town.eventsOf("monthSettled");
      expect(month?.wagesPaid).toBe(Math.min(above, month?.wagesDue ?? 0));
      expect(town.view.funds).toBe(limit + above - (month?.wagesPaid ?? 0));
    }
  });
});

describe("the ledger (FR-ECON-01)", () => {
  it("its lines add up to the change of the purse in every month of two years, with tax, wages, steps and building", () => {
    const town = purseTown({ councilSteps: [{ kind: "population", atLeast: 40, rings: 150 }] });
    const totals = (view: SimView): number => view.ledger().lines.reduce((all, line) => all + line.thisYear, 0);
    let opening = town.view.start.startFunds;
    let year = town.view.date().yearIndex;
    const seen = new Set<string>();
    playMonths(town, 20, () => {
      const now = town.view.date().yearIndex;
      if (now !== year) {
        opening += town.view.ledger().lines.reduce((all, line) => all + line.lastYear, 0);
        year = now;
        expect(town.order(placeBuilding("watch_post", 10 + year, 6))).toEqual([]);
      }
      for (const line of town.view.ledger().lines) if (line.lastYear !== 0 || line.thisYear !== 0) seen.add(line.line);
      expect(town.view.ledger().thisYearTotal).toBe(totals(town.view));
      expect(opening + totals(town.view)).toBe(town.view.funds);
    });
    expect(town.view.ledger().lines.map((line) => line.line)).toEqual([...LEDGER_LINES]);
    expect(year).toBeGreaterThan(0);
    expect([...seen].sort()).toEqual(["ledger.construction", "ledger.steps", "ledger.tax", "ledger.wages"]);
  });
});

describe("tax holds houses back (FR-HOUS-05)", () => {
  it("at 150 % a ready hut does not rise and says so; at 100 % it does", () => {
    // Shelters with water and food: everything the next tier asks for.
    const start = purseTown();
    while (!start.view.buildings.alive.some((_, slot) => start.view.house(slot)?.riseHold === "months")) {
      if (start.view.tick > start.view.start.startTick + 8 * TICKS_PER_MONTH) throw new Error("test: no shelter is ready to rise");
      fillGranary(start);
      start.run(start.view.tick + TICKS_PER_DAY);
    }
    const slot = start.view.buildings.alive.findIndex((_, s) => start.view.house(s)?.riseHold === "months");
    const months = 4;
    const tierAfter = (step: number): number => {
      const town = start.fork();
      expect(town.order({ kind: "setTaxStep", step })).toEqual([]);
      if (step > 2) expect(town.view.house(slot)).toMatchObject({ riseHold: "tax", riseChecksNeeded: -1 });
      playMonths(town, months);
      if (step > 2) {
        expect(town.view.house(slot)).toMatchObject({ tier: 0, riseChecksNeeded: -1 });
        expect(town.view.treasury()?.riseDelay).toBe(-1);
        // The months under the high tax do not count: it takes the full delay afterwards.
        expect(town.order({ kind: "setTaxStep", step: 2 })).toEqual([]);
        playMonths(town, 1);
        expect(town.view.buildings.tier[slot]).toBe(0);
        playMonths(town, 3);
        expect(town.view.buildings.tier[slot]).toBe(HUT);
        return 0;
      }
      return town.view.buildings.tier[slot] ?? -1;
    };
    expect(start.view.buildings.tier[slot]).toBe(0);
    expect([2, 3, 4].map(tierAfter)).toEqual([HUT, 0, 0]);
  });

  it("low tax shortens the wait by a month", () => {
    expect(content2.town?.riseDelayByTaxStep).toEqual([1, 1, 2, -1, -1]);
    const town = grown.fork();
    for (const [step, delay] of (content2.town?.riseDelayByTaxStep ?? []).entries()) {
      expect(town.order({ kind: "setTaxStep", step })).toEqual([]);
      expect(town.view.treasury()?.riseDelay).toBe(delay);
    }
  });
});

describe("the mood (FR-HOUS-10)", () => {
  it("is the sum of its parts at every step of tax and wages, paid and unpaid, and stays within 0 and 100", () => {
    const { economy, labour } = content2;
    for (const start of [grown, withFunds(grown, shipped2.debtLimit as number)]) {
      const town = start.fork();
      for (let tax = 0; tax < 5; tax++) {
        for (let wage = 0; wage < 5; wage++) {
          expect(town.order({ kind: "setTaxStep", step: tax }, { kind: "setWageStep", step: wage })).toEqual([]);
          const c = town.view.city();
          expect(sum(cityMood(town.view))).toBe(c.mood);
          expect(c.moodTax).toBe(tax > 2 ? (tax - 2) * economy.moodPerTaxStepAbove : (2 - tax) * economy.moodPerTaxStepBelow);
          expect(c.moodWage).toBe((wage - 2) * labour.moodPerWageStep);
          expect(c.mood).toBeGreaterThanOrEqual(0);
          expect(c.mood).toBeLessThanOrEqual(100);
          expect(c.moodCut).toBe(c.mood - sum(cityMood(town.view).slice(0, -1)));
        }
      }
    }
    // The best steps go over the top: the cut says by how much.
    const best = grown.fork();
    expect(best.order({ kind: "setTaxStep", step: 0 }, { kind: "setWageStep", step: 4 })).toEqual([]);
    expect(best.view.city()).toMatchObject({ mood: 100 });
    expect(best.view.city().moodCut).toBeLessThan(0);
  });

  it("is the sum of its parts in every month of a town's life", () => {
    const town = purseTown({}, { healer: true });
    playMonths(town, 14, () => {
      expect(sum(cityMood(town.view))).toBe(town.view.city().mood);
    });
  });

  it("gains a part from the houses in a healer's care", () => {
    const town = purseTown({}, { healer: true });
    let most = 0;
    playMonths(town, 11, () => {
      const c = town.view.city();
      expect(c.moodHealer).toBe(c.population === 0 ? 0 : Math.floor(((content2.mood.healedBonus ?? 0) * c.healedResidents) / c.population));
      most = Math.max(most, c.moodHealer);
    });
    expect(most).toBe(content2.mood.healedBonus);
    expect(grown.view.city()).toMatchObject({ healedResidents: 0, moodHealer: 0 });
  });

  it("the tax and the wage steps change who comes", () => {
    const town = grown.fork();
    // Two empty lots, so that there is room for more than the houses hold.
    expect(town.order(placeRoad("road_dirt", [12, 7], [12, 2]), { kind: "placeLots", building: "house_lot", x0: 10, y0: 2, x1: 11, y1: 6 }, { kind: "placeLots", building: "house_lot", x0: 13, y0: 2, x1: 14, y1: 5 })).toEqual([]);
    const coming = (tax: number, wage: number): number => {
      expect(town.order({ kind: "setTaxStep", step: tax }, { kind: "setWageStep", step: wage })).toEqual([]);
      return town.view.city().familiesIfMonthBegan;
    };
    expect(coming(4, 0)).toBeLessThan(coming(2, 2));
  });
});

describe("the purse of the mission (task 1.7)", () => {
  it("a town has one hall, and may have another when the first is gone", () => {
    const town = purseTown();
    expect(town.order(placeBuilding("steward_hall", 10, 8))).toEqual(["reject.building.onePerTown"]);
    expect(town.order(placeBuilding("reckoner_office", 10, 8))).toEqual([]);
    expect(town.order(demolishArea(AT.hall[0], AT.hall[1], AT.hall[0], AT.hall[1]))).toEqual([]);
    expect(town.view.treasury()?.hall).toBe("none");
    expect(town.order(placeBuilding("steward_hall", AT.hall[0], AT.hall[1]))).toEqual([]);
  });

  it("the mission's own ceiling of families holds, and the housing table's where the mission names none", () => {
    expect([shipped2.maxFamiliesPerMonth, content2.housing.migrationMaxFamiliesPerMonth]).toEqual([8, 6]);
    for (const [more, most] of [[{}, 8], [{ maxFamiliesPerMonth: undefined }, 6]] as const) {
      const town = townOf(createSim(content2, valley(34, 6, 14), mission2(more), 3), content2);
      expect(town.view.treasury()?.familiesCeiling).toBe(most);
      expect(town.order(
        placeRoad("road_dirt", [0, 7], [33, 7]), { kind: "placeLots", building: "house_lot", x0: 2, y0: 5, x1: 31, y1: 6 },
        { kind: "setTaxStep", step: 0 }, { kind: "setWageStep", step: 4 },
      )).toEqual([]);
      // An empty town is all goodwill: 65, the tax part and the wage part.
      const mood = 65 + 2 * content2.economy.moodPerTaxStepBelow + 2 * content2.labour.moodPerWageStep;
      expect(town.view.city().mood).toBe(mood);
      const min = content2.housing.migrationMinMood;
      expect(town.view.city().familiesIfMonthBegan).toBe(1 + Math.floor(((most - 1) * (mood - min)) / (100 - min)));
    }
  });

  it("a full store at the Reading brings one family more in each month of the next year, and not after", () => {
    const [full, empty] = [purseTown(), purseTown()];
    const extra = content2.town?.fullStoreFamilies ?? 0;
    expect(extra).toBeGreaterThan(0);
    const month = (town: Town): void => town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
    while (full.view.date().yearIndex === 0) playMonths(full, 1);
    while (empty.view.date().yearIndex === 0) month(empty);
    const told = full.eventsOf("storesFull");
    expect(told).toMatchObject([{ year: 2, families: extra }]);
    // The Reading is the first day of the year's last month.
    expect((told[0]?.tick ?? 0) % TICKS_PER_YEAR).toBeLessThan(9 * TICKS_PER_MONTH + TICKS_PER_DAY);
    expect((told[0]?.tick ?? 0) % TICKS_PER_YEAR).toBeGreaterThanOrEqual(9 * TICKS_PER_MONTH);
    expect(empty.eventsOf("storesFull")).toEqual([]);
    expect(full.view.treasury()).toMatchObject({ fullStoreFamilies: extra });
    expect(empty.view.treasury()).toMatchObject({ fullStoreFamilies: 0 });
    // The store is emptied by hand for the next Reading: the year after has no such family.
    expect(full.order(demolishArea(AT.granary[0], AT.granary[1], AT.granary[0], AT.granary[1]))).toEqual([]);
    while (full.view.date().yearIndex === 1) month(full);
    expect(full.view.treasury()).toMatchObject({ fullStoreFamilies: 0 });
  });

  it("the Council pays for people in houses of a tier or better, once", () => {
    const steps = [{ kind: "housing_tier", tier: HUT, atLeast: 30, rings: 200 }];
    expect(shipped2.councilSteps?.slice(-2)).toEqual([
      { kind: "housing_tier", tier: tierIndex("brick_cottage"), atLeast: 50, rings: 200 }, { kind: "housing_tier", tier: tierIndex("brick_cottage"), atLeast: 150, rings: 200 },
    ]);
    const town = purseTown({ councilSteps: steps });
    expect(town.view.mission.councilSteps()).toMatchObject([{ condition: "housing_tier", tier: HUT, target: 30, current: 0, paid: false, open: true }]);
    playMonths(town, 10);
    const paid = town.eventsOf("councilStepPaid");
    expect(paid).toMatchObject([{ condition: "housing_tier", tier: HUT, good: -1, target: 30, amount: 200 }]);
    expect(town.view.mission.councilSteps()).toMatchObject([{ paid: true, open: false }]);
    expect(town.fork().view.mission.councilSteps()).toEqual(town.view.mission.councilSteps());
  });

  it("the Council asks no question of the year in mission 2: its rows are empty and it stays silent for three years", () => {
    expect(shipped2.councilQuestions ?? null).toBeNull();
    const town = purseTown();
    expect(town.view.mission.questions).toEqual({ any: false, fromYear: 0, met: 0, missed: 0, declined: 0 });
    playMonths(town, 30, () => { expect(town.view.mission.question()).toBeNull(); });
    expect(town.events.map((entry) => entry.event.kind).filter((kind) => kind.startsWith("question") || kind.startsWith("councilQuestion"))).toEqual([]);
    expect(onLine(town.view, "ledger.questions")).toEqual({ thisYear: 0, lastYear: 0 });
    expect(town.order({ kind: "answerQuestion", take: true }).length).toBe(1);
  });

  it("the orders refuse what is not a step", () => {
    const town = purseTown();
    for (const step of [-1, 5]) expect(town.order({ kind: "setTaxStep", step }, { kind: "setWageStep", step })).toEqual(["reject.town.badStep", "reject.town.badStep"]);
    expect(town.order({ kind: "setTaxStep", step: 2 }, { kind: "setWageStep", step: 2 })).toEqual([]);
  });

  it("has a text for everything it can say, in both catalogues", () => {
    const keys = ["reject.building.onePerTown", "reject.town.noRules", "reject.town.badStep", "reject.town.badOrder", "reject.town.unknownSector", "reject.town.nothingToSwitch", "report.switchedOff", "ledger.tax", "ledger.wages", "load.otherContent"];
    for (const catalogue of [textCatalogues.en, textCatalogues.ru]) expect(missingTextKeys(catalogue, keys)).toEqual([]);
  });
});
