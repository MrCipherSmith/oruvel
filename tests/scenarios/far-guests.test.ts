// Guests from far lands (decision D_far_guests; rule in sim-core systems/mission/guests.ts): when they come and
// who, that nobody comes twice before all have come, that caravans and guests wait for each other, that a visit is
// one choice of two or none, that each gift does what it says and ends, where the sapling grows and
// what becomes of it, and that saves and replays hold it all.
import { describe, expect, it } from "vitest";
import type { ContentDb, MissionDef } from "@rc/content";
import { loadSim, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import type { Command, GuestsAnswer, SimView } from "../../packages/sim-core/src/index";
import { demolishArea, placeBuilding } from "./dsl";
import { content2 } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_YEAR, TOWN, content, foundTown, goodIndex, strictMission, tierIndex, townOf, townSlot, valley } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const walker = (id: string): number => content.walkers.kinds.findIndex((kind) => kind.id === id);
/** Set 1 has none of the three peoples; any walkers that come over open ground do for the rule. */
const [LAMPS, SEEDS, WATER, DROVER] = [walker("soku_carter"), walker("migrant_family"), walker("leaving_family"), walker("drover")] as const;
const none = { days: 0, reach: 0, good: -1, units: 0 };
const GUESTS = {
  month: MONTHS.indexOf("sickle"), firstFrom: 1, firstTo: 1, gapFrom: 1, gapTo: 1, waitDays: 24, stayDays: 20, residents: 10,
  peoples: [
    { walker: LAMPS, choices: [{ ...none, kind: "slow_fire", amount: 50, days: 240 }, { ...none, kind: "mood", amount: 5, days: 30 }] },
    { walker: SEEDS, choices: [{ ...none, kind: "tree", amount: 12, reach: 5, good: BARLEY, units: 20 }, { ...none, kind: "sell", amount: 80, good: BARLEY, units: 20 }] },
    { walker: WATER, choices: [{ ...none, kind: "harvest", amount: 10, days: 240 }, { ...none, kind: "mood", amount: 5, days: 30 }] },
  ],
};
type Row = Record<string, unknown>;
const mission = (guests: Row | null = {}, more: Row = {}): MissionDef => ({
  ...strictMission(3000, "fair", tierIndex("mud_hut")), goals: [{ kind: "population", atLeast: 9999 }], ...(guests === null ? {} : { guests: { ...GUESTS, ...guests } }), ...more,
}) as unknown as MissionDef;
/** Only one of the three peoples comes. */
const only = (kind: number, more: Row = {}): MissionDef => mission({ peoples: GUESTS.peoples.filter((people) => people.walker === kind) }, more);
const day = (view: SimView): number => Math.trunc(view.tick / TICKS_PER_DAY);
const nextDay = (town: Town, days = 1): void => town.run((day(town.view) + days) * TICKS_PER_DAY + 1);
function until(town: Town, holds: () => boolean, years = 2): void {
  const end = town.view.tick + years * TICKS_PER_YEAR;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error(`test: not reached in ${String(years)} years`);
    nextDay(town);
  }
}
/** Set 1 with the one kind of set 2 that a sapling asks for. */
const withBeds: ContentDb = { ...content, buildings: [...content.buildings, ...content2.buildings.filter((kind) => kind.id === "garden_bed")] };
type Doc = ReturnType<Town["sim"]["serialize"]>;
const changed = (town: Town, change: (doc: Doc) => void): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(withBeds, doc), withBeds);
};
const here = (town: Town): GuestsAnswer | null => town.view.mission.guests();
const standing = (town: Town): void => until(town, () => here(town)?.stage === "standing");
const gone = (town: Town): void => until(town, () => here(town) === null);
const inGranary = (town: Town): number => town.view.buildings.stock(townSlot(town, TOWN.granary), BARLEY);
const stocked = (town: Town, units: number): Town => changed(town, (doc) => {
  const cells = doc.stores.stock;
  const slot = townSlot(town, TOWN.granary);
  const rows = Array.from(cells.slots, (at, i) => [at, cells.columns[i] as number, cells.values[i] as number]).filter(([at]) => at !== slot);
  if (units > 0) rows.push([slot, BARLEY, units]);
  rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
  cells.slots = Int32Array.from(rows, (row) => row[0] as number);
  cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
  cells.values = Uint16Array.from(rows, (row) => row[2] as number);
});
const choose = (choice: number): Command => ({ kind: "answerGuests", choice });
function visited(def: MissionDef): Town {
  const town = foundTown(def);
  standing(town);
  return town;
}
/** Every visit of some years: its year and who came. */
function visits(town: Town, years: number): (readonly [year: number, kind: number])[] {
  town.run(town.view.tick + years * TICKS_PER_YEAR);
  return town.eventsOf("guestsArrived").map((event) => [Math.floor(event.tick / TICKS_PER_YEAR) + 1, event.walkerKind] as const);
}

describe("when they come, and who", () => {
  it("in their month from the first year on, and nobody a second time before all have come or twice in a row", () => {
    const town = foundTown(mission());
    const came = visits(town, 9);
    expect(came.map(([year]) => year)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const who = came.map(([, kind]) => kind);
    for (const round of [who.slice(0, 3), who.slice(3, 6), who.slice(6, 9)]) expect([...round].sort((a, b) => a - b)).toEqual([LAMPS, SEEDS, WATER].sort((a, b) => a - b));
    who.forEach((kind, i) => { if (i > 0) expect(kind).not.toBe(who[i - 1]); });
    expect(town.view.mission.peoples().map((people) => people.visits)).toEqual([3, 3, 3]);
    expect(town.eventsOf("guestsArrived").map((event) => event.visits)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3]);
  });

  it("not every year: first in the years named, then after as many years as named", () => {
    const town = foundTown(mission({ firstFrom: 2, firstTo: 3, gapFrom: 2, gapTo: 3 }));
    const years = visits(town, 9).map(([year]) => year);
    expect(years.length).toBeGreaterThan(2);
    expect([2, 3]).toContain(years[0]);
    for (let i = 1; i < years.length; i++) expect([2, 3]).toContain((years[i] as number) - (years[i - 1] as number));
  });

  it("a town that cannot receive them hears nothing, and they try again the next year", () => {
    const town = foundTown(mission({ residents: 10_000 }));
    expect(visits(town, 2)).toEqual([]);
    expect([town.eventsOf("guestsLeft"), town.view.mission.peoples().map((people) => people.visits)]).toEqual([[], [0, 0, 0]]);
    const open = changed(town, (doc) => { for (const caller of doc.systems.visitors.callers) caller.terms[4] = 10; });
    standing(open);
    expect(here(open)?.visits).toBe(1);
  });

  it("the draws are the town's own and move no other: until they stand here it is the same town as without them", () => {
    const [guests, quiet] = [foundTown(mission()), foundTown(mission(null))];
    const seen = (town: Town): unknown => [town.view.city(), town.view.flood.levelFp, town.sim.serialize().rng, inGranary(town)];
    for (let k = 0; k < 6; k++) {
      nextDay(guests, 24);
      nextDay(quiet, 24);
      expect(seen(guests)).toEqual(seen(quiet));
    }
    const years = [1, 2, 3, 4].map((seed) => visits(foundTown(mission({ firstTo: 4 }), seed), 4)[0]?.[0]);
    expect(new Set(years).size).toBeGreaterThan(1);
  });

  it("a mission without them is the town it was, and has nobody to answer", () => {
    const town = foundTown(mission(null));
    expect([town.view.mission.guests(), town.view.mission.peoples(), town.view.mission.guestGift(), town.view.mission.saplings()]).toEqual([null, [], null, []]);
    expect(town.order(choose(0))).toEqual(["reject.guests.none"]);
  });
});

describe("caravans and guests", () => {
  const caravan = (month: string): Row => ({
    fromYear: 1, fromMonth: MONTHS.indexOf(month), months: [MONTHS.indexOf(month)], waitDays: 40, stayDays: 30, residents: 10, walker: DROVER,
    purseFirst: 100, purseStep: 0, purseMost: 100, buys: [{ good: BARLEY, price: 2 }], wares: [],
  });

  it("one is here at a time: guests wait outside for the caravan, and a caravan for the guests", () => {
    for (const month of ["ear", "thresh"]) {
      const town = foundTown(mission({ waitDays: 40, stayDays: 30 }, { visitors: caravan(month) }));
      let both = 0;
      const end = town.view.tick + TICKS_PER_YEAR;
      while (town.view.tick < end) {
        nextDay(town);
        if (town.view.mission.visitors() !== null && here(town) !== null) both++;
      }
      expect([both, town.eventsOf("visitorsArrived").length, town.eventsOf("guestsArrived").length]).toEqual([0, 1, 1]);
    }
  });

  it("guests are no caravan: no shop, no trade, and the caravan's months are told as before", () => {
    const town = foundTown(mission({}, { visitors: caravan("stalk") }));
    standing(town);
    expect(town.view.mission.visitors()).toBeNull();
    expect(town.view.mission.caller()).toBe(DROVER);
    expect(town.view.mission.callers()).toEqual([{ walkerKind: DROVER, months: [MONTHS.indexOf("stalk")], buys: [expect.any(Number)] }]);
    expect(town.order({ kind: "tradeWithVisitors", sell: [{ good: "barley", units: 1 }], buy: [] })).toEqual(["reject.visitors.none"]);
  });
});

describe("the choice", () => {
  it("is told beforehand, made once while they stand, and letting them rest costs nothing", () => {
    let town = foundTown(only(SEEDS));
    expect(town.order(choose(0))).toEqual(["reject.guests.none"]);
    standing(town);
    town = stocked(town, 60);
    expect(here(town)).toMatchObject({ stage: "standing", daysLeft: 20, visits: 1, answered: -1, choices: [{ gift: "tree", amount: 12, reach: 5, units: 20, refused: null }, { gift: "sell", amount: 80, units: 20, refused: null }] });
    const rest = town.fork();
    const [funds, barley] = [town.view.city().funds, inGranary(town)];
    expect(town.sim.enqueue(choose(2)).reason).toBe("reject.command.malformed");
    expect(town.order(choose(1))).toEqual([]);
    expect([town.view.city().funds - funds, barley - inGranary(town), here(town)?.answered]).toEqual([80, 20, 1]);
    expect(town.order(choose(0))).toEqual(["reject.guests.answered"]);
    expect(town.eventsOf("guestsAnswered")).toMatchObject([{ walkerKind: SEEDS, choice: 1, units: 20, rings: 80, place: -1 }]);
    gone(rest);
    expect(rest.eventsOf("guestsLeft")).toMatchObject([{ reason: "time" }]);
    expect([rest.view.mission.guestGift(), rest.view.mission.saplings(), rest.eventsOf("guestsAnswered")]).toEqual([null, [], []]);
  });

  it("needs the barley it asks for", () => {
    const town = stocked(visited(only(SEEDS)), 19);
    expect(here(town)?.choices.map((choice) => choice.refused)).toEqual(["reject.guests.stores", "reject.guests.stores"]);
    expect(town.order(choose(0), choose(1))).toEqual(["reject.guests.stores", "reject.guests.stores"]);
  });
});

describe("what they leave", () => {
  it("lamps for the doors: the mood is higher for so many days and then as it was", () => {
    const town = visited(only(LAMPS));
    const plain = town.fork();
    expect(town.order(choose(1))).toEqual([]);
    nextDay(town);
    nextDay(plain);
    expect(town.view.city().moodGuests).toBe(5);
    expect(town.view.city().mood - plain.view.city().mood).toBe(5);
    expect(town.view.mission.guestGift()).toMatchObject({ gift: "mood", amount: 5 });
    nextDay(town, 31);
    expect([town.view.city().moodGuests, town.view.mission.guestGift()]).toEqual([0, null]);
  });

  it("a lamp for the watch post: the danger of fire grows half as fast in a town that nobody watches", () => {
    const town = visited(only(LAMPS));
    expect(town.order(demolishArea(TOWN.post[0], TOWN.post[1], TOWN.post[0], TOWN.post[1]))).toEqual([]);
    const plain = town.fork();
    expect(town.order(choose(0))).toEqual([]);
    const slot = townSlot(town, TOWN.stall);
    const [before, end] = [town.view.buildings.fireRisk[slot] ?? 0, town.view.tick + 4 * 24 * TICKS_PER_DAY];
    town.run(end);
    plain.run(end);
    const [slow, fast] = [town, plain].map((one) => (one.view.buildings.fireRisk[slot] ?? 0) - before) as [number, number];
    expect(fast).toBeGreaterThan(0);
    expect(Math.abs(slow * 2 - fast)).toBeLessThanOrEqual(2);
  });

  it("advice on the water: the next harvest is larger by its share, once", () => {
    const town = visited(only(WATER));
    const plain = town.fork();
    expect(town.order(choose(0))).toEqual([]);
    const asked = town.view.tick;
    const cut = (one: Town): number[] => one.eventsOf("plotHarvested").filter((event) => event.tick >= asked).map((event) => event.amount);
    const end = town.view.tick + 2 * TICKS_PER_YEAR;
    town.run(end);
    plain.run(end);
    expect(cut(plain).length).toBeGreaterThan(1);
    expect(cut(town)[0]).toBe(Math.floor(((cut(plain)[0] ?? 0) * 110) / 100));
    expect(cut(town)[1]).toBe(cut(plain)[1]);
  });
});

describe("the sapling", () => {
  const BED: readonly [number, number] = [18, 8];
  const at = (town: Town, x: number, y: number): number => town.view.grid.layers.desirability[y * town.view.grid.width + x] ?? 0;

  it("grows by the granary, or by the newest garden where there is one; the page knows which", () => {
    const town = stocked(visited(only(SEEDS)), 100);
    const granary = town.view.buildings.idAt(townSlot(town, TOWN.granary));
    expect(here(town)?.place).toBe(granary);
    const bed = town.fork();
    expect(bed.order(placeBuilding("garden_bed", BED[0], BED[1]))).toEqual([]);
    const id = bed.view.buildings.idAt(townSlot(bed, BED));
    expect(here(bed)?.place).toBe(id);
    const before = at(bed, BED[0], BED[1] - 1);
    expect(bed.order(choose(0))).toEqual([]);
    expect(bed.view.mission.saplings()).toEqual([{ building: id, amount: 12, reach: 5 }]);
    expect(at(bed, BED[0], BED[1] - 1)).toBeGreaterThan(before);
    expect(bed.sim.debugCheck()).toEqual([]);
  });

  it("goes with the building that is cleared, and leaves the ground as it was", () => {
    const town = stocked(visited(only(SEEDS)), 100);
    expect(town.order(placeBuilding("garden_bed", BED[0], BED[1]))).toEqual([]);
    const plain = town.fork();
    expect(town.order(choose(0))).toEqual([]);
    for (const one of [town, plain]) expect(one.order(demolishArea(BED[0], BED[1], BED[0], BED[1]))).toEqual([]);
    expect(town.view.mission.saplings()).toEqual([]);
    expect(Array.from(town.view.grid.layers.desirability)).toEqual(Array.from(plain.view.grid.layers.desirability));
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("a second one finds another place, and none where every place has one", () => {
    let town = stocked(visited(only(SEEDS)), 100);
    expect(town.order(choose(0))).toEqual([]);
    gone(town);
    standing(town);
    town = stocked(town, 100);
    expect(here(town)).toMatchObject({ visits: 2, place: -1 });
    expect(here(town)?.choices[0]?.refused).toBe("reject.guests.noPlace");
    expect(town.order(placeBuilding("garden_bed", BED[0], BED[1]))).toEqual([]);
    expect(town.order(choose(0))).toEqual([]);
    expect(town.view.mission.saplings()).toHaveLength(2);
  });
});

describe("saves and replays", () => {
  it("a save at any moment goes on as the town would have", () => {
    const town = foundTown(mission());
    for (const when of ["coming", "standing", "answered", "after"] as const) {
      if (when === "coming") until(town, () => here(town) !== null);
      if (when === "standing") standing(town);
      if (when === "answered") expect(town.order(choose(1))).toEqual([]);
      if (when === "after") gone(town);
      const copy = town.fork();
      expect(copy.sim.hash(), when).toBe(town.sim.hash());
      const on = town.fork();
      copy.run(copy.view.tick + TICKS_PER_YEAR);
      on.run(on.view.tick + TICKS_PER_YEAR);
      expect(copy.sim.hash(), when).toBe(on.sim.hash());
    }
  });

  it("refuses a save whose guests make no sense", () => {
    const town = stocked(visited(only(SEEDS)), 100);
    const broken: ((doc: Doc) => void)[] = [
      (doc) => { doc.systems.guests.calendar[0] = 99; },
      (doc) => { (doc.systems.guests.peoples[0] as { caller: number }).caller = 7; },
      (doc) => { doc.systems.guests.numbers.answered = 3; },
      (doc) => { doc.systems.guests.trees.push({ building: 0, amount: 5000, reach: 5 }); },
    ];
    for (const change of broken) expect(() => changed(town, change)).toThrow();
  });

  it("a replay with an answer ends in the same town", () => {
    const def = only(LAMPS);
    const town = visited(def);
    const { sim } = town;
    sim.enqueue(choose(1));
    nextDay(town, 40);
    expect(town.eventsOf("guestsAnswered")).toHaveLength(1);
    const replay = recordReplay(sim, [{ tick: sim.view.tick, hash: sim.hash() }]);
    expect(runReplay(content, valley(20, 6, TOWN.height), def, replay)).toMatchObject({ ok: true });
  });
});
