// What the player is told of trade with partner towns, of what a neighbour asks for and of the valley's share (decision
// D_trade_pages): the pages beside the core's own answers, which of it is a card, and the Almanac. The town is that of purse-town.ts;
// no mission of the game has these rules yet, so the terms are written here and the goods yard is made into a caravan rest.
import { describe, expect, it } from "vitest";
import { createValleyCards } from "../../apps/game/src/herald/valleyCards";
import { createValleyReader, type ValleyPlaces } from "../../apps/game/src/loop/townValley";
import { buildBook } from "../../apps/game/src/refbook/book";
import { loadTownSheet, textCatalogues } from "../../packages/content/src/index";
import type { ContentDb } from "../../packages/content/src/index";
import { loadValleyMap, routeTexts, withRoutes } from "../../packages/content/src/routesSet";
import { compileContent } from "../../packages/content/src/index";
import { rawMission2Content } from "../../packages/content/src/mission2";
import { loadSim } from "../../packages/sim-core/src/index";
import type { Command, SimEvent } from "../../packages/sim-core/src/index";
import { placeBuilding } from "./dsl";
import { AT, mission2, purseTown, quiet2, slotOf2, fillGranary } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, goodIndex, townOf } from "./town";
import type { Town } from "./town";

const words = (["ru", "en"] as const).map((language): Readonly<Record<string, string>> => ({ ...textCatalogues[language], ...routeTexts[language] }));
const hasWords = (...keys: readonly (string | undefined)[]): void => { for (const key of keys) if (key !== undefined) for (const catalogue of words) expect(catalogue[key], key).toBeTruthy(); };

const db: ContentDb = {
  ...quiet2,
  buildings: quiet2.buildings.map((kind) => (kind.id === "goods_yard" && kind.storage !== null
    ? { ...kind, workers: 0, storage: { ...kind.storage, trades: "land" as const, accepts: ["food" as const, ...kind.storage.accepts] } } : kind)),
};
const month = (name: string): number => MONTHS.indexOf(name);
const [BARLEY, DATES] = [goodIndex("barley"), goodIndex("dates")];
const TERMS = {
  valleySharePercent: 40,
  trade: { routes: [{ partner: "karsh_heights", kind: "land", cost: 300, months: [month("mudfoot"), month("sickle")], load: 60, stayDays: 4, sells: [{ good: DATES, price: 9, quota: 100 }], buys: [{ good: BARLEY, price: 3, quota: 60 }] }], closures: [], priceChanges: [] },
  requests: { fromYear: 1, askDays: 240, answerDays: 24, noticeMonth: month("dust"), rows: [{ from: "tehal", good: BARLEY, units: 100, months: 6, rings: 200, residents: 1, turnYear: 0, turnRouteDays: 0 }] },
};
type Doc = ReturnType<Town["sim"]["serialize"]>;
const changed = (town: Town, change: (doc: Doc) => void): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(db, doc), db);
};
/** So much barley in the granary of a town that had none. */
const withBarley = (town: Town, units: number): Town => changed(town, ({ stores: { stock } }) => {
  const rows = [...Array.from(stock.slots, (at, i) => [at, stock.columns[i] as number, stock.values[i] as number] as const).filter(([, good]) => good !== BARLEY), [slotOf2(town, AT.granary), BARLEY, units] as const];
  rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  stock.slots = Int32Array.from(rows, (row) => row[0]);
  stock.columns = Uint8Array.from(rows, (row) => row[1]);
  stock.values = Uint16Array.from(rows, (row) => row[2]);
});
const found = (rest = true): Town => {
  const town = purseTown(TERMS, {}, 11, db);
  if (rest) expect(town.order(placeBuilding("goods_yard", 0, 8))).toEqual([]);
  return town;
};
const reader = (town: Town, places: ValleyPlaces | null = null) => createValleyReader({ places, view: town.view, content: db, mission: { ...mission2, allowedBuildings: db.buildings.map((_, i) => i) }, picture: () => null, tuning: loadTownSheet().trade });
const page = (town: Town) => {
  const sample = reader(town).trade();
  if (sample === null) throw new Error("test: no page of trade");
  for (const line of [...sample.faults, ...sample.partners.flatMap((one) => [one.state, one.hold]), ...sample.goods.map((row) => row.now)]) hasWords(line?.key);
  return sample;
};
const asks = (town: Town) => {
  const sample = reader(town).requests();
  if (sample === null) throw new Error("test: no page of requests");
  return sample;
};
const cardsOf = (town: Town) => {
  const cards = createValleyCards(town.view, db, 24);
  if (cards === null) throw new Error("test: no cards");
  return cards;
};
const told = (town: Town, event: SimEvent, cards = cardsOf(town)) => {
  const messages = cards.events(event);
  for (const one of messages) hasWords(one.textKey, one.adviceKey);
  return messages.map((one) => [one.topic, one.quiet === true]);
};
const OPEN: Command = { kind: "openRoute", partner: "karsh_heights" };
const rule = (good: string, policy: "none" | "import" | "export", units: number): Command => ({ kind: "setTradePolicy", good, policy, units });

describe("the page of trade", () => {
  it("names the building that is missing, then the rings, then nothing", () => {
    expect(page(found(false)).partners[0]).toMatchObject({ open: false, hold: { key: "council.trade.hold.none" }, build: { choice: { kind: "building", id: "goods_yard" } } });
    const town = found();
    expect(page(town).partners[0]).toMatchObject({ hold: null, build: null, cost: 300 });
    expect(page(changed(town, (doc) => { doc.city.funds = 120; })).partners[0]?.hold).toMatchObject({ key: "council.trade.hold.funds", params: { missing: { count: 180 } } });
  });

  it("says after opening that no good has a rule, and what each rule does as the stores stand", () => {
    const town = withBarley(found(), 130);
    expect(page(town).faults).toEqual([]);
    expect(town.order(OPEN)).toEqual([]);
    expect(page(town).faults.map((line) => line.key)).toEqual(["council.trade.fault.noRules"]);
    const barley = () => page(town).goods.find((row) => row.good === "barley");
    const stored = barley()?.stored ?? 0;
    expect(stored).toBe(130);
    // The first number of a rule to sell sells nothing of what lies there.
    const first = barley()?.first.export ?? 0;
    expect(first).toBe(140);
    // And with empty stores before the harvest it does not start at none.
    expect(page(found()).goods.find((row) => row.good === "barley")?.first.export).toBe(60);
    town.order(rule("barley", "export", first), rule("dates", "import", 40));
    expect(barley()).toMatchObject({ choices: ["none", "export"], rule: "export", now: { key: "council.trade.now.keeps" } });
    expect(page(town).goods.find((row) => row.good === "dates")).toMatchObject({ choices: ["none", "import"], now: { key: "council.trade.now.wanted", params: { units: 40 } } });
    town.order(rule("barley", "export", stored - 15));
    expect(barley()?.now).toEqual({ key: "council.trade.now.spare", params: { units: 15 } });
    expect(page(changed(town, (doc) => { doc.city.funds = -1; })).faults.map((line) => line.key)).toEqual(["council.trade.fault.debt"]);
    expect(page(changed(town, (doc) => { doc.city.funds = 1; })).faults.map((line) => line.key)).toEqual(["council.trade.fault.low"]);
  });

  it("warns when the rules to sell would leave the town short of food before the harvest", () => {
    const settled = found();
    fillGranary(settled);
    settled.run(settled.view.tick + 2 * TICKS_PER_MONTH);
    expect(settled.view.city().population).toBeGreaterThan(0);
    const town = withBarley(settled, 61);
    town.order(OPEN, rule("barley", "export", 200));
    expect(page(town).faults.map((line) => line.key)).toEqual([]);
    town.order(rule("barley", "export", 0));
    const short = page(town).faults.find((line) => line.key === "council.trade.fault.food")?.params?.["units"] as number;
    expect(short).toBeGreaterThan(0);
    expect(town.view.mission.trade()?.foodShort).toBe(short);
    // They take sixty a year: what lies above that stays, whatever the rule says.
    expect(withBarley(town, 62).view.mission.trade()?.foodShort).toBe(short - 1);
    expect(withBarley(town, 62 + short).view.mission.trade()?.foodShort).toBe(0);
    const cards = cardsOf(town);
    expect(cards.look().map((one) => one.topic)).toContain("route.food");
    expect(cards.look()).toEqual([]);
    town.order(rule("barley", "none", 0));
    expect(cards.standing().map((one) => one.topic)).not.toContain("route.food");
  });

  it("a rule for a good nobody trades yet says that the route is closed", () => {
    const town = found();
    town.order(rule("barley", "export", 0));
    expect(page(town).goods.find((row) => row.good === "barley")?.now?.key).toBe("council.trade.now.closed");
  });
});

describe("requests, the word and the share", () => {
  const town = found();
  const end = town.view.tick + 2 * TICKS_PER_YEAR;
  while (town.view.mission.request() === null && town.view.tick < end) town.run(town.view.tick + TICKS_PER_DAY);

  it("the page is the core's answer, and names what lies in the stores", () => {
    const answer = town.view.mission.request();
    expect(asks(town).open).toMatchObject({ fromKey: "place.tehal.name", units: 100, taken: false, stored: answer?.stored, daysLeft: answer?.daysLeft, blocked: null });
    hasWords("place.tehal.name", "place.karsh_heights.name");
  });

  it("a request stands open under \"now\" until it is answered, and once more in its last days", () => {
    const cards = cardsOf(town);
    expect(cards.look().map((one) => one.topic)).toEqual(["request.asked"]);
    expect([cards.look(), cards.standing().map((one) => one.topic)]).toEqual([[], ["request.asked"]]);
    const taken = town.fork();
    expect(taken.order({ kind: "answerRequest", take: true })).toEqual([]);
    const after = cardsOf(taken);
    expect(after.look()).toEqual([]);
    taken.run(taken.view.tick + ((taken.view.mission.request()?.daysLeft ?? 0) - 20) * TICKS_PER_DAY);
    const last = after.look();
    expect(last.map((one) => one.topic)).toEqual(["request.last"]);
    hasWords(...last.flatMap((one) => [one.textKey, one.adviceKey]));
  });

  it("the share is a line of the purse all year long", () => {
    const line = reader(town).share();
    expect(line).toMatchObject({ key: "council.treasury.share", params: { percent: 40, rings: { count: town.view.mission.share()?.due } } });
    hasWords(line?.key);
  });
});

describe("the Herald", () => {
  const town = found();
  const named = { from: "tehal", good: BARLEY, units: 100, turn: false };
  const visit = (sold: number, bought: number): SimEvent => ({
    kind: "routeTraded", partner: "karsh_heights", id: 1, funds: 0, sold: sold === 0 ? [] : [{ good: BARLEY, units: 1, rings: sold }], bought: bought === 0 ? [] : [{ good: DATES, units: 1, rings: bought }],
  });

  it("puts a visit that went well into the bell and makes no card of it", () => {
    for (const [sold, bought] of [[9, 0], [0, 9], [9, 9]] as const) expect(told(town, visit(sold, bought))).toEqual([["route.traded", true]]);
  });

  it("says once that nothing moved, and again only after a visit that traded", () => {
    const cards = cardsOf(town);
    expect([visit(0, 0), visit(0, 0), visit(5, 0), visit(0, 0)].map((event) => told(town, event, cards).map(([topic]) => topic))).toEqual([["route.light"], [], ["route.traded"], ["route.light"]]);
  });

  it("tells of a visit that was lost once for each cause, until one trades", () => {
    const cards = cardsOf(town);
    const lost = (reason: "noPost" | "noHands" | "noWay"): SimEvent => ({ kind: "routeMissed", partner: "karsh_heights", reason });
    expect(["noPost", "noPost", "noHands", "noWay"].map((reason) => told(town, lost(reason as "noPost"), cards).length)).toEqual([1, 0, 1, 1]);
    told(town, visit(5, 0), cards);
    expect(told(town, lost("noPost"), cards)).toEqual([["route.missed.noPost", false]]);
  });

  it.each([
    [{ kind: "routeOpened", partner: "karsh_heights", route: "land", cost: 300, funds: 0 }, "route.opened", false],
    [{ kind: "routeOpened", partner: "upper_nabet", route: "river", cost: 300, funds: 0 }, "route.opened", false],
    [{ kind: "routesClosing", route: "river", year: 3, months: [2, 3] }, "route.closing", false],
    [{ kind: "routesClosing", route: "land", year: 3, months: [2] }, "route.closing", false],
    ...(["up", "down"] as const).flatMap((way) => (["buys", "sells"] as const).map((side) => [{ kind: "priceForetold", partner: "karsh_heights", side, good: BARLEY, why: "canopies", from: 4, price: way === "up" ? 5 : 3, year: 3, month: 2 }, "route.price", false] as const)),
    [{ kind: "priceChanged", partner: "karsh_heights", side: "buys", good: BARLEY, why: "canopies", from: 4, price: 5 }, "route.price", true],
    [{ kind: "requestForetold", ...named }, "request.foretold", false],
    [{ kind: "requestAnswered", ...named, taken: false, late: true }, "request.late", false],
    [{ kind: "requestKept", ...named, amount: 200, kept: 1, funds: 0 }, "request.kept", false],
    [{ kind: "requestBroken", ...named, sent: 40, broken: 1 }, "request.broken", false],
    [{ kind: "valleyShare", due: 400, paid: 400, years: 1, funds: 0 }, "share.sent", true],
    [{ kind: "valleyShare", due: 400, paid: 90, years: 1, funds: 0 }, "share.sent", true],
  ] as const)("%j", (event, topic, quiet) => {
    expect(told(town, event as SimEvent)).toEqual([[topic, quiet]]);
  });

  it("has nothing to say in a mission without any of it", () => {
    const plain = purseTown({}, {}, 11, db);
    expect(createValleyCards(plain.view, db, 24)).toBeNull();
    const none = createValleyReader({ view: plain.view, content: db, mission: mission2, picture: () => null, tuning: loadTownSheet().trade });
    expect([none.trade(), none.requests(), none.share()]).toEqual([null, null, null]);
  });
});

describe("the Valley Map", () => {
  const map = loadValleyMap();
  const naveth = { mission: { id: "m01_first_furrow", townKey: "mission.m01_first_furrow.town" }, note: { year: 4, residents: 410 } };

  it("has the player's town, the partners, who asks, and the towns that were finished", () => {
    const town = found();
    const end = town.view.tick + 2 * TICKS_PER_YEAR;
    while (town.view.mission.request() === null && town.view.tick < end) town.run(town.view.tick + TICKS_PER_DAY);
    const places = reader(town, { map, towns: [naveth] }).map()?.places ?? [];
    expect(places.map(({ id, here, partner, won }) => [id, here ? "here" : partner ? "partner" : won === null ? "asks" : "won"])).toEqual([["karsh_heights", "partner"], ["tehal", "asks"], ["naveth", "won"], ["here", "here"]]);
    expect(places.find((place) => place.id === "naveth")?.won).toEqual({ year: 4, residents: 410 });
    expect(places.filter((place) => place.asks).map((place) => place.id)).toEqual(["tehal"]);
    hasWords(...places.map((place) => place.nameKey));
  });

  it("puts a town it does not know in its own place, and is not there without the data of the places", () => {
    const at = (places: ValleyPlaces["map"]["places"]) => reader(found(), { map: { ...map, places }, towns: [] }).map()?.places.find((place) => place.here)?.at;
    expect(at(map.places)).toEqual(map.elsewhere);
    expect(at([...map.places, { id: "own", mission: mission2.id, at: [1, 2] }])).toEqual([1, 2]);
    expect(reader(found()).map()).toBeNull();
  });
});

it("the Almanac has the neighbours, the word, the share and the caravan leader, with every word in both languages", () => {
  const [raw] = rawMission2Content.missions as [Record<string, unknown>];
  const goods = [{ good: "barley", price: 3, quota: 60 }];
  const content = compileContent(withRoutes({
    ...rawMission2Content,
    missions: [{
      ...raw, allowedBuildings: [...(raw["allowedBuildings"] as string[]), "caravan_rest", "river_dock"], treasury: { ...(raw["treasury"] as object), valleySharePercent: 40 },
      trade: { routes: [{ partner: "karsh_heights", kind: "land", cost: 300, months: ["sprout"], load: 60, stayDays: 4, sells: [], buys: goods }, { partner: "upper_nabet", kind: "river", cost: 700, months: ["sprout"], load: 150, stayDays: 4, sells: [], buys: goods }] },
      requests: { fromYear: 3, askDays: 24, answerDays: 24, noticeMonth: "dust", rows: [{ from: "tehal", good: "barley", units: 100, months: 8, rings: 200, residents: 60 }] },
    }],
  }));
  const [mission] = content.missions;
  if (mission === undefined) throw new Error("test: no mission");
  const book = buildBook({ content, mission, keys: [], picture: (category, id) => `${category}/${id}` });
  const entries = book.sections.flatMap((section) => section.entries);
  const ids = entries.map((entry) => entry.id);
  expect(book.sections.find((section) => section.id === "trade")?.entries.map((entry) => entry.id)).toEqual(["trade.routes", "trade.karsh_heights", "trade.upper_nabet", "trade.requests", "trade.share"]);
  expect(ids).toEqual(expect.arrayContaining(["people.route_leader", "buildings.caravan_rest", "buildings.river_dock"]));
  for (const entry of entries.filter((one) => /^trade\.|route_leader|caravan_rest|river_dock/.test(one.id))) {
    hasWords(entry.titleKey, ...entry.lines.map((line) => line.key), ...entry.figures.flatMap((figure) => (/^(ui\.status|book\.n|guide\.span)/.test(figure.value.key) ? [figure.labelKey] : [figure.labelKey, figure.value.key])));
    for (const see of entry.see ?? []) expect(ids, `${entry.id} leads to ${see}`).toContain(see);
  }
});
