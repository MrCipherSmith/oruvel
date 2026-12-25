// The Council's question of the year (decision D_council_question; rule in sim-core
// systems/mission/question.ts): when one is put and when it waits, which one, both answers and
// no answer, each kind met and missed, what a missed one costs (nothing), and that all of it
// survives a save. The towns are those of town.ts; the questions are put early here, since a
// test need not wait for the second year, except where the year is what is tested.
import { describe, expect, it } from "vitest";
import type { MissionDef, MissionSpec } from "@rc/content";
import { QUESTION_KINDS, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, SimView } from "../../packages/sim-core/src/index";
import { ContentError, compileContent, missingTextKeys, rawBaseContent, textCatalogues } from "../../packages/content/src/index";
import { demolishArea, placeBuilding } from "./dsl";
import { DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, TICKS_PER_YEAR, TOWN, content, foundTown, goodIndex, sandboxMission, strictMission, tierIndex, townOf, townSlot, valley } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const first = content.missions[0] as MissionSpec;
const month = (id: string): number => MONTHS.indexOf(id);
const TAKE: Command = { kind: "answerQuestion", take: true };
const DECLINE: Command = { kind: "answerQuestion", take: false };
type Row = Record<string, unknown>;

const growth = (more: Row = {}): Row => ({ kind: "growth", month: month("dust"), rings: 80, residents: 10, when: "always", percent: 100, plus: 10, step: 5, most: 500, ...more });
const stock = (more: Row = {}): Row => ({ kind: "stock", good: BARLEY, month: month("dust"), rings: 120, residents: 10, when: "always", percent: 0, plus: 30, step: 10, most: 200, fedPercent: 0, low: 16, ...more });
const fed = (more: Row = {}): Row => ({ kind: "fed", month: month("ear"), rings: 60, residents: 10, when: "always", percent: 90, low: 0, high: 9999, ...more });
const watered = (more: Row = {}): Row => ({ kind: "watered", month: month("ear"), rings: 50, residents: 10, when: "always", low: 1, ...more });
const calm = (more: Row = {}): Row => ({ kind: "calm", month: month("dust"), rings: 70, residents: 10, when: "always", high: 999, ...more });

/** The small town's mission with these questions, and a goal it does not meet in the tests' time. */
function mission(rows: Row[], terms: Row = {}, more: object = {}): MissionDef {
  return {
    ...strictMission(1500, "fair", tierIndex("mud_hut")), goals: [{ kind: "population", atLeast: 9999 }],
    councilQuestions: { fromYear: 1, askDays: 200, answerDays: 10, rows, ...terms }, ...more,
  } as unknown as MissionDef;
}
const day = (view: SimView): number => Math.trunc(view.tick / TICKS_PER_DAY);
const nextDay = (town: Town, days = 1): void => town.run((day(town.view) + days) * TICKS_PER_DAY + 1);
const line = (view: SimView): number => view.ledger().lines.find((entry) => entry.line === "ledger.questions")?.thisYear ?? Number.NaN;
/** Plays day by day until something holds; a town in which it never does fails the test instead of running for ever. */
function until(town: Town, holds: () => boolean, years = 2): void {
  const end = town.view.tick + years * TICKS_PER_YEAR;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error(`test: not reached in ${String(years)} years`);
    nextDay(town);
  }
}
const asked = (town: Town): void => until(town, () => town.view.mission.question() !== null);
const ended = (town: Town): void => until(town, () => town.view.mission.question() === null);
/** The same town with some of its saved numbers changed. */
const changed = (town: Town, change: (doc: ReturnType<Town["sim"]["serialize"]>) => void): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(content, doc));
};

describe("when a question is put", () => {
  it("not in the first year, and on the first day of the second", () => {
    const town = foundTown(mission([growth()], { fromYear: 2, askDays: 24 }));
    town.run(TICKS_PER_YEAR);
    expect(town.eventsOf("councilQuestionAsked")).toEqual([]);
    expect(town.view.mission.question()).toBeNull();
    town.run(TICKS_PER_YEAR + 1);
    expect(town.eventsOf("councilQuestionAsked")).toMatchObject([{ question: "growth", good: -1, amount: 80, tick: TICKS_PER_YEAR }]);
    expect(town.view.mission.question()).toMatchObject({ taken: false, daysToAnswer: 10, daysLeft: DAYS_PER_MONTH * MONTHS.length, month: month("dust") });
  });

  it("waits while a building burns, and comes on the day after the last fire is out", () => {
    const town = foundTown(mission([growth()]));
    until(town, () => town.view.city().population >= 5);
    const burning = changed(town, (doc) => { (doc.buildings.columns["burnDays"] as Uint8Array)[townSlot(town, TOWN.post)] = 3; });
    const quiet = town.fork();
    until(quiet, () => quiet.view.mission.question() !== null);
    until(burning, () => burning.view.mission.question() !== null);
    const lit = burning.eventsOf("councilQuestionAsked")[0]?.tick ?? 0;
    const outs = [...burning.eventsOf("fireOut"), ...burning.eventsOf("buildingBurnt")].map((event) => event.tick);
    if (outs.length > 0) expect(lit).toBeGreaterThanOrEqual(Math.min(...outs));
    const b = burning.view.buildings;
    for (let i = 0; i < b.slots; i++) expect(b.burnDays[i]).toBe(0);
  });

  it("has no question for a year in which none could be put in the days of asking", () => {
    const town = foundTown(mission([growth({ residents: 30 })], { askDays: 24 }));
    town.run(TICKS_PER_YEAR);
    expect(town.view.city().population).toBeGreaterThanOrEqual(30);
    expect(town.eventsOf("councilQuestionAsked")).toEqual([]);
    nextDay(town);
    expect(town.eventsOf("councilQuestionAsked").length).toBe(1);
  });

  it("one a year, never two at a time, and the ones asked least often come first", () => {
    const town = foundTown(mission([growth({ month: month("stalk") }), calm({ month: month("stalk") })], { fromYear: 1, askDays: 100 }));
    for (let year = 0; year < 4; year++) {
      asked(town);
      expect(town.order(DECLINE)).toEqual([]);
      town.run((year + 1) * TICKS_PER_YEAR);
    }
    const kinds = town.eventsOf("councilQuestionAsked").map((event) => event.question);
    expect(kinds.length).toBe(4);
    expect(new Set(kinds.slice(0, 2)).size).toBe(2);
    expect(new Set(kinds.slice(2)).size).toBe(2);
    expect(town.view.mission.questions).toEqual({ any: true, fromYear: 1, met: 0, missed: 0, declined: 4 });
  });

  it("only one that fits: not met already, within reach, and in its time", () => {
    const never = [
      watered(), // every house has water
      stock({ low: 17 }), // the town has one plot of 16 tiles
      stock({ plus: 5000, most: 9000 }), // more than its granary holds
      calm({ high: 1 }), // no fire so far
      fed({ low: 9000 }), // no bread for that long
      growth({ when: "governing" }), // the mission is not won
      growth({ month: month("firstwater") }), // over before the last day to answer
      growth({ residents: 500 }),
    ];
    const town = foundTown(mission(never, { answerDays: 24 }));
    town.run(220 * TICKS_PER_DAY);
    expect(town.eventsOf("councilQuestionAsked")).toEqual([]);
  });

  it("a city that is not held to a purse, and a mission without questions, have none and refuse an answer", () => {
    for (const def of [{ ...sandboxMission("fair"), councilQuestions: { fromYear: 1, askDays: 200, answerDays: 10, rows: [growth()] } } as unknown as MissionDef, strictMission(900)]) {
      const town = townOf(createSim(content, valley(20, 6, 14), def, 11));
      expect(town.view.mission.questions.any).toBe(false);
      expect(town.order(TAKE)).toEqual(["reject.question.none"]);
    }
  });
});

describe("the answer", () => {
  it("declining costs nothing: the town goes on exactly like one that was never asked", () => {
    const asks = foundTown(mission([growth()]));
    const plain = foundTown(mission([], {}));
    asked(asks);
    plain.run(asks.view.tick);
    expect(asks.order(DECLINE)).toEqual([]);
    expect(asks.eventsOf("councilQuestionAnswered")).toMatchObject([{ taken: false, late: false }]);
    for (const town of [asks, plain]) town.run(TICKS_PER_YEAR - 5);
    expect(asks.view.city()).toEqual(plain.view.city());
    expect(asks.view.funds).toBe(plain.view.funds);
    expect(asks.order(TAKE)).toEqual(["reject.question.none"]);
  });

  it("no answer by the last day of answering is a no, and that day still counts", () => {
    const town = foundTown(mission([growth()]));
    asked(town);
    nextDay(town, 9);
    expect(town.view.mission.question()).toMatchObject({ taken: false, daysToAnswer: 1 });
    const last = town.fork();
    expect(last.order(TAKE)).toEqual([]);
    expect(last.view.mission.question()).toMatchObject({ taken: true, daysToAnswer: 0 });
    nextDay(town);
    expect(town.view.mission.question()).toBeNull();
    expect(town.eventsOf("councilQuestionAnswered")).toMatchObject([{ taken: false, late: true }]);
    expect(town.view.mission.questions.declined).toBe(1);
  });

  it("a question taken on is not answered a second time", () => {
    const town = foundTown(mission([growth()]));
    asked(town);
    expect(town.order(TAKE)).toEqual([]);
    expect(town.order(DECLINE)).toEqual(["reject.question.none"]);
  });
});

describe("the kinds", () => {
  it("growth: met on the first day on which so many live here, with its rings on their own ledger line", () => {
    const town = foundTown(mission([growth()]));
    asked(town);
    const open = town.view.mission.question();
    expect(open?.target).toBe(Math.ceil((town.view.city().population + 10) / 5) * 5);
    town.order(TAKE);
    until(town, () => town.eventsOf("councilQuestionMet").length > 0);
    const [met] = town.eventsOf("councilQuestionMet");
    expect(met).toMatchObject({ question: "growth", amount: 80, funds: town.view.funds });
    expect(met?.current).toBeGreaterThanOrEqual(open?.target ?? 0);
    expect(line(town.view)).toBe(80);
    expect(town.view.ledger().thisYearTotal).toBe(town.view.funds - town.view.start.startFunds);
    expect([town.view.mission.question(), town.view.mission.questions.met]).toEqual([null, 1]);
  });

  it("growth: missed at the end of its last day, and nothing but the rings stays away", () => {
    const rows = [growth({ plus: 400, month: month("mudfoot") })];
    const town = foundTown(mission(rows));
    asked(town);
    const other = town.fork();
    town.order(TAKE);
    other.order(DECLINE);
    ended(town);
    other.run(town.view.tick);
    expect(town.view.tick).toBe((month("mudfoot") + 1) * DAYS_PER_MONTH * TICKS_PER_DAY + 1);
    expect(town.eventsOf("councilQuestionMissed")).toMatchObject([{ question: "growth", amount: 80, hungry: false }]);
    expect([town.view.funds, town.view.city()]).toEqual([other.view.funds, other.view.city()]);
  });

  it("stock: judged at the end of the last day, not before; an hour with a full store is not enough", () => {
    const town = foundTown(mission([stock()]));
    asked(town);
    town.order(TAKE);
    town.sim.enqueue({ kind: "devFillStorage", x: TOWN.granary[0], y: TOWN.granary[1], good: "barley" });
    town.sim.applyCommands();
    expect(town.view.mission.question()).toMatchObject({ kind: "stock", good: BARLEY, target: 30, holds: true, judgedLast: true });
    nextDay(town, 5);
    expect(town.eventsOf("councilQuestionMet")).toEqual([]);
    // The granary goes, and the grain with it.
    const empty = town.fork();
    empty.order(demolishArea(TOWN.granary[0], TOWN.granary[1], TOWN.granary[0], TOWN.granary[1]));
    for (const each of [town, empty]) ended(each);
    expect(town.eventsOf("councilQuestionMet")).toMatchObject([{ question: "stock", good: BARLEY, target: 30, amount: 120, tick: TICKS_PER_YEAR }]);
    expect(empty.eventsOf("councilQuestionMissed")).toMatchObject([{ question: "stock", current: 0, hungry: false }]);
  });

  it("stock: grain saved out of the people's bowls does not count", () => {
    const town = foundTown(mission([stock({ fedPercent: 50, month: month("ear") })]));
    asked(town);
    town.order(TAKE);
    // The larders are empty, and no stall fills them.
    town.order(demolishArea(TOWN.stall[0], TOWN.stall[1], TOWN.stall[0], TOWN.stall[1]));
    const hungry = changed(town, (doc) => { doc.stores.stock.values.fill(0); });
    hungry.order({ kind: "devFillStorage", x: TOWN.granary[0], y: TOWN.granary[1], good: "barley" });
    expect(hungry.view.mission.question()).toMatchObject({ fedPercent: 0, fedNeeded: 50, holds: false });
    const funds = hungry.view.funds;
    ended(hungry);
    expect(hungry.eventsOf("councilQuestionMissed")).toMatchObject([{ question: "stock", hungry: true }]);
    expect(hungry.view.funds).toBe(funds);
  });

  it("fed: the share is counted of everyone who lives here on the last day, so the target grows with the town", () => {
    const town = foundTown(mission([fed({ percent: 50 })]));
    asked(town);
    town.order(TAKE);
    const before = town.view.mission.question()?.target ?? 0;
    town.run((month("ear") + 1) * DAYS_PER_MONTH * TICKS_PER_DAY - 1);
    const open = town.view.mission.question();
    expect(open?.target).toBe(Math.ceil(town.view.city().population / 2));
    expect(open?.target).toBeGreaterThan(before);
    expect(open?.current).toBe(town.view.city().fedResidents);
    ended(town);
    expect(town.eventsOf("councilQuestionMet").length + town.eventsOf("councilQuestionMissed").length).toBe(1);
  });

  it("watered: asked while houses are dry, met once a well reaches them all", () => {
    const town = foundTown(mission([watered()]));
    until(town, () => town.view.city().population >= 12);
    expect(town.view.mission.question()).toBeNull();
    town.order(demolishArea(12, 4, 12, 4), demolishArea(12, 10, 12, 10));
    asked(town);
    const dry = town.fork();
    for (const each of [town, dry]) expect(each.order(TAKE)).toEqual([]);
    expect(town.order(placeBuilding("well", 12, 4), placeBuilding("well", 12, 10))).toEqual([]);
    for (const each of [town, dry]) until(each, () => each.view.mission.question() === null);
    expect(town.eventsOf("councilQuestionMet")).toMatchObject([{ question: "watered", amount: 50 }]);
    expect(dry.eventsOf("councilQuestionMissed")).toMatchObject([{ question: "watered", current: 0 }]);
  });

  it("calm: counts the days since the answer; a fire ends it at once, no fire until the last day meets it", () => {
    const town = foundTown(mission([calm({ month: month("mudfoot") })], {}, { goals: [{ kind: "population", atLeast: 9999 }] }));
    asked(town);
    town.order(TAKE);
    nextDay(town, 3);
    expect(town.view.mission.question()).toMatchObject({ kind: "calm", current: 3 });
    // Every house as near to a fire as it can be, and nobody on watch.
    const lit = changed(town, (doc) => { (doc.buildings.columns["fireRisk"] as Uint8Array).fill(content.risk.eventAt - 1); });
    lit.order(demolishArea(TOWN.post[0], TOWN.post[1], TOWN.post[0], TOWN.post[1]));
    const funds = lit.view.funds;
    ended(lit);
    const [missed] = lit.eventsOf("councilQuestionMissed");
    const [fire] = lit.eventsOf("fireStarted");
    expect(missed).toMatchObject({ question: "calm", hungry: false });
    expect((missed?.tick ?? 0) - (fire?.tick ?? 0)).toBeLessThanOrEqual(TICKS_PER_DAY);
    expect(lit.view.funds).toBe(funds);
    ended(town);
    expect(town.eventsOf("councilQuestionMet")).toMatchObject([{ question: "calm", amount: 70 }]);
    const [met] = town.eventsOf("councilQuestionMet");
    expect(met?.current).toBe(met?.target);
  });
});

describe("the end of a town and of a mission", () => {
  it("a question open at the victory runs on for a steward who stays to govern, and closes without a word for one who moves on", () => {
    const town = foundTown(mission([growth({ plus: 30 })], {}, { goals: [{ kind: "population", atLeast: 25 }] }));
    asked(town);
    town.order(TAKE);
    until(town, () => town.view.mission.status === "won");
    expect(town.view.mission.question()?.taken).toBe(true);
    const away = town.fork();
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" })).toEqual([]);
    expect(away.order({ kind: "continueMission", choice: "moveOn" })).toEqual([]);
    expect(away.view.mission.question()).toBeNull();
    nextDay(away, 2);
    expect([...away.eventsOf("councilQuestionMissed"), ...away.eventsOf("councilQuestionMet")]).toEqual([]);
    expect(town.view.mission.question()?.taken).toBe(true);
    ended(town);
    expect(town.eventsOf("councilQuestionMet").length).toBe(1);
  });

  it("some questions come only after the victory", () => {
    const town = foundTown(mission([growth({ when: "governing" }), growth({ when: "playing", rings: 7 })], { askDays: 240, answerDays: 3 }, { goals: [{ kind: "population", atLeast: 25 }] }));
    asked(town);
    expect(town.view.mission.question()?.rings).toBe(7);
    until(town, () => town.view.mission.status === "won");
    town.order({ kind: "continueMission", choice: "stayAndGovern" });
    until(town, () => town.eventsOf("councilQuestionAsked").length === 2);
    expect(town.eventsOf("councilQuestionAsked")[1]?.amount).toBe(80);
  });
});

describe("a save", () => {
  it("keeps an open question, asked and taken on, and the choice of the years to come", () => {
    const town = foundTown(mission([growth({ plus: 15 }), calm(), stock()], { askDays: 100 }), 5);
    asked(town);
    const loaded = town.fork();
    expect(loaded.view.mission.question()).toEqual(town.view.mission.question());
    for (const each of [town, loaded]) each.order(TAKE);
    nextDay(town, 4);
    nextDay(loaded, 4);
    const again = loaded.fork();
    expect(again.view.mission.question()).toEqual(town.view.mission.question());
    for (const each of [town, again]) each.run(3 * TICKS_PER_YEAR);
    expect(again.sim.hash()).toBe(town.sim.hash());
    expect(town.eventsOf("councilQuestionAsked").length).toBeGreaterThanOrEqual(3);
  });
});

describe("mission 1", () => {
  const spec = first.councilQuestions;

  it("asks from its second year on, for five different things, and never for bread the people need", () => {
    expect(spec?.fromYear).toBe(first.startYear + 1);
    expect(spec?.rows.map((row) => row.kind).sort()).toEqual([...QUESTION_KINDS].sort());
    for (const row of spec?.rows ?? []) if (row.kind === "stock") expect(row.fedPercent).toBeGreaterThanOrEqual(50);
  });

  it("asks for more grain than the goal, so that a question never gives the goal away for less", () => {
    const goal = first.goals.find((entry) => entry.kind === "stock");
    const row = spec?.rows.find((entry) => entry.kind === "stock");
    expect(row?.plus).toBeGreaterThan(goal?.kind === "stock" ? goal.atLeast : 0);
  });

  it("has its texts in both catalogues", () => {
    const keys = ["question.title", "ledger.questions", "reject.question.none", "herald.question.late", "herald.question.missed.hungry",
      ...QUESTION_KINDS.flatMap((kind) => ["question.body.", "herald.question.met.", "herald.question.missed.", "book.fig.question."].map((head) => head + kind))];
    for (const catalogue of [textCatalogues.ru, textCatalogues.en]) expect(missingTextKeys(catalogue, keys)).toEqual([]);
  });

  it("the compiler refuses a table no town could use", () => {
    const with_ = (change: (questions: { fromYear: number; answerDays: number; rows: Row[] }) => void): (() => unknown) => () => {
      const raw = structuredClone(rawBaseContent) as unknown as { missions: { questions: { fromYear: number; answerDays: number; rows: Row[] } }[] };
      change((raw.missions[0] as { questions: { fromYear: number; answerDays: number; rows: Row[] } }).questions);
      return compileContent(raw as unknown as typeof rawBaseContent);
    };
    expect(with_(() => undefined)).not.toThrow();
    expect(with_((q) => { q.fromYear = 1; })).toThrow(ContentError);
    expect(with_((q) => { q.answerDays = 400; })).toThrow(ContentError);
    expect(with_((q) => { (q.rows[0] as Row)["until"] = "winter"; })).toThrow(ContentError);
    expect(with_((q) => { (q.rows[0] as Row)["dryResidents"] = 3; })).toThrow(ContentError);
    expect(with_((q) => { q.rows = []; })).toThrow(ContentError);
    expect(with_((q) => { const row = q.rows.find((entry) => entry["kind"] === "growth") as Row; (row["target"] as Row)["plus"] = 5000; })).toThrow(ContentError);
  });
});
