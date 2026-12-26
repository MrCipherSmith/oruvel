// The way out of an empty purse (D_mission_2_way_out): the first goods yard is lent, the guide asks for
// hall and reckoner once the first baskets are paid for, and guide, Herald and the purse's page name the
// same nearest rings. The towns are the rules' own; where a state would take years, a save with one number changed.
import { describe, expect, it } from "vitest";
import { nearestRings, purseOutlook } from "../../apps/game/src/guide/earnings";
import { missionGuide } from "../../apps/game/src/guide/guide";
import { reckonerMissing } from "../../apps/game/src/guide/idleHall";
import { fullStoreAdvice, plentyMonths } from "../../apps/game/src/guide/plenty";
import { townFacts } from "../../apps/game/src/guide/townFacts";
import { HALL_FROM_PEOPLE, fieldFacts } from "../../apps/game/src/guide/townSteps";
import { createTownCards } from "../../apps/game/src/herald/townCards";
import { WATCH_TUNABLES } from "../../apps/game/src/herald/tunables";
import { createTownReader } from "../../apps/game/src/loop/townSample";
import en from "../../packages/content/text/en.json";
import ru from "../../packages/content/text/ru.json";
import { createSim, loadSim, type Command } from "../../packages/sim-core/src/index";
import { chainMap, goodOf } from "./chain-town";
import { demolishArea, placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import { mission2, quiet2, shipped2 } from "./purse-town";
import { TICKS_PER_MONTH, townOf } from "./town";
import type { Town } from "./town";

const AT = { camp: [2, 8], weaver: [5, 8], yard: [8, 8], hall: [12, 8], reckoner: [12, 5], court: [8, 4], stall: [15, 6], granary: [16, 8], post: [18, 6] } as const;
const KIND = { camp: "reed_camp", weaver: "basket_weaver", yard: "goods_yard", hall: "steward_hall", reckoner: "reckoner_office", court: "trading_court" } as const;
type Part = keyof typeof KIND;
const DEEDS = shipped2.councilSteps;

/** A town of twelve lots beside a reed bed, with the named buildings; its Council pays the shipped deeds unless `more` says otherwise. */
function reedTown(parts: readonly Part[], more: object = {}): Town {
  const town = townOf(createSim(quiet2, chainMap(), mission2({ councilSteps: DEEDS, ...more }), 11), quiet2);
  const refused = town.order(
    placeRoad("road_dirt", [2, 7], [33, 7]), placeLots("house_lot", 20, 5, 31, 6), placeLots("house_lot", 20, 8, 31, 9),
    placeBuilding("well", 26, 4), placeBuilding("well", 26, 10), placeBuilding("food_stall", ...AT.stall), placeBuilding("granary", ...AT.granary), placeBuilding("watch_post", ...AT.post),
    placePlot("flood_plot", 35, 5, 38, 8), ...parts.map((part) => placeBuilding(KIND[part], ...AT[part])),
  );
  if (refused.length > 0) throw new Error(`reedTown: refused ${refused.join(", ")}`);
  return town;
}
const months = (town: Town, count: number): void => {
  for (let m = 0; m < count; m++) {
    town.order({ kind: "devFillStorage", x: AT.granary[0], y: AT.granary[1], good: "barley" });
    town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
  }
};
/** The same town opened again from its save, with another sum in the purse. */
const reopened = (town: Town, funds: number): Town => {
  const doc = town.sim.serialize();
  return townOf(loadSim(quiet2, { ...doc, city: { ...doc.city, funds } }), quiet2);
};
const near = (town: Town) => nearestRings(town.view, quiet2);
const slot = (town: Town, part: Part): number => slotAt(town.view, AT[part][0], AT[part][1]);
const page = (town: Town) => createTownReader({ view: town.view, content: quiet2, mission: shipped2, picture: () => null })();
const cardsOf = (town: Town) => createTownCards(town.view, quiet2, WATCH_TUNABLES, (at) => ({ x: 0, y: 0, building: at }));
const guideOf = (town: Town, own: object = {}) => {
  // Bread is a step of its own, held elsewhere (town-guide.test.ts): here nobody is on the way who asks for more fields.
  const facts = { ...townFacts(town.view, quiet2), coming: 0 };
  return missionGuide({ town: facts, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: quiet2, fields: fieldFacts(facts, 0, 600), earning: near(town), funds: town.view.funds, ...own } }, false);
};

describe("a town at its limit whose baskets lie in the workshop", () => {
  const before = reedTown(["camp", "weaver", "hall", "reckoner"]);
  months(before, 8);
  const lying = before.view.buildings.stock(slot(before, "weaver"), goodOf("baskets"));
  const town = reopened(before, -300);
  months(town, 1);

  it("has the first yard lent, however old its save is, and no second one", () => {
    expect(lying).toBeGreaterThan(0);
    expect(town.view.funds).toBe(-300);
    expect(town.view.spendable("reed_camp")).toBe(0);
    const cost = quiet2.buildings.find((kind) => kind.id === "goods_yard")?.cost ?? 0;
    expect(town.view.spendable("goods_yard")).toBe(cost);
    const lent = town.fork();
    expect(lent.order(placeBuilding("goods_yard", ...AT.yard))).toEqual([]);
    expect(lent.view.funds).toBe(-300 - cost);
    expect(lent.view.spendable("goods_yard")).toBeLessThanOrEqual(0);
  });

  it("is told so by the Herald when it is opened, and by the page of the purse, in the same words", () => {
    const found = near(town);
    expect(found).toMatchObject({ id: "yard", key: "earn.yard.lying", params: { units: town.view.buildings.stock(slot(town, "weaver"), goodOf("baskets")), pays: { key: "earn.yard.deed", params: { target: 20, rings: 200 } } } });
    const cards = cardsOf(town);
    // The first look is the silent one of a town just opened; what is told there would never be heard.
    cards?.look(100);
    expect(cards?.look(101).filter((card) => card.topic === "own.unpaid")).toMatchObject([{ adviceKey: "earn.yard.lying" }]);
    expect(cards?.look(102).filter((card) => card.topic === "own.unpaid")).toEqual([]);
    expect(page(town)?.treasury?.way).toMatchObject({ key: "earn.yard.lying" });
  });

  it("comes out by following those words alone", () => {
    const own = town.fork();
    expect(own.order(placeBuilding("goods_yard", ...AT.yard))).toEqual([]);
    months(own, 10);
    // Yard and all it stood at -380: more than half of it is paid back in a year, before Naveth has asked once.
    expect(own.view.funds).toBeGreaterThan(-190);
  });
});

describe("the nearest rings, in their order", () => {
  it("name the reckoner first where a hall stands alone, and so do guide, Herald and page", () => {
    const town = reedTown(["hall"]);
    months(town, 2);
    expect(reckonerMissing(town.view, quiet2)).toMatchObject({ building: "building.reckoner_office.name" });
    expect(near(town)?.id).toBe("reckoner");
    expect(guideOf(town)).toMatchObject({ current: "purse", lineParams: { building: { key: "building.reckoner_office.name" } } });
    const topics = cardsOf(town)?.standing().map(({ topic }) => topic);
    expect(topics).toContain("own.noReckoner");
    for (const other of ["own.idleHall", "own.noHall", "own.offCord"]) expect(topics).not.toContain(other);
    expect(page(town)?.treasury?.faults.map(({ key }) => key)).toContain("council.fault.noReckoner");
    expect(town.order(placeBuilding("reckoner_office", ...AT.reckoner))).toEqual([]);
    expect(near(town)?.id).not.toBe("reckoner");
  });

  it("then the workshop that is switched off, a missing link, the hands, and the stock that grows", () => {
    const town = reedTown(["camp", "weaver", "yard"], { wareOrder: null });
    months(town, 1);
    const off = town.fork();
    off.order({ kind: "switchBuilding", x: AT.weaver[0], y: AT.weaver[1], on: false } as Command);
    expect(near(off)).toMatchObject({ id: "off", key: "earn.off.building", slot: slot(off, "weaver") });
    const less = town.fork();
    less.order(demolishArea(AT.camp[0], AT.camp[1], AT.camp[0], AT.camp[1]));
    expect(near(less)).toMatchObject({ id: "chain", params: { building: { key: "building.reed_camp.name" } } });
    let guard = 0;
    while (near(town)?.id === "hands" && guard++ < 12) months(town, 1);
    expect(near(town)).toMatchObject({ id: "stock", params: { target: 20, rings: 200 } });
  });

  it("are nothing in a town that has no purse of its own", () => {
    const town = reedTown(["camp"]);
    expect(nearestRings({ ...town.view, treasury: () => null } as Town["view"], quiet2)).toBeNull();
  });
});

describe("a town in debt that has hands for loom or yard, but not for both", () => {
  const town = reedTown(["camp", "weaver", "yard", "hall", "reckoner"], { wareOrder: null });
  months(town, 2);
  const { view } = town;
  const [granary, weaver, yard, stall] = [slotAt(view, ...AT.granary), slot(town, "weaver"), slot(town, "yard"), slotAt(view, ...AT.stall)];
  const food = goodOf("barley");
  /** The same town with 24 baskets beside the loom, nobody in the yard, and so much bread in the stall. */
  const seen = (bread: number, more: { baskets?: number; off?: boolean; people?: number } = {}): Town["view"] => {
    const { buildings } = view;
    const { population } = view.city();
    return {
      ...view, funds: -100,
      city: () => ({ ...view.city(), population: more.people ?? population, vacancy: 0 }),
      buildings: {
        ...buildings,
        efficiency: (at: number) => (at === yard ? 0 : at === weaver ? 100 : buildings.efficiency(at)),
        workers: (at: number) => (at === granary ? 6 : buildings.workers(at)),
        switchedOff: (at: number) => (at === granary && more.off === true ? "building" : null),
        stock: (at: number, good: number) => (at === weaver && good === goodOf("baskets") ? (more.baskets ?? 24) : at === stall && good === food ? bread : at === granary ? 0 : buildings.stock(at, good)),
      },
      // The tax cannot rise further: what is left is to share out the hands.
      treasury: () => { const now = view.treasury(); return now === null ? null : { ...now, taxStep: 4 }; },
    } as Town["view"];
  };

  it("is told to let the granary rest while the stall holds bread for three months, and to wake it again", () => {
    const people = 60;
    expect(nearestRings(seen(24, { people }), quiet2)).toMatchObject({ id: "hands", key: "earn.hands.off.store", slot: granary, params: { months: { count: 4 } } });
    expect(nearestRings(seen(12, { people }), quiet2)?.key).not.toBe("earn.hands.off.store");
    expect(nearestRings(seen(24, { people, off: true }), quiet2)?.key).not.toBe("earn.off.store");
    expect(nearestRings(seen(6, { people, off: true }), quiet2)).toMatchObject({ id: "off", key: "earn.off.store", slot: granary });
    expect(nearestRings(seen(24, { people, off: true, baskets: 0 }), quiet2)?.key).toBe("earn.off.store");
    // A larger town has hands for all three by the order alone, and one with rings can buy a lot.
    expect(nearestRings(seen(60, { people: 150 }), quiet2)?.key).not.toBe("earn.hands.off.store");
    expect(nearestRings({ ...seen(24, { people }), funds: 40 } as Town["view"], quiet2)?.key).not.toBe("earn.hands.off.store");
  });

  it("hears of a granary left asleep before everything else, also where no ware is wanted", () => {
    const asleep = seen(6, { people: 60, off: true });
    const facts = { ...townFacts(asleep, quiet2), coming: 0 };
    const line = missionGuide({ town: facts, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: quiet2, fields: fieldFacts(facts, 0, 600), earning: nearestRings(asleep, quiet2), funds: -100 } }, false);
    expect(line).toMatchObject({ current: "store", lineKey: "earn.off.store", page: "stores", category: null });
    const calm = { ...asleep, mission: { ...asleep.mission, councilSteps: () => [], order: () => null } } as Town["view"];
    expect(nearestRings(calm, quiet2)?.key).toBe("earn.off.store");
  });
});

describe("one step more of tax", () => {
  const town = reedTown(["camp", "weaver", "yard", "hall", "reckoner"], { wareOrder: null, councilSteps: [] });
  months(town, 8);
  const { view } = town;
  const poor = (more: object = {}, tier = 1): Town["view"] => ({
    ...view, funds: -50,
    house: (at: number) => { const home = view.house(at); return home === null ? null : { ...home, tier, nextNeeds: [{ met: false }] }; },
    treasury: () => { const now = view.treasury(); return now === null ? null : { ...now, hall: "working", ifMonthEnded: { ...now.ifMonthEnded, tax: 14, wagesDue: 20 }, ...more }; },
  }) as unknown as Town["view"];

  it("is named only in a town in debt that loses rings, once its families have their huts, and also where no ware is wanted", () => {
    expect(nearestRings(poor(), quiet2)).toMatchObject({ id: "tax", key: "earn.tax", page: "treasury", params: { rings: { count: 7 } } });
    expect(nearestRings({ ...poor(), funds: 50 } as Town["view"], quiet2)?.id).not.toBe("tax");
    expect(nearestRings(poor({}, 0), quiet2)?.id).not.toBe("tax");
    // The step above the usual is named, the highest never.
    expect(nearestRings(poor({ taxStep: quiet2.economy.defaultTaxStep + 1 }), quiet2)?.id).not.toBe("tax");
  });
});

describe("the guide asks for the hall when the baskets were paid for", () => {
  const town = reedTown(["camp", "weaver", "yard"]);
  months(town, 1);

  it("until then its step of the baskets stays open and says what is missing", () => {
    expect(guideOf(town, { deedWaits: true })).toMatchObject({ current: "craft" });
    expect(guideOf(town, { deedWaits: false, funds: 400 })).toMatchObject({ current: "purse", lineKey: "guide.step.purse", lineParams: { price: 370 } });
    expect(guideOf(town, { deedWaits: false, funds: 100 })).toMatchObject({ lineKey: "guide.step.purse.lent", lineParams: { price: 370, owed: 270 } });
    expect(guideOf(reedTown(["camp", "weaver"]))).toMatchObject({ current: "craft", lineKey: "guide.step.craft.yard" });
  });

  it("in debt a way to rings that costs none goes before one more well, and stays when every step is done", () => {
    const facts = { ...townFacts(town.view, quiet2), coming: 0 };
    const free = { free: true, line: { lineKey: "earn.yard.lying", category: "stores_trade" as const } };
    const dry = { ...facts, homesWellCouldServe: 2, homesWithoutWater: 2, housesWithoutWater: 2 };
    const ask = (funds: number, first: typeof free | null) =>
      missionGuide({ town: dry, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: quiet2, fields: fieldFacts(dry, 0, 600), earning: null, funds, first } }, false);
    expect(ask(200, free).current).toBe("well");
    expect(ask(-100, null).current).toBe("well");
    expect(ask(-100, free)).toMatchObject({ current: "craft", lineKey: "earn.yard.lying", category: "stores_trade" });
    expect(missionGuide({ town: { ...dry, wells: 0 }, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: quiet2, fields: fieldFacts(dry, 0, 600), earning: null, funds: -100, first: free } }, false).current).toBe("well");
  });

  it("and the Herald waits for as many people as the guide does", () => {
    expect(WATCH_TUNABLES.noHallFromResidents).toBe(HALL_FROM_PEOPLE);
  });
});

describe("the order's button", () => {
  it("leaves the homes and an open deed what they wait for, and the other sends all", () => {
    const town = reedTown(["camp", "weaver", "yard", "court", "hall", "reckoner"]);
    let guard = 0;
    while (town.view.mission.order() === null && guard++ < 25) months(town, 1);
    expect(town.order({ kind: "answerWareOrder", answer: "all" })).toEqual([]);
    town.order({ kind: "devFillStorage", x: AT.yard[0], y: AT.yard[1], good: "baskets" } as Command);
    const now = town.view.mission.order();
    const row = now?.goods.find(({ good }) => good === goodOf("baskets"));
    if (now == null || row === undefined) throw new Error("Naveth asks for baskets");
    expect(row.spare).toBe(Math.min(Math.max(0, row.stored - row.homes - row.deed), now.taken));
    expect(row.homes + row.deed).toBeGreaterThan(0);
    expect(now.spare.units).toBeLessThanOrEqual(now.ready.units);
    const { funds } = town.view;
    const { spare } = now;
    for (const { good, spare: units } of now.goods) if (units > 0) expect(town.order({ kind: "sendWareOrder", good: quiet2.goods[good]?.id ?? "", units })).toEqual([]);
    expect(town.view.funds - funds).toBe(spare.rings);
  });
});

describe("a purse that runs dry is spoken of before it has", () => {
  it("after two months of loss, with how long it lasts; and not while the town earns", () => {
    const town = reedTown(["camp", "weaver", "yard", "hall", "reckoner"], { startFunds: 1200, councilSteps: [], wareOrder: null });
    months(town, 3);
    const outlook = purseOutlook(town.view, quiet2);
    if (outlook === null) throw new Error("a town of huts loses rings");
    expect(outlook.months).toBe(Math.floor(town.view.funds / outlook.loss));
    const poor = reopened(town, outlook.loss * 5);
    expect(cardsOf(poor)?.standing().map(({ topic }) => topic)).toContain("own.deficit");
    expect(cardsOf(reopened(town, outlook.loss * 20))?.standing().map(({ topic }) => topic)).not.toContain("own.deficit");
    expect(cardsOf(poor)?.look(100).find((card) => card.topic === "own.deficit")).toMatchObject({ severity: "notice", textParams: { months: { count: 5 } } });
  });
});

describe("why hands are missing", () => {
  it("the page of the hands reckons with the town's own share of workers", () => {
    const town = reedTown(["camp", "weaver", "yard", "hall", "reckoner", "court"]);
    months(town, 4);
    const hands = town.view.labour();
    const { population } = town.view.city();
    expect(hands.openJobs).toBeGreaterThan(0);
    const lines = page(town)?.hands?.helps ?? [];
    expect(lines[0]).toMatchObject({ key: "council.hands.why", params: { people: population, hands: hands.workforce, more: Math.ceil((hands.openJobs * population) / hands.workforce) } });
    expect(lines).toHaveLength(3);
  });
});

describe("full granaries", () => {
  it("ask for another one only while the grain is not plenty", () => {
    const town = reedTown(["hall", "reckoner"]);
    months(town, 6);
    const more = "herald.storeFull.advice";
    const { view } = town;
    const crowd = { ...view, city: () => ({ ...view.city(), population: 5000 }) } as Town["view"];
    expect(fullStoreAdvice(crowd, quiet2, more)).toEqual({ key: more });
    const few = { ...view, city: () => ({ ...view.city(), population: 20 }), labour: () => ({ ...view.labour(), openJobs: 4 }) } as Town["view"];
    expect(plentyMonths(few, quiet2)).toBeGreaterThan(10);
    expect(fullStoreAdvice(few, quiet2, more).key).toBe("herald.plenty.hands");
    expect(fullStoreAdvice({ ...few, labour: () => ({ ...view.labour(), openJobs: 0 }) } as Town["view"], quiet2, more).key).toBe("herald.plenty.grow");
    // A stock the mission still asks for is not plenty.
    const goal = { ...few, goals: () => [{ kind: "stock", good: -1, met: false }] } as unknown as Town["view"];
    expect(fullStoreAdvice(goal, quiet2, more)).toEqual({ key: more });
  });
});

describe("the words", () => {
  it("are there in both languages", () => {
    const keys = ["reckoner", "send", "yard", "yard.lying", "yard.deed", "off", "off.building", "off.store", "hands.off.store", "tax", "hands.wait", "hands.off", "hands.off.this", "stock.workshop", "chain", "answer", "hands", "stock"].map((id) => `earn.${id}`);
    for (const catalogue of [ru, en] as Readonly<Record<string, string>>[]) for (const key of keys) expect(catalogue[key], key).toBeTruthy();
  });
});
