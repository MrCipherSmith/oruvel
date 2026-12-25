// M2-11: wear, health and discontent (PRD 7.11; FR-RISK-01, 02, 04, 05, 06, 07, 09; decision
// D_m2_risks). The town is the one of purse-town.ts: twelve lots on both sides of a street, in two rows of
// six that stand wall to wall, with data set 2. What would take years to play is set in a
// saved town (`altered`); a chance is made sure or nil by a copy of the content, and the
// tests of the shipped numbers read the shipped content.
import { describe, expect, it } from "vitest";
import type { ContentDb, MissionDef, TownRiskDef } from "../../packages/content/src/index";
import { RUIN_RUBBLE, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { SaveDoc, SimEvent } from "../../packages/sim-core/src/index";
import { bookkeeper, chainTown } from "./chain-town";
import { demolishArea, placeBuilding, placeLots, placeRoad, slotAt } from "./dsl";
import { AT, content2, fillGranary, mission2, onLine, playMonths, purseTown, shipped2, slotOf2 } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, content, foundTown, slotsOf, townOf, valley } from "./town";
import type { Town } from "./town";

const rules = content2.townRisk as TownRiskDef;
const { markerAt, eventAt, rebuildCostPercent } = content2.risk;
/** North-west corner of the mender's yard, on the street between the reckoner and the healer. */
const YARD = [12, 5] as const;
/** The lots north of the street stand wall to wall, west to east; so do those south of it. */
const NORTH = [20, 22, 24, 26, 28, 30].map((x) => [x, 5] as const);
const SOUTH = [20, 22, 24, 26, 28, 30].map((x) => [x, 8] as const);
const kindOf = (id: string): number => content2.buildings.findIndex((kind) => kind.id === id);

type Parts = { readonly [K in keyof TownRiskDef]?: Partial<TownRiskDef[K]> };
/** Data set 2 with some of the numbers of these rules changed. */
const withRules = (parts: Parts): ContentDb => ({
  ...content2, townRisk: { wear: { ...rules.wear, ...parts.wear }, health: { ...rules.health, ...parts.health }, discontent: { ...rules.discontent, ...parts.discontent } },
});

interface Change { readonly doc: SaveDoc; readonly column: (name: string) => { [slot: number]: number } }
/** The same town with some of its numbers changed, and played with other content if one is given. */
function altered(town: Town, change: (parts: Change) => void, db: ContentDb = content2): Town {
  const doc = town.sim.serialize();
  change({ doc, column: (name) => doc.buildings.columns[name] as unknown as { [slot: number]: number } });
  return townOf(loadSim(db, doc), db);
}

const monthOn = (town: Town, months = 1): void => { playMonths(town, months); };
const homesOf = (town: Town): number[] => slotsOf(town.view, "house_lot").filter((slot) => (town.view.buildings.residents[slot] ?? 0) > 0);
const lastRow = (town: Town) => {
  const row = town.view.annals().at(-1);
  if (row === undefined) throw new Error("no month was closed");
  return row;
};

/** The town with all its lots lived in and counted as one that has stood. Built once: every test takes a copy. */
function settled(parts: Parameters<typeof purseTown>[1] = {}): Town {
  const town = purseTown({}, parts, 11, content2);
  playMonths(town, 14);
  if (!town.view.trouble.stood) throw new Error("test: the town never stood");
  return town;
}
/** The town without a healer, with nothing counted against it yet: full as it is, its health is too low. */
const plain = altered(settled(), ({ doc }) => { doc.city.lowHealthMonths = 0; });
const healed = settled({ healer: true });
const copy = (town: Town, db: ContentDb = content2): Town => altered(town, () => undefined, db);

describe("wear", () => {
  it("rises each month by the kind's rate, is marked once at the mark, and stands still at the full value", () => {
    const db = withRules({ wear: { collapseChancePercent: 0 } });
    const town = townOf(createSim(db, valley(20, 6, 10), mission2(), 3), db);
    expect(town.order(placeRoad("road_dirt", [0, 5], [19, 5]), placeBuilding("granary", 4, 6), placeBuilding("watch_post", 8, 6))).toEqual([]);
    const [granary, post] = [slotAt(town.view, 4, 6), slotAt(town.view, 8, 6)];
    const { wear } = town.view.buildings;
    const [stores, usual] = [rules.wear.risePerMonth[kindOf("granary")] as number, rules.wear.risePerMonth[kindOf("watch_post")] as number];
    expect([stores, usual]).toEqual([5, 3]);
    const start = town.view.tick;
    town.run(start + TICKS_PER_MONTH);
    expect([wear[granary], wear[post]]).toEqual([stores, usual]);
    // The data says 60 and 100: the mark and the full value come in the months the rate implies.
    const [toMark, toFull] = [Math.ceil(markerAt / usual), Math.ceil(eventAt / usual)];
    town.run(start + (toMark - 1) * TICKS_PER_MONTH);
    expect([wear[post], town.view.buildings.wearMarked(post)]).toEqual([(toMark - 1) * usual, false]);
    town.run(start + toMark * TICKS_PER_MONTH);
    expect(town.view.buildings.wearMarked(post)).toBe(true);
    town.run(start + (toFull - 1) * TICKS_PER_MONTH);
    expect(wear[post]).toBeLessThan(eventAt);
    town.run(start + (toFull + 3) * TICKS_PER_MONTH);
    expect([wear[granary], wear[post]]).toEqual([eventAt, eventAt]);
    expect(town.eventsOf("wearMarked").map((event) => content2.buildings[event.building]?.id)).toEqual(["granary", "watch_post"]);
  });

  it("the mender's round sets it back to nothing along the whole street, and the building never comes down", () => {
    const town = altered(plain, ({ column, doc }) => { for (let slot = 0; slot < doc.buildings.slots; slot++) if (plain.view.buildings.canWear(slot)) column("wear")[slot] = markerAt - 10; });
    expect(town.order(placeBuilding("mender_yard", YARD[0], YARD[1]))).toEqual([]);
    // The first round goes east, past every lot. Later ones choose their way anew at the yard's door.
    town.run(town.view.tick + 8 * TICKS_PER_DAY);
    const { buildings } = town.view;
    expect([...homesOf(town), slotOf2(town, AT.granary), slotOf2(town, AT.post)].filter((slot) => (buildings.wear[slot] ?? 0) > 0)).toEqual([]);
    monthOn(town, 30);
    expect(town.eventsOf("wearMarked")).toEqual([]);
    expect(town.eventsOf("buildingCollapsed")).toEqual([]);
  });

  it("never touches a plot, a well, a garden, a road or a lot nobody lives in", () => {
    for (const id of ["flood_plot", "well", "garden_bed", "palm_row"]) expect([id, rules.wear.risePerMonth[kindOf(id)]]).toEqual([id, 0]);
    const db = withRules({ wear: { risePerMonth: rules.wear.risePerMonth.map((rate) => (rate === 0 ? 0 : 100)), collapseChancePercent: 100 } });
    const town = townOf(createSim(db, valley(20, 6, 12), mission2(), 3), db);
    expect(town.order(
      placeRoad("road_dirt", [0, 5], [19, 5]), placeBuilding("garden_bed", 6, 6), placeBuilding("palm_row", 8, 6), placeBuilding("well", 17, 6), placeLots("house_lot", 2, 6, 3, 7),
      { kind: "placePlot", building: "flood_plot", x0: 20, y0: 2, x1: 23, y1: 5 },
    )).toEqual([]);
    const lot = slotAt(town.view, 2, 6);
    const roads = town.view.grid.layers.road.length;
    town.run(town.view.tick + 1);
    while (town.view.buildings.residents[lot] === 0 && town.view.tick < 3 * TICKS_PER_MONTH) {
      expect(town.view.buildings.wear[lot]).toBe(0);
      town.run(town.view.tick + TICKS_PER_DAY);
    }
    town.run(town.view.tick + 4 * TICKS_PER_MONTH);
    const down = town.eventsOf("buildingCollapsed").map((event) => content2.buildings[event.building]?.id);
    expect(down.every((id) => id === "house_lot")).toBe(true);
    expect(town.view.grid.layers.road.length).toBe(roads);
    expect(slotsOf(town.view, "well").concat(slotsOf(town.view, "flood_plot")).length).toBe(2);
  });
});

describe("collapse", () => {
  const sure = withRules({ wear: { collapseChancePercent: 100 }, health: { sickChancePercent: 0 } });

  it("leaves rubble of the same kind on the same tiles and does nothing to the neighbours; its people leave under that name", () => {
    const [x, y] = NORTH[2] as readonly [number, number];
    const town = altered(plain, ({ column }) => { column("wear")[slotAt(plain.view, x, y)] = eventAt; }, sure);
    const before = homesOf(town).length;
    const people = town.view.buildings.residents[slotAt(town.view, x, y)] ?? 0;
    expect(people).toBeGreaterThan(0);
    monthOn(town);
    const fallen = town.eventsOf("buildingCollapsed");
    expect(fallen.map((event) => [event.x, event.y, content2.buildings[event.building]?.id])).toEqual([[x, y, "house_lot"]]);
    const rubble = slotAt(town.view, x, y);
    const { buildings } = town.view;
    expect([slotAt(town.view, x + 1, y + 1), buildings.ruin[rubble], buildings.rubbleFrom(rubble), buildings.report(rubble)]).toEqual([rubble, RUIN_RUBBLE, "wear", "report.wear.rubble"]);
    expect(homesOf(town).length).toBe(before - 1);
    expect(town.eventsOf("fireStarted")).toEqual([]);
    monthOn(town, 2);
    expect(town.eventsOf("buildingCollapsed").length).toBe(1);
    const left = town.view.annals().reduce((sum, row) => sum + row.leftCollapse, 0);
    expect(left).toBe(people);
    expect(town.view.annals().reduce((sum, row) => sum + row.collapses, 0)).toBe(1);
    expect(town.eventsOf("residentsChanged").filter((event) => event.cause === "leftCollapse").map((event) => event.change)).toEqual([-people]);
  });

  it("the chance is the data's: 8 in 100 a month, and only at the full value", () => {
    expect(rules.wear.collapseChancePercent).toBe(8);
    let checks = 0;
    let fell = 0;
    for (let round = 0; round < 12; round++) {
      const town = altered(plain, ({ doc, column }) => {
        doc.city.rng = doc.city.rng.map((word, i) => (word ^ (round * 7919 + i)) >>> 0) as typeof doc.city.rng;
        for (const slot of homesOf(plain)) column("wear")[slot] = eventAt;
        column("wear")[slotOf2(plain, AT.granary)] = eventAt - 6;
      });
      const homes = homesOf(town).length;
      town.run(town.view.tick + TICKS_PER_MONTH - 1);
      checks += homes;
      fell += town.eventsOf("buildingCollapsed").length;
      expect(town.eventsOf("buildingCollapsed").every((event) => event.building === kindOf("house_lot"))).toBe(true);
    }
    expect(checks).toBeGreaterThan(100);
    expect((fell * 100) / checks).toBeGreaterThan(3);
    expect((fell * 100) / checks).toBeLessThan(15);
  });

  it("the goods lie under the rubble: no rule counts them as stored, and they are there again when it is rebuilt", () => {
    const start = copy(plain, sure);
    fillGranary(start);
    const [x, y] = AT.granary;
    const town = altered(start, ({ column }) => { column("wear")[slotOf2(start, AT.granary)] = eventAt; }, sure);
    const held = (): number => town.view.buildings.stock(slotAt(town.view, x, y), 0);
    const book = bookkeeper(town, sure);
    const full = held();
    expect(full).toBeGreaterThan(100);
    while (town.eventsOf("buildingCollapsed").length === 0) town.run(town.view.tick + 1);
    const lying = held();
    expect(lying).toBeGreaterThan(full - 60);
    book.check();
    const stored = (): number => town.view.goals().find((goal) => goal.kind === "stock")?.current ?? -1;
    expect(stored()).toBe(-1);
    town.run(town.view.tick + 3 * TICKS_PER_DAY);
    expect(held()).toBe(lying);
    // The same share of the price as after a fire, on the same line of the ledger.
    const cost = content2.buildings[kindOf("granary")]?.cost ?? 0;
    expect(town.view.canRebuild(x, y)).toEqual({ reason: null, cost: (cost * rebuildCostPercent) / 100 | 0 });
    const paid = onLine(town.view, "ledger.repairs").thisYear;
    expect(town.order({ kind: "rebuild", x, y })).toEqual([]);
    expect(onLine(town.view, "ledger.repairs").thisYear - paid).toBe(-((cost * rebuildCostPercent) / 100 | 0));
    const slot = slotAt(town.view, x, y);
    expect([town.view.buildings.kind[slot], town.view.buildings.wear[slot], town.view.buildings.rubbleFrom(slot), held()]).toEqual([kindOf("granary"), 0, null, lying]);
    book.check();
  });

  it("a pack donkey in the yard stays with the place, as after a fire, and works again when it is rebuilt; clearing the rubble gives it up", () => {
    const [x, y] = AT.granary;
    const town = altered(copy(plain, sure), ({ column }) => {
      column("wear")[slotOf2(plain, AT.granary)] = eventAt;
      column("packAnimal")[slotOf2(plain, AT.granary)] = 1;
    }, sure);
    const kind = content2.buildings[kindOf("granary")];
    while (town.eventsOf("buildingCollapsed").length === 0) town.run(town.view.tick + 1);
    const donkey = (): number => town.view.buildings.packAnimal[slotAt(town.view, x, y)] ?? -1;
    expect([town.view.buildings.rubbleFrom(slotAt(town.view, x, y)), donkey(), town.view.buildings.workersNeeded(slotAt(town.view, x, y))]).toEqual(["wear", 1, 0]);
    const cleared = copy(town, sure);
    expect(town.order({ kind: "rebuild", x, y })).toEqual([]);
    expect([donkey(), town.view.buildings.workersNeeded(slotAt(town.view, x, y))]).toEqual([1, (kind?.workers ?? 0) - (kind?.storage?.packAnimalHands ?? 0)]);
    expect(cleared.order(demolishArea(x, y, x, y))).toEqual([]);
    expect(Array.from(cleared.view.buildings.packAnimal).some((one) => one !== 0)).toBe(false);
  });

  it("clearing the rubble gives the goods up, and the book of goods says so", () => {
    const start = copy(plain, sure);
    fillGranary(start);
    const [x, y] = AT.granary;
    const town = altered(start, ({ column }) => { column("wear")[slotOf2(start, AT.granary)] = eventAt; }, sure);
    const book = bookkeeper(town, sure);
    while (town.eventsOf("buildingCollapsed").length === 0) town.run(town.view.tick + 1);
    expect(town.order(demolishArea(x, y, x, y))).toEqual([]);
    expect(slotAt(town.view, x, y)).toBe(-1);
    book.check();
  });
});

describe("the health of a town", () => {
  it("is the sum of four parts, each as the data weighs it", () => {
    const parts = rules.health;
    expect(parts.healerPoints + parts.waterPoints + parts.foodPoints + parts.roomPoints).toBe(100);
    const care = plain.view.care();
    if (care === null) throw new Error("no answer");
    const { health } = care;
    expect(health.on).toBe(true);
    expect(health.total).toBe(health.healer + health.water + health.food + health.room);
    expect(health.healer).toBe(0);
    // Wells give water of level 1, half of what counts as good.
    expect(health.water).toBe(Math.floor((parts.waterPoints * (plain.view.city().population - plain.view.city().dryResidents)) / (plain.view.city().population * 2)));
    // Barley is the one food of mission 2, so a larder with barley is as good as it can be.
    expect(health.food).toBe(Math.floor((parts.foodPoints * plain.view.city().fedResidents) / plain.view.city().population));
    const cared = healed.view.care()?.health;
    expect(cared?.healer).toBe(Math.floor((parts.healerPoints * healed.view.city().healedResidents) / healed.view.city().population));
    expect(cared?.total).toBeGreaterThanOrEqual(parts.sickBelow);
  });

  it("a town all in a healer's care has no sick house, however likely sickness is", () => {
    const db = withRules({ health: { sickChancePercent: 100, sickBelow: 100, spreadPerThousand: 1000, maxSickPercent: 100 } });
    const town = copy(healed, db);
    const allCared = (): boolean => homesOf(town).every((slot) => town.view.house(slot)?.inCare);
    let days = 0;
    // The healer goes round for months; should a home fall out of care for once, the claim ends there.
    for (; days < 200 && allCared(); days++) {
      expect(town.eventsOf("houseSick")).toEqual([]);
      if (days % 20 === 0) fillGranary(town);
      town.run(town.view.tick + TICKS_PER_DAY);
    }
    expect(days).toBeGreaterThan(rules.health.noticeMonths * 24 + 24);
    expect(town.eventsOf("townHealth").length).toBeGreaterThan(0);
  });

  it("is announced before anybody falls sick, and again when it is good", () => {
    const db = withRules({ health: { sickChancePercent: 100, sickBelow: 60, maxSickPercent: 100, spreadPerThousand: 0 } });
    const town = copy(plain, db);
    const { noticeMonths } = rules.health;
    playMonths(town, 1);
    expect(town.eventsOf("townHealth").map((event) => [event.months, event.monthsUntilSick])).toEqual([[1, noticeMonths - 1]]);
    expect(town.eventsOf("houseSick")).toEqual([]);
    playMonths(town, noticeMonths - 1);
    const first = town.eventsOf("townHealth").at(-1);
    expect(first).toMatchObject({ months: noticeMonths, monthsUntilSick: 0 });
    playMonths(town, 1);
    const sick = town.eventsOf("houseSick");
    expect(sick.length).toBeGreaterThan(0);
    expect(Math.min(...sick.map((event) => event.tick))).toBeGreaterThanOrEqual(first?.tick ?? Infinity);
    expect(town.order(placeBuilding("healer_hut", AT.healer[0], AT.healer[1]))).toEqual([]);
    playMonths(town, 4);
    expect(town.eventsOf("townHealth").at(-1)).toMatchObject({ months: 0, monthsUntilSick: 0 });
    expect(town.view.care()?.health.lowMonths).toBe(0);
  });
});

/** One sick house in the row north of the street; the others are well. */
function withSick(town: Town, db: ContentDb, index = 2, days = rules.health.sickDays): { town: Town; slot: number } {
  const [x, y] = NORTH[index] as readonly [number, number];
  const slot = slotAt(town.view, x, y);
  return { town: altered(town, ({ column }) => { column("sickDays")[slot] = days; }, db), slot };
}

describe("a sick house", () => {
  const still = withRules({ health: { sickChancePercent: 0, spreadPerThousand: 0 } });

  it("its people do not work and the stall passes it by, until it is well", () => {
    // A sickness of four months, so that every larder of the street is seen to need filling.
    const long = withRules({ health: { sickChancePercent: 0, spreadPerThousand: 0, sickDays: 100 } });
    const { town, slot } = withSick(plain, long, 2, 100);
    const well = copy(plain, long);
    const share = content2.housing.tiers[plain.view.buildings.tier[slot] ?? 0]?.workforcePercent ?? 0;
    const fewer = well.view.city().workforce - town.view.city().workforce;
    expect(Math.abs(fewer - ((plain.view.buildings.residents[slot] ?? 0) * share) / 100)).toBeLessThanOrEqual(1);
    const end = town.view.tick + 90 * TICKS_PER_DAY;
    const larder = (of: Town): number => of.view.buildings.stock(slot, 0);
    let [filled, filledWell] = [0, 0];
    let [last, lastWell] = [larder(town), larder(well)];
    while (town.view.tick < end) {
      for (const each of [town, well]) {
        if (each.view.tick % TICKS_PER_MONTH === 0) fillGranary(each);
        each.run(each.view.tick + 1);
      }
      if (larder(town) > last) filled++;
      if (larder(well) > lastWell) filledWell++;
      [last, lastWell] = [larder(town), larder(well)];
    }
    expect(town.view.buildings.sickDays[slot]).toBeGreaterThan(0);
    expect([filled, filledWell > 0]).toEqual([0, true]);
  });

  it("without a healer a quarter of its people leave at the end", () => {
    const { town, slot } = withSick(plain, still, 2, 3);
    const people = town.view.buildings.residents[slot] ?? 0;
    const gone = Math.max(1, Math.floor((people * rules.health.leavePercent) / 100));
    town.run(town.view.tick + 4 * TICKS_PER_DAY);
    expect(town.eventsOf("houseWell")).toEqual([expect.objectContaining({ healed: false, left: gone, id: town.view.buildings.idAt(slot) })]);
    expect(town.eventsOf("residentsChanged").filter((event) => event.cause === "leftSick").map((event) => event.change)).toEqual([-gone]);
    expect(town.view.house(slot)?.sickDays).toBe(0);
    monthOn(town, 1);
    expect(lastRow(town).leftSick).toBe(gone);
  });

  it("a healer's visit makes it shorter, and nobody leaves", () => {
    // The healer's care of this town is taken away, so that the first visit comes while the house is sick.
    const sickDays = 100;
    const db = withRules({ health: { sickChancePercent: 0, spreadPerThousand: 0, sickDays } });
    const { town: before, slot } = withSick(healed, db, 2, sickDays);
    const service = content2.town?.healService ?? -1;
    const town = altered(before, ({ doc }) => {
      const { columns, values } = doc.stores.serviceUntil;
      for (let i = 0; i < values.length; i++) if (columns[i] === service) values[i] = doc.city.tick;
    }, db);
    const start = town.view.tick;
    while (town.view.house(slot)?.inCare === false && town.view.tick < start + 90 * TICKS_PER_DAY) town.run(town.view.tick + 1);
    const daysGone = Math.floor((town.view.tick - 1) / TICKS_PER_DAY) - Math.floor((start - 1) / TICKS_PER_DAY);
    const { visitSavesDays } = rules.health;
    expect(town.view.house(slot)?.inCare).toBe(true);
    expect(town.view.buildings.sickDays[slot]).toBe(Math.max(0, sickDays - daysGone - visitSavesDays));
    town.run(start + (sickDays + 1) * TICKS_PER_DAY);
    const well = town.eventsOf("houseWell");
    expect(well.map((event) => [event.healed, event.left])).toEqual([[true, 0]]);
    expect(well[0]?.tick).toBeLessThan(start + (sickDays - visitSavesDays + 2) * TICKS_PER_DAY);
    expect(town.eventsOf("residentsChanged").filter((event) => event.cause === "leftSick")).toEqual([]);
  });

  it("passes the sickness on to houses that touch it and have no healer's care, and to no others", () => {
    const db = withRules({ health: { sickChancePercent: 0, spreadPerThousand: 1000, maxSickPercent: 100 } });
    const { town, slot } = withSick(plain, db, 2);
    const at = (spots: readonly (readonly [number, number])[]): number[] => spots.map(([x, y]) => slotAt(town.view, x, y));
    const [north, south] = [at(NORTH), at(SOUTH)];
    const lived = north.filter((other) => (town.view.buildings.residents[other] ?? 0) > 0);
    expect(lived.length).toBeGreaterThan(3);
    town.run((Math.floor(town.view.tick / TICKS_PER_DAY) + 1) * TICKS_PER_DAY + 1);
    const today = town.eventsOf("houseSick");
    expect(today.map((event) => slotAt(town.view, event.x, event.y)).sort((a, b) => a - b)).toEqual([north[1], north[3]]);
    expect(today.every((event) => event.spreadFrom === town.view.buildings.idAt(slot))).toBe(true);
    town.run(town.view.tick + 5 * TICKS_PER_DAY);
    // Wall to wall along the row, and never over the street.
    expect(lived.every((other) => (town.view.buildings.sickDays[other] ?? 0) > 0)).toBe(true);
    expect(south.every((other) => town.view.buildings.sickDays[other] === 0)).toBe(true);
    // In a healer's care nobody catches it.
    const { town: safe } = withSick(healed, db, 2);
    safe.run(safe.view.tick + 5 * TICKS_PER_DAY);
    expect(safe.eventsOf("houseSick")).toEqual([]);
  });

  it("never more than the data's share of the homes is sick at once", () => {
    const db = withRules({ health: { sickChancePercent: 100, sickBelow: 100, spreadPerThousand: 1000, maxSickPercent: 25 } });
    const town = copy(plain, db);
    let most = 0;
    const end = town.view.tick + 10 * TICKS_PER_MONTH;
    while (town.view.tick < end) {
      if (town.view.tick % TICKS_PER_MONTH < TICKS_PER_DAY) fillGranary(town);
      town.run(town.view.tick + TICKS_PER_DAY);
      const health = town.view.care()?.health;
      if (health === undefined) throw new Error("no answer");
      const before = town.eventsOf("houseSick").length;
      if (before > 0) most = Math.max(most, health.sick);
      expect(health.sick).toBeLessThanOrEqual(Math.floor((12 * 25) / 100));
    }
    expect(most).toBeGreaterThan(0);
  });

  it("the shipped numbers keep it small: sickness dies out by itself, and care outlasts it", () => {
    const { spreadPerThousand, sickDays, maxSickPercent, visitSavesDays } = rules.health;
    // A lot in the middle of a row touches at most two or three homes: fewer than one of them catches it.
    expect((3 * sickDays * spreadPerThousand) / 1000).toBeLessThan(1);
    expect(maxSickPercent).toBeLessThanOrEqual(10);
    expect(visitSavesDays * 2).toBeGreaterThanOrEqual(sickDays);
    expect(content2.services[content2.town?.healService ?? -1]?.durationDays).toBeGreaterThan(sickDays);
  });
});

describe("discontent", () => {
  /** A mood below 80 counts as low, so that this content town has something to be unhappy about. */
  const strict = withRules({ discontent: { belowMood: 95 }, health: { sickChancePercent: 0 } });

  it("is told first, then some families leave each month, those with a lack first; nothing is broken or taken", () => {
    const town = copy(plain, strict);
    const { noticeMonths, leavePercentAtZero } = rules.discontent;
    const count = town.view.buildings.count;
    monthOn(town);
    expect(town.eventsOf("townDiscontent").map(({ months, monthsUntilLeaving, left }) => [months, monthsUntilLeaving, left])).toEqual([[1, noticeMonths - 1, 0]]);
    monthOn(town, noticeMonths - 1);
    const leaving = town.eventsOf("townDiscontent").at(-1);
    const size = content2.housing.migrationFamilySize;
    expect(leaving).toMatchObject({ months: noticeMonths, monthsUntilLeaving: 0 });
    const people = town.view.city().population + (leaving?.left ?? 0);
    const share = Math.floor((people * leavePercentAtZero * (95 - (leaving?.mood ?? 0))) / (100 * 95));
    expect(leaving?.left).toBeGreaterThan(0);
    expect(leaving?.left).toBeLessThanOrEqual(Math.max(1, Math.floor(share / size)) * size);
    monthOn(town);
    expect(lastRow(town).leftDiscontent).toBe(leaving?.left);
    expect(town.view.buildings.count).toBe(count);
    expect(town.view.care()).toMatchObject({ discontentMonths: noticeMonths + 1, monthsUntilLeaving: 0 });
  });

  it("ends in the month the mood is good enough, and says so", () => {
    const counted = altered(plain, ({ doc }) => { doc.city.discontentMonths = 3; });
    monthOn(counted);
    expect(counted.eventsOf("townDiscontent").map(({ months, left }) => [months, left])).toEqual([[0, 0]]);
    expect(counted.eventsOf("residentsChanged").filter((event) => event.cause === "leftDiscontent")).toEqual([]);
  });

  it("never empties a town: nobody leaves for it once hardly anyone would stay", () => {
    const db: ContentDb = { ...withRules({ discontent: { belowMood: 100, leavePercentAtZero: 100 } }), housing: { ...content2.housing, migrationMinMood: 101 } };
    const town = copy(plain, db);
    let least = Infinity;
    for (let month = 0; month < 6; month++) {
      town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
      least = Math.min(least, town.view.city().population);
    }
    expect(town.eventsOf("townDiscontent").reduce((sum, event) => sum + event.left, 0)).toBeGreaterThan(30);
    expect(least).toBeGreaterThanOrEqual(content2.trouble.fewResidents);
    expect(town.view.mission.status).toBe("playing");
  });
});

describe("where the rules hold", () => {
  it("mission 1 has none of them, however long it is played", () => {
    expect(content.townRisk).toBeNull();
    const town = foundTown();
    town.run(TICKS_PER_MONTH * 40);
    const { buildings } = town.view;
    expect(town.view.care()).toBeNull();
    for (let slot = 0; slot < buildings.slots; slot++) expect([buildings.wear[slot], buildings.sickDays[slot], buildings.canWear(slot)]).toEqual([0, 0, false]);
    const kinds: SimEvent["kind"][] = ["wearMarked", "buildingCollapsed", "houseSick", "houseWell", "townHealth", "townDiscontent"];
    expect(town.events.filter(({ event }) => kinds.includes(event.kind))).toEqual([]);
  });

  it("nothing wears in a mission without the yard, and nobody falls sick in one without the healer", () => {
    const without = (id: string): MissionDef => mission2({ allowedBuildings: shipped2.allowedBuildings.filter((kind) => kind !== kindOf(id)) });
    const noYard = townOf(createSim(content2, valley(20, 6, 10), without("mender_yard"), 3), content2);
    expect(noYard.order(placeRoad("road_dirt", [0, 5], [19, 5]), placeBuilding("granary", 4, 6))).toEqual([]);
    noYard.run(TICKS_PER_MONTH * 6);
    expect([noYard.view.buildings.wear[0], noYard.view.care()?.wearOn, noYard.view.care()?.cover.map((line) => line.care)]).toEqual([0, false, ["fire", "health"]]);
    const db = withRules({ health: { sickChancePercent: 100, sickBelow: 100, maxSickPercent: 100 } });
    const noHut = altered(plain, ({ doc }) => { doc.city.allowedBuildings[doc.idTables.buildings.indexOf("healer_hut")] = 0; }, db);
    monthOn(noHut, 4);
    expect([noHut.eventsOf("houseSick"), noHut.eventsOf("townHealth"), noHut.view.care()?.health.on]).toEqual([[], [], false]);
  });

  it("both buildings may be built in mission 2, and on credit", () => {
    for (const id of ["mender_yard", "healer_hut"]) {
      expect(shipped2.allowedBuildings).toContain(kindOf(id));
      expect(plain.view.mission.allowsBuilding(id)).toBe(true);
      expect(plain.view.spendable(id)).toBeGreaterThan(plain.view.funds);
    }
  });

  it("nobody falls sick and nobody leaves before the town has stood, nor in a sandbox", () => {
    const db = withRules({ health: { sickChancePercent: 100, sickBelow: 100, maxSickPercent: 100 }, discontent: { belowMood: 100 } });
    const young = altered(plain, ({ doc }) => { doc.city.townStood = 0; doc.city.discontentMonths = 0; const homes = doc.buildings.columns["residents"] as Uint16Array; for (let i = 0, left = 30; i < homes.length; i++) { homes[i] = Math.min(homes[i] ?? 0, left); left -= homes[i] ?? 0; } doc.city.migrantsDue = 0; }, db);
    young.run(young.view.tick + TICKS_PER_DAY);
    expect([young.view.care()?.health.on, young.eventsOf("houseSick"), young.eventsOf("townDiscontent")]).toEqual([false, [], []]);
    const sandbox = chainTown(["goods_yard"], [], db);
    sandbox.run(TICKS_PER_MONTH * 3);
    expect(sandbox.view.care()?.health.on).toBe(false);
  });

  it("a town of huts deep in debt gets its first yard on credit, and climbs out of the debt with it", () => {
    const terms = { startFunds: 2000, debtLimit: -300 };
    const start = purseTown(terms, {}, 11, content2);
    const town = altered(start, ({ doc }) => { doc.city.funds = -670; });
    expect(town.view.spendable("mender_yard")).toBe(town.view.placementCost("mender_yard"));
    expect(town.view.spendable("healer_hut")).toBeLessThan(0);
    expect(town.order(placeBuilding("mender_yard", YARD[0], YARD[1]))).toEqual([]);
    expect(town.view.spendable("mender_yard")).toBeLessThan(0);
    playMonths(town, 44);
    expect(town.view.funds).toBeGreaterThanOrEqual(-300);
    expect(town.view.trouble.stage).toBe("none");
  });

  it("no building, walker or good of the data is an enemy, a weapon or a thief (FR-RISK-09)", () => {
    const names = [...content2.buildings, ...content2.walkers.kinds, ...content2.goods, ...content2.services].map((entry) => entry.id).join(" ");
    expect(names).not.toMatch(/soldier|weapon|raid|enem|thie|robber|barrack|sword|spear|army/);
  });
});

describe("the page of care, saves and counts", () => {
  it("counts the buildings no walker has passed in the time one visit lasts, and names the one that needs it most", () => {
    const months = Math.ceil((content2.services[rules.wear.service]?.durationDays ?? 0) / content2.calendar.daysPerMonth);
    const post = slotOf2(plain, AT.post);
    const town = altered(plain, ({ doc, column }) => {
      for (let slot = 0; slot < doc.buildings.slots; slot++) column("wear")[slot] = 0;
      column("wear")[post] = markerAt + 1;
      column("wear")[slotOf2(plain, AT.granary)] = 5 * months;
    });
    const wear = town.view.care()?.cover.find((line) => line.care === "wear");
    expect(wear).toMatchObject({ posts: 0, missed: 1, marked: 1, worst: town.view.buildings.idAt(post) });
    expect(wear?.all).toBe(slotsOf(town.view, "house_lot").filter((slot) => (town.view.buildings.residents[slot] ?? 0) > 0).length + 5);
    const health = healed.view.care()?.cover.find((line) => line.care === "health");
    expect(health).toMatchObject({ posts: 1, missed: 0, marked: 0, worst: -1, all: homesOf(healed).length });
  });

  it("gives the counts of this year and the last from the annals, the running month among them", () => {
    const db = withRules({ wear: { collapseChancePercent: 100 }, health: { sickChancePercent: 0 } });
    const town = altered(plain, ({ column }) => { column("wear")[slotOf2(plain, AT.post)] = eventAt; }, db);
    while (town.eventsOf("buildingCollapsed").length === 0) town.run(town.view.tick + 1);
    expect(town.view.care()?.thisYear.collapses).toBe(1);
    const year = town.view.date().yearIndex;
    while (town.view.date().yearIndex === year) monthOn(town);
    expect([town.view.care()?.thisYear.collapses, town.view.care()?.lastYear.collapses]).toEqual([0, 1]);
  });

  it("a town in the middle of all of it saves, loads and goes on the same way", () => {
    const db = withRules({ wear: { collapseChancePercent: 20 }, health: { sickChancePercent: 50, sickBelow: 100, spreadPerThousand: 300, maxSickPercent: 50 }, discontent: { belowMood: 95 } });
    const town = altered(plain, ({ column }) => { for (const slot of homesOf(plain).slice(0, 4)) column("wear")[slot] = eventAt - 5; }, db);
    monthOn(town, 4);
    expect([town.eventsOf("houseSick").length > 0, town.eventsOf("buildingCollapsed").length > 0, town.eventsOf("townDiscontent").length > 0]).toEqual([true, true, true]);
    const twin = town.fork();
    expect(twin.sim.hash()).toBe(town.sim.hash());
    for (let i = 0; i < 6; i++) {
      for (const each of [town, twin]) monthOn(each);
      expect(twin.sim.hash()).toBe(town.sim.hash());
    }
    expect(twin.view.care()).toEqual(town.view.care());
  });
});
