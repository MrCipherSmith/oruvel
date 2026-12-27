// Trade routes (decision D_trade_routes; sim-core systems/trade/routes.ts): opening, the rule of a good, visits, quotas,
// closed months, and that all of it survives a save. The town is that of purse-town.ts. No mission of the game has routes
// yet, and no building receives them, so the goods yard of data set 2 is made into a caravan rest here.
import { describe, expect, it } from "vitest";
import { ContentError, compileContent } from "../../packages/content/src/index";
import type { ContentDb, RequestDef, TradeRouteDef } from "../../packages/content/src/index";
import { loadSim } from "../../packages/sim-core/src/index";
import type { Command, SimEvent, TradePolicy } from "../../packages/sim-core/src/index";
import { rawKeepersContent } from "../../tools/settler/src/keepers";
import { placeBuilding } from "./dsl";
import { AT, onLine, purseTown, quiet2, slotOf2 } from "./purse-town";
import { DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, goodIndex, townOf } from "./town";
import type { Town } from "./town";

const [BARLEY, BASKETS, DATES] = [goodIndex("barley"), goodIndex("baskets"), goodIndex("dates")];
const month = (id: string): number => MONTHS.indexOf(id);

/** The goods yard receives caravans and works without hands, so that no scenario waits for them; `workers` gives it some. */
const dbOf = (workers = 0): ContentDb => ({
  ...quiet2,
  buildings: quiet2.buildings.map((kind) => (kind.id === "goods_yard" && kind.storage !== null
    ? { ...kind, workers, storage: { ...kind.storage, trades: "land" as const, accepts: ["food" as const, ...kind.storage.accepts] } } : kind)),
});
const db = dbOf();
const REST = [0, 8] as const;

const partner = (more: Partial<TradeRouteDef> = {}): TradeRouteDef => ({
  partner: "karsh_heights", kind: "land", cost: 300, months: [month("mudfoot"), month("stalk"), month("sickle")], load: 60, stayDays: 4,
  sells: [{ good: DATES, price: 9, quota: 100 }], buys: [{ good: BARLEY, price: 3, quota: 100 }], ...more,
});
const terms = (routes: readonly TradeRouteDef[] = [partner()], more: object = {}): object => ({ trade: { routes, closures: [], priceChanges: [], ...more } });
const OPEN: Command = { kind: "openRoute", partner: "karsh_heights" };
const rule = (good: string, policy: TradePolicy, units = 0): Command => ({ kind: "setTradePolicy", good, policy, units });

type Doc = ReturnType<Town["sim"]["serialize"]>;
const changed = (town: Town, change: (doc: Doc) => void, content = db): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(content, doc), content);
};
/** Exactly so much of a good in the granary and none of it anywhere else. */
const withStock = (town: Town, good: number, units: number): Town => changed(town, ({ stores: { stock } }) => {
  const slot = slotOf2(town, AT.granary);
  const rows = Array.from(stock.slots, (at, i) => [at, stock.columns[i] as number, stock.values[i] as number] as const).filter(([, g]) => g !== good);
  if (units > 0) rows.push([slot, good, units]);
  rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  stock.slots = Int32Array.from(rows, (r) => r[0]);
  stock.columns = Uint8Array.from(rows, (r) => r[1]);
  stock.values = Uint16Array.from(rows, (r) => r[2]);
});
/** What the first partner has bought of its first good this year, and for how many rings. */
const townWithUsed = (town: Town, used: number, rings: number): Town => changed(town, ({ systems: { trade: { goodNames, routes } } }) => {
  const numbers = routes[0]?.buys[0]?.numbers as Int32Array;
  numbers[goodNames.indexOf("used")] = used;
  numbers[goodNames.indexOf("rings")] = rings;
});
const withFunds = (town: Town, funds: number): Town => changed(town, (doc) => { doc.city.funds = funds; });
const trade = (town: Town): NonNullable<ReturnType<Town["view"]["mission"]["trade"]>> => {
  const answer = town.view.mission.trade();
  if (answer === null) throw new Error("test: no routes");
  return answer;
};
const route = (town: Town, i = 0): ReturnType<typeof trade>["routes"][number] => trade(town).routes[i] as ReturnType<typeof trade>["routes"][number];
const stored = (town: Town, good: number): number => trade(town).policies.find((row) => row.good === good)?.stored ?? -1;
const told = <K extends SimEvent["kind"]>(town: Town, kind: K): Extract<SimEvent, { kind: K }>[] => town.eventsOf(kind);
/** The last tick before a month, and the tick after its first. */
const eveOf = (id: string, year = 0): number => year * TICKS_PER_YEAR + month(id) * TICKS_PER_MONTH;

/** A town with a caravan rest and an open route, on the eve of the first visit. */
function openTown(routes?: readonly TradeRouteDef[], more: object = {}, extra: object = {}, content = db): Town {
  const town = purseTown({ ...terms(routes, more), ...extra }, {}, 11, content);
  expect(town.order(placeBuilding("goods_yard", REST[0], REST[1]))).toEqual([]);
  return town;
}
function eve(...rules: Command[]): Town {
  return eveIn(db, ...rules);
}
function eveIn(content: ContentDb, ...rules: Command[]): Town {
  const town = openTown(undefined, {}, {}, content);
  expect(town.order(OPEN, ...rules)).toEqual([]);
  town.run(eveOf("mudfoot"));
  return town;
}
const visitNow = (town: Town): Town => {
  town.run(town.view.tick + 1);
  return town;
};

describe("opening a route", () => {
  it("costs its rings once and needs a building that receives it", () => {
    const bare = purseTown(terms(), {}, 11, db);
    expect(bare.order(OPEN)).toEqual(["reject.route.noRest"]);
    expect(route(bare)).toMatchObject({ open: false, post: "none", refused: "reject.route.noRest", nextInDays: -1 });
    const town = openTown([partner(), partner({ partner: "upper_nabet", kind: "river" })]);
    const before = town.view.funds;
    expect(town.order(OPEN)).toEqual([]);
    expect(town.view.funds).toBe(before - 300);
    expect(onLine(town.view, "ledger.trade").thisYear).toBe(-300);
    expect(told(town, "routeOpened")).toMatchObject([{ partner: "karsh_heights", cost: 300 }]);
    expect(route(town)).toMatchObject({ open: true, post: "works", refused: "reject.route.open" });
    expect(town.order(OPEN, { kind: "openRoute", partner: "upper_nabet" }, { kind: "openRoute", partner: "nobody" })).toEqual(["reject.route.open", "reject.route.noDock", "reject.route.unknown"]);
  });

  it("is never paid on credit", () => {
    const town = withFunds(openTown(), 299);
    expect(town.order(OPEN)).toEqual(["reject.funds.short"]);
    expect(town.view.funds).toBe(299);
  });

  it("moves nothing by itself: every good starts at \"do not trade\"", () => {
    const town = visitNow(withStock(eve(), BARLEY, 300));
    expect(told(town, "routeTraded")).toMatchObject([{ bought: [], sold: [] }]);
    expect(stored(town, BARLEY)).toBe(300);
  });

  it("a mission without routes knows none of it", () => {
    const town = purseTown();
    expect(town.view.mission.trade()).toBeNull();
    expect(town.order(OPEN, rule("barley", "export", 5))).toEqual(["reject.route.unknown", "reject.trade.nobody"]);
  });
});

describe("a visit", () => {
  it("buys what lies above the mark, to the last unit", () => {
    const town = withStock(eve(rule("barley", "export", 200)), BARLEY, 240);
    const before = town.view.funds;
    visitNow(town);
    expect(told(town, "routeTraded")).toMatchObject([{ sold: [{ good: BARLEY, units: 40, rings: 120 }], bought: [] }]);
    expect([stored(town, BARLEY), town.view.funds - before]).toEqual([200, 120]);
    expect(route(town).buys[0]).toMatchObject({ used: 40, rings: 120 });
  });

  it("takes no more than its load, and no more than the year's quota over several visits", () => {
    let town = withStock(eve(rule("barley", "export", 0)), BARLEY, 500);
    visitNow(town);
    expect(stored(town, BARLEY)).toBe(440);
    town.run(eveOf("stalk"));
    town = visitNow(withStock(town, BARLEY, 500));
    // 60 of 100 are gone: 40 are left.
    expect(stored(town, BARLEY)).toBe(460);
    town.run(eveOf("sickle"));
    town = visitNow(withStock(town, BARLEY, 500));
    expect(stored(town, BARLEY)).toBe(500);
    town.run(TICKS_PER_YEAR + 1);
    expect(route(town).buys[0]).toMatchObject({ used: 0, usedLast: 100, ringsLast: 300 });
  });

  it("sells up to the mark, for rings, into the building it came to", () => {
    const town = withStock(eve(rule("dates", "import", 30)), DATES, 10);
    const before = town.view.funds;
    visitNow(town);
    expect(told(town, "routeTraded")).toMatchObject([{ bought: [{ good: DATES, units: 20, rings: 180 }], sold: [] }]);
    expect([stored(town, DATES), before - town.view.funds]).toEqual([30, 180]);
    expect(town.view.buildings.stock(slotOf2(town, REST), DATES)).toBe(20);
  });

  it("sells what the purse can pay, and nothing to a town in debt, which can still sell", () => {
    const rules = [rule("dates", "import", 50), rule("barley", "export", 0)];
    const poor = visitNow(withStock(withFunds(eve(...rules), 40), BARLEY, 0));
    expect(told(poor, "routeTraded")).toMatchObject([{ bought: [{ units: 4 }] }]);
    expect(poor.view.funds).toBe(4);
    const owing = visitNow(withStock(withFunds(eve(...rules), -50), BARLEY, 10));
    expect(told(owing, "routeTraded")).toMatchObject([{ bought: [], sold: [{ units: 10, rings: 30 }] }]);
    expect(owing.view.funds).toBe(-20);
  });

  it("keeps what was promised to a neighbour", () => {
    const asked: RequestDef = { from: "naveth", good: BARLEY, units: 100, months: 6, rings: 10, residents: 1, turnYear: 0, turnRouteDays: 0 };
    let town = openTown([partner({ months: MONTHS.map((_, i) => i), stayDays: 1 })], {}, { requests: { fromYear: 1, askDays: 240, answerDays: 24, noticeMonth: 9, rows: [asked] } });
    expect(town.order(OPEN)).toEqual([]);
    while (town.view.mission.request() === null) town.run(town.view.tick + TICKS_PER_DAY);
    expect(town.order({ kind: "answerRequest", take: true }, rule("barley", "export", 50))).toEqual([]);
    town = withStock(town, BARLEY, 160);
    expect(trade(town).policies.find((row) => row.good === BARLEY)).toMatchObject({ promised: 100, spare: 10 });
    town.run((Math.trunc(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH);
    town = visitNow(withStock(town, BARLEY, 160));
    expect(stored(town, BARLEY)).toBe(150);
  });

  it("waits for hands while it stands, and leaves with a word when none came", () => {
    const content = dbOf(400);
    const town = openTown(undefined, {}, {}, content);
    expect(town.order(OPEN, rule("barley", "export", 0))).toEqual([]);
    town.run(eveOf("mudfoot") + 1);
    expect(route(town)).toMatchObject({ here: true, daysLeft: 4, post: "idle" });
    town.run(eveOf("mudfoot") + 4 * TICKS_PER_DAY + 1);
    expect(route(town)).toMatchObject({ here: false, visits: 0 });
    expect(told(town, "routeTraded")).toEqual([]);
    expect(told(town, "routeMissed")).toMatchObject([{ partner: "karsh_heights", reason: "noHands" }]);
  });
});

describe("the building that receives a route", () => {
  it("is filled by visits alone, and its carters bring what was bought to the stores", () => {
    // Carters are hands of the building: here it has two.
    const town = eveIn(dbOf(2), rule("dates", "import", 60));
    // By the second year there are people enough for it.
    town.run(eveOf("mudfoot", 1));
    visitNow(town);
    const [rest, granary] = [slotOf2(town, REST), slotOf2(town, AT.granary)];
    expect(town.view.buildings.stock(rest, DATES)).toBe(60);
    town.run(town.view.tick + TICKS_PER_MONTH);
    expect(town.view.buildings.stock(rest, DATES)).toBeLessThan(60);
    expect(told(town, "goodsStored").some((event) => event.good === DATES && town.view.buildings.slotOf(event.id) === granary)).toBe(true);
    // The harvest of the year goes by: none of it ends here.
    town.run(town.view.tick + TICKS_PER_YEAR);
    expect(town.view.buildings.stock(rest, BARLEY)).toBe(0);
    const barley = told(town, "goodsStored").filter((event) => event.good === BARLEY).map((event) => town.view.buildings.slotOf(event.id));
    expect(barley.length).toBeGreaterThan(0);
    expect(barley.every((slot) => slot === granary)).toBe(true);
  });
});

describe("closed months", () => {
  it("are foretold, no visit falls due in them, and the year's quotas stay", () => {
    const town = openTown(undefined, { closures: [{ kind: "land", year: 2, months: [month("mudfoot"), month("stalk")], noticeMonths: 4 }] });
    expect(town.order(OPEN, rule("barley", "export", 0))).toEqual([]);
    town.run(eveOf("dust"));
    expect(told(town, "routesClosing")).toEqual([]);
    town.run(eveOf("dust") + 1);
    expect(told(town, "routesClosing")).toMatchObject([{ route: "land", year: 2, months: [month("mudfoot"), month("stalk")] }]);
    // One month of Dust, then the way to Sickle of the next year.
    expect(route(town).nextInDays).toBe((1 + month("sickle")) * DAYS_PER_MONTH);
    town.run(eveOf("sickle", 1));
    expect(route(town).visits).toBe(3);
    const full = visitNow(withStock(town, BARLEY, 500));
    expect(route(full).visits).toBe(4);
    expect(route(full).buys[0]).toMatchObject({ used: 60, quota: 100 });
  });
});

describe("a change of price", () => {
  const change = { partner: "karsh_heights", side: "buys" as const, good: BARLEY, year: 2, month: month("stalk"), price: 5, noticeMonths: 2, why: "canopies" };
  const priced = (): Town => openTown(undefined, { priceChanges: [change] });

  it("is foretold, holds from the first day of its month on, and counts nothing again that was sold before", () => {
    const town = priced();
    expect(town.order(OPEN, rule("barley", "export", 0))).toEqual([]);
    const eveOfNotice = eveOf("stalk", 1) - 2 * TICKS_PER_MONTH;
    town.run(eveOfNotice);
    expect([told(town, "priceForetold"), route(town).buys[0]?.next]).toEqual([[], null]);
    town.run(eveOfNotice + 1);
    expect(told(town, "priceForetold")).toMatchObject([{ partner: "karsh_heights", side: "buys", good: BARLEY, from: 3, price: 5, year: 2, month: month("stalk"), why: "canopies" }]);
    expect(route(town).buys[0]).toMatchObject({ price: 3, next: { price: 5, year: 2, month: month("stalk") } });
    town.run(eveOf("stalk", 1));
    // Sixty went in Mudfoot at the old price; forty of the quota are left for the new one.
    const before = visitNow(withStock(townWithUsed(town, 60, 180), BARLEY, 500));
    expect(told(before, "priceChanged")).toMatchObject([{ from: 3, price: 5 }]);
    expect(told(before, "routeTraded")).toMatchObject([{ sold: [{ units: 40, rings: 200 }] }]);
    expect(route(before).buys[0]).toMatchObject({ price: 5, next: null, used: 100, rings: 380 });
    before.run(2 * TICKS_PER_YEAR + 1);
    expect(route(before).buys[0]).toMatchObject({ price: 5, rings: 0, ringsLast: 380 });
    expect(told(before, "priceChanged")).toHaveLength(1);
  });

  it("goes on from a save between the notice and its day, and a damaged one is refused", () => {
    const town = priced();
    town.order(OPEN, rule("barley", "export", 0));
    town.run(eveOf("stalk", 1) - TICKS_PER_MONTH);
    const again = townOf(loadSim(db, town.sim.serialize()), db);
    for (const each of [town, again]) each.run(eveOf("stalk", 1) + 1);
    expect(again.sim.hash()).toBe(town.sim.hash());
    expect(route(again).buys[0]?.price).toBe(5);
    type Change = Doc["systems"]["trade"]["changes"][number];
    const first = (doc: Doc): Change => doc.systems.trade.changes[0] as Change;
    expect(() => changed(town, (doc) => { first(doc).partner = "nobody"; })).toThrow(expect.objectContaining({ code: "load.inconsistent" }) as Error);
    expect(() => changed(town, (doc) => { first(doc).side = "gives"; })).toThrow(expect.objectContaining({ code: "load.inconsistent" }) as Error);
    expect(changed(town, (doc) => { first(doc).why = "rain"; }).sim.hash()).not.toBe(town.sim.hash());
  });
});

describe("the turn that waits for a route", () => {
  const turn: RequestDef = { from: "orrin_marsh", good: BARLEY, units: 100, months: 10, rings: 200, residents: 1, turnYear: 8, turnRouteDays: 240 };
  const requests = { requests: { fromYear: 2, askDays: 48, answerDays: 24, noticeMonth: month("dust"), rows: [turn] } };

  it("comes in the first year that begins with a route open for so many days", () => {
    const town = openTown(undefined, {}, requests);
    town.run(TICKS_PER_MONTH);
    expect(town.order(OPEN)).toEqual([]);
    town.run(TICKS_PER_YEAR + eveOf("dust"));
    expect(told(town, "requestForetold")).toEqual([]);
    town.run(TICKS_PER_YEAR + eveOf("dust") + 1);
    expect(told(town, "requestForetold")).toMatchObject([{ from: "orrin_marsh", turn: true }]);
    expect(town.view.mission.request()).toBeNull();
  });

  it("without a route it waits for its year", () => {
    const town = openTown(undefined, {}, requests);
    town.run(3 * TICKS_PER_YEAR);
    expect(told(town, "requestForetold")).toEqual([]);
  });
});

describe("rules, saves and bad data", () => {
  it("a rule is refused for a good nobody trades that way, and \"none\" takes it back", () => {
    const town = openTown();
    expect(town.order(rule("dates", "export", 5), rule("barley", "import", 5), rule("baskets", "export"), rule("glass", "none"))).toEqual(Array(4).fill("reject.trade.nobody"));
    expect(town.order(rule("barley", "export", 70))).toEqual([]);
    expect(trade(town).policies).toMatchObject([{ good: BARLEY, policy: "export", units: 70, canImport: false, canExport: true }, { good: DATES, policy: "none", canImport: true }]);
    expect(town.order(rule("barley", "none"))).toEqual([]);
    expect(trade(town).policies[0]).toMatchObject({ policy: "none", units: 0 });
    expect(BASKETS).toBeGreaterThan(0);
  });

  it("goes on from a save in the middle of a visit as if nothing had happened", () => {
    const town = visitNow(eve(rule("barley", "export", 20), rule("dates", "import", 40)));
    const again = townOf(loadSim(db, town.sim.serialize()), db);
    expect(again.sim.hash()).toBe(town.sim.hash());
    for (const each of [town, again]) each.run(2 * TICKS_PER_YEAR);
    expect(again.sim.hash()).toBe(town.sim.hash());
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("a damaged section is refused, and every number counts for the hash", () => {
    const town = eve(rule("barley", "export", 20));
    type Row = Doc["systems"]["trade"]["routes"][number];
    const first = (doc: Doc): Row => doc.systems.trade.routes[0] as Row;
    const set = (name: string, value: number) => (doc: Doc): void => { first(doc).numbers[doc.systems.trade.names.indexOf(name)] = value; };
    const hashes = [town, ...["cost", "openedDay", "visits", "lastTradeDay"].map((name) => changed(town, set(name, 77)))].map((each) => each.sim.hash());
    hashes.push(changed(town, (doc) => { (doc.systems.trade.policies[0] as { units: number }).units = 21; }).sim.hash());
    expect(new Set(hashes).size).toBe(6);
    const bad: readonly [(doc: Doc) => void, string][] = [
      [set("open", 2), "load.inconsistent"], [set("traded", 1), "load.inconsistent"], [set("load", 0), "load.inconsistent"], [set("visits", -1), "load.badShape"],
      [(doc) => { first(doc).kind = "air"; }, "load.inconsistent"], [(doc) => { (first(doc).buys[0] as { good: string }).good = "glass"; }, "load.unknownContentId"],
      [(doc) => { (doc.systems.trade.policies[0] as { policy: string }).policy = "gift"; }, "load.badShape"],
    ];
    for (const [change, code] of bad) expect(() => changed(town, change)).toThrow(expect.objectContaining({ code }) as Error);
  });

  it("the block of a mission is checked where the data is compiled", () => {
    const land = { partner: "karsh_heights", kind: "land", cost: 300, months: ["stalk", "mudfoot"], load: 60, stayDays: 4, sells: [{ good: "dates", price: 9, quota: 300 }], buys: [{ good: "barley", price: 3, quota: 300 }] };
    const river = { ...land, partner: "upper_nabet", kind: "river", sells: [], buys: [{ good: "dates", price: 5, quota: 10 }] };
    const compiled = (block: unknown, trades: readonly string[] = ["land", "river"], requests: object = {}): ReturnType<typeof compileContent> => {
      const set = rawKeepersContent();
      const kinds = trades.map((kind) => ({
        id: `test_${kind}`, nameKey: "building.goods_yard.name", footprint: { w: 3, h: 3 }, role: "storage", cost: 100, workers: 4, sector: "storage_trade", roadAccess: { rule: "adjacent" }, placeOn: ["land"],
        storage: { capacity: 200, accepts: ["food"], carter: "carter", carters: 1, trades: kind },
        ...(kind === "river" ? { site: { resources: [], terrain: ["river"], distance: 1 } } : {}),
      }));
      return compileContent({
        ...set, buildingRules: [...set.buildingRules, { _note: "Made up for this test: buildings that receive routes.", kinds }],
        missions: set.missions.map((given) => {
          const doc = structuredClone(given) as Record<string, unknown>;
          return { ...doc, ...requests, allowedBuildings: [...(doc["allowedBuildings"] as string[]), ...kinds.map((kind) => kind.id)], trade: block };
        }),
      });
    };
    expect(compiled({ routes: [land, river], closures: [{ kind: "river", year: 6, months: ["ear"], noticeMonths: 3 }] }).missions[0]?.trade).toMatchObject({
      routes: [{ partner: "karsh_heights", months: [month("mudfoot"), month("stalk")], sells: [{ good: DATES, price: 9, quota: 300 }] }, { kind: "river" }],
      closures: [{ kind: "river", year: 6, months: [month("ear")] }],
    });
    const wrong: [unknown, RegExp, string[]?][] = [
      [{ routes: [] }, /routes/], [{ routes: [land, land] }, /karsh_heights/], [{ routes: [river] }, /no building/, ["land"]], [{ routes: [{ ...river, months: ["brim"] }] }, /highest water/],
      [{ routes: [land, { ...river, buys: [{ good: "dates", price: 9, quota: 1 }] }] }, /for no more than/], [{ routes: [{ ...land, sells: [], buys: [] }] }, /neither/],
      [{ routes: [{ ...land, sells: [...land.sells, ...land.sells] }] }, /twice/], [{ routes: [land], closures: [{ kind: "river", year: 6, months: ["ear"], noticeMonths: 3 }] }, /no partner/],
    ];
    const priced = (more: object): unknown => ({ routes: [land], priceChanges: [{ partner: "karsh_heights", side: "buys", good: "barley", year: 3, month: "ebb", price: 2, noticeMonths: 2, why: "rain", ...more }] });
    expect(compiled(priced({})).missions[0]?.trade?.priceChanges).toMatchObject([{ good: BARLEY, month: month("ebb"), price: 2 }]);
    wrong.push([priced({ good: "dates" }), /does not trade/], [priced({ partner: "nobody" }), /does not trade/], [priced({ year: 1 }), /year/], [priced({ noticeMonths: 0 }), /noticeMonths/]);
    // A price may not cross another partner's, on whatever day.
    wrong.push([{ routes: [land, { ...river, buys: [{ good: "dates", price: 5, quota: 1 }] }], priceChanges: [{ partner: "karsh_heights", side: "sells", good: "dates", year: 3, month: "ebb", price: 5, noticeMonths: 2, why: "rain" }] }, /for no more than/]);
    for (const [block, message, trades] of wrong) {
      expect(() => compiled(block, trades)).toThrow(ContentError);
      expect(() => compiled(block, trades)).toThrow(message);
    }
    const turn = { from: "naveth", good: "barley", units: 40, months: 5, rings: 100, residents: 200, turnYear: 5, turnRouteDays: 240 };
    const asks = (row: object): object => ({ requests: { fromYear: 3, askDays: 24, answerDays: 24, noticeMonth: "dust", rows: [row] } });
    expect(compiled({ routes: [land] }, undefined, asks(turn)).missions[0]?.requests?.rows[0]).toMatchObject({ turnRouteDays: 240 });
    expect(() => compiled(undefined, undefined, asks(turn))).toThrow(/without routes/);
    expect(() => compiled({ routes: [land] }, undefined, asks({ ...turn, turnYear: undefined }))).toThrow(/only the turn/);
  });
});
