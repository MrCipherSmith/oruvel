// Dovar and the great feast (decision D_dovar_and_great_feasts): a Keeper who comes on a later day, his two gifts, and the second kind of feast.
// The town is that of keeper-town.ts with the documents of @rc/content/dovar laid over its data.
import { describe, expect, it } from "vitest";
import { withDovar } from "../../packages/content/src/dovarSet";
import { ContentError, compileContent, loadContentFor } from "../../packages/content/src/index";
import type { ContentDb, TradeRouteDef } from "../../packages/content/src/index";
import { loadSim } from "../../packages/sim-core/src/index";
import type { FeastAnswer } from "../../packages/sim-core/src/index";
import { rawKeepersContent } from "../../tools/settler/src/keepers";
import { placeBuilding, placeRoad } from "./dsl";
import { KESTI, UMMELU, changed, keepers, kept, keptTown, months, setNumber } from "./keeper-town";
import type { Doc } from "./keeper-town";
import { AT, fillGranary, slotOf2 } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, goodIndex, townOf } from "./town";
import type { Town } from "./town";

const compiled = compileContent(withDovar(rawKeepersContent()));
const DOVAR = 2;
const kind = (id: string): number => compiled.buildings.findIndex((one) => one.id === id);
const db: ContentDb = {
  ...compiled, missions: kept.missions, townRisk: kept.townRisk, housing: kept.housing,
  buildings: compiled.buildings.map((one) => (one.id === "goods_yard" && one.storage !== null ? { ...one, workers: 0, storage: { ...one.storage, trades: "land" as const, accepts: ["food" as const, ...one.storage.accepts] } } : one)),
};
const allowedBuildings = [...(kept.missions[0]?.allowedBuildings ?? []), kind("shrine_dovar")];
const great = db.keepers?.feast.great;
if (great == null) throw new Error("test: no great feast");
const month = (id: string): number => MONTHS.indexOf(id);
const COMES = { keeper: DOVAR, year: 2, month: month("sprout") };
const town = (more: object = {}): Town => keptTown([UMMELU, KESTI], ["ummelu"], { allowedBuildings, ...more }, db);
const [BEER, RESIN, POTTERY] = ["beer", "resin", "pottery"].map(goodIndex) as [number, number, number];

/** So many units of some goods in the goods yard, and nothing of them elsewhere. */
const withGoods = (doc: Doc, slot: number, units: readonly (readonly [number, number])[]): void => {
  const { stock } = doc.stores;
  const rows = [...Array.from(stock.slots, (at, i) => [at, stock.columns[i] as number, stock.values[i] as number] as const).filter(([, good]) => !units.some(([one]) => one === good)), ...units.map(([good, count]) => [slot, good, count] as const)];
  rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  stock.slots = Int32Array.from(rows, (row) => row[0]);
  stock.columns = Uint8Array.from(rows, (row) => row[1]);
  stock.values = Uint16Array.from(rows, (row) => row[2]);
};

describe("a Keeper who comes later", () => {
  const start = TICKS_PER_YEAR + COMES.month * TICKS_PER_MONTH;

  it("has no bond and no shrine until the day, and is like the others from then on", () => {
    const place = town({ keepersComing: [COMES] });
    expect([keepers(place).length, place.view.mission.keepersComing(), place.view.mission.allowsBuilding("shrine_dovar")]).toEqual([2, [{ keeper: DOVAR, day: start / TICKS_PER_DAY }], false]);
    expect(place.order(placeBuilding("shrine_dovar", 13, 8))).toEqual(["reject.mission.buildingNotAllowed"]);
    while (place.view.tick < start - TICKS_PER_MONTH) months(place, 1);
    fillGranary(place);
    place.run(start);
    expect([place.view.tick, place.eventsOf("keeperArrived")]).toEqual([start, []]);
    const again = townOf(loadSim(db, place.sim.serialize()), db);
    for (const one of [place, again]) {
      one.run(start + 1);
      expect(one.eventsOf("keeperArrived")).toMatchObject([{ keeper: DOVAR }]);
      expect(keepers(one)[2]).toMatchObject({ keeper: DOVAR, bond: db.keepers?.bondStart, next: null });
      expect(one.view.mission.keepersComing()).toEqual([]);
      expect(one.order(placeBuilding("shrine_dovar", 13, 8))).toEqual([]);
    }
    expect(again.sim.hash()).toBe(place.sim.hash());
    months(place, 1);
    expect(place.eventsOf("keeperArrived")).toHaveLength(1);
  });

  it("is refused by the data without a shrine, twice over, and in the first year", () => {
    const wrong = (block: object, more: readonly string[] = ["shrine_dovar"]): (() => ContentDb) => () => {
      const raw = withDovar(rawKeepersContent());
      return compileContent({ ...raw, missions: raw.missions.map((given) => ({ ...(given as object), allowedBuildings: [...(given as { allowedBuildings: string[] }).allowedBuildings, ...more], keepers: { arrived: ["ummelu", "kesti"], ...block } })) });
    };
    const coming = { keeper: "dovar", year: 2, month: "sprout" };
    expect(wrong({ coming: [coming] })().missions[0]?.keepersComing).toEqual([COMES]);
    expect(wrong({ coming: [coming] }, [])).toThrow(/no shrine/);
    expect(wrong({})).toThrow(/has not arrived/);
    expect(wrong({ coming: [coming, coming] })).toThrow(ContentError);
    expect(wrong({ coming: [{ ...coming, year: 1 }] })).toThrow(/year/);
  });
});

describe("the gifts of Dovar", () => {
  const PRICES: TradeRouteDef = { partner: "karsh_heights", kind: "land", cost: 0, months: [month("mudfoot")], load: 60, stayDays: 4, sells: [], buys: [{ good: goodIndex("barley"), price: 3, quota: 100 }] };
  const trading = (cords: number): Town => {
    const place = town({ keepers: [UMMELU, KESTI, DOVAR], trade: { routes: [PRICES], closures: [], priceChanges: [] } });
    expect(place.order(placeBuilding("goods_yard", 0, 8), { kind: "openRoute", partner: "karsh_heights" }, { kind: "setTradePolicy", good: "barley", policy: "export", units: 0 })).toEqual([]);
    while (place.view.tick < TICKS_PER_YEAR + month("mudfoot") * TICKS_PER_MONTH) months(place, 1);
    return changed(place, (doc) => { setNumber(doc.systems.keepers, "bond", cords, DOVAR); }, db);
  };

  it("five cords: partners pay a tenth more for the load, and buy no more than before", () => {
    const sold = (cords: number) => {
      const place = trading(cords);
      place.run(place.view.tick + 1);
      return [place.eventsOf("routeTraded")[0]?.sold[0], place.view.mission.trade()?.dearer];
    };
    expect(sold(4)).toEqual([{ good: goodIndex("barley"), units: 60, rings: 180 }, null]);
    expect(sold(5)).toEqual([{ good: goodIndex("barley"), units: 60, rings: 198 }, { percent: 10, keeper: DOVAR }]);
  });

  it("three cords: workshops do a tenth more, and pits and nets do not", async () => {
    const { moreWork } = await import("../../packages/sim-core/src/systems/keepers/boons");
    const place = (cords: number) => ({ content: db, state: { tick: 9 * TICKS_PER_DAY, keepers: [{ keeper: DOVAR, bond: cords }] } }) as unknown as Parameters<typeof moreWork>[0];
    expect([moreWork(place(3), POTTERY, 5, true), moreWork(place(3), POTTERY, 5), moreWork(place(2), POTTERY, 5, true)]).toEqual([1, 0, 0]);
  });
});

describe("the great feast", () => {
  const base = town({ keepers: [UMMELU, KESTI] });
  expect(base.order(placeRoad("road_dirt", [33, 7], [34, 7], [34, 9], [39, 9]), placeBuilding("goods_yard", 0, 8))).toEqual([]);
  months(base, 5);
  fillGranary(base);
  const YARD = slotOf2(base, [0, 8]);
  const ready = (beer = 20, resin = 4, more: (doc: Doc) => void = () => undefined): Town => changed(base, (doc) => { withGoods(doc, YARD, [[BEER, beer], [RESIN, resin]]); more(doc); }, db);
  const order = { kind: "holdFeast", keeper: "ummelu", great: true } as const;
  const feastOf = (place: Town): FeastAnswer => keepers(place)[UMMELU]?.feast as FeastAnswer;
  const until = (place: Town, held: number): void => { for (let i = 0; i < 90 * TICKS_PER_DAY && place.eventsOf("feastHeld").length < held; i++) place.run(place.view.tick + 1); };

  it("takes its rings, its food and its goods at once, and lifts the mood higher and longer", () => {
    const place = ready();
    const funds = place.view.funds;
    expect(feastOf(place).great).toMatchObject({ rings: 400, food: 60, prepDays: 24, mood: 7, moodDays: 120, refused: null, breaksWord: false });
    expect(place.order(order)).toEqual([]);
    expect([funds - place.view.funds, place.view.buildings.stock(YARD, BEER), place.view.buildings.stock(YARD, RESIN)]).toEqual([400, 5, 0]);
    expect(place.eventsOf("feastSet")).toMatchObject([{ great: true, rings: 400, food: 60, day: Math.floor(place.view.tick / TICKS_PER_DAY) + 24 }]);
    expect(feastOf(place)).toMatchObject({ stage: "preparing", isGreat: true });
    const again = townOf(loadSim(db, place.sim.serialize()), db);
    expect(again.sim.hash()).toBe(place.sim.hash());
    until(place, 1);
    expect(place.eventsOf("feastHeld")).toMatchObject([{ great: true, reached: true }]);
    expect([place.view.city().moodFeast, feastOf(place).moodDays, feastOf(place).held]).toEqual([7, 120, true]);
    place.run(place.view.tick + 119 * TICKS_PER_DAY);
    expect(place.view.city().moodFeast).toBe(7);
    place.run(place.view.tick + TICKS_PER_DAY);
    expect(place.view.city().moodFeast).toBe(0);
    expect(place.sim.debugCheck()).toEqual([]);
  });

  it("a small feast after it takes nothing away and adds nothing", () => {
    const place = ready();
    place.order(order);
    until(place, 1);
    place.run(place.view.tick + 30 * TICKS_PER_DAY);
    fillGranary(place);
    expect(place.order({ kind: "holdFeast", keeper: "ummelu" })).toEqual([]);
    until(place, 2);
    expect(place.eventsOf("feastHeld")[1]).toMatchObject({ great: false });
    expect([place.view.city().moodFeast, feastOf(place).isGreat]).toEqual([7, false]);
  });

  it("is refused before anything is paid, and says when it would break a promise", () => {
    const refused = (place: Town, reason: string): void => {
      const before = place.sim.hash();
      expect([place.view.mission.canHoldFeast("ummelu", true), place.order(order)]).toEqual([reason, [reason]]);
      expect(place.sim.hash()).toBe(before);
    };
    refused(ready(14), "reject.feast.goods");
    refused(ready(20, 3), "reject.feast.goods");
    refused(ready(20, 4, (doc) => { doc.city.funds = 399; }), "reject.funds.short");
    const plain = changed(base, () => undefined, { ...db, keepers: { ...(db.keepers as NonNullable<ContentDb["keepers"]>), feast: { ...(db.keepers as NonNullable<ContentDb["keepers"]>).feast, great: null } } });
    refused(plain, "reject.feast.noGreat");
    expect(feastOf(plain).great).toBeNull();
  });

  it("names a promise that it would leave without goods", () => {
    const asked = { from: "tehal", good: BEER, units: 10, months: 9, rings: 200, residents: 1, turnYear: 0, turnRouteDays: 0 };
    const place = town({ keepers: [UMMELU, KESTI], requests: { fromYear: 1, askDays: 240, answerDays: 200, noticeMonth: month("dust"), rows: [asked] } });
    expect(place.order(placeBuilding("goods_yard", 0, 8))).toEqual([]);
    while (place.view.mission.request() === null) place.run(place.view.tick + TICKS_PER_DAY);
    expect(place.order({ kind: "answerRequest", take: true })).toEqual([]);
    const yard = slotOf2(place, [0, 8]);
    const breaks = (beer: number) => feastOf(changed(place, (doc) => { withGoods(doc, yard, [[BEER, beer], [RESIN, 4]]); }, db)).great?.breaksWord;
    expect([breaks(24), breaks(25)]).toEqual([true, false]);
    expect(slotOf2(place, AT.granary)).toBeGreaterThanOrEqual(0);
  });
});

it("Dalmuth has all of it, and the missions before it have none", async () => {
  const [third, fourth] = await Promise.all([loadContentFor("m03_keepers_hill"), loadContentFor("m04_road_keepers_port")]);
  expect(third.keepers?.keepers.map(({ id }) => id)).toEqual(["ummelu", "kesti"]);
  expect([third.keepers?.feast.great, third.missions[0]?.keepersComing]).toEqual([null, []]);
  expect(fourth.missions[0]?.keepersComing).toEqual([COMES]);
  expect(fourth.keepers?.feast.great?.goods.map(({ good, units }) => [fourth.goods[good]?.id, units])).toEqual([["beer", 15], ["resin", 4]]);
  // Resin is bought, and a year's quota is one great feast.
  expect(fourth.missions[0]?.trade?.routes.flatMap((route) => route.sells.filter(({ good }) => fourth.goods[good]?.id === "resin").map((row) => row.quota))).toEqual([4]);
});
