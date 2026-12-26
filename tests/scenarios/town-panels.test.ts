// What the interface of a town that pays its own way is told (D_m2_panels), held to the core:
// the shell works out what each step of a lever will bring, and the core must say the same once
// that step is set. Knots, order, announced families and standing workshops are read in towns
// that the rules themselves brought there.
import { describe, expect, it } from "vitest";
import { createGameLoop } from "../../apps/game/src/loop/gameLoop";
import { createSimBridge } from "../../apps/game/src/loop/simBridge";
import { fakeClock, manualFrames } from "../../apps/game/src/loop/testSupport";
import { createTownBuildings } from "../../apps/game/src/loop/townBuildings";
import { createTownReader } from "../../apps/game/src/loop/townSample";
import { createTownCards } from "../../apps/game/src/herald/townCards";
import { WATCH_TUNABLES } from "../../apps/game/src/herald/tunables";
import { signKinds, signNotes } from "../../apps/game/src/guide/signWords";
import { buildBook } from "../../apps/game/src/refbook/book";
import type { UiSample } from "../../packages/ui/src/index";
import { TOWN_BOOK_TOPICS } from "../../packages/ui/src/refbook";
import en from "../../packages/content/text/en.json";
import ru from "../../packages/content/text/ru.json";
import type { Command } from "../../packages/sim-core/src/index";
import { SPOT, at, chainTown } from "./chain-town";
import { demolishArea, placeBuilding } from "./dsl";
import { AT, content2, playMonths, purseTown, shipped2, slotOf2, withFunds } from "./purse-town";
import { DAYS_PER_MONTH, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR } from "./town";
import type { Town } from "./town";

const texts: Readonly<Record<string, string>> = ru;
const noPicture = (): null => null;
const read = (view: Parameters<typeof createTownReader>[0]["view"]) => createTownReader({ view, content: content2, mission: shipped2, picture: noPicture });

/** Every text key in a value, whatever holds it. */
const keysIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(keysIn);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) => (/^(key|\w+Key)$/.test(name) && typeof inner === "string" ? [inner] : keysIn(inner)));
};
const unwritten = (value: unknown): string[] => [...new Set(keysIn(value))].filter((key) => texts[key] === undefined && texts[`${key}.other`] === undefined);

describe("the levers of the purse", () => {
  const town = purseTown();
  playMonths(town, 13);
  const sample = read(town.view);

  it("says of every step what the core says once it is set", () => {
    const { treasury } = sample() ?? {};
    if (treasury == null) throw new Error("the town has a purse");
    expect(treasury.taxSteps.some((step) => step.rings > 0)).toBe(true);
    treasury.taxSteps.forEach((said, step) => {
      if (step !== town.view.treasury()?.taxStep) expect(town.order({ kind: "setTaxStep", step } as Command)).toEqual([]);
      const now = town.view.treasury();
      expect({ step, rings: now?.ifMonthEnded.tax, mood: town.view.city().mood, rise: now?.riseDelay }).toEqual({ step, rings: said.rings, mood: said.mood, rise: said.riseMonths ?? -1 });
      // And from there it says of all the others what it said before.
      expect(sample()?.treasury?.taxSteps.map((other) => other.mood)).toEqual(treasury.taxSteps.map((other) => other.mood));
    });
    town.order({ kind: "setTaxStep", step: treasury.taxStep } as Command);
    treasury.wageSteps.forEach((said, step) => {
      if (step !== town.view.treasury()?.wageStep) expect(town.order({ kind: "setWageStep", step } as Command)).toEqual([]);
      expect({ step, cost: town.view.treasury()?.ifMonthEnded.wagesDue, mood: town.view.city().mood }).toEqual({ step, cost: said.cost, mood: said.mood });
    });
  });

  it("counts wages the purse cannot pay as unpaid: both tables say the mood the town has once the month is settled (breaker D-4 of mission 2)", () => {
    // The eve of a pay day, with a purse near the limit that can pay the low wages and not the high ones.
    const eve = town.fork();
    eve.run((Math.floor(eve.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH);
    const limit = eve.view.city().debtLimit;
    const costs = sample()?.treasury?.wageSteps.map((step) => step.cost) ?? [];
    const purse = limit - (eve.view.treasury()?.ifMonthEnded.tax ?? 0) + (costs[1] ?? 0) + 1;
    const settled = (from: Town, command: Command): number => {
      const after = from.fork();
      if (after.sim.view.treasury()?.[command.kind === "setTaxStep" ? "taxStep" : "wageStep"] !== (command as { step: number }).step) expect(after.order(command)).toEqual([]);
      after.run(after.view.tick + 1);
      return after.view.city().mood - after.view.city().moodFood;
    };
    for (const [funds, nonePaid] of [[purse, false], [limit - 500, true]] as const) {
      const poor = withFunds(eve, funds);
      const said = read(poor.view)()?.treasury;
      if (said == null) throw new Error("the town has a purse");
      expect(said.wageSteps[said.wageStep]?.mood).toBe(said.taxSteps[said.taxStep]?.mood);
      expect(said.wageSteps.map((step) => step.short)).toEqual(said.wageSteps.map((_, step) => nonePaid || step > 1));
      expect(said.wages + said.unpaid).toBe(said.wageSteps[said.wageStep]?.cost);
      expect(said.unpaid).toBeGreaterThan(0);
      // What the homes eat may change in the same tick, and is no matter of these tables.
      const food = poor.view.city().moodFood;
      for (const [step, { mood }] of said.wageSteps.entries()) expect([step, settled(poor, { kind: "setWageStep", step })]).toEqual([step, mood - food]);
      for (const [step, { mood }] of said.taxSteps.entries()) expect([step, settled(poor, { kind: "setTaxStep", step })]).toEqual([step, mood - food]);
    }
  });

  it("has a text for all it says, and no hall means no tax at any step", () => {
    expect(unwritten(sample())).toEqual([]);
    const bare = purseTown({}, { hall: false });
    playMonths(bare, 2);
    const purse = read(bare.view)()?.treasury;
    expect(purse?.faults[0]?.key).toBe("council.fault.noHall");
    expect(purse?.taxSteps.every((step) => step.rings === 0)).toBe(true);
  });
});

describe("the page of care", () => {
  it("counts walls that are too new to need a mender, and its words say so where no mender has ever been (breaker D-10 of mission 2)", () => {
    const town = purseTown();
    playMonths(town, 8);
    const wear = () => read(town.view)()?.care?.cover.find((row) => row.id === "wear");
    const before = wear();
    expect(town.view.care()?.cover.find((row) => row.care === "wear")?.posts).toBe(0);
    expect(before?.gap?.key).toBe("ui.mender.cause.noPost");
    expect(town.order(placeBuilding("basket_weaver", 4, 5))).toEqual([]);
    const after = wear();
    expect([after?.cared, after?.all]).toEqual([(before?.cared ?? 0) + 1, (before?.all ?? 0) + 1]);
    expect(texts[after?.nameKey ?? ""]).toMatch(/нов/i);
    expect((en as Readonly<Record<string, string>>)[after?.nameKey ?? ""]).toMatch(/new/i);
  });
});

describe("a purse under the Council's limit", () => {
  it("is a loan that is paid back, in the page and in the Herald, and no fault", () => {
    const town = purseTown();
    playMonths(town, 4);
    const deep = withFunds(town, -520);
    deep.run(deep.view.tick + DAYS_PER_MONTH * TICKS_PER_DAY);
    const purse = read(deep.view)()?.treasury;
    const lent = -300 - deep.view.funds;
    expect(purse?.loan).toEqual({ key: "council.loan", params: { rings: { key: "ui.status.rings", count: lent } } });
    expect(purse?.faults.map((line) => line.key).filter((key) => key === "council.fault.unpaid" || key === "council.fault.short")).toEqual([]);
    expect(deep.view.treasury()?.wagesUnpaid).toBe(true);
    const cards = cardsOf(deep);
    const told = cards.look(1000);
    expect(told.map((card) => card.topic)).toContain("own.loan");
    expect(told.map((card) => card.topic)).not.toContain("own.unpaid");
    expect(unwritten([told, purse])).toEqual([]);
    // Down to the limit it is an ordinary debt, and unpaid wages are told as such.
    expect(read(withFunds(town, -300).view)()?.treasury?.loan).toBeNull();
  });
});

const cardsOf = (town: Town) => {
  const cards = createTownCards(town.view, content2, WATCH_TUNABLES, (slot) => ({ x: 0, y: 0, building: town.view.buildings.idAt(slot) }));
  if (cards === null) throw new Error("mission 2 has town cards");
  return cards;
};
const day = (town: Town): number => Math.floor(town.view.tick / TICKS_PER_DAY);
/** What the Herald says of the events since a tick. */
const toldOf = (town: Town, since: number) => town.events.filter((event) => event.tick >= since).flatMap((event) => cardsOf(town).events(event.event));

describe("the crown", () => {
  const town = purseTown({}, { healer: true });
  playMonths(town, 4);
  const crown = () => {
    const now = read(town.view)()?.crown;
    if (now == null) throw new Error("mission 2 has a crown");
    return now;
  };
  const knot = (id: string) => crown().strands.flatMap((strand) => strand.knots).find((entry) => entry.id === id);

  it("shows every knot with the rule's own value against its bound", () => {
    expect(crown().strands.find((strand) => strand.id === "hearth")?.goal).toBe(2);
    expect(crown().strands.flatMap((strand) => strand.knots).length).toBe(shipped2.knots.length);
    expect(knot("year_in_store")).toMatchObject({ state: "tied" });
    const rule = town.view.mission.strands().flatMap((strand) => strand.knots).find((entry) => content2.strands?.knots[entry.knot]?.id === "clean_cups");
    expect(rule).toMatchObject({ value: 0, bound: 90 });
    expect(knot("clean_cups")).toMatchObject({ state: "loose", figure: { params: { percent: 0 } }, ask: { params: { percent: 90 } }, help: { key: "council.help.build", params: { building: { key: "building.carrier_station.name" } } } });
    expect(knot("full_larders")?.figure).toMatchObject({ key: "council.figure.months", params: { target: 10 } });
    expect(unwritten(crown())).toEqual([]);
  });

  it("names a knot that comes loose first, with the months the rule leaves it; the Herald tells it once", () => {
    const cards = cardsOf(town);
    cards.look(day(town));
    expect(town.order(demolishArea(AT.granary[0], AT.granary[1], AT.granary[0], AT.granary[1]))).toEqual([]);
    // It does not hold any more, but nobody has looked yet: a tied knot frays at the turn of a month.
    expect(knot("year_in_store")?.state).toBe("tied");
    town.run(town.view.tick + DAYS_PER_MONTH * TICKS_PER_DAY);
    expect(crown().next).toBe("year_in_store");
    expect(knot("year_in_store")).toMatchObject({ state: "slipping", months: 1, monthsNeeded: 4 });
    const told = cards.look(day(town)).filter((card) => card.topic.startsWith("own.knot."));
    expect(told).toMatchObject([{ topic: "own.knot.slipping", adviceParams: { months: { count: 3 } } }]);
    expect(unwritten(told)).toEqual([]);
    expect(cards.standing().map((state) => state.topic)).toContain("own.knot.slipping");
    expect(cards.look(day(town) + 1).filter((card) => card.topic.startsWith("own.knot."))).toEqual([]);
  });
});

describe("Naveth's order", () => {
  const YARD = [11, 8] as const;
  const town = purseTown();
  town.order(placeBuilding("goods_yard", YARD[0], YARD[1]));
  while (town.view.tick < TICKS_PER_YEAR) playMonths(town, 1);
  const order = (of: Town = town) => read(of.view)()?.order;

  it("is declined after a question alone, which says what comes of it; the Herald then has a line about it (breaker D-5 of mission 2)", () => {
    const own = town.fork();
    const clock = fakeClock();
    const loop = createGameLoop({ sim: own.sim, clock, scheduler: manualFrames(), tickMs: content2.calendar.tickMs, paused: true });
    const bridge = createSimBridge({ sim: own.sim, content: content2, mission: shipped2, loop, clock });
    let sample: UiSample | null = null;
    bridge.subscribe((next) => { sample = next; });
    const question = () => (sample as UiSample | null)?.confirm ?? null;
    const heard: string[] = [];
    loop.onEvents((events) => { for (const event of events) for (const card of cardsOf(own).events(event)) { heard.push(card.topic); expect([card.textParams, unwritten(card)]).toEqual([{ units: 40 }, []]); } });
    const shell: boolean[] = [];
    bridge.connectShell({ answerConfirm: (accepted) => void shell.push(accepted) });
    bridge.declineOrder?.();
    expect(question()).toMatchObject({ lines: [{ params: { units: 40 } }] });
    expect(unwritten(question())).toEqual([]);
    const funds = own.view.funds;
    bridge.answerConfirm?.(false);
    expect([question(), own.view.mission.order()?.answered, heard]).toEqual([null, false, []]);
    bridge.declineOrder?.();
    bridge.answerConfirm?.(true);
    loop.frame();
    expect([question(), own.view.mission.order(), heard, own.view.funds]).toEqual([null, null, ["own.order.refused"], funds]);
    // Nothing is open now, so there is nothing to ask; and a question of the shell's own is answered by the shell.
    bridge.declineOrder?.();
    expect(question()).toBeNull();
    bridge.askConfirm({ titleKey: "ui.confirm.demolish.title", lines: [], acceptKey: "ui.confirm.demolish.accept", declineKey: "ui.confirm.demolish.decline" });
    bridge.answerConfirm?.(true);
    expect(shell).toEqual([true]);
    bridge.dispose();
    // The question's figure is what Naveth really asks for a year later.
    own.run(2 * TICKS_PER_YEAR + 1);
    expect(own.view.mission.order()?.asked).toBe(40);
  });

  it("offers what the rule takes on, says why nothing can go, and what a sending brings", () => {
    expect(order()).toMatchObject({ asked: 40, taken: null, daysLeft: 240, blocked: null, offers: [{ units: 40, rings: 320 }, { units: 20, rings: 160 }, { units: 0, rings: 0 }] });
    const asked = cardsOf(town).look(day(town));
    expect(asked.map((card) => card.topic)).toContain("own.order.asked");
    expect(town.order({ kind: "answerWareOrder", answer: "half" })).toEqual([]);
    expect(order()).toMatchObject({ taken: 20, sent: 0, sendUnits: 0, blocked: { key: "council.order.empty" } });
    const bare = town.fork();
    expect(bare.order(demolishArea(YARD[0], YARD[1], YARD[0], YARD[1]))).toEqual([]);
    expect(order(bare)).toMatchObject({ blocked: { key: "council.order.noYard", params: { building: { key: "building.goods_yard.name" } } } });
    expect(unwritten([asked, order(), order(bare)])).toEqual([]);
    expect(town.order({ kind: "devFillStorage", x: YARD[0], y: YARD[1], good: "pottery" } as Command)).toEqual([]);
    const said = order();
    expect(said).toMatchObject({ sendUnits: 20, sendRings: 192, blocked: null });
    const { funds, tick } = town.view;
    expect(town.order({ kind: "sendWareOrder", good: "", units: 0 })).toEqual([]);
    expect(town.view.funds).toBe(funds + (said?.sendRings ?? 0));
    expect(order()).toBeNull();
    const told = toldOf(town, tick);
    expect(told).toMatchObject([{ topic: "own.order.sent", textParams: { rings: { count: 192 }, next: 20 } }]);
    expect(unwritten(told)).toEqual([]);
  });
});

describe("the families who come together", () => {
  it("are announced with the places there are, by the rule's own count", () => {
    const town = purseTown({ familyWave: { families: 10, atResidents: 60, leadMonths: 3 }, wareOrder: null });
    for (let month = 0; month < 14 && town.view.mission.wave() === null; month++) playMonths(town, 1);
    const wave = read(town.view)()?.wave;
    expect(wave).toMatchObject({ families: 10, days: 72, places: town.view.mission.wave()?.places });
    const told = cardsOf(town).look(day(town)).filter((card) => card.topic === "own.wave");
    expect(told).toMatchObject([(wave?.places ?? 0) < 10 ? { adviceKey: "herald.own.wave.advice", adviceParams: { places: wave?.places } } : { adviceKey: "herald.own.wave.advice.room" }]);
    expect(unwritten(told)).toEqual([]);
    const { tick } = town.view;
    playMonths(town, 4);
    const came = toldOf(town, tick);
    expect(came.map((card) => card.topic)).toEqual(expect.arrayContaining([expect.stringMatching(/^own\.wave\.(came|none)$/)]));
    expect(unwritten(came)).toEqual([]);
  });
});

describe("the highest tax", () => {
  it("is spoken of after two months, not on the day it is set", () => {
    const town = purseTown();
    playMonths(town, 2);
    const cards = cardsOf(town);
    town.order({ kind: "setTaxStep", step: 4 } as Command);
    const topics = (now: number): string[] => cards.look(now).map((card) => card.topic);
    expect(town.view.treasury()?.riseDelay).toBe(-1);
    expect(topics(100)).not.toContain("own.taxHolds");
    expect(topics(147)).not.toContain("own.taxHolds");
    expect(topics(148)).toContain("own.taxHolds");
    expect(topics(149)).not.toContain("own.taxHolds");
    town.order({ kind: "setTaxStep", step: 2 } as Command);
    cards.look(150);
    expect(cards.standing().map((state) => state.topic)).not.toContain("own.taxHolds");
  });
});

describe("the panel of a building", () => {
  const panels = (town: Town) => createTownBuildings(town.view, content2, shipped2, noPicture);
  const reasonOf = (town: Town, spot: readonly [number, number]) => {
    const slot = at(town, spot);
    const kind = content2.buildings[town.view.buildings.kind[slot] ?? -1];
    if (kind === undefined) throw new Error("nothing stands there");
    const report = town.view.buildings.report(slot);
    return panels(town).reason(slot, kind, report === null ? null : { key: report });
  };

  it("names the one reason the rule gives, what helps and the way to it", () => {
    const alone = chainTown(["basket_weaver"]);
    alone.run(alone.view.tick + 3 * TICKS_PER_DAY);
    const build = reasonOf(alone, SPOT.basket_weaver);
    expect(build).toEqual({ key: "town.idle.noInput", params: { good: { key: "good.reeds.name" }, help: { key: "town.craft.build", params: { building: { key: "building.reed_camp.name" } } } } });
    // With a camp beside it nothing is in the way: the next load comes by itself.
    const pair = chainTown(["reed_camp", "basket_weaver"]);
    pair.run(pair.view.tick + 2 * TICKS_PER_DAY);
    const wait = reasonOf(pair, SPOT.basket_weaver);
    expect(wait).toEqual({ key: "town.idle.noInput", params: { good: { key: "good.reeds.name" }, help: { key: "town.craft.noInput.coming" } } });
    // Baskets with nowhere to go: a yard is what is missing, and with a camp of its own the weaver fills up.
    pair.run(pair.view.tick + 6 * DAYS_PER_MONTH * TICKS_PER_DAY);
    const full = reasonOf(pair, SPOT.basket_weaver);
    expect(full).toMatchObject({ key: "town.idle.outputFull", params: { good: { key: "good.baskets.name" }, help: { key: "town.craft.build", params: { building: { key: "building.goods_yard.name" } } } } });
    expect(unwritten([build, wait, full])).toEqual([]);
    // The Herald speaks of it only after half a month, with the same words.
    const cards = cardsOf(pair);
    expect(cards.look(500)).toEqual([]);
    const told = cards.look(500 + WATCH_TUNABLES.craftIdleDays);
    expect(told).toMatchObject([{ topic: "own.craft.outputFull", adviceKey: "town.craft.build" }]);
    expect(unwritten(told)).toEqual([]);
  });

  it("puts a switch thrown by the steward before anything else", () => {
    const town = purseTown();
    playMonths(town, 1);
    const hall = slotOf2(town, AT.hall);
    expect(panels(town).switchOf(hall)).toEqual({ off: null });
    town.order({ kind: "switchBuilding", x: AT.hall[0], y: AT.hall[1], on: false } as Command);
    expect(panels(town).switchOf(hall)).toEqual({ off: "building" });
    expect(reasonOf(town, AT.hall)).toEqual({ key: "town.idle.off" });
  });

  it("puts the sign for missing goods over a workshop without material, with the material's name", () => {
    const town = chainTown(["basket_weaver"]);
    town.run(town.view.tick + 3 * TICKS_PER_DAY);
    const slot = at(town, SPOT.basket_weaver);
    expect(signKinds(town.view, content2, slot)).toEqual(["noGoods"]);
    expect(signNotes({ view: town.view, content: content2, advice: () => ({ key: "town.craft.nobody" }) }, slot)[0]?.wrong).toEqual({ key: "sign.noGoods.wrong.craft", params: { good: { key: "good.reeds.name" } } });
  });
});

describe("the Almanac of mission 2", () => {
  it("has an entry for every page of the sheet and a text for every key", () => {
    const book = buildBook({ content: content2, mission: shipped2, picture: noPicture, keys: [] });
    const ids = new Set(book.sections.flatMap((section) => section.entries.map((entry) => entry.id)));
    expect(Object.values(TOWN_BOOK_TOPICS).filter((id) => !ids.has(id))).toEqual([]);
    expect(book.sections.flatMap((section) => section.entries.flatMap((entry) => (entry.see ?? []).filter((id) => !ids.has(id)).map((id) => `${entry.id} -> ${id}`)))).toEqual([]);
    expect(unwritten(book)).toEqual([]);
  });
});
