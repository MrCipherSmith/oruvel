// The tool ports over the simulation, the loop and the bridge. Every verdict is the core's
// own (FR-UI-03, SIM-M15): roads, buildings, plots and clearings are asked through the
// view's `canPlace...` queries, and the commands are the core's.
//
// Two answers are shaped here:
//   - The purse. The core refuses what cannot be paid for with "reject.funds.short"; the
//     tools ask for tiles first and compare the price with what may be spent themselves,
//     because they can then say how many rings are missing. What may be spent is the purse
//     plus the debt the Council allows: a town may build on debt down to the core's debt
//     limit (PRD FR-ECON-06). The core still checks the command.
//   - The way lots are laid out: content does not say which kinds are laid out by rectangle;
//     the role "house" stands for it, as it does in the core's "placeLots".
//
// Words (`explainRefusal`). The core answers with a reason code and no numbers. Two of its
// reasons leave a first-time player guessing, so the shell says them with the facts of the
// building in hand, read from content: "too far from a road" names how near is near enough
// for this kind, and "this ground cannot carry a building" names the ground the kind needs.
// The verdict stays the core's; only the sentence is fuller.
//
// The hint's extra lines (`hintOf`). Under an accepted price the hint says two things the
// price alone does not: that it would be paid on debt, with what the town would then owe
// and what would be left to the Council's limit (PRD FR-ECON-04, FR-ECON-06; browser round
// 1, efficiency player D-2), and, for a plot, whether the flood reaches the ground under
// the rectangle (`guide/floodOutlook.ts`; evening builder D-1).
//
// Reach (`onReach`). While a water source or a house lot is in hand, and while a water
// source is selected, the ground each water source serves is handed to the renderer as tile
// rectangles (the core's `reach` and `reachAt`), the ghost's own included.

import type { ContentDb, TextKey } from "@rc/content";
import type { Command, SimView } from "@rc/sim-core";
import type { ClearingKindSample, HintSample, InspectorActionId, SelectionRef, TextParams, ToolChoice } from "@rc/ui";

import { createFloodOutlook, type FloodLine } from "../guide/floodOutlook";
import type { Tile } from "../input/viewPort";
import { createDemolishCount } from "./clearing";
import type { ClearingUndo, RewindSim } from "./clearingUndo";
import type { Placement, ReasonCode, TileRect, ToolCommands, ToolPreview, ToolSink, ToolState, ToolWorld } from "./ports";
import { createToolController, type ToolCommandResult, type ToolController } from "./toolMachine";
import { ENTRY_REACH_TILES, type ToolTunables } from "./tunables";

/** Reasons that are not about the ground: the tools judge them for the whole gesture. */
const FUNDS_SHORT: ReasonCode = "reject.funds.short";
const ROAD_THERE: ReasonCode = "reject.road.nothingToDo";

/** A reason in words: the key to show and what fills its gaps. */
export interface Explained {
  readonly key: ReasonCode;
  readonly params?: TextParams;
}

const tiles = (count: number): { readonly key: string; readonly count: number } => ({ key: "guide.span.tiles", count });

/**
 * A refusal about the building kind in hand, said with the kind's own facts (see the
 * header). Every other reason, and every reason without a known kind, passes unchanged.
 */
export function explainRefusal(content: ContentDb, kindId: string, reason: ReasonCode, params?: TextParams): Explained {
  const kind = content.buildings.find((found) => found.id === kindId);
  const same: Explained = params === undefined ? { key: reason } : { key: reason, params };
  if (kind === undefined) return same;
  const building = { key: kind.nameKey };
  if (reason === "reject.building.tooFarFromRoad" && kind.roadAccess === "within") {
    return { key: "ui.refuse.tooFarFromRoad", params: { building, reach: tiles(kind.roadDistance) } };
  }
  if (reason === "reject.building.terrain") {
    const grounds = (kind.placeOn ?? []).map((index) => content.terrain[index]?.id);
    if (grounds.length === 1 && grounds[0] === "floodplain") return { key: "ui.refuse.needsGround.floodplain", params: { building } };
    if (grounds.length === 1 && grounds[0] === "land") return { key: "ui.refuse.needsGround.land", params: { building } };
  }
  return same;
}

/** A warning about an allowed place, said with the name of the building in hand. */
export function explainWarning(content: ContentDb, kindId: string, warning: ReasonCode): Explained {
  const kind = content.buildings.find((found) => found.id === kindId);
  return kind === undefined ? { key: warning } : { key: warning, params: { building: { key: kind.nameKey } } };
}

export function createSimToolWorld(view: SimView, content: ContentDb): ToolWorld {
  const grid = view.grid;
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < grid.width && y < grid.height;
  // Whether the city has a purse is settled when it is founded.
  const { sandbox } = view.city();
  const ground = (reason: ReasonCode | null): ReasonCode | null => (reason === FUNDS_SHORT ? null : reason);
  /** The living walker that stands on, comes from or goes to a tile, or -1. */
  const walkerAt = (tile: number): number => {
    const walkers = view.walkers;
    for (let slot = 0; slot < walkers.slots; slot++) {
      if (walkers.alive[slot] === 1 && (walkers.fromTile[slot] === tile || walkers.toTile[slot] === tile)) return walkers.idAt(slot);
    }
    return -1;
  };
  const roadIndex = (id: string): number => content.roads.findIndex((road) => road.id === id);
  return {
    building(id) {
      const kind = content.buildings.find((found) => found.id === id);
      if (kind === undefined) return null;
      return {
        nameKey: kind.nameKey, w: kind.w, h: kind.h, cost: kind.cost,
        drawn: kind.plot === null ? null : { minSide: kind.plot.minSide, maxSide: kind.plot.maxSide, costPerTile: kind.plot.costPerTile },
        byRectangle: kind.role === "house",
      };
    },
    road(id) {
      const road = content.roads[roadIndex(id)];
      return road === undefined ? null : { nameKey: road.nameKey, cost: road.cost };
    },
    checkBuilding: (id, x, y) => ground(view.canPlaceBuilding(id, x, y)),
    warnBuilding: (id, x, y) => view.placementWarning(id, x, y),
    checkPlot: (id, rect) => ground(view.canPlacePlot(id, rect.x, rect.y, rect.x + rect.w - 1, rect.y + rect.h - 1).reason),
    checkRoadTile(road, x, y) {
      const reason = ground(view.canPlaceRoad(road, [x, y]).reason);
      return reason === ROAD_THERE ? null : reason;
    },
    checkRoadPath(road, path) {
      const answer = view.canPlaceRoad(road, path);
      const reason = ground(answer.reason);
      return reason === null || reason === ROAD_THERE ? null : { reason, x: answer.x, y: answer.y };
    },
    hasRoad(road, x, y) {
      const index = roadIndex(road);
      return index >= 0 && inside(x, y) && grid.layers.road[y * grid.width + x] === index + 1;
    },
    demolishCount: createDemolishCount(view, content),
    spendable: () => (sandbox ? null : view.funds - content.economy.debtLimit),
    thingAt(tile) {
      if (inside(tile.x, tile.y)) {
        const index = tile.y * grid.width + tile.x;
        const walker = walkerAt(index);
        if (walker >= 0) return { kind: "walker", id: walker };
        const building = grid.layers.occupant[index] ?? -1;
        if (building >= 0) return { kind: "building", id: building };
        // The waymark of the valley's entry is drawn larger than its tile: a click on it, or
        // on its ring, opens the entry's own panel and not the ground beside it.
        const entry = view.entryTile;
        if (entry >= 0 && Math.abs(tile.x - (entry % grid.width)) <= ENTRY_REACH_TILES && Math.abs(tile.y - Math.floor(entry / grid.width)) <= ENTRY_REACH_TILES) {
          return { kind: "tile", x: entry % grid.width, y: Math.floor(entry / grid.width) };
        }
      }
      return { kind: "tile", x: tile.x, y: tile.y };
    },
  };
}

const corners = (rect: TileRect): { x0: number; y0: number; x1: number; y1: number } =>
  ({ x0: rect.x, y0: rect.y, x1: rect.x + rect.w - 1, y1: rect.y + rect.h - 1 });

/** The commands of the core. */
export function createSimToolCommands(): ToolCommands {
  return {
    placeRoad: (road, path) => ({ kind: "placeRoad", road, path }),
    placeBuilding: (building, x, y) => ({ kind: "placeBuilding", building, x, y }),
    // One command for the whole block: it costs one undo to take back.
    placeLots: (building, _lots, area) => [{ kind: "placeLots", building, ...corners(area) }],
    placePlot: (building, rect) => ({ kind: "placePlot", building, ...corners(rect) }),
    demolish: (rect) => ({ kind: "demolishArea", ...corners(rect) }),
    undo: () => [{ kind: "undoLastPlacement" }],
  };
}

/** The part of the loop the tools use. */
export interface ToolLoop {
  enqueue(command: Command): { readonly ticket: number };
  onCommandResults(listener: (results: readonly ToolCommandResult[]) => void): () => void;
  onEvents(listener: () => void): () => void;
}

/** The part of the bridge the tools use (`SimBridge` fits). */
export interface ToolBridge {
  connectShell(shell: {
    chooseTool(choice: ToolChoice | null): void;
    undoLast(): void;
    answerConfirm(accepted: boolean): void;
    select(selection: SelectionRef | null): void;
    inspectorAction(selection: SelectionRef, action: InspectorActionId): void;
  }): void;
  setTool(choice: ToolChoice | null): void;
  setSelection(selection: SelectionRef | null): void;
  showRefusal(reasonKey: TextKey, x: number, y: number, params?: TextParams): void;
  /** Takes the refusal away before its time (the pointer moved on, or the next placement succeeded). */
  clearRefusal?(): void;
  setHint(hint: HintSample | null): void;
  /** `hintKey`: what the chip says it does, when that is not the taking back of a placement. */
  offerUndo(nameKey: TextKey, hintKey?: TextKey): void;
  clearUndo(): void;
  askConfirm(confirm: {
    titleKey: TextKey; lines: readonly { key: TextKey; params?: TextParams }[]; acceptKey: TextKey; declineKey: TextKey;
  }): void;
  clearConfirm(): void;
}

export interface SimToolsOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly loop: ToolLoop;
  readonly bridge: ToolBridge;
  /** Where the pointer is, in CSS pixels: refusals appear there (`InputRouter.pointer`). */
  readonly pointer: () => { readonly x: number; readonly y: number };
  /** Who is drawn under the pointer, as what a click on them opens; null when nobody is. */
  readonly personAtPointer?: () => SelectionRef | null;
  /** The renderer's ghost (M1-35 drawing side): called with every preview request. */
  readonly onPreview?: (preview: ToolPreview | null) => void;
  /** The renderer's reach wash: the ground the water sources serve, or null for none (see the header). */
  readonly onReach?: (rects: readonly TileRect[] | null) => void;
  /** Told whether the tool in hand places something that needs level ground: the view then outlines the terraces. */
  readonly onLevelGround?: (needed: boolean) => void;
  /** The renderer's "follow this walker or townsperson". */
  readonly onFollow?: (selection: SelectionRef) => void;
  readonly commands?: Partial<ToolCommands>;
  readonly tunables?: Partial<ToolTunables>;
  /** The way back from a clearing (`clearingUndo.ts`); without it a clearing cannot be taken back. */
  readonly clearing?: Pick<ClearingUndo<RewindSim>, "available" | "undo">;
  /** Called after a clearing was taken back: the town is not the one the mirrors of it knew. */
  readonly onTownReplaced?: () => void;
}

export interface SimTools {
  readonly controller: ToolController;
  disconnect(): void;
}

/** What the hint may say beyond price, reason and warning (see the header). */
export interface HintExtras {
  /** The purse and the lowest it may go; null or absent where there is no purse. */
  readonly purse?: { readonly funds: number; readonly debtLimit: number } | null;
  /** Lines about the ground under a plot's rectangle and the flood. */
  readonly ground?: readonly FloodLine[];
}

/**
 * The line beside the pointer for a preview: its price, or the core's reason against it, or
 * its price with a warning under it. With `content` the reason and the warning are said
 * with the facts of the building in hand (`explainRefusal`).
 */
export function hintOf(
  preview: ToolPreview | null, at: { readonly x: number; readonly y: number }, content?: ContentDb, more: HintExtras = {},
): HintSample | null {
  if (preview === null) return null;
  const purse = more.purse ?? null;
  // Paid on debt: the purse after the price stands below zero.
  const debt = preview.valid && preview.demolish === undefined && purse !== null && preview.cost > 0 && purse.funds - preview.cost < 0
    ? { owed: preview.cost - purse.funds, left: purse.funds - preview.cost - purse.debtLimit }
    : null;
  const ground = preview.valid ? (more.ground ?? []) : [];
  const groundWarning = ground.find((line) => line.warn);
  const groundNote = ground.find((line) => !line.warn);
  const reason = preview.valid || preview.reason === null
    ? null
    : content === undefined ? { key: preview.reason, params: preview.reasonParams } : explainRefusal(content, preview.id, preview.reason, preview.reasonParams);
  const warning = !preview.valid || preview.warning === undefined
    ? null
    : content === undefined ? { key: preview.warning, params: undefined } : explainWarning(content, preview.id, preview.warning);
  return {
    x: at.x, y: at.y,
    reasonKey: reason === null ? null : (reason.key as TextKey),
    ...(reason?.params === undefined ? {} : { reasonParams: reason.params }),
    ...(warning !== null
      ? { warningKey: warning.key as TextKey, ...(warning.params === undefined ? {} : { warningParams: warning.params }) }
      : groundWarning === undefined ? {} : { warningKey: groundWarning.key, ...(groundWarning.params === undefined ? {} : { warningParams: groundWarning.params }) }),
    ...(groundNote === undefined ? {} : { noteKey: groundNote.key, ...(groundNote.params === undefined ? {} : { noteParams: groundNote.params }) }),
    ...(debt === null ? {} : { debt }),
    cost: preview.demolish === undefined ? preview.cost : null,
    ...(preview.demolish === undefined ? {} : { clearing: { kinds: preview.demolish.kinds as readonly ClearingKindSample[], refund: preview.demolish.refund ?? 0 } }),
  };
}

const choiceOf = (tool: ToolState): ToolChoice | null =>
  tool.kind === "inspect" ? null : tool.kind === "demolish" ? { kind: "demolish", id: "" } : { kind: tool.kind === "road" ? "road" : "building", id: tool.id };

/** Builds the tool controller and connects it to the loop, the bridge and the view. */
export function createSimTools(options: SimToolsOptions): SimTools {
  const { view, content, loop, bridge } = options;
  const commands: ToolCommands = { ...createSimToolCommands(), ...options.commands };
  const canUndo = (placement: Placement): boolean => (commands.undo(placement)?.length ?? 0) > 0 && view.canUndo() === null;
  /** The tool in hand; the sink speaks before the controller exists. */
  let inHand: ToolState = { kind: "inspect", id: "" };
  let selected: SelectionRef | null = null;
  let shown: ToolPreview | null = null;
  const floodOutlook = createFloodOutlook(view);
  const hasPurse = !view.city().sandbox;
  const plotKind = (id: string): boolean => content.buildings.find((kind) => kind.id === id)?.plot != null;

  // ---- The reach wash (see the header) ----
  const waterKind = (id: string): boolean => content.buildings.find((kind) => kind.id === id)?.water != null;
  const houseKind = (id: string): boolean => content.buildings.find((kind) => kind.id === id)?.role === "house";
  let reachKey = "";
  const updateReach = (): void => {
    if (options.onReach === undefined) return;
    const rects: TileRect[] = [];
    const buildings = view.buildings;
    const placing = inHand.kind !== "inspect" && inHand.kind !== "demolish" && inHand.kind !== "road";
    if (placing && (waterKind(inHand.id) || houseKind(inHand.id))) {
      for (let slot = 0; slot < buildings.slots; slot++) {
        const reach = buildings.alive[slot] === 1 ? buildings.reach(slot) : null;
        if (reach !== null) rects.push(reach);
      }
      const at = shown?.pieces[0];
      const ghost = at === undefined || !waterKind(inHand.id) ? null : view.reachAt(inHand.id, at.x, at.y);
      if (ghost !== null) rects.push(ghost);
    } else if (inHand.kind === "inspect" && selected?.kind === "building") {
      const slot = buildings.slotOf(selected.id);
      const reach = slot < 0 ? null : buildings.reach(slot);
      if (reach !== null) rects.push(reach);
    }
    const key = rects.map((rect) => `${String(rect.x)},${String(rect.y)},${String(rect.w)},${String(rect.h)}`).join(";");
    if (key === reachKey) return;
    reachKey = key;
    options.onReach(rects.length === 0 ? null : rects);
  };

  // ---- A refusal leaves with the pointer (FR-UI-04): it is about the tile it was raised on. ----
  let aimedAt = "";
  let refusedAt: string | null = null;
  const dropRefusal = (): void => {
    if (refusedAt === null) return;
    refusedAt = null;
    bridge.clearRefusal?.();
  };
  const selectThing = (selection: SelectionRef | null): void => {
    selected = selection;
    bridge.setSelection(selection);
    updateReach();
  };

  const sink: ToolSink = {
    preview(preview) {
      shown = preview;
      options.onPreview?.(preview);
      const rect = preview !== null && preview.tool === "plot" && preview.valid && plotKind(preview.id) ? preview.pieces[0] : undefined;
      bridge.setHint(hintOf(preview, options.pointer(), content, {
        purse: hasPurse ? { funds: view.funds, debtLimit: content.economy.debtLimit } : null,
        ...(rect === undefined ? {} : { ground: floodOutlook(rect) }),
      }));
      updateReach();
    },
    aimed(tile) {
      aimedAt = tile === null ? "" : `${String(tile.x)},${String(tile.y)}`;
      if (refusedAt !== aimedAt) dropRefusal();
    },
    send: (command) => loop.enqueue(command).ticket,
    refuse(reason, _tile: Tile | null, params) {
      const at = options.pointer();
      const said = explainRefusal(content, inHand.id, reason, params);
      refusedAt = aimedAt;
      bridge.showRefusal(said.key as TextKey, at.x, at.y, said.params);
    },
    askConfirm(request) {
      // A stretch of road alone has no buildings to count; its tiles stand in the list of kinds.
      const lines: { key: TextKey; params?: TextParams }[] = request.buildings > 0 ? [{ key: "ui.confirm.demolish.buildings", params: { count: request.buildings } }] : [];
      if (request.occupiedHouses > 0) lines.push({ key: "ui.confirm.demolish.houses", params: { count: request.occupiedHouses } });
      if (request.inUse > 0) lines.push({ key: "ui.confirm.demolish.inUse", params: { count: request.inUse } });
      for (const { nameKey, count } of request.kinds) lines.push({ key: "ui.confirm.demolish.kind", params: { name: { key: nameKey }, count } });
      if (request.refund !== null) lines.push(request.refund === 0 ? { key: "ui.hint.refundNone" } : { key: "ui.confirm.demolish.refund", params: { count: request.refund } });
      const one = request.buildings === 1 && request.kinds.length === 1;
      bridge.askConfirm({ titleKey: one ? "ui.confirm.demolish.titleOne" : "ui.confirm.demolish.title", lines, acceptKey: "ui.confirm.demolish.accept", declineKey: "ui.confirm.demolish.decline" });
    },
    closeConfirm: () => bridge.clearConfirm(),
    offerUndo(placement) {
      // Something was placed: what was refused before it is no longer the news.
      if (placement !== null) dropRefusal();
      // No chip for an undo the core would not take.
      if (placement === null || !canUndo(placement)) bridge.clearUndo();
      else bridge.offerUndo(placement.nameKey as TextKey);
    },
    offerClearingUndo() {
      if (options.clearing?.available() !== true) return false;
      bridge.offerUndo("ui.undo.clearing", "ui.undo.clearingHint");
      return true;
    },
    undoClearing() {
      if (options.clearing?.undo() !== true) return false;
      options.onTownReplaced?.();
      return true;
    },
    toolChanged(tool) {
      inHand = tool;
      options.onLevelGround?.(tool.kind === "building" || tool.kind === "lots" || tool.kind === "plot");
      bridge.setTool(choiceOf(tool));
      updateReach();
    },
    select: selectThing,
  };
  const world = createSimToolWorld(view, content);
  const controller = createToolController({
    // People are drawn larger than their tile, so the picture is asked before the ground.
    world: { ...world, thingAt: (tile) => options.personAtPointer?.() ?? world.thingAt(tile) }, commands, sink,
    ...(options.tunables === undefined ? {} : { tunables: options.tunables }),
  });

  bridge.connectShell({
    chooseTool: (choice) => controller.choose(choice),
    undoLast: () => controller.undo(),
    answerConfirm: (accepted) => controller.answerConfirm(accepted),
    select: selectThing,
    inspectorAction(selection, action) {
      if (action === "follow") return options.onFollow?.(selection);
      if (selection.kind !== "building") return;
      const slot = view.buildings.slotOf(selection.id);
      const kind = content.buildings[view.buildings.kind[slot] ?? -1];
      if (slot < 0 || kind === undefined) return;
      const x = view.buildings.x[slot] ?? 0;
      const y = view.buildings.y[slot] ?? 0;
      if (action === "rebuild") {
        // Checked first, so that a refusal reaches the pointer like any other (FR-UI-04).
        const { reason } = view.canRebuild(x, y);
        if (reason === null) loop.enqueue({ kind: "rebuild", x, y });
        else sink.refuse(reason, { x, y });
        return;
      }
      // One tile of the footprint is enough: the command removes every building it touches.
      controller.demolishArea({ x, y, w: 1, h: 1 });
    },
  });
  const stops = [
    loop.onCommandResults((results) => controller.commandResults(results)),
    // The town changed: what the ghost says may no longer be true.
    loop.onEvents(() => {
      controller.refresh();
      updateReach();
    }),
  ];
  return {
    controller,
    disconnect() {
      for (const stop of stops) stop();
    },
  };
}
