// The day on which a Keeper asks (decision D_keepers; docs/planning/keepers.md, 2.1 to 2.4 and 8; rule in sim-core
// systems/keepers): the three questions, the cords, the offering and who brings it, what the cords bring, the
// silence, the knot Heard. The town is that of keeper-town.ts.
import { describe, expect, it } from "vitest";
import type { ContentDb } from "../../packages/content/src/index";
import type { SimEvent } from "../../packages/sim-core/src/index";
import { rawKeepersContent } from "../../tools/settler/src/keepers";
import { placeBuilding, slotAt } from "./dsl";
import { KESTI, SHRINE, UMMELU, changed, first, keepers, kept, keptTown, months, setNumber, setStock, table } from "./keeper-town";
import type { Doc } from "./keeper-town";
import { AT, content2, fillGranary, slotOf2 } from "./purse-town";
import { DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, goodIndex, monthStart } from "./town";
import type { Town } from "./town";

const def = kept.keepers as NonNullable<ContentDb["keepers"]>;
const { least } = def.offering;
const [BASKETS, LENTILS, REEDS, BARLEY] = [goodIndex("baskets"), goodIndex("lentils"), goodIndex("reeds"), goodIndex("barley")];
/** The months whose first tick is the day of Ummelu and of Kesti. */
const DAY = ["mudfoot", "sickle"] as const;
const shrineSlot = (town: Town, name: keyof typeof SHRINE): number => slotAt(town.view, ...SHRINE[name]);
const held = (town: Town): Extract<SimEvent, { kind: "reckoningHeld" }>[] => town.eventsOf("reckoningHeld");

/** The town at the last tick before a Keeper's day in a year, every other question answered with no. */
function eve(keeper: number, year = 1, more: object = {}, db: ContentDb = kept): Town {
  const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"], more, db);
  months(town, year * MONTHS.length + (keeper === KESTI ? 4 : 0) - 1);
  fillGranary(town);
  town.run(monthStart(DAY[keeper] as string, year));
  return changed(town, (doc) => { for (const row of [UMMELU, KESTI]) answer(doc, row, {}); }, db);
}
interface Answers { readonly tended?: boolean; readonly offered?: boolean; readonly feasted?: boolean }
/** Writes into a save what the Keeper will find: the sums of its months, its feast, and nothing in its boxes. */
function answer(doc: Doc, keeper: number, { tended = false, feasted = false }: Answers): void {
  setNumber(doc.systems.keepers, "served", tended ? 100000 : 0, keeper);
  setNumber(doc.systems.keepers, "all", 100000, keeper);
  setNumber(doc.systems.keepers, "feasted", feasted ? 1 : 0, keeper);
}
/** That town a tick later, with these answers and so many units in the box. */
function theDay(town: Town, keeper: number, answers: Answers, box = answers.offered === true ? least : 0, also: (doc: Doc) => void = () => undefined, db: ContentDb = kept): Town {
  const name = keeper === UMMELU ? "ummelu" : "kesti";
  const next = changed(town, (doc) => { answer(doc, keeper, answers); setStock(doc, shrineSlot(town, name), keeper === UMMELU ? BASKETS : LENTILS, box); also(doc); }, db);
  next.run(next.view.tick + 1);
  return next;
}

describe("the three questions", () => {
  const before = eve(UMMELU);
  const cases = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ tended: (k & 1) !== 0, offered: (k & 2) !== 0, feasted: (k & 4) !== 0 }));

  it.each(cases)("%o", (answers) => {
    const town = theDay(before, UMMELU, answers);
    const yes = Number(answers.tended) + Number(answers.offered) + Number(answers.feasted);
    const after = def.bondStart + (yes >= 2 ? 1 : yes === 1 ? 0 : -1);
    expect(held(town)).toMatchObject([{ keeper: UMMELU, ...answers, before: def.bondStart, after, taken: answers.offered ? least : 0 }]);
    expect(keepers(town)[UMMELU]).toMatchObject({ bond: after, asked: 1, answered: answers, offering: { held: 0, fixed: false } });
    // The other one is not asked on this day, and nobody on the next.
    expect(keepers(town)[KESTI]).toMatchObject({ bond: def.bondStart, asked: 0, answered: null });
    town.run(town.view.tick + TICKS_PER_DAY);
    expect(held(town)).toHaveLength(1);
  });

  it("the view says beforehand what the day will bring", () => {
    for (const answers of cases) {
      const ready = changed(before, (doc) => { answer(doc, UMMELU, answers); setStock(doc, shrineSlot(before, "ummelu"), BASKETS, answers.offered ? least : 0); });
      const told = keepers(ready)[UMMELU]?.next;
      ready.run(ready.view.tick + 1);
      expect(told).toMatchObject({ first: true, daysLeft: 0, ...answers, after: keepers(ready)[UMMELU]?.bond });
    }
  });

  it("cords stay within none and five", () => {
    for (const [bond, answers] of [[0, {}], [5, { tended: true, offered: true }]] as const) {
      const town = theDay(before, UMMELU, answers, undefined, (doc) => { setNumber(doc.systems.keepers, "bond", bond); });
      expect(keepers(town)[UMMELU]?.bond).toBe(bond);
    }
  });

  it("each Keeper asks on its own day of the year and on no other", () => {
    const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
    months(town, 32);
    town.run(town.view.tick + 1);
    const ticks = held(town).map(({ keeper, tick }) => [keeper, tick % TICKS_PER_YEAR]);
    expect(ticks.length).toBeGreaterThanOrEqual(5);
    for (const [keeper, tick] of ticks) expect(tick).toBe(monthStart(DAY[keeper as number] as string));
    const told = town.eventsOf("reckoningNotice");
    expect(told.slice(0, ticks.length).map(({ keeper, tick, day }) => [keeper, tick + def.offering.fixedDaysBefore * TICKS_PER_DAY, day * TICKS_PER_DAY])).toEqual(held(town).map(({ keeper, tick }) => [keeper, tick, tick]));
  });
});

describe("the offering", () => {
  const before = eve(UMMELU);

  it("thirteen of fourteen is a no, and the thirteen remain; fourteen are taken", () => {
    const owes = (doc: Doc): void => { setNumber(doc.systems.keepers, "amount", 14); };
    for (const [box, offered, left] of [[13, false, 13], [14, true, 0], [15, true, 1]] as const) {
      const town = theDay(before, UMMELU, {}, box, owes);
      expect(held(town)).toMatchObject([{ offered, taken: offered ? 14 : 0 }]);
      expect(town.view.buildings.stock(shrineSlot(town, "ummelu"), BASKETS)).toBe(left);
    }
  });

  it("the notice fixes the amount, whoever comes or goes afterwards", () => {
    const perHead: ContentDb = { ...kept, keepers: { ...def, offering: { ...def.offering, perHundred: 100 } } };
    const town = keptTown([UMMELU], ["ummelu"], {}, perHead);
    const people = (): number => town.view.city().population;
    months(town, 6);
    expect(keepers(town)[UMMELU]?.offering).toMatchObject({ amount: people(), fixed: false });
    expect(town.order({ kind: "demolishArea", x0: AT.lots[0], y0: 5, x1: AT.lots[1], y1: 6 })).toEqual([]);
    expect(town.order({ kind: "placeLots", building: "house_lot", x0: AT.lots[0], y0: 5, x1: AT.lots[1], y1: 6 })).toEqual([]);
    months(town, 3);
    town.run(town.view.tick + 1);
    const [notice] = town.eventsOf("reckoningNotice");
    const then = people();
    expect(notice?.amount).toBeGreaterThan(least);
    months(town, 1);
    expect(people()).not.toBe(then);
    expect(keepers(town)[UMMELU]?.offering).toMatchObject({ amount: notice?.amount, fixed: true });
  });

  /** A town with a goods yard, and the shrines' boxes and every shelf empty; so much of a good in one store. */
  const stocked = (good: number, units: number, more: readonly Parameters<Town["order"]>[0][] = [], db: ContentDb = kept): Town => {
    const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"], {}, db);
    expect(town.order(placeBuilding("goods_yard", 4, 4), ...more, first("storage_trade"))).toEqual([]);
    // Both of them were told and asked, or not yet told: no amount is fixed.
    months(town, MONTHS.length + 1);
    const store = good === LENTILS || good === BARLEY ? slotOf2(town, AT.granary) : slotAt(town.view, 4, 4);
    return changed(town, (doc) => { setStock(doc, store, good, units); }, db);
  };
  const boxes = (town: Town): number[] => [town.view.buildings.stock(shrineSlot(town, "ummelu"), BASKETS), town.view.buildings.stock(shrineSlot(town, "kesti"), LENTILS)];

  it("is brought from a yard by its carters, and from a granary, which keeps none, by one of its hands; a quarter more than is owed", () => {
    const goal = Math.ceil((least * def.offering.gatherPercent) / 100);
    for (const [good, want] of [[BASKETS, [goal, 0]], [LENTILS, [0, goal]]] as const) {
      const town = stocked(good, 60);
      town.run(town.view.tick + 10 * TICKS_PER_DAY);
      expect(boxes(town)).toEqual(want);
      expect(keepers(town)[good === BASKETS ? UMMELU : KESTI]?.offering).toMatchObject({ held: goal, wait: "whole" });
    }
  });

  it("comes to a shrine that has no hands, and to none that was told to gather nothing", () => {
    const empty = stocked(LENTILS, 60);
    expect(empty.order({ kind: "switchSector", sector: "worship", on: false })).toEqual([]);
    empty.run(empty.view.tick + 10 * TICKS_PER_DAY);
    expect(keepers(empty)[KESTI]?.manned).toBe(0);
    expect(boxes(empty)[KESTI]).toBeGreaterThanOrEqual(least);
    const off = stocked(LENTILS, 60);
    expect(off.order({ kind: "setOffering", keeper: "kesti", on: false })).toEqual([]);
    off.run(off.view.tick + 10 * TICKS_PER_DAY);
    expect(boxes(off)[KESTI]).toBe(0);
    expect(keepers(off)[KESTI]?.offering).toMatchObject({ on: false, wait: "off" });
    expect(off.fork().sim.hash()).toBe(off.sim.hash());
    expect(off.order({ kind: "setOffering", keeper: "kesti", on: true })).toEqual([]);
    off.run(off.view.tick + 10 * TICKS_PER_DAY);
    expect(boxes(off)[KESTI]).toBeGreaterThanOrEqual(least);
  });

  it("nobody is told to gather for a Keeper who is not here", () => {
    const town = keptTown([UMMELU], ["ummelu"]);
    for (const keeper of ["kesti", "somebody"]) expect(town.order({ kind: "setOffering", keeper, on: false })).toEqual(["reject.keepers.notHere"]);
    expect(town.view.mission.canSetOffering("kesti")).toBe("reject.keepers.notHere");
    expect(town.view.mission.canSetOffering("ummelu")).toBeNull();
  });

  it("a workshop that wants the last of it goes first, and a court with a bare shelf too", () => {
    const reeds: ContentDb = { ...kept, keepers: { ...def, keepers: table.map((keeper, k) => (k === UMMELU ? { ...keeper, offering: REEDS } : keeper)) } };
    const weaver = stocked(REEDS, 6, [placeBuilding("basket_weaver", 9, 5)], reeds);
    weaver.run(weaver.view.tick + 10 * TICKS_PER_DAY);
    expect(weaver.view.buildings.stock(shrineSlot(weaver, "ummelu"), REEDS)).toBe(0);
    expect(weaver.view.buildings.stock(slotAt(weaver.view, 4, 4), REEDS)).toBe(0);
    const pots: ContentDb = { ...kept, housing: { ...kept.housing, tiers: kept.housing.tiers.map((tier, t) => ({ ...tier, goods: content2.housing.tiers[t]?.goods ?? [] })) } };
    const court = stocked(BASKETS, 8, [placeBuilding("trading_court", 9, 5)], pots);
    expect(keepers(court)[UMMELU]?.offering.wait).toBe("others");
    court.run(court.view.tick + 5 * TICKS_PER_DAY);
    expect(boxes(court)[UMMELU]).toBe(0);
  });
});

describe("who is asked", () => {
  it("a town without a shrine is not: in three years no day comes, the cords stay, the knot is not tied", () => {
    const heard = kept.strands?.knots.findIndex(({ id }) => id === "heard") ?? -1;
    const town = keptTown([UMMELU, KESTI], [], { knots: [heard] });
    months(town, 3 * MONTHS.length + 1);
    expect([held(town), town.eventsOf("reckoningNotice")]).toEqual([[], []]);
    for (const keeper of keepers(town)) expect(keeper).toMatchObject({ bond: def.bondStart, asked: 0, next: null });
    expect(town.view.city().moodSilence).toBe(0);
    expect(town.view.mission.strands().flatMap(({ knots }) => knots)).toMatchObject([{ knot: heard, tied: false }]);
  });

  it.each([[def.firstAskAfterDays, 1], [def.firstAskAfterDays - 1, 0]])("a shrine built %i days before the day: %i day held", (days, count) => {
    const town = keptTown([UMMELU], []);
    const day = monthStart(DAY[UMMELU], 1);
    town.run(day - days * TICKS_PER_DAY);
    expect(town.order(placeBuilding("shrine_ummelu", ...SHRINE.ummelu))).toEqual([]);
    town.run(town.view.tick + 1);
    expect(keepers(town)[UMMELU]?.next).toMatchObject({ first: true, day: (day + (count === 1 ? 0 : TICKS_PER_YEAR)) / TICKS_PER_DAY });
    months(town, Math.ceil(days / DAYS_PER_MONTH));
    town.run(day + 1);
    expect(held(town)).toHaveLength(count);
  });

  it("a town whose shrine is gone goes on being asked", () => {
    const town = theDay(eve(UMMELU), UMMELU, { tended: true });
    const [x, y] = SHRINE.ummelu;
    expect(town.order({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y + 1 })).toEqual([]);
    months(town, MONTHS.length);
    town.run(town.view.tick + 1);
    expect(held(town).filter(({ keeper }) => keeper === UMMELU).map(({ tended, offered, after }) => [tended, offered, after])).toEqual([[true, false, 2], [false, false, 1]]);
  });
});

describe("the silence", () => {
  it("comes after two years without a yes, lowers the mood once for all who are silent, and ends with a cord", () => {
    const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
    expect(town.order({ kind: "switchSector", sector: "worship", on: false }, { kind: "setOffering", keeper: "ummelu", on: false }, { kind: "setOffering", keeper: "kesti", on: false })).toEqual([]);
    months(town, 3 * MONTHS.length + 5);
    for (const keeper of [UMMELU, KESTI]) expect(held(town).filter((one) => one.keeper === keeper).map(({ after }) => after)).toEqual([1, 0, 0]);
    expect(town.view.city().moodSilence).toBe(def.silentMood);
    const bonds = (ummelu: number, kesti: number): number => changed(town, ({ systems }) => { setNumber(systems.keepers, "bond", ummelu, 0); setNumber(systems.keepers, "bond", kesti, 1); }).view.city().moodSilence;
    expect([bonds(0, 1), bonds(1, 0), bonds(1, 1)]).toEqual([def.silentMood, def.silentMood, 0]);
  });

  it("is counted in the town's mood", () => {
    const town = eve(UMMELU);
    const mood = (bond: number): number => {
      const other = theDay(town, UMMELU, { tended: true }, 0, ({ systems }) => { setNumber(systems.keepers, "bond", bond); });
      fillGranary(other);
      other.run(other.view.tick + TICKS_PER_MONTH);
      const { mood, moodCut } = other.view.city();
      expect(moodCut).toBe(0);
      return mood;
    };
    expect(mood(0)).toBe(mood(1) + def.silentMood);
  });
});

describe("what the cords bring", () => {
  const boon = (keeper: number, what: string): number => table[keeper]?.boons.find((one) => one.what === what)?.amount ?? 0;

  it("a third cord tied at the end of Ear counts for this year's harvest already", () => {
    const before = eve(KESTI);
    const cut = (answers: Answers): number => {
      const town = theDay(before, KESTI, answers);
      let most = 0;
      while (town.view.tick < before.view.tick + TICKS_PER_MONTH - 1) {
        town.run(town.view.tick + TICKS_PER_DAY - 1);
        most = Math.max(most, town.view.goodsBook().find(({ good }) => good === BARLEY)?.madeNow ?? 0);
      }
      return most;
    };
    const plain = cut({ tended: true });
    expect(plain).toBeGreaterThan(0);
    const percent = boon(KESTI, "harvest");
    expect(cut({ tended: true, offered: true })).toBe(Math.trunc((plain * (100 + percent)) / 100));
  });

  it("the Reading is right more often, then always, and the floods stay the same", () => {
    const flood = { floodWeights: [1, 1, 1, 1, 1], firstFloodStrength: 2 };
    const town = keptTown([UMMELU], [], flood);
    const years = (bond: number): { floods: number[]; right: number } => {
      const other = changed(town, ({ systems }) => { setNumber(systems.keepers, "bond", bond); });
      const floods: number[] = [];
      let right = 0;
      for (let year = 1; year <= 8; year++) {
        other.run(monthStart("ebb", year));
        floods.push(other.view.flood.strength);
        if (other.view.flood.forecast === other.view.flood.strength) right++;
      }
      return { floods, right };
    };
    const [none, all] = [years(2), years(5)];
    expect(all.right).toBe(8);
    expect(none.right).toBeLessThan(8);
    expect(all.floods).toEqual(none.floods);
    const said = [2, 3, 5].map((bond) => changed(town, ({ systems }) => { setNumber(systems.keepers, "bond", bond); }).view.flood.accuracyPercent);
    expect(said).toEqual([kept.flood?.forecastAccuracyPercent, 80, 100]);
  });

  it("a house is sick for half as long", () => {
    const risk = kept.townRisk as NonNullable<ContentDb["townRisk"]>;
    const ill: ContentDb = { ...kept, townRisk: { ...risk, health: { ...risk.health, sickChancePercent: 100, sickBelow: 101, noticeMonths: 0 } } };
    const town = keptTown([KESTI], [], {}, ill);
    months(town, MONTHS.length);
    const days = (bond: number): number[] => {
      const other = changed(town, ({ systems }) => { setNumber(systems.keepers, "bond", bond); }, ill);
      other.run(other.view.tick + 3 * TICKS_PER_MONTH);
      return [...new Set(other.eventsOf("houseSick").map((event) => event.days))];
    };
    expect(days(4)).toEqual([risk.health.sickDays]);
    expect(days(5)).toEqual([risk.health.sickDays - Math.trunc((risk.health.sickDays * boon(KESTI, "sickness")) / 100)]);
  });

  it("a jetty catches more, by what the data says", () => {
    const more = (bond: number): number => {
      const town = keptTown([UMMELU], [], {}, { ...kept, buildings: kept.buildings.map((kind) => (kind.id === "fishing_jetty" ? { ...kind, site: null } : kind)) });
      expect(town.order(placeBuilding("fishing_jetty", 9, 5), { kind: "setSectorOrder", order: ["water_food", ...kept.labour.sectors.map(({ id }) => id).filter((id) => id !== "water_food")] })).toEqual([]);
      months(town, 3);
      const other = changed(town, ({ systems }) => { setNumber(systems.keepers, "bond", bond); });
      let caught = 0;
      for (let m = 0; m < 10; m++) {
        fillGranary(other);
        other.run(other.view.tick + TICKS_PER_MONTH - 1);
        caught += other.view.goodsBook().find(({ good }) => good === goodIndex("fish"))?.madeNow ?? 0;
        other.run(other.view.tick + 1);
      }
      return caught;
    };
    const [plain, blessed] = [more(2), more(3)];
    expect(plain).toBeGreaterThan(40);
    expect(blessed / plain).toBeCloseTo(1 + boon(UMMELU, "output") / 100, 1);
  });
});

describe("the knot Heard, and a goal that asks for a knot", () => {
  const heard = kept.strands?.knots.findIndex(({ id }) => id === "heard") ?? -1;
  const goals = [{ kind: "knot", knot: heard }];

  it("is tied when every Keeper of the town has asked and has two cords", () => {
    const town = eve(UMMELU, 1, { knots: [heard], goals });
    const knot = (one: Town): unknown => one.view.mission.strands().flatMap(({ knots }) => knots)[0];
    expect(knot(town)).toMatchObject({ knot: heard, tied: false });
    expect(town.view.goals()).toMatchObject([{ kind: "knot", knot: heard, current: 0, target: 1, met: false }]);
    const asked = (ummelu: number, kesti: number, bond: number): Town => {
      const other = changed(town, ({ systems }) => { [ummelu, kesti].forEach((count, row) => { setNumber(systems.keepers, "asked", count, row); setNumber(systems.keepers, "bond", bond, row); answerYes(systems.keepers, row); }); });
      other.run(other.view.tick + TICKS_PER_MONTH + 1);
      return other;
    };
    expect(knot(asked(1, 0, 3))).toMatchObject({ tied: false });
    expect(knot(asked(1, 1, 1))).toMatchObject({ tied: false });
    const tied = asked(1, 1, 3);
    expect(knot(tied)).toMatchObject({ tied: true });
    expect(tied.view.goals()).toMatchObject([{ current: 1, met: true }]);
    expect(tied.view.mission.status).toBe("won");
    expect(tied.fork().sim.hash()).toBe(tied.sim.hash());
  });
  /** Two times yes on the day that comes in between. */
  const answerYes = (saved: Doc["systems"]["keepers"], row: number): void => { setNumber(saved, "served", 100000, row); setNumber(saved, "feasted", 1, row); };

  it("a town with five cords has boons, one without Keepers does not know them", () => {
    expect(rawKeepersContent().keepers).toBeDefined();
    const town = changed(keptTown([UMMELU, KESTI], []), ({ systems }) => { setNumber(systems.keepers, "bond", 5); });
    expect(keepers(town)[UMMELU]?.boons.every(({ active }) => active)).toBe(true);
    expect(keepers(town)[KESTI]?.boons.some(({ active }) => active)).toBe(false);
  });
});
