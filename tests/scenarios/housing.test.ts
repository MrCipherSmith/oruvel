// M1-17 and the people half of M1-18: housing tiers, the larder, the warning state, falls
// and abandonment, migration and mood (PRD 7.1: FR-HOUS-01..08). The acceptance criteria of
// PRD 7.1 about houses are the tests marked "PRD 7.1".
//
// Most scenarios play the small town of town.ts under a real mission (labour, purse and
// groundwater count) whose housing stops at the second tier, as mission 1 does. Tier
// numbers in the PRD count from 1: "tier 1" is the reed shelter (index 0), "tier 2" the mud
// hut (index 1). The fall criterion names a tier-3 house; a tier-3 house needs baskets and
// a healer, which arrive with later tasks, so the fall is shown on a tier-2 house.
import { describe, expect, it } from "vitest";
import { compileContent, rawBaseContent } from "../../packages/content/src/index";
import type { MapDoc } from "../../packages/content/src/index";
import { createSim } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, demolishArea, mapFromRows, openLand, placeBuilding, placeLots, placeRoad } from "./dsl";
import {
  TICKS_PER_DAY, TICKS_PER_MONTH, TOWN, content, foundTown, goodIndex, monthStart, slotsOf, tierIndex, townOf,
} from "./town";
import type { Town } from "./town";

const housing = content.housing;
const BARLEY = goodIndex("barley");
const SHELTER = tierIndex("reed_shelter");
const HUT = tierIndex("mud_hut");
const FOOD_PER_UNIT = housing.foodResidentsPerUnitMonth;
const FAMILY = housing.migrationFamilySize;

describe("housing: data", () => {
  it("reads its numbers from data", () => {
    expect([housing.riseDelayMonths, housing.fallGraceMonths, housing.abandonMonths, housing.larderMaxMonths, FOOD_PER_UNIT, FAMILY]).toEqual([2, 3, 3, 4, 10, 4]);
    expect([SHELTER, HUT]).toEqual([0, 1]);
    expect([housing.tiers[SHELTER]?.capacity, housing.tiers[HUT]?.capacity]).toEqual([5, 8]);
    expect([housing.tiers[HUT]?.waterLevel, housing.tiers[HUT]?.foodKinds]).toEqual([1, 1]);
  });
});

/** One reading of a house right after its monthly check. */
interface Reading { month: number; tier: number; residents: number; larder: number; warning: boolean; left: number; need: string | null; rise: number }

function reading(town: Town, slot: number, month: number): Reading {
  const house = town.view.house(slot);
  if (house === null) throw new Error("not a house");
  return {
    month, tier: house.tier, residents: house.residents, larder: town.view.buildings.stock(slot, BARLEY), warning: house.warning,
    left: house.checksUntilFall, need: house.failingNeed, rise: house.riseChecks,
  };
}

describe("a town through its first year and a month (PRD 7.1)", () => {
  const town = foundTown();
  const view = town.view;
  const lots = slotsOf(view, "house_lot");
  const firstFood = new Map<number, number>();
  /** For lot 0: what the inspector's next-tier list said just before each monthly check, and what the check did. */
  const answers: { month: number; allMet: boolean; before: number; after: number; rose: boolean }[] = [];
  let moodSums = true;
  while (view.tick < monthStart("brim", 1)) {
    const tick = view.tick;
    const lot0 = lots[0] ?? -1;
    const checksLot0 = tick % TICKS_PER_MONTH === lot0 % TICKS_PER_MONTH && (view.buildings.residents[lot0] ?? 0) > 0;
    const before = checksLot0 ? view.house(lot0) : null;
    town.run(tick + 1);
    if (before !== null) {
      const after = view.house(lot0);
      answers.push({
        month: Math.floor(tick / TICKS_PER_MONTH),
        allMet: (before.nextNeeds ?? []).every((line) => line.met),
        before: before.riseChecks,
        after: after?.riseChecks ?? -1,
        rose: (after?.tier ?? 0) > before.tier,
      });
    }
    for (const slot of lots) if (!firstFood.has(slot) && view.buildings.stock(slot, BARLEY) > 0) firstFood.set(slot, view.tick);
    if (tick % TICKS_PER_DAY === 0) {
      const city = view.city();
      if (city.mood !== city.moodBase + city.moodWork + city.moodFood) moodSums = false;
    }
  }
  const rises = town.eventsOf("houseTierChanged");

  it("twelve lots stand, each with road access and well water", () => {
    expect(lots).toHaveLength(12);
    for (const slot of lots) {
      expect(view.buildings.hasRoadAccess(slot)).toBe(true);
      expect(view.house(slot)?.waterLevel).toBe(1);
    }
  });

  it("PRD 7.1: a lot with road access, well water and one food kind rises from tier 1 to tier 2 within riseDelayMonths + 1 months", () => {
    expect(firstFood.size).toBe(12);
    expect(rises).toHaveLength(12);
    for (const slot of lots) {
      const id = view.buildings.idAt(slot);
      const fed = firstFood.get(slot) ?? -1;
      const rise = rises.find((e) => e.id === id);
      expect(rise).toMatchObject({ tier: HUT, previous: SHELTER });
      const waited = (rise?.tick ?? 0) - fed;
      expect(waited).toBeGreaterThan(0);
      expect(waited).toBeLessThanOrEqual((housing.riseDelayMonths + 1) * TICKS_PER_MONTH);
      // Not sooner than the delay allows: the check that makes it rise is the second one that found food.
      expect(waited).toBeGreaterThan((housing.riseDelayMonths - 1) * TICKS_PER_MONTH);
      // Checks are staggered: a house is looked at on tick `slot` of the month.
      expect((rise?.tick ?? 0) % TICKS_PER_MONTH).toBe(slot % TICKS_PER_MONTH);
    }
    // No barley, no rise: the first harvest is cut in Sickle.
    expect(Math.min(...firstFood.values())).toBeGreaterThan(monthStart("sickle"));
    expect(Math.min(...rises.map((e) => e.tick))).toBeGreaterThan(monthStart("sickle"));
  });

  it("PRD 7.1: the inspector's next-tier list equals the core's answer at every monthly check", () => {
    expect(answers.length).toBeGreaterThanOrEqual(9);
    for (const answer of answers) {
      if (answer.allMet) expect(answer.rose || answer.after === answer.before + 1).toBe(true);
      else expect([answer.rose, answer.after]).toEqual([false, 0]);
    }
    // Both answers occur in the year: hungry months, then two fed checks and the rise.
    expect(answers.filter((a) => !a.allMet).length).toBeGreaterThanOrEqual(6);
    expect(answers.filter((a) => a.allMet).map((a) => [a.before, a.rose])).toEqual([[0, false], [1, true]]);
  });

  it("the next-tier list names what is missing, line by line", () => {
    // After the rise the next tier is the brick cottage: baskets and a healer are missing,
    // and this mission's housing stops at the mud hut.
    const house = view.house(lots[0] ?? -1);
    expect(house?.tier).toBe(HUT);
    expect(house?.needs.map((line) => [line.need, line.met])).toEqual([["need.desirability", true], ["need.water", true], ["need.food", true]]);
    const missing = (house?.nextNeeds ?? []).filter((line) => !line.met);
    expect(missing.map((line) => line.need)).toEqual(["need.tierLimit", "need.good", "need.service"]);
    expect(content.goods[missing[1]?.good ?? -1]?.id).toBe("baskets");
    expect(content.services[missing[2]?.service ?? -1]?.id).toBe("healing");
    expect(house?.riseChecks).toBe(0);
  });

  it("PRD 7.1: mood contributions sum to the displayed mood", () => {
    expect(moodSums).toBe(true);
    const city = view.city();
    expect(city.mood).toBe(city.moodBase + city.moodWork + city.moodFood);
    expect(city.moodBase).toBe(content.mood.base);
    // Everyone has barley in the larder by now.
    expect(city.moodFood).toBe(content.mood.fedBonus);
  });

  it("the workforce is the residents' share by tier, and capacity follows the tiers", () => {
    let share = 0;
    let capacity = 0;
    let residents = 0;
    for (const slot of lots) {
      const tier = housing.tiers[view.buildings.tier[slot] ?? 0];
      share += (view.buildings.residents[slot] ?? 0) * (tier?.workforcePercent ?? 0);
      capacity += tier?.capacity ?? 0;
      residents += view.buildings.residents[slot] ?? 0;
    }
    const city = view.city();
    expect([city.population, city.capacity, city.workforce]).toEqual([residents, capacity, Math.floor(share / 100)]);
    expect(capacity).toBe(12 * 8);
  });

  it("the larder is filled by the vendor up to larderMaxMonths and never beyond", () => {
    for (const slot of lots) {
      const residents = view.buildings.residents[slot] ?? 0;
      const held = view.buildings.stock(slot, BARLEY);
      expect(held).toBeLessThanOrEqual(housing.larderMaxMonths * 8);
      expect(view.house(slot)?.larder).toEqual(held === 0 ? [] : [{ good: BARLEY, monthsTenths: Math.floor((held * 10) / residents) }]);
    }
  });

  // From here on the town loses its food stall, in the second month of the second year.
  const start = view.tick;
  const stallAt = [TOWN.stall[0], TOWN.stall[1]] as const;

  /** Plays a fork month by month and reads lot 0 after each of its checks. `onWarning` runs once, right after the first check that warns. */
  function watchLot0(fork: Town, months: number, onWarning: () => void): Reading[] {
    const readings: Reading[] = [];
    let warned = false;
    for (let m = 1; m <= months; m++) {
      fork.run(start + m * TICKS_PER_MONTH + (lots[0] ?? 0) + 1);
      const now = reading(fork, lots[0] ?? -1, m);
      readings.push(now);
      if (now.warning && !warned) {
        warned = true;
        onWarning();
      }
    }
    return readings;
  }

  it("PRD 7.1: with its only food source gone a house warns at the next check that finds the larder empty and falls after exactly fallGraceMonths checks", () => {
    const fork = town.fork();
    expect(fork.sim.hash()).toBe(town.sim.hash());
    expect(fork.order(demolishArea(stallAt[0], stallAt[1], stallAt[0], stallAt[1]))).toEqual([]);
    const readings = watchLot0(fork, 8, () => undefined);
    const first = readings.findIndex((r) => r.warning);
    expect(first).toBeGreaterThan(0);
    // The larder runs down by what the residents eat: one resident-month each, every month.
    for (let i = 1; i <= first; i++) {
      const previous = readings[i - 1] as Reading;
      const now = readings[i] as Reading;
      if (now.warning) continue;
      expect(now.larder).toBe(Math.max(0, previous.larder - now.residents));
    }
    // The check before the warning still found food; this one found none.
    expect(readings[first - 1]).toMatchObject({ tier: HUT, warning: false });
    expect(readings[first]).toMatchObject({ tier: HUT, warning: true, left: housing.fallGraceMonths - 1, need: "need.food", larder: 0, rise: 0 });
    expect(readings[first + 1]).toMatchObject({ tier: HUT, warning: true, left: housing.fallGraceMonths - 2 });
    // The third failing check is the fall.
    expect(housing.fallGraceMonths).toBe(3);
    expect(readings[first + 2]).toMatchObject({ tier: SHELTER, warning: false, left: 0, need: null });
    const id = fork.view.buildings.idAt(lots[0] ?? -1);
    const fall = fork.eventsOf("houseTierChanged").filter((e) => e.id === id);
    expect(fall).toHaveLength(1);
    expect(fall[0]).toMatchObject({ tier: SHELTER, previous: HUT, tick: start + (first + 3) * TICKS_PER_MONTH + (lots[0] ?? 0) });
    // Residents beyond the lower tier's room leave on the fall, as one family walking out; the lot stays.
    const left = fork.eventsOf("residentsChanged").filter((e) => e.id === id && e.change < 0);
    expect(left).toEqual([{ kind: "residentsChanged", id, residents: 5, change: -3, cause: "leftFall", tick: fall[0]?.tick }]);
    const leaving = fork.eventsOf("walkerSpawned").filter((e) => e.tick === fall[0]?.tick && content.walkers.kinds[e.walker]?.id === "leaving_family");
    expect(leaving).toHaveLength(1);
    expect(readings[first + 2]?.residents).toBe(5);
    expect(fork.view.buildings.alive[lots[0] ?? -1]).toBe(1);
    // A reed shelter asks for nothing, so there is no second fall.
    expect(readings.slice(first + 3).every((r) => r.tier === SHELTER && !r.warning)).toBe(true);
  });

  it("PRD 7.1: restoring food during the grace period cancels the fall", () => {
    const fork = town.fork();
    fork.order(demolishArea(stallAt[0], stallAt[1], stallAt[0], stallAt[1]));
    const readings = watchLot0(fork, 8, () => {
      // A new stall on the old spot: its buyer fetches from the granary and its vendor makes the round.
      expect(fork.order(placeBuilding("food_stall", stallAt[0], stallAt[1]))).toEqual([]);
    });
    const first = readings.findIndex((r) => r.warning);
    expect(readings[first]).toMatchObject({ warning: true, left: housing.fallGraceMonths - 1 });
    expect(readings[first + 1]).toMatchObject({ tier: HUT, warning: false, left: 0, need: null });
    expect(readings[first + 1]?.larder).toBeGreaterThan(0);
    expect(readings[first + 2]).toMatchObject({ tier: HUT, warning: false });
    const id = fork.view.buildings.idAt(lots[0] ?? -1);
    expect(fork.eventsOf("houseTierChanged").filter((e) => e.id === id)).toEqual([]);
  });
});

describe("abandonment (FR-HOUS-08)", () => {
  it("with neither water nor food for abandonMonths the residents leave, and the vacant lot is kept", () => {
    const town = townOf(createSim(content, openLand(14, 8), SANDBOX_MISSION, 6));
    town.order(placeRoad("road_dirt", [0, 4], [13, 4]), placeLots("house_lot", 4, 2, 5, 3));
    town.run(TICKS_PER_DAY * 5);
    const lot = slotsOf(town.view, "house_lot")[0] ?? -1;
    const id = town.view.buildings.idAt(lot);
    expect(town.view.house(lot)).toMatchObject({ tier: SHELTER, residents: 5, waterLevel: 0, larder: [] });
    // Its checks fall on tick `lot` of each month; the family came after the first one.
    town.run(TICKS_PER_MONTH * housing.abandonMonths + lot);
    expect(town.eventsOf("houseAbandoned")).toEqual([]);
    expect(town.view.buildings.residents[lot]).toBe(5);
    town.run(TICKS_PER_MONTH * housing.abandonMonths + lot + 1);
    expect(town.eventsOf("houseAbandoned")).toEqual([{ kind: "houseAbandoned", id, tick: TICKS_PER_MONTH * housing.abandonMonths + lot }]);
    expect(town.view.house(lot)).toMatchObject({ tier: SHELTER, residents: 0, warning: false });
    expect(town.view.buildings.alive[lot]).toBe(1);
    expect(town.view.buildings.count).toBe(1);
    // They walk out of the valley as one family.
    const leaving = town.view.walkers;
    expect(leaving.count).toBe(1);
    expect(content.walkers.kinds[leaving.kind[0] ?? -1]?.id).toBe("leaving_family");
    expect(leaving.amount[0]).toBe(5);
    town.run(town.view.tick + 400);
    expect(leaving.count).toBe(0);
    // The lot is vacant, not gone: the next month's families move in again.
    town.run(TICKS_PER_MONTH * (housing.abandonMonths + 1) + TICKS_PER_DAY * 5);
    expect(town.view.buildings.residents[lot]).toBe(5);
  });
});

describe("migration (FR-HOUS-02)", () => {
  const entryMap = (): MapDoc => ({ ...openLand(16, 10), entry: { x: 15, y: 9 }, exit: { x: 0, y: 9 } });

  it("families walk in from the map's entry point, one a day, and settle the lot with the lowest slot first", () => {
    const town = townOf(createSim(content, entryMap(), SANDBOX_MISSION, 6));
    expect([town.view.entryTile, town.view.exitTile]).toEqual([9 * 16 + 15, 9 * 16 + 0]);
    town.order(placeRoad("road_dirt", [0, 4], [15, 4]), placeLots("house_lot", 2, 2, 9, 3));
    town.run(TICKS_PER_DAY * 12);
    const families = town.eventsOf("walkerSpawned").filter((e) => content.walkers.kinds[e.walker]?.id === "migrant_family");
    // An empty town has the base mood, 65: three families in the first month (see the next test).
    expect(families.map((e) => [e.tick, e.x, e.y])).toEqual([[0, 15, 9], [TICKS_PER_DAY, 15, 9], [2 * TICKS_PER_DAY, 15, 9]]);
    const lots = slotsOf(town.view, "house_lot");
    // A family is four; the second fills the last place of the first lot.
    expect(lots.map((slot) => town.view.buildings.residents[slot])).toEqual([5, 4, 0, 0]);
    const settled = town.eventsOf("residentsChanged");
    expect(settled.map((e) => e.change)).toEqual([FAMILY, 1, FAMILY]);
    // They walked: nobody is there before the way from the corner is walked.
    expect(settled[0]?.tick).toBeGreaterThan(10 * content.walkers.ticksPerTile);
    expect(town.view.city().familiesDue).toBe(0);
  });

  it("the number of families a month follows the mood, from one at the lowest mood to maxFamiliesPerMonth at 100, and never exceeds the room", () => {
    expect([housing.migrationMinMood, housing.migrationMaxFamiliesPerMonth]).toEqual([40, 6]);
    const familiesIn = (town: Town, days: number): number => {
      town.run(TICKS_PER_DAY * days);
      return town.eventsOf("walkerSpawned").filter((e) => content.walkers.kinds[e.walker]?.id === "migrant_family").length;
    };
    const lay = (town: Town, lots: number, ...more: Parameters<Town["order"]>): void => {
      town.order(placeRoad("road_dirt", [0, 4], [15, 4]), placeLots("house_lot", 0, 2, lots * 2 - 1, 3), ...more);
    };
    // An empty town has the base mood: 65, which is 1 + floor(5 x 25 / 60) = 3 families in
    // the first month. After that the mood of its people counts. Two wells reach every lot,
    // so the part for water is 0 in the first two towns.
    const wells = [placeBuilding("well", 2, 5), placeBuilding("well", 9, 5)];
    // A town with work for everyone (+15) and no food (-10): mood 70, 1 + floor(5 x 30 / 60) = 3.
    const working = townOf(createSim(content, entryMap(), SANDBOX_MISSION, 6));
    lay(working, 6, placeBuilding("granary", 13, 5), ...wells);
    working.run(TICKS_PER_DAY * 30);
    expect(working.view.city()).toMatchObject({ mood: 70, moodWork: content.mood.employedBonus, moodFood: content.mood.hungryPenalty, moodWater: 0 });
    expect(familiesIn(working, 47)).toBe(3 + 3);
    // A town with no jobs at all (-10) and no food (-10): mood 45, 1 + floor(5 x 5 / 60) = 1.
    const idle = townOf(createSim(content, entryMap(), SANDBOX_MISSION, 6));
    lay(idle, 6, ...wells);
    idle.run(TICKS_PER_DAY * 30);
    expect(idle.view.city()).toMatchObject({ mood: 45, moodWork: content.mood.idlePenalty, moodFood: content.mood.hungryPenalty, moodWater: 0 });
    expect(familiesIn(idle, 47)).toBe(3 + 1);
    // Room for five: two families (four and one), whatever the mood allows.
    const small = townOf(createSim(content, entryMap(), SANDBOX_MISSION, 6));
    lay(small, 1);
    expect(familiesIn(small, 23)).toBe(2);
    expect(small.view.city()).toMatchObject({ population: 5, vacancy: 0 });
  });

  it("below the lowest mood nobody comes", () => {
    const economy = rawBaseContent.economy as { mood: { base: number } };
    const gloomy = compileContent({ ...rawBaseContent, economy: { ...economy, mood: { ...economy.mood, base: 30, dryPenalty: -10 } } });
    const town = townOf(createSim(gloomy, entryMap(), SANDBOX_MISSION, 6));
    town.order(placeRoad("road_dirt", [0, 4], [15, 4]), placeLots("house_lot", 2, 2, 9, 3));
    town.run(TICKS_PER_MONTH * 2);
    expect(town.view.city()).toMatchObject({ mood: 30, population: 0 });
    expect(town.eventsOf("walkerSpawned")).toEqual([]);
  });

  it("D-4, FR-HOUS-10: houses without water pull the mood down by the share of residents in them, and nobody is sent into a town that is all dry and unfed", () => {
    const mood = content.mood;
    expect(mood.dryPenalty).toBe(-45);
    // The three parts at their worst bring the base to the bottom of the scale; at their best they reach its top.
    expect(mood.base + mood.idlePenalty + mood.hungryPenalty + mood.dryPenalty).toBe(0);
    expect(mood.base + mood.employedBonus + mood.fedBonus).toBe(100);
    const families = (town: Town): number => town.eventsOf("walkerSpawned").filter((e) => content.walkers.kinds[e.walker]?.id === "migrant_family").length;
    const street = [placeRoad("road_dirt", [0, 4], [15, 4]), placeLots("house_lot", 0, 2, 11, 3), placeBuilding("granary", 13, 5)];

    // No well: every resident is dry. With work for all and no food the town stands at 65 + 15 - 10 - 45 = 25.
    const dry = townOf(createSim(content, entryMap(), SANDBOX_MISSION, 6));
    dry.order(...street);
    dry.run(TICKS_PER_DAY * 30);
    const city = dry.view.city();
    // Three families: four, one more for the first lot's last place, and four.
    expect(city).toMatchObject({ population: 9, dryResidents: 9, fedResidents: 0, mood: 25, moodWater: mood.dryPenalty });
    expect(city.mood).toBe(city.moodBase + city.moodWork + city.moodFood + city.moodWater);
    expect(city.mood).toBeLessThan(housing.migrationMinMood);
    // The three families of the first month came to an empty town; after them nobody is sent.
    dry.run(TICKS_PER_MONTH * 3 - 1);
    expect(families(dry)).toBe(3);

    // One well that reaches the lots at columns 0..7. Families fill the lots from the west,
    // so by the third month the watered lots are full and the last families live dry.
    const partly = townOf(createSim(content, entryMap(), SANDBOX_MISSION, 6));
    partly.order(...street, placeBuilding("well", 2, 5));
    partly.run(TICKS_PER_MONTH * 3 - 1);
    const part = partly.view.city();
    const lots = slotsOf(partly.view, "house_lot");
    const dryResidents = lots.reduce((sum, slot) => sum + ((partly.view.house(slot)?.waterLevel ?? 0) === 0 ? (partly.view.buildings.residents[slot] ?? 0) : 0), 0);
    expect(dryResidents).toBeGreaterThan(0);
    expect(dryResidents).toBeLessThan(part.population);
    expect(part.dryResidents).toBe(dryResidents);
    // Rounded toward zero, in one division.
    expect(part.moodWater).toBe(-Math.floor((-mood.dryPenalty * dryResidents) / part.population));
    expect(part.mood).toBe(part.moodBase + part.moodWork + part.moodFood + part.moodWater);

    // The same town with wells for every lot reads exactly as it did before water counted: 70.
    const watered = townOf(createSim(content, entryMap(), SANDBOX_MISSION, 6));
    watered.order(...street, placeBuilding("well", 2, 5), placeBuilding("well", 9, 5));
    watered.run(TICKS_PER_DAY * 30);
    expect(watered.view.city()).toMatchObject({ dryResidents: 0, mood: 70, moodWater: 0 });
    // The second month's families are already walking in.
    expect(watered.view.city().population).toBeGreaterThan(9);
    watered.run(TICKS_PER_MONTH * 3 - 1);
    expect(families(watered)).toBe(3 + 3 + 3);
  });

  it("a lot no family can reach says so, and the families go to the next lot", () => {
    // Rock walls off the north-east corner; the lot inside has a road of its own.
    const map: MapDoc = { ...mapFromRows("walled-corner", [
      "..........#...",
      "..........#...",
      "..........#...",
      "..........####",
      "..............",
      "..............",
      "..............",
      "..............",
    ]), entry: { x: 0, y: 7 } };
    const town = townOf(createSim(content, map, SANDBOX_MISSION, 6));
    expect(town.order(
      placeRoad("road_dirt", [11, 2], [13, 2]), placeBuilding("house_lot", 11, 0),
      placeRoad("road_dirt", [0, 6], [8, 6]), placeBuilding("house_lot", 4, 4),
    )).toEqual([]);
    const [walled, open] = slotsOf(town.view, "house_lot") as [number, number];
    town.run(TICKS_PER_DAY * 10);
    expect(town.view.buildings.hasRoadAccess(walled)).toBe(true);
    expect(town.view.buildings.residents[walled]).toBe(0);
    expect(town.view.buildings.arriving[walled]).toBe(0);
    expect(town.view.buildings.report(walled)).toBe("report.route.none");
    expect(town.view.buildings.residents[open]).toBe(5);
    expect(town.view.buildings.report(open)).toBeNull();
  });
});
