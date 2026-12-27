// The caravan that visits a town by itself (PRD FR-TRAD-10; decision D_visiting_caravan; rule in
// sim-core systems/mission/visitors.ts and deal.ts): when it comes and when it waits, where it
// stands, how it leaves; the deal with its checks in their order; the purse that grows; the
// treat, the pack donkey, the reserve; and that all of it survives a save at any moment.
import { describe, expect, it } from "vitest";
import type { MissionDef, MissionSpec } from "@rc/content";
import { RUIN_RUBBLE, createSim, loadSim, quoteDeal } from "../../packages/sim-core/src/index";
import type { Command, SimView, VisitorOffer, VisitorsAnswer } from "../../packages/sim-core/src/index";
import { ContentError, compileContent, loadStreetLife, rawBaseContent } from "../../packages/content/src/index";
import { figureCounter } from "../../packages/render-babylon/src/game/figureCount";
import { demolishArea, placeBuilding } from "./dsl";
import {
  DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, TOWN, buildingKind, content, foundTown, goodIndex, monthStart, sandboxMission, slotsOf, strictMission, tierIndex, townOf, townSlot, valley,
} from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const DROVER = content.walkers.kinds.findIndex((kind) => kind.id === "drover");
const first = content.missions[0] as MissionSpec;
const month = (id: string): number => MONTHS.indexOf(id);
type Row = Record<string, unknown>;

const TREAT = { kind: "treat", price: 10, residents: 20, mood: 10, days: 48 };
const DONKEY = { kind: "pack_animal", price: 60, residents: 0, mood: 0, days: 0 };
/** The small town's mission with a caravan from the first Stalk on, in Stalk and Thresh, and a goal the town does not reach. */
function mission(terms: Row = {}, more: object = {}): MissionDef {
  return {
    ...strictMission(1500, "fair", tierIndex("mud_hut")), goals: [{ kind: "population", atLeast: 9999 }],
    visitors: {
      fromYear: 1, fromMonth: month("stalk"), months: [month("stalk"), month("thresh")], waitDays: 24, stayDays: 20, residents: 10, walker: DROVER,
      purseFirst: 150, purseStep: 50, purseMost: 300, buys: [{ good: BARLEY, price: 3 }], wares: [TREAT, DONKEY], ...terms,
    }, ...more,
  } as unknown as MissionDef;
}
const day = (view: SimView): number => Math.trunc(view.tick / TICKS_PER_DAY);
const nextDay = (town: Town, days = 1): void => town.run((day(town.view) + days) * TICKS_PER_DAY + 1);
function until(town: Town, holds: () => boolean, years = 2): void {
  const end = town.view.tick + years * TICKS_PER_YEAR;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error(`test: not reached in ${String(years)} years`);
    nextDay(town);
  }
}
const visit = (town: Town): VisitorsAnswer | null => town.view.mission.visitors();
const standing = (town: Town): void => until(town, () => visit(town)?.stage === "standing");
const gone = (town: Town): void => until(town, () => visit(town) === null);
const offer = (town: Town): VisitorOffer => visit(town)?.offer as VisitorOffer;
const trade = (barley: number, jars = 0, donkeys = 0): Command => ({
  kind: "tradeWithVisitors", sell: barley > 0 ? [{ good: "barley", units: barley }] : [],
  buy: [...(jars > 0 ? [{ ware: "treat", units: jars }] : []), ...(donkeys > 0 ? [{ ware: "pack_animal", units: donkeys }] : [])],
});
const line = (view: SimView): number => view.ledger().lines.find((entry) => entry.line === "ledger.trade")?.thisYear ?? Number.NaN;
type Doc = ReturnType<Town["sim"]["serialize"]>;
const caller = (doc: Doc): Doc["systems"]["visitors"]["callers"][number] => doc.systems.visitors.callers[0] as Doc["systems"]["visitors"]["callers"][number];
/** The same town with some of its saved numbers changed. */
const changed = (town: Town, change: (doc: Doc) => void): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(content, doc));
};
/** Puts barley into the town's granary. */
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
/** A town in which the caravan has just arrived, with so much barley in its granary. */
function visited(units: number, terms: Row = {}, more: object = {}): Town {
  const town = foundTown(mission(terms, more));
  standing(town);
  return stocked(town, units);
}
const inStore = (town: Town): number => offer(town).sells[0]?.inStore ?? -1;

describe("when the caravan comes", () => {
  it("falls due on the first day of its month, walks in over land and road, and stands beside the granary", () => {
    const town = foundTown(mission());
    town.run(monthStart("stalk") - 1);
    expect(visit(town)).toBeNull();
    nextDay(town);
    const coming = visit(town);
    expect(coming).toMatchObject({ stage: "coming", lastDay: 0, daysLeft: 0, offer: null });
    expect(town.view.walkers.kind[town.view.walkers.slotOf(coming?.walker ?? -1)]).toBe(DROVER);
    expect(town.order(trade(1))).toEqual(["reject.visitors.none"]);
    standing(town);
    const arrived = town.eventsOf("visitorsArrived");
    expect(arrived).toHaveLength(1);
    expect(arrived[0]).toMatchObject({ purse: 150, lastDay: day(town.view) + 19 });
    expect(visit(town)).toMatchObject({ stage: "standing", daysLeft: 20 });
    // The road tile beside the granary, whose north side lies on the street.
    const w = town.view.walkers;
    const at = w.fromTile[w.slotOf(visit(town)?.walker ?? -1)] ?? -1;
    expect(Math.trunc(at / TOWN.width)).toBe(TOWN.street);
    expect(at % TOWN.width).toBeGreaterThanOrEqual(TOWN.granary[0]);
    expect(at % TOWN.width).toBeLessThan(TOWN.granary[0] + 2);
    // It stays where it is.
    nextDay(town, 5);
    expect(w.fromTile[w.slotOf(visit(town)?.walker ?? -1)]).toBe(at);
  });

  it("leaves on the day after its last one, the way it came, and comes again in its other month", () => {
    const town = foundTown(mission());
    standing(town);
    const lastDay = visit(town)?.lastDay ?? 0;
    town.run(lastDay * TICKS_PER_DAY + 1);
    expect(visit(town)).toMatchObject({ stage: "standing", daysLeft: 1 });
    nextDay(town);
    expect(visit(town)?.stage).toBe("leaving");
    expect(town.eventsOf("visitorsLeft")).toMatchObject([{ reason: "time", paid: 0, next: 150 }]);
    gone(town);
    expect(town.eventsOf("visitorsLeft")).toHaveLength(1);
    standing(town);
    expect(town.eventsOf("visitorsArrived").map((event) => Math.trunc((event.tick % TICKS_PER_YEAR) / TICKS_PER_MONTH))).toEqual([month("stalk"), month("thresh")]);
  });

  it("does not come before its first year and month, although an earlier month of a visit passes", () => {
    const town = foundTown(mission({ fromYear: 2, fromMonth: month("thresh") }));
    town.run(TICKS_PER_YEAR + monthStart("thresh"));
    expect(town.eventsOf("visitorsArrived")).toEqual([]);
    standing(town);
    expect(town.view.date()).toMatchObject({ yearIndex: 1, monthIndex: month("thresh") });
  });

  it("waits for a town that is too small, hungry, burning or without a granary, and gives up after its days of waiting", () => {
    const base = foundTown(mission());
    base.run(monthStart("stalk") - TICKS_PER_DAY + 1);
    const cases: [string, Town][] = [
      ["famine", changed(base, (doc) => { doc.city.townStood = 1; doc.city.famineMonths = 1; })],
      ["thirst", changed(base, (doc) => { doc.city.townStood = 1; doc.city.thirstMonths = 1; })],
      ["fire", changed(base, (doc) => { (doc.buildings.columns["burnDays"] as Uint8Array)[townSlot(base, TOWN.post)] = 3; })],
    ];
    const razed = base.fork();
    expect(razed.order(demolishArea(...TOWN.granary, ...TOWN.granary))).toEqual([]);
    cases.push(["no granary", razed]);
    for (const [what, town] of cases) {
      nextDay(town);
      expect(visit(town), what).toBeNull();
    }
    // A granary built in time brings it, on the day after.
    expect(razed.order(placeBuilding("granary", ...TOWN.granary))).toEqual([]);
    nextDay(razed);
    expect(visit(razed)?.stage).toBe("coming");
    const small = foundTown(mission({ residents: 5000 }));
    small.run(monthStart("stalk") + DAYS_PER_MONTH * TICKS_PER_DAY + 1);
    expect(small.sim.serialize().systems.visitors).toMatchObject({ callers: [{ purseNext: 150 }], numbers: { stage: 0 } });
    expect(small.eventsOf("visitorsLeft")).toEqual([]);
  });

  it("asks for no hands in the granary: a town that lacks them is the one with grain to sell", () => {
    const town = changed(foundTown(mission({ residents: 0 })), (doc) => { doc.city.maxFamilies = 0; doc.city.entryPlusOne = 1; });
    town.run(monthStart("stalk") + 1);
    const slot = townSlot(town, TOWN.granary);
    const bare = changed(town, (doc) => {
      (doc.buildings.columns["residents"] as Uint8Array).fill(0);
      (doc.buildings.columns["staff"] as Uint8Array).fill(0);
    });
    expect(bare.view.buildings.staff[slot]).toBe(0);
    standing(bare);
    expect(stocked(bare, 40).order(trade(10))).toEqual([]);
  });

  it("goes on to the next granary when its own is gone, its last day unchanged, and leaves when there is none", () => {
    const town = visited(100);
    const { lastDay } = visit(town) ?? {};
    const two = town.fork();
    expect(two.order(placeBuilding("granary", 18, 8))).toEqual([]);
    nextDay(two);
    expect(two.order(demolishArea(...TOWN.granary, ...TOWN.granary))).toEqual([]);
    nextDay(two);
    expect(visit(two)?.stage).toBe("coming");
    standing(two);
    expect(visit(two)?.lastDay).toBe(lastDay);
    expect(two.view.buildings.slotOf(visit(two)?.store ?? -1)).toBe(townSlot(two, [18, 8]));
    expect(two.eventsOf("visitorsArrived")).toHaveLength(0);
    expect(town.order(demolishArea(...TOWN.granary, ...TOWN.granary))).toEqual([]);
    nextDay(town);
    expect(visit(town)?.stage).toBe("leaving");
    expect(town.eventsOf("visitorsLeft")).toMatchObject([{ reason: "noStore" }]);
  });

  it("says so when no way leads in, and is over at once", () => {
    // The valley's own corner is the entry: put it on the far bank of the river.
    const settled = foundTown(mission());
    settled.run(monthStart("stalk") - 1);
    const town = changed(settled, (doc) => { doc.city.entryPlusOne = TOWN.width; });
    town.run(monthStart("stalk") + 10 * TICKS_PER_DAY);
    expect(town.eventsOf("visitorsArrived")).toEqual([]);
    expect(town.eventsOf("visitorsLeft")).toMatchObject([{ reason: "noWay", next: 150 }]);
    expect(visit(town)).toBeNull();
  });

  it("stays through hunger and fire, but not in a town that is lost or left", () => {
    const town = visited(100);
    const troubled = changed(town, (doc) => { doc.city.townStood = 1; doc.city.famineMonths = 1; (doc.buildings.columns["burnDays"] as Uint8Array)[townSlot(town, TOWN.post)] = 2; });
    nextDay(troubled);
    expect(visit(troubled)?.stage).toBe("standing");
    const lost = changed(town, (doc) => { doc.city.townStood = 1; doc.city.missionStatus = 4; });
    nextDay(lost);
    expect(visit(lost)).toBeNull();
    expect(slotsOfWalkers(lost)).toBe(0);
  });

  it("does not come to a city that is not held to a purse, nor in a mission without visitors", () => {
    for (const def of [{ ...sandboxMission("fair"), visitors: (mission() as unknown as { visitors: object }).visitors } as unknown as MissionDef, strictMission(900)]) {
      const town = townOf(createSim(content, valley(20, 6, 14), def, 11));
      expect(town.sim.serialize().systems.visitors.callers).toHaveLength(0);
      expect(town.order(trade(1))).toEqual(["reject.visitors.none"]);
    }
  });
});

function slotsOfWalkers(town: Town): number {
  const w = town.view.walkers;
  let count = 0;
  for (let i = 0; i < w.slots; i++) if (w.alive[i] === 1 && w.kind[i] === DROVER) count++;
  return count;
}

describe("the deal", () => {
  it("sells and buys in one act, books both on the line of trade, and takes effect at once", () => {
    const town = visited(200);
    const funds = town.view.funds;
    expect(town.order(trade(50, 2, 1))).toEqual([]);
    expect(inStore(town)).toBe(150);
    expect(town.view.funds).toBe(funds + 150 - 80);
    expect(line(town.view)).toBe(70);
    expect(offer(town)).toMatchObject({ theirs: 80, ours: funds + 70 });
    expect(town.eventsOf("visitorsTraded")).toMatchObject([{ units: 50, sold: 150, bought: 80, jars: 2, animals: 1, purse: 80, funds: funds + 70 }]);
    // What we paid may be earned again on the same day.
    expect(town.order(trade(26))).toEqual([]);
    expect(offer(town).theirs).toBe(2);
    expect(town.order(trade(1))).toEqual(["reject.visitors.theirPurse"]);
  });

  it("is refused whole, and changes nothing, in this order: what is not traded, nothing, stores, room, their purse, ours", () => {
    const town = changed(visited(60), (doc) => { doc.city.funds = 5; });
    const before = town.sim.hash();
    const refused = (command: Command): string | undefined => town.order(command)[0];
    expect(refused({ kind: "tradeWithVisitors", sell: [{ good: "dates", units: 1 }], buy: [] })).toBe("reject.visitors.notTraded");
    expect(refused({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "bread", units: 1 }] })).toBe("reject.visitors.notTraded");
    expect(refused(trade(0))).toBe("reject.visitors.nothing");
    expect(refused(trade(61, 99, 9))).toBe("reject.visitors.stores");
    expect(refused(trade(60, 99, 1))).toBe("reject.visitors.room");
    expect(refused(trade(60))).toBe("reject.visitors.theirPurse");
    expect(refused(trade(1, 1))).toBe("reject.visitors.ourPurse");
    for (const odd of [{ sell: [{ good: "barley", units: 0 }] }, { sell: [{ good: "barley", units: 1.5 }] }, { sell: [{ good: "barley", units: 1 }, { good: "barley", units: 1 }] }, { sell: 5 }]) {
      expect(town.sim.enqueue({ kind: "tradeWithVisitors", buy: [], ...odd } as unknown as Command)).toMatchObject({ reason: "reject.command.malformed" });
    }
    expect(town.sim.hash()).toBe(before);
    // "Sell, then buy" is one act: the sale pays for the jar.
    expect(refused(trade(2, 1))).toBeUndefined();
    expect(town.view.funds).toBe(1);
  });

  it("what lies under the rubble of a granary is neither offered nor taken", () => {
    const town = visited(60);
    expect(town.order(placeBuilding("granary", 18, 8))).toEqual([]);
    const fallen = changed(town, (doc) => {
      const slot = townSlot(town, TOWN.granary);
      (doc.buildings.columns["ruin"] as Uint8Array)[slot] = RUIN_RUBBLE;
      const other = townSlot(town, [18, 8]);
      const cells = doc.stores.stock;
      const rows = [...Array.from(cells.slots, (at, i) => [at, cells.columns[i] as number, cells.values[i] as number]), [other, BARLEY, 20]];
      rows.sort((x, y) => (x[0] as number) - (y[0] as number) || (x[1] as number) - (y[1] as number));
      cells.slots = Int32Array.from(rows, (row) => row[0] as number);
      cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
      cells.values = Uint16Array.from(rows, (row) => row[2] as number);
    });
    expect(inStore(fallen)).toBe(20);
    expect(fallen.order(trade(21))).toEqual(["reject.visitors.stores"]);
    expect(fallen.order(trade(20))).toEqual([]);
    expect([TOWN.granary, [18, 8] as const].map((at) => fallen.view.buildings.stock(townSlot(fallen, at), BARLEY))).toEqual([60, 0]);
  });

  it("a town in debt may sell, and buy for what the sale brings and no more", () => {
    const town = changed(visited(60), (doc) => { doc.city.funds = -30; });
    expect(town.order(trade(3, 1))).toEqual(["reject.visitors.ourPurse"]);
    expect(town.order(trade(4, 1))).toEqual([]);
    expect(town.view.funds).toBe(-28);
  });

  it("lets no more go than the page was told: every row at its most is accepted, one more is not", () => {
    for (const [units, funds] of [[30, 1000], [400, 1000], [400, 25], [0, 95]] as const) {
      const town = changed(visited(units), (doc) => { doc.city.funds = funds; });
      const quote = quoteDeal(offer(town), [], []);
      const rows = [quote.sells[0]?.most ?? 0, quote.buys[0]?.most ?? 0, quote.buys[1]?.most ?? 0];
      rows.forEach((most, i) => {
        const only = (n: number): Command => trade(i === 0 ? n : 0, i === 1 ? n : 0, i === 2 ? n : 0);
        if (most > 0) expect(town.fork().order(only(most)), `row ${String(i)}`).toEqual([]);
        expect(town.fork().order(only(most + 1)), `row ${String(i)} and one more`).toHaveLength(1);
      });
    }
  });
});

describe("their purse", () => {
  const nextPurse = (sell: (town: Town) => void): number => {
    const town = visited(600);
    sell(town);
    until(town, () => visit(town)?.stage === "leaving");
    return town.eventsOf("visitorsLeft")[0]?.next ?? -1;
  };

  it("grows by a step when it was emptied, however much was bought from them, and not else", () => {
    expect(nextPurse((town) => town.order(trade(50)))).toBe(200);
    expect(nextPurse((town) => { town.order(trade(50)); town.order(trade(0, 2, 1)); })).toBe(200);
    expect(nextPurse((town) => town.order(trade(49)))).toBe(150);
    expect(nextPurse(() => undefined)).toBe(150);
  });

  it("stops at its most", () => {
    const town = changed(visited(600), (doc) => { caller(doc).purseNext = 280; doc.systems.visitors.numbers.purse = 280; });
    expect(town.order(trade(93))).toEqual([]);
    until(town, () => visit(town)?.stage === "leaving");
    expect(town.eventsOf("visitorsLeft")).toMatchObject([{ paid: 279, next: 300 }]);
    // The next one brings it.
    gone(town);
    standing(town);
    expect(offer(town).theirs).toBe(300);
  });
});

describe("the reserve", () => {
  it("is what the town eats until the next harvest is in, the goal still open and the request taken on", () => {
    const goal = { goals: [{ kind: "population", atLeast: 9999 }, { kind: "stock", good: BARLEY, atLeast: 60 }] };
    const town = visited(300, {}, goal);
    const { population } = town.view.city();
    const away = month("sickle") - month("stalk");
    const eaten = Math.ceil((population * (away + 1)) / content.housing.foodResidentsPerUnitMonth);
    expect(offer(town).sells[0]).toMatchObject({ good: BARLEY, price: 3, inStore: 300, eaten, goal: 60, question: 0 });
    const asked = changed(town, (doc) => {
      doc.idTables.questionKinds = ["stock"];
      doc.city.councilQuestions = Int32Array.of(0, BARLEY + 1, 9, 120, 10, 0, 0, 30, 10, 200, 0, 0, 0);
      Object.assign(doc.city, { questionsAsked: Int32Array.of(1), questionFromYear: 1, questionAskDays: 1, questionAnswerDays: 1, questionStage: 2, questionRowPlusOne: 1, questionTarget: 170, questionLastDay: 9999, questionSinceDay: 1 });
    });
    expect(offer(asked).sells[0]?.question).toBe(170);
    const won = changed(town, (doc) => { doc.city.missionStatus = 2; doc.city.wonTickPlusOne = 1; });
    expect(offer(won).sells[0]?.goal).toBe(0);
  });

  it("counts a whole year in the month of the harvest, and ten months on the day after it", () => {
    const town = foundTown(mission({ months: [month("thresh")], fromMonth: month("thresh") }));
    standing(town);
    expect(offer(town).sells[0]?.eaten).toBe(town.view.city().population * 10 / 10);
  });

  it("is where 'all' stops; below it the row says for what it falls short, the bread first", () => {
    const given: VisitorOffer = { theirs: 9000, ours: 0, owed: 0, sells: [{ good: 0, price: 3, food: true, inStore: 500, at: [500, 0, 0], carried: false, homes: 0, forOrder: false, eaten: 100, beyond: 0, goal: 60, question: 40 }], buys: [] };
    const row = (units: number): ReturnType<typeof quoteDeal>["sells"][number] | undefined => quoteDeal(given, [units], []).sells[0];
    expect(row(0)).toMatchObject({ all: 300, most: 500, limit: "store", short: null });
    expect(row(300)).toMatchObject({ left: 200, short: null });
    expect(row(301)?.short).toEqual({ of: "question", units: 1 });
    expect(row(345)?.short).toEqual({ of: "goal", units: 5 });
    expect(row(410)?.short).toEqual({ of: "bread", units: 10 });
    // Their rings bind before the reserve does.
    expect(quoteDeal({ ...given, theirs: 100 }, [30], []).sells[0]).toMatchObject({ most: 33, all: 33, limit: "theirPurse" });
  });
});

describe("the treat", () => {
  it("lifts the mood in proportion to the residents who had some, for its days, and then is gone", () => {
    const town = visited(50);
    const plain = town.fork();
    const { population } = town.view.city();
    expect(offer(town).buys[0]).toMatchObject({ ware: "treat", room: Math.ceil(population / 20) });
    const before = town.view.city();
    expect(town.order(trade(0, 1))).toEqual([]);
    const treat = Math.trunc((10 * Math.min(20, population)) / population);
    expect(town.view.city()).toMatchObject({ moodTreat: treat, mood: Math.min(100, before.mood + treat) });
    expect(town.view.mission.treat()).toMatchObject({ residents: Math.min(20, population), daysLeft: 48 });
    expect(town.order(trade(0, Math.ceil(population / 20) - 1))).toEqual([]);
    expect(town.view.city().moodTreat).toBe(10);
    expect(offer(town).buys[0]?.room).toBe(0);
    nextDay(town, 49);
    expect(town.view.mission.treat()).toBeNull();
    expect(town.view.city().moodTreat).toBe(0);
    expect(plain.view.city().moodTreat).toBe(0);
  });

  it("bought anew while one lasts, neither loses what is left nor stretches it for nothing", () => {
    const town = changed(visited(50), (doc) => {
      Object.assign(doc.systems.visitors.numbers, { treated: 20, treatMood: 10, treatUntil: doc.city.tick + 10 * TICKS_PER_DAY });
    });
    const { population } = town.view.city();
    expect(population).toBeGreaterThan(25);
    expect(town.order(trade(0, 1))).toEqual([]);
    // Twenty with 10 days left, and up to twenty more with 48.
    const all = Math.min(40, population);
    expect(town.view.mission.treat()).toMatchObject({ residents: all, daysLeft: Math.ceil((20 * 10 + (all - 20) * 48) / all) });
  });
});

describe("the pack donkey", () => {
  const KIND = buildingKind("granary");
  const saved = KIND.storage?.packAnimalHands ?? 0;

  it("moves into the yard of the oldest granary without one, which then needs two hands less; one in each", () => {
    const town = visited(100);
    const slot = townSlot(town, TOWN.granary);
    expect(offer(town).buys[1]).toMatchObject({ ware: "pack_animal", room: 1, handsWithout: KIND.workers, handsWith: KIND.workers - saved });
    expect(town.view.buildings.workersNeeded(slot)).toBe(KIND.workers);
    expect(town.order(trade(0, 0, 1))).toEqual([]);
    expect(town.view.buildings.packAnimal[slot]).toBe(1);
    expect(town.view.buildings.workersNeeded(slot)).toBe(KIND.workers - saved);
    expect(town.order(trade(0, 0, 1))).toEqual(["reject.visitors.room"]);
    expect(town.order(placeBuilding("granary", 18, 8))).toEqual([]);
    expect(town.order(trade(0, 0, 1))).toEqual([]);
    expect(slotsOf(town.view, "granary").map((at) => town.view.buildings.packAnimal[at])).toEqual([1, 1]);
    // The new granary holds nothing, but its animal was paid for: the last placement cannot be taken back.
    expect(town.order({ kind: "undoLastPlacement" })).toEqual(["reject.undo.used"]);
  });

  it("stays through fire and rebuilding, and is lost with a demolition", () => {
    const town = visited(100);
    expect(town.order(trade(0, 0, 1))).toEqual([]);
    const at = (from: Town): number => from.view.buildings.packAnimal[townSlot(from, TOWN.granary)] ?? -1;
    // No warden passes in time.
    expect(town.order(demolishArea(...TOWN.post, ...TOWN.post))).toEqual([]);
    const burnt = changed(town, (doc) => { (doc.buildings.columns["burnDays"] as Uint8Array)[townSlot(town, TOWN.granary)] = 1; });
    until(burnt, () => burnt.eventsOf("buildingBurnt").length + burnt.eventsOf("fireOut").length > 0);
    expect(burnt.eventsOf("buildingBurnt")).toHaveLength(1);
    expect(at(burnt)).toBe(1);
    expect(burnt.view.buildings.workersNeeded(townSlot(burnt, TOWN.granary))).toBe(0);
    expect(burnt.order({ kind: "rebuild", x: TOWN.granary[0], y: TOWN.granary[1] })).toEqual([]);
    expect(at(burnt)).toBe(1);
    expect(burnt.view.buildings.workersNeeded(townSlot(burnt, TOWN.granary))).toBe(KIND.workers - saved);
    expect(town.order(demolishArea(...TOWN.granary, ...TOWN.granary))).toEqual([]);
    expect(town.order(placeBuilding("granary", ...TOWN.granary))).toEqual([]);
    expect(at(town)).toBe(0);
  });
});

describe("the visit in a save", () => {
  it("goes on after loading exactly as without, at every stage and with a deal waiting", () => {
    const live = foundTown(mission());
    live.run(monthStart("stalk") - 1);
    const stages = new Set<string>();
    for (let step = 0; step < 24; step++) {
      stages.add(visit(live)?.stage ?? "none");
      const copy = live.fork();
      expect(copy.sim.hash()).toBe(live.sim.hash());
      expect(visit(copy)).toEqual(visit(live));
      if (step === 5) for (const town of [live, copy]) town.sim.enqueue(trade(1, 1));
      const waiting = townOf(loadSim(content, live.sim.serialize()));
      for (const town of [live, copy, waiting]) town.run(town.view.tick + 2 * TICKS_PER_DAY + 7);
      expect(copy.sim.hash()).toBe(live.sim.hash());
      expect(waiting.sim.hash()).toBe(live.sim.hash());
    }
    expect([...stages].sort()).toEqual(["coming", "leaving", "none", "standing"]);
  });

  it("refuses a section that does not fit", () => {
    const town = visited(10);
    const broken: ((doc: Doc) => void)[] = [
      (doc) => { doc.systems.visitors.numbers.stage = 9; },
      (doc) => { caller(doc).terms = new Int32Array(3); },
      (doc) => { caller(doc).buys[0] = 9999; },
      (doc) => { doc.systems.visitors.wareKinds = ["treat", "elephant"]; },
      (doc) => { (doc.buildings.columns["packAnimal"] as Uint8Array)[townSlot(town, TOWN.post)] = 1; },
    ];
    for (const change of broken) expect(() => changed(town, change)).toThrow();
  });
});

describe("the data", () => {
  type Raw = { visitors: Record<string, unknown> };
  const withVisitors = (more: object): (() => unknown) => () => {
    const [raw] = structuredClone(rawBaseContent.missions) as unknown as Raw[];
    (raw as Raw).visitors = { ...(raw as Raw).visitors, ...more };
    return compileContent({ ...rawBaseContent, missions: [raw] });
  };

  it("of mission 1 are the owner's terms", () => {
    expect(first.visitors).toMatchObject({
      fromYear: 2, fromMonth: month("thresh"), months: [month("thresh"), month("sprout")], stayDays: 48, residents: 50, purseFirst: 150, purseStep: 50, purseMost: 300,
      buys: [{ good: BARLEY, price: 3 }], wares: [{ kind: "treat", price: 10, residents: 20 }, { kind: "pack_animal", price: 60 }],
    });
  });

  it("are refused when a good could be turned round for profit, a visit ran into the next, or a word is wrong", () => {
    const jar = { kind: "treat", good: "barley", price: 3, residents: 20, mood: 10, days: 48 };
    const wrong: object[] = [
      { wares: [jar] }, { stayDays: 100 }, { months: ["thresh", "dust"] }, { walker: "vendor" }, { buys: [{ good: "baskets", price: 3 }] }, { purse: { first: 150, step: 50, most: 100 } }, { surprise: 1 },
    ];
    for (const more of wrong) expect(withVisitors(more), JSON.stringify(more)).toThrow(ContentError);
    expect(withVisitors({ wares: [{ ...jar, price: 4 }] })).not.toThrow();
  });
});

describe("the caravan among the people of the picture (TR-10)", () => {
  /** The same town seen with so many wardens more in its streets. */
  const crowded = (view: SimView, more: number): SimView => {
    const w = view.walkers;
    const warden = content.walkers.kinds.findIndex((kind) => kind.id === "warden");
    const plus = (column: ArrayLike<number>, value: number): number[] => [...Array.from({ length: w.slots }, (_, slot) => column[slot] ?? 0), ...Array.from({ length: more }, () => value)];
    const walkers = { slots: w.slots + more, alive: plus(w.alive, 1), kind: plus(w.kind, warden), amount: plus(w.amount, 0) };
    return Object.create(view, { walkers: { value: walkers } }) as SimView;
  };

  it("counts the drover with two donkeys, and the donkey in the yard until its granary is rubble", () => {
    const town = visited(100);
    const before = figureCounter(town.view, content)();
    const drovers = slotsOfWalkers(town);
    const rest = Array.from({ length: town.view.walkers.slots }, (_, slot) => slot).filter((slot) => town.view.walkers.alive[slot] === 1 && town.view.walkers.kind[slot] !== DROVER).length;
    expect([drovers, before.yards]).toEqual([1, 0]);
    expect(before.walkers).toBeGreaterThanOrEqual(rest + 3);
    expect(town.order(trade(0, 0, 1))).toEqual([]);
    const after = figureCounter(town.view, content)();
    expect([after.yards, after.walkers]).toEqual([1, before.walkers]);
    const fallen = changed(town, (doc) => { (doc.buildings.columns["ruin"] as Uint8Array)[townSlot(town, TOWN.granary)] = RUIN_RUBBLE; });
    expect(figureCounter(fallen.view, content)().yards).toBe(0);
    gone(town);
    const left = figureCounter(town.view, content)();
    expect(left.yards).toBe(1);
  });

  it("townspeople fill only what the caravan and the donkey in the yard leave of the room", () => {
    const town = visited(100);
    expect(town.order(trade(0, 0, 1))).toEqual([]);
    const limit = loadStreetLife().townspeopleUntil;
    // An hour at which several people of the town are out of doors.
    let now = figureCounter(town.view, content)();
    for (let i = 0; i < 200 && now.townspeople < 3; i++) {
      town.run(town.view.tick + 5);
      now = figureCounter(town.view, content)();
    }
    expect(now.townspeople).toBeGreaterThanOrEqual(3);
    const others = now.walkers + now.posts + now.yards;
    const room = (free: number) => figureCounter(crowded(town.view, limit - others - free), content)();
    expect([room(2).townspeople, room(2).all]).toEqual([2, limit]);
    expect([room(0).townspeople, room(0).all]).toEqual([0, limit]);
    // Those at their work give way next, and the walkers of the rules never.
    expect(now.posts).toBeGreaterThan(0);
    expect([room(-1).posts, room(-1).all]).toEqual([now.posts - 1, limit]);
    const full = room(-now.posts - 1);
    expect([full.posts, full.townspeople, full.all]).toEqual([0, 0, limit + 1]);
  });
});
