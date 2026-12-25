// Taking a clearing back, over the real simulation: a small town with residents, workers and
// grain is cleared and comes back exactly (D-4 of the first browser round).
import type { MissionDef, MissionSpec } from "@rc/content";
import { PLOT_CUT, PLOT_SOWN, createSim, loadSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import type { UiSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGameLoop } from "../loop/gameLoop";
import { createSimBridge } from "../loop/simBridge";
import { content, fakeClock, manualFrames, mapFromRows, rowPath } from "../loop/testSupport";
import { createDemolishCount } from "./clearing";
import { createClearingUndo } from "./clearingUndo";
import { createSimTools } from "./simPorts";

// Twenty columns of land, six of floodplain, the river: one street along row 7, lots on both
// sides of it, two wells, a granary, a stall and a watch post in the west, a plot on the plain.
const MAP = mapFromRows("clearing-test", new Array<string>(14).fill(`${".".repeat(20)}${"f".repeat(6)}~~~`));
const EVERYTHING: Command = { kind: "demolishArea", x0: 0, y0: 0, x1: 28, y1: 13 };
const HOUSES: Command = { kind: "demolishArea", x0: 6, y0: 5, x1: 17, y1: 6 };
const GRANARY = { x: 2, y: 8 };
const TICKS_PER_YEAR = content.calendar.ticksPerDay * content.calendar.daysPerMonth * content.calendar.months.length;
const MAX_TICKS = 300;
/** A lane in the south that touches nothing of the town. */
const LANE: Command = { kind: "placeRoad", road: "road_dirt", path: rowPath(0, 5, 12) };

const stockOf = (sim: Sim, at: { x: number; y: number }): number => {
  const id = sim.view.grid.layers.occupant[at.y * sim.view.grid.width + at.x] ?? -1;
  return id < 0 ? 0 : sim.view.buildings.stockTotal(sim.view.buildings.slotOf(id));
};

/** The town on the first tick at which grain lies in its granary. Built once: a year and more of ticks. */
let grown: ReturnType<Sim["serialize"]> | null = null;
function town(): Sim {
  if (grown === null) {
    const sim = createSim(content, MAP, { id: "clearing-test", startFunds: 1500 } as MissionDef, 11);
    const commands: Command[] = [
      { kind: "placeRoad", road: "road_dirt", path: rowPath(0, 19, 7) },
      { kind: "placeLots", building: "house_lot", x0: 6, y0: 5, x1: 17, y1: 6 },
      { kind: "placeLots", building: "house_lot", x0: 6, y0: 8, x1: 17, y1: 9 },
      { kind: "placeBuilding", building: "well", x: 12, y: 4 },
      { kind: "placeBuilding", building: "well", x: 12, y: 10 },
      { kind: "placeBuilding", building: "granary", ...GRANARY },
      { kind: "placeBuilding", building: "food_stall", x: 1, y: 6 },
      { kind: "placeBuilding", building: "watch_post", x: 4, y: 6 },
      { kind: "placePlot", building: "flood_plot", x0: 21, y0: 5, x1: 24, y1: 8 },
    ];
    for (const command of commands) sim.enqueue(command);
    expect(sim.applyCommands().rejected).toEqual([]);
    while (stockOf(sim, GRANARY) === 0 && sim.view.tick < 3 * TICKS_PER_YEAR) sim.step();
    // Mid-month and mid-day, so that walkers are out and nothing is at a round moment.
    for (let i = 0; i < 137; i++) sim.step();
    grown = sim.serialize();
  }
  return loadSim(content, grown);
}

function setup() {
  const sim = town();
  const clearing = createClearingUndo({ sim, maxTicks: MAX_TICKS });
  const order = (...commands: Command[]): void => {
    for (const command of commands) clearing.enqueue(command);
  };
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) clearing.step();
  };
  return { sim, clearing, order, run };
}

describe("taking a clearing back (D-4)", () => {
  it("has a town worth losing: residents, workers, grain and walkers", () => {
    const { sim } = setup();
    const { buildings } = sim.view;
    expect(sim.view.city().population).toBeGreaterThan(20);
    expect(stockOf(sim, GRANARY)).toBeGreaterThan(0);
    expect(sim.view.walkers.count).toBeGreaterThan(0);
    let staffed = 0;
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && (buildings.staff[slot] ?? 0) > 0) staffed += 1;
    expect(staffed).toBeGreaterThan(2);
  });

  it("puts a paused town back exactly: the state hash, the purse, the people and the grain", () => {
    const { sim, clearing, order } = setup();
    // A lane laid a moment ago still pays back in full; the old town pays back nothing.
    order(LANE);
    expect(clearing.applyCommands().rejected).toEqual([]);
    const before = { hash: sim.hash(), funds: sim.view.funds, people: sim.view.city().population, grain: stockOf(sim, GRANARY), log: sim.view.commandLog.length };
    expect(clearing.available()).toBe(false);
    order(EVERYTHING);
    clearing.applyCommands(); // as the loop does at once for a paused town
    expect(sim.view.buildings.count).toBe(0);
    expect(sim.view.city().population).toBe(0);
    expect(sim.view.funds).not.toBe(before.funds);
    expect(clearing.available()).toBe(true);

    expect(clearing.undo()).toBe(true);
    expect(sim.hash()).toBe(before.hash);
    expect(sim.view.funds).toBe(before.funds);
    expect(sim.view.city().population).toBe(before.people);
    expect(stockOf(sim, GRANARY)).toBe(before.grain);
    expect(sim.view.commandLog.length).toBe(before.log);
    expect(sim.debugCheck()).toEqual([]);
    // Once only.
    expect(clearing.available()).toBe(false);
    expect(clearing.undo()).toBe(false);
    expect(sim.hash()).toBe(before.hash);
  });

  it("leaves a running town as if the clearing had never been ordered, and it goes on the same", () => {
    for (const ticks of [1, 60, MAX_TICKS]) {
      const { sim, clearing, order, run } = setup();
      const never = loadSim(content, sim.serialize());
      order(HOUSES);
      run(ticks);
      for (let i = 0; i < ticks; i++) never.step();
      expect(sim.hash()).not.toBe(never.hash());
      expect(clearing.undo()).toBe(true);
      expect(sim.view.tick).toBe(never.view.tick);
      expect(sim.hash()).toBe(never.hash());
      expect(sim.view.funds).toBe(never.view.funds);
      for (let i = 0; i < 500; i++) {
        sim.step();
        never.step();
      }
      expect(sim.hash()).toBe(never.hash());
      expect(sim.debugCheck()).toEqual([]);
    }
  });

  it("keeps what was ordered in the same breath before the clearing", () => {
    const { sim, clearing, order, run } = setup();
    const never = loadSim(content, sim.serialize());
    order(LANE, HOUSES);
    run(40);
    never.enqueue(LANE);
    for (let i = 0; i < 40; i++) never.step();
    expect(clearing.undo()).toBe(true);
    expect(sim.view.grid.layers.road[12 * sim.view.grid.width + 3]).not.toBe(0);
    expect(sim.hash()).toBe(never.hash());
  });

  it("ends the offer with the next accepted command, after its ticks, and never makes one for a refused clearing", () => {
    // A later command.
    let { sim, clearing, order, run } = setup();
    order(HOUSES);
    run(5);
    order(LANE);
    expect(clearing.available()).toBe(false); // it waits in the queue: taking the town back now would lose it
    run(1);
    const hash = sim.hash();
    expect(clearing.available()).toBe(false);
    expect(clearing.undo()).toBe(false);
    expect(sim.hash()).toBe(hash);

    // A refused command changes nothing: the offer stands.
    ({ sim, clearing, order, run } = setup());
    order(HOUSES);
    run(5);
    order({ kind: "placeBuilding", building: "well", x: 27, y: 2 }); // in the river
    run(1);
    expect(clearing.available()).toBe(true);

    // Time.
    run(MAX_TICKS - 6);
    expect(clearing.available()).toBe(true);
    run(1);
    expect(clearing.available()).toBe(false);
    expect(clearing.undo()).toBe(false);

    // A clearing of nothing, and a command accepted after the clearing in one batch.
    ({ sim, clearing, order, run } = setup());
    order({ kind: "demolishArea", x0: 0, y0: 0, x1: 3, y1: 3 });
    run(1);
    expect(clearing.available()).toBe(false);
    order(HOUSES, LANE);
    run(1);
    expect(clearing.available()).toBe(false);
  });
});

describe("what a clearing would destroy, in amounts (browser round 3, efficiency player D-3)", () => {
  it("counts a standing crop, a cut harvest on its plot and the people of the houses apart from what lies in stores", () => {
    const sim = town();
    const count = createDemolishCount(sim.view, content);
    const field = { x: 21, y: 5, w: 4, h: 4 };
    const plot = () => sim.view.plot(sim.view.buildings.slotOf(sim.view.grid.layers.occupant[field.y * sim.view.grid.width + field.x] ?? -1));
    const reach = (state: number): number => {
      for (let tick = 0; tick < 2 * TICKS_PER_YEAR && !(plot()?.state === state && (plot()?.expected ?? 0) > 0); tick++) sim.step();
      return plot()?.expected ?? 0;
    };
    const barley = (amount: number) => [{ nameKey: "good.barley.name", amount }];
    const standing = reach(PLOT_SOWN);
    expect(standing).toBeGreaterThan(0);
    // A crop is asked about like a stock, also when nobody works on it.
    expect(count(field)).toMatchObject({ inUse: 1, lost: { goods: [], harvest: [], crops: barley(standing), residents: 0 } });
    const cut = reach(PLOT_CUT);
    expect(count(field)).toMatchObject({ inUse: 1, lost: { goods: [], harvest: barley(cut), crops: [], residents: 0 } });
    // The whole town: everybody who lives in it.
    expect(count({ x: 0, y: 0, w: 29, h: 14 }).lost.residents).toBe(sim.view.city().population);
  });
});

describe("the demolish tool with the way back", () => {
  function shell() {
    const sim = town();
    const clock = fakeClock();
    const clearing = createClearingUndo({ sim, maxTicks: MAX_TICKS });
    const loop = createGameLoop({
      sim: { view: sim.view, enqueue: clearing.enqueue, step: clearing.step, applyCommands: clearing.applyCommands },
      clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true,
    });
    const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock });
    let sample: UiSample | null = null;
    bridge.subscribe((next) => (sample = next));
    let replaced = 0;
    const { controller } = createSimTools({
      view: sim.view, content, loop, bridge, pointer: () => ({ x: 0, y: 0 }), personAtPointer: () => null, onPreview: () => undefined,
      clearing, onTownReplaced: () => void (replaced += 1),
    });
    const clear = (x0: number, y0: number, x1: number, y1: number): void => {
      controller.choose({ kind: "demolish", id: "" });
      controller.press({ x: x0, y: y0 }, { flipBend: false });
      controller.drag({ x: x1, y: y1 }, { flipBend: false });
      controller.release({ x: x1, y: y1 }, { flipBend: false });
    };
    return { sim, loop, controller, clear, sample: (): UiSample => sample as unknown as UiSample, replaced: () => replaced };
  }

  it("asks before a granary with grain goes, offers the way back on the chip, and takes it", () => {
    const { sim, loop, controller, clear, sample, replaced } = shell();
    const before = { hash: sim.hash(), funds: sim.view.funds, buildings: sim.view.buildings.count };
    clear(GRANARY.x, GRANARY.y, GRANARY.x, GRANARY.y);
    // One building, no house: before this round it went without a word.
    expect(sim.view.buildings.count).toBe(before.buildings);
    // What is lost stands in the question with its amount, and the building is named once (browser round 3, efficiency player D-3).
    const lines = sample().confirm?.lines ?? [];
    expect(lines[0]).toEqual({ key: "ui.confirm.demolish.kind", params: { name: { key: "building.granary.name" }, count: 1 } });
    expect(lines).toContainEqual({ key: "ui.confirm.demolish.stock", params: { good: { key: "good.barley.name" }, amount: stockOf(sim, GRANARY) } });
    controller.answerConfirm(true);
    loop.frame();
    expect(sim.view.buildings.count).toBe(before.buildings - 1);
    expect(sample().undo).toMatchObject({ nameKey: "ui.undo.clearing", hintKey: "ui.undo.clearingHint" });

    controller.undo();
    loop.frame();
    expect(replaced()).toBe(1);
    expect(sim.hash()).toBe(before.hash);
    expect(sim.view.funds).toBe(before.funds);
    expect(sample().undo).toBeNull();
    expect(sample().refusal).toBeNull();
    // Nothing more to take back, and the player is told.
    controller.undo();
    loop.frame();
    expect(sample().refusal?.reasonKey).toBe("reject.undo.nothing");
  });

  it("asks before a long stretch of the street goes, and not before a short one", () => {
    const { sim, controller, clear, sample, loop } = shell();
    const road = (x: number): number => sim.view.grid.layers.road[7 * sim.view.grid.width + x] ?? 0;
    clear(18, 7, 19, 7);
    loop.frame();
    expect(sample().confirm).toBeNull();
    expect(road(19)).toBe(0);
    clear(0, 7, 17, 7);
    expect(sample().confirm?.lines.map((line) => line.key)).not.toContain("ui.confirm.demolish.buildings");
    expect(road(5)).not.toBe(0);
    controller.answerConfirm(true);
    loop.frame();
    expect(road(5)).toBe(0);
  });
});
