// What the interface of a town that pays its own way is told (D_m2_panels), held to the core:
// the shell works out what each step of a lever will bring, and the core must say the same once
// that step is set. And the parts the rules do not fill yet, by a staged view (stagedTown.ts).
import { describe, expect, it } from "vitest";
import { createStagedTown } from "../../apps/game/src/stagedTown";
import { createTownBuildings } from "../../apps/game/src/loop/townBuildings";
import { createTownReader } from "../../apps/game/src/loop/townSample";
import { createTownCards } from "../../apps/game/src/herald/townCards";
import { WATCH_TUNABLES } from "../../apps/game/src/herald/tunables";
import { signKinds, signNotes } from "../../apps/game/src/guide/signWords";
import { buildBook } from "../../apps/game/src/refbook/book";
import { TOWN_BOOK_TOPICS } from "../../packages/ui/src/refbook";
import ru from "../../packages/content/text/ru.json";
import type { Command } from "../../packages/sim-core/src/index";
import { AT, content2, playMonths, purseTown, shipped2, slotOf2 } from "./purse-town";

const texts: Readonly<Record<string, string>> = ru;
const noPicture = (): null => null;
const read = (view: Parameters<typeof createTownReader>[0]["view"]) => createTownReader({ view, content: content2, mission: shipped2, picture: noPicture });
const kindIndex = (id: string): number => content2.buildings.findIndex((kind) => kind.id === id);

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

  it("has a text for all it says, and no hall means no tax at any step", () => {
    expect(unwritten(sample())).toEqual([]);
    const bare = purseTown({}, { hall: false });
    playMonths(bare, 2);
    const purse = read(bare.view)()?.treasury;
    expect(purse?.faults[0]?.key).toBe("council.fault.noHall");
    expect(purse?.taxSteps.every((step) => step.rings === 0)).toBe(true);
  });
});

describe("what the rules do not say yet", () => {
  const town = purseTown();
  playMonths(town, 3);
  const staged = createStagedTown(town.view, content2, shipped2);
  const sample = read(staged.view);

  it("is empty in the town as it is", () => {
    expect(sample()).toMatchObject({ crown: null, order: null, wave: null });
  });

  it("shows the knots, and the one that comes loose first", () => {
    staged.scene({ knots: { clean_cups: { tied: false, holds: false }, year_in_store: { tied: true, holds: false, months: 1 }, full_larders: { tied: false, holds: true, months: 1, held: 4 } } });
    const crown = sample()?.crown;
    expect(crown?.next).toBe("year_in_store");
    expect(crown?.strands.flatMap((strand) => strand.knots).map((knot) => [knot.id, knot.state])).toEqual([
      ["clean_cups", "loose"], ["full_larders", "tying"], ["tended", "loose"], ["year_in_store", "slipping"], ["busy_hands", "loose"], ["black_ink", "loose"],
    ].sort((a, b) => shipped2.knots.map((knot) => content2.strands?.knots[knot]?.id).indexOf(a[0]) - shipped2.knots.map((knot) => content2.strands?.knots[knot]?.id).indexOf(b[0])));
    expect(crown?.strands.find((strand) => strand.id === "hearth")?.goal).toBe(2);
    expect(unwritten(crown)).toEqual([]);
  });

  it("carries the order from the question to the last piece", () => {
    staged.scene({ order: { asked: 45, taken: null, sent: 0, days: 60 }, stored: { baskets: 10, pottery: 3 } });
    expect(sample()?.order).toMatchObject({ asked: 45, taken: null, daysLeft: 60, blocked: null, offers: [{ units: 45 }, { units: 23 }, { units: 0 }] });
    staged.answers.answerOrder("half");
    // The town of this scenario has a granary and no goods yard.
    expect(sample()?.order).toMatchObject({ taken: 23, sent: 0, blocked: { key: "council.order.noYard" } });
    expect(unwritten(sample()?.order)).toEqual([]);
  });

  it("tells of a workshop, a knot and an order once, and keeps what lasts as a state", () => {
    const cards = createTownCards(staged.view, content2, WATCH_TUNABLES, () => ({ x: 0, y: 0, building: 0 }));
    if (cards === null) throw new Error("mission 2 has town cards");
    staged.scene({ knots: { clean_cups: { tied: true, holds: true } } });
    cards.look(100);
    staged.scene({ knots: { clean_cups: { tied: true, holds: false, months: 1 } }, order: { asked: 40, taken: null, sent: 0, days: 90 }, wave: { families: 10, days: 70 } });
    const told = cards.look(101);
    expect(told.map((card) => card.topic).sort()).toEqual(["own.knot.slipping", "own.order.asked", "own.wave"]);
    expect(unwritten(told)).toEqual([]);
    expect(cards.standing().map((state) => state.topic)).toEqual(expect.arrayContaining(["own.order.asked", "own.knot.slipping"]));
    expect(cards.look(102)).toEqual([]);
  });
});

describe("the panel of a building", () => {
  it("names the one reason and the way to mend it", () => {
    const town = purseTown();
    playMonths(town, 1);
    const at = (more: object) => createTownBuildings(Object.create(town.view, { buildings: { value: Object.create(town.view.buildings, { producer: { value: () => more } }) } }), content2, shipped2, noPicture);
    const weaver = content2.buildings[kindIndex("basket_weaver")];
    if (weaver === undefined) throw new Error("set 2 has a weaver");
    const reeds = content2.goods.findIndex((good) => good.id === "reeds");
    const baskets = content2.goods.findIndex((good) => good.id === "baskets");
    const answer = { recipe: 0, progressPercent: 0, inputs: [{ good: reeds, units: 0, room: 8 }], output: { good: baskets, units: 0, room: 8 } };
    expect(at({ ...answer, idle: "noInput" }).reason(0, weaver, null)).toEqual({ key: "town.idle.noInput.build", params: { good: { key: "good.reeds.name" }, building: { key: "building.reed_camp.name" } } });
    expect(at({ ...answer, idle: "outputFull" }).reason(0, weaver, null)).toMatchObject({ key: "town.idle.full.build", params: { building: { key: "building.goods_yard.name" } } });
    // A switch thrown by the steward comes before anything else, and the way back is the panel's own button.
    const hall = slotOf2(town, AT.hall);
    const plain = createTownBuildings(town.view, content2, shipped2, noPicture);
    const kind = content2.buildings[town.view.buildings.kind[hall] ?? -1];
    if (kind === undefined) throw new Error("the hall stands");
    expect(plain.switchOf(hall)).toEqual({ off: null });
    town.order({ kind: "switchBuilding", x: AT.hall[0], y: AT.hall[1], on: false } as Command);
    expect(plain.switchOf(hall)).toEqual({ off: "building" });
    expect(plain.reason(hall, kind, { key: "report.noWorkers" })).toEqual({ key: "town.idle.off" });
  });

  it("puts the sign for missing goods over a workshop without material, with the material's name", () => {
    const town = purseTown();
    const slot = slotOf2(town, AT.hall);
    const reeds = content2.goods.findIndex((good) => good.id === "reeds");
    const view = Object.create(town.view, { buildings: { value: Object.create(town.view.buildings, { report: { value: () => null }, producer: { value: (at: number) => (at === slot ? { idle: "noInput", inputs: [{ good: reeds, units: 0, room: 8 }] } : null) } }) } });
    expect(signKinds(view, content2, slot)).toEqual(["noGoods"]);
    expect(signNotes({ view, content: content2, advice: () => ({ key: "herald.own.craft.noInput.advice" }) }, slot)[0]?.wrong).toEqual({ key: "sign.noGoods.wrong.craft", params: { good: { key: "good.reeds.name" } } });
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
