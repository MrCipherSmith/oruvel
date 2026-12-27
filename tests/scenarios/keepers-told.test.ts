// What the player is told of the Keepers (decision D_keepers_page; docs/planning/keepers.md, 5): which of it is a card and
// which goes quietly into the bell, the page beside the core's own answer, and when the guide speaks of a shrine at all.
// The town is that of keeper-town.ts, its years are written into the save.
import { describe, expect, it } from "vitest";
import { shrineStep } from "../../apps/game/src/guide/shrineStep";
import { createKeeperCards } from "../../apps/game/src/herald/keeperCards";
import type { HeraldMessage } from "../../apps/game/src/herald/herald";
import { createKeepersReader } from "../../apps/game/src/loop/townKeepers";
import { feastState, handsWarning, keepersHere } from "../../apps/game/src/refbook/keeperFacts";
import { loadTownSheet, textCatalogues } from "../../packages/content/src/index";
import { keeperTexts } from "../../packages/content/src/keepersSet";
import type { SimView, TreasuryAnswer } from "../../packages/sim-core/src/index";
import { placeBuilding, placeRoad, slotAt } from "./dsl";
import { KESTI, SHRINE, UMMELU, changed, keepers, kept, keptTown, months, setNumber, setStock } from "./keeper-town";
import { content2, fillGranary } from "./purse-town";
import { MONTHS, TICKS_PER_MONTH, goodIndex, monthStart } from "./town";
import type { Town } from "./town";

const least = kept.keepers?.offering.least ?? 0;
const words = (["ru", "en"] as const).map((language): Readonly<Record<string, string>> => ({ ...textCatalogues[language], ...keeperTexts[language] }));
const hasWords = (key: string): void => { for (const catalogue of words) expect(catalogue[key], key).toBeTruthy(); };

/** What Ummelu finds on her day: visits, offering and feast, her cords, and how often she has asked before. */
interface Year { readonly tended?: boolean; readonly offered?: boolean; readonly feasted?: boolean; readonly bond?: number; readonly asked?: number }
const withYear = (town: Town, { tended = false, offered = false, feasted = false, bond = 2, asked = 0 }: Year): Town => changed(town, (doc) => {
  const saved = doc.systems.keepers;
  setNumber(saved, "served", tended ? 100_000 : 0, UMMELU);
  setNumber(saved, "all", 100_000, UMMELU);
  setNumber(saved, "bond", bond, UMMELU);
  setNumber(saved, "feasted", feasted ? 1 : 0, UMMELU);
  setNumber(saved, "asked", asked, UMMELU);
  setStock(doc, slotAt(town.view, ...SHRINE.ummelu), goodIndex("baskets"), offered ? least : 0);
});
const both = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
months(both, MONTHS.length - 2);
both.run(monthStart("mudfoot", 1) - TICKS_PER_MONTH);
/** The last tick before Ummelu's notice, and the last before her day. */
const noticeEve = both.fork();
both.run(monthStart("mudfoot", 1));
const dayEve = both;

const cardsOf = (town: Town) => {
  const cards = createKeeperCards(town.view, kept);
  if (cards === null) throw new Error("a town with Keepers has no cards");
  return cards;
};
/** The one message of the tick in which something happens to Ummelu. */
function told(eve: Town, year: Year, kind: "reckoningNotice" | "reckoningHeld"): HeraldMessage {
  const town = withYear(eve, year);
  town.run(town.view.tick + 1);
  const messages = town.eventsOf(kind).flatMap((event) => cardsOf(town).events(event));
  expect(messages).toHaveLength(1);
  const [message] = messages as [HeraldMessage];
  for (const key of [message.textKey, message.adviceKey, message.noteKey]) if (key !== undefined) hasWords(key);
  return message;
}

describe("the day of a Keeper", () => {
  const GOOD = { tended: true, offered: true };
  const HALF = { tended: true };
  it.each([
    ["a first day is news, whatever it brings", { ...HALF, bond: 2 }, "held", false, undefined],
    ["the third cord brings a gift", { ...GOOD, bond: 2, asked: 3 }, "tied", false, "began"],
    ["a fourth cord is no card", { ...GOOD, bond: 3, asked: 3 }, "tied", true, undefined],
    ["nor is a year that holds", { ...HALF, bond: 4, asked: 3 }, "held", true, undefined],
    ["nor a good year at five cords", { ...GOOD, bond: 5, asked: 3 }, "tied", true, undefined],
    ["the gift goes with the third cord", { bond: 3, asked: 3 }, "loosened", false, "ended"],
    ["a cord without a gift goes quietly", { bond: 2, asked: 3 }, "loosened", true, undefined],
    ["the last cord ends in silence", { bond: 1, asked: 3 }, "silenced", false, undefined],
    ["silence that lasts is told quietly", { ...HALF, bond: 0, asked: 3 }, "silent", true, undefined],
    ["and its end is a card", { ...GOOD, bond: 0, asked: 3 }, "speaks", false, undefined],
  ] as const)("%s", (_name, year, said, quiet, gift) => {
    const message = told(dayEve, year, "reckoningHeld");
    expect([message.topic, message.textKey, message.quiet === true]).toEqual(["keeper.day.ummelu", `herald.keeper.ummelu.${said}`, quiet]);
    expect(message.noteKey).toBe(gift === undefined ? undefined : `herald.keeper.gift.${gift}`);
  });

  it("is never said to have had an offering that was not there", () => {
    expect(told(dayEve, { tended: true, asked: 1 }, "reckoningHeld").adviceKey).toBe("herald.keeper.why.tended");
    expect(told(dayEve, { offered: true, asked: 1 }, "reckoningHeld").adviceKey).toBe("herald.keeper.why.offered");
    // A feast and visits tie a cord as well, and the words of a tied cord name baskets and lentils: these are others.
    for (const [bond, said] of [[2, "tied"], [0, "speaks"]] as const) {
      expect(told(dayEve, { tended: true, feasted: true, bond, asked: 1 }, "reckoningHeld")).toMatchObject({ textKey: `herald.keeper.ummelu.${said}.feast`, adviceKey: "herald.keeper.why.tended.feast" });
      expect(told(dayEve, { offered: true, feasted: true, bond, asked: 1 }, "reckoningHeld").textKey).toBe(`herald.keeper.ummelu.${said}`);
      for (const { id } of kept.keepers?.keepers ?? []) hasWords(`herald.keeper.${id}.${said}.feast`);
    }
  });
});

describe("the notice a month before", () => {
  it("is a card only when a cord would come loose, and then stays open until that is mended", () => {
    expect(told(noticeEve, {}, "reckoningNotice")).toMatchObject({ topic: "keeper.loose.ummelu", severity: "notice" });
    expect(told(noticeEve, {}, "reckoningNotice").quiet).toBeUndefined();
    expect(told(noticeEve, { tended: true, offered: true }, "reckoningNotice")).toMatchObject({ topic: "keeper.notice.ummelu", quiet: true, adviceKey: "herald.keeper.notice.both" });

    const loose = withYear(noticeEve, {});
    loose.run(loose.view.tick + 1);
    const cards = cardsOf(loose);
    for (const event of loose.eventsOf("reckoningNotice")) cards.events(event);
    expect(cards.standing().map(({ topic }) => topic)).toContain("keeper.loose.ummelu");
    // Told once: the look of the next day has nothing new to say of it.
    expect(cards.look().map(({ topic }) => topic)).not.toContain("keeper.loose.ummelu");
    expect(cardsOf(withYear(loose, { tended: true })).standing().map(({ topic }) => topic)).not.toContain("keeper.loose.ummelu");
  });
});

describe("the procession", () => {
  it("is a card with its place when it sets out, a quiet line when it has come, and a card when its road was cut", () => {
    const cards = cardsOf(dayEve);
    const [setsOut] = cards.events({ kind: "feastSetOut", tick: 0, keeper: UMMELU, id: -1 });
    const [reached] = cards.events({ kind: "feastHeld", tick: 0, keeper: KESTI, reached: true, tile: 5 });
    const [cut] = cards.events({ kind: "feastHeld", tick: 0, keeper: KESTI, reached: false, tile: -1 });
    expect(setsOut).toMatchObject({ topic: "keeper.feast.ummelu", textKey: "herald.keeper.ummelu.feast.out" });
    expect(reached).toMatchObject({ quiet: true, textKey: "herald.keeper.feast.held", place: { x: 5, y: 0 } });
    expect(cut).toMatchObject({ textKey: "herald.keeper.feast.cut", adviceKey: "herald.keeper.feast.counts" });
    expect([setsOut?.quiet, cut?.quiet, cut?.place]).toEqual([undefined, undefined, undefined]);
    for (const { id } of kept.keepers?.keepers ?? []) hasWords(`herald.keeper.${id}.feast.out`);
    for (const message of [reached, cut]) for (const key of [message?.textKey, message?.adviceKey]) if (key !== undefined) hasWords(key);
  });
});

describe("the page", () => {
  const pageOf = (town: Town) => createKeepersReader(town.view, kept, null, () => null)();
  it.each([
    [{ bond: 2 }, "loosen", "loosen"], [{ bond: 1 }, "loosen", "silences"], [{ bond: 0 }, "hold", "silent.none"],
    [{ tended: true, bond: 2 }, "hold", "hold"], [{ tended: true, bond: 0 }, "hold", "silent.single"],
    [{ tended: true, offered: true, bond: 0 }, "tie", "speaks"], [{ tended: true, offered: true, bond: 2 }, "tie", "tie"], [{ tended: true, offered: true, bond: 5 }, "hold", "full"],
    [{ tended: true, feasted: true, bond: 2 }, "tie", "tie"], [{ feasted: true, bond: 1 }, "hold", "hold"], [{ tended: true, offered: true, feasted: true, bond: 2 }, "tie", "tie.all"],
    [{ tended: true, offered: true, feasted: true, bond: 0 }, "tie", "speaks.all"], [{ tended: true, offered: true, feasted: true, bond: 5 }, "hold", "full.all"],
  ] as const)("says beforehand what the day will do: %o", (year, kind, said) => {
    const town = withYear(dayEve, year);
    const row = pageOf(town)?.keepers[UMMELU];
    const core = keepers(town)[UMMELU];
    expect(row?.outcome).toMatchObject({ kind, line: { key: `council.keepers.outcome.${said}` } });
    expect(row).toMatchObject({ bond: core?.bond, daysLeft: core?.next?.daysLeft, tended: { yes: core?.next?.tended }, offered: { yes: core?.next?.offered, held: core?.offering.held, amount: core?.offering.amount } });
    expect(row?.silent === null).toBe(year.bond > 0);
    const lines = [row?.day, row?.outcome?.line, row?.last, row?.silent, row?.warning, row?.tended?.hold, row?.tended?.when, row?.offered?.state, row?.feasted?.state, ...(row?.boons.flatMap((boon) => boon.lines) ?? [])];
    for (const line of lines) if (line != null) hasWords(line.key);
    // What it foretells is what comes.
    town.run(town.view.tick + 1);
    expect((keepers(town)[UMMELU]?.bond ?? 0) - year.bond).toBe({ tie: 1, hold: 0, loosen: -1 }[kind]);
  });

  it("asks nothing of a town without a shrine, and is not there without Keepers", () => {
    const row = pageOf(keptTown([UMMELU], []))?.keepers[0];
    expect(row).toMatchObject({ daysLeft: null, tended: null, offered: null, outcome: null, day: { key: "council.keepers.day.none" } });
    expect(createKeepersReader(dayEve.view, content2, null, () => null)()).toBeNull();
    expect(createKeeperCards(dayEve.view, content2)).toBeNull();
  });

  it("warns of the fields only where they go before the shrines", () => {
    // The shrines of this town have hands before all others.
    for (const here of keepersHere(dayEve.view, kept)) expect(handsWarning(dayEve.view, kept, here)).toBeNull();
  });

  it("offers a feast only when the core would take the order, and leads nobody without rings to one", () => {
    const feastOf = (town: Town) => pageOf(town)?.keepers[UMMELU]?.feasted;
    const price = keepers(dayEve)[UMMELU]?.feast;
    const linked = changed(dayEve, (doc) => { doc.city.funds = 1000; });
    fillGranary(linked);
    expect(linked.order(placeRoad("road_dirt", [33, 7], [34, 7], [34, 9], [39, 9]))).toEqual([]);
    for (const [funds, can] of [[price?.rings ?? 0, true], [(price?.rings ?? 0) - 1, false], [-20, false]] as const) {
      const town = changed(linked, (doc) => { doc.city.funds = funds; });
      expect(town.view.mission.canHoldFeast("ummelu") === null).toBe(can);
      expect(feastOf(town)).toMatchObject({ can, rings: price?.rings, food: price?.food });
      if (!can) expect(feastOf(town)).toMatchObject({ can: false, warn: true, state: { key: "council.keepers.feast.funds" } });
    }
  });

  it("has words for a feast in each of its stages", () => {
    const row = keepers(dayEve)[UMMELU];
    const here = keepersHere(dayEve.view, kept)[UMMELU];
    if (row === undefined || here === undefined) throw new Error("no Ummelu");
    const { prepDays } = kept.keepers?.feast ?? { prepDays: 0 };
    const today = (row.next?.day ?? 0) - (row.next?.daysLeft ?? 0);
    const said = (feast: Partial<typeof row.feast>): string | undefined => {
      const line = feastState(dayEve.view, kept, { ...here, answer: { ...row, feast: { ...row.feast, refused: null, ...feast } } })?.line;
      if (line !== undefined) hasWords(line.key);
      return line?.key.replace("council.keepers.feast.", "");
    };
    expect([5, 0, -1].map((left) => said({ lastDay: today + left }))).toEqual(["left", "today", "late"]);
    expect([3, 0].map((left) => said({ stage: "preparing", day: today + left, lastDay: today + left - prepDays }))).toEqual(["preparing", "preparing.soon"]);
    expect(said({ stage: "preparing", day: today + 3, lastDay: today + 2 - prepDays })).toBe("preparing.late");
    expect((["walking", "standing"] as const).map((stage) => said({ stage, walker: 1 }))).toEqual(["walking", "standing"]);
    expect(said({ stage: "homeward", held: true })).toBe("held");
    for (const [refused, tail] of [["reject.feast.running", "running"], ["reject.funds.short", "funds"], ["reject.feast.food", "food"], ["reject.feast.noShrine", "noShrine"], ["reject.feast.noPlace", "noPlace.water"], ["reject.feast.noRoute", "noRoute.water"]] as const) expect(said({ refused })).toBe(tail);
    for (const why of ["noPlace", "noRoute"]) hasWords(`council.keepers.feast.${why}.building`);
  });
});

describe("the guide's step to a shrine", () => {
  const { stepResidents, stepPrices, stepWages } = loadTownSheet().keepers;
  const town = keptTown([UMMELU, KESTI], []);
  expect(town.order(placeBuilding("basket_weaver", 9, 5))).toEqual([]);
  months(town, 2);
  const shrine = kept.buildings.find(({ id }) => id === "shrine_ummelu");
  const price = (shrine?.cost ?? 0) * stepPrices;
  const over = ((shrine?.workers ?? 0) * (kept.labour.wageSteps[kept.labour.defaultWageStep] ?? 0) * stepWages) / kept.labour.wageWorkers;
  /** The same town with other numbers of people, rings and the month that ended. */
  const seen = (population: number, funds: number, left: number): SimView => {
    const treasury = town.view.treasury() as TreasuryAnswer;
    const lastMonth = { ...treasury.lastMonth, tax: 100, wagesDue: 100 - left };
    return Object.create(town.view, {
      funds: { value: funds }, city: { value: () => ({ ...town.view.city(), population }) }, treasury: { value: () => ({ ...treasury, wageStep: kept.labour.defaultWageStep, lastMonth }) },
    }) as SimView;
  };

  it("comes to a town that can carry one, for the Keeper whose good it makes", () => {
    expect(shrineStep(seen(stepResidents, price, over), kept, null)).toMatchObject({ done: false, keeper: "keeper.ummelu.name", good: "good.baskets.name" });
  });
  it("and not while people, purse or month fall short by one", () => {
    for (const [population, funds, left] of [[stepResidents - 1, price, over], [stepResidents, price - 1, over], [stepResidents, price, over - 1]] as const) expect(shrineStep(seen(population, funds, left), kept, null)).toBeNull();
  });
  it("is done with the first shrine, and absent in a town without Keepers", () => {
    expect(shrineStep(dayEve.view, kept, null)?.done).toBe(true);
    expect(shrineStep(dayEve.view, content2, null)).toBeNull();
  });
});
