// The caravan of the player's own first town (decision D_naveth_caravan; rule in sim-core
// systems/mission/visitors.ts and deal.ts): bread at a price, up to the load, the room of the stores and the
// purse; "all" stops at what the town lacks until the harvest; the first sack is a gift, once;
// it calls on a hungry town too; the books balance; and a save in the middle of a visit changes nothing.
import { describe, expect, it } from "vitest";
import type { MissionDef } from "@rc/content";
import { createSim, loadSim, quoteDeal } from "../../packages/sim-core/src/index";
import type { Command, SimView, VisitorOffer, VisitorsAnswer } from "../../packages/sim-core/src/index";
import { demolishArea, placeBuilding } from "./dsl";
import { bookkeeper } from "./chain-town";
import { AT, content2, mission2, purseTown, quiet2, shipped2, slotOf2 } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_YEAR, TOWN, content, foundTown, goodIndex, monthStart, sandboxMission, strictMission, tierIndex, townOf, townSlot, valley } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const CALLER = content.walkers.kinds.findIndex((kind) => kind.id === "drover");
const month = (id: string): number => MONTHS.indexOf(id);
type Row = Record<string, unknown>;

const BREAD = { kind: "good", price: 4, good: BARLEY, residents: 0, mood: 0, days: 0, load: 60, gift: 20 };
/** The small town's mission with a caravan that sells barley in Stalk and Thresh and buys nothing. */
const mission = (terms: Row = {}, bread: Row = {}): MissionDef => ({
  ...strictMission(1500, "fair", tierIndex("mud_hut")), goals: [{ kind: "population", atLeast: 9999 }],
  visitors: {
    fromYear: 1, fromMonth: month("stalk"), months: [month("stalk"), month("thresh")], waitDays: 24, stayDays: 20, residents: 10, walker: CALLER,
    purseFirst: 0, purseStep: 0, purseMost: 0, buys: [], wares: [{ ...BREAD, ...bread }], ...terms,
  },
}) as unknown as MissionDef;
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
const bread = (town: Town): VisitorOffer["buys"][number] => offer(town).buys[0] as VisitorOffer["buys"][number];
const buy = (units: number): Command => ({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "good", units }] }) as Command;
const inGranary = (town: Town): number => town.view.buildings.stock(townSlot(town, TOWN.granary), BARLEY);
type Doc = ReturnType<Town["sim"]["serialize"]>;
/** The caravan of the mission itself, as a save holds it. */
const first = (doc: Doc): Doc["systems"]["visitors"]["callers"][number] => doc.systems.visitors.callers[0] as Doc["systems"]["visitors"]["callers"][number];
const changed = (town: Town, change: (doc: Doc) => void): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(content, doc));
};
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
const storeRule = ([x, y]: readonly [number, number], good: string, policy: "take" | "refuse" | "limit", limit = 0): Command => ({ kind: "setGoodPolicy", x, y, good, policy, limit });
/** The day before the caravan of Stalk falls due. */
function eve(terms: Row = {}, ware: Row = {}): Town {
  const town = foundTown(mission(terms, ware));
  town.run(monthStart("stalk") - TICKS_PER_DAY + 1);
  return town;
}
function visited(terms: Row = {}, ware: Row = {}): Town {
  const town = eve(terms, ware);
  standing(town);
  return town;
}

/** A town of mission 2, where a store can be told what it takes and a book is kept, on the eve of its first visit: the shipped terms a year earlier. */
function eve2(): Town {
  const town = purseTown({ visitors: { ...shipped2.visitors, fromYear: 1, residents: 10 } });
  town.run(monthStart("sprout") - TICKS_PER_DAY + 1);
  return town;
}
const inGranary2 = (town: Town): number => town.view.buildings.stock(slotOf2(town, AT.granary), BARLEY);

describe("the terms", () => {
  it("are copied into a town of mission 2 at its founding: the second year on, Sprout and Thresh, barley alone, and no purse", () => {
    const shipped = content2.missions[0]?.visitors;
    expect(shipped).toMatchObject({ fromYear: 2, fromMonth: month("sprout"), months: [month("sprout"), month("thresh")], waitDays: 24, stayDays: 48, residents: 50, buys: [], purseMost: 0 });
    expect(shipped?.wares).toEqual([{ ...BREAD, good: content2.goods.findIndex((good) => good.id === "barley") }]);
    const town = townOf(createSim(content2, valley(20, 6, 14), { ...mission2(), visitors: shipped } as unknown as MissionDef, 11), content2);
    const { terms, months, buys, wares } = first(town.sim.serialize());
    expect([terms.length, Array.from(months), buys.length, wares.length]).toEqual([8, [4, 8], 0, 8]);
    expect(content2.walkers.kinds[town.view.mission.caller()]?.id).toBe("naveth_carter");
    // Another town, and one without a purse, are called on by nobody.
    expect(townOf(createSim(content, valley(20, 6, 14), { ...sandboxMission("fair"), visitors: (mission() as unknown as Row)["visitors"] } as unknown as MissionDef, 11)).view.mission.caller()).toBe(-1);
  });
});

describe("the gift", () => {
  it("goes into the stores on arrival, without a deal or a ring, once in the town's life", () => {
    const town = visited();
    expect(town.eventsOf("visitorsArrived")).toMatchObject([{ gift: 20, purse: 0 }]);
    expect(town.eventsOf("visitorsTraded")).toEqual([]);
    expect(offer(town)).toMatchObject({ theirs: 0, sells: [] });
    // The gift is part of the load.
    expect(bread(town)).toMatchObject({ ware: "good", good: BARLEY, load: 40, price: 4 });
    expect(town.view.ledger().lines.find((entry) => entry.line === "ledger.trade")?.thisYear ?? 0).toBe(0);
    gone(town);
    standing(town);
    expect(town.eventsOf("visitorsArrived").map((event) => event.gift)).toEqual([20, 0]);
    expect(bread(town).load).toBe(60);
  });

  it("is given whole or not at all, and waits for a visit that finds room", () => {
    const { capacity } = content.buildings.find((kind) => kind.id === "granary")?.storage ?? { capacity: 0 };
    const full = stocked(eve(), capacity - 5);
    until(full, () => full.eventsOf("visitorsArrived").length > 0);
    const [first] = full.eventsOf("visitorsArrived");
    // The townspeople eat meanwhile: what counts is that nothing is given where 20 do not go in.
    if ((first?.gift ?? 0) === 0) expect(bread(full).load).toBe(60);
    const barred = eve2();
    expect(barred.order(storeRule(AT.granary, "barley", "refuse"))).toEqual([]);
    standing(barred);
    expect(barred.eventsOf("visitorsArrived")).toMatchObject([{ gift: 0 }]);
    expect(bread(barred)).toMatchObject({ load: 60, room: 0 });
    expect(barred.order(storeRule(AT.granary, "barley", "take"))).toEqual([]);
    gone(barred);
    standing(barred);
    expect(barred.eventsOf("visitorsArrived").map((event) => event.gift)).toEqual([0, 20]);
  });
});

describe("the deal", () => {
  it("puts the barley into the granary at once, books it on the line of trade, and takes no more than the load", () => {
    const town = visited();
    const { funds } = town.view;
    const before = inGranary(town);
    expect(town.order(buy(30))).toEqual([]);
    expect(inGranary(town)).toBe(before + 30);
    expect(town.view.funds).toBe(funds - 120);
    expect(town.view.ledger().lines.find((entry) => entry.line === "ledger.trade")?.thisYear).toBe(-120);
    expect(town.eventsOf("visitorsTraded")).toMatchObject([{ units: 0, sold: 0, bought: 120, stored: 30 }]);
    expect(bread(town).load).toBe(10);
    const hash = town.sim.hash();
    expect(town.order(buy(11))).toEqual(["reject.visitors.load"]);
    expect(town.order({ kind: "tradeWithVisitors", sell: [{ good: "barley", units: 1 }], buy: [] })).toEqual(["reject.visitors.notTraded"]);
    expect(town.sim.hash()).toBe(hash);
    expect(town.order(buy(10))).toEqual([]);
    expect(bread(town).load).toBe(0);
  });

  it("is refused whole where the stores have no room, by the steward's own rule too, or the purse no rings", () => {
    const limited = eve2();
    standing(limited);
    expect(limited.order(storeRule(AT.granary, "barley", "limit", inGranary2(limited) + 8))).toEqual([]);
    expect(bread(limited).room).toBe(8);
    expect(limited.order(buy(9))).toEqual(["reject.visitors.room"]);
    expect(limited.order(buy(8))).toEqual([]);
    const poor = changed(visited(), (doc) => { doc.city.funds = 11; });
    expect(poor.order(buy(3))).toEqual(["reject.visitors.ourPurse"]);
    expect(poor.order(buy(2))).toEqual([]);
    expect(poor.view.funds).toBe(3);
  });

  it("\"all\" buys what the town lacks until the harvest is in, and nothing when the bread lasts", () => {
    const poor = stocked(visited(), 0);
    const { need, room } = bread(poor);
    expect(need).toBeGreaterThan(0);
    const row = quoteDeal(offer(poor), [], [0]).buys[0];
    expect(row?.all).toBe(Math.min(need, room, row?.most ?? 0));
    // What it buys is no longer missing; what it eats meanwhile is less still.
    const before = need;
    expect(poor.order(buy(1))).toEqual([]);
    expect(bread(poor).need).toBe(before - 1);
    const rich = stocked(poor, 500);
    expect(bread(rich).need).toBe(0);
    expect(quoteDeal(offer(rich), [], [0]).buys[0]).toMatchObject({ all: 0, most: Math.min(bread(rich).room, Math.trunc(rich.view.funds / 4)) });
    // More than the need is allowed: it is said, not forbidden.
    expect(rich.order(buy(5))).toEqual([]);
  });

  it("keeps the book of goods whole: made and brought is what was used, lost, sold and is held", () => {
    const town = eve2();
    const book = bookkeeper(town, quiet2);
    book.run(monthStart("stalk"));
    expect(town.eventsOf("visitorsArrived")).toMatchObject([{ gift: 20 }]);
    expect(town.order(buy(7))).toEqual([]);
    book.check();
    book.run(monthStart("sickle"));
    expect(book.sum.brought[BARLEY]).toBe(27);
  });
});

describe("whom it calls on", () => {
  it("a hungry town as well, but none that is thirsty, on fire, too small or without a granary", () => {
    const base = eve();
    const hungry = changed(base, (doc) => { doc.city.townStood = 1; doc.city.famineMonths = 1; });
    nextDay(hungry);
    expect(visit(hungry)?.stage).toBe("coming");
    const razed = base.fork();
    expect(razed.order(demolishArea(...TOWN.granary, ...TOWN.granary))).toEqual([]);
    const cases: [string, Town][] = [
      ["thirst", changed(base, (doc) => { doc.city.townStood = 1; doc.city.thirstMonths = 1; })],
      ["fire", changed(base, (doc) => { (doc.buildings.columns["burnDays"] as Uint8Array)[townSlot(base, TOWN.post)] = 3; })],
      ["small", changed(base, (doc) => { first(doc).terms[4] = 5000; })],
      ["no granary", razed],
    ];
    for (const [what, town] of cases) {
      nextDay(town);
      expect(visit(town), what).toBeNull();
    }
    expect(razed.order(placeBuilding("granary", ...TOWN.granary))).toEqual([]);
    nextDay(razed);
    expect(visit(razed)?.stage).toBe("coming");
  });
});

describe("a save", () => {
  it("in the middle of a visit goes on as the town itself does, with the load and the gift as they were", () => {
    const town = visited();
    expect(town.order(buy(5))).toEqual([]);
    const other = townOf(loadSim(content, town.sim.serialize()));
    expect(offer(other)).toEqual(offer(town));
    expect(bread(other).load).toBe(35);
    for (const one of [town, other]) {
      expect(one.order(buy(5))).toEqual([]);
      nextDay(one, 250);
    }
    expect(other.sim.hash()).toBe(town.sim.hash());
    expect(town.eventsOf("visitorsArrived").slice(1).every((event) => event.gift === 0)).toBe(true);
  });

  it("whose load, gift or good cannot be is refused", () => {
    const doc = (): Doc => visited().sim.serialize();
    const broken = (change: (one: Doc) => void): (() => unknown) => () => {
      const one = doc();
      change(one);
      return loadSim(content, one);
    };
    expect(broken((one) => { one.systems.visitors.numbers["loadLeft"] = 61; })).toThrow();
    expect(broken((one) => { first(one).giftGiven = 2; })).toThrow();
    expect(broken((one) => { first(one).wares[5] = 0; })).toThrow();
    expect(broken((one) => { first(one).wares[7] = 61; })).toThrow();
  });
});
