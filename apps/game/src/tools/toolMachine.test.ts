// Each tool's previews and commands, against a small fake town behind the ports.
import type { Command } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import type { GestureMods } from "../input/router";
import type { Tile } from "../input/viewPort";
import type { ConfirmRequest, DemolishCount, Placement, TileRect, ToolCommands, ToolPreview, ToolSink, ToolState, ToolWorld } from "./ports";
import { crossing } from "./bridges";
import { createToolController } from "./toolMachine";

const at = (x: number, y: number): Tile => ({ x, y });
const PLAIN: GestureMods = { flipBend: false };
const FLIP: GestureMods = { flipBend: true };
const NOTHING_LOST: DemolishCount["lost"] = { goods: [], harvest: [], crops: [], residents: 0, workers: 0 };
const count = (part: Partial<DemolishCount>): DemolishCount => ({ reason: null, buildings: 0, roadTiles: 0, occupiedHouses: 0, inUse: 0, refund: null, lost: NOTHING_LOST, things: [], kinds: [], ...part });
const key = (x: number, y: number): string => `${x},${y}`;

/** Commands of kinds the core does not have yet stand in as objects of the test's own. */
type AnyCommand = Command | { kind: "testPlot"; rect: TileRect } | { kind: "testUndo"; of: string };

function setup(options: { funds?: number; withPlot?: boolean; withUndo?: boolean; lotsAsOne?: boolean; withClearingUndo?: boolean } = {}) {
  const town = {
    funds: options.funds ?? null as number | null,
    water: new Set<string>(),
    roads: new Set<string>(),
    /** Corners at which a granary may stand but would have no road beside it. */
    offRoad: new Set<string>(),
    blocked: new Set<string>(),
    /** Pairs of tiles "x,y>x,y" with more than one level between them. */
    steep: new Set<string>(),
    /** Tiles too far from a house that is worth a paved street. */
    farFromYard: new Set<string>(),
    demolish: count({}),
  };
  const world: ToolWorld = {
    building(id) {
      if (id === "well") return { nameKey: "building.well.name", w: 1, h: 1, cost: 30, drawn: null, byRectangle: false, turns: true };
      if (id === "granary") return { nameKey: "building.granary.name", w: 3, h: 3, cost: 120, drawn: null, byRectangle: false, turns: true };
      if (id === "store") return { nameKey: "building.granary.name", w: 2, h: 3, cost: 90, drawn: null, byRectangle: false, turns: true };
      if (id === "garden") return { nameKey: "building.garden_bed.name", w: 1, h: 1, cost: 5, drawn: null, byRectangle: false, turns: false };
      if (id === "house_lot") return { nameKey: "building.house_lot.name", w: 2, h: 2, cost: 10, drawn: null, byRectangle: true, turns: false };
      if (id === "flood_plot") return { nameKey: "building.flood_plot.name", w: 2, h: 2, cost: 0, drawn: { minSide: 2, maxSide: 6, costPerTile: 3 }, byRectangle: false, turns: false };
      return null;
    },
    road: (id) => (id === "road_dirt" ? { nameKey: "road.road_dirt.name", cost: 2 } : id === "road_paved" ? { nameKey: "road.road_paved.name", cost: 9, paveReach: 4 } : id === "road_footbridge" ? { nameKey: "road.road_footbridge.name", cost: 40, bridge: true } : null),
    crossing: (_road, from, to) => crossing((x, y) => town.water.has(key(x, y)), 4, from, to),
    checkBuilding(id, x, y, turn = 0) {
      const facts = this.building(id);
      const [w, h] = turn % 2 === 1 ? [facts?.h ?? 1, facts?.w ?? 1] : [facts?.w ?? 1, facts?.h ?? 1];
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          if (town.water.has(key(x + dx, y + dy))) return "reject.building.terrain";
          if (town.blocked.has(key(x + dx, y + dy))) return "reject.building.occupied";
        }
      }
      return null;
    },
    warnBuilding: (id, x, y, turn = 0) => {
      if (id === "store") {
        const [w, h] = turn % 2 === 1 ? [3, 2] : [2, 3];
        for (const road of town.roads) {
          const [rx, ry] = road.split(",").map(Number) as [number, number];
          if ((rx >= x && rx < x + w && (ry === y - 1 || ry === y + h)) || (ry >= y && ry < y + h && (rx === x - 1 || rx === x + w))) return null;
        }
        return "warn.building.noRoadBeside";
      }
      return id === "granary" && town.offRoad.has(key(x, y)) ? "warn.building.noRoadBeside" : null;
    },
    // It looks at a road north of it, else south, as the real answer would for these towns.
    facing: (rect) => (town.roads.has(key(rect.x, rect.y - 1)) ? 2 : 0),
    checkPlot: (_id, rect) => (town.blocked.has(key(rect.x, rect.y)) ? "reject.building.occupied" : null),
    checkRoadTile: (road, x, y) => (road === "road_paved" && town.farFromYard.has(key(x, y)) ? "reject.road.pavingNeedsHouses" : town.water.has(key(x, y)) ? "reject.road.terrain" : town.blocked.has(key(x, y)) ? "reject.road.occupied" : null),
    checkRoadPath: (_road, path) => {
      for (let i = 0; i + 3 < path.length; i += 2) {
        const [ax, ay, bx, by] = path.slice(i, i + 4) as [number, number, number, number];
        if (town.steep.has(`${key(ax, ay)}>${key(bx, by)}`)) return { reason: "reject.road.tooSteep", x: bx, y: by };
      }
      return null;
    },
    hasRoad: (_road, x, y) => town.roads.has(key(x, y)),
    demolishCount: () => town.demolish,
    spendable: () => town.funds,
    thingAt: (tile) => (town.blocked.has(key(tile.x, tile.y)) ? { kind: "building", id: 7 } : { kind: "tile", x: tile.x, y: tile.y }),
  };
  const commands: ToolCommands = {
    placeRoad: (road, path) => ({ kind: "placeRoad", road, path }),
    placeBuilding: (building, x, y, turn) => ({ kind: "placeBuilding", building, x, y, ...(turn === undefined ? {} : { turn }) }),
    placeLots: (building, lots, area) =>
      options.lotsAsOne === true
        ? [{ kind: "testPlot", rect: area } as unknown as Command]
        : lots.map((lot): Command => ({ kind: "placeBuilding", building, x: lot.x, y: lot.y })),
    placePlot: (_id, rect) => (options.withPlot === true ? ({ kind: "testPlot", rect } as unknown as Command) : null),
    demolish: (rect, monument) => ({ kind: "demolishArea", x0: rect.x, y0: rect.y, x1: rect.x + rect.w - 1, y1: rect.y + rect.h - 1, ...(monument === true ? { monument } : {}) }),
    undo: (placement) => (options.withUndo === true ? [{ kind: "testUndo", of: placement.id } as unknown as Command] : null),
  };
  const sent: AnyCommand[] = [];
  const out = {
    previews: [] as (ToolPreview | null)[],
    refusals: [] as { reason: string; tile: Tile | null; params?: unknown }[],
    confirms: [] as ConfirmRequest[],
    confirmClosed: 0,
    undoOffers: [] as (Placement | null)[],
    /** What the shell was asked about clearings: "offer" and "undo", and whether it can. */
    clearing: [] as string[],
    clearingPossible: true,
    tools: [] as ToolState[],
    selections: [] as unknown[],
    turned: [] as number[],
  };
  const sink: ToolSink = {
    preview: (preview) => void out.previews.push(preview),
    send: (command) => sent.push(command as AnyCommand) - 1,
    refuse: (reason, tile, params) => void out.refusals.push(params === undefined ? { reason, tile } : { reason, tile, params }),
    askConfirm: (request) => void out.confirms.push(request),
    closeConfirm: () => void (out.confirmClosed += 1),
    offerUndo: (placement) => void out.undoOffers.push(placement),
    ...(options.withClearingUndo === true
      ? {
          offerClearingUndo: () => (out.clearing.push("offer"), out.clearingPossible),
          undoClearing: () => (out.clearing.push("undo"), out.clearingPossible),
        }
      : {}),
    toolChanged: (tool) => void out.tools.push(tool),
    turned: (turn) => void out.turned.push(turn),
    select: (selection) => void out.selections.push(selection),
  };
  const tools = createToolController({ world, commands, sink });
  const preview = (): ToolPreview | null => out.previews[out.previews.length - 1] ?? null;
  const dragOver = (from: Tile, to: Tile, mods: GestureMods = PLAIN): void => {
    tools.press(from, mods);
    tools.drag(to, mods);
  };
  const dragAndDrop = (from: Tile, to: Tile, mods: GestureMods = PLAIN): void => {
    dragOver(from, to, mods);
    tools.release(to, mods);
  };
  /** Answers every command sent so far that has no answer yet: accepted unless listed. */
  let answered = 0;
  const answer = (refusals: Record<number, { reason: string; x: number; y: number }> = {}): void => {
    const results = [];
    for (; answered < sent.length; answered++) results.push({ ticket: answered, rejection: refusals[answered] ?? null });
    tools.commandResults(results);
  };
  return { tools, town, world, commands, sink, sent, out, preview, dragOver, dragAndDrop, answer };
}

const cells = (preview: ToolPreview | null): string =>
  (preview?.pieces ?? []).map((piece) => `${piece.x},${piece.y}${piece.w * piece.h > 1 ? `:${piece.w}x${piece.h}` : ""}${piece.existing === true ? "=" : ""}${piece.valid ? "" : "!"}`).join(" ");

describe("inspect tool", () => {
  it("is what is in hand at first: a click selects what stands on the tile, or the tile", () => {
    const { tools, town, out, sent } = setup();
    expect(tools.tool).toEqual({ kind: "inspect", id: "" });
    expect(tools.inHand).toBe(false);
    town.blocked.add("3,3");
    tools.click(at(3, 3));
    tools.click(at(4, 3));
    tools.click(null);
    expect(out.selections).toEqual([{ kind: "building", id: 7 }, { kind: "tile", x: 4, y: 3 }, null]);
    // No ghost and no command without a tool.
    tools.hover(at(1, 1), PLAIN);
    tools.press(at(1, 1), PLAIN);
    tools.release(at(1, 1), PLAIN);
    expect(out.previews.every((preview) => preview === null)).toBe(true);
    expect(sent).toEqual([]);
    expect(tools.cancel()).toBe(false);
  });
});

describe("road tool (FR-ROAD-01)", () => {
  it("previews the path with its cost while dragging and sends one road command on release", () => {
    const { tools, sent, out, preview, dragOver } = setup();
    tools.choose({ kind: "road", id: "road_dirt" });
    expect(tools.tool).toEqual({ kind: "road", id: "road_dirt" });
    expect(out.tools).toEqual([{ kind: "road", id: "road_dirt" }]);
    tools.hover(at(1, 1), PLAIN);
    expect(cells(preview())).toBe("1,1");
    dragOver(at(1, 1), at(4, 2));
    expect(preview()).toMatchObject({ tool: "road", id: "road_dirt", valid: true, reason: null, cost: 10 });
    expect(cells(preview())).toBe("1,1 2,1 3,1 4,1 4,2");
    tools.release(at(4, 2), PLAIN);
    expect(sent).toEqual([{ kind: "placeRoad", road: "road_dirt", path: [1, 1, 2, 1, 3, 1, 4, 1, 4, 2] }]);
  });

  it("flips the bend while the flip key is held, also when only the key changes", () => {
    const { tools, sent, preview, dragOver } = setup();
    tools.choose({ kind: "road", id: "road_dirt" });
    dragOver(at(1, 1), at(4, 2));
    tools.modifiers(FLIP);
    expect(cells(preview())).toBe("1,1 1,2 2,2 3,2 4,2");
    tools.modifiers(PLAIN);
    expect(cells(preview())).toBe("1,1 2,1 3,1 4,1 4,2");
    tools.release(at(4, 2), FLIP);
    expect(sent).toEqual([{ kind: "placeRoad", road: "road_dirt", path: [1, 1, 1, 2, 2, 2, 3, 2, 4, 2] }]);
  });

  it("prefers the bend along road that is already there, and charges new tiles only", () => {
    const { tools, town, preview, dragOver } = setup();
    for (let y = 1; y <= 3; y++) town.roads.add(key(1, y));
    tools.choose({ kind: "road", id: "road_dirt" });
    dragOver(at(1, 1), at(5, 3));
    expect(cells(preview())).toBe("1,1= 1,2= 1,3= 2,3 3,3 4,3 5,3");
    expect(preview()?.cost).toBe(8);
  });

  it("shows the blocked tile with its reason before release, and refuses at that tile instead of sending", () => {
    const { tools, town, sent, out, preview, dragAndDrop } = setup();
    town.water.add("3,1");
    tools.choose({ kind: "road", id: "road_dirt" });
    dragAndDrop(at(1, 1), at(4, 1));
    expect(out.previews.some((shown) => cells(shown) === "1,1 2,1 3,1! 4,1" && shown?.valid === false && shown.reason === "reject.road.terrain")).toBe(true);
    expect(sent).toEqual([]);
    expect(out.refusals).toEqual([{ reason: "reject.road.terrain", tile: at(3, 1) }]);
    // A refused gesture leaves the tool in hand for another try.
    expect(tools.tool.kind).toBe("road");
    expect(preview()?.pieces).toHaveLength(1);
  });

  it("refuses a drag over road that is all there already", () => {
    const { tools, town, sent, out, dragAndDrop } = setup();
    town.roads.add("1,1").add("2,1");
    tools.choose({ kind: "road", id: "road_dirt" });
    dragAndDrop(at(1, 1), at(2, 1));
    expect(sent).toEqual([]);
    expect(out.refusals[0]?.reason).toBe("reject.road.nothingToDo");
  });

  it("refuses what the purse cannot pay, saying how much is missing", () => {
    const { tools, sent, out, preview, dragOver } = setup({ funds: 7 });
    tools.choose({ kind: "road", id: "road_dirt" });
    dragOver(at(0, 0), at(4, 0));
    expect(preview()).toMatchObject({ valid: false, reason: "ui.refuse.cannotAfford", reasonParams: { missing: 3 }, cost: 10 });
    tools.release(at(4, 0), PLAIN);
    expect(sent).toEqual([]);
    expect(out.refusals).toEqual([{ reason: "ui.refuse.cannotAfford", tile: at(4, 0), params: { missing: 3 } }]);
  });

  it("keeps the tool after placing, until it is cancelled", () => {
    const { tools, out, dragAndDrop } = setup();
    tools.choose({ kind: "road", id: "road_dirt" });
    dragAndDrop(at(0, 0), at(2, 0));
    expect(tools.tool.kind).toBe("road");
    dragAndDrop(at(0, 2), at(2, 2));
    expect(tools.tool.kind).toBe("road");
    expect(tools.cancel()).toBe(true);
    expect(out.tools.map((tool) => tool.kind)).toEqual(["road", "inspect"]);
  });

  it("surfaces the simulation's refusal with its reason code and tile (FR-UI-04)", () => {
    const { tools, out, dragAndDrop, answer } = setup();
    tools.choose({ kind: "road", id: "road_dirt" });
    dragAndDrop(at(0, 0), at(2, 0));
    answer({ 0: { reason: "reject.road.occupied", x: 1, y: 0 } });
    expect(out.refusals).toEqual([{ reason: "reject.road.occupied", tile: at(1, 0) }]);
    expect(out.undoOffers).toEqual([]);
  });

  it("says that a drag let go off the map did nothing, whatever lay under its last tile (evening builder D-7, breaker D-1 of mission 2)", () => {
    const { tools, town, sent, out, preview, dragOver } = setup();
    tools.choose({ kind: "road", id: "road_dirt" });
    dragOver(at(0, 0), at(3, 0));
    tools.letGoOffMap?.();
    expect([sent, out.refusals]).toEqual([[], [{ reason: "ui.refuse.letGoOffMap", tile: null }]]);
    // On the way to a plate at the edge the pointer passed over a tile that is refused.
    town.water.add("3,1");
    for (const choice of [{ kind: "road", id: "road_dirt" }, { kind: "demolish", id: "" }] as const) {
      tools.choose(choice);
      dragOver(at(1, 1), at(4, 1));
      expect(preview()?.valid).toBe(false);
      tools.letGoOffMap?.();
    }
    expect([sent, out.refusals.map(({ reason }) => reason)]).toEqual([[], Array.from({ length: 3 }, () => "ui.refuse.letGoOffMap")]);
    // Where no drag was begun nothing is said.
    tools.letGoOffMap?.();
    expect(out.refusals).toHaveLength(3);
    expect(tools.tool.kind).toBe("demolish");
  });

  it("paves the part of a long stretch that is near enough to a house and says how much that is; keeps the core's word where none of it is (evening builder D-6)", () => {
    const { tools, town, sent, out, preview, dragOver, dragAndDrop } = setup();
    tools.choose({ kind: "road", id: "road_paved" });
    for (let x = 5; x < 12; x++) town.farFromYard.add(`${String(x)},0`);
    dragOver(at(0, 0), at(11, 0));
    expect(preview()).toMatchObject({ valid: true, reason: null, cost: 45, warning: "ui.hint.paving.part", warningParams: { count: 5, total: 12, reach: { key: "guide.span.tiles", count: 4 } } });
    expect(preview()?.pieces.filter((piece) => piece.valid)).toHaveLength(5);
    tools.release(at(11, 0), PLAIN);
    expect([sent.length, out.refusals]).toEqual([1, []]);
    dragAndDrop(at(6, 0), at(9, 0));
    expect(out.refusals).toMatchObject([{ reason: "reject.road.pavingNeedsHouses" }]);
    // A tile that stops the whole stretch is what is told, not the ones that are only passed over.
    town.farFromYard.delete("8,0");
    town.blocked.add("8,0");
    dragAndDrop(at(0, 0), at(11, 0));
    expect(out.refusals[1]).toMatchObject({ reason: "reject.road.occupied", tile: at(8, 0) });
    expect(sent).toHaveLength(1);
  });

  it("drops the drag when it is aborted or cancelled: nothing is placed", () => {
    const { tools, sent, dragOver } = setup();
    tools.choose({ kind: "road", id: "road_dirt" });
    dragOver(at(0, 0), at(3, 0));
    tools.abort();
    tools.release(at(3, 0), PLAIN);
    dragOver(at(0, 0), at(3, 0));
    expect(tools.cancel()).toBe(true);
    tools.release(at(3, 0), PLAIN);
    expect(sent).toEqual([]);
    expect(tools.tool.kind).toBe("inspect");
  });
});

describe("what a draft asks of the tools", () => {
  it("says which tools stretch between two ends", () => {
    const { tools } = setup();
    expect(tools.stretches).toBe(false);
    tools.choose({ kind: "road", id: "road_dirt" });
    expect(tools.stretches).toBe(true);
    tools.choose({ kind: "building", id: "well" });
    expect(tools.stretches).toBe(false);
    tools.choose({ kind: "demolish", id: "" });
    expect(tools.stretches).toBe(true);
  });

  it("says before a release whether it would send: an allowed gesture would, a blocked one and none would not", () => {
    const { tools, town, sent, dragOver } = setup();
    expect(tools.wouldSend).toBe(false);
    town.water.add("3,1");
    tools.choose({ kind: "road", id: "road_dirt" });
    expect(tools.wouldSend).toBe(false);
    tools.hover(at(1, 1), PLAIN);
    expect(tools.wouldSend).toBe(true);
    dragOver(at(1, 1), at(4, 1));
    expect(tools.wouldSend).toBe(false);
    tools.drag(at(2, 1), PLAIN);
    expect(tools.wouldSend).toBe(true);
    // Asking sends nothing.
    expect(sent).toEqual([]);
    tools.release(at(2, 1), PLAIN);
    expect(sent).toHaveLength(1);
  });
});

describe("the footbridge (D_footbridge)", () => {
  const river = (width: number) => {
    const setting = setup();
    for (let y = 0; y < 20; y++) for (let x = 0; x < width; x++) setting.town.water.add(`${String(5 + x)},${String(y)}`);
    setting.tools.choose({ kind: "road", id: "road_footbridge" });
    return setting;
  };
  const xs = (preview: ToolPreview | null) => preview?.pieces.map((piece) => piece.x);

  it("goes from bank to bank for a tap in the middle of the river, and pays for the water alone", () => {
    const { tools, preview } = river(3);
    tools.hover(at(6, 4), PLAIN);
    expect(xs(preview())).toEqual([5, 6, 7]);
    expect(preview()).toMatchObject({ valid: true, cost: 120 });
  });

  it("stays straight however the hand strays, and goes on to the bank where the drag ends too early", () => {
    const { tools, preview } = river(4);
    tools.press(at(3, 4), PLAIN);
    tools.drag(at(6, 6), PLAIN);
    expect(preview()?.pieces.map(({ x, y }) => [x, y])).toEqual([[5, 4], [6, 4], [7, 4], [8, 4]]);
  });

  it("shows no more than one tile too many of a river that is too wide", () => {
    expect(crossing((x) => x >= 0 && x < 30, 4, at(0, 0), at(0, 0)).length).toBeGreaterThan(4);
    expect(crossing(() => false, 4, at(0, 0), at(3, 0))).toEqual([]);
  });
});

describe("road tool on a slope", () => {
  it("refuses a path that is too steep between two free tiles, and marks the tile", () => {
    const { tools, town, sent, out, preview, dragOver } = setup();
    town.steep.add("3,1>4,1");
    tools.choose({ kind: "road", id: "road_dirt" });
    dragOver(at(1, 1), at(5, 1));
    expect(preview()).toMatchObject({ valid: false, reason: "reject.road.tooSteep" });
    expect(cells(preview())).toBe("1,1 2,1 3,1 4,1! 5,1");
    tools.release(at(5, 1), PLAIN);
    expect(sent).toEqual([]);
    expect(out.refusals).toEqual([{ reason: "reject.road.tooSteep", tile: at(4, 1) }]);
  });
});

describe("single building tool", () => {
  it("lets the ghost follow the pointer with validity from the world, and places on a click", () => {
    const { tools, town, sent, preview } = setup();
    town.water.add("4,4");
    tools.choose({ kind: "building", id: "granary" });
    expect(tools.tool).toEqual({ kind: "building", id: "granary" });
    tools.hover(at(4, 4), PLAIN);
    expect(preview()).toMatchObject({ valid: false, reason: "reject.building.terrain", cost: 120 });
    expect(cells(preview())).toBe("4,4:3x3!");
    tools.hover(at(1, 1), PLAIN);
    expect(preview()).toMatchObject({ valid: true, reason: null });
    tools.press(at(1, 1), PLAIN);
    tools.release(at(1, 1), PLAIN);
    expect(sent).toEqual([{ kind: "placeBuilding", building: "granary", x: 1, y: 1 }]);
    // The tool stays in hand for the next one.
    expect(tools.tool).toEqual({ kind: "building", id: "granary" });
  });

  it("settles onto the nearest place that fits and still covers the tile, and places exactly what the ghost showed", () => {
    const { tools, town, sent, out, preview } = setup();
    town.water.add("6,6");
    tools.choose({ kind: "building", id: "granary" });
    // The corner under the pointer would take 6,6 in: one step up or left is enough, the row above comes first.
    tools.hover(at(4, 4), PLAIN);
    expect(cells(preview())).toBe("4,3:3x3");
    expect(preview()).toMatchObject({ valid: true, reason: null });
    tools.press(at(4, 4), PLAIN);
    tools.release(at(4, 4), PLAIN);
    expect(sent).toEqual([{ kind: "placeBuilding", building: "granary", x: 4, y: 3 }]);
    // Where nothing that covers the tile fits, the ghost stays at the pointer and says why.
    for (const y of [0, 3, 6]) for (const x of [10, 13, 16]) town.water.add(key(x, y));
    town.water.add("13,2").add("12,3");
    tools.hover(at(13, 3), PLAIN);
    expect(cells(preview())).toBe("13,3:3x3!");
    expect(out.refusals).toEqual([]);
  });

  it("D-6: says nothing about the tile it has just placed on until the pointer leaves it", () => {
    const { tools, town, sent, out, preview, answer } = setup();
    tools.choose({ kind: "building", id: "granary" });
    tools.hover(at(1, 1), PLAIN);
    tools.press(at(1, 1), PLAIN);
    tools.release(at(1, 1), PLAIN);
    // The core places it: the tile is now taken, and the world says so to anyone who asks.
    town.blocked.add("1,1");
    answer();
    expect(sent).toHaveLength(1);
    // No ghost and no "something stands here" at the place of the success, however often the town changes.
    expect(preview()).toBeNull();
    tools.refresh();
    tools.hover(at(1, 1), PLAIN);
    expect(preview()).toBeNull();
    expect(out.refusals).toEqual([]);
    // One tile on, the ghost is back with the world's verdict; and back on the first tile it now says what stands there.
    tools.hover(at(5, 1), PLAIN);
    expect(preview()).toMatchObject({ tool: "building", id: "granary", valid: true });
    tools.hover(at(1, 1), PLAIN);
    expect(preview()).toMatchObject({ valid: false, reason: "reject.building.occupied" });
    // A press on the quiet tile is a question again: it is answered.
    tools.hover(at(8, 8), PLAIN);
    tools.press(at(8, 8), PLAIN);
    tools.release(at(8, 8), PLAIN);
    town.blocked.add("8,8");
    answer();
    expect(preview()).toBeNull();
    tools.press(at(8, 8), PLAIN);
    expect(preview()).toMatchObject({ valid: false, reason: "reject.building.occupied" });
    tools.release(at(8, 8), PLAIN);
    expect(out.refusals.map((refusal) => refusal.reason)).toEqual(["reject.building.occupied"]);
  });

  it("D-6: a placement the core refuses leaves the tile aimed at as before", () => {
    const { tools, preview, answer } = setup();
    tools.choose({ kind: "building", id: "granary" });
    tools.hover(at(1, 1), PLAIN);
    tools.press(at(1, 1), PLAIN);
    tools.release(at(1, 1), PLAIN);
    expect(preview()).toBeNull();
    answer({ 0: { reason: "reject.funds.short", x: 1, y: 1 } });
    expect(preview()).toMatchObject({ tool: "building", valid: true });
  });

  it("D-1: an allowed place where the building would have no road carries the core's warning, and is still placed", () => {
    const { tools, town, sent, out, preview } = setup();
    town.offRoad.add("4,4");
    town.water.add("9,9");
    tools.choose({ kind: "building", id: "granary" });
    tools.hover(at(1, 1), PLAIN);
    expect(preview()).toMatchObject({ valid: true });
    expect(preview()?.warning).toBeUndefined();
    tools.hover(at(4, 4), PLAIN);
    expect(preview()).toMatchObject({ valid: true, reason: null, warning: "warn.building.noRoadBeside", cost: 120 });
    // A refused place has its reason and no warning beside it.
    town.offRoad.add("9,9");
    tools.hover(at(9, 9), PLAIN);
    expect(preview()).toMatchObject({ valid: false, reason: "reject.building.terrain" });
    expect(preview()?.warning).toBeUndefined();
    tools.hover(at(4, 4), PLAIN);
    tools.press(at(4, 4), PLAIN);
    tools.release(at(4, 4), PLAIN);
    expect(sent).toEqual([{ kind: "placeBuilding", building: "granary", x: 4, y: 4 }]);
    expect(out.refusals).toEqual([]);
  });

  it("places three in a row; without rings it stays in hand and says what is missing", () => {
    const { tools, town, sent, out, preview, answer } = setup({ funds: 90, withUndo: true });
    tools.choose({ kind: "building", id: "well" });
    for (const x of [1, 2, 3]) {
      tools.press(at(x, 1), PLAIN);
      tools.release(at(x, 1), PLAIN);
      town.funds = (town.funds ?? 0) - 30;
      answer();
    }
    expect(sent).toHaveLength(3);
    expect(out.tools).toHaveLength(1);
    tools.hover(at(4, 1), PLAIN);
    expect(preview()).toMatchObject({ valid: false, reason: "ui.refuse.cannotAfford", reasonParams: { missing: 30 } });
    tools.press(at(4, 1), PLAIN);
    tools.release(at(4, 1), PLAIN);
    expect(sent).toHaveLength(3);
    expect(tools.tool.id).toBe("well");
    // The undo takes back the newest with the tool still in hand.
    tools.undo();
    answer();
    expect(sent).toHaveLength(4);
    expect(out.undoOffers.at(-1)).toBeNull();
    expect(tools.tool.id).toBe("well");
  });

  it("refuses at the pointer where the world says no, and stays in hand", () => {
    const { tools, town, sent, out } = setup();
    town.blocked.add("2,2");
    tools.choose({ kind: "building", id: "well" });
    tools.press(at(2, 2), PLAIN);
    tools.release(at(2, 2), PLAIN);
    expect(sent).toEqual([]);
    expect(out.refusals).toEqual([{ reason: "reject.building.occupied", tile: at(2, 2) }]);
    expect(tools.tool.kind).toBe("building");
  });

  it("places with Enter on the tile under the pointer, with the heading R gave it", () => {
    const { tools, sent } = setup();
    tools.choose({ kind: "building", id: "well" });
    tools.confirm(); // no tile under the pointer yet
    tools.hover(at(5, 2), PLAIN);
    tools.rotate();
    expect(tools.turn).toBe(1);
    tools.confirm();
    expect(sent).toEqual([{ kind: "placeBuilding", building: "well", x: 5, y: 2, turn: 1 }]);
    expect(tools.tool.kind).toBe("building");
  });

  it("refuses a kind the content does not know", () => {
    const { tools, out } = setup();
    tools.choose({ kind: "building", id: "nothing" });
    expect(tools.tool.kind).toBe("inspect");
    expect(out.refusals[0]?.reason).toBe("reject.content.unknownBuilding");
  });
});

describe("turning the building in hand (D_turn_buildings)", () => {
  it("goes on from the heading it is shown with, by a quarter each time, and says it with the preview", () => {
    const { tools, town, preview, out } = setup();
    town.roads.add("5,1");
    tools.choose({ kind: "building", id: "well" });
    tools.hover(at(5, 2), PLAIN);
    expect(preview()?.turn).toBeUndefined(); // it looks at its road, to the north: 2
    const seen = [0, 1, 2, 3].map(() => {
      tools.rotate();
      return preview()?.turn;
    });
    expect(seen).toEqual([3, 0, 1, 2]);
    expect(out.turned).toEqual(seen);
    expect(cells(preview())).toBe("5,2"); // a square one stays on its tile
  });

  it("swaps the sides of a long one about its middle, over the pressed tile, and four turns end where they began", () => {
    const { tools, preview } = setup();
    tools.choose({ kind: "building", id: "store" });
    tools.hover(at(10, 10), PLAIN);
    expect(cells(preview())).toBe("10,10:2x3");
    const seen = [0, 1, 2, 3].map(() => {
      tools.rotate();
      return cells(preview());
    });
    expect(seen).toEqual(["10,10:3x2", "10,10:2x3", "10,10:3x2", "10,10:2x3"]);
  });

  it("keeps a store that stands by a road beside it", () => {
    for (const [road, y] of [[9, 10], [13, 10]] as const) {
      const { tools, town, preview } = setup();
      for (let x = 0; x < 20; x++) town.roads.add(key(x, road));
      tools.choose({ kind: "building", id: "store" });
      tools.hover(at(10, y), PLAIN);
      expect(preview()?.warning).toBeUndefined();
      tools.rotate();
      expect(preview()?.pieces[0]).toMatchObject({ w: 3, h: 2, valid: true });
      expect(preview()?.warning, `road in row ${String(road)}`).toBeUndefined();
    }
  });

  it("says why when it fits nowhere turned, and the next turn is free again", () => {
    const { tools, town, preview, sent, out } = setup();
    // A slot two tiles wide between two blocked columns.
    for (let y = 0; y < 20; y++) for (const x of [9, 12]) town.blocked.add(key(x, y));
    tools.choose({ kind: "building", id: "store" });
    tools.hover(at(10, 10), PLAIN);
    tools.rotate();
    expect(preview()).toMatchObject({ valid: false, reason: "reject.building.occupied", turn: 1 });
    expect(preview()?.pieces[0]).toMatchObject({ w: 3, h: 2 });
    tools.confirm();
    expect(sent).toEqual([]);
    expect(out.refusals).toHaveLength(1);
    tools.rotate();
    expect(preview()).toMatchObject({ valid: true, turn: 2 });
    expect(cells(preview())).toBe("10,10:2x3");
  });

  it("places what it shows: every place a turned preview allows covers or touches the pressed tile", () => {
    const { tools, town, preview, sent } = setup();
    for (let x = 0; x < 20; x++) town.water.add(key(x, 12));
    tools.choose({ kind: "building", id: "store" });
    tools.hover(at(10, 11), PLAIN);
    tools.rotate();
    const piece = preview()?.pieces[0];
    expect(piece).toMatchObject({ w: 3, h: 2, valid: true });
    tools.confirm();
    expect(sent).toEqual([{ kind: "placeBuilding", building: "store", x: piece?.x, y: piece?.y, turn: 1 }]);
  });

  it("keeps the heading for the next one, and forgets it when the tool is put away or another is taken", () => {
    const { tools, sent, answer } = setup();
    const place = (x: number): void => {
      tools.press(at(x, 2), PLAIN);
      tools.release(at(x, 2), PLAIN);
      answer();
    };
    tools.choose({ kind: "building", id: "well" });
    tools.hover(at(1, 2), PLAIN);
    tools.rotate();
    place(1);
    place(3);
    tools.choose({ kind: "building", id: "granary" });
    expect(tools.turn).toBeNull();
    tools.choose({ kind: "building", id: "well" });
    place(5);
    tools.rotate();
    tools.cancel();
    expect(tools.turn).toBeNull();
    tools.choose({ kind: "building", id: "well" });
    place(7);
    expect(sent.map((command) => ("turn" in command ? command.turn : null))).toEqual([1, 1, null, null]);
  });

  it("shows the ghost again where it was when it is turned with the pointer off the map", () => {
    const { tools, preview } = setup();
    tools.choose({ kind: "building", id: "well" });
    tools.hover(at(4, 4), PLAIN);
    tools.hover(null, PLAIN);
    expect(preview()).toBeNull();
    tools.rotate();
    expect(cells(preview())).toBe("4,4");
    tools.hover(null, PLAIN);
    expect(preview()?.turn).toBe(1);
    tools.hover(at(6, 6), PLAIN);
    expect(cells(preview())).toBe("6,6");
    tools.hover(null, PLAIN);
    expect(preview()).toBeNull();
  });

  it("does nothing for what has no front of its own: lots, plots, a garden, a road, an empty hand", () => {
    for (const choice of [{ kind: "building", id: "house_lot" }, { kind: "building", id: "flood_plot" }, { kind: "building", id: "garden" }, { kind: "road", id: "road_dirt" }, null] as const) {
      const { tools, out } = setup();
      tools.choose(choice);
      tools.hover(at(4, 4), PLAIN);
      tools.rotate();
      expect(tools.turn).toBeNull();
      expect(out.turned).toEqual([]);
    }
  });
});

describe("lot rectangle tool (FR-HOUS-01)", () => {
  it("fills the rectangle with a grid of lots: one command for each lot that fits", () => {
    const { tools, town, sent, preview, dragOver } = setup();
    town.water.add("4,2");
    tools.choose({ kind: "building", id: "house_lot" });
    expect(tools.tool).toEqual({ kind: "lots", id: "house_lot" });
    dragOver(at(1, 1), at(6, 4));
    expect(cells(preview())).toBe("1,1:2x2 3,1:2x2! 5,1:2x2 1,3:2x2 3,3:2x2 5,3:2x2");
    expect(preview()).toMatchObject({ valid: true, reason: null, cost: 50 });
    tools.release(at(6, 4), PLAIN);
    expect(sent).toEqual([[1, 1], [5, 1], [1, 3], [3, 3], [5, 3]].map(([x, y]) => ({ kind: "placeBuilding", building: "house_lot", x, y })));
  });

  it("refuses a rectangle where no lot fits, with the first lot's reason", () => {
    const { tools, town, sent, out, dragAndDrop } = setup();
    town.water.add("1,1").add("3,1");
    tools.choose({ kind: "building", id: "house_lot" });
    dragAndDrop(at(1, 1), at(4, 2));
    expect(sent).toEqual([]);
    expect(out.refusals).toEqual([{ reason: "reject.building.terrain", tile: at(1, 1) }]);
  });

  it("offers the undo for the lots the simulation accepted, and shows the reason for one it refused", () => {
    const { tools, out, dragAndDrop, answer } = setup();
    tools.choose({ kind: "building", id: "house_lot" });
    dragAndDrop(at(0, 0), at(5, 1));
    answer({ 1: { reason: "reject.building.road", x: 2, y: 0 } });
    expect(out.refusals).toEqual([{ reason: "reject.building.road", tile: at(2, 0) }]);
    expect(out.undoOffers).toHaveLength(1);
    expect(out.undoOffers[0]).toMatchObject({ kind: "lots", id: "house_lot", nameKey: "building.house_lot.name" });
    expect(out.undoOffers[0]?.pieces.map((piece) => key(piece.x, piece.y))).toEqual(["0,0", "4,0"]);
  });

  it("works the same when the core takes the whole rectangle as one command", () => {
    const { tools, sent, out, dragAndDrop, answer } = setup({ lotsAsOne: true });
    tools.choose({ kind: "building", id: "house_lot" });
    dragAndDrop(at(0, 0), at(3, 3));
    expect(sent).toEqual([{ kind: "testPlot", rect: { x: 0, y: 0, w: 4, h: 4 } }]);
    answer();
    expect(out.undoOffers[0]?.pieces).toHaveLength(4);
  });
});

describe("plot rectangle tool (FR-FARM-01)", () => {
  it("draws the plot as the dragged rectangle, paid by the tile", () => {
    const { tools, sent, preview, dragOver } = setup({ withPlot: true });
    tools.choose({ kind: "building", id: "flood_plot" });
    expect(tools.tool).toEqual({ kind: "plot", id: "flood_plot" });
    dragOver(at(5, 5), at(2, 3));
    expect(cells(preview())).toBe("2,3:4x3");
    expect(preview()).toMatchObject({ valid: true, cost: 36 });
    tools.release(at(2, 3), PLAIN);
    expect(sent).toEqual([{ kind: "testPlot", rect: { x: 2, y: 3, w: 4, h: 3 } }]);
  });

  it("stands for the smallest plot before a drag, and a click places it", () => {
    const { tools, sent, preview } = setup({ withPlot: true });
    tools.choose({ kind: "building", id: "flood_plot" });
    tools.hover(at(3, 3), PLAIN);
    expect(cells(preview())).toBe("3,3:2x2");
    tools.press(at(3, 3), PLAIN);
    tools.release(at(3, 3), PLAIN);
    expect(sent).toEqual([{ kind: "testPlot", rect: { x: 3, y: 3, w: 2, h: 2 } }]);
  });

  it("refuses a side below the smallest or above the largest, naming the limit", () => {
    const { tools, sent, out, preview, dragOver, dragAndDrop } = setup({ withPlot: true });
    tools.choose({ kind: "building", id: "flood_plot" });
    dragOver(at(0, 0), at(4, 0));
    expect(preview()).toMatchObject({ valid: false, reason: "ui.refuse.plotTooSmall", reasonParams: { min: 2 } });
    tools.release(at(4, 0), PLAIN);
    dragAndDrop(at(0, 0), at(6, 2));
    expect(sent).toEqual([]);
    expect(out.refusals).toEqual([
      { reason: "ui.refuse.plotTooSmall", tile: at(4, 0), params: { min: 2 } },
      { reason: "ui.refuse.plotTooLarge", tile: at(6, 2), params: { w: 7, h: 3, max: 6 } },
    ]);
  });

  it("passes on the world's reason, and says so while the core has no plot command", () => {
    const first = setup({ withPlot: true });
    first.town.blocked.add("1,1");
    first.tools.choose({ kind: "building", id: "flood_plot" });
    first.dragAndDrop(at(1, 1), at(3, 3));
    expect(first.out.refusals).toEqual([{ reason: "reject.building.occupied", tile: at(3, 3) }]);

    const second = setup();
    second.tools.choose({ kind: "building", id: "flood_plot" });
    second.dragAndDrop(at(1, 1), at(3, 3));
    expect(second.sent).toEqual([]);
    expect(second.out.refusals).toEqual([{ reason: "ui.refuse.notYet", tile: at(3, 3) }]);
    expect(second.tools.tool.kind).toBe("plot");
  });
});

describe("demolish tool (FR-ROAD-07)", () => {
  it("previews the count and sends one command for the dragged rectangle", () => {
    const { tools, town, sent, out, preview, dragOver, answer } = setup();
    town.demolish = count({ buildings: 3, roadTiles: 5, occupiedHouses: 0, refund: 40 });
    tools.choose({ kind: "demolish", id: "" });
    expect(tools.tool).toEqual({ kind: "demolish", id: "" });
    dragOver(at(6, 4), at(2, 2));
    expect(preview()).toMatchObject({ tool: "demolish", valid: true, demolish: { buildings: 3, roadTiles: 5, refund: 40 } });
    expect(cells(preview())).toBe("2,2:5x3");
    tools.release(at(2, 2), PLAIN);
    expect(sent).toEqual([{ kind: "demolishArea", x0: 2, y0: 2, x1: 6, y1: 4 }]);
    expect(out.confirms).toEqual([]);
    // Where the shell cannot go back, a demolish has no undo, and it ends the offer that was open.
    answer();
    expect(out.undoOffers).toEqual([null]);
  });

  it("takes a clearing back through the shell, once, and says so when that is no longer possible (D-4)", () => {
    const { tools, town, sent, out, dragAndDrop, answer } = setup({ withClearingUndo: true, withUndo: true });
    town.demolish = count({ buildings: 1, refund: 12 });
    tools.choose({ kind: "demolish", id: "" });
    dragAndDrop(at(2, 2), at(2, 2));
    answer();
    // The shell made the offer itself: the placement offer is not withdrawn.
    expect(out.clearing).toEqual(["offer"]);
    expect(out.undoOffers).toEqual([]);
    tools.undo();
    expect(out.clearing).toEqual(["offer", "undo"]);
    expect(out.undoOffers).toEqual([null]);
    // No command went to the town for it, and a second undo finds nothing.
    expect(sent).toHaveLength(1);
    expect(out.refusals).toEqual([]);
    tools.undo();
    expect(out.refusals.map((refusal) => refusal.reason)).toEqual(["reject.undo.nothing"]);

    // A clearing whose time has passed: the shell says no, and the player is told.
    dragAndDrop(at(2, 2), at(2, 2));
    answer();
    out.clearingPossible = false;
    tools.undo();
    expect(out.refusals.map((refusal) => refusal.reason)).toEqual(["reject.undo.nothing", "reject.undo.nothing"]);

    // A clearing the shell would not offer ends every offer, as before.
    dragAndDrop(at(2, 2), at(2, 2));
    answer();
    expect(out.undoOffers.at(-1)).toBeNull();

    // A placement after a clearing has its own undo: the clearing is not asked for again.
    out.clearingPossible = true;
    dragAndDrop(at(2, 2), at(2, 2));
    answer();
    tools.choose({ kind: "building", id: "well" });
    tools.press(at(5, 5), PLAIN);
    tools.release(at(5, 5), PLAIN);
    answer();
    const asked = out.clearing.length;
    tools.undo();
    expect(out.clearing).toHaveLength(asked);
    expect(sent.at(-1)).toMatchObject({ kind: "testUndo" });
  });

  it("asks before a complete monument goes, says which, and gives the word to the town only after a yes (FR-MONU-09)", () => {
    const { tools, town, sent, out, dragAndDrop } = setup();
    tools.choose({ kind: "demolish", id: "" });
    town.demolish = count({ buildings: 1, monument: "building.marker_stair.name" });
    dragAndDrop(at(0, 0), at(1, 1));
    expect(sent).toEqual([]);
    expect(out.confirms).toMatchObject([{ monument: "building.marker_stair.name" }]);
    tools.answerConfirm(true);
    expect(sent).toMatchObject([{ kind: "demolishArea", monument: true }]);
  });

  it("asks before a building with goods or workers goes, and before a long stretch of road (D-4)", () => {
    const { tools, town, sent, out, dragAndDrop } = setup();
    tools.choose({ kind: "demolish", id: "" });
    town.demolish = count({ buildings: 1, inUse: 1, refund: 20 });
    dragAndDrop(at(0, 0), at(1, 1));
    expect(sent).toEqual([]);
    expect(out.confirms).toEqual([{ kind: "demolish", buildings: 1, roadTiles: 0, occupiedHouses: 0, inUse: 1, lost: NOTHING_LOST, kinds: [], refund: 20 }]);
    tools.answerConfirm(false);
    // Sixteen tiles of road go without a question, the seventeenth asks.
    town.demolish = count({ roadTiles: 16 });
    dragAndDrop(at(0, 0), at(15, 0));
    expect(sent).toHaveLength(1);
    town.demolish = count({ roadTiles: 17 });
    dragAndDrop(at(0, 0), at(16, 0));
    expect(sent).toHaveLength(1);
    expect(out.confirms.at(-1)).toMatchObject({ buildings: 0, roadTiles: 17, inUse: 0 });
    tools.answerConfirm(true);
    expect(sent).toHaveLength(2);
  });

  it("refuses an empty area", () => {
    const { tools, sent, out, dragAndDrop } = setup();
    tools.choose({ kind: "demolish", id: "" });
    dragAndDrop(at(0, 0), at(2, 2));
    expect(sent).toEqual([]);
    expect(out.refusals).toEqual([{ reason: "reject.demolish.nothingThere", tile: at(2, 2) }]);
  });

  it("asks for the same picture again while the pointer stays on one thing", () => {
    const { tools, town, out } = setup();
    town.demolish = count({ buildings: 1 });
    tools.choose({ kind: "demolish", id: "" });
    tools.hover(at(2, 2), PLAIN);
    tools.hover(at(2, 2), PLAIN);
    const [first, second] = out.previews.slice(-2);
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    tools.hover(at(3, 2), PLAIN);
    expect(out.previews.at(-1)).not.toBe(first);
  });

  it("gives the core's reason when something stands there but may not go", () => {
    const { tools, town, sent, out, preview, dragAndDrop } = setup();
    town.demolish = count({ buildings: 1, reason: "reject.building.occupied" });
    tools.choose({ kind: "demolish", id: "" });
    tools.hover(at(2, 2), PLAIN);
    expect(preview()).toMatchObject({ valid: false, reason: "reject.building.occupied" });
    dragAndDrop(at(2, 2), at(2, 2));
    expect(sent).toEqual([]);
    expect(out.refusals.map((refusal) => refusal.reason)).toEqual(["reject.building.occupied"]);
  });

  it("asks before removing a house with residents, and sends only after a yes", () => {
    const { tools, town, sent, out, preview, dragAndDrop } = setup();
    town.demolish = count({ buildings: 2, roadTiles: 0, occupiedHouses: 1, refund: null });
    tools.choose({ kind: "demolish", id: "" });
    dragAndDrop(at(0, 0), at(3, 3));
    expect(sent).toEqual([]);
    expect(out.confirms).toEqual([{ kind: "demolish", buildings: 2, roadTiles: 0, occupiedHouses: 1, inUse: 0, lost: NOTHING_LOST, kinds: [], refund: null }]);
    // While the question is open the map does not start another gesture.
    tools.press(at(8, 8), PLAIN);
    tools.release(at(9, 9), PLAIN);
    expect(sent).toEqual([]);
    tools.answerConfirm(true);
    expect(sent).toEqual([{ kind: "demolishArea", x0: 0, y0: 0, x1: 3, y1: 3 }]);
    expect(out.confirmClosed).toBe(1);
    // The tool stays, but aims at nothing until the pointer is over the map again.
    expect(tools.tool.kind).toBe("demolish");
    expect(preview()).toBeNull();
    tools.hover(at(5, 5), PLAIN);
    expect(preview()?.tool).toBe("demolish");
  });

  it("asks above the confirmation count and sends nothing after a no", () => {
    const { tools, town, sent, out, dragAndDrop } = setup();
    town.demolish = count({ buildings: 8, roadTiles: 0, occupiedHouses: 0, refund: null });
    tools.choose({ kind: "demolish", id: "" });
    dragAndDrop(at(0, 0), at(9, 9));
    expect(out.confirms).toEqual([]);
    expect(sent).toHaveLength(1);
    town.demolish = count({ buildings: 9, roadTiles: 0, occupiedHouses: 0, refund: null });
    dragAndDrop(at(0, 0), at(9, 9));
    expect(out.confirms).toEqual([{ kind: "demolish", buildings: 9, roadTiles: 0, occupiedHouses: 0, inUse: 0, lost: NOTHING_LOST, kinds: [], refund: null }]);
    tools.answerConfirm(false);
    expect(sent).toHaveLength(1);
    expect(tools.tool.kind).toBe("demolish");
    // An answer nobody asked for does nothing.
    tools.answerConfirm(true);
    expect(sent).toHaveLength(1);
  });

  it("withdraws the question when the tool is put down", () => {
    const { tools, town, sent, out, dragAndDrop } = setup();
    town.demolish = count({ buildings: 1, roadTiles: 0, occupiedHouses: 1, refund: null });
    tools.choose({ kind: "demolish", id: "" });
    dragAndDrop(at(0, 0), at(1, 1));
    expect(tools.cancel()).toBe(true);
    expect(out.confirmClosed).toBe(1);
    tools.answerConfirm(true);
    expect(sent).toEqual([]);
  });

  it("demolishes one building from the inspector along the same path", () => {
    const { tools, town, sent, out } = setup();
    town.demolish = count({ buildings: 1, roadTiles: 0, occupiedHouses: 0, refund: null });
    tools.demolishArea({ x: 4, y: 4, w: 1, h: 1 });
    expect(sent).toEqual([{ kind: "demolishArea", x0: 4, y0: 4, x1: 4, y1: 4 }]);
    town.demolish = count({ buildings: 1, roadTiles: 0, occupiedHouses: 1, refund: null });
    tools.demolishArea({ x: 6, y: 6, w: 1, h: 1 });
    expect(out.confirms).toHaveLength(1);
    tools.answerConfirm(true);
    expect(sent).toHaveLength(2);
  });
});

describe("undo (FR-ROAD-08)", () => {
  it("offers the last accepted placement and takes it back with the core's undo command", () => {
    const { tools, sent, out, dragAndDrop, answer } = setup({ withUndo: true });
    tools.choose({ kind: "road", id: "road_dirt" });
    dragAndDrop(at(0, 0), at(2, 0));
    expect(out.undoOffers).toEqual([]); // not before the simulation has accepted it
    answer();
    expect(out.undoOffers).toHaveLength(1);
    expect(out.undoOffers[0]).toMatchObject({ kind: "road", id: "road_dirt", nameKey: "road.road_dirt.name", path: [0, 0, 1, 0, 2, 0] });
    tools.undo();
    expect(sent[1]).toEqual({ kind: "testUndo", of: "road_dirt" });
    answer();
    expect(out.undoOffers).toEqual([expect.anything(), null]);
    // Taken back once: there is nothing more to undo.
    tools.undo();
    expect(sent).toHaveLength(2);
    expect(out.refusals).toEqual([{ reason: "reject.undo.nothing", tile: null }]);
  });

  it("names only the newest placement", () => {
    const { tools, out, dragAndDrop, answer } = setup({ withUndo: true });
    tools.choose({ kind: "road", id: "road_dirt" });
    dragAndDrop(at(0, 0), at(2, 0));
    answer();
    tools.choose({ kind: "building", id: "well" });
    tools.press(at(5, 5), PLAIN);
    tools.release(at(5, 5), PLAIN);
    answer();
    expect(out.undoOffers.map((offer) => offer?.id)).toEqual(["road_dirt", "well"]);
  });

  it("shows the simulation's reason when the undo is refused, takes the chip away and gives the same reason again (breaker D-7 of mission 2)", () => {
    const { tools, out, sent, dragAndDrop, answer } = setup({ withUndo: true });
    tools.choose({ kind: "building", id: "house_lot" });
    dragAndDrop(at(0, 0), at(1, 1));
    answer();
    tools.undo();
    answer({ 1: { reason: "reject.undo.used", x: -1, y: -1 } });
    expect(out.refusals).toEqual([{ reason: "reject.undo.used", tile: null }]);
    expect(out.undoOffers).toEqual([expect.objectContaining({ id: "house_lot" }), null]);
    tools.undo();
    expect(sent).toHaveLength(3);
  });

  it("says so when there is nothing to take back, or when the core has no undo yet", () => {
    const first = setup({ withUndo: true });
    first.tools.undo();
    expect(first.out.refusals).toEqual([{ reason: "reject.undo.nothing", tile: null }]);
    const second = setup();
    second.tools.choose({ kind: "building", id: "well" });
    second.tools.press(at(1, 1), PLAIN);
    second.tools.release(at(1, 1), PLAIN);
    second.answer();
    second.tools.undo();
    expect(second.sent).toHaveLength(1);
    expect(second.out.refusals).toEqual([{ reason: "ui.refuse.notYet", tile: null }]);
  });
});

describe("choosing tools", () => {
  it("tells the shell of every change and checks the ghost again when the town changes", () => {
    const { tools, town, out, preview } = setup();
    tools.choose({ kind: "building", id: "well" });
    tools.choose({ kind: "building", id: "well" }); // the same again: no second report
    tools.hover(at(2, 2), PLAIN);
    expect(preview()?.valid).toBe(true);
    town.blocked.add("2,2");
    tools.refresh();
    expect(preview()?.valid).toBe(false);
    tools.choose(null);
    expect(out.tools).toEqual([{ kind: "building", id: "well" }, { kind: "inspect", id: "" }]);
    expect(preview()).toBeNull();
    // The ghost goes away when the pointer leaves the map.
    tools.choose({ kind: "road", id: "road_dirt" });
    tools.hover(at(1, 1), PLAIN);
    tools.hover(null, PLAIN);
    expect(preview()).toBeNull();
  });

  it("a path of the building's own is paid from the same purse: without the rings for both the warning stays, and nothing but the building is sent", () => {
    const plan = (funds: number) => {
      const t = setup({ funds });
      t.town.offRoad.add("3,3");
      const world: ToolWorld = { ...t.world, pathToRoad: () => ({ road: "road_dirt", tiles: [{ x: 6, y: 4 }, { x: 7, y: 4 }] }) };
      const previews: (ToolPreview | null)[] = [];
      const sent: AnyCommand[] = [];
      const tools = createToolController({ world, commands: t.commands, sink: { ...t.sink, preview: (preview) => void previews.push(preview), send: (command) => sent.push(command as AnyCommand) - 1 } });
      tools.choose({ kind: "building", id: "granary" });
      tools.hover({ x: 3, y: 3 }, { flipBend: false });
      const seen = previews[previews.length - 1];
      tools.press({ x: 3, y: 3 }, { flipBend: false });
      tools.release({ x: 3, y: 3 }, { flipBend: false });
      return { seen, sent };
    };
    const both = plan(124);
    expect(both.seen).toMatchObject({ valid: true, cost: 124, ownPath: { cost: 4 } });
    expect(both.seen?.warning).toBeUndefined();
    expect(both.sent).toEqual([{ kind: "placeRoad", road: "road_dirt", path: [6, 4, 7, 4] }, { kind: "placeBuilding", building: "granary", x: 3, y: 3 }]);
    const short = plan(123);
    expect(short.seen).toMatchObject({ valid: true, cost: 120, warning: "warn.building.noRoadBeside" });
    expect(short.seen?.ownPath).toBeUndefined();
    expect(short.sent).toHaveLength(1);
  });
});
