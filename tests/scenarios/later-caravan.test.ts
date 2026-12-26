// The caravan of the player's second town calls on the first, once both are won (decision
// D_soku_bend_caravan; rule in sim-core systems/mission/visitors.ts, "A second caller"): who may be
// admitted and when, that nobody waits for a month who comes back, whose months are whose, that one
// caravan is here at a time, a purse that does not grow, pots for a treat, and that saves and replays hold it all.
import { describe, expect, it } from "vitest";
import type { ContentDb, MissionDef, MissionSpec } from "@rc/content";
import { ContentError, compileContent, rawBaseContent } from "../../packages/content/src/index";
import { createSim, loadSim, quoteDeal, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import type { Command, SimView, VisitorOffer, VisitorsAnswer } from "../../packages/sim-core/src/index";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, TOWN, content as shipped, foundTown, goodIndex, monthStart, strictMission, tierIndex, townOf, townSlot, valley } from "./town";
import type { Town } from "./town";

const SOKU = "m02_clay_and_reed";
const BARLEY = goodIndex("barley");
const first = shipped.missions[0] as MissionSpec;
const walker = (id: string): number => shipped.walkers.kinds.findIndex((kind) => kind.id === id);
const [DROVER, CARTER] = [walker("drover"), walker("soku_carter")];
const [SPROUT, THRESH] = [MONTHS.indexOf("sprout"), MONTHS.indexOf("thresh")];
const FEW = 10;
/** The shipped data, but a small town is enough for the second caller too. */
const content: ContentDb = { ...shipped, missions: [{ ...first, laterVisitors: first.laterVisitors.map((terms) => ({ ...terms, residents: FEW })) }] };
type Row = Record<string, unknown>;
/** The small town under the name of the first mission, with its caravan, won as soon as people live there. */
const mission = (more: Row = {}): MissionDef => ({
  ...strictMission(1500, "fair", tierIndex("mud_hut")), id: first.id, goals: [{ kind: "population", atLeast: FEW }],
  visitors: { ...first.visitors, residents: FEW }, ...more,
}) as unknown as MissionDef;

const ADMIT: Command = { kind: "admitVisitors", from: SOKU };
const STAY: Command = { kind: "continueMission", choice: "stayAndGovern" };
const LEAVE: Command = { kind: "continueMission", choice: "moveOn" };
const day = (view: SimView): number => Math.trunc(view.tick / TICKS_PER_DAY);
const nextDay = (town: Town, days = 1): void => town.run((day(town.view) + days) * TICKS_PER_DAY + 1);
function until(town: Town, holds: () => boolean, years = 2): void {
  const end = town.view.tick + years * TICKS_PER_YEAR;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error(`test: not reached in ${String(years)} years`);
    nextDay(town);
  }
}
type Doc = ReturnType<Town["sim"]["serialize"]>;
const reopened = (town: Town, change: (doc: Doc) => void = () => undefined): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(content, doc), content);
};
const founded = (more: Row = {}): Town => reopened(foundTown(mission(more)));
function won(answer: Command | null = STAY, more: Row = {}): Town {
  const town = founded(more);
  until(town, () => town.view.mission.status === "won");
  if (answer !== null) expect(town.order(answer)).toEqual([]);
  return town;
}
const visit = (town: Town): VisitorsAnswer | null => town.view.mission.visitors();
const offer = (town: Town): VisitorOffer => visit(town)?.offer as VisitorOffer;
const standing = (town: Town): void => until(town, () => visit(town)?.stage === "standing");
const gone = (town: Town): void => until(town, () => visit(town) === null);
/** Every arrival with its month and the walker kind that came, from now on. */
function arrivals(town: Town, years: number): (readonly [month: number, kind: number])[] {
  const heard: (readonly [number, number])[] = [];
  const end = day(town.view) + years * MONTHS.length * (TICKS_PER_MONTH / TICKS_PER_DAY);
  let seen = town.eventsOf("visitorsArrived").length;
  while (day(town.view) < end) {
    nextDay(town);
    const now = town.eventsOf("visitorsArrived").length;
    if (now > seen) heard.push([town.view.date().monthIndex, town.view.mission.caller()]);
    seen = now;
  }
  return heard;
}

describe("who is admitted", () => {
  it("nobody before the victory is answered, then the one the mission names, once", () => {
    const town = founded();
    expect([town.view.mission.canAdmit(SOKU), ...town.order(ADMIT)]).toEqual(["reject.mission.notWon", "reject.mission.notWon"]);
    until(town, () => town.view.mission.status === "won");
    expect(town.order(ADMIT)).toEqual(["reject.mission.notWon"]);
    expect(town.order(STAY)).toEqual([]);
    expect(town.order({ kind: "admitVisitors", from: "m09_nowhere" })).toEqual(["reject.visitors.admitted"]);
    expect([town.view.mission.canAdmit(SOKU), town.order(ADMIT)]).toEqual([null, []]);
    expect(town.eventsOf("visitorsAdmitted")).toMatchObject([{ kind: "visitorsAdmitted", from: SOKU, walkerKind: CARTER, month: SPROUT }]);
    expect([town.view.mission.canAdmit(SOKU), ...town.order(ADMIT)]).toEqual(["reject.visitors.admitted", "reject.visitors.admitted"]);
  });

  it("a town whose steward had moved on is governed again from then on; without the command it stays as it was", () => {
    const [town, left] = [won(LEAVE), won(LEAVE)];
    expect([town.view.mission.status, town.view.mission.canAdmit(SOKU)]).toEqual(["movedOn", null]);
    expect(town.order(ADMIT)).toEqual([]);
    expect(town.view.mission.status).toBe("governing");
    standing(town);
    expect(town.view.mission.caller()).toBe(CARTER);
    nextDay(left, 260);
    expect([left.view.mission.status, left.eventsOf("visitorsArrived")]).toEqual(["movedOn", []]);
  });

  it("nobody in a mission that names no later caravan", () => {
    const town = townOf(createSim(content, valley(20, 6, 14), mission({ id: "another" }), 11), content);
    expect(town.view.mission.canAdmit(SOKU)).not.toBeNull();
  });
});

describe("when they come", () => {
  it("the first visit falls due the next morning; then Sprout is theirs and Thresh stays with the drover", () => {
    const town = won();
    town.run((Math.floor(town.view.tick / TICKS_PER_YEAR) + 1) * TICKS_PER_YEAR + 1);
    expect(town.view.mission.callers()).toEqual([{ walkerKind: DROVER, months: [THRESH, SPROUT], buys: [expect.any(Number)] }]);
    expect(town.order(ADMIT)).toEqual([]);
    expect(town.view.mission.callers()).toEqual([{ walkerKind: DROVER, months: [THRESH], buys: [expect.any(Number)] }, { walkerKind: CARTER, months: [SPROUT], buys: [expect.any(Number)] }]);
    nextDay(town);
    expect(visit(town)).toMatchObject({ stage: "coming" });
    expect(town.view.mission.caller()).toBe(CARTER);
    const heard = arrivals(town, 2);
    expect(heard.map(([, kind]) => kind)).toEqual([CARTER, CARTER, DROVER, CARTER, DROVER].slice(0, heard.length));
    expect(heard.slice(1).map(([month]) => month)).toEqual([SPROUT, THRESH, SPROUT, THRESH].slice(0, heard.length - 1));
    expect(heard.length).toBeGreaterThanOrEqual(5);
  });

  it("one caravan at a time: whoever finds another here waits outside, and neither visit is lost", () => {
    // They are admitted while the drover stands by the granary.
    const town = won(STAY, { visitors: { ...first.visitors, residents: FEW, fromYear: 1 } });
    standing(town);
    expect(town.view.mission.caller()).toBe(DROVER);
    const { lastDay } = visit(town) as VisitorsAnswer;
    expect(town.order(ADMIT)).toEqual([]);
    nextDay(town);
    expect([visit(town)?.stage, visit(town)?.lastDay, town.view.mission.caller()]).toEqual(["standing", lastDay, DROVER]);
    gone(town);
    standing(town);
    expect(town.view.mission.caller()).toBe(CARTER);
    // The other way round: they are still here when the drover's month begins.
    const late = won();
    late.run(Math.floor(late.view.tick / TICKS_PER_YEAR) * TICKS_PER_YEAR + TICKS_PER_YEAR + monthStart("thresh") - 10 * TICKS_PER_DAY);
    expect(late.order(ADMIT)).toEqual([]);
    expect(arrivals(late, 1).map(([, kind]) => kind).slice(0, 2)).toEqual([CARTER, DROVER]);
  });

  it("nobody is fetched to a town that cannot receive them, and the drover's month is not touched by it", () => {
    const town = won(STAY);
    town.run((Math.floor(town.view.tick / TICKS_PER_YEAR) + 1) * TICKS_PER_YEAR + 1);
    expect(town.order(ADMIT)).toEqual([]);
    const [x, y] = TOWN.granary;
    expect(town.order({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y })).toEqual([]);
    nextDay(town, 30);
    expect([visit(town), town.eventsOf("visitorsArrived").length]).toEqual([null, town.eventsOf("visitorsLeft").length]);
    expect(town.order({ kind: "placeBuilding", building: "granary", x, y })).toEqual([]);
    expect(arrivals(town, 1)).toEqual([[SPROUT, CARTER], [THRESH, DROVER]]);
  });
});

describe("the trade", () => {
  const FULL = 200;
  /** Barley in the granary: more than the town needs. */
  const stocked = (town: Town): Town => reopened(town, (doc) => {
    const cells = doc.stores.stock;
    const slot = townSlot(town, TOWN.granary);
    const rows = Array.from(cells.slots, (at, i) => [at, cells.columns[i] as number, cells.values[i] as number]).filter(([at]) => at !== slot);
    rows.push([slot, BARLEY, FULL]);
    rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
    cells.slots = Int32Array.from(rows, (row) => row[0] as number);
    cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
    cells.values = Uint16Array.from(rows, (row) => row[2] as number);
  });
  function visited(): Town {
    const town = won();
    expect(town.order(ADMIT)).toEqual([]);
    until(town, () => visit(town)?.stage === "standing" && town.view.mission.caller() === CARTER);
    return stocked(town);
  }

  it("they pay 4 for barley out of a purse that stays 150, and leave no donkey", () => {
    const town = visited();
    expect(offer(town)).toMatchObject({ theirs: 150, sells: [{ good: BARLEY, price: 4 }], buys: [{ ware: "treat", price: 10, residents: 20, mood: 10, days: 48 }] });
    expect(offer(town).buys).toHaveLength(1);
    const most = quoteDeal(offer(town), [FULL], [0]).sells[0]?.most ?? 0;
    expect(most).toBe(37);
    const funds = town.view.city().funds;
    expect(town.order({ kind: "tradeWithVisitors", sell: [{ good: "barley", units: most }], buy: [] })).toEqual([]);
    expect([town.view.city().funds - funds, offer(town).theirs]).toEqual([148, 2]);
    gone(town);
    expect(town.eventsOf("visitorsLeft").at(-1)).toMatchObject({ reason: "time", next: 150 });
  });

  it("pots lift the mood as the dates do and enter no store", () => {
    const town = visited();
    const [ours, stored] = [town.view.mission.treat(), town.view.buildings.stock(townSlot(town, TOWN.granary), goodIndex("pottery"))];
    expect(ours).toBeNull();
    expect(town.order({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "treat", units: 1 }] })).toEqual([]);
    expect(town.view.mission.treat()).toMatchObject({ mood: 10, daysLeft: 48 });
    expect(town.view.buildings.stock(townSlot(town, TOWN.granary), goodIndex("pottery"))).toBe(stored);
    expect(town.order({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "pack_animal", units: 1 }] })).toEqual(["reject.visitors.notTraded"]);
  });
});

describe("saves, replays and towns of before", () => {
  it("a save at any moment goes on as the town does, with both callers and who waits", () => {
    const live = won();
    live.run(Math.floor(live.view.tick / TICKS_PER_YEAR) * TICKS_PER_YEAR + TICKS_PER_YEAR + monthStart("thresh") - 10 * TICKS_PER_DAY);
    live.sim.enqueue(ADMIT); // waiting in the queue of the first save
    let waited = 0;
    for (let step = 0; step < 30; step++) {
      waited += live.sim.serialize().systems.visitors.waiting.length > 0 ? 1 : 0;
      const copy = reopened(live);
      expect(copy.sim.hash()).toBe(live.sim.hash());
      for (const town of [live, copy]) town.run(town.view.tick + 5 * TICKS_PER_DAY + 7);
      expect(copy.sim.hash()).toBe(live.sim.hash());
      expect(copy.view.mission.callers()).toEqual(live.view.mission.callers());
    }
    expect(waited).toBeGreaterThan(0);
    expect(live.view.mission.callers()).toHaveLength(2);
  });

  it("refuses a section whose turn or whose queue names nobody", () => {
    const town = won();
    expect(town.order(ADMIT)).toEqual([]);
    expect(() => reopened(town, (doc) => { doc.systems.visitors.numbers.turn = 2; })).toThrow();
    expect(() => reopened(town, (doc) => { doc.systems.visitors.waiting = Int32Array.of(2); })).toThrow();
  });

  it("the command is in the record: a replay repeats the town without knowing why it was given", () => {
    const town = foundTown(mission());
    const { sim } = town;
    until(town, () => town.view.mission.status === "won");
    sim.enqueue(STAY);
    nextDay(town);
    sim.enqueue(ADMIT);
    nextDay(town, 40);
    expect(town.view.mission.callers()).toHaveLength(2);
    const replay = recordReplay(sim, [{ tick: sim.view.tick, hash: sim.hash() }]);
    expect(JSON.stringify(replay.commands).includes("admitVisitors")).toBe(true);
    expect(runReplay(shipped, valley(20, 6, TOWN.height), mission(), replay)).toMatchObject({ ok: true });
  });

  it("a town nobody is admitted to does not feel that the mission names somebody", () => {
    const without: ContentDb = { ...content, missions: [{ ...(content.missions[0] as MissionSpec), laterVisitors: [] }] };
    const doc = won().sim.serialize();
    const [one, other] = [townOf(loadSim(content, doc), content), townOf(loadSim(without, doc), without)];
    for (const town of [one, other]) town.run(town.view.tick + TICKS_PER_YEAR);
    expect(one.sim.hash()).toBe(other.sim.hash());
  });
});

describe("the data", () => {
  type Raw = { laterVisitors: Row[] };
  const withLater = (more: (terms: Row) => Row[]): (() => unknown) => () => {
    const [raw] = structuredClone(rawBaseContent.missions) as unknown as Raw[];
    (raw as Raw).laterVisitors = more((raw as Raw).laterVisitors[0] as Row);
    return compileContent({ ...rawBaseContent, missions: [raw] });
  };

  it("of mission 1 names the caravan of Soku Bend: Sprout, barley at 4 out of 150 rings, pots by the rule of the dates, no gift", () => {
    expect(first.laterVisitors).toHaveLength(1);
    expect(first.laterVisitors[0]).toMatchObject({
      from: SOKU, months: [SPROUT], waitDays: 24, stayDays: 48, residents: 50, walker: CARTER, purseFirst: 150, purseStep: 0, purseMost: 150, buys: [{ good: BARLEY, price: 4 }],
    });
    const [dates] = first.visitors?.wares ?? [];
    expect(first.laterVisitors[0]?.wares).toEqual([{ ...dates, good: goodIndex("pottery") }]);
  });

  it("is refused where a mission is named twice, a leader calls already, a month is left to nobody, or visits run into each other", () => {
    expect(withLater((terms) => [terms])).not.toThrow();
    const wrong: Record<string, (terms: Row) => Row[]> = {
      "twice": (terms) => [terms, terms], "the drover": (terms) => [{ ...terms, walker: "drover" }], "all months": (terms) => [{ ...terms, months: ["sprout", "thresh"] }],
      "too close": (terms) => [{ ...terms, months: ["ear"] }], "a first visit": (terms) => [{ ...terms, first: { year: 1, month: "sprout" } }], "no mission": (terms) => [Object.fromEntries(Object.entries(terms).filter(([key]) => key !== "from"))],
    };
    for (const [name, change] of Object.entries(wrong)) expect(withLater(change), name).toThrow(ContentError);
  });
});
