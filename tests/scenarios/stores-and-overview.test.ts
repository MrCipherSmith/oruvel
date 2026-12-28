// The stores' page and the overview's page of the town's sheet, and the way of a good on the
// map (D_stores_and_overview), held to the core in towns that the rules themselves brought there.
import { describe, expect, it } from "vitest";
import { createTownReader } from "../../apps/game/src/loop/townSample";
import { storedFood } from "../../apps/game/src/loop/foodOutlook";
import { lastHarvests } from "../../apps/game/src/loop/townStores";
import { CHAIN_ROLES } from "../../apps/game/src/loop/goodChain";
import { chainPicture } from "../../apps/game/src/overview/chain";
import { ADVICE_FACTS, loadOverview, loadTownSheet, textCatalogues } from "../../packages/content/src/index";
import type { AnnalMonth } from "../../packages/sim-core/src/index";
import { SPOT, bookRow, chainTown, goodOf } from "./chain-town";
import { demolishArea, placeBuilding } from "./dsl";
import { AT, content2, playMonths, purseTown, shipped2, withFunds } from "./purse-town";
import { TICKS_PER_MONTH } from "./town";
import type { Town } from "./town";

const texts: Readonly<Record<string, string>> = textCatalogues.ru;
const tuning = loadTownSheet();
const read = (town: Town) => {
  const sample = createTownReader({ view: town.view, content: content2, mission: shipped2, picture: () => null })();
  if (sample === null) throw new Error("mission 2 has a sheet");
  return sample;
};
const good = (town: Town, id: string) => {
  const row = read(town).stores.goods.find((one) => one.good === id);
  if (row === undefined) throw new Error(`no row for ${id}`);
  return row;
};
const keysIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(keysIn);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) => (/^(key|\w+Key)$/.test(name) && typeof inner === "string" ? [inner] : keysIn(inner)));
};
const unwritten = (value: unknown): string[] => [...new Set(keysIn(value))].filter((key) => texts[key] === undefined && texts[`${key}.other`] === undefined);
const ids = (town: Town): string[] => read(town).overview.advice.map((one) => one.id);
const toMonth = (town: Town, months: number): void => {
  town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + months) * TICKS_PER_MONTH + 1);
};

describe("the food on the stores' page", () => {
  const town = purseTown();
  playMonths(town, 14);
  const months = content2.calendar.months.length;

  it("speaks of the harvest while it is on, and sets the stores against a year of eating", () => {
    const { food } = read(town).stores;
    expect(food).toMatchObject({ state: "harvest", harvestTenths: 0, line: { params: { have: bookRow(town.view, "barley").stored, need: Math.ceil(town.view.city().population * months / content2.housing.foodResidentsPerUnitMonth) } } });
    playMonths(town, 1);
  });

  it("counts the months in the stores as the knot does, and all food beside it", () => {
    const { food } = read(town).stores;
    const knot = town.view.mission.strands().flatMap((strand) => strand.knots).find((one) => content2.strands?.knots[one.knot]?.id === "year_in_store");
    expect(Math.floor(food.storesTenths / 10)).toBe(knot?.value);
    expect(food.allTenths).toBeGreaterThanOrEqual(food.storesTenths);
    const { monthIndex, dayIndex } = town.view.date();
    const harvest = content2.buildings.find((kind) => kind.plot !== null)?.plot?.harvestMonth ?? -1;
    expect(monthIndex).not.toBe(harvest);
    expect(food.harvestTenths).toBe(Math.ceil((((harvest - monthIndex + months) % months) * content2.calendar.daysPerMonth - dayIndex) * 10 / content2.calendar.daysPerMonth));
    expect(food.state).toBe("lasts");
  });

  it("counts the stores as the core's book does", () => {
    expect(storedFood(town.view, content2)).toBe(content2.goods.reduce((sum, one) => sum + (one.category === "food" ? bookRow(town.view, one.id).stored : 0), 0));
  });

  it("says that it will not last, when, and by how much, once the granary is gone; the overview then opens at the stores", () => {
    expect(town.order(demolishArea(AT.granary[0], AT.granary[1], AT.granary[0], AT.granary[1]))).toEqual([]);
    toMonth(town, 1);
    const { stores, overview } = read(town);
    const { food } = stores;
    expect(food.storesTenths).toBe(0);
    expect(food.state).toBe("short");
    expect(good(town, "barley").gap?.key).toBe("council.stores.gap.noStore");
    expect(good(town, "barley").room).toBeNull();
    const [first] = overview.advice;
    expect(first).toMatchObject({ page: "stores", opens: true });
    expect(["famine", "foodShort"]).toContain(first?.id);
    expect(unwritten(read(town))).toEqual([]);
  });

  it("finds the newest harvest and the one before it in the annals, and none where nothing was cut", () => {
    const row = (month: number, harvestCut: number) => ({ month, harvestCut }) as unknown as AnnalMonth;
    expect(lastHarvests([row(7, 100), row(8, 20), row(17, 300)], 10, 2, 0)).toEqual({ last: 300, before: 120 });
    expect(lastHarvests([row(7, 100), row(17, 300)], 10, 2, 40)).toEqual({ last: 40, before: 300 });
    expect(lastHarvests([], 10, 0, 0)).toEqual({ last: null, before: null });
  });
});

describe("the goods that are made", () => {
  it("lists every good of the mission before the first is made, each with what it takes", () => {
    const town = purseTown();
    const { goods } = read(town).stores;
    expect(goods.map((row) => row.good)).toEqual(["barley", "clay", "reeds", "baskets", "pottery"]);
    expect(good(town, "baskets")).toMatchObject({ stored: 0, trend: null, gap: { key: "council.stores.gap.nobody", params: { building: { key: "building.basket_weaver.name" } } } });
    expect(unwritten(goods)).toEqual([]);
  });

  const town = chainTown(["reed_camp", "basket_weaver", "goods_yard", "clay_pit"]);
  toMonth(town, 4);

  it("gives the month of the core's book, the units in the yard and the room it still has", () => {
    for (const id of ["reeds", "baskets", "clay"]) {
      const book = bookRow(town.view, id);
      expect(good(town, id)).toMatchObject({ stored: book.stored, made: book.made, used: book.used, sold: book.sold, lost: book.burnt + book.cleared });
    }
    const yard = content2.buildings.find((kind) => kind.id === "goods_yard")?.storage?.capacity ?? 0;
    const lying = town.view.goodsBook().reduce((sum, row) => sum + row.stored, 0);
    expect(lying).toBeGreaterThan(0);
    expect(good(town, "clay").room).toBe(yard - lying);
    // The pit works for the store alone: more and more clay, and nobody takes it.
    expect(good(town, "clay")).toMatchObject({ trend: "up", monthsTenths: null });
    expect(good(town, "reeds")).toMatchObject({ usedBy: "workshops" });
  });

  it("follows what the yard is told to do with a good", () => {
    const stored = good(town, "clay").stored;
    expect(town.order({ kind: "setGoodPolicy", x: SPOT.goods_yard[0], y: SPOT.goods_yard[1], good: "clay", policy: "refuse", limit: 0 } as never)).toEqual([]);
    expect(good(town, "clay")).toMatchObject({ stored, room: 0, gap: { key: "council.stores.gap.full" } });
  });

  it("shows on the map who makes, keeps and uses a good, and counts the same homes as the page", () => {
    const chain = (of: Town, id: string) => chainPicture({ view: of.view, content: content2, tuning: loadOverview() }, shipped2, goodOf(id));
    const kinds = (of: Town, id: string) => Object.fromEntries(chain(of, id).parts.map((part) => [part.role, [...new Set(part.buildings.map((building) => content2.buildings[of.view.buildings.kind[of.view.buildings.slotOf(building)] ?? -1]?.id))]]));
    expect(kinds(town, "reeds")).toMatchObject({ makes: ["reed_camp"], stores: ["goods_yard"] });
    expect(kinds(town, "baskets")).toEqual({ makes: ["basket_weaver"], stores: ["goods_yard"] });
    const lived = purseTown();
    playMonths(lived, 6);
    const barley = chain(lived, "barley");
    expect(kinds(lived, "barley")).toMatchObject({ makes: ["flood_plot"], stores: ["granary"], sells: ["food_stall"], uses: ["house_lot"] });
    expect(barley.plates.length).toBe(barley.parts.reduce((sum, part) => sum + part.buildings.length, 0));
    for (const id of ["barley", "baskets"]) expect(chain(lived, id).parts.find((part) => part.role === "waits")?.buildings.length ?? 0).toBe(good(lived, id).waiting);
    for (const role of CHAIN_ROLES) expect(texts[`ui.chain.${role}`], role).toBeTruthy();
  });
});

describe("the overview of the town", () => {
  const town = purseTown({ goals: [{ kind: "population", atLeast: 9999 }, { kind: "housing_tier", tier: 3, residents: 150 }, { kind: "strand", strand: 0, atLeast: 2 }] });
  playMonths(town, 13);

  it("adds the steps of housing up to the residents, and gives the last month as the annals have it", () => {
    const { overview } = read(town);
    expect(overview.residents).toBe(town.view.city().population);
    expect(overview.tiers.reduce((sum, tier) => sum + tier.residents, 0)).toBe(overview.residents);
    const month = town.view.annals().at(-1);
    expect(overview.lastMonth?.came).toBe(month?.came);
  });

  it("names two reasons of the mood: what weighs on it most, then what lifts it most", () => {
    const { mood } = read(town).overview;
    const city = town.view.city();
    expect(mood.value).toBe(city.mood);
    expect(mood.reasons).toHaveLength(2);
    expect(mood.reasons.map((reason) => Math.sign(reason.points))).toEqual([-1, 1]);
    expect(mood.reasons[1]?.points).toBe(Math.max(...[city.moodWork, city.moodFood].filter((points) => mood.reasons[0]?.id !== "food" || points !== city.moodFood)));
  });

  it("says what holds the goals back, and has the year beside the last once there was one", () => {
    const { overview } = read(town);
    expect(overview.holds.map((hold) => hold.goal)).toEqual(["housing_tier-1", "strand-2"]);
    expect(overview.holds[1]?.line.showMe).toEqual({ page: "crown" });
    const residents = overview.years?.find((row) => row.id === "residents");
    const annals = town.view.annals();
    expect(residents).toMatchObject({ now: town.view.city().population, last: annals.find((row) => row.month === (annals.at(-1)?.month ?? 0) - content2.calendar.months.length)?.residents });
    expect(overview.years?.map((row) => row.id)).toEqual(["residents", "harvest", "food", "funds"]);
    expect(read(purseTown()).overview.years).toBeNull();
    expect(unwritten(overview)).toEqual([]);
  });

  it("puts unpaid wages before what may wait, and names three matters at the most", () => {
    const poor = withFunds(town, -300);
    toMonth(poor, 1);
    expect(poor.view.treasury()?.wagesUnpaid).toBe(true);
    const said = ids(poor);
    expect(said).toContain("wages");
    expect(said.length).toBeLessThanOrEqual(tuning.adviceMost);
    const order = tuning.advice.map((one) => one.id);
    expect([...said].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(said);
  });

  it("leads to the order while Naveth waits for an answer", () => {
    const yard = purseTown();
    yard.order(placeBuilding("goods_yard", 11, 8));
    while (yard.view.mission.order() === null) playMonths(yard, 1);
    expect(read(yard).overview.advice.find((one) => one.id === "orderAsked")).toMatchObject({ page: "order", opens: true });
  });

  it("has an advice for every fact the data may name", () => {
    expect([...new Set(tuning.advice.map((one) => one.fact))].sort()).toEqual([...ADVICE_FACTS].sort());
  });
});
