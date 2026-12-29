// The hippo pen over the real simulation, loop and bridge (D_hippo_pen): it is placed, moved, cleared and built
// over, and the town never hears of it.
import type { MissionSpec } from "@rc/content";
import { HIPPO_PEN } from "@rc/content";
import type { UiSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import type { Tile } from "../input/viewPort";
import { createGameLoop } from "../loop/gameLoop";
import { createSimBridge } from "../loop/simBridge";
import { content, fakeClock, manualFrames, mapFromRows, testSim } from "../loop/testSupport";
import { createHippoPenPlace } from "./hippoPen";
import { createSimTools } from "./simPorts";

const MODS = { flipBend: false };
const MAP = mapFromRows("pen-test", ["............ff~~", "............ff~~", "............ff~~", "......#.....ff~~", "............ff~~", "............ff~~", "............ff~~", "............ff~~"]);

function setup(kept?: unknown) {
  const sim = testSim(MAP);
  const loop = createGameLoop({ sim, clock: fakeClock(), scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true });
  const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock: fakeClock() });
  let sample: UiSample | null = null;
  bridge.subscribe((next) => (sample = next));
  const drawn: (Tile | null)[] = [];
  let changes = 0;
  const pen = createHippoPenPlace({ view: sim.view, content, side: 3, kept, draw: (at) => void drawn.push(at), changed: () => void changes++ });
  const { controller } = createSimTools({ view: sim.view, content, loop, bridge, fun: pen, pointer: () => ({ x: 0, y: 0 }) });
  const click = (x: number, y: number): void => {
    controller.press({ x, y }, MODS);
    controller.release({ x, y }, MODS);
  };
  return { sim, bridge, controller, pen, drawn, click, changes: () => changes, sample: () => { bridge.sampleNow(); return sample as unknown as UiSample; } };
}

describe("the hippo pen", () => {
  it("is offered free of charge, and is placed about the tile without a command; the tool is put down", () => {
    const { sim, controller, pen, drawn, click, sample, changes } = setup();
    const entry = sample().build?.categories.flatMap((category) => category.entries).find(({ choice }) => choice.kind === "fun");
    expect(entry).toMatchObject({ choice: { id: HIPPO_PEN }, cost: 0, unmet: [] });
    const before = sim.hash();
    controller.choose({ kind: "fun", id: HIPPO_PEN });
    controller.hover({ x: 3, y: 3 }, MODS);
    expect(sample().hint).toMatchObject({ reasonKey: null, free: true });
    click(3, 3);
    expect(pen.at).toEqual({ x: 2, y: 2 });
    expect(drawn).toEqual([{ x: 2, y: 2 }]);
    expect(controller.tool.kind).toBe("inspect");
    expect(changes()).toBe(1);
    expect(sim.view.commandLog).toHaveLength(0);
    expect(sim.hash()).toBe(before);
  });

  it("settles beside what stands in its way, and is refused in words on water and the floodplain", () => {
    const { controller, pen, click, sample } = setup();
    controller.choose({ kind: "fun", id: HIPPO_PEN });
    click(14, 3);
    expect(pen.at).toBeNull();
    expect(sample().refusal?.reasonKey).toBe("fun.hippo_pen.ground");
    // The rock at (6, 3): the nearest place that covers the tile beside it.
    click(7, 3);
    expect(pen.at?.x).toBe(7);
  });

  it("there is one: placed again it moves", () => {
    const { controller, pen, click } = setup();
    for (const x of [2, 9]) {
      controller.choose({ kind: "fun", id: HIPPO_PEN });
      click(x, 6);
    }
    expect(pen.at).toEqual({ x: 8, y: 5 });
  });

  it("goes with the demolish tool, alone without a command and with the road beside it", () => {
    const { sim, controller, pen, click, sample } = setup();
    controller.choose({ kind: "fun", id: HIPPO_PEN });
    click(3, 3);
    controller.choose({ kind: "demolish", id: "" });
    controller.hover({ x: 3, y: 3 }, MODS);
    expect(sample().hint?.clearing?.kinds).toEqual([{ nameKey: "fun.hippo_pen.name", count: 1 }]);
    click(3, 3);
    expect(pen.at).toBeNull();
    expect(sim.view.commandLog).toHaveLength(0);
    pen.put({ x: 2, y: 2 });
    controller.choose({ kind: "road", id: "road_dirt" });
    click(1, 2);
    controller.choose({ kind: "demolish", id: "" });
    controller.press({ x: 1, y: 2 }, MODS);
    controller.release({ x: 2, y: 2 }, MODS);
    expect(pen.at).toBeNull();
    expect(sim.view.grid.layers.road[2 * 16 + 1]).toBe(0);
  });

  it("does not stand in the way of the town: a road goes through, and the pen gives way", () => {
    const { controller, pen, click, sim } = setup({ x: 2, y: 2 });
    expect(pen.at).toEqual({ x: 2, y: 2 });
    pen.check();
    expect(pen.at).not.toBeNull();
    controller.choose({ kind: "road", id: "road_dirt" });
    click(3, 3);
    expect(sim.view.grid.layers.road[3 * 16 + 3]).toBe(1);
    pen.check();
    expect(pen.at).toBeNull();
  });

  it("forgets a place in a save that is none", () => {
    for (const kept of [undefined, null, "x", { x: 1 }, { x: 1.5, y: 2 }, { x: -1, y: 2 }, { x: 13, y: 2 }, { x: 900, y: 2 }]) expect(setup(kept).pen.at).toBeNull();
  });
});
