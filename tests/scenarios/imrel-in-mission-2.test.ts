// The caravan from the Hollow of Imrel in mission 2 (decision D_imrel_in_mission_2; rule in sim-core
// systems/mission/visitors.ts, "Caravans beside the mission's own"): it calls in months of its own beside the
// one from Naveth, buys ware and spare barley, sells dates and donkeys, and both bring more after a visit
// that emptied their purse. A town founded before it called is given it once, by "letVisitorsBuy".
import { describe, expect, it } from "vitest";
import { ContentError } from "../../packages/content/src/index";
import { compileContent } from "../../packages/content/src/compile";
import { rawMission2Content } from "../../packages/content/src/mission2";
import type { Command, VisitorsAnswer } from "../../packages/sim-core/src/index";
import { loadSim } from "../../packages/sim-core/src/index";
import { AT, content2, purseTown, quiet2, shipped2, slotOf2 } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_YEAR, monthStart, townOf } from "./town";
import type { Town } from "./town";

type Row = Record<string, unknown>;
type Doc = ReturnType<Town["sim"]["serialize"]>;
const month = (id: string): number => MONTHS.indexOf(id);
const good = (id: string): number => content2.goods.findIndex((entry) => entry.id === id);
const walker = (id: string): number => content2.walkers.kinds.findIndex((kind) => kind.id === id);
const [DROVER, CARTER, BARLEY] = [walker("drover"), walker("naveth_carter"), good("barley")];
const [IMREL] = shipped2.moreVisitors;
const LET: Command = { kind: "letVisitorsBuy" };
/** Both caravans from the first year on, in a town as small as the one of these scenarios. */
const EARLY = { visitors: { ...shipped2.visitors, fromYear: 1, residents: 10 }, moreVisitors: [{ ...IMREL, fromYear: 1, residents: 10 }], guests: null };

const visit = (town: Town): VisitorsAnswer | null => town.view.mission.visitors();
const nextDay = (town: Town): void => town.run((Math.trunc(town.view.tick / TICKS_PER_DAY) + 1) * TICKS_PER_DAY + 1);
function until(town: Town, holds: () => boolean): void {
  const end = town.view.tick + 2 * TICKS_PER_YEAR;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error("test: not reached in 2 years");
    nextDay(town);
  }
}
const standing = (town: Town, kind: number): void => until(town, () => visit(town)?.stage === "standing" && town.view.mission.caller() === kind);
const gone = (town: Town): void => until(town, () => visit(town) === null);
const filled = (town: Town): Town => {
  expect(town.order({ kind: "devFillStorage", x: AT.granary[0], y: AT.granary[1], good: "barley" })).toEqual([]);
  return town;
};
const caller = (town: Town, kind: number): Doc["systems"]["visitors"]["callers"][number] =>
  town.sim.serialize().systems.visitors.callers.find((one) => one.terms[7] === kind) as Doc["systems"]["visitors"]["callers"][number];

describe("the terms", () => {
  it("are two visits a year between those of Naveth, 200 rings that grow to 300, ware and barley to buy, dates and donkeys to sell", () => {
    expect(shipped2.moreVisitors).toHaveLength(1);
    expect(IMREL).toMatchObject({ walker: DROVER, fromYear: 2, fromMonth: month("ear"), months: [month("ear"), month("ebb")], purseFirst: 200, purseStep: 50, purseMost: 300 });
    expect(IMREL?.buys).toEqual([{ good: good("pottery"), price: 9 }, { good: good("baskets"), price: 7 }, { good: BARLEY, price: 3 }]);
    expect(IMREL?.wares.map((ware) => ware.kind)).toEqual(["treat", "pack_animal"]);
    // The yearly order stays the better customer for every ware both take.
    for (const { good: ware, price } of [...(shipped2.visitors?.buys ?? []), ...(IMREL?.buys ?? [])]) {
      if (shipped2.wareOrder?.goods.includes(ware) === true) expect(price * 100).toBeLessThan((content2.goods[ware]?.basePrice ?? 0) * shipped2.wareOrder.pricePercent);
    }
  });

  it("stand behind the guests in a new town, and the leader behind all walkers there were", () => {
    const callers = purseTown().sim.serialize().systems.visitors.callers.map((one) => one.terms[7]);
    expect(callers).toEqual([CARTER, walker("ilmeshta"), walker("dorruvan"), walker("berrolum"), DROVER]);
    expect(content2.walkers.kinds.at(-1)?.id).toBe("drover");
  });
});

describe("a year with both", () => {
  it("has four visits, one at a time, each in its own month", () => {
    const town = purseTown(EARLY);
    const seen: number[][] = [];
    const arrived = (): number => town.eventsOf("visitorsArrived").length;
    until(town, () => {
      // A hungry town is not called on by who brings no bread.
      town.order({ kind: "devFillStorage", x: AT.granary[0], y: AT.granary[1], good: "barley" });
      if (arrived() > seen.length) seen.push([town.view.mission.caller(), town.view.date().monthIndex]);
      return seen.length === 4;
    });
    expect(seen).toEqual([[CARTER, month("sprout")], [DROVER, month("ear")], [CARTER, month("thresh")], [DROVER, month("ebb")]]);
  });

  it("brings more the next time only after a purse that was paid out, and stops at the most", () => {
    const town = purseTown(EARLY);
    const purses: number[] = [];
    for (let n = 0; n < 4; n++) {
      standing(town, DROVER);
      purses.push(visit(town)?.offer?.theirs ?? -1);
      if (n > 0) {
        filled(town);
        expect(town.order({ kind: "tradeWithVisitors", sell: [{ good: "barley", units: Math.trunc((purses[n] as number) / 3) }], buy: [] })).toEqual([]);
      }
      gone(town);
    }
    expect(purses).toEqual([200, 200, 250, 300]);
    expect(caller(town, DROVER).purseNext).toBe(300);
    expect(caller(town, CARTER).purseNext).toBe(200);
  });

  it("sells dates for the homes and a donkey for the granary, and goes on from a save in the middle of a visit", () => {
    const town = purseTown(EARLY);
    standing(town, DROVER);
    const other = townOf(loadSim(quiet2, town.sim.serialize()), quiet2);
    for (const one of [town, other]) {
      expect(one.order({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "treat", units: 1 }, { ware: "pack_animal", units: 1 }] })).toEqual([]);
      expect(one.view.buildings.packAnimal[slotOf2(one, AT.granary)]).toBe(1);
      expect(one.view.mission.treat()).not.toBeNull();
      gone(one);
    }
    expect(other.sim.hash()).toBe(town.sim.hash());
  });
});

describe("a town founded before it called", () => {
  const old = (): Town => {
    const town = purseTown({ ...EARLY, guests: shipped2.guests, moreVisitors: [] });
    town.run(monthStart("sprout") + 1);
    return town;
  };

  it("is given it once, is told so, and is the town it would have been", () => {
    const town = old();
    expect([town.view.mission.canLetBuy(), town.order(LET)]).toEqual([null, []]);
    expect(town.eventsOf("visitorsJoined")).toMatchObject([{ walkerKind: DROVER, months: [month("ear"), month("ebb")], purse: 200 }]);
    expect(town.eventsOf("visitorsBuy")).toEqual([]);
    const hash = town.sim.hash();
    expect(town.order(LET)).toEqual(["reject.visitors.buying"]);
    expect(town.sim.hash()).toBe(hash);
    const young = purseTown({ ...EARLY, guests: shipped2.guests, moreVisitors: shipped2.moreVisitors });
    young.run(town.view.tick);
    expect(town.sim.serialize().systems).toEqual(young.sim.serialize().systems);
  });

  it("also from a save that has never heard of the drover, and with the small purse of that time", () => {
    const doc = old().sim.serialize();
    expect(doc.idTables.walkers.pop()).toBe("drover");
    const own = doc.systems.visitors.callers[0] as Doc["systems"]["visitors"]["callers"][number];
    [own.terms[5], own.terms[6], own.purseNext] = [0, 120, 120];
    const town = townOf(loadSim(quiet2, doc), quiet2);
    expect(town.order(LET)).toEqual([]);
    expect(town.eventsOf("visitorsJoined")).toHaveLength(1);
    expect(town.eventsOf("visitorsBuy")).toMatchObject([{ purse: 200, again: true, purseOnly: true }]);
    expect(town.view.mission.canLetBuy()).toBe("reject.visitors.buying");
  });
});

describe("the data", () => {
  const withMore = (change: (terms: Row) => Row[]): (() => unknown) => () => {
    const [raw] = structuredClone(rawMission2Content.missions) as unknown as { moreVisitors: Row[] }[];
    if (raw === undefined) throw new Error("test: no mission");
    raw.moreVisitors = change(raw.moreVisitors[0] as Row);
    return compileContent({ ...rawMission2Content, missions: [raw] });
  };

  it("is refused where two callers share a month or a leader, or one has no time to stand its days", () => {
    expect(withMore((terms) => [terms])).not.toThrow();
    const wrong: Record<string, (terms: Row) => Row[]> = {
      "Naveth's month": (terms) => [{ ...terms, months: ["sprout"] }], "the guests' month": (terms) => [{ ...terms, months: ["firstwater"] }],
      "Naveth's leader": (terms) => [{ ...terms, walker: "naveth_carter" }], "too close": (terms) => [{ ...terms, months: ["stalk"] }],
    };
    for (const [name, change] of Object.entries(wrong)) expect(withMore(change), name).toThrow(ContentError);
  });
});
