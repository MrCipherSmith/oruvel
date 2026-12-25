// The visiting caravan between the simulation and the screen (D_visiting_caravan): the card that
// leads to its shop, the shop that never opens by itself and stops the clock while it is open, the
// words after a deal and when they leave, what a clearing says of a donkey, and their words. On a small strict town.
import { textCatalogues, type MissionDef, type MissionSpec } from "@rc/content";
import { createSim, loadSim, type Command, type Sim } from "@rc/sim-core";
import { createFormatter, type GuidanceSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGameLoop } from "../loop/gameLoop";
import { createSimBridge } from "../loop/simBridge";
import { content, fakeClock, manualFrames, mapFromRows, rowPath } from "../loop/testSupport";
import { createDemolishCount } from "../tools/clearing";
import { createGuidance } from "./guidance";
import { spanOfDays } from "./visitors";

const ROWS = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const TICKS_PER_DAY = content.calendar.ticksPerDay;
const barley = content.goods.findIndex((good) => good.id === "barley");
const STAY = 12;
const DONKEY: Command = { kind: "tradeWithVisitors", sell: [], buy: [{ ware: "pack_animal", units: 1 }] };
const JAR: Command = { kind: "tradeWithVisitors", sell: [], buy: [{ ware: "treat", units: 1 }] };

/** A town with houses, water and a granary to which a caravan comes every month from the second on. */
function town(): Sim {
  const sim = createSim(content, mapFromRows("caravan-town", ROWS), {
    id: "caravan-town", startFunds: 3000, visitors: {
      fromYear: 1, fromMonth: 1, months: content.calendar.months.map((_, month) => month), waitDays: 24, stayDays: STAY, residents: 1, walker: content.walkers.kinds.findIndex((kind) => kind.id === "drover"),
      purseFirst: 150, purseStep: 50, purseMost: 300, buys: [{ good: barley, price: 3 }],
      wares: [{ kind: "treat", good: -1, price: 10, residents: 20, mood: 10, days: 48 }, { kind: "pack_animal", good: -1, price: 60, residents: 0, mood: 0, days: 0 }],
    },
  } as unknown as MissionDef, 7);
  const orders: Command[] = [
    { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, { kind: "placeLots", building: "house_lot", x0: 12, y0: 9, x1: 21, y1: 10 },
    { kind: "placeBuilding", building: "well", x: 20, y: 7 }, { kind: "placeBuilding", building: "granary", x: 10, y: 9 },
  ];
  for (const order of orders) sim.enqueue(order);
  expect(sim.applyCommands().rejected).toEqual([]);
  return sim;
}

function shell(sim: Sim) {
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs });
  const guidance = createGuidance({
    view: sim.view, content, mission: content.missions[0] as MissionSpec, loop, clock, time: loop, continued: true,
    moveView: () => undefined, select: () => undefined, caravanPicture: (category, id) => (id === "dates" ? null : `${category}/${id}`),
  });
  let last: GuidanceSample | null = null;
  guidance.subscribe((sample) => (last = sample));
  const sample = (): GuidanceSample => last as unknown as GuidanceSample;
  const run = (days: number): void => {
    for (let i = 0; i < days * TICKS_PER_DAY; i++) {
      clock.advance(content.calendar.tickMs);
      loop.frame();
    }
  };
  const cards = () => [...sample().herald.cards, ...(sample().herald.chips ?? [])].filter((card) => card.topic.startsWith("caravan."));
  const arrived = (): void => {
    for (let i = 0; i < 90 && sample().visitors?.stage !== "standing"; i++) run(1);
    expect(sample().visitors).toMatchObject({ stage: "standing", open: false });
  };
  return { sim, loop, guidance, run, sample, cards, arrived };
}

describe("the caravan on its way to the player", () => {
  it("comes as a notice with a place, no shop opens by itself, and the clock runs on", () => {
    const { arrived, loop, cards, sample } = shell(town());
    expect(sample().visitors ?? null).toBeNull();
    arrived();
    expect(loop.paused).toBe(false);
    expect(cards().map((card) => [card.topic, card.severity, card.hasPlace])).toEqual([["caravan.here", "notice", true]]);
    expect(sample().visitors).toMatchObject({
      face: "people/drover_face", goods: [{ id: "barley", picture: "goods/barley" }],
      // A picture the kit does not have is null: the shop draws a sign.
      wares: [{ nameKey: "shop.ware.treat", picture: null }, { nameKey: "shop.ware.pack_animal", picture: "people/pack_donkey" }],
      treatLasts: { key: "guide.span.months", count: 2 }, treatedDays: 0, lowPurse: 0,
    });
  });

  it("the shop stops the clock while it is open, and lets a clock stand that the player had stopped", () => {
    const { arrived, loop, guidance, sample } = shell(town());
    guidance.setShopOpen?.(true); // nobody is there yet
    expect([loop.paused, sample().visitors ?? null]).toEqual([false, null]);
    arrived();
    guidance.setShopOpen?.(true);
    expect([loop.paused, sample().visitors?.open]).toEqual([true, true]);
    guidance.setShopOpen?.(false);
    expect([loop.paused, sample().visitors?.open]).toEqual([false, false]);
    loop.setPaused(true);
    guidance.setShopOpen?.(true);
    guidance.setShopOpen?.(false);
    expect(loop.paused).toBe(true);
  });

  it("the caravan is there after a load, with its card and its shop", () => {
    const { arrived, sim, sample } = shell(town());
    arrived();
    const again = shell(loadSim(content, sim.serialize()));
    expect(again.sample().visitors).toEqual(sample().visitors);
    again.guidance.setShopOpen?.(true);
    expect(again.sample().visitors?.open).toBe(true);
  });

  it("a deal is told in a line; when they leave, the card that leads to the shop goes, and the shop with it", () => {
    const { arrived, loop, run, cards, sample } = shell(town());
    arrived();
    loop.enqueue(JAR);
    run(1);
    expect(cards().find((card) => card.topic === "caravan.traded")).toMatchObject({ textKey: "herald.caravan.traded.bought", textParams: { bought: 10 }, adviceKey: "herald.caravan.got.treat" });
    expect(sample().visitors?.treatedDays).toBeGreaterThan(40);
    run(STAY);
    expect(sample().visitors?.stage).not.toBe("standing");
    expect(cards().flatMap((card) => [card, ...(card.others ?? [])]).filter((card) => card.topic === "caravan.here")).toEqual([]);
    expect(cards().flatMap((card) => [card, ...(card.others ?? [])]).find((card) => card.topic === "caravan.left")).toMatchObject({ textKey: "herald.caravan.left", severity: "info", adviceParams: { rings: 150 } });
  });
});

describe("the drover's panel", () => {
  it("says where they come from and where they go, and offers no way to a place that is not on the map", () => {
    const { arrived, run, loop, sim, sample } = shell(town());
    const bridge = createSimBridge({ sim, content, mission: null, loop, clock: fakeClock() });
    const panel = () => bridge.inspect?.({ kind: "walker", id: sim.view.mission.visitors()?.walker ?? -1 });
    arrived();
    expect(panel()).toMatchObject({ slot: "walker", titleKey: "walker.drover.name", home: { nameKey: "ui.inspector.walker.imrel", ref: null }, targetKey: "building.granary.name" });
    for (let i = 0; i < STAY + 2 && sample().visitors?.stage === "standing"; i++) run(1);
    expect(sim.view.mission.visitors()?.stage).toBe("leaving");
    expect(panel()).toMatchObject({ targetKey: "ui.inspector.walker.away" });
  });
});

describe("the pack donkey of a granary", () => {
  it("is named in the granary's panel and before the granary is pulled down", () => {
    const { arrived, loop, run, sim } = shell(town());
    arrived();
    loop.enqueue(DONKEY);
    run(1);
    const { view } = sim;
    const slot = Array.from(view.buildings.packAnimal).indexOf(1);
    const store = { kind: "building", id: view.buildings.idAt(slot) } as const;
    const bridge = createSimBridge({ sim, content, mission: null, loop, clock: fakeClock() });
    expect(bridge.inspect?.(store)).toMatchObject({ workers: { need: 4 }, notes: [{ key: "ui.inspector.store.donkey", params: { hands: { key: "shop.hands", count: 4 }, without: 6 } }] });
    const { lost } = createDemolishCount(view, content)({ x: 10, y: 9, w: 1, h: 1 });
    expect(lost.packAnimals).toBe(1);
  });
});

describe("its words", () => {
  it("stand in both catalogues with every parameter filled", () => {
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      const catalogue = textCatalogues[language];
      const { t } = createFormatter(language, catalogue, (key) => void missing.push(key));
      const days = { key: "guide.span.days", count: 21 };
      const params = { days, units: 12, sold: 36, bought: 70, rings: 200, first: "x", year: 2, people: days, step: days, most: days, hands: { key: "shop.hands", count: 4 }, without: 6, good: "x", count: 4, of: 6 };
      const keys = Object.keys(catalogue).filter((key) => /^(herald\.caravan|book\.treasury\.caravan|book\.fig\.caravan|ui\.people\.treat|ui\.inspector\.store\.donkey|ui\.confirm\.demolish\.donkey)/.test(key));
      expect(keys.length).toBeGreaterThan(25);
      for (const key of keys) expect(t(key, params), key).not.toMatch(/[{}[\]]/);
      expect(missing).toEqual([]);
    }
  });

  it("whole months are months, anything else days", () => {
    expect([48, 30, 0].map((days) => spanOfDays(content, days))).toEqual([{ key: "guide.span.months", count: 2 }, { key: "guide.span.days", count: 30 }, { key: "guide.span.days", count: 0 }]);
  });
});
