// The caravan of the player's own first town (decision D_naveth_caravan; rule in sim-core
// systems/mission/visitors.ts and deal.ts): bread at a price, up to the load, the room of the stores and the
// purse; "all" stops at what the town lacks until the harvest; the first sack is a gift, once;
// it calls on a hungry town too; the books balance; and a save in the middle of a visit changes nothing.
// AND IT BUYS HOUSEHOLD WARE (decision D_naveth_buys_wares), wherever that lies ready, of a town in debt too; a town
// founded before it did is told so once. AND GRAIN THE TOWN CAN SPARE, at fairer prices for ware (decision D_fair_caravan_prices).
import { describe, expect, it } from "vitest";
import type { MissionDef } from "@rc/content";
import { MISSION_STATUSES, createSim, loadSim, quoteDeal } from "../../packages/sim-core/src/index";
import type { Command, SimView, VisitorOffer, VisitorsAnswer } from "../../packages/sim-core/src/index";
import { demolishArea, placeBuilding } from "./dsl";
import { bookkeeper } from "./chain-town";
import { AT, content2, mission2, onLine, purseTown, quiet2, shipped2, slotOf2 } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_YEAR, TOWN, content, foundTown, goodIndex, monthStart, sandboxMission, strictMission, tierIndex, townOf, townSlot, valley } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const BASKETS = content2.goods.findIndex((good) => good.id === "baskets");
const POTTERY = content2.goods.findIndex((good) => good.id === "pottery");
const BARLEY2 = content2.goods.findIndex((good) => good.id === "barley");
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
  it("are copied into a town of mission 2 at its founding: the second year on, Sprout and Thresh, barley to sell, baskets, pottery and spare barley to buy, one purse", () => {
    const shipped = content2.missions[0]?.visitors;
    expect(shipped).toMatchObject({ fromYear: 2, fromMonth: month("sprout"), months: [month("sprout"), month("thresh")], waitDays: 24, stayDays: 36, residents: 50, purseFirst: 200, purseStep: 50, purseMost: 300 });
    expect(shipped?.buys).toEqual([{ good: BASKETS, price: 7 }, { good: POTTERY, price: 8 }, { good: BARLEY2, price: 3 }]);
    expect(shipped?.wares).toEqual([{ ...BREAD, good: content2.goods.findIndex((good) => good.id === "barley") }]);
    const town = townOf(createSim(content2, valley(20, 6, 14), { ...mission2(), visitors: shipped } as unknown as MissionDef, 11), content2);
    const { terms, months, buys, wares } = first(town.sim.serialize());
    expect([terms.length, Array.from(months), buys.length, wares.length]).toEqual([8, [4, 8], 6, 8]);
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

// ------------------------------------------------------------------ it buys household ware

/** Beside the street of the town of mission 2, where nothing else stands. */
const SHOP = { basket_weaver: [1, 5], kiln: [4, 5], trading_court: [7, 5], goods_yard: [10, 4] } as const;
type ShopKind = keyof typeof SHOP;
type Held = Partial<Record<ShopKind, readonly [baskets: number, pottery: number]>>;
const EARLY = { ...shipped2.visitors, fromYear: 1, residents: 10 };
/** With the purse it had until D_imrel_in_mission_2, small enough to be what holds a sale. */
const SMALL = { ...EARLY, purseFirst: 120, purseStep: 0, purseMost: 120 };
/** The terms it bought on at first. */
const FIRST_TERMS = { ...SMALL, buys: [{ good: BASKETS, price: 5 }, { good: POTTERY, price: 6 }] };
/** What the same caravan was before it bought anything. */
const BEFORE = { ...SMALL, buys: [], purseFirst: 0, purseMost: 0 };

const altered = (town: Town, change: (doc: Doc) => void): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(quiet2, doc), quiet2);
};
/** The named buildings with so much ware in each, and a purse. */
function holding(town: Town, held: Held, funds: number): Town {
  return altered(town, (doc) => {
    doc.city.funds = funds;
    const cells = doc.stores.stock;
    const rows = Array.from(cells.slots, (at, i) => [at, cells.columns[i] as number, cells.values[i] as number]).filter(([, good]) => good !== BASKETS && good !== POTTERY);
    for (const kind of Object.keys(held) as ShopKind[]) (held[kind] ?? []).forEach((units, i) => { if (units > 0) rows.push([slotOf2(town, SHOP[kind]), i === 0 ? BASKETS : POTTERY, units]); });
    rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
    cells.slots = Int32Array.from(rows, (row) => row[0] as number);
    cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
    cells.values = Uint16Array.from(rows, (row) => row[2] as number);
  });
}
/** Naveth's caravan stands in the town, which has these buildings, switched off so that nothing is made meanwhile, and this ware. */
function visitedWith(held: Held, funds: number, more: object = {}): Town {
  const town = purseTown({ visitors: SMALL, ...more });
  const kinds = Object.keys(held) as ShopKind[];
  expect(town.order(...kinds.flatMap((kind): Command[] => [placeBuilding(kind, ...SHOP[kind]), { kind: "switchBuilding", x: SHOP[kind][0], y: SHOP[kind][1], on: false }]))).toEqual([]);
  town.run(monthStart("sprout") - TICKS_PER_DAY + 1);
  standing(town);
  return holding(town, held, funds);
}
const sells = (town: Town, row = 0): VisitorOffer["sells"][number] => offer(town).sells[row] as VisitorOffer["sells"][number];
const quote = (town: Town, ...units: number[]) => quoteDeal(offer(town), units, []);
const sell = (baskets: number, pottery = 0): Command => ({
  kind: "tradeWithVisitors", buy: [], sell: [{ good: "baskets", units: baskets }, { good: "pottery", units: pottery }].filter(({ units }) => units > 0),
});
const heldAt = (town: Town, kind: ShopKind, good = BASKETS): number => town.view.buildings.stock(slotOf2(town, SHOP[kind]), good);

describe("a town in debt that has baskets", () => {
  it("sells them out of the weaver's shop, with no yard, no court and no hand at work: \"all\" is all their purse pays for, and the rings go to ours", () => {
    const town = visitedWith({ basket_weaver: [24, 0] }, -300);
    expect(sells(town)).toMatchObject({ inStore: 24, at: [0, 24, 0], carried: false, homes: 0, goal: 0, forOrder: false });
    expect(quote(town).sells[0]).toMatchObject({ all: 17, most: 17, limit: "theirPurse", short: null });
    expect(town.order(sell(17))).toEqual([]);
    expect([town.view.funds, heldAt(town, "basket_weaver"), offer(town).theirs]).toEqual([-181, 7, 1]);
    expect(onLine(town.view, "ledger.trade").thisYear).toBe(119);
    // With the debt at its limit no yard could be built; now one can.
    expect(town.order(placeBuilding("goods_yard", ...SHOP.goods_yard))).toEqual([]);
  });

  it("is not told to wait for a deed it cannot do; with a yard the deed is what \"all\" leaves untouched", () => {
    const steps = { councilSteps: [{ kind: "stock", good: BASKETS, atLeast: 20, rings: 200 }] };
    expect(quote(visitedWith({ basket_weaver: [15, 0] }, -300, steps)).sells[0]).toMatchObject({ all: 15 });
    const yard = visitedWith({ basket_weaver: [15, 0], goods_yard: [0, 0] }, -300, steps);
    expect([sells(yard).goal, quote(yard).sells[0]?.all, quote(yard, 15).sells[0]?.short]).toEqual([20, 0, { of: "goal", units: 20 }]);
    // A warning and no bar.
    expect(yard.order(sell(15))).toEqual([]);
  });

  it("buys barley for what the ware brings, and for no more", () => {
    const town = visitedWith({ basket_weaver: [24, 0] }, -300);
    const deal = (units: number): Command => ({ ...sell(8), buy: [{ ware: "good", units }] }) as Command;
    expect(town.order(deal(15))).toEqual(["reject.visitors.ourPurse"]);
    expect(town.order(deal(14))).toEqual([]);
    expect([town.view.funds, offer(town).theirs]).toEqual([-300, 120]);
  });
});

describe("household ware for the caravan", () => {
  it("is counted where it lies ready and taken from the yard first, then from the workshops, from the court last", () => {
    const town = visitedWith({ goods_yard: [4, 0], basket_weaver: [5, 0], trading_court: [6, 0] }, 100);
    expect(sells(town)).toMatchObject({ inStore: 15, at: [4, 5, 6], carried: true });
    expect(town.order(sell(7))).toEqual([]);
    expect([heldAt(town, "goods_yard"), heldAt(town, "basket_weaver"), heldAt(town, "trading_court")]).toEqual([0, 2, 6]);
    expect(town.order(sell(9))).toEqual(["reject.visitors.stores"]);
    expect(town.order(sell(8))).toEqual([]);
    expect(sells(town).inStore).toBe(0);
  });

  it("is held by their purse, which comes with as much every time where it has no step", () => {
    const town = visitedWith({ goods_yard: [60, 60] }, 0);
    expect(town.order(sell(18))).toEqual(["reject.visitors.theirPurse"]);
    expect(town.order(sell(8, 8))).toEqual([]);
    expect([town.view.funds, offer(town).theirs]).toEqual([120, 0]);
    gone(town);
    expect(first(town.sim.serialize()).purseNext).toBe(120);
  });

  it("\"all\" leaves the homes what they lack, which a court brings them", () => {
    // Every home here is a hut that needs baskets to become a cottage: full shelves are four months of them.
    const town = altered(visitedWith({ goods_yard: [40, 0], trading_court: [0, 0] }, 100), (doc) => {
      const tier = doc.buildings.columns["tier"] as Uint8Array;
      for (let i = 0; i < tier.length; i++) if (((doc.buildings.columns["residents"] as Uint8Array)[i] ?? 0) > 0) tier[i] = tierIndex("mud_hut");
    });
    const { homes } = sells(town);
    expect(homes).toBe(Math.ceil((town.view.city().population * quiet2.housing.larderMaxMonths) / quiet2.housing.goodResidentsPerUnitMonth));
    expect(homes).toBeGreaterThan(0);
    const all = Math.min(17, 40 - homes);
    expect(quote(town).sells[0]).toMatchObject({ all });
    const past = 41 - homes;
    expect(quoteDeal({ ...offer(town), theirs: 9999 }, [past], []).sells[0]?.short).toEqual({ of: "homes", units: 1 });
  });

  it("\"all\" leaves what is owed on an order taken on, whichever of the wares fills it", () => {
    const at = { food: false, eaten: 0, beyond: 0, homes: 0, carried: true, goal: 0, question: 0, forOrder: true } as const;
    const two = (owed: number): VisitorOffer => ({
      theirs: 9999, ours: 0, owed, buys: [], sells: [{ ...at, good: BASKETS, price: 7, inStore: 40, at: [40, 0, 0] }, { ...at, good: POTTERY, price: 8, inStore: 30, at: [30, 0, 0] }],
    });
    expect(quoteDeal(two(30), [], []).sells.map((row) => row.all)).toEqual([40, 30]);
    // With the baskets gone the pots are the order's, and the other way round.
    expect(quoteDeal(two(30), [40, 0], []).sells.map((row) => [row.all, row.short])).toEqual([[40, null], [0, null]]);
    expect(quoteDeal(two(30), [40, 5], []).sells.map((row) => row.short)).toEqual([{ of: "order", units: 5 }, { of: "order", units: 5 }]);
    expect(quoteDeal(two(50), [], []).sells.map((row) => row.all)).toEqual([20, 20]);
    expect(quoteDeal(two(50), [20], []).sells.map((row) => row.all)).toEqual([20, 0]);
    expect(quoteDeal(two(100), [], []).sells.map((row) => row.all)).toEqual([0, 0]);
  });

  it("keeps the book of goods whole, and brings less than the order pays", () => {
    const town = visitedWith({ goods_yard: [12, 3] }, 0);
    expect(shipped2.wareOrder?.goods).toEqual([BASKETS, POTTERY]);
    const book = bookkeeper(town, quiet2);
    expect(town.order(sell(7, 2))).toEqual([]);
    book.check();
    book.run(monthStart("sickle"));
    expect([book.sum.sold[BASKETS], book.sum.sold[POTTERY]]).toEqual([7, 2]);
    for (const { good, price } of (shipped2.visitors?.buys ?? []).filter((row) => row.good !== BARLEY2)) expect(price * 100).toBeLessThan((quiet2.goods[good]?.basePrice ?? 0) * (shipped2.wareOrder?.pricePercent ?? 0));
  });

  it("does not move the caravan: it stands by the granary though a goods yard is older", () => {
    const town = visitedWith({ goods_yard: [1, 0] }, 0);
    const store = town.view.buildings.slotOf(visit(town)?.store ?? -1);
    expect(store).toBe(slotOf2(town, AT.granary));
  });
});

/** The same town with so much barley in its granary. */
function granaryWith(town: Town, units: number): Town {
  return altered(town, (doc) => {
    const cells = doc.stores.stock;
    const slot = slotOf2(town, AT.granary);
    const rows = Array.from(cells.slots, (at, i) => [at, cells.columns[i] as number, cells.values[i] as number]).filter(([at, good]) => at !== slot || good !== BARLEY2);
    rows.push([slot, BARLEY2, units]);
    rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
    cells.slots = Int32Array.from(rows, (row) => row[0] as number);
    cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
    cells.values = Uint16Array.from(rows, (row) => row[2] as number);
  });
}
const GRAIN = 2;
const deal2 = (sold: number, back = 0): Command => ({
  kind: "tradeWithVisitors", sell: sold > 0 ? [{ good: "barley", units: sold }] : [], buy: back > 0 ? [{ ware: "good", units: back }] : [],
}) as Command;

describe("grain for the caravan", () => {
  it("is sold by a town in debt that has nothing else, for less than the caravan asks for its own", () => {
    const town = granaryWith(visitedWith({}, -300), 200);
    const { buys } = offer(town);
    expect(sells(town, GRAIN)).toMatchObject({ good: BARLEY2, price: 3, food: true, inStore: 200, at: [200, 0, 0], homes: 0, forOrder: false });
    expect(sells(town, GRAIN).price).toBeLessThan(buys[0]?.price ?? 0);
    const { all, short } = quote(town).sells[GRAIN] ?? {};
    expect([all, short]).toEqual([40, null]);
    expect(town.order(deal2(40))).toEqual([]);
    expect([town.view.funds, inGranary2(town), offer(town).theirs]).toEqual([-180, 160, 0]);
    expect(onLine(town.view, "ledger.trade").thisYear).toBe(120);
  });

  it("\"all\" leaves the bread until the next harvest and for the months of reserve; what is beyond that is warned of and goes", () => {
    const base = visitedWith({}, 0);
    const { eaten, beyond } = sells(base, GRAIN);
    // Whole months of ten residents a unit, as in the shop of mission 1, and the months of reserve beyond them.
    expect(beyond).toBe(Math.ceil((base.view.city().population * (quiet2.town?.saleReserveMonths ?? 0)) / quiet2.housing.foodResidentsPerUnitMonth));
    // Whoever has something to spare lacks nothing: the row that sells and the row that buys never both ask to be used.
    const town = granaryWith(base, eaten + beyond + 7);
    expect([eaten > 0, beyond > 0]).toEqual([true, true]);
    expect([quote(town).sells[GRAIN]?.all, bread(town).need]).toEqual([7, 0]);
    expect(quote(town, 0, 0, 7).sells[GRAIN]).toMatchObject({ left: eaten + beyond, short: null });
    expect(quote(town, 0, 0, 9).sells[GRAIN]?.short).toEqual({ of: "beyond", units: 2 });
    expect(quoteDeal({ ...offer(town), theirs: 9999 }, [0, 0, beyond + 8], []).sells[GRAIN]?.short).toEqual({ of: "bread", units: 1 });
    expect(town.order(deal2(9))).toEqual([]);
    const poor = granaryWith(base, eaten - 1);
    expect([quote(poor).sells[GRAIN]?.all, quote(poor).sells[GRAIN]?.most]).toEqual([0, Math.min(40, eaten - 1)]);
  });

  it("goes one way in a deal: the other row is shut, and a command with both is refused whole", () => {
    const town = granaryWith(visitedWith({ goods_yard: [5, 0] }, 500), 300);
    const now = (sold: number, back: number) => quoteDeal(offer(town), [0, 0, sold], [back]);
    expect(now(1, 0).buys[0]).toMatchObject({ most: 0, all: 0, limit: "otherWay" });
    expect(now(0, 1).sells[GRAIN]).toMatchObject({ most: 0, all: 0, limit: "otherWay" });
    // Another good is no hindrance.
    expect(quoteDeal(offer(town), [5, 0, 0], [3])).toMatchObject({ problem: null, balance: 35 - 12 });
    expect([now(2, 2).problem, now(2, 0).problem, now(0, 2).problem, now(0, 0).problem]).toEqual(["otherWay", null, null, "nothing"]);
    const hash = town.sim.hash();
    expect(town.order(deal2(2, 2))).toEqual(["reject.visitors.otherWay"]);
    expect(town.sim.hash()).toBe(hash);
    // One deal after the other is allowed, and costs a ring for each.
    const { funds } = town.view;
    expect([town.order(deal2(10)), town.order(deal2(0, 10)), town.view.funds]).toEqual([[], [], funds - 10]);
  });

  it("keeps the book of goods whole", () => {
    const town = visitedWith({}, 0);
    const book = bookkeeper(town, quiet2);
    const sold = Math.min(5, inGranary2(town));
    expect(town.order(deal2(sold))).toEqual([]);
    book.check();
    book.run(monthStart("sickle"));
    expect([sold > 0, book.sum.sold[BARLEY2]]).toEqual([true, sold]);
  });
});

describe("a town founded on other prices", () => {
  const LET: Command = { kind: "letVisitorsBuy" };
  const started = (visitors: object = FIRST_TERMS): Town => {
    const town = purseTown({ visitors });
    town.run(monthStart("sprout") - TICKS_PER_DAY + 1);
    return town;
  };

  it("is given the terms of today once, and is the town it would have been", () => {
    const town = started();
    expect([town.view.mission.canLetBuy(), town.order(LET)]).toEqual([null, []]);
    expect(town.eventsOf("visitorsBuy")).toMatchObject([{ standing: false, purse: 200, again: true, purseOnly: false }]);
    const hash = town.sim.hash();
    expect([town.view.mission.canLetBuy(), ...town.order(LET)]).toEqual(["reject.visitors.buying", "reject.visitors.buying"]);
    expect(town.sim.hash()).toBe(hash);
    expect(town.sim.serialize().systems).toEqual(started(EARLY).sim.serialize().systems);
  });

  it("also when it had begun to buy by the same command, on what was the price then", () => {
    const town = altered(started(BEFORE), (doc) => { first(doc).buys = Int32Array.of(BASKETS, 5, POTTERY, 6); first(doc).terms[6] = 120; first(doc).purseNext = 120; });
    expect(town.order(LET)).toEqual([]);
    expect(town.sim.serialize().systems).toEqual(started(EARLY).sim.serialize().systems);
  });

  it("gets the prices in the middle of a visit, but no second purse", () => {
    const town = started();
    standing(town);
    const now = holding(town, { }, 0);
    expect(offer(now)).toMatchObject({ theirs: 120, sells: [{ price: 5 }, { price: 6 }] });
    const spent = altered(now, (doc) => { doc.systems.visitors.numbers["purse"] = 20; doc.systems.visitors.numbers["paid"] = 100; });
    for (const [one, rings] of [[now, 200], [spent, 100]] as const) {
      expect(one.order(LET)).toEqual([]);
      expect(one.eventsOf("visitorsBuy")).toMatchObject([{ standing: true, again: true }]);
      expect(offer(one)).toMatchObject({ theirs: rings, sells: [{ price: 7 }, { price: 8 }, { price: 3 }] });
      gone(one);
      expect(first(one.sim.serialize()).purseNext).toBe(200);
    }
  });

  it("gets what its purse is larger by; a grown one stays grown, within the most of today", () => {
    const purses = (next: number, most: number): number[] => {
      const town = altered(started(), (doc) => { first(doc).terms[5] = 10; first(doc).terms[6] = most; first(doc).purseNext = next; });
      standing(town);
      const before = offer(town).theirs;
      expect(town.order(LET)).toEqual([]);
      return [before, offer(town).theirs, first(town.sim.serialize()).purseNext];
    };
    expect([purses(80, 100), purses(250, 400)]).toEqual([[80, 200, 200], [250, 250, 250]]);
  });
});

describe("a town founded before the caravan bought anything", () => {
  const LET: Command = { kind: "letVisitorsBuy" };
  const old = (): Town => {
    const town = purseTown({ visitors: BEFORE });
    expect(town.order(placeBuilding("basket_weaver", ...SHOP.basket_weaver))).toEqual([]);
    town.run(monthStart("sprout") - TICKS_PER_DAY + 1);
    return town;
  };

  it("is given what the mission says today, once, and is the town it would have been", () => {
    const town = old();
    expect([town.view.mission.canLetBuy(), town.order(LET)]).toEqual([null, []]);
    expect(town.eventsOf("visitorsBuy")).toMatchObject([{ standing: false, purse: 200, again: false }]);
    expect([town.view.mission.canLetBuy(), ...town.order(LET)]).toEqual(["reject.visitors.buying", "reject.visitors.buying"]);
    const young = purseTown({ visitors: EARLY });
    expect(young.order(placeBuilding("basket_weaver", ...SHOP.basket_weaver))).toEqual([]);
    young.run(town.view.tick);
    expect(young.view.mission.canLetBuy()).toBe("reject.visitors.buying");
    expect(young.sim.serialize().systems).toEqual(town.sim.serialize().systems);
    for (const one of [town, young]) standing(one);
    expect(offer(town)).toEqual(offer(young));
  });

  it("sells to a caravan that stands there already, and goes on from a save as it is", () => {
    const town = old();
    standing(town);
    expect(offer(town)).toMatchObject({ theirs: 0, sells: [] });
    const now = holding(town, { basket_weaver: [24, 0] }, -300);
    expect(now.order(LET)).toEqual([]);
    expect(now.eventsOf("visitorsBuy")).toMatchObject([{ standing: true }]);
    const other = townOf(loadSim(quiet2, now.sim.serialize()), quiet2);
    for (const one of [now, other]) {
      expect(offer(one)).toMatchObject({ theirs: 200, sells: [{ inStore: 24 }, { inStore: 0 }, { food: true }] });
      expect(one.order(sell(15))).toEqual([]);
      expect(one.view.funds).toBe(-195);
      nextDay(one, 250);
    }
    expect(other.sim.hash()).toBe(now.sim.hash());
  });

  it("nobody else is: not another caravan's town, nor one nobody calls on, nor one that was lost", () => {
    expect(visited().view.mission.canLetBuy()).toBe("reject.visitors.buying");
    expect(purseTown({ visitors: null }).view.mission.canLetBuy()).toBe("reject.visitors.buying");
    expect(altered(old(), (doc) => { doc.city.townStood = 1; doc.city.missionStatus = MISSION_STATUSES.indexOf("lost"); }).view.mission.canLetBuy()).toBe("reject.visitors.buying");
  });
});
