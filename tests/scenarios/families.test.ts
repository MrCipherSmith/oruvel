// Families and ages in a town (decision D_families_and_ages; rule in sim-core systems/families; docs/planning/
// families-and-ages.md): when the offer stands and what taking it on changes, that ages and residents never part, who
// is born, who takes leave and who does not, who looks for a home and who gives up, that the forecast is true,
// and that a town without the rule, a save and a replay hold what they held.
import { describe, expect, it } from "vitest";
import type { ContentDb, MissionSpec } from "../../packages/content/src/index";
import { LIFE_YEARS } from "../../packages/content/src/index";
import { createSim, loadSim, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import type { Command, FamiliesAnswer, SaveDoc } from "../../packages/sim-core/src/index";
import { placeBuilding, placeLots } from "./dsl";
import { AT, content2, fillGranary, mission2, playMonths, purseTown, quiet2, shipped2, slotOf2 } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, content as set1, foundTown, slotsOf, tierIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const RAISE: Command = { kind: "raiseFamilies" };
const rules = content2.families;
if (rules === null) throw new Error("mission 2 has no data/families.json");
/** The offer stands after one year instead of twelve, so that a scenario need not play twelve. */
const soon: ContentDb = { ...quiet2, missions: [{ ...shipped2, families: { from: "offer", afterYears: 1 } }] };
const HUT = tierIndex("mud_hut");
const PLACES = quiet2.housing.tiers[HUT]?.capacity ?? 0;
const nextYear = (town: Town): number => (Math.floor(town.view.tick / TICKS_PER_YEAR) + 1) * TICKS_PER_YEAR;

/** The town of purse-town.ts in its second year: huts only, full, the granary filled every month. */
function standing(db: ContentDb = soon, more: object = {}): Town {
  const town = purseTown({ maxHousingTier: HUT, ...more }, {}, 11, db);
  playMonths(town, MONTHS.length + 2);
  return town;
}
const families = (town: Town): FamiliesAnswer => town.view.families() as FamiliesAnswer;
const people = (town: Town): number => families(town).children + families(town).grown + families(town).old;
function raised(more: object = {}): Town {
  const town = standing(soon, more);
  expect(town.order(RAISE)).toEqual([]);
  return town;
}

type Ages = Readonly<Record<number, number>>;
/** The town again with the houses' people as `of` says, by year of life; null leaves a house as it is. Residents follow. */
function peopled(town: Town, of: (house: number) => Ages | null, change: (doc: SaveDoc) => void = () => undefined): Town {
  const doc = town.sim.serialize();
  const { ages } = doc.systems.families;
  const cells = Array.from(ages.slots, (slot, i) => [slot, ages.columns[i] as number, ages.values[i] as number] as const);
  const houses = slotsOf(town.view, "house_lot");
  const residents = doc.buildings.columns["residents"] as Uint16Array;
  const out = houses.flatMap((slot, k) => {
    const given = of(k);
    if (given === null) return cells.filter((cell) => cell[0] === slot);
    residents[slot] = Object.values(given).reduce((sum, count) => sum + count, 0);
    return Object.entries(given).map(([age, count]) => [slot, Number(age), count] as const);
  }).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  doc.systems.families.ages = {
    width: ages.width, slots: Int32Array.from(out, (cell) => cell[0]), columns: Uint8Array.from(out, (cell) => cell[1]), values: Uint16Array.from(out, (cell) => cell[2]),
  };
  change(doc);
  return townOf(loadSim(soon, doc), soon);
}

describe("the offer", () => {
  it("stands once the years are over, and is taken once", () => {
    const town = purseTown({ maxHousingTier: HUT }, {}, 11, soon);
    playMonths(town, 2);
    expect(families(town)).toMatchObject({ stage: "later", sinceYear: 0, hands: null, seekers: 0 });
    expect(town.order(RAISE)).toEqual(["reject.families.notYet"]);
    // The first tick of the second year; the mission begins in the third month of the first.
    while (town.view.date().yearIndex < 1) playMonths(town, 1);
    expect(families(town).stage).toBe("open");
    expect(town.order(RAISE)).toEqual([]);
    expect(town.eventsOf("familiesBegan")).toMatchObject([{ year: 2, residents: town.view.city().population }]);
    expect(families(town)).toMatchObject({ stage: "on", sinceYear: 2, firstBorn: false });
    expect(town.order(RAISE)).toEqual(["reject.families.already"]);
  });

  it("stands after twelve years in the shipped mission 2, and at once in a town that is won and governed on", () => {
    expect(shipped2.families).toEqual({ from: "offer", afterYears: 12 });
    const town = purseTown({ maxHousingTier: HUT, goals: [{ kind: "population", atLeast: 20 }] });
    while (town.view.mission.status === "playing") playMonths(town, 1);
    expect(town.order(RAISE)).toEqual(["reject.families.notYet"]);
    const left = town.fork();
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" }, RAISE)).toEqual([]);
    expect(left.order({ kind: "continueMission", choice: "moveOn" }, RAISE)).toEqual([]);
    expect([town.view.mission.status, left.view.mission.status]).toEqual(["governing", "governing"]);
  });

  it("is made to nobody in mission 1", () => {
    const town = foundTown();
    expect([set1.families, town.view.families(), town.view.houseFamily(0), town.order(RAISE)]).toEqual([null, null, null, ["reject.families.none"]]);
  });

  it("leaves the hands of the first day as they were, in towns of many sizes", () => {
    const town = standing();
    for (let lots = 0; lots < 6; lots++) {
      const before = town.view.city().workforce;
      const taken = town.fork();
      expect(taken.order(RAISE)).toEqual([]);
      expect(Math.abs(taken.view.city().workforce - before)).toBeLessThanOrEqual(Math.max(1, before * 0.02));
      expect(people(taken)).toBe(town.view.city().population);
      const [x, y] = [AT.lots[0] + 2 * lots, 5];
      expect(town.order({ kind: "demolishArea", x0: x, y0: y, x1: x + 1, y1: y + 1 })).toEqual([]);
    }
  });

  it("a mission that says so has the rule from its first day, and every newcomer an age", () => {
    const db: ContentDb = { ...quiet2, missions: [{ ...shipped2, families: { from: "founding", afterYears: 0 } }] };
    const town = purseTown({ maxHousingTier: HUT, families: { from: "founding", afterYears: 0 } }, {}, 11, db);
    expect(families(town)).toMatchObject({ stage: "on", sinceYear: 1 });
    playMonths(town, 5);
    expect(people(town)).toBe(town.view.city().population);
    expect(families(town).children).toBeGreaterThan(0);
  });
});

describe("a town that does not raise its own", () => {
  it("is to the last bit the town it would be if nobody had thought of the rule", () => {
    const none: ContentDb = { ...soon, families: null, missions: [{ ...shipped2, families: null }] };
    const [offered, never] = [standing(soon), standing(none)];
    expect(families(offered).stage).toBe("open");
    expect(never.view.families()).toBeNull();
    expect(offered.sim.hash()).toBe(never.sim.hash());
    const { systems } = offered.sim.serialize();
    expect([systems.families.ages.slots.length, systems.families.chance]).toEqual([0, new Uint32Array(4)]);
  });
});

describe("births and farewells", () => {
  it("children are born where there is water and food, the first is told by itself, and ages and residents never part", () => {
    const town = raised();
    // town.run checks "the ages of a house are its residents" once a day (Sim.debugCheck).
    playMonths(town, 3 * MONTHS.length);
    const born = town.eventsOf("childBorn");
    expect(born.length).toBeGreaterThan(3);
    expect(born.map(({ first }) => first)).toEqual(born.map((_, i) => i === 0));
    expect(families(town).firstBorn).toBe(true);
    expect(people(town)).toBe(town.view.city().population);
    // A birth is no arrival and a farewell no family that fled.
    const moved = town.eventsOf("residentsChanged").filter(({ cause }) => cause !== undefined && cause !== "leftFall");
    expect(moved).toEqual([]);
  });

  it("none are born in a dry house, and the view says why", () => {
    const town = raised();
    expect(town.order(...AT.wells.map(([x, y]): Command => ({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y })))).toEqual([]);
    const homes = slotsOf(town.view, "house_lot").filter((slot) => town.view.houseFamily(slot) !== null);
    expect(homes.length).toBeGreaterThan(0);
    for (const slot of homes) expect(town.view.houseFamily(slot)?.hold).toBe("dry");
    playMonths(town, 4);
    expect(town.eventsOf("childBorn")).toEqual([]);
  });

  it("nor in a hungry one, nor in a sick one", () => {
    const hungry = peopled(raised(), () => null, (doc) => { for (const table of [doc.stores.stock]) { table.slots = new Int32Array(0); table.columns = new Uint8Array(0); table.values = new Uint16Array(0); } });
    const [slot] = slotsOf(hungry.view, "house_lot") as [number];
    expect(hungry.view.houseFamily(slot)?.hold).toBe("hungry");
    hungry.run(hungry.view.tick + TICKS_PER_MONTH);
    expect(hungry.eventsOf("childBorn").filter(({ id }) => hungry.view.buildings.slotOf(id) === slot)).toEqual([]);
    const sick = peopled(raised(), () => null, (doc) => { (doc.buildings.columns["sickDays"] as Uint8Array)[slot] = 20; });
    expect(sick.view.houseFamily(slot)?.hold).toBe("sick");
  });

  it("only the old take leave: nobody in a town of grown people and children, hungry as it may be", () => {
    const young = peopled(raised(), () => ({ 2: 2, 10: PLACES - 2 }));
    young.run(nextYear(young) + 2 * TICKS_PER_YEAR + 1);
    expect(young.eventsOf("familiesYear").map(({ farewells }) => farewells)).toEqual([0, 0, 0]);
    expect(families(young).thisYear.farewells).toBe(0);
    const old = peopled(raised(), () => ({ 2: 1, 40: PLACES - 1 }));
    playMonths(old, MONTHS.length);
    const { lastYear, thisYear } = families(old);
    expect(lastYear.farewells + thisYear.farewells).toBeGreaterThan(10);
    // The last who could look after a child stays.
    for (const slot of slotsOf(old.view, "house_lot")) {
      const home = old.view.houseFamily(slot);
      if (home !== null) expect(home.grown + home.old).toBeGreaterThan(0);
    }
  });
});

describe("what a child eats", () => {
  const FILLED = 20;
  it("is the share of the data: the shelves of a house with children fall more slowly", () => {
    const eaten = (ages: Ages): number => {
      // No stall, and nobody of it on the road any more: nothing is brought in the month that is looked at.
      const still = raised();
      const [x, y] = AT.stall;
      expect(still.order({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y })).toEqual([]);
      still.run((Math.floor(still.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH);
      const homes = new Set(slotsOf(still.view, "house_lot"));
      const isFood = (column: number | undefined): boolean => soon.goods[column ?? -1]?.category === "food";
      const town = peopled(still, () => ages, (doc) => {
        const { slots, columns, values } = doc.stores.stock;
        for (let i = 0; i < slots.length; i++) if (homes.has(slots[i] as number) && isFood(columns[i])) values[i] = FILLED;
      });
      const shelves = (): number => {
        const { slots, columns, values } = town.sim.serialize().stores.stock;
        return Array.from(slots).reduce((sum, slot, i) => sum + (homes.has(slot) && isFood(columns[i]) ? (values[i] as number) : 0), 0);
      };
      const before = shelves();
      town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH);
      // Only the houses whose shelves were not bare hold anything to look at.
      return (before - shelves()) / (before / FILLED);
    };
    expect(eaten({ 20: 8 })).toBe(8);
    expect(eaten({ 2: 4, 20: 4 })).toBe(4 + (4 * rules.childEats) / 100);
  });
});

describe("a home of one's own", () => {
  /** Shelters, which neither rise nor fall: all of them full, and the first one with four young people too many. */
  const SHELTER = 0;
  const FULL = quiet2.housing.tiers[SHELTER]?.capacity ?? 0;
  const crowded = (): Town => peopled(raised({ maxHousingTier: SHELTER }), (house) => (house === 0 ? { 8: 4, 20: FULL } : { 20: FULL }));

  it("who has no place looks for one from the turn of the year on, has a whole year, and then goes down the river", () => {
    const town = crowded();
    playMonths(town, 1);
    expect(families(town).seekers).toBe(0);
    town.run(nextYear(town) + 1);
    const { seekers, seekersFrom } = families(town);
    expect(seekers).toBe(4);
    expect(town.view.buildings.slotOf(seekersFrom[0]?.id ?? -1)).toBe(slotsOf(town.view, "house_lot")[0]);
    const turned = town.view.tick;
    while (town.view.tick < turned + TICKS_PER_YEAR - TICKS_PER_DAY) playMonths(town, 1);
    const gone = town.eventsOf("youngGone");
    expect(gone.length).toBeGreaterThan(0);
    for (const { tick } of gone) expect(tick).toBe(turned - 1 + TICKS_PER_YEAR);
    expect(families(town).lastYear.gone).toBe(gone.reduce((sum, { people: went }) => sum + went, 0));
  });

  it("a free lot is theirs before any newcomer's, two a day", () => {
    const town = crowded();
    town.run(nextYear(town) + 1);
    const { seekers } = families(town);
    // The last lot of the lower row is cleared and marked anew: water reaches it.
    const [x, y] = [AT.lots[1] - 1, 8];
    expect(town.order({ kind: "demolishArea", x0: x, y0: y, x1: x + 1, y1: y + 1 }, placeLots("house_lot", x, y, x + 1, y + 1))).toEqual([]);
    town.run(town.view.tick + 2 * TICKS_PER_DAY);
    const settled = town.eventsOf("youngSettled");
    expect(settled.length).toBeGreaterThan(0);
    for (const move of settled) expect(move.people).toBeLessThanOrEqual(2);
    expect(town.view.buildings.slotOf(settled[0]?.to ?? -1)).toBe(slotOf2(town, [x, y]));
    expect(families(town).seekers).toBeLessThan(seekers);
    expect(families(town).thisYear.settled).toBe(settled.reduce((sum, { people: went }) => sum + went, 0));
  });
});

describe("the forecast", () => {
  it("the children named a year ahead come of age, and the hands go where the page says while nobody comes or goes", () => {
    // Nobody can come or be born: the houses are full of children, and nobody is old enough to take leave.
    const town = peopled(raised(), (house) => ({ [house % 2 === 0 ? 5 : 4]: 3, 20: PLACES - 3 }));
    const { comingOfAge, hands } = families(town);
    expect(comingOfAge).toEqual([slotsOf(town.view, "house_lot").length / 2 * 3, slotsOf(town.view, "house_lot").length / 2 * 3]);
    expect(hands?.[0]).toBe(town.view.city().workforce);
    fillGranary(town);
    town.run(nextYear(town) + 1);
    expect(town.eventsOf("familiesYear")[0]?.grown).toBe(comingOfAge[0]);
    expect(families(town).thisYear.grown).toBe(comingOfAge[0]);
  });

  it("the hands never leave the bounds of the data", () => {
    const [children, grown] = [peopled(raised(), () => ({ 1: PLACES - 1, 20: 1 })), peopled(raised(), () => ({ 20: PLACES }))];
    const today = (PLACES * slotsOf(grown.view, "house_lot").length * (quiet2.housing.tiers[HUT]?.workforcePercent ?? 0)) / 100;
    expect(children.view.city().workforce).toBe(Math.trunc((Math.trunc(today) * rules.handsLow) / 100));
    expect(grown.view.city().workforce).toBe(Math.trunc((Math.trunc(today) * rules.handsHigh) / 100));
  });
});

describe("the first child's name", () => {
  // A life of a few years, so that a whole thread is played: grown at 2, old at 4.
  const short: ContentDb = { ...soon, families: { ...rules, grownAt: 2, seekYears: 1, youngUntil: 3, oldAt: 4 } };
  const NAME = (choice: number): Command => ({ kind: "nameFirstChild", choice });
  const steps = (town: Town): string[] => town.eventsOf("firstChild").map(({ step }) => step);
  /** Raised, and played until the first child is born. */
  const withChild = (db: ContentDb = soon): Town => {
    const town = standing(db);
    expect(town.order(NAME(0))).toEqual(["reject.families.noName"]);
    expect(town.order(RAISE)).toEqual([]);
    expect(families(town).first).toBeNull();
    while (town.eventsOf("childBorn").length === 0) playMonths(town, 1);
    return town;
  };
  const town = withChild();

  it("is one of three different ones, given once", () => {
    const offered = families(town).first?.offered ?? [];
    expect(new Set(offered).size).toBe(3);
    expect(town.eventsOf("childBorn")[0]).toMatchObject({ first: true, named: true });
    const one = town.fork();
    expect(one.order(NAME(2))).toEqual([]);
    expect(families(one).first).toEqual({ nameKey: offered[2], offered: [] });
    expect(steps(one)).toEqual(["named"]);
    expect(one.order(NAME(0))).toEqual(["reject.families.noName"]);
    expect(one.fork().sim.hash()).toBe(one.sim.hash());
    expect(families(one.fork()).first?.nameKey).toBe(offered[2]);
  });

  it("is chosen by the family when the steward says so, and after a whole year without an answer", () => {
    const [asked, silent] = [town.fork(), town.fork()];
    expect(asked.order(NAME(3))).toEqual([]);
    silent.run(nextYear(silent) + TICKS_PER_DAY);
    expect(steps(silent)).toEqual([]);
    silent.run(nextYear(silent) + TICKS_PER_DAY);
    expect([steps(asked), steps(silent)]).toEqual([["namedByFamily"], ["namedByFamily"]]);
    expect(families(silent).first).toEqual(families(asked).first);
  });

  it("changes nothing in the town but the name", () => {
    const [named, not] = [town.fork(), town.fork()];
    expect(named.order(NAME(0))).toEqual([]);
    for (const one of [named, not]) one.run(town.view.tick + 3 * TICKS_PER_MONTH);
    const but = (one: Town): unknown => { const doc = one.sim.serialize(); return { ...doc, systems: { ...doc.systems, families: null } }; };
    expect(but(named)).toEqual(but(not));
  });

  it("goes with its year: grown, old, and at the end in the town's cord or down the river, each told once", () => {
    const life = withChild(short);
    expect(life.order(NAME(1))).toEqual([]);
    for (let year = 0; year < 4; year++) playMonths(life, MONTHS.length);
    const told = steps(life);
    expect(told.filter((step) => step !== "home")).toEqual(["named", "grown", "old"]);
    expect(new Set(told).size).toBe(told.length);
    // Nobody of that year is left: only the grown stay.
    const alone = (farewells: number): Town => {
      const doc = life.sim.serialize();
      const { ages, names, numbers } = doc.systems.families;
      for (let i = 0; i < ages.columns.length; i++) ages.columns[i] = 3;
      const merged = new Map<number, number>();
      ages.slots.forEach((slot, i) => merged.set(slot, (merged.get(slot) ?? 0) + (ages.values[i] as number)));
      doc.systems.families.ages = { width: ages.width, slots: Int32Array.from(merged.keys()), columns: new Uint8Array(merged.size).fill(1), values: Uint16Array.from(merged.values()) };
      numbers[names.indexOf("farewells")] = farewells;
      const left = townOf(loadSim(short, doc), short);
      left.run(nextYear(left) + TICKS_PER_DAY);
      return left;
    };
    expect([steps(alone(2)), steps(alone(0))]).toEqual([["cord"], ["away"]]);
  });

  it("comes to a town whose first child was born before there were names with the next one", () => {
    const doc = town.sim.serialize();
    const saved = doc.systems.families;
    const kept = saved.names.indexOf("firstYear");
    saved.names.length = kept;
    saved.numbers = saved.numbers.slice(0, kept);
    const old = townOf(loadSim(soon, doc), soon);
    expect(families(old).first).toBeNull();
    while (old.eventsOf("childBorn").length === 0) playMonths(old, 1);
    expect(old.eventsOf("childBorn")[0]).toMatchObject({ first: false, named: true });
    expect(old.order(NAME(0))).toEqual([]);
  });
});

describe("the town's cord", () => {
  it("has its first length after a year, one more every so many years, and no more than four", () => {
    const quick: ContentDb = { ...soon, families: { ...rules, cordYears: 1 } };
    const slow: ContentDb = { ...soon, families: { ...rules, cordYears: 2 } };
    const town = raised();
    expect(families(town).cord).toBe(0);
    const seen: number[][] = [];
    for (let year = 1; year <= 6; year++) {
      town.run(nextYear(town));
      const doc = town.sim.serialize();
      seen.push([soon, slow, quick].map((db) => families(townOf(loadSim(db, doc), db)).cord));
    }
    expect(seen).toEqual([[1, 1, 1], [1, 1, 2], [1, 2, 3], [1, 2, 4], [1, 3, 4], [1, 3, 4]]);
  });
});

describe("saves and replays", () => {
  it("a save in the middle of a year changes nothing", () => {
    const town = raised();
    playMonths(town, 7);
    const again = town.fork();
    expect(again.sim.hash()).toBe(town.sim.hash());
    for (const one of [town, again]) one.run(town.view.tick > again.view.tick ? town.view.tick : nextYear(again) + TICKS_PER_MONTH);
    expect(again.sim.hash()).toBe(town.sim.hash());
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("the same orders give the same town, with the yes among them", () => {
    const def = mission2({ families: shipped2.families });
    const map = valley(34, 6, 14);
    const sim = createSim(soon, map, def, 5);
    for (const order of [placeBuilding("well", 26, 4), placeLots("house_lot", 20, 5, 31, 6)]) sim.enqueue(order);
    while (sim.view.tick < TICKS_PER_YEAR + TICKS_PER_DAY) sim.step();
    sim.enqueue(RAISE);
    expect(sim.step().rejected).toEqual([]);
    for (let i = 0; i < TICKS_PER_MONTH; i++) sim.step();
    const replay = recordReplay(sim, [{ tick: sim.view.tick, hash: sim.hash() }]);
    expect(runReplay(soon, map, def, replay)).toMatchObject({ ok: true });
  });

  it("a number a save does not have is 0; what does not fit is refused", () => {
    const town = raised();
    type Saved = SaveDoc["systems"]["families"];
    const reread = (change: (saved: Saved) => void, db: ContentDb = soon): Town["sim"] => {
      const doc = town.sim.serialize();
      change(doc.systems.families);
      return loadSim(db, doc);
    };
    const add = (value: number) => (saved: Saved): void => { saved.names.push("songs"); saved.numbers = Int32Array.of(...saved.numbers, value); };
    expect(reread(add(0)).hash()).toBe(town.sim.hash());
    expect(() => reread(add(1))).toThrow("songs");
    expect(reread((saved) => { saved.names.pop(); saved.numbers = saved.numbers.slice(0, -1); }).hash()).toBe(town.sim.hash());
    expect(() => reread((saved) => { saved.names.pop(); })).toThrow("families");
    expect(() => reread((saved) => { saved.numbers[1] = -1; })).toThrow("sinceYear");
    expect(() => reread((saved) => { saved.numbers[0] = 0; })).toThrow("raises nobody");
    expect(() => reread((saved) => { saved.ages.values[0] = (saved.ages.values[0] as number) + 1; })).toThrow("by their ages");
    expect(() => reread((saved) => { saved.chance = new Uint32Array(3); })).toThrow("chance");
    expect(() => reread(() => undefined, { ...soon, families: null })).toThrow("families");
    expect(town.sim.serialize().systems.families.ages.width).toBe(LIFE_YEARS);
    expect((soon.missions[0] as MissionSpec).id).toBe(shipped2.id);
  });
});
