// The tool ports over the real simulation, loop and bridge: a gesture becomes a command,
// the town changes, and refusals and questions reach the interface's sample.
import type { MissionDef, MissionSpec } from "@rc/content";
import { createSim, loadSim } from "@rc/sim-core";
import type { Sim } from "@rc/sim-core";
import type { SelectionRef, UiSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import type { GestureMods } from "../input/router";
import { createGameLoop } from "../loop/gameLoop";
import { createSimBridge } from "../loop/simBridge";
import { content, fakeClock, manualFrames, mapFromRows, testSim } from "../loop/testSupport";
import type { ToolPreview } from "./ports";
import ru from "../../../../packages/content/text/ru.json";
import en from "../../../../packages/content/text/en.json";
import type { TileRect } from "./ports";
import { loadContentFor } from "@rc/content";
import { createSimToolCommands, createSimTools, createSimToolWorld, explainRefusal, hiddenUnder, hintOf, outlineSides } from "./simPorts";

const PLAIN: GestureMods = { flipBend: false };

const MAP = mapFromRows("tools-test", [
  "............ff~~",
  "............ff~~",
  "............ff~~",
  "......#.....ff~~",
  "............ff~~",
  "............ff~~",
  "............ff~~",
  "............ff~~",
]);

function setup(sim: Sim = testSim(MAP), personAtPointer: () => SelectionRef | null = () => null, data = content) {
  const clock = fakeClock();
  // Paused: commands apply at once, so each gesture shows its result without a tick.
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: data.calendar.tickMs, paused: true });
  const bridge = createSimBridge({ sim, content: data, mission: data.missions[0] as MissionSpec, loop, clock });
  let sample: UiSample | null = null;
  bridge.subscribe((next) => (sample = next));
  const previews: (ToolPreview | null)[] = [];
  const pointer = { x: 640, y: 360 };
  const { controller, disconnect } = createSimTools({
    view: sim.view, content: data, loop, bridge, pointer: () => pointer, personAtPointer, onPreview: (preview) => void previews.push(preview),
  });
  const road = (x: number, y: number): number => sim.view.grid.layers.road[y * sim.view.grid.width + x] ?? 0;
  const occupant = (x: number, y: number): number => sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1;
  const drag = (x0: number, y0: number, x1: number, y1: number, mods = PLAIN): void => {
    controller.press({ x: x0, y: y0 }, mods);
    controller.drag({ x: x1, y: y1 }, mods);
    controller.release({ x: x1, y: y1 }, mods);
  };
  return {
    sim, loop, bridge, controller, disconnect, previews, pointer, road, occupant, drag,
    sample: (): UiSample => sample as unknown as UiSample,
    preview: (): ToolPreview | null => previews[previews.length - 1] ?? null,
  };
}

describe("tool world over the simulation view", () => {
  it("reads building and road facts from content", () => {
    const { sim } = setup();
    const world = createSimToolWorld(sim.view, content);
    const lot = content.buildings.find((kind) => kind.id === "house_lot");
    const plot = content.buildings.find((kind) => kind.id === "flood_plot");
    expect(world.building("house_lot")).toEqual({ nameKey: "building.house_lot.name", w: lot?.w, h: lot?.h, cost: lot?.cost, drawn: null, byRectangle: true, turns: false });
    expect(world.building("flood_plot")?.drawn).toEqual({ minSide: plot?.plot?.minSide, maxSide: plot?.plot?.maxSide, costPerTile: plot?.plot?.costPerTile });
    expect(world.building("well")).toMatchObject({ drawn: null, byRectangle: false, turns: true });
    expect(world.building("flood_plot")?.turns).toBe(false);
    expect(world.road("road_dirt")).toEqual({ nameKey: "road.road_dirt.name", cost: content.roads[0]?.cost });
    expect(world.building("nothing")).toBeNull();
    expect(world.road("nothing")).toBeNull();
    // A sandbox city has no purse: nothing is too expensive.
    expect(sim.view.city().sandbox).toBe(true);
    expect(world.spendable("well")).toBeNull();
  });

  it("judges a road tile by the layers the core reads, with the core's reason codes", () => {
    const { sim, loop } = setup();
    const world = createSimToolWorld(sim.view, content);
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 2, y: 2 });
    expect(world.checkRoadTile("road_dirt", 1, 1)).toBeNull();
    expect(world.checkRoadTile("road_dirt", 6, 3)).toBe("reject.road.terrain"); // rock
    expect(world.checkRoadTile("road_dirt", 15, 0)).toBe("reject.road.terrain"); // river
    expect(world.checkRoadTile("road_dirt", 2, 2)).toBe("reject.road.occupied");
    expect(world.checkRoadTile("road_dirt", -1, 0)).toBe("reject.place.outOfBounds");
    expect(world.checkRoadTile("nothing", 1, 1)).toBe("reject.content.unknownRoad");
    // The same answers as the core gives when the command is applied.
    for (const [x, y] of [[6, 3], [2, 2]] as const) {
      const before = sim.view.commandLog.length;
      loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [x, y] });
      expect(sim.view.commandLog.length, `${x},${y}`).toBe(before);
    }
  });

  it("asks the core's own check for buildings, and says what a click selects", () => {
    const { sim, loop } = setup();
    const world = createSimToolWorld(sim.view, content);
    expect(world.checkBuilding("well", 6, 3)).toBe(sim.view.canPlaceBuilding("well", 6, 3));
    expect(world.checkBuilding("well", 6, 3)).not.toBeNull();
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 2, y: 2 });
    expect(world.thingAt({ x: 2, y: 2 })).toEqual({ kind: "building", id: sim.view.grid.layers.occupant[2 * 16 + 2] });
    expect(world.thingAt({ x: 3, y: 2 })).toEqual({ kind: "tile", x: 3, y: 2 });
  });

  it("counts what a demolish would remove and pay back; an empty house is not lived in", () => {
    const { sim, loop } = setup();
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [0, 2, 1, 2, 2, 2, 3, 2, 4, 2, 5, 2] });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 1, y: 0 });
    loop.enqueue({ kind: "placeBuilding", building: "watch_post", x: 4, y: 3 });
    expect(sim.view.buildings.count).toBe(2);
    const world = createSimToolWorld(sim.view, content);
    // The lot covers four tiles and is one building.
    expect(world.demolishCount({ x: 0, y: 0, w: 6, h: 4 })).toMatchObject({
      reason: null, buildings: 2, roadTiles: 6, occupiedHouses: 0, refund: sim.view.canDemolish(0, 0, 5, 3).refund,
    });
    expect(world.demolishCount({ x: 4, y: 2, w: 9, h: 9 })).toMatchObject({ buildings: 1, roadTiles: 2, occupiedHouses: 0 });
    expect(world.demolishCount({ x: 8, y: 5, w: 2, h: 2 })).toMatchObject({ buildings: 0, roadTiles: 0 });
  });

  it("builds one command for a gesture", () => {
    const commands = createSimToolCommands();
    expect(commands.demolish({ x: 2, y: 3, w: 4, h: 2 })).toEqual({ kind: "demolishArea", x0: 2, y0: 3, x1: 5, y1: 4 });
    expect(commands.placeLots("house_lot", [{ x: 0, y: 0 }, { x: 2, y: 0 }], { x: 0, y: 0, w: 4, h: 2 })).toEqual([
      { kind: "placeLots", building: "house_lot", x0: 0, y0: 0, x1: 3, y1: 1 },
    ]);
    expect(commands.placePlot("flood_plot", { x: 1, y: 0, w: 2, h: 3 })).toEqual({ kind: "placePlot", building: "flood_plot", x0: 1, y0: 0, x1: 2, y1: 2 });
    expect(commands.undo({ kind: "building", id: "well", nameKey: "building.well.name", pieces: [], path: [] })).toEqual([{ kind: "undoLastPlacement" }]);
  });
});

describe("tools joined to the loop and the bridge", () => {
  it("lays a road from a dock choice and a drag, and shows the tool in the interface's sample", () => {
    const { bridge, controller, road, sample, preview } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    expect(sample().tool).toEqual({ choice: { kind: "road", id: "road_dirt" } });
    controller.press({ x: 1, y: 1 }, PLAIN);
    controller.drag({ x: 4, y: 3 }, PLAIN);
    expect(preview()).toMatchObject({ valid: true, cost: 6 * (content.roads[0]?.cost ?? 0) });
    controller.release({ x: 4, y: 3 }, PLAIN);
    expect([road(1, 1), road(2, 1), road(4, 1), road(4, 2), road(4, 3), road(1, 2)]).toEqual([1, 1, 1, 1, 1, 0]);
    expect(sample().tool).toEqual({ choice: { kind: "road", id: "road_dirt" } });
    expect(sample().refusal).toBeNull();
    // The chip takes the whole road back, once.
    expect(sample().undo?.nameKey).toBe("road.road_dirt.name");
    bridge.undoLast?.();
    expect([road(1, 1), road(4, 1), road(4, 3)]).toEqual([0, 0, 0]);
    expect(sample().undo).toBeNull();
  });

  it("shows a blocked road at the pointer with the reason, and lays nothing", () => {
    const { bridge, drag, road, sample, pointer } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    pointer.x = 500;
    pointer.y = 220;
    drag(4, 3, 8, 3);
    expect(sample().refusal).toMatchObject({ reasonKey: "reject.road.terrain", x: 500, y: 220 });
    expect(road(4, 3)).toBe(0);
    expect(sample().tool).toEqual({ choice: { kind: "road", id: "road_dirt" } });
  });

  it("places lots by rectangle and one building by click, through the core's own check", () => {
    const { sim, bridge, controller, drag, occupant, sample } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(0, 2, 7, 2);
    bridge.chooseTool?.({ kind: "building", id: "house_lot" });
    expect(controller.tool).toEqual({ kind: "lots", id: "house_lot" });
    drag(0, 0, 5, 1);
    expect(sim.view.buildings.count).toBe(3);
    expect([occupant(0, 0), occupant(2, 0), occupant(4, 0)].every((id) => id >= 0)).toBe(true);
    bridge.chooseTool?.({ kind: "building", id: "watch_post" });
    controller.hover({ x: 3, y: 3 }, PLAIN);
    controller.confirm();
    expect(sim.view.buildings.count).toBe(4);
    // On a tile the core refuses, its reason is what the interface shows.
    bridge.chooseTool?.({ kind: "building", id: "watch_post" });
    controller.press({ x: 3, y: 3 }, PLAIN);
    controller.release({ x: 3, y: 3 }, PLAIN);
    expect(sample().refusal?.reasonKey).toBe(sim.view.canPlaceBuilding("watch_post", 3, 3));
    expect(sim.view.buildings.count).toBe(4);
  });

  it("lays out a drawn plot on the flood plain, and gives the core's reason elsewhere", () => {
    const { bridge, controller, drag, sample, sim } = setup();
    bridge.chooseTool?.({ kind: "building", id: "flood_plot" });
    expect(controller.tool.kind).toBe("plot");
    drag(1, 5, 2, 7);
    // D-10: the core refuses the ground; the message says which ground a plot needs.
    expect(sim.view.canPlacePlot("flood_plot", 1, 5, 2, 7).reason).toBe("reject.building.terrain");
    expect(sample().refusal).toMatchObject({ reasonKey: "ui.refuse.needsGround.floodplain", reasonParams: { building: { key: "building.flood_plot.name" } } });
    expect(sim.view.buildings.count).toBe(0);
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(4, 4, 11, 4);
    bridge.chooseTool?.({ kind: "building", id: "flood_plot" });
    drag(12, 3, 13, 5);
    expect(sim.view.canPlacePlot("flood_plot", 1, 5, 2, 7).reason).not.toBeNull();
    expect(sim.view.buildings.count).toBe(1);
  });

  it("puts the verdict of the preview beside the pointer, in words", () => {
    const { sim, bridge, controller, sample } = setup();
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 2, y: 2 }, PLAIN);
    bridge.sampleNow();
    const cost = content.buildings.find((kind) => kind.id === "well")?.cost;
    expect(sample().hint).toEqual({ x: 640, y: 360, reasonKey: null, cost });
    controller.hover({ x: 6, y: 3 }, PLAIN);
    bridge.sampleNow();
    // The core says "this ground cannot carry a building"; the hint says which ground a well needs.
    expect(sim.view.canPlaceBuilding("well", 6, 3)).toBe("reject.building.terrain");
    expect(sample().hint).toMatchObject({ reasonKey: "ui.refuse.needsGround.well", reasonParams: { building: { key: "building.well.name" } } });
    bridge.chooseTool?.(null);
    bridge.sampleNow();
    expect(sample().hint).toBeNull();
    expect(hintOf(null, { x: 0, y: 0 })).toBeNull();
    const clearing = { tool: "demolish", id: "", pieces: [], cost: 0, funds: null, valid: true, reason: null, demolish: { buildings: 1, roadTiles: 0, occupiedHouses: 0, refund: 9, kinds: [{ nameKey: "building.well.name", count: 1 }], things: [], reason: null } } as unknown as ToolPreview;
    expect(hintOf(clearing, { x: 1, y: 2 })).toEqual({ x: 1, y: 2, reasonKey: null, cost: null, clearing: { kinds: [{ nameKey: "building.well.name", count: 1 }], refund: 9 } });
  });

  it("asks about one lived-in house in the singular", () => {
    const { sim, bridge, drag, sample } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(0, 2, 11, 2);
    bridge.chooseTool?.({ kind: "building", id: "house_lot" });
    drag(4, 0, 5, 1);
    for (let tick = 0; tick < 6000 && sim.view.city().population === 0; tick++) sim.step();
    expect(sim.view.city().population).toBeGreaterThan(0);
    bridge.chooseTool?.({ kind: "demolish", id: "" });
    drag(4, 0, 4, 0);
    expect(sample().confirm).toMatchObject({
      titleKey: "ui.confirm.demolish.titleOne",
      lines: [{ key: "ui.confirm.demolish.kind" }, { key: "ui.confirm.demolish.residents", params: { people: { key: "ui.status.residents", count: sim.view.city().population } } }, {}],
    });
  });

  it("demolishes after the interface's yes when many buildings would go", () => {
    const { sim, bridge, drag, sample, road } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(0, 2, 11, 2);
    bridge.chooseTool?.({ kind: "building", id: "house_lot" });
    drag(0, 0, 11, 1);
    drag(0, 3, 5, 4);
    drag(8, 3, 11, 4);
    const lots = sim.view.buildings.count;
    expect(lots).toBe(11);
    bridge.chooseTool?.({ kind: "demolish", id: "" });
    expect(sample().tool).toEqual({ choice: { kind: "demolish", id: "" } });
    // Road only: no question.
    drag(10, 2, 11, 2);
    expect(sample().confirm).toBeNull();
    expect([road(9, 2), road(10, 2), road(11, 2)]).toEqual([1, 0, 0]);
    // The whole quarter: asked first.
    drag(0, 0, 11, 4);
    expect(sample().confirm).toMatchObject({
      titleKey: "ui.confirm.demolish.title",
      lines: [{ key: "ui.confirm.demolish.buildings", params: { count: lots } }, { key: "ui.confirm.demolish.kind", params: { name: { key: "building.house_lot.name" }, count: lots } },
        { key: "ui.confirm.demolish.kind", params: { name: { key: "road.road_dirt.name" }, count: 10 } }, { key: "ui.confirm.demolish.refund" }],
    });
    expect(sim.view.buildings.count).toBe(lots);
    bridge.answerConfirm?.(false);
    expect(sample().confirm).toBeNull();
    expect(sim.view.buildings.count).toBe(lots);
    drag(0, 0, 11, 4);
    bridge.answerConfirm?.(true);
    expect(sim.view.buildings.count).toBe(0);
    expect(sample().confirm).toBeNull();
    expect(sample().tool).toEqual({ choice: { kind: "demolish", id: "" } });
    // An empty area is refused with the core's code.
    drag(9, 5, 10, 6);
    expect(sample().refusal?.reasonKey).toBe("reject.demolish.nothingThere");
  });

  it("selects by click, and demolishes the selected building from the inspector", () => {
    const { sim, loop, bridge, controller, sample, occupant } = setup();
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 5, y: 5 });
    controller.click({ x: 5, y: 5 });
    const id = occupant(5, 5);
    expect(sample().selection).toEqual({ kind: "building", id });
    bridge.inspectorAction?.({ kind: "building", id }, "demolish");
    expect(sim.view.buildings.count).toBe(0);
    controller.click({ x: 5, y: 5 });
    expect(sample().selection).toEqual({ kind: "tile", x: 5, y: 5 });
    bridge.select?.(null);
    expect(sample().selection).toBeNull();
  });

  it("opens what the person drawn under the pointer stands for, before the tile behind them", () => {
    let person: SelectionRef | null = { kind: "building", id: 42 };
    const { controller, sample } = setup(undefined, () => person);
    controller.click({ x: 5, y: 5 });
    expect(sample().selection).toEqual({ kind: "building", id: 42 });
    person = null;
    controller.click({ x: 5, y: 5 });
    expect(sample().selection).toEqual({ kind: "tile", x: 5, y: 5 });
  });

  it("rebuilds rubble from the inspector, once", () => {
    const { sim, bridge, road, occupant, drag, sample, loop } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(1, 5, 8, 5);
    expect(road(4, 5)).toBeGreaterThan(0);
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 4, y: 6 });
    // Water keeps a family there: only a house that is lived in burns.
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 6, y: 6 });
    const house = occupant(4, 6);
    for (let tick = 0; tick < 200_000 && occupant(4, 6) === house; tick++) sim.step();
    const rubble = occupant(4, 6);
    expect(rubble).not.toBe(house);
    bridge.inspectorAction?.({ kind: "building", id: rubble }, "rebuild");
    expect(bridge.inspect?.({ kind: "building", id: rubble })?.slot).toBe("house");
    expect(sample().refusal).toBeNull();
    bridge.inspectorAction?.({ kind: "building", id: rubble }, "rebuild");
    expect(sample().refusal?.reasonKey).toBe("reject.rebuild.nothingThere");
  });

  it("a goods yard's panel sets a limit, copies it to the other yards, and says it when the core refuses", async () => {
    const own = await loadContentFor("m02_clay_and_reed");
    const { sim, bridge, loop, occupant, sample } = setup(createSim(own, MAP, { ...own.missions[0], id: "tools-limits", startFunds: undefined } as unknown as MissionDef, 7), () => null, own);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [0, 4, 1, 4, 2, 4, 3, 4, 4, 4, 5, 4, 6, 4, 7, 4, 8, 4] });
    loop.enqueue({ kind: "placeBuilding", building: "goods_yard", x: 1, y: 1 });
    loop.enqueue({ kind: "placeBuilding", building: "goods_yard", x: 1, y: 5 });
    const yard = { kind: "building", id: occupant(1, 1) } as const;
    const other = { kind: "building", id: occupant(1, 5) } as const;
    const clay = own.goods.findIndex((good) => good.id === "clay");
    const rule = (of: typeof yard | typeof other) => sim.view.buildings.goodPolicy(sim.view.buildings.slotOf(of.id), clay);
    bridge.setStoreLimit?.(yard, "clay", 60);
    expect([rule(yard), rule(other)]).toEqual([{ policy: "limit", limit: 60 }, { policy: "take", limit: 0 }]);
    expect(bridge.inspect?.(yard)).toMatchObject({ store: { limits: { others: 1, differing: 1 } } });
    bridge.copyStoreLimits?.(yard);
    expect(rule(other)).toEqual({ policy: "limit", limit: 60 });
    bridge.setStoreLimit?.(yard, "clay", null);
    expect(rule(yard)).toEqual({ policy: "take", limit: 0 });
    bridge.sampleNow();
    expect(sample().refusal).toBeNull();
    bridge.setStoreLimit?.(yard, "clay", 100_000);
    bridge.sampleNow();
    expect(sample().refusal?.reasonKey).toBe("reject.policy.badLimit");
  });

  it("turns a standing building from its panel: from the heading it is seen with, a quarter or, when it is long, a half", () => {
    const { sim, bridge, occupant, loop, sample } = setup();
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [1, 5, 2, 5, 3, 5, 4, 5, 5, 5, 6, 5, 7, 5, 8, 5] });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 2, y: 6 });
    loop.enqueue({ kind: "placeBuilding", building: "granary", x: 4, y: 2 });
    loop.enqueue({ kind: "placeBuilding", building: "granary", x: 6, y: 6, turn: 1 });
    const b = sim.view.buildings;
    const turns = (x: number, y: number, times: number): number[] => {
      const id = occupant(x, y);
      return Array.from({ length: times }, () => {
        bridge.inspectorAction?.({ kind: "building", id }, "turn");
        return b.turnPlusOne[b.slotOf(id)] ?? -1;
      });
    };
    // South of its road the house looks north (2); the next quarter is east.
    expect(turns(2, 6, 5)).toEqual([4, 1, 2, 3, 4]);
    // North of the road the store looks south (0).
    expect(turns(4, 2, 3)).toEqual([3, 1, 3]);
    expect(turns(6, 6, 2)).toEqual([4, 2]);
    expect(sample().refusal).toBeNull();
    expect(occupant(8, 7)).toBe(occupant(6, 6));
  });

  it("the hint stays by the ghost while the pointer is on the turn button", () => {
    const sim = testSim(MAP);
    const loop = createGameLoop({ sim, clock: fakeClock(), scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true });
    const samples: UiSample[] = [];
    const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock: fakeClock() });
    bridge.subscribe((next) => samples.push(next));
    let at = { x: 100, y: 200 };
    const { controller } = createSimTools({ view: sim.view, content, loop, bridge, pointer: () => at });
    const hint = (): unknown => {
      bridge.sampleNow();
      return samples.at(-1)?.hint;
    };
    bridge.chooseTool?.({ kind: "building", id: "granary" });
    controller.hover({ x: 6, y: 6 }, PLAIN);
    expect(hint()).toMatchObject({ x: 100, y: 200 });
    at = { x: 700, y: 900 };
    controller.hover(null, PLAIN);
    expect(hint()).toBeNull();
    bridge.turnTool?.();
    expect(hint()).toMatchObject({ x: 100, y: 200 });
    controller.hover({ x: 6, y: 6 }, PLAIN);
    expect(hint()).toMatchObject({ x: 700, y: 900 });
  });

  it("the turned ghost has the core's verdict, marks and command", () => {
    const seen: (Uint8Array | null)[] = [];
    const sim = testSim(MAP);
    const loop = createGameLoop({ sim, clock: fakeClock(), scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true });
    const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock: fakeClock() });
    const previews: (ToolPreview | null)[] = [];
    const { controller } = createSimTools({ view: sim.view, content, loop, bridge, pointer: () => ({ x: 0, y: 0 }), onPreview: (preview) => void previews.push(preview), onMarks: (marks) => void seen.push(marks) });
    // Two rows are free above a row of posts: only a store on its side fits between it and the edge.
    for (let x = 0; x < 6; x++) loop.enqueue({ kind: "placeBuilding", building: "watch_post", x, y: 2 });
    bridge.chooseTool?.({ kind: "building", id: "granary" });
    controller.hover({ x: 1, y: 0 }, PLAIN);
    expect(previews.at(-1)).toMatchObject({ valid: false, reason: "reject.building.occupied" });
    expect(seen.at(-1)?.[1]).toBe(0);
    const sets = seen.length;
    bridge.turnTool?.();
    const preview = previews.at(-1);
    expect(preview).toMatchObject({ turn: 1, pieces: [{ w: 3, h: 2 }], reason: null });
    expect(seen).toHaveLength(sets + 1);
    expect(seen.at(-1)?.[1]).toBeGreaterThan(0);
    bridge.turnTool?.();
    expect(seen).toHaveLength(sets + 2);
    expect(previews.at(-1)?.valid).toBe(false);
    bridge.turnTool?.();
    controller.confirm();
    const b = sim.view.buildings;
    const slot = b.slotOf(sim.view.grid.layers.occupant[1] ?? -1);
    expect([b.w[slot], b.h[slot], b.turnPlusOne[slot]]).toEqual([3, 2, 4]);
    // Put away and taken again: the marks are those of the store as it is.
    controller.choose(null);
    bridge.chooseTool?.({ kind: "building", id: "granary" });
    expect(seen.at(-1)?.[1]).toBe(0);
    expect(controller.turn).toBeNull();
  });

  it("checks the ghost again when the town changes, and stops when disconnected", () => {
    const { loop, bridge, controller, preview, disconnect, previews } = setup();
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 5, y: 5 }, PLAIN);
    expect(preview()?.valid).toBe(true);
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 5, y: 5 });
    expect(preview()).toMatchObject({ valid: false, reason: "reject.building.occupied" });
    disconnect();
    const count = previews.length;
    loop.enqueue({ kind: "demolishArea", x0: 5, y0: 5, x1: 5, y1: 5 });
    expect(previews.length).toBe(count);
  });
});

describe("tools and a purse that may go into debt (FR-ECON-06)", () => {
  const LIMIT = content.economy.debtLimit;
  const WELL = content.buildings.find((kind) => kind.id === "well")?.cost ?? 0;
  const purse = (funds: number): Sim => createSim(content, MAP, { id: "tools-purse", startFunds: funds } as MissionDef, 7);
  const unmetOf = (sample: UiSample, id: string): readonly unknown[] =>
    sample.build?.categories.flatMap((category) => category.entries).find((entry) => entry.choice.id === id)?.unmet ?? [];

  it("lets the player build with an empty purse: what may be spent is the purse plus the debt the Council allows", () => {
    const { sim, loop, bridge, controller, preview, sample } = setup(purse(5));
    expect(createSimToolWorld(sim.view, content).spendable("well")).toBe(5 - LIMIT);
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 10, y: 5 }, PLAIN);
    expect(preview()).toMatchObject({ valid: true, reason: null, cost: WELL });
    expect(unmetOf(sample(), "well")).toEqual([]);
    controller.press({ x: 10, y: 5 }, PLAIN);
    controller.release({ x: 10, y: 5 }, PLAIN);
    expect([sim.view.funds, sim.view.city().fundsState]).toEqual([5 - WELL, "funds.debt"]);
    // The next tick brings the Council's one rescue gift.
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 9, y: 5 });
    sim.step();
    expect(sim.view.funds).toBe(5 - 2 * WELL + content.economy.rescueGift);
  });

  it("refuses at the debt limit, saying how many rings are missing, in the preview and in the dock", () => {
    const doc = purse(5).serialize();
    const { bridge, controller, preview, sample } = setup(loadSim(content, { ...doc, city: { ...doc.city, funds: LIMIT + WELL - 1, rescueGiftSent: 1 } }));
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 10, y: 5 }, PLAIN);
    expect(preview()).toMatchObject({ valid: false, reason: "ui.refuse.cannotAfford", reasonParams: { missing: 1 } });
    expect(unmetOf(sample(), "well")).toEqual([{ key: "ui.tray.unmet.funds", params: { missing: 1 } }]);
    const { preview: enough, controller: other, bridge: otherBridge } = setup(loadSim(content, { ...doc, city: { ...doc.city, funds: LIMIT + WELL, rescueGiftSent: 1 } }));
    otherBridge.chooseTool?.({ kind: "building", id: "well" });
    other.hover({ x: 10, y: 5 }, PLAIN);
    expect(enough()).toMatchObject({ valid: true, reason: null });
  });
});

describe("what the demolish tool highlights", () => {
  /** A road along row 2 with a lot above it and a watch post below, and the tool in hand. */
  function street() {
    const town = setup();
    const { loop, bridge } = town;
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [0, 2, 1, 2, 2, 2, 3, 2, 4, 2, 5, 2] });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 1, y: 0 });
    loop.enqueue({ kind: "placeBuilding", building: "watch_post", x: 4, y: 3 });
    bridge.chooseTool?.({ kind: "demolish", id: "" });
    return { ...town, things: () => town.preview()?.demolish?.things ?? [] };
  }

  it("a tile selects the whole building on it, one road tile, or nothing", () => {
    const { controller, things, occupant, preview } = street();
    const lot = { building: occupant(1, 0), x: 1, y: 0, w: 2, h: 2 };
    for (const [x, y] of [[1, 0], [2, 0], [1, 1], [2, 1]] as const) {
      controller.hover({ x, y }, PLAIN);
      expect(things(), `${x},${y}`).toEqual([lot]);
      expect(preview()?.demolish?.kinds).toEqual([{ nameKey: "building.house_lot.name", count: 1 }]);
    }
    controller.hover({ x: 3, y: 2 }, PLAIN);
    expect(things()).toEqual([{ building: -1, x: 3, y: 2, w: 1, h: 1 }]);
    controller.hover({ x: 9, y: 6 }, PLAIN);
    expect(things()).toEqual([]);
    expect(preview()).toMatchObject({ valid: false, reason: "reject.demolish.nothingThere" });
  });

  it("a rectangle selects exactly what the core then removes, also what it only clips", () => {
    const { sim, controller, things, preview, occupant } = street();
    controller.press({ x: 2, y: 1 }, PLAIN);
    controller.drag({ x: 4, y: 3 }, PLAIN);
    const seen = things();
    expect(seen.map((thing) => thing.building)).toEqual([occupant(1, 0), -1, -1, -1, occupant(4, 3)]);
    expect(preview()?.demolish?.kinds.map((kind) => [kind.nameKey, kind.count])).toEqual(
      content.buildings.filter((kind) => ["house_lot", "watch_post"].includes(kind.id)).map((kind): [string, number] => [kind.nameKey, 1]).concat([["road.road_dirt.name", 3]]),
    );
    const roadTiles = (): number => Array.from(sim.view.grid.layers.road).filter((value) => value !== 0).length;
    const roads = roadTiles();
    controller.release({ x: 4, y: 3 }, PLAIN);
    expect(sim.view.buildings.count).toBe(0);
    expect(roadTiles()).toBe(roads - 3);
  });

  it("selects a drawn plot as a whole", () => {
    const { loop, controller, things } = street();
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [6, 2, 7, 2, 8, 2, 9, 2, 10, 2, 11, 2] });
    loop.enqueue({ kind: "placePlot", building: "flood_plot", x0: 12, y0: 1, x1: 13, y1: 3 });
    controller.hover({ x: 13, y: 3 }, PLAIN);
    expect(things()).toMatchObject([{ x: 12, y: 1, w: 2, h: 3 }]);
  });

  it("nothing stays highlighted off the map, after Escape or with another tool", () => {
    const { bridge, controller, preview, things } = street();
    const lit = (): void => {
      controller.hover({ x: 1, y: 0 }, PLAIN);
      expect(things()).toHaveLength(1);
    };
    lit();
    controller.hover(null, PLAIN);
    expect(preview()).toBeNull();
    lit();
    expect(controller.cancel()).toBe(true);
    expect(preview()).toBeNull();
    bridge.chooseTool?.({ kind: "demolish", id: "" });
    lit();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    expect(things()).toEqual([]);
    expect(preview()?.tool).toBe("road");
  });

  it("nothing stays highlighted after a demolish", () => {
    const { controller, preview, things, drag } = street();
    drag(1, 0, 1, 0);
    expect(things()).toEqual([]);
    // Nothing is said about the tile that was just cleared until the pointer leaves it (D-6).
    expect(preview()).toBeNull();
    controller.hover({ x: 1, y: 1 }, PLAIN);
    controller.hover({ x: 1, y: 0 }, PLAIN);
    expect(preview()?.valid).toBe(false);
    expect(controller.tool.kind).toBe("demolish");
    controller.cancel();
    expect(preview()).toBeNull();
  });

  it("nothing stays highlighted after an undo, or when the town is opened anew", () => {
    const { sim, loop, bridge, controller, things } = street();
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.press({ x: 8, y: 5 }, PLAIN);
    controller.release({ x: 8, y: 5 }, PLAIN);
    bridge.chooseTool?.({ kind: "demolish", id: "" });
    controller.hover({ x: 8, y: 5 }, PLAIN);
    expect(things()).toHaveLength(1);
    bridge.undoLast?.();
    expect(sim.view.buildings.count).toBe(2);
    expect(things()).toEqual([]);
    controller.hover({ x: 1, y: 0 }, PLAIN);
    const drawn: (ToolPreview | null)[] = [];
    const again = createSimTools({ view: sim.view, content, loop, bridge, pointer: () => ({ x: 0, y: 0 }), onPreview: (preview) => void drawn.push(preview) });
    again.controller.refresh();
    expect(drawn).toEqual([null]);
  });
});

describe("what the first-time player found (docs/playtest/browser-round-1/first-time-player.md)", () => {
  const catalogues: readonly Readonly<Record<string, string>>[] = [ru, en];
  const granaryCost = content.buildings.find((kind) => kind.id === "granary")?.cost;

  it("D-1: a granary beside a road shows only the price; one a few tiles off brings the missing path along, at one price, and one undo takes both back (D_no_traps_in_building)", () => {
    const { bridge, controller, sample, sim, drag, preview, road } = setup();
    const roadCost = content.roads[0]?.cost ?? 0;
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(1, 4, 10, 4);
    bridge.chooseTool?.({ kind: "building", id: "granary" });
    controller.hover({ x: 3, y: 5 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toEqual({ x: 640, y: 360, reasonKey: null, cost: granaryCost });
    // One free row between the granary and the road.
    controller.hover({ x: 3, y: 0 }, PLAIN);
    bridge.sampleNow();
    expect(preview()?.ownPath).toEqual({ road: "road_dirt", tiles: [{ x: 3, y: 3 }], cost: roadCost });
    expect(sample().hint).toEqual({
      x: 640, y: 360, reasonKey: null, cost: (granaryCost ?? 0) + roadCost,
      noteKey: "ui.hint.ownPath", noteParams: { path: { key: "ui.hint.ownPath.tiles", count: 1 }, rings: { key: "ui.status.rings", count: roadCost } },
    });
    const before = Array.from(sim.view.grid.layers.road);
    controller.press({ x: 3, y: 0 }, PLAIN);
    controller.release({ x: 3, y: 0 }, PLAIN);
    const slot = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[3] ?? -1);
    expect(road(3, 3)).not.toBe(0);
    expect(sim.view.buildings.hasRoadAccess(slot)).toBe(true);
    expect(sim.view.buildings.report(slot)).not.toBe("report.noRoad");
    expect(sample().refusal).toBeNull();
    bridge.undoLast?.();
    expect(sim.view.grid.layers.occupant[3]).toBe(-1);
    expect(Array.from(sim.view.grid.layers.road)).toEqual(before);
  });

  it("where no short path reaches a road the granary shows its price AND the warning with the remedy, and may still be placed (PRD FR-ROAD-03)", () => {
    const { bridge, controller, sample, sim } = setup();
    bridge.chooseTool?.({ kind: "building", id: "granary" });
    controller.hover({ x: 3, y: 0 }, PLAIN);
    bridge.sampleNow();
    expect(sim.view.canPlaceBuilding("granary", 3, 0)).toBeNull();
    expect(sample().hint).toEqual({
      x: 640, y: 360, reasonKey: null, cost: granaryCost,
      warningKey: "warn.building.noRoadBeside", warningParams: { building: { key: "building.granary.name" } },
    });
    for (const catalogue of catalogues) expect(catalogue["warn.building.noRoadBeside"]).toContain("{building}");
    controller.press({ x: 3, y: 0 }, PLAIN);
    controller.release({ x: 3, y: 0 }, PLAIN);
    const slot = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[3] ?? -1);
    expect(sim.view.buildings.report(slot)).toBe("report.noRoad");
    expect(sample().refusal).toBeNull();
  });

  it("the path goes round what stands in its way, never through it, and no farther than the tunable says", () => {
    const { sim, bridge, drag } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(0, 6, 10, 6);
    const world = createSimToolWorld(sim.view, content);
    const house = { x: 4, y: 2, w: 1, h: 1 };
    expect(world.pathToRoad?.(house, 4)?.tiles).toEqual([{ x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }]);
    expect(world.pathToRoad?.(house, 2)).toBeNull();
    // A well on the straight way: one step aside, and one more tile.
    bridge.chooseTool?.({ kind: "building", id: "well" });
    drag(4, 4, 4, 4);
    if (sim.view.grid.layers.occupant[4 * sim.view.grid.width + 4] !== -1) {
      const round = world.pathToRoad?.(house, 6)?.tiles ?? [];
      expect(round.some(({ x, y }) => x === 4 && y === 4)).toBe(false);
      expect(round.length).toBeGreaterThan(3);
    }
  });

  it("D-10: 'too far from a road' says how near is near enough for this kind, in both languages", () => {
    const { bridge, controller, sample, sim, drag } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(1, 7, 10, 7);
    bridge.chooseTool?.({ kind: "building", id: "house_lot" });
    controller.hover({ x: 3, y: 1 }, PLAIN);
    bridge.sampleNow();
    const reach = content.buildings.find((kind) => kind.id === "house_lot")?.roadDistance;
    expect(sim.view.canPlaceBuilding("house_lot", 3, 1)).toBe("reject.building.tooFarFromRoad");
    expect(sample().hint).toMatchObject({
      reasonKey: "ui.refuse.tooFarFromRoad", reasonParams: { building: { key: "building.house_lot.name" }, reach: { key: "guide.span.tiles", count: reach } },
    });
    // The click says the same as the hint.
    controller.press({ x: 3, y: 1 }, PLAIN);
    controller.release({ x: 3, y: 1 }, PLAIN);
    expect(sample().refusal).toMatchObject({ reasonKey: "ui.refuse.tooFarFromRoad", reasonParams: { reach: { key: "guide.span.tiles", count: reach } } });
    for (const catalogue of catalogues) {
      expect(catalogue["ui.refuse.tooFarFromRoad"]).toContain("{reach}");
      expect(catalogue["ui.refuse.needsGround.floodplain"]).toContain("{building}");
      expect(catalogue["ui.refuse.needsGround.land"]).toContain("{building}");
    }
    // Reasons that need no facts, and reasons without a known kind, pass unchanged.
    expect(explainRefusal(content, "house_lot", "reject.building.occupied")).toEqual({ key: "reject.building.occupied" });
    expect(explainRefusal(content, "", "reject.building.terrain", { a: 1 })).toEqual({ key: "reject.building.terrain", params: { a: 1 } });
    expect(explainRefusal(content, "granary", "reject.building.terrain").key).toBe("ui.refuse.needsGround.land");
    // Where to go, not only where not (the owner's session on a phone): every refusal about the ground ends with the sentence that points at the marks.
    const here = { key: "ui.marks.where.here" };
    expect(explainRefusal(content, "well", "reject.building.terrain")).toEqual({ key: "ui.refuse.needsGround.well", params: { building: { key: "building.well.name" }, where: here } });
    expect(explainRefusal(content, "well", "reject.building.groundwater", undefined, "ui.marks.where.upLeft")).toEqual({ key: "ui.refuse.groundwater", params: { building: { key: "building.well.name" }, where: { key: "ui.marks.where.upLeft" } } });
    expect(explainRefusal(content, "granary", "reject.building.uneven")).toEqual({ key: "ui.refuse.uneven.building", params: { building: { key: "building.granary.name" }, where: here } });
    expect(explainRefusal(content, "flood_plot", "reject.building.uneven")).toEqual({ key: "ui.refuse.uneven.plot" });
    for (const [catalogue, word] of [[en, "marked on the ground"], [ru, "отмечено на земле"]] as const) {
      const texts = catalogue as Record<string, string>;
      for (const key of ["ui.refuse.needsGround.land", "ui.refuse.needsGround.floodplain", "ui.refuse.needsGround.well", "ui.refuse.uneven.building", "ui.refuse.groundwater"]) expect(texts[key], key).toContain("{where}");
      for (const side of ["here", "up", "down", "left", "right", "upLeft", "upRight", "downLeft", "downRight"]) expect(texts[`ui.marks.where.${side}`], side).toContain(word);
      expect(texts["ui.marks.where.none"]).toBeDefined();
    }
  });

  it("D-6: after a successful placement nothing is said at the pointer until it moves to another tile", () => {
    const { bridge, controller, sample, sim, drag } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(1, 4, 8, 4);
    bridge.sampleNow();
    // The old hint here: "such a road is already here", in the refusal's red, at the end of the road just laid.
    expect(sample().hint).toBeNull();
    controller.hover({ x: 8, y: 4 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toBeNull();
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 2, y: 2 }, PLAIN);
    controller.press({ x: 2, y: 2 }, PLAIN);
    controller.release({ x: 2, y: 2 }, PLAIN);
    bridge.sampleNow();
    expect(sim.view.buildings.count).toBe(1);
    // The old hint here: "something already stands here".
    expect(sample().hint).toBeNull();
    expect(sample().refusal).toBeNull();
    controller.hover({ x: 3, y: 2 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toMatchObject({ reasonKey: null });
    controller.hover({ x: 2, y: 2 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toMatchObject({ reasonKey: "reject.building.occupied" });
  });

  it("D-11: a refusal goes when the pointer moves to another tile, and when the next placement succeeds", () => {
    const { bridge, controller, sample } = setup();
    bridge.chooseTool?.({ kind: "building", id: "well" });
    const click = (x: number, y: number): void => {
      controller.hover({ x, y }, PLAIN);
      controller.press({ x, y }, PLAIN);
      controller.release({ x, y }, PLAIN);
    };
    click(6, 3); // the rock
    expect(sample().refusal).toMatchObject({ reasonKey: "ui.refuse.needsGround.well" });
    // Resting on the tile keeps it; the next tile takes it away.
    controller.hover({ x: 6, y: 3 }, PLAIN);
    expect(sample().refusal).not.toBeNull();
    controller.hover({ x: 7, y: 3 }, PLAIN);
    expect(sample().refusal).toBeNull();
    click(6, 3);
    expect(sample().refusal).not.toBeNull();
    click(2, 2);
    expect(sample().refusal).toBeNull();
  });

  it("D-8: a click on the waymark of the valley's entry, or on its ring, selects the entry", () => {
    const { controller, sample, sim } = setup();
    const width = sim.view.grid.width;
    const entry = { x: sim.view.entryTile % width, y: Math.floor(sim.view.entryTile / width) };
    expect(sim.view.entryTile).toBeGreaterThanOrEqual(0);
    controller.click(entry);
    expect(sample().selection).toEqual({ kind: "tile", ...entry });
    const beside = { x: entry.x + (entry.x + 1 < width ? 1 : -1), y: entry.y };
    controller.click(beside);
    expect(sample().selection).toEqual({ kind: "tile", ...entry });
    const far = { x: entry.x + (entry.x + 4 < width ? 4 : -4), y: entry.y };
    controller.click(far);
    expect(sample().selection).toEqual({ kind: "tile", ...far });
  });

  it("D-9: the ground the wells serve is handed to the renderer while a well or a house lot is in hand and while a well is selected", () => {
    const sim = testSim(MAP);
    const clock = fakeClock();
    const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true });
    const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock });
    const reaches: (readonly TileRect[] | null)[] = [];
    const { controller } = createSimTools({ view: sim.view, content, loop, bridge, pointer: () => ({ x: 0, y: 0 }), onReach: (rects) => void reaches.push(rects) });
    const last = (): readonly TileRect[] | null => reaches[reaches.length - 1] ?? null;
    const radius = content.buildings.find((kind) => kind.id === "well")?.water?.radius ?? 0;
    expect(reaches).toEqual([]);
    // A well in hand: the ghost's own reach follows the pointer.
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 8, y: 4 }, PLAIN);
    expect(last()).toEqual([sim.view.reachAt("well", 8, 4)]);
    expect(last()?.[0]).toMatchObject({ x: 8 - radius, w: Math.min(sim.view.grid.width - 1, 8 + radius) - (8 - radius) + 1 });
    controller.press({ x: 8, y: 4 }, PLAIN);
    controller.release({ x: 8, y: 4 }, PLAIN);
    const well = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[4 * sim.view.grid.width + 8] ?? -1);
    expect(well).toBeGreaterThanOrEqual(0);
    // The well that stands, and the next ghost elsewhere.
    controller.hover({ x: 2, y: 1 }, PLAIN);
    expect(last()).toEqual([sim.view.buildings.reach(well), sim.view.reachAt("well", 2, 1)]);
    // A house lot in hand: the wells that stand, so that the lot can be put where water is.
    bridge.chooseTool?.({ kind: "building", id: "house_lot" });
    controller.hover({ x: 2, y: 1 }, PLAIN);
    expect(last()).toEqual([sim.view.buildings.reach(well)]);
    // Another tool, or none: no wash.
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    expect(last()).toBeNull();
    bridge.chooseTool?.(null);
    expect(last()).toBeNull();
    // The well selected: its reach; something else selected: none.
    controller.click({ x: 8, y: 4 });
    expect(last()).toEqual([sim.view.buildings.reach(well)]);
    controller.click({ x: 1, y: 6 });
    expect(last()).toBeNull();
    // Demolished while selected: the wash goes with it.
    controller.click({ x: 8, y: 4 });
    expect(last()).not.toBeNull();
    loop.enqueue({ kind: "demolishArea", x0: 8, y0: 4, x1: 8, y1: 4 });
    loop.frame();
    expect(last()).toBeNull();
  });
});

describe("where the tool in hand may stand, marked on the ground (decision D_food_and_fields)", () => {
  const start = (): { sim: Sim; bridge: ReturnType<typeof createSimBridge>; controller: ReturnType<typeof createSimTools>["controller"]; loop: ReturnType<typeof createGameLoop>; told: (Uint8Array | null)[] } => {
    const sim = testSim(MAP);
    const clock = fakeClock();
    const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true });
    const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock });
    const told: (Uint8Array | null)[] = [];
    const { controller } = createSimTools({ view: sim.view, content, loop, bridge, pointer: () => ({ x: 0, y: 0 }), onMarks: (marks) => void told.push(marks) });
    return { sim, bridge, controller, loop, told };
  };

  it("taking a building, lots or a plot marks the ground once; a road, the pointer and no tool mark nothing; the marks follow the town", () => {
    const { sim, bridge, controller, told } = start();
    const width = sim.view.grid.width;
    const last = (): Uint8Array | null => told[told.length - 1] ?? null;
    expect(told).toEqual([]);
    bridge.chooseTool?.({ kind: "building", id: "well" });
    expect(told).toHaveLength(1);
    // The core's own answer: every tile it would take a well on, and no other.
    for (let y = 0; y < sim.view.grid.height; y++) {
      for (let x = 0; x < width; x++) expect((last()?.[y * width + x] ?? 0) > 0, `${String(x)},${String(y)}`).toBe(sim.view.canPlaceBuilding("well", x, y) === null);
    }
    // Moving the pointer asks nothing again.
    controller.hover({ x: 8, y: 4 }, PLAIN);
    controller.hover({ x: 9, y: 4 }, PLAIN);
    expect(told).toHaveLength(1);
    // A well placed: its tile takes no second one, and the marks say so.
    controller.press({ x: 8, y: 4 }, PLAIN);
    controller.release({ x: 8, y: 4 }, PLAIN);
    expect(sim.view.canPlaceBuilding("well", 8, 4)).toBe("reject.building.occupied");
    expect(told.length).toBeGreaterThan(1);
    expect(last()?.[4 * width + 8]).toBe(0);
    expect(last()?.[4 * width + 9]).toBeGreaterThan(0);
    // Another kind: its own marks. The plot's lie on the plain only.
    const before = told.length;
    bridge.chooseTool?.({ kind: "building", id: "flood_plot" });
    expect(told).toHaveLength(before + 1);
    expect(last()?.[4 * width + 9]).toBe(0);
    expect(last()?.[4 * width + 12]).toBeGreaterThan(0);
    // A road, clearing, the pointer: none.
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    expect(last()).toBeNull();
    bridge.chooseTool?.({ kind: "building", id: "house_lot" });
    expect(last()).not.toBeNull();
    bridge.chooseTool?.(null);
    expect(last()).toBeNull();
  });
  it("a refusal about the ground says where the marked ground lies: on screen, or beyond which edge of it", () => {
    const sim = testSim(MAP);
    const clock = fakeClock();
    const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true });
    const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock });
    let sample: UiSample | null = null;
    bridge.subscribe((next) => (sample = next));
    const read = (): UiSample => sample as unknown as UiSample;
    // A view that shows the columns from `first` on: a tile west of it is beyond the left edge.
    let first = 0;
    const { controller } = createSimTools({
      view: sim.view, content, loop, bridge, pointer: () => ({ x: 0, y: 0 }), onMarks: () => undefined,
      whereOnScreen: (x, y) => ({ x: (x - first + 0.5) / 8, y: (y + 0.5) / 8 }),
    });
    const tap = (x: number, y: number): void => {
      controller.hover({ x, y }, PLAIN);
      controller.press({ x, y }, PLAIN);
      controller.release({ x, y }, PLAIN);
    };
    bridge.chooseTool?.({ kind: "building", id: "well" });
    // On the plain, with dry ground in view beside it.
    first = 6;
    tap(12, 3);
    expect(read().refusal).toMatchObject({ reasonKey: "ui.refuse.needsGround.well", reasonParams: { where: { key: "ui.marks.where.here" } } });
    // The same tap with the view moved over the river: the nearest ground for a well is beyond the left edge.
    first = 12;
    tap(13, 3);
    expect(read().refusal).toMatchObject({ reasonKey: "ui.refuse.needsGround.well", reasonParams: { where: { key: "ui.marks.where.left" } } });
    // The hint under a resting pointer says the same.
    controller.hover({ x: 12, y: 5 }, PLAIN);
    bridge.sampleNow();
    expect(read().hint).toMatchObject({ reasonKey: "ui.refuse.needsGround.well", reasonParams: { where: { key: "ui.marks.where.left" } } });
    // A plot held over dry land west of the plain: the plain is beyond the right edge of a view of the first columns.
    bridge.chooseTool?.({ kind: "building", id: "flood_plot" });
    first = 0;
    controller.hover({ x: 2, y: 2 }, PLAIN);
    bridge.sampleNow();
    expect(read().hint).toMatchObject({ reasonKey: "ui.refuse.needsGround.floodplain", reasonParams: { where: { key: "ui.marks.where.right" } } });
    // With the view moved so that some of the plain is on screen, the sentence names no side, however far the pointer is from it.
    first = 6;
    controller.hover({ x: 3, y: 2 }, PLAIN);
    bridge.sampleNow();
    expect(read().hint).toMatchObject({ reasonKey: "ui.refuse.needsGround.floodplain", reasonParams: { where: { key: "ui.marks.where.here" } } });
  });
  it("browser round 2, evening builder D-1: house lots where no well can ever reach are priced with a warning, not with the price alone", () => {
    // Dry land 26 tiles wide beside the plain: groundwater lies near the plain only, and a well's water goes a few tiles.
    const wide = createSim(content, mapFromRows("tools-wide", Array.from({ length: 8 }, () => `${".".repeat(26)}ffff~~`)), { id: "tools-wide", startFunds: 3000 } as MissionDef, 7);
    const { bridge, controller, sample, drag } = setup(wide);
    const reach = { key: "guide.span.tiles", count: content.buildings.find((kind) => kind.id === "well")?.water?.radius };
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(0, 4, 25, 4);
    bridge.chooseTool?.({ kind: "building", id: "house_lot" });
    // Far from the plain: one lot, then a row of three.
    controller.hover({ x: 2, y: 2 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toMatchObject({ reasonKey: null, warningKey: "ui.hint.lot.noWell", warningParams: { reach } });
    // Near the plain: the price alone.
    controller.hover({ x: 22, y: 2 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint?.reasonKey).toBeNull();
    expect(sample().hint).not.toHaveProperty("warningKey");
    controller.hover({ x: 2, y: 2 }, PLAIN);
    controller.press({ x: 2, y: 2 }, PLAIN);
    controller.drag({ x: 7, y: 3 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toMatchObject({ reasonKey: null, warningKey: "ui.hint.lot.noWell.some", warningParams: { count: 3, total: 3, reach } });
    for (const texts of [ru, en] as Record<string, string>[]) {
      expect(texts["ui.hint.lot.noWell"]).toContain("{reach}");
      expect(texts["ui.hint.lot.noWell.some"]).toContain("{count}");
    }
  });
});

describe("the price on debt and the flood under a plot, at the pointer (browser round 1: efficiency player D-2, evening builder D-1)", () => {
  /** A city held to a purse of `funds` rings. */
  const purseTown = (funds: number): Sim => createSim(content, MAP, { id: "tools-purse", startFunds: funds } as MissionDef, 7);

  it("a price that the purse covers shows no word of debt; one that takes it below zero says what the town would owe and what is left to the limit", () => {
    const { controller, bridge, sample } = setup(purseTown(25));
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 9, y: 4 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toMatchObject({ reasonKey: null, cost: 20 });
    expect(sample().hint?.debt).toBeUndefined();
    bridge.chooseTool?.({ kind: "building", id: "granary" });
    controller.hover({ x: 4, y: 5 }, PLAIN);
    bridge.sampleNow();
    const price = content.buildings.find((kind) => kind.id === "granary")?.cost ?? 0;
    expect(sample().hint).toMatchObject({ reasonKey: null, cost: price, debt: { owed: price - 25, left: 25 - price - content.economy.debtLimit } });
    for (const catalogue of [ru, en] as Record<string, string>[]) expect(catalogue["ui.hint.debt"]).toContain("{left}");
  });

  it("the first of a kind the Council always lends, beyond the limit, says by how much and not what is left", async () => {
    const own = await loadContentFor("m02_clay_and_reed");
    const mission = own.missions[0] as MissionSpec;
    const { controller, bridge, sample } = setup(createSim(own, MAP, { ...mission, id: "tools-loan", startFunds: -295 } as MissionDef, 7), () => null, own);
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 9, y: 4 }, PLAIN);
    bridge.sampleNow();
    const price = own.buildings.find((kind) => kind.id === "well")?.cost ?? 0;
    expect(sample().hint).toMatchObject({ reasonKey: null, cost: price, debt: { owed: price + 295, left: 5 - price } });
    for (const catalogue of [ru, en] as Record<string, string>[]) expect(catalogue["ui.hint.loan"]).toContain("{over}");
  });

  it("beyond the limit the purchase is refused with the rings that are missing, as before", () => {
    const { controller, bridge, sample } = setup(purseTown(content.economy.debtLimit + 10));
    bridge.chooseTool?.({ kind: "building", id: "well" });
    controller.hover({ x: 9, y: 4 }, PLAIN);
    bridge.sampleNow();
    expect(sample().hint).toMatchObject({ reasonKey: "ui.refuse.cannotAfford", reasonParams: { missing: 10 } });
    expect(sample().hint?.debt).toBeUndefined();
  });

  it("hintOf: a line about the ground that tells of a shortfall is the warning, a plain one the note; a refused preview carries neither", () => {
    const preview = { tool: "plot", id: "flood_plot", pieces: [{ x: 12, y: 0, w: 2, h: 2, valid: true, reason: null }], valid: true, reason: null, cost: 8 } as ToolPreview;
    const dry = [
      { key: "ui.flood.plot.year.none", params: { strength: { key: "flood.strength.fair.name" }, percent: 0 }, warn: true },
      { key: "ui.flood.plot.from", params: { strength: { key: "flood.strength.generous.name" }, years: 3 }, warn: false },
    ];
    expect(hintOf(preview, { x: 1, y: 2 }, content, { ground: dry })).toEqual({
      x: 1, y: 2, reasonKey: null, cost: 8, amount: { key: "ui.hint.plot", count: 4, params: { w: 2, h: 2, max: content.buildings.find((kind) => kind.id === "flood_plot")?.plot?.maxSide } },
      warningKey: "ui.flood.plot.year.none", warningParams: dry[0]?.params, noteKey: "ui.flood.plot.from", noteParams: dry[1]?.params,
    });
    // Every plain line is kept, in its order: the second and later ones as further notes.
    const more = [...dry, { key: "ui.flood.plot.yield", params: { amount: 9 }, warn: false }];
    expect(hintOf(preview, { x: 1, y: 2 }, content, { ground: more })).toMatchObject({
      warningKey: "ui.flood.plot.year.none", noteKey: "ui.flood.plot.from", moreNotes: [{ key: "ui.flood.plot.yield", params: { amount: 9 } }],
    });
    expect(hintOf({ ...preview, valid: false, reason: "reject.building.occupied" }, { x: 1, y: 2 }, content, { ground: dry, purse: { funds: 0, debtLimit: -100 } })).toEqual({
      x: 1, y: 2, reasonKey: "reject.building.occupied", cost: 8,
    });
  });

  it("hintOf: a drag says how much it lays, counting what fits as the price does; one thing alone, and a refused drag, say nothing of it", () => {
    const at = { x: 1, y: 2 };
    const piece = (x: number, more: object = {}): object => ({ x, y: 0, w: 1, h: 1, valid: true, reason: null, ...more });
    const drag = (tool: string, pieces: object[], more: object = {}): ToolPreview => ({ tool, id: "x", pieces, valid: true, reason: null, cost: 8, ...more }) as unknown as ToolPreview;
    expect(hintOf(drag("lots", [piece(0), piece(1), piece(2, { valid: false })]), at)?.amount).toEqual({ key: "ui.hint.lots", count: 2 });
    // A road crosses another: the tiles that are a road already cost nothing and are not counted.
    expect(hintOf(drag("road", [piece(0), piece(1, { existing: true }), piece(2)]), at)?.amount).toEqual({ key: "ui.hint.road", count: 2 });
    expect(hintOf(drag("plot", [{ x: 0, y: 0, w: 4, h: 3, valid: true, reason: null }]), at)?.amount).toEqual({ key: "ui.hint.plot", count: 12, params: { w: 4, h: 3, max: 4 } });
    expect(hintOf(drag("lots", [piece(0)]), at)?.amount).toBeUndefined();
    expect(hintOf(drag("building", [piece(0)]), at)?.amount).toBeUndefined();
    expect(hintOf(drag("lots", [piece(0), piece(1)], { valid: false, reason: "reject.building.occupied" }), at)?.amount).toBeUndefined();
  });

  it("the plot tool's ghost says how often the flood comes to the ground under it and what the plot would give this year", () => {
    const { sim, controller, bridge, sample, drag, preview } = setup();
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    drag(8, 2, 11, 2);
    bridge.chooseTool?.({ kind: "building", id: "flood_plot" });
    controller.hover({ x: 12, y: 1 }, PLAIN);
    bridge.sampleNow();
    const hint = sample().hint;
    expect(hint?.reasonKey).toBeNull();
    // The plain of this map lies low: every flood covers it, and the hint says so in a plain line,
    // with the harvest the core's own `plotGround` gives for the rectangle under it.
    expect(hint?.noteKey).toBe("ui.flood.plot.sure");
    expect(hint?.warningKey).toBeUndefined();
    const rect = preview()?.pieces[0] ?? { x: 0, y: 0, w: 0, h: 0 };
    const ground = sim.view.plotGround("flood_plot", rect.x, rect.y, rect.x + rect.w - 1, rect.y + rect.h - 1);
    expect(ground?.tiles).toBe(rect.w * rect.h);
    // This map's ground has had no flood yet: the line then says "up to 0", which is what the rules would give.
    expect(hint?.moreNotes).toEqual([{ key: "ui.flood.plot.yield", params: { amount: ground?.thisYear } }]);
  });
});

describe("the hint and the bar beside what is in hand (evening builder D-9)", () => {
  const flat = (x: number, y: number) => ({ x: 100 + 10 * x, y: 50 + 8 * y });
  const turned = (x: number, y: number) => ({ x: 100 - 10 * y, y: 50 + 8 * x });
  const rect: TileRect = { x: 2, y: 3, w: 4, h: 3 };

  it("knows the sides of a footprint on the screen, whatever way the view is turned", () => {
    expect(outlineSides(rect, flat)).toEqual({ left: 115, right: 155 });
    expect(outlineSides(rect, turned)).toEqual({ left: 45, right: 75 });
  });

  it("tells by how much the view has to move for a footprint to lie over the bar, and nothing when it does", () => {
    // The lower edge lies at 50 + 8 * 5.5 = 94; 12 pixels stay free.
    expect(hiddenUnder(rect, flat, 80)).toBe(26);
    expect(hiddenUnder(rect, flat, 300)).toBe(0);
  });
});
