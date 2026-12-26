// The rules of the copper hills in a played town (decision D_hill_rules): what runs out in the ground and what grows back, the tools
// a quarry wears down, the School that uses up cords, the House of healing with its beds, and the knot Many Crafts.
// The ground is hill-town.ts; `packages/content/src/hills.test.ts` holds the data against itself.
import { describe, expect, it } from "vitest";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb } from "../../packages/content/src/index";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { bookkeeper } from "./chain-town";
import { demolishArea, placeBuilding, placeLots, slotAt } from "./dsl";
import type { Point } from "./dsl";
import { BED, SPOT, THICKET, altered, days, good, hillMap, hillSandbox, hillTown, hills, put, rawHills } from "./hill-town";
import { fillGranary, purseTown } from "./purse-town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, slotsOf, townOf } from "./town";
import type { Town } from "./town";

const at = (town: Town, spot: Point): number => slotAt(town.view, spot[0], spot[1]);
const made = (town: Town, spot: Point) => {
  const answer = town.view.buildings.producer(at(town, spot));
  if (answer === null) throw new Error("no producer there");
  return answer;
};
const report = (town: Town, spot: Point): string | null => town.view.buildings.report(at(town, spot));
const fill = (spot: Point, id: string): Command => ({ kind: "devFillStorage", x: spot[0], y: spot[1], good: id });
const leftOn = (town: Town, spot: Point): number | undefined => town.view.groundLeft(spot[1] * town.view.grid.width + spot[0])?.left;
const kindOf = (id: string) => hills.buildings.find((kind) => kind.id === id);
const depositOf = (id: string) => {
  const found = hills.deposits?.kinds.find(({ resource }) => resource === id);
  if (found === undefined) throw new Error(`no deposit ${id}`);
  return found;
};
/** Units of a good that were ever made, by the books of the months and the running one. */
function madeIn(town: Town, id: string, until: number): { made: number; used: number } {
  const book = bookkeeper(town, hills);
  const now = (field: "made" | "used"): number => {
    const doc = town.sim.serialize();
    return doc.city.bookNow[doc.idTables.bookFields.indexOf(field) * hills.goods.length + good(id)] as number;
  };
  const before = [now("made"), now("used")] as const;
  book.run(until);
  return { made: (book.sum.made[good(id)] as number) + now("made") - before[0], used: (book.sum.used[good(id)] as number) + now("used") - before[1] };
}
/** The hash after a save and a load, and after some more days of both towns. */
function roundTrip(town: Town, db: ContentDb = hills): void {
  const twin = loadSim(db, town.sim.serialize());
  expect(twin.hash()).toBe(town.sim.hash());
  const until = town.view.tick + days(30);
  while (twin.view.tick < until) twin.step();
  town.run(until);
  expect(twin.hash()).toBe(town.sim.hash());
  expect(town.sim.debugCheck()).toEqual([]);
}

describe("a bed of copper", () => {
  const perTile = depositOf("copper_ore").perTile;
  /** The third tile of the bed lies two tiles off, out of reach. */
  const whole = perTile * (BED.length - 1);

  it("gives what lies in it and no more, the nearest tile first, and says so before and at the end", () => {
    const town = hillTown([put("copper_diggings", SPOT.diggings), put("coppersmith", SPOT.smith), put("goods_yard", SPOT.yard)]);
    expect(made(town, SPOT.diggings).ground).toEqual({ left: whole, yearly: 120, low: false, growsBack: false });
    town.run(days(60));
    // [7, 4] and [8, 4] are equally near: the lower tile goes first.
    expect(leftOn(town, [7, 4])).toBeLessThan(perTile);
    expect(made(town, SPOT.diggings).ground?.left).toBe(perTile + (leftOn(town, [7, 4]) ?? 0));
    expect([leftOn(town, [8, 4]), leftOn(town, [7, 3])]).toEqual([perTile, perTile]);
    town.run(TICKS_PER_YEAR * 2);
    expect(made(town, SPOT.diggings)).toMatchObject({ idle: "siteEmpty", ground: { left: 0, low: true } });
    expect(report(town, SPOT.diggings)).toBe("report.site.empty");
    expect([leftOn(town, [7, 4]), leftOn(town, [8, 4]), leftOn(town, [7, 3])]).toEqual([0, 0, perTile]);
    expect(town.eventsOf("siteLow").length).toBe(1);
    expect(town.eventsOf("siteEmpty").length).toBe(1);
    expect((town.eventsOf("siteLow")[0]?.tick ?? 0) < (town.eventsOf("siteEmpty")[0]?.tick ?? 0)).toBe(true);
    // Every unit dug out is in the book.
    const second = hillTown([put("copper_diggings", SPOT.diggings), put("coppersmith", SPOT.smith), put("goods_yard", SPOT.yard)]);
    expect(madeIn(second, "copper_ore", TICKS_PER_YEAR * 2).made).toBe(whole);
  });

  it("is shared by the sites beside it, and refuses a new one when it is empty", () => {
    const both = [put("copper_diggings", SPOT.diggings), put("copper_diggings", SPOT.diggings2), put("coppersmith", SPOT.smith), put("goods_yard", SPOT.yard)];
    const town = hillTown(both);
    town.run(TICKS_PER_YEAR * 2);
    expect([made(town, SPOT.diggings).idle, made(town, SPOT.diggings2).idle]).toEqual(["siteEmpty", "siteEmpty"]);
    expect([leftOn(town, [7, 4]), leftOn(town, [8, 4])]).toEqual([0, 0]);
    expect(town.order(demolishArea(SPOT.diggings[0], SPOT.diggings[1], SPOT.diggings[0] + 3, SPOT.diggings[1] + 1))).toEqual([]);
    expect(town.view.canPlaceBuilding("copper_diggings", ...SPOT.diggings)).toBe("reject.building.resourceEmpty");
    expect(town.order(put("copper_diggings", SPOT.diggings))).toEqual(["reject.building.resourceEmpty"]);
    // Away from the bed the older reason stands.
    expect(town.view.canPlaceBuilding("copper_diggings", 24, 5)).toMatch(/^reject\.building\.site/);
  });

  it("a town in the middle of it is the same after a save and a load; a bed that is not there is refused", () => {
    const town = hillTown([put("copper_diggings", SPOT.diggings), put("wood_camp", SPOT.camp), put("coppersmith", SPOT.smith), put("goods_yard", SPOT.yard)]);
    town.run(days(100));
    expect(town.sim.serialize().systems.hills.ground.length).toBeGreaterThan(2);
    const wrong = (change: (ground: Int32Array) => Int32Array): (() => unknown) => () => altered(town, (doc) => { (doc.systems.hills as { ground: Int32Array }).ground = change(doc.systems.hills.ground); });
    expect(wrong((ground) => ground.slice(1))).toThrow("systems.hills.ground");
    expect(wrong((ground) => Int32Array.from([...ground.slice(2), ...ground.slice(0, 2)]))).toThrow("systems.hills.ground");
    expect(wrong(() => Int32Array.from([0, 5]))).toThrow("nothing that runs out");
    roundTrip(town);
  });
});

describe("a thicket", () => {
  const { perTile, regrowMonths } = depositOf("timber");

  it("grows back a unit a tile in its months, never past full, so that the camp stands still and works again", () => {
    const town = hillTown([put("wood_camp", SPOT.camp), put("goods_yard", SPOT.yard)]);
    // 24 units are cut in the first 96 days, and nothing grew before the first of its months.
    town.run(days(110));
    expect(made(town, SPOT.camp)).toMatchObject({ idle: "siteEmpty", ground: { left: 0, growsBack: true } });
    const month = regrowMonths * TICKS_PER_MONTH;
    town.run(month);
    expect(made(town, SPOT.camp).idle).toBe("siteEmpty");
    town.run(month + 1);
    expect(made(town, SPOT.camp)).toMatchObject({ idle: null, ground: { left: THICKET.length } });
    // Left alone, it is full again and the save forgets it.
    expect(town.order(demolishArea(SPOT.camp[0], SPOT.camp[1], SPOT.camp[0] + 1, SPOT.camp[1] + 1))).toEqual([]);
    town.run(month * (perTile + 2) + 1);
    expect(THICKET.map((spot) => leftOn(town, spot))).toEqual(THICKET.map(() => perTile));
    expect(town.sim.serialize().systems.hills.ground.length).toBe(0);
  });
});

describe("the tools of a quarry", () => {
  const upkeep = kindOf("granite_quarry")?.producer?.upkeep;
  const yard = put("block_yard", [12, 8]);

  it("with tools it cuts at its full pace and wears down so many a year; without, at the share the data names, and never stops", () => {
    const with_ = hillTown([put("granite_quarry", SPOT.quarry), yard, put("goods_yard", SPOT.yard), fill(SPOT.yard, "tools")]);
    // The first day of the quarry comes before the first carter: a month for the tools to arrive.
    with_.run(TICKS_PER_MONTH + 1);
    expect(with_.view.buildings.supplies(at(with_, SPOT.quarry))).toMatchObject({ good: good("tools"), room: upkeep?.room, enough: true, block: null });
    const doc = with_.sim.serialize();
    const fast = madeIn(with_, "granite_block", TICKS_PER_MONTH + TICKS_PER_YEAR + 1);
    expect(fast.made).toBe(24);
    const again = townOf(loadSim(hills, doc), hills);
    expect(madeIn(again, "tools", TICKS_PER_MONTH + TICKS_PER_YEAR + 1).used).toBe(upkeep?.perYear);

    const without = hillTown([put("granite_quarry", SPOT.quarry), yard]);
    expect(Math.abs(madeIn(without, "granite_block", TICKS_PER_YEAR).made - (24 * (upkeep?.withoutPercent ?? 0)) / 100)).toBeLessThan(1);
    expect(made(without, SPOT.quarry).idle).toBeNull();
    expect(report(without, SPOT.quarry)).toBe("report.upkeep.missing");
    expect(without.view.buildings.supplies(at(without, SPOT.quarry))).toMatchObject({ units: 0, enough: false, block: { reason: "report.input.noStore" } });
  });

  it("wears nothing while it stands still, and carries on the same after a save and a load", () => {
    const town = hillTown([put("granite_quarry", SPOT.quarry), put("goods_yard", SPOT.yard), fill(SPOT.yard, "tools")]);
    town.run(TICKS_PER_YEAR * 2 + 1);
    // No store takes blocks here: its own room is full.
    expect(made(town, SPOT.quarry).idle).toBe("outputFull");
    expect(madeIn(town, "tools", TICKS_PER_YEAR * 3).used).toBe(0);
    const busy = hillTown([put("granite_quarry", SPOT.quarry), yard, put("goods_yard", SPOT.yard), fill(SPOT.yard, "tools")]);
    busy.run(days(77));
    roundTrip(busy);
  });
});

/** Mission 2's street of houses with a school and a House of healing at its west end, both with all their hands. */
function street(more: readonly Command[], db: ContentDb = hills): Town {
  const order = db.labour.sectors.map(({ id }) => id);
  const ahead = ["water_food", "learning_leisure", "safety_health", "storage_trade"];
  const allowedBuildings = db.missions[0]?.allowedBuildings;
  const town = purseTown({ allowedBuildings, startFunds: 30000 }, { hall: false, reckoner: false }, 11, db);
  const refused = town.order({ kind: "setSectorOrder", order: [...ahead, ...order.filter((id) => !ahead.includes(id))] }, ...more);
  if (refused.length > 0) throw new Error(`street: refused ${refused.join(", ")}`);
  return town;
}
/** Long enough for the street to fill, the school and the yard to have their hands, and the first rounds without cords to be forgotten. */
const SETTLED = 16;
const monthsOf = (town: Town, count: number, each: () => void = () => undefined): void => {
  for (let m = 0; m < count; m++) {
    fillGranary(town);
    town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
    each();
  }
};
const homes = (town: Town): number[] => slotsOf(town.view, "house_lot").filter((slot) => (town.view.buildings.residents[slot] ?? 0) > 0);
const service = (id: string): number => hills.services.findIndex((one) => one.id === id);
const served = (town: Town, id: string): number => homes(town).filter((slot) => town.view.buildings.serviceTicksLeft(slot, service(id)) > 0).length;

describe("the School of cords", () => {
  const SCHOOL: Point = [8, 4];
  const YARD: Point = [4, 8];

  it("uses up a cord a round and gives the higher learning; without cords its rounds give plain learning", () => {
    const town = street([placeBuilding("cord_school", ...SCHOOL), placeBuilding("goods_yard", ...YARD), fill(YARD, "tally_cords")]);
    monthsOf(town, SETTLED);
    expect([served(town, "advanced_learning") > 0, served(town, "learning")]).toEqual([true, 0]);
    const rounds = town.view.buildings.supplies(at(town, SCHOOL));
    expect(rounds).toMatchObject({ good: good("tally_cords"), enough: true, room: 12 });
    expect(town.view.goodsBook().find((row) => row.good === good("tally_cords"))?.used).toBeGreaterThan(0);

    const poor = street([placeBuilding("cord_school", ...SCHOOL)]);
    monthsOf(poor, SETTLED);
    expect([served(poor, "advanced_learning"), served(poor, "learning") > 0]).toEqual([0, true]);
    expect(report(poor, SCHOOL)).toBe("report.service.withoutGoods");
    expect(poor.view.buildings.supplies(at(poor, SCHOOL))).toMatchObject({ units: 0, enough: false, block: { reason: "report.input.noStore" } });
  });

  it("no cord is lost from the book, and a save in the middle of a round is the same town", () => {
    const town = street([placeBuilding("cord_school", ...SCHOOL), placeBuilding("goods_yard", ...YARD), fill(YARD, "tally_cords")]);
    monthsOf(town, SETTLED);
    bookkeeper(town, hills).run(TICKS_PER_MONTH * (SETTLED + 2));
    const school = town.view.buildings.idAt(at(town, SCHOOL));
    const out = (): boolean => {
      for (let w = 0; w < town.view.walkers.slots; w++) if (town.view.walkers.alive[w] === 1 && town.view.walkers.ownerOf(w) === school) return true;
      return false;
    };
    for (let i = 0; i < days(40) && !out(); i++) town.run(town.view.tick + 1);
    expect(out()).toBe(true);
    roundTrip(town);
  });
});

describe("the House of healing", () => {
  const HOUSE: Point = [11, 4];
  /** Makes so many inhabited houses sick for so many days each. */
  const withSick = (town: Town, lasts: readonly number[]): { town: Town; slots: number[] } => {
    const slots = homes(town).slice(0, lasts.length);
    expect(slots.length).toBe(lasts.length);
    return { slots, town: altered(town, (doc) => { slots.forEach((slot, i) => { (doc.buildings.columns["sickDays"] as unknown as number[])[slot] = lasts[i] as number; }); }) };
  };

  it("gives the healer's care with its own", () => {
    const town = street([placeBuilding("healing_house", ...HOUSE)]);
    monthsOf(town, 8);
    expect(served(town, "advanced_healing")).toBeGreaterThan(0);
    expect(served(town, "healing")).toBe(served(town, "advanced_healing"));
  });

  it("takes in as many as it has beds, who are well in half the time; the others wait, and switched off it helps nobody", () => {
    const beds = kindOf("healing_house")?.beds ?? 0;
    const town = street([placeBuilding("healing_house", ...HOUSE)]);
    monthsOf(town, 8);
    // No visit in the time that is looked at would change the count: the beds alone are asked.
    const quiet: ContentDb = hills.townRisk === null ? hills : { ...hills, townRisk: { ...hills.townRisk, health: { ...hills.townRisk.health, visitSavesDays: 0 } } };
    const count = beds + 2;
    const sick = withSick(town, new Array<number>(count).fill(30));
    const care = townOf(loadSim(quiet, sick.town.sim.serialize()), quiet);
    care.run(care.view.tick + days(10));
    const left = sick.slots.map((slot) => care.view.buildings.sickDays[slot] as number);
    expect(left.filter((d) => d === 10).length).toBe(beds);
    expect(left.filter((d) => d === 20).length).toBe(2);

    const off = townOf(loadSim(quiet, sick.town.sim.serialize()), quiet);
    expect(off.order({ kind: "switchBuilding", x: HOUSE[0], y: HOUSE[1], on: false })).toEqual([]);
    off.run(care.view.tick);
    expect(sick.slots.every((slot) => (off.view.buildings.sickDays[slot] as number) >= 19)).toBe(true);
  });
});

describe("the knot Many Crafts", () => {
  /** The sandbox with a knot that asks for `kinds` crafts within `months` months. */
  const asking = (kinds: number, months: number): ContentDb => compileContent(rawHills((_, raw) => {
    for (const strand of (raw["strands"] as { strands: { knots: { id: string; condition: Record<string, unknown> }[] }[] }).strands) {
      for (const knot of strand.knots) if (knot.id === "many_crafts") Object.assign(knot.condition, { kinds, months });
    }
  }));
  const knotOf = (town: Town, db: ContentDb) => {
    const index = db.strands?.knots.findIndex(({ id }) => id === "many_crafts") ?? -1;
    const found = town.view.mission.strands().flatMap(({ knots }) => knots).find(({ knot }) => knot === index);
    if (found === undefined) throw new Error("no such knot");
    return found;
  };

  it("counts what was made here and is a craft, not ore, blocks or what lies in a yard, and forgets it after its months", () => {
    const db = asking(2, 3);
    const town = hillTown([
      put("copper_diggings", SPOT.diggings), put("coppersmith", SPOT.smith), put("goods_yard", SPOT.yard), put("granite_quarry", SPOT.quarry), fill(SPOT.yard, "pottery"),
      placeLots("house_lot", 27, 8, 32, 9), placeBuilding("well", 26, 8),
    ], db);
    town.run(TICKS_PER_MONTH * 3 + 1);
    expect(knotOf(town, db).crafts).toEqual([{ good: good("tools"), checksLeft: expect.any(Number) as number }]);
    expect(knotOf(town, db)).toMatchObject({ bound: 2, tied: false });
    expect(town.order({ kind: "switchBuilding", x: SPOT.smith[0], y: SPOT.smith[1], on: false })).toEqual([]);
    const counts: number[] = [];
    for (let m = 4; m <= 9; m++) {
      town.run(TICKS_PER_MONTH * m + 1);
      counts.push(knotOf(town, db).crafts.length);
    }
    // Made last in the third month: it counts at the checks of the three that begin after it, the first of which was above.
    expect(counts).toEqual([1, 1, 0, 0, 0, 0]);
  });

  it("a town keeps its crafts over a save, and one without the knot keeps no months at all", () => {
    const town = hillTown([put("copper_diggings", SPOT.diggings), put("coppersmith", SPOT.smith), put("goods_yard", SPOT.yard)]);
    town.run(TICKS_PER_MONTH * 2);
    expect(town.sim.serialize().systems.hills.made[good("tools")]).toBeGreaterThan(0);
    roundTrip(town);
    const plain = compileContent(rawHills((mission) => { mission["knots"] = (mission["knots"] as string[]).filter((id) => id !== "many_crafts"); }));
    const other = createSim(plain, hillMap(), { ...hillSandbox(), knots: plain.missions[0]?.knots } as never, 5);
    expect(other.serialize().systems.hills.made.length).toBe(0);
  });
});

describe("days of the calendar these scenarios count in", () => {
  it("are those of the data", () => {
    expect([TICKS_PER_DAY, TICKS_PER_YEAR]).toEqual([hills.calendar.ticksPerDay, hills.calendar.ticksPerDay * hills.calendar.daysPerMonth * hills.calendar.months.length]);
  });
});
