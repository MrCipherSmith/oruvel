// The reed crown, Naveth's yearly order and the families who come together (PRD FR-MISS-06, FR-TRAD-09;
// docs/planning/campaign-mechanics.md 6.2; docs/planning/m2-build-plan.md, line 3, tasks 3.5 to 3.7;
// decision D_m2_streets_and_crown). The town is that of purse-town.ts.
import { describe, expect, it } from "vitest";
import type { Command, KnotAnswer, WareOrderAnswer } from "../../packages/sim-core/src/index";
import { RUIN_RUBBLE, SimLoadError, createSim, loadSim } from "../../packages/sim-core/src/index";
import { bookkeeper, goodOf } from "./chain-town";
import { demolishArea, placeBuilding, placeLots } from "./dsl";
import { AT, content2, fillGranary, mission2, onLine, playMonths, purseTown, slotOf2 } from "./purse-town";
import { DAYS_PER_MONTH, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, foundTown, monthStart, townOf, valley } from "./town";
import type { Town } from "./town";

const strands = content2.strands;
if (strands === null) throw new Error("data set 2 has no strands");
const knotIndex = (id: string): number => strands.knots.findIndex((knot) => knot.id === id);
const HEARTH = strands.strands.findIndex((strand) => strand.id === "hearth");
const knot = (town: Town, id: string): KnotAnswer => {
  const found = town.view.mission.strands().flatMap((strand) => strand.knots).find((entry) => entry.knot === knotIndex(id));
  if (found === undefined) throw new Error(`no knot ${id}`);
  return found;
};
const nextMonth = (town: Town): void => town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
const changes = (town: Town, id: string): [string, number][] => town.eventsOf("knotChanged").filter((event) => event.knot === knotIndex(id)).map((event) => [event.change, event.monthsLeft]);

describe("the knots (task 3.5)", () => {
  it("a mission has the knots it names, each on its strand; a town of mission 1 has none", () => {
    const town = purseTown();
    expect(town.view.mission.strands().map((strand) => [strand.strand, strand.tied, strand.knots.length])).toEqual([[0, 0, 3], [1, 0, 3], [2, 0, 0]]);
    expect(town.view.mission.strands().flatMap((strand) => strand.knots).every((entry) => entry.hold === "nobody" || entry.hold === "gain")).toBe(true);
    const some = purseTown({ knots: [knotIndex("tended")] });
    expect(some.view.mission.strands().map((strand) => strand.knots.map((entry) => entry.knot))).toEqual([[knotIndex("tended")], [], []]);
    expect(foundTown().view.mission.strands()).toEqual([]);
  });

  it("ties after exactly two checks that hold, comes loose after exactly four that fail, and one good month in between begins the count anew", () => {
    const town = purseTown();
    // The first families come within the first month, and the granary is full from the start.
    playMonths(town, 1);
    expect(knot(town, "year_in_store")).toMatchObject({ tied: false, holds: true, monthsTowardsTied: 1, hold: null, frayed: false });
    playMonths(town, 1);
    expect(knot(town, "year_in_store")).toMatchObject({ tied: true, holds: true, monthsTowardsTied: 0, monthsTowardsLoose: 0 });
    expect(changes(town, "year_in_store")).toEqual([["tied", 0]]);
    playMonths(town, 3);
    expect(changes(town, "year_in_store").length).toBe(1);

    // The granary goes, and with it the year in store.
    const empty = (from: Town): Town => { const cut = from.fork(); expect(cut.order(demolishArea(AT.granary[0], AT.granary[1], AT.granary[0], AT.granary[1]))).toEqual([]); return cut; };
    const cut = empty(town);
    for (const [months, left] of [[1, 3], [2, 2], [3, 1]] as const) {
      nextMonth(cut);
      expect(knot(cut, "year_in_store")).toMatchObject({ tied: true, holds: false, hold: "store", monthsTowardsLoose: months, frayed: true, monthsLeft: left });
      expect(cut.view.mission.strands()[1]?.tied).toBeGreaterThanOrEqual(1);
    }
    const saved = cut.fork();
    nextMonth(cut);
    expect(knot(cut, "year_in_store")).toMatchObject({ tied: false, holds: false, monthsTowardsLoose: 0, frayed: false, monthsLeft: 0 });
    expect(changes(cut, "year_in_store")).toEqual([["frayed", 3], ["frayed", 2], ["frayed", 1], ["loose", 0]]);

    expect(saved.order(placeBuilding("granary", AT.granary[0], AT.granary[1]))).toEqual([]);
    fillGranary(saved);
    nextMonth(saved);
    expect(knot(saved, "year_in_store")).toMatchObject({ tied: true, monthsTowardsLoose: 0, frayed: false });
  });

  it("says plainly what holds it loose, with the live value, its bound and a house to go and see", () => {
    const town = purseTown({}, { healer: false });
    playMonths(town, 6);
    expect(knot(town, "tended")).toMatchObject({ hold: "service", value: 0, bound: 90, atMost: false });
    expect(town.view.house(town.view.buildings.slotOf(knot(town, "tended").house))).not.toBeNull();
    expect(knot(town, "clean_cups")).toMatchObject({ hold: "water", value: 0, bound: 90 });
    expect(knot(town, "full_larders")).toMatchObject({ bound: 10 });
    expect(knot(town, "black_ink")).toMatchObject({ hold: "gain", value: 0, bound: 2, house: -1 });
    const hands = knot(town, "busy_hands");
    expect(hands.atMost).toBe(true);
    const { unemployedPercent, shortagePercent } = town.view.labour();
    expect(hands.hold === null || (hands.hold === "unemployed" ? unemployedPercent : shortagePercent) >= hands.bound).toBe(true);
    // A healer on the street, and the same knot holds.
    expect(town.order(placeBuilding("healer_hut", AT.healer[0], AT.healer[1]))).toEqual([]);
    playMonths(town, 4);
    expect(knot(town, "tended")).toMatchObject({ tied: true, hold: null, house: -1 });
    expect(knot(town, "tended").value).toBeGreaterThanOrEqual(90);
  });

  it("counts the months with a full larder and the years with a gain from the annals", () => {
    const town = purseTown({ councilPaysWages: true });
    for (let month = 0; month < 40; month++) {
      playMonths(town, 1);
      const rows = town.view.annals();
      let fed = 0;
      for (let r = rows.length - 1; r >= 0 && fed < 10 && (rows[r]?.residents ?? 0) > 0 && (rows[r]?.fed ?? 0) * 100 >= (rows[r]?.residents ?? 0) * 95; r--) fed++;
      expect(knot(town, "full_larders").value).toBe(fed);
      const ends = rows.filter((row) => row.month % 10 === 9).map((row) => row.funds);
      let gains = 0;
      for (let r = ends.length - 1; r > 0 && gains < 2 && (ends[r] as number) > (ends[r - 1] as number); r--) gains++;
      expect(knot(town, "black_ink").value).toBe(gains);
    }
    expect(knot(town, "full_larders").tied).toBe(true);
    expect(knot(town, "black_ink")).toMatchObject({ tied: true, value: 2 });
    // The third year from the founding is the first that can make two whole years with a gain.
    expect(town.eventsOf("knotChanged").find((event) => event.knot === knotIndex("black_ink"))?.tick).toBe(3 * TICKS_PER_YEAR + TICKS_PER_MONTH);
  });

  it("a goal on a strand counts its tied knots, and wins the mission", () => {
    const town = purseTown({ goals: [{ kind: "strand", strand: HEARTH, atLeast: 1 }] }, { healer: true });
    expect(town.view.goals()).toEqual([{ kind: "strand", good: -1, tier: -1, strand: HEARTH, knot: -1, building: -1, current: 0, target: 1, met: false }]);
    let tied = -1;
    for (let month = 0; month < 14 && tied < 0; month++) {
      playMonths(town, 1);
      tied = town.eventsOf("knotChanged").find((event) => event.change === "tied" && strands.knots[event.knot]?.strand === HEARTH)?.tick ?? -1;
    }
    expect(tied).toBeGreaterThan(0);
    expect(town.view.goals()[0]).toMatchObject({ current: 1, met: true });
    expect(town.view.mission.wonTick).toBe(tied);
    expect(() => createSim(content2, valley(34, 6, 14), mission2({ goals: [{ kind: "strand", strand: 9, atLeast: 1 }] }), 1)).toThrow(SimLoadError);
  });
});

const YARD = [11, 8] as const;
const fillYard = (good: string): Command => ({ kind: "devFillStorage", x: YARD[0], y: YARD[1], good });
const clearYard = demolishArea(YARD[0], YARD[1], YARD[0], YARD[1]);
/** The town with a yard full of baskets, on the first day of the second year. */
function orderTown(more: object = {}, good: string | null = "baskets"): Town {
  const town = purseTown(more);
  expect(town.order(placeBuilding("goods_yard", YARD[0], YARD[1]), ...(good === null ? [] : [fillYard(good)]))).toEqual([]);
  // One tick into the last month of the first year, then to the turn.
  while (town.view.tick < TICKS_PER_YEAR) playMonths(town, 1);
  return town;
}
const open = (town: Town): WareOrderAnswer => {
  const order = town.view.mission.order();
  if (order === null) throw new Error("no order is open");
  return order;
};
const LAST_DAY = TICKS_PER_YEAR / TICKS_PER_DAY * 2 - 1;
const toYearThree = (town: Town): void => town.run(2 * TICKS_PER_YEAR + 1);

const ordered = orderTown();

describe("Naveth's order (task 3.6)", () => {
  it("is asked on the first day of the second year and stands open until the last day of Dust; a town of mission 1 has none", () => {
    expect(ordered.eventsOf("wareOrderAsked")).toEqual([{ kind: "wareOrderAsked", asked: 40, lastDay: LAST_DAY, tick: TICKS_PER_YEAR }]);
    expect(content2.calendar.months[9]?.id).toBe("dust");
    expect(open(ordered)).toEqual({
      asked: 40, sent: 0, lastDay: LAST_DAY, answered: false, taken: 0, daysLeft: 240, rings: 0, next: 40, half: 20, ready: { units: 0, rings: 0 }, spare: { units: 0, rings: 0 },
      goods: [{ good: goodOf("baskets"), stored: 400, ringsPerHundred: 800, homes: 0, deed: 0, spare: 0 }, { good: goodOf("pottery"), stored: 0, ringsPerHundred: 960, homes: 0, deed: 0, spare: 0 }].sort((a, b) => a.good - b.good),
    });
    const first = purseTown();
    first.run(TICKS_PER_YEAR - monthStart("mudfoot"));
    expect(first.view.mission.order()).toBeNull();
    const old = foundTown();
    old.run(TICKS_PER_YEAR * 2);
    expect(old.view.mission.order()).toBeNull();
    expect(old.order({ kind: "answerWareOrder", answer: "all" }, { kind: "sendWareOrder", good: "", units: 0 })).toEqual(["reject.order.none", "reject.order.none"]);
  });

  it("sent in full it pays four fifths of the base price at once, and the next asks for twenty more", () => {
    const town = ordered.fork();
    const funds = town.view.funds;
    expect(town.view.mission.canSendOrder()).toBe("reject.order.none");
    expect(town.order({ kind: "sendWareOrder", good: "baskets", units: 5 })).toEqual(["reject.order.none"]);
    expect(town.order({ kind: "answerWareOrder", answer: "all" })).toEqual([]);
    expect(town.order({ kind: "answerWareOrder", answer: "none" })).toEqual(["reject.order.none"]);
    expect([town.view.mission.canSendOrder(), town.view.mission.canSendOrder("pottery"), town.view.mission.canSendOrder("clay"), town.view.mission.canSendOrder("glass")])
      .toEqual([null, "reject.order.nothingInStore", "reject.order.notAsked", "reject.order.notAsked"]);
    expect(town.order({ kind: "sendWareOrder", good: "baskets", units: 15 })).toEqual([]);
    expect(open(town)).toMatchObject({ answered: true, taken: 40, sent: 15, rings: 120, next: 20, ready: { units: 25, rings: 200 } });
    expect(town.order({ kind: "sendWareOrder", good: "", units: 0 })).toEqual([]);
    expect(town.view.mission.order()).toBeNull();
    expect(town.view.funds).toBe(funds + 320);
    expect(onLine(town.view, "ledger.orders").thisYear).toBe(320);
    expect(town.view.buildings.stock(slotOf2(town, YARD), goodOf("baskets"))).toBe(360);
    expect(town.eventsOf("wareOrderClosed")).toMatchObject([{ asked: 40, taken: 40, sent: 40, amount: 320, next: 60 }]);
    toYearThree(town);
    expect(open(town).asked).toBe(60);
  });

  it("what lies under the rubble of a yard is neither offered nor sent", () => {
    const whole = ordered.fork();
    const doc = whole.sim.serialize();
    (doc.buildings.columns["ruin"] as Uint8Array)[slotOf2(whole, YARD)] = RUIN_RUBBLE;
    const sim = loadSim(content2, doc);
    expect(sim.view.mission.order()?.goods.map((row) => row.stored)).toEqual([0, 0]);
    sim.enqueue({ kind: "answerWareOrder", answer: "all" });
    while (sim.view.tick < (LAST_DAY + 1) * TICKS_PER_DAY + 1) sim.step();
    // Nothing went, so the order of the new year asks for the least.
    expect(sim.view.mission.order()).toMatchObject({ asked: 20, answered: false });
    expect(sim.view.buildings.stock(slotOf2(whole, YARD), goodOf("baskets"))).toBe(400);
  });

  it("goes by itself on the last day, as far as the stores hold it", () => {
    const town = ordered.fork();
    expect(town.order({ kind: "answerWareOrder", answer: "all" })).toEqual([]);
    town.run(LAST_DAY * TICKS_PER_DAY);
    expect(open(town)).toMatchObject({ sent: 0, daysLeft: 1 });
    town.run(LAST_DAY * TICKS_PER_DAY + 1);
    expect(town.eventsOf("wareOrderSent")).toMatchObject([{ units: 40, amount: 320, automatic: true }]);
    expect(town.view.mission.order()).toBeNull();
  });

  it("sent in part the next asks for what was sent, but for twenty at least; the most is never passed", () => {
    for (const [units, next] of [[25, 25], [10, 20], [0, 20]] as const) {
      const town = ordered.fork();
      expect(town.order({ kind: "answerWareOrder", answer: "all" }, ...(units > 0 ? [{ kind: "sendWareOrder", good: "baskets", units } as const] : []), clearYard)).toEqual([]);
      toYearThree(town);
      expect(open(town).asked).toBe(next);
      expect(town.eventsOf("wareOrderClosed")).toMatchObject([{ asked: 40, sent: units, next }]);
    }
    const most = orderTown({ wareOrder: { goods: [goodOf("baskets"), goodOf("pottery")], fromYear: 2, untilMonth: 9, firstUnits: 110, stepUnits: 20, mostUnits: 120, leastUnits: 20, pricePercent: 80 } });
    expect(most.order({ kind: "answerWareOrder", answer: "all" }, { kind: "sendWareOrder", good: "", units: 0 })).toEqual([]);
    toYearThree(most);
    expect(open(most).asked).toBe(120);
  });

  it("half of it ends when half is sent; the next asks for what was sent", () => {
    const town = ordered.fork();
    expect(town.order({ kind: "answerWareOrder", answer: "half" }, { kind: "sendWareOrder", good: "", units: 0 })).toEqual([]);
    expect(town.eventsOf("wareOrderClosed")).toMatchObject([{ asked: 40, taken: 20, sent: 20, amount: 160, next: 20 }]);
  });

  it("refused, or left without an answer, it costs the missed rings and nothing else", () => {
    const [refused, silent] = [ordered.fork(), ordered.fork()];
    expect(refused.order({ kind: "answerWareOrder", answer: "none" })).toEqual([]);
    expect(refused.view.mission.order()).toBeNull();
    for (const town of [refused, silent]) {
      toYearThree(town);
      expect(open(town).asked).toBe(40);
      expect(onLine(town.view, "ledger.orders")).toEqual({ thisYear: 0, lastYear: 0 });
      expect(town.view.mission.questions).toMatchObject({ met: 0, missed: 0, declined: 0 });
    }
    expect(silent.eventsOf("wareOrderAnswered")).toMatchObject([{ answer: "none", late: true, tick: 2 * TICKS_PER_YEAR }]);
    // Same purse, same people: nothing told the two apart but the event.
    expect([silent.view.funds, silent.view.city()]).toEqual([refused.view.funds, refused.view.city()]);
  });

  it("pots sent one by one bring what they bring together, and every unit stands in the book", () => {
    const town = orderTown({}, "pottery");
    const book = bookkeeper(town);
    expect(town.order({ kind: "answerWareOrder", answer: "all" })).toEqual([]);
    for (let i = 0; i < 5; i++) expect(town.order({ kind: "sendWareOrder", good: "pottery", units: 1 })).toEqual([]);
    expect(open(town)).toMatchObject({ sent: 5, rings: 48 });
    expect(town.view.goodsBook().find((row) => row.good === goodOf("pottery"))).toMatchObject({ soldNow: 5, sold: 0 });
    book.check();
    const copy = town.fork();
    expect(copy.view.mission.order()).toEqual(town.view.mission.order());
    book.run(town.view.tick + 2 * TICKS_PER_MONTH);
    expect(book.sum.sold[goodOf("pottery")]).toBe(5);
    copy.run(town.view.tick);
    expect(copy.sim.hash()).toBe(town.sim.hash());
  });
});

describe("families who come together (task 3.7)", () => {
  const waveTown = (atResidents = 60, families = 10): Town => purseTown({ familyWave: { families, atResidents, leadMonths: 3 }, wareOrder: null });
  /** Plays until they are announced. */
  const announced = (town: Town): number => {
    for (let month = 0; month < 14 && town.view.mission.wave() === null; month++) playMonths(town, 1);
    const wave = town.view.mission.wave();
    if (wave === null) throw new Error("no families were announced");
    return wave.day * TICKS_PER_DAY;
  };

  /** Clears every house that has room left, so that the town is full. */
  const fillUp = (town: Town): void => {
    const b = town.view.buildings;
    for (let slot = 0; slot < b.slots; slot++) {
      const house = town.view.house(slot);
      if (house !== null && house.residents + house.arriving < house.capacity) expect(town.order(demolishArea(b.x[slot] as number, b.y[slot] as number, b.x[slot] as number, b.y[slot] as number))).toEqual([]);
    }
    expect(town.view.mission.wave()?.places).toBe(0);
  };

  it("are announced once enough people live here, three months ahead, and come on that day and no other", () => {
    const town = waveTown();
    const day = announced(town);
    const notice = town.eventsOf("familyWaveAnnounced");
    expect(notice.length).toBe(1);
    expect(day - (notice[0]?.tick ?? 0)).toBe(3 * TICKS_PER_MONTH);
    expect(town.view.annals().at(-1)?.residents).toBeGreaterThanOrEqual(60);
    expect(town.view.mission.wave()).toMatchObject({ families: 10, daysLeft: 3 * DAYS_PER_MONTH });
    fillGranary(town);
    town.run(day);
    expect(town.eventsOf("familyWaveCame")).toEqual([]);
    town.run(day + 1);
    expect(town.eventsOf("familyWaveCame").length).toBe(1);
    expect(town.view.mission.wave()).toBeNull();
    playMonths(town, 12);
    expect([town.eventsOf("familyWaveAnnounced").length, town.eventsOf("familyWaveCame").length]).toEqual([1, 1]);
  });

  it("four free places bring four families, over the ceiling of the month and one a day", () => {
    const town = waveTown(60, 10);
    const day = announced(town);
    playMonths(town, 2);
    fillGranary(town);
    town.run(day - 1);
    fillUp(town);
    // Two lots with room for five each: a family of four and what is left of the next.
    const lots = placeLots("house_lot", 32, 5, 33, 6);
    const more = placeLots("house_lot", 32, 8, 33, 9);
    expect(town.order(placeBuilding("well", 32, 4), placeBuilding("well", 32, 10), lots, more)).toEqual([]);
    expect(town.view.mission.wave()?.places).toBe(4);
    const before = town.eventsOf("walkerSpawned").length;
    town.run(day + 1);
    expect(town.eventsOf("familyWaveCame")).toMatchObject([{ families: 4, announced: 10 }]);
    // The first is on the road already; no family of the month's own finds a place beside them.
    expect(town.view.city().familiesDue).toBe(3);
    expect(town.eventsOf("walkerSpawned").length).toBeGreaterThan(before);
    town.run(day + 4 * TICKS_PER_DAY);
    expect(town.view.city().familiesDue).toBe(0);
  });

  it("without a free place, or into a famine, nobody comes and nothing breaks", () => {
    const town = waveTown();
    const day = announced(town);
    const hungry = town.fork();
    playMonths(town, 2);
    fillGranary(town);
    town.run(day - 1);
    fillUp(town);
    town.run(day + 1);
    expect(town.eventsOf("familyWaveCame")).toMatchObject([{ families: 0, announced: 10 }]);
    playMonths(town, 2);
    expect(town.view.mission.status).toBe("playing");
    expect(hungry.order(demolishArea(AT.granary[0], AT.granary[1], AT.granary[0], AT.granary[1]), demolishArea(AT.stall[0], AT.stall[1], AT.stall[0], AT.stall[1]), placeLots("house_lot", 32, 5, 33, 6))).toEqual([]);
    hungry.run(day + 1);
    expect(hungry.eventsOf("familyWaveCame")).toMatchObject([{ families: 0 }]);
  });

  it("the notice and the day are in the save", () => {
    const town = waveTown();
    const day = announced(town);
    const copy = town.fork();
    expect(copy.view.mission.wave()).toEqual(town.view.mission.wave());
    for (const each of [town, copy]) { fillGranary(each); each.run(day + 2 * TICKS_PER_DAY); }
    expect(copy.sim.hash()).toBe(town.sim.hash());
  });
});

describe("a save with the crown, the order and the wave", () => {
  it("is refused when its parts do not fit each other", () => {
    const doc = ordered.sim.serialize();
    const broken = (city: object): (() => unknown) => () => loadSim(content2, { ...doc, city: { ...doc.city, ...city } });
    expect(broken({})).not.toThrow();
    for (const city of [
      { orderStage: 7 }, { orderStage: 2 }, { orderNext: 0 }, { orderSent: 5 }, { orderTerms: new Int32Array(3) }, { orderTerms: undefined }, { orderGoods: new Uint8Array(2) },
      { knotsTied: new Uint8Array(6).fill(2) }, { knotsOn: new Uint8Array(2) }, { knotMonths: new Int32Array(6).fill(-1) }, { waveStage: 1 }, { waveStage: 9 }, { waveDay: 50 }, { waveFamilies: 0, waveStage: 2 },
    ]) expect(broken(city), JSON.stringify(city)).toThrow(SimLoadError);
  });

  it("carries a town through knots, order and wave to the same city", () => {
    const town = ordered.fork();
    expect(town.order({ kind: "answerWareOrder", answer: "half" })).toEqual([]);
    const copy = town.fork();
    expect(copy.view.mission.strands()).toEqual(town.view.mission.strands());
    for (const each of [town, copy]) playMonths(each, 11);
    expect(copy.sim.hash()).toBe(town.sim.hash());
    expect(townOf(loadSim(content2, copy.sim.serialize()), content2).view.goals()).toEqual(town.view.goals());
  });
});
