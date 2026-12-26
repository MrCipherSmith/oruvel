// What a town gives to the rest of the valley (decision D_valley_share_and_requests): the valley's share of the tax
// (sim-core systems/economy/share.ts), requests and the Kept Word (systems/mission/requests.ts), and that all of it survives a save.
// The town is that of purse-town.ts. No mission of the game has these rules yet, so the terms are written here.
import { describe, expect, it } from "vitest";
import { ContentError, compileContent } from "../../packages/content/src/index";
import type { RequestDef } from "../../packages/content/src/index";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, SimEvent } from "../../packages/sim-core/src/index";
import { rawKeepersContent } from "../../tools/settler/src/keepers";
import { AT, mission2, onLine, purseTown, quiet2, slotOf2, withFunds } from "./purse-town";
import { DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, goodIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const [BARLEY, BASKETS] = [goodIndex("barley"), goodIndex("baskets")];
const TAKE: Command = { kind: "answerRequest", take: true };
const DECLINE: Command = { kind: "answerRequest", take: false };
const send = (units = 0): Command => ({ kind: "sendRequest", units });
const NOTICE = MONTHS.indexOf("dust");
const row = (more: Partial<RequestDef> = {}): RequestDef => ({ from: "naveth", good: BARLEY, units: 100, months: 6, rings: 200, residents: 1, turnYear: 0, turnRouteDays: 0, ...more });
const terms = (rows: readonly RequestDef[], more: object = {}): object => ({ requests: { fromYear: 1, askDays: 24, answerDays: 24, noticeMonth: NOTICE, rows, ...more } });

type Doc = ReturnType<Town["sim"]["serialize"]>;
const changed = (town: Town, change: (doc: Doc) => void): Town => {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(quiet2, doc), quiet2);
};
/** Exactly so much barley in the stores. */
function withBarley(town: Town, units: number): Town {
  return changed(town, ({ stores: { stock } }) => {
    const slot = slotOf2(town, AT.granary);
    const rows = Array.from(stock.slots, (at, i) => [at, stock.columns[i] as number, stock.values[i] as number] as const).filter(([at]) => at !== slot);
    if (units > 0) rows.push([slot, BARLEY, units]);
    rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    stock.slots = Int32Array.from(rows, (r) => r[0]);
    stock.columns = Uint8Array.from(rows, (r) => r[1]);
    stock.values = Uint16Array.from(rows, (r) => r[2]);
  });
}
const setNumber = (doc: Doc, name: string, value: number): void => { doc.systems.valley.numbers[doc.systems.valley.names.indexOf(name)] = value; };
const today = (town: Town): number => Math.trunc(town.view.tick / TICKS_PER_DAY);
/** Plays on to the first day on which something holds, its first tick over. */
function until(town: Town, holds: () => boolean, years = 2): Town {
  const end = town.view.tick + years * TICKS_PER_YEAR;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error(`test: not reached in ${String(years)} years`);
    town.run((today(town) + 1) * TICKS_PER_DAY + 1);
  }
  return town;
}
const request = (town: Town): ReturnType<Town["view"]["mission"]["request"]> => town.view.mission.request();
const word = (town: Town): ReturnType<Town["view"]["mission"]["word"]> => town.view.mission.word();
/** People live here; a request may be put on any day. */
const askedTown = (rows: readonly RequestDef[] = [row()], more: object = {}, extra: object = {}): Town => {
  const town = purseTown({ ...terms(rows, { askDays: 240, ...more }), ...extra });
  return until(town, () => request(town) !== null);
};
const told = <K extends SimEvent["kind"]>(town: Town, kind: K): Extract<SimEvent, { kind: K }>[] => town.eventsOf(kind);

describe("the valley's share", () => {
  /** The town on the last tick of its first year, with this tax so far and these rings. */
  const eve = purseTown({ valleySharePercent: 40 });
  eve.run(TICKS_PER_YEAR);
  const turn = (tax: number, funds: number, more: (doc: Doc) => void = () => undefined): Town => {
    const town = changed(eve, (doc) => {
      doc.city.ledgerThisYear[doc.idTables.ledgerLines.indexOf("ledger.tax")] = tax;
      // Nobody is owed wages and no more tax comes in the last month, so the sums are the ones written here.
      (doc.buildings.columns["residents"] as Uint8Array).fill(0);
      (doc.buildings.columns["arriving"] as Uint8Array).fill(0);
      (doc.buildings.columns["staff"] as Uint8Array).fill(0);
      doc.city.funds = funds;
      more(doc);
    });
    town.run(TICKS_PER_YEAR + 1);
    return town;
  };

  it("takes the share of the year's tax, rounded down, as a line of the year that ended", () => {
    const town = turn(1001, 5000);
    expect(told(town, "valleyShare")).toMatchObject([{ due: 400, paid: 400, years: 1, funds: 4600 }]);
    expect(onLine(town.view, "ledger.share")).toEqual({ thisYear: 0, lastYear: -400 });
    expect(town.view.mission.share()).toEqual({ percent: 40, due: 0, lastYear: 400, years: 1 });
  });

  it("comes from tax alone", () => {
    const town = turn(0, 5000, (doc) => { doc.city.ledgerThisYear[doc.idTables.ledgerLines.indexOf("ledger.orders")] = 5000; });
    expect([told(town, "valleyShare"), town.view.funds]).toEqual([[], 5000]);
  });

  it("never makes a debt, and forgives what the purse could not give", () => {
    for (const [funds, paid] of [[100, 100], [0, 0], [-50, 0]] as const) {
      const town = turn(1000, funds);
      expect(told(town, "valleyShare")).toMatchObject([{ due: 400, paid, years: paid > 0 ? 1 : 0, funds: funds - paid }]);
      expect(town.view.mission.share()?.due).toBe(0);
    }
  });

  it("counts the tax of the last month, and the page shows the sum all year", () => {
    const town = purseTown({ valleySharePercent: 40 });
    until(town, () => onLine(town.view, "ledger.tax").thisYear > 20);
    expect(town.view.mission.share()?.due).toBe(Math.trunc(onLine(town.view, "ledger.tax").thisYear * 0.4));
    const turnOfYear = (Math.trunc(town.view.tick / TICKS_PER_YEAR) + 1) * TICKS_PER_YEAR;
    town.run(turnOfYear + 1);
    const tax = onLine(town.view, "ledger.tax").lastYear;
    const last = told(town, "monthSettled").at(-1);
    expect([last?.tick, (last?.tax ?? 0) > 0]).toEqual([turnOfYear, true]);
    expect(onLine(town.view, "ledger.share").lastYear).toBe(-Math.trunc(tax * 0.4));
  });

  it("a mission without one has no such line on its page, and mission 2 keeps its hash", () => {
    const [plain, none] = [purseTown(), purseTown({ valleySharePercent: 0, requests: null })];
    for (const town of [plain, none]) town.run(TICKS_PER_MONTH);
    expect([plain.view.mission.share(), plain.view.mission.word(), plain.view.mission.request()]).toEqual([null, null, null]);
    expect(none.sim.hash()).toBe(plain.sim.hash());
  });
});

describe("a request", () => {
  const open = askedTown();

  it("is put once a year, and says who asks for what until when", () => {
    const day = today(open);
    expect(told(open, "requestAsked")).toMatchObject([{ from: "naveth", good: BARLEY, units: 100, turn: false, amount: 200, answerBy: day + 23, lastDay: day + 6 * DAYS_PER_MONTH - 1 }]);
    expect(request(open)).toMatchObject({ from: "naveth", taken: false, daysToAnswer: 24, daysLeft: 6 * DAYS_PER_MONTH, sent: 0 });
    const town = open.fork();
    town.order(DECLINE);
    town.run(TICKS_PER_YEAR);
    expect(request(town)).toBeNull();
    until(town, () => request(town) !== null, 1);
    expect(Math.trunc(town.view.tick / TICKS_PER_YEAR)).toBe(1);
  });

  it("met in two parts: one kept promise, the rings once, and 100 units less", () => {
    const town = withBarley(open, 60);
    expect(town.order(TAKE, send())).toEqual([]);
    expect(request(town)).toMatchObject({ taken: true, daysToAnswer: 0, sent: 60, stored: 0, ready: 0 });
    expect(town.order(send())).toEqual(["reject.request.nothingInStore"]);
    const more = withBarley(town, 90);
    const funds = more.view.funds;
    expect(request(more)).toMatchObject({ stored: 90, ready: 40 });
    expect(more.order(send())).toEqual([]);
    expect(told(more, "requestKept")).toMatchObject([{ units: 100, amount: 200, kept: 1, funds: funds + 200 }]);
    expect([more.view.buildings.stock(slotOf2(more, AT.granary), BARLEY), more.view.funds, onLine(more.view, "ledger.requests").thisYear]).toEqual([50, funds + 200, 200]);
    expect([request(more), word(more)]).toEqual([null, { kept: 1, broken: 0, declined: 0, rescueWithheld: false }]);
    expect(more.order(send())).toEqual(["reject.request.none"]);
  });

  it("sends no more than was told to", () => {
    const town = withBarley(open, 60);
    expect(town.order(TAKE, send(25))).toEqual([]);
    expect(request(town)).toMatchObject({ sent: 25, stored: 35 });
  });

  it("not met: one broken promise and nothing else, and nothing goes by itself", () => {
    const [promised, refused] = [withBarley(open, 60), withBarley(open, 60)];
    promised.order(TAKE);
    refused.order(DECLINE);
    const last = (today(open) + 6 * DAYS_PER_MONTH) * TICKS_PER_DAY;
    promised.run(last - 1);
    expect([request(promised)?.daysLeft, word(promised)?.broken]).toEqual([1, 0]);
    promised.run(last + 1);
    refused.run(last + 1);
    expect(told(promised, "requestBroken")).toMatchObject([{ units: 100, sent: 0, broken: 1 }]);
    expect(word(promised)).toEqual({ kept: 0, broken: 1, declined: 0, rescueWithheld: true });
    const { mood, population, funds } = refused.view.city();
    expect(promised.view.city()).toMatchObject({ mood, population, funds });
  });

  it("no answer in time declines it, and late does not move the last day", () => {
    const town = open.fork();
    town.run((today(open) + 23) * TICKS_PER_DAY + 1);
    expect(request(town)).toMatchObject({ daysToAnswer: 1 });
    const late = town.fork();
    late.order(TAKE);
    expect(request(late)).toMatchObject({ taken: true, daysLeft: 6 * DAYS_PER_MONTH - 23 });
    town.run((today(open) + 24) * TICKS_PER_DAY + 1);
    expect(told(town, "requestAnswered")).toMatchObject([{ taken: false, late: true }]);
    expect(word(town)).toEqual({ kept: 0, broken: 0, declined: 1, rescueWithheld: false });
    expect(town.order(TAKE)).toEqual(["reject.request.none"]);
  });

  it("is put to a full granary as well, and not to a town that is too small", () => {
    const town = purseTown(terms([row({ units: 10 })], { askDays: 240 }));
    town.order({ kind: "devFillStorage", x: AT.granary[0], y: AT.granary[1], good: "barley" });
    town.run(1 + TICKS_PER_DAY);
    expect(request(town)).toBeNull();
    until(town, () => request(town) !== null);
    expect(request(town)?.ready).toBe(10);
    const small = purseTown(terms([row({ residents: 9999 })], { askDays: 240 }));
    small.run(TICKS_PER_YEAR);
    expect(told(small, "requestAsked")).toEqual([]);
  });

  it("waits for a fire and for a hungry town", () => {
    const empty = purseTown(terms([row()], { askDays: 240 }));
    until(empty, () => empty.view.city().population > 0);
    const before = changed(empty, (doc) => {
      for (const name of ["stage", "rowPlusOne", "sinceDay", "answerBy", "lastDay", "yearAsked"]) setNumber(doc, name, 0);
    });
    const burning = changed(before, (doc) => { (doc.buildings.columns["burnDays"] as Uint8Array)[slotOf2(before, AT.post)] = 3; });
    const hungry = changed(before, (doc) => { doc.city.townStood = 1; doc.city.famineMonths = 1; });
    for (const town of [before, burning, hungry]) town.run((today(before) + 1) * TICKS_PER_DAY + 1);
    expect([before, burning, hungry].map((town) => request(town) !== null)).toEqual([true, false, false]);
    until(burning, () => request(burning) !== null);
    for (let i = 0; i < burning.view.buildings.slots; i++) expect(burning.view.buildings.burnDays[i]).toBe(0);
  });

  it("those asked least often come first", () => {
    const rows = [row({ from: "naveth" }), row({ from: "soku_bend", good: BASKETS }), row({ from: "tehal" })];
    const town = askedTown(rows);
    for (let year = 0; year < 2; year++) {
      town.order(DECLINE);
      until(town, () => request(town) !== null);
    }
    const { rowNames, rows: saved } = town.sim.serialize().systems.valley;
    expect(saved.map(({ numbers }) => numbers[rowNames.indexOf("asked")])).toEqual([1, 1, 1]);
  });
});

describe("the turn of the mission", () => {
  const rows = [row(), row({ from: "orrin_marsh", units: 100, months: 10, turnYear: 2 })];

  it("is foretold in the month of the notice, put on the first day of the year after, and only once", () => {
    const town = purseTown(terms(rows, { fromYear: 2 }));
    town.run(NOTICE * TICKS_PER_MONTH);
    expect(told(town, "requestForetold")).toEqual([]);
    town.run(NOTICE * TICKS_PER_MONTH + 1);
    expect(told(town, "requestForetold")).toMatchObject([{ from: "orrin_marsh", turn: true }]);
    town.run(TICKS_PER_YEAR + 1);
    expect(request(town)).toMatchObject({ from: "orrin_marsh", turn: true, daysLeft: 10 * DAYS_PER_MONTH });
    town.order(DECLINE);
    town.run(2 * TICKS_PER_YEAR + 1);
    expect(request(town)).toMatchObject({ from: "naveth", turn: false });
    expect(told(town, "requestForetold")).toHaveLength(1);
  });

  it("is never put without its notice", () => {
    const town = purseTown(terms([row({ turnYear: 2, residents: 9999 })], { fromYear: 2 }));
    town.run(2 * TICKS_PER_YEAR + 1);
    expect([told(town, "requestForetold"), told(town, "requestAsked"), request(town)]).toEqual([[], [], null]);
  });
});

describe("the Kept Word", () => {
  it("meets the goal of promises kept, which broken ones do not take back", () => {
    const town = changed(askedTown([row()], {}, { goals: [{ kind: "promises_kept", atLeast: 2 }, { kind: "population", atLeast: 9999 }] }), (doc) => { setNumber(doc, "kept", 1); });
    expect(town.view.goals()[0]).toMatchObject({ kind: "promises_kept", current: 1, target: 2, met: false });
    const full = withBarley(town, 100);
    full.order(TAKE, send());
    full.run(full.view.tick + 1);
    expect(full.view.goals()[0]).toMatchObject({ current: 2, met: true });
    const broken = changed(full, (doc) => { setNumber(doc, "broken", 3); });
    broken.run(broken.view.tick + 1);
    expect(broken.view.goals()[0]).toMatchObject({ met: true });
  });

  it("holds the rescue gift back while more was broken than kept, and not longer", () => {
    const poor = (kept: number, broken: number): Town => changed(withFunds(purseTown({ ...terms([row()]), rescueGift: 700 }), -10), (doc) => { setNumber(doc, "kept", kept); setNumber(doc, "broken", broken); });
    const [held, even] = [poor(0, 1), poor(1, 1)];
    expect([held, even].map((town) => town.view.mission.rescueGiftWaiting)).toEqual([0, 700]);
    for (const town of [held, even]) town.run(town.view.tick + 1);
    expect([held, even].map((town) => told(town, "councilGift").length)).toEqual([0, 1]);
    const again = changed(held, (doc) => { setNumber(doc, "kept", 1); });
    again.run(again.view.tick + 1);
    expect(told(again, "councilGift")).toMatchObject([{ reason: "council.gift.rescue", amount: 700 }]);
  });

  it("a town that is left closes its request without a word", () => {
    const town = askedTown();
    town.order(TAKE);
    const left = changed(town, (doc) => { doc.city.missionStatus = 3; doc.city.wonTickPlusOne = 1; });
    expect(request(left)).toBeNull();
    left.run((today(left) + 1) * TICKS_PER_DAY + 1);
    expect(left.sim.serialize().systems.valley.numbers[8]).toBe(0);
    expect(word(left)).toMatchObject({ kept: 0, broken: 0, declined: 0 });
  });
});

describe("save, load and bad data", () => {
  it("goes on as if nothing had happened, with a request half sent", () => {
    const town = withBarley(askedTown([row(), row({ from: "tehal", good: BASKETS })], {}, { valleySharePercent: 25 }), 60);
    town.order(TAKE, send(10));
    const again = townOf(loadSim(quiet2, town.sim.serialize()), quiet2);
    expect(again.sim.hash()).toBe(town.sim.hash());
    for (const each of [town, again]) each.run(town.view.tick === each.view.tick ? 2 * TICKS_PER_YEAR : town.view.tick);
    expect(again.sim.hash()).toBe(town.sim.hash());
  });

  it("every number of the section counts for the hash", () => {
    const town = askedTown();
    const hashes = new Set([town.sim.hash()]);
    for (const name of ["sharePercent", "sharesPaid", "yearAsked", "kept", "broken", "declined"]) hashes.add(changed(town, (doc) => { setNumber(doc, name, 7); }).sim.hash());
    hashes.add(changed(town, (doc) => { (doc.systems.valley.rows[0] as Doc["systems"]["valley"]["rows"][number]).from = "tehal"; }).sim.hash());
    expect(hashes.size).toBe(8);
  });

  it("a damaged section is refused", () => {
    const town = askedTown();
    const bad: readonly [(doc: Doc) => void, string][] = [
      [(doc) => { setNumber(doc, "sent", 100); }, "load.inconsistent"],
      [(doc) => { setNumber(doc, "stage", 3); }, "load.inconsistent"],
      [(doc) => { setNumber(doc, "rowPlusOne", 0); }, "load.inconsistent"],
      [(doc) => { setNumber(doc, "sharePercent", 101); }, "load.inconsistent"],
      [(doc) => { setNumber(doc, "kept", -1); }, "load.badShape"],
      [(doc) => { doc.systems.valley.names[0] = "tribute"; doc.systems.valley.numbers[0] = 5; }, "load.unknownContentId"],
      [(doc) => { (doc.systems.valley.rows[0] as { good: string }).good = "glass"; }, "load.unknownContentId"],
    ];
    for (const [change, code] of bad) expect(() => changed(town, change)).toThrow(expect.objectContaining({ code }) as Error);
  });

  it("a mission's terms are checked where a town is founded and where the data is compiled", () => {
    expect(() => createSim(quiet2, valley(34, 6, 14), mission2(terms([row({ units: 0 })])), 1)).toThrow("requests");
    expect(() => createSim(quiet2, valley(34, 6, 14), mission2({ valleySharePercent: 101 }), 1)).toThrow();
    const raw = { from: "naveth", good: "baskets", units: 40, months: 5, rings: 100, residents: 200 };
    const block = { fromYear: 3, askDays: 24, answerDays: 24, noticeMonth: "dust", rows: [raw, { ...raw, from: "orrin_marsh", good: "barley", turnYear: 5 }] };
    const compiled = (requests: unknown, treasury: object = {}, goals: readonly object[] = []): ReturnType<typeof compileContent> => {
      const set = rawKeepersContent();
      return compileContent({
        ...set, missions: set.missions.map((given) => {
          const doc = structuredClone(given) as Record<string, unknown>;
          return { ...doc, ...(requests === undefined ? {} : { requests }), treasury: { ...(doc["treasury"] as object), ...treasury }, goals: [...(doc["goals"] as object[]), ...goals] };
        }),
      });
    };
    const goal = [{ kind: "promises_kept", atLeast: 2 }];
    expect(compiled(block, { valleySharePercent: 40 }, goal).missions[0]).toMatchObject({
      valleySharePercent: 40, requests: { fromYear: 3, noticeMonth: NOTICE, rows: [{ from: "naveth", good: BASKETS, units: 40, turnYear: 0 }, { from: "orrin_marsh", good: BARLEY, turnYear: 5 }] },
    });
    expect(compiled(undefined).missions[0]).toMatchObject({ valleySharePercent: 0, requests: null });
    const wrong: readonly [unknown, RegExp][] = [
      [{ ...block, rows: [] }, /rows/], [{ ...block, fromYear: 1 }, /fromYear/], [{ ...block, rows: [{ ...raw, good: "glass" }] }, /good/],
      [{ ...block, rows: [{ ...raw, months: 1 }] }, /last day to answer/], [{ ...block, rows: [{ ...raw, turnYear: 4 }, { ...raw, turnYear: 5 }] }, /one turn/],
      [{ ...block, rows: [{ ...raw, turnYear: 2 }] }, /turnYear/],
    ];
    for (const [requests, message] of wrong) {
      expect(() => compiled(requests)).toThrow(ContentError);
      expect(() => compiled(requests)).toThrow(message);
    }
    expect(() => compiled(undefined, {}, goal)).toThrow(/nobody asks/);
    expect(() => compiled(undefined, { valleySharePercent: 101 })).toThrow(ContentError);
  });
});
