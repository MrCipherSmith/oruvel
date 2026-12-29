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
// 1, efficiency player D-2); for a plot, how often the flood comes to the ground under the
// rectangle and what the plot would give this year (`guide/floodOutlook.ts`; browser round
// 1, evening builder D-1; round 2, first-time player D-1); and for house lots, that no well
// can ever reach them (round 2, evening builder D-1: eight lots were paid for on the word of
// a preview that said only the price).
//
// Reach (`onReach`). While a water source or a house lot is in hand, and while a water
// source is selected, the ground each water source serves is handed to the renderer as tile
// rectangles (the core's `reach` and `reachAt`), the ghost's own included.
//
// Marks (`onMarks`). While a building, house lots or a plot is in hand, the tiles the core
// would accept it on are handed to the renderer with a grade each (`placeMarks.ts`): where
// to go is on the ground before the first tap, for a finger as for a pointer. They are
// worked out when the tool is taken and again when buildings, roads, houses' water or the
// flood's forecast changed, or a building was turned whose footprint then lies the other way;
// never per frame. A refusal about the kind of ground then points
// at the marks (`ui.refuse.needsGround.*`).

import type { ContentDb, TextKey } from "@rc/content";
import type { Command, SimView } from "@rc/sim-core";
import type { ClearingKindSample, HintSample, InspectorActionId, SelectionRef, TextParams, ToolChoice } from "@rc/ui";

import { buildingFacing, headingOf } from "@rc/render-babylon/facing";

import { createFloodOutlook, type FloodLine } from "../guide/floodOutlook";
import { createGroundwater, waterReach } from "../guide/townFacts";
import { copyPolicies, goodPolicyCommand } from "../loop/storeLimits";
import { roundOf } from "../refbook/watchFacts";
import type { Tile } from "../input/viewPort";
import { createDemolishCount } from "./clearing";
import { bridgeOf, crossing, waterOf } from "./bridges";
import { PLACE_NONE, PLACE_POOR, PLACE_ROAD_FIRST, placeMarks } from "./placeMarks";
import type { ClearingUndo, RewindSim } from "./clearingUndo";
import type { DemolishCount, FunFacts, Placement, ReasonCode, TileRect, ToolCommands, ToolPreview, ToolSink, ToolState, ToolWorld } from "./ports";
import { neighbourLines } from "../guide/spoils";
import { createToolController, type ToolCommandResult, type ToolController } from "./toolMachine";
import { ENTRY_REACH_TILES, type ToolTunables } from "./tunables";

/** A mark nearer than this share of the view to an edge of the screen is told as lying beyond that edge: panels stand along the edges. */
const MARKS_SCREEN_MARGIN = 0.1;

/** Reasons that are not about the ground: the tools judge them for the whole gesture. */
const FUNDS_SHORT: ReasonCode = "reject.funds.short";
const ROAD_THERE: ReasonCode = "reject.road.nothingToDo";

/** The four sides of a tile. */
const NEIGHBOURS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** A reason in words: the key to show and what fills its gaps. */
export interface Explained {
  readonly key: ReasonCode;
  readonly params?: TextParams;
}

const tiles = (count: number): { readonly key: string; readonly count: number } => ({ key: "guide.span.tiles", count });

/** The sentence that points at the marks on the ground when nothing says on which side of the screen they lie. */
const MARKS_HERE: TextKey = "ui.marks.where.here";

/**
 * A refusal about the building kind in hand, said with the kind's own facts (see the
 * header). A refusal about the ground itself (its kind, its water, its levels) ends with
 * `where`: the sentence that points at the marks on the ground and, when the nearest of
 * them is off screen, at the side it lies on. Every other reason, and every reason without a
 * known kind, passes unchanged.
 */
export function explainRefusal(content: ContentDb, kindId: string, reason: ReasonCode, params?: TextParams, where: TextKey = MARKS_HERE): Explained {
  const kind = content.buildings.find((found) => found.id === kindId);
  const same: Explained = params === undefined ? { key: reason } : { key: reason, params };
  if (kind === undefined) return same;
  const building = { key: kind.nameKey };
  const ground = { building, where: { key: where } };
  if (reason === "reject.building.tooFarFromRoad" && kind.roadAccess === "within") {
    return { key: "ui.refuse.tooFarFromRoad", params: { building, reach: tiles(kind.roadDistance) } };
  }
  // A plot may lie on one band of the plain only, and the bands run along the river: say which way to draw.
  if (reason === "reject.building.uneven") return kind.plot !== null ? { key: "ui.refuse.uneven.plot" } : { key: "ui.refuse.uneven.building", params: ground };
  if (reason === "reject.building.groundwater") return { key: "ui.refuse.groundwater", params: ground };
  // The kind of ground: said with where to go (the marks on the ground, see the header), not only with where not.
  if (reason === "reject.building.terrain") {
    const grounds = (kind.placeOn ?? []).map((index) => content.terrain[index]?.id);
    if (grounds.length === 1 && grounds[0] === "floodplain") return { key: "ui.refuse.needsGround.floodplain", params: ground };
    // A kind that needs groundwater has a narrower answer than "dry ground": the dry edge of the plain.
    if (grounds.length === 1 && grounds[0] === "land") return { key: kind.needsGroundwater ? "ui.refuse.needsGround.well" : "ui.refuse.needsGround.land", params: ground };
  }
  return same;
}

/** A warning about an allowed place, said with the name of the building in hand. */
export function explainWarning(content: ContentDb, kindId: string, warning: ReasonCode, params?: TextParams): Explained {
  const kind = content.buildings.find((found) => found.id === kindId);
  return kind === undefined ? { key: warning, ...(params === undefined ? {} : { params }) } : { key: warning, params: { building: { key: kind.nameKey } } };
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
        turns: kind.role !== "house" && view.hasFront(id),
      };
    },
    road(id) {
      const road = content.roads[roadIndex(id)];
      return road === undefined ? null : { nameKey: road.nameKey, cost: road.cost, ...(road.paving === null ? {} : { paveReach: road.paving.radius }), ...(road.bridge === null ? {} : { bridge: true as const }) };
    },
    checkBuilding: (id, x, y, turn) => ground(view.canPlaceBuilding(id, x, y, turn)),
    warnBuilding: (id, x, y, turn) => view.placementWarning(id, x, y, turn),
    pathToRoad(rect, most) {
      const road = content.roads.find((kind) => kind.bridge === null && kind.paving === null);
      if (road === undefined) return null;
      const covered = (x: number, y: number): boolean => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
      const joins = (from: Tile, to: Tile): boolean => {
        const reason = ground(view.canPlaceRoad(road.id, [from.x, from.y, to.x, to.y]).reason);
        return reason === null || reason === ROAD_THERE;
      };
      // Breadth first from the sides of the footprint, in a fixed order: the shortest path, and the same one every time.
      let edge: { readonly at: Tile; readonly path: readonly Tile[] }[] = [];
      const seen = new Set<number>();
      const reach = (x: number, y: number, from: { readonly at: Tile; readonly path: readonly Tile[] } | null, into: typeof edge): void => {
        if (!inside(x, y) || covered(x, y) || seen.has(y * grid.width + x) || ground(view.canPlaceRoad(road.id, [x, y]).reason) !== null) return;
        const at = { x, y };
        if (from !== null && !joins(from.at, at)) return;
        seen.add(y * grid.width + x);
        into.push({ at, path: [...(from?.path ?? []), at] });
      };
      for (let x = rect.x; x < rect.x + rect.w; x++) for (const y of [rect.y - 1, rect.y + rect.h]) reach(x, y, null, edge);
      for (let y = rect.y; y < rect.y + rect.h; y++) for (const x of [rect.x - 1, rect.x + rect.w]) reach(x, y, null, edge);
      for (let length = 1; length <= most && edge.length > 0; length++) {
        const next: typeof edge = [];
        for (const { at, path } of edge) {
          for (const [dx, dy] of NEIGHBOURS) {
            const to = { x: at.x + dx, y: at.y + dy };
            if (inside(to.x, to.y) && !covered(to.x, to.y) && (grid.layers.road[to.y * grid.width + to.x] ?? 0) !== 0 && joins(at, to)) return { road: road.id, tiles: path };
          }
        }
        for (const from of edge) for (const [dx, dy] of NEIGHBOURS) reach(from.at.x + dx, from.at.y + dy, from, next);
        edge = next;
      }
      return null;
    },
    // The renderer's own answer, so that the first press goes on from what is seen.
    facing: ({ x, y, w, h }) => buildingFacing(grid, x, y, w, h),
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
    crossing(road, from, to) {
      const bridge = bridgeOf(content, road);
      return bridge === null ? [] : crossing(waterOf(view, bridge), bridge.maxSpan, from, to);
    },
    hasRoad(road, x, y) {
      const index = roadIndex(road);
      return index >= 0 && inside(x, y) && grid.layers.road[y * grid.width + x] === index + 1;
    },
    demolishCount: createDemolishCount(view, content),
    spendable: (building) => (sandbox ? null : view.spendable(building)),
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
    placeBuilding: (building, x, y, turn) => ({ kind: "placeBuilding", building, x, y, ...(turn === undefined ? {} : { turn }) }),
    // One command for the whole block: it costs one undo to take back.
    placeLots: (building, _lots, area) => [{ kind: "placeLots", building, ...corners(area) }],
    placePlot: (building, rect) => ({ kind: "placePlot", building, ...corners(rect) }),
    demolish: (rect, monument) => ({ kind: "demolishArea", ...corners(rect), ...(monument === true ? { monument } : {}) }),
    // The path a building brought along was laid by a command of its own: it is cleared tile by tile, and new tiles pay all of their price back.
    undo: ({ kind, path }) => [
      { kind: "undoLastPlacement" },
      ...(kind === "building" ? path.flatMap((x, i): Command[] => (i % 2 === 1 ? [] : [{ kind: "demolishArea", x0: x, y0: path[i + 1] ?? 0, x1: x, y1: path[i + 1] ?? 0 }])) : []),
    ],
  };
}

/** The part of the loop the tools use. */
export interface ToolLoop {
  enqueue(command: Command): { readonly ticket: number };
  onCommandResults(listener: (results: readonly (ToolCommandResult & { readonly command: Command | null })[]) => void): () => void;
  /** Every batch of events; a loop that passes none is taken to say "something changed". */
  onEvents(listener: (events?: readonly { readonly kind: string }[]) => void): () => void;
}

/** The part of the bridge the tools use (`SimBridge` fits). */
export interface ToolBridge {
  connectShell(shell: {
    chooseTool(choice: ToolChoice | null): void;
    undoLast(): void;
    answerConfirm(accepted: boolean): void;
    select(selection: SelectionRef | null): void;
    inspectorAction(selection: SelectionRef, action: InspectorActionId): void;
    setStoreLimit(selection: SelectionRef, good: string, limit: number | null): void;
    copyStoreLimits(selection: SelectionRef): void;
    turnTool(): void;
  }): void;
  setTool(choice: ToolChoice | null): void;
  setSelection(selection: SelectionRef | null): void;
  showRefusal(reasonKey: TextKey, x: number, y: number, params?: TextParams): void;
  /** Takes the refusal away before its time (the pointer moved on, or the next placement succeeded). */
  clearRefusal?(): void;
  setHint(hint: HintSample | null): void;
  /** `hintKey`: what the chip says it does, when that is not the taking back of a placement. */
  offerUndo(nameKey: TextKey, hintKey?: TextKey, stands?: () => boolean): void;
  clearUndo(): void;
  askConfirm(confirm: {
    titleKey: TextKey; lines: readonly { key: TextKey; params?: TextParams }[]; acceptKey: TextKey; declineKey: TextKey; typeKey?: TextKey;
  }): void;
  clearConfirm(): void;
}

export interface FunPort {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly facts: FunFacts;
  touches(rect: TileRect): boolean;
  put(at: Tile | null): void;
}

/** What a clearing takes, with the pen where it lies in its way. The same object as long as the count is the same one. */
function withFun(count: ToolWorld["demolishCount"], fun: FunPort): ToolWorld["demolishCount"] {
  let last: { readonly plain: DemolishCount; readonly more: DemolishCount } | null = null;
  return (rect) => {
    const plain = count(rect);
    if (!fun.touches(rect)) return plain;
    if (last?.plain !== plain) last = { plain, more: { ...plain, reason: plain.buildings + plain.roadTiles === 0 ? null : plain.reason, fun: true, kinds: [...plain.kinds, { nameKey: fun.nameKey, count: 1 }] } };
    return last.more;
  };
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
  /** The renderer's placement marks: one grade per tile (`placeMarks.ts`), or null for none (see the header). */
  readonly onMarks?: (marks: Uint8Array | null) => void;
  /** Where a tile is drawn, as shares of the view's width and height (0..1 is on screen): lets a refusal say on which side the marked ground lies. */
  readonly whereOnScreen?: (x: number, y: number) => { readonly x: number; readonly y: number };
  /** The middle of a tile (fractions allowed) in CSS pixels of the window: lets the hint stand beside the outline of the building in hand. */
  readonly tileToClient?: (x: number, y: number) => { readonly x: number; readonly y: number };
  /** Told whether the tool in hand places something that needs level ground: the view then outlines the terraces. */
  readonly onLevelGround?: (needed: boolean) => void;
  /** The renderer's "follow this walker or townsperson". */
  readonly onFollow?: (selection: SelectionRef) => void;
  /** The hippo pen (D_hippo_pen): its facts by id, whether it lies on a rectangle, and how it is put or taken away. */
  readonly fun?: FunPort;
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
  /** The purse and the lowest it may go for the thing in hand; null or absent where there is no purse. */
  readonly purse?: { readonly funds: number; readonly debtLimit: number } | null;
  /**
   * Lines about the ground under the gesture: a plot's rectangle and the flood, house lots
   * and the wells. The first that tells of a shortfall is the hint's warning (unless the
   * preview has one of its own); the plain ones are notes, in their order.
   */
  readonly ground?: readonly FloodLine[];
  /** For a refusal about the ground: where the marks lie (`explainRefusal`). */
  readonly where?: TextKey;
  /** One building in hand: the sides of its outline on the screen. */
  readonly beside?: { readonly left: number; readonly right: number };
}

type OnScreen = (x: number, y: number) => { readonly x: number; readonly y: number };
const cornersOnScreen = (rect: TileRect, tileToClient: OnScreen): readonly { readonly x: number; readonly y: number }[] =>
  [rect.x - 0.5, rect.x + rect.w - 0.5].flatMap((x) => [rect.y - 0.5, rect.y + rect.h - 0.5].map((y) => tileToClient(x, y)));

/** The sides of a footprint's outline on the screen, whatever way the view is turned. */
export function outlineSides(rect: TileRect, tileToClient: OnScreen): { readonly left: number; readonly right: number } {
  const across = cornersOnScreen(rect, tileToClient).map((at) => at.x);
  return { left: Math.min(...across), right: Math.max(...across) };
}

/** CSS pixels of ground left free between an outline and the bar under it. */
const OVER_BAR_PX = 12;
/** By how many CSS pixels the view has to move up for a footprint to lie over a bar whose upper edge is at `top`; 0 when it does already. */
export const hiddenUnder = (rect: TileRect, tileToClient: OnScreen, top: number): number =>
  Math.max(0, Math.max(...cornersOnScreen(rect, tileToClient).map((at) => at.y)) + OVER_BAR_PX - top);

/** How much a drag lays now, or null where one thing is placed: what fits is counted, as the price counts it. */
function amountOf(preview: ToolPreview, content: ContentDb | undefined): NonNullable<HintSample["amount"]> | null {
  const [first] = preview.pieces;
  if (!preview.valid || first === undefined) return null;
  if (preview.tool === "plot") {
    // With the largest size there is: it used to be told only by the refusal (browser round 2, efficiency player D-6).
    const max = content?.buildings.find((kind) => kind.id === preview.id)?.plot?.maxSide ?? Math.max(first.w, first.h);
    return { key: "ui.hint.plot", count: first.w * first.h, params: { w: first.w, h: first.h, max } };
  }
  const laid = preview.pieces.filter((piece) => piece.valid && piece.existing !== true).length;
  if (preview.tool === "lots" && preview.pieces.length > 1) return { key: "ui.hint.lots", count: laid };
  if (preview.tool === "road" && preview.pieces.length > 1) return { key: "ui.hint.road", count: laid };
  return null;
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
  const [groundNote, ...moreNotes] = ground.filter((line) => !line.warn);
  const reason = preview.valid || preview.reason === null
    ? null
    : content === undefined ? { key: preview.reason, params: preview.reasonParams } : explainRefusal(content, preview.id, preview.reason, preview.reasonParams, more.where);
  const warning = !preview.valid || preview.warning === undefined
    ? null
    : content === undefined ? { key: preview.warning, params: preview.warningParams } : explainWarning(content, preview.id, preview.warning, preview.warningParams);
  const amount = amountOf(preview, content);
  return {
    x: at.x, y: at.y,
    ...(more.beside === undefined ? {} : { beside: more.beside }),
    reasonKey: reason === null ? null : (reason.key as TextKey),
    ...(reason?.params === undefined ? {} : { reasonParams: reason.params }),
    ...(warning !== null
      ? { warningKey: warning.key as TextKey, ...(warning.params === undefined ? {} : { warningParams: warning.params }) }
      : groundWarning === undefined ? {} : { warningKey: groundWarning.key, ...(groundWarning.params === undefined ? {} : { warningParams: groundWarning.params }) }),
    ...(groundNote === undefined ? {} : { noteKey: groundNote.key, ...(groundNote.params === undefined ? {} : { noteParams: groundNote.params }) }),
    ...(moreNotes.length === 0 ? {} : { moreNotes: moreNotes.map((line) => ({ key: line.key, ...(line.params === undefined ? {} : { params: line.params }) })) }),
    ...(debt === null ? {} : { debt }),
    cost: preview.demolish === undefined ? preview.cost : null,
    ...(preview.tool === "fun" ? { free: true as const } : {}),
    ...(amount === null ? {} : { amount }),
    ...(preview.demolish === undefined ? {} : { clearing: { kinds: preview.demolish.kinds as readonly ClearingKindSample[], refund: preview.demolish.refund ?? 0 } }),
  };
}

const choiceOf = (tool: ToolState): ToolChoice | null =>
  tool.kind === "inspect" ? null : tool.kind === "demolish" ? { kind: "demolish", id: "" } : { kind: tool.kind === "road" || tool.kind === "fun" ? tool.kind : "building", id: tool.id };

/** Builds the tool controller and connects it to the loop, the bridge and the view. */
export function createSimTools(options: SimToolsOptions): SimTools {
  const { view, content, loop, bridge } = options;
  const plain: ToolCommands = { ...createSimToolCommands(), ...options.commands };
  // A building that can no longer be taken back keeps the path it came with: the core's refusal is the only answer then.
  const commands: ToolCommands = { ...plain, undo: (placement) => (view.canUndo() === null ? plain.undo(placement) : (plain.undo(placement)?.slice(0, 1) ?? null)) };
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
  const wellReach = waterReach(content);
  const wellCouldReach = createGroundwater(view, wellReach);
  /** For house lots in hand: the lots of the preview that no well could ever reach, as a line; else nothing. */
  const lotLines = (preview: ToolPreview): FloodLine[] => {
    if (wellReach <= 0 || view.city().sandbox) return [];
    const beyond = preview.pieces.filter((piece) => !wellCouldReach(piece.x, piece.y, piece.w, piece.h)).length;
    if (beyond === 0) return [];
    const reach = tiles(wellReach);
    return [beyond === preview.pieces.length && beyond === 1
      ? { key: "ui.hint.lot.noWell", params: { reach }, warn: true }
      : { key: "ui.hint.lot.noWell.some", params: { count: beyond, total: preview.pieces.length, reach }, warn: true }];
  };
  /** In a town that pays wages: what the crew of the building in hand will cost every month. The price is paid once, this never ends. */
  const crewLines = (id: string): FloodLine[] => {
    const purse = view.treasury();
    const workers = content.buildings.find((kind) => kind.id === id)?.workers ?? 0;
    if (purse === null || !purse.paysWages || workers === 0) return [];
    const pay = Math.ceil((workers * (content.labour.wageSteps[purse.wageStep] ?? 0)) / content.labour.wageWorkers);
    return [{ key: "ui.hint.crew", params: { workers, rings: { key: "ui.status.rings", count: pay } }, warn: false }];
  };
  let reachKey = "";
  const updateReach = (): void => {
    if (options.onReach === undefined) return;
    const rects: TileRect[] = [];
    const buildings = view.buildings;
    const placing = inHand.kind !== "inspect" && inHand.kind !== "fun" && inHand.kind !== "demolish" && inHand.kind !== "road";
    if (placing && (waterKind(inHand.id) || houseKind(inHand.id))) {
      for (let slot = 0; slot < buildings.slots; slot++) {
        const reach = buildings.alive[slot] === 1 ? buildings.reach(slot) : null;
        if (reach !== null) rects.push(reach);
      }
      const at = shown?.pieces[0];
      const ghost = at === undefined || !waterKind(inHand.id) ? null : view.reachAt(inHand.id, at.x, at.y, shown?.turn);
      if (ghost !== null) rects.push(ghost);
    } else if (inHand.kind === "inspect" && selected?.kind === "building") {
      const slot = buildings.slotOf(selected.id);
      const reach = slot < 0 ? null : buildings.reach(slot);
      if (reach !== null) rects.push(reach);
      // A watch post or a stall: the ground its walker's round can look after (refbook/watchFacts.ts).
      if (slot >= 0 && reach === null) rects.push(...(roundOf(view, content, slot)?.ground ?? []));
    }
    const key = rects.map((rect) => `${String(rect.x)},${String(rect.y)},${String(rect.w)},${String(rect.h)}`).join(";");
    if (key === reachKey) return;
    reachKey = key;
    options.onReach(rects.length === 0 ? null : rects);
  };

  // ---- The placement marks (see the header) ----
  /** The kind whose marks lie on the ground now, or "". */
  let marked = "";
  /** The heading chosen for the building in hand: the marks are of the footprint as it lies then. */
  let turn: number | undefined;
  let marks: Uint8Array | null = null;
  let marksVersion = 0;
  const updateMarks = (again: boolean): void => {
    if (options.onMarks === undefined) return;
    const placing = inHand.kind === "building" || inHand.kind === "lots" || inHand.kind === "plot" || (inHand.kind === "road" && bridgeOf(content, inHand.id) !== null);
    const want = placing ? inHand.id : "";
    if (want === marked && !(again && want !== "")) return;
    const found = want === "" ? null : placeMarks(view, content, want, floodOutlook, turn);
    marked = found === null ? "" : want;
    marks = found === null ? null : found.marks;
    marksVersion += 1;
    options.onMarks(marks);
  };
  /** How good a mark is to send the player to: ground that takes the tool now and would work, then ground that would work poorly, then the same two where a road must come first. */
  const rankOf = (mark: number): number => {
    const grade = mark >= PLACE_ROAD_FIRST ? mark - PLACE_ROAD_FIRST : mark;
    return (mark >= PLACE_ROAD_FIRST ? 2 : 0) + (grade === PLACE_POOR ? 1 : 0);
  };
  const onScreen = (at: { readonly x: number; readonly y: number }): boolean =>
    at.x >= MARKS_SCREEN_MARGIN && at.x <= 1 - MARKS_SCREEN_MARGIN && at.y >= MARKS_SCREEN_MARGIN && at.y <= 1 - MARKS_SCREEN_MARGIN;
  /** Whether some of the best marked ground is on screen: asked once per set of marks and place of the view. */
  let seenKey = "";
  let seen = false;
  /**
   * The sentence that points at the marks, for a refusal at a tile. The best marked ground
   * there is on the map (`rankOf`) is looked for: when some of it is on screen the sentence
   * says no more than that the ground is marked; else it names the side of the screen beyond
   * which the nearest of it lies.
   */
  const whereMarks = (from: Tile | null | undefined): TextKey => {
    if (marks === null || from == null) return MARKS_HERE;
    const { width, height } = view.grid;
    let bestRank = 4;
    for (let t = 0; t < marks.length && bestRank > 0; t++) {
      const mark = marks[t] ?? 0;
      if (mark !== PLACE_NONE && rankOf(mark) < bestRank) bestRank = rankOf(mark);
    }
    if (bestRank === 4) return "ui.marks.where.none";
    const project = options.whereOnScreen;
    if (project === undefined) return MARKS_HERE;
    const corner = project(0, 0);
    const far = project(width - 1, height - 1);
    const key = `${marked}:${String(marksVersion)}:${corner.x.toFixed(3)},${corner.y.toFixed(3)},${far.x.toFixed(3)},${far.y.toFixed(3)}`;
    if (key !== seenKey) {
      seenKey = key;
      seen = false;
      for (let t = 0; t < marks.length && !seen; t++) {
        const mark = marks[t] ?? 0;
        if (mark !== PLACE_NONE && rankOf(mark) === bestRank) seen = onScreen(project(t % width, Math.floor(t / width)));
      }
    }
    if (seen) return MARKS_HERE;
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const mark = marks[y * width + x] ?? 0;
        if (mark === PLACE_NONE || rankOf(mark) !== bestRank) continue;
        const distance = (x - from.x) * (x - from.x) + (y - from.y) * (y - from.y);
        if (distance >= bestDistance) continue;
        best = y * width + x;
        bestDistance = distance;
      }
    }
    const at = project(best % width, Math.floor(best / width));
    const across = at.x < MARKS_SCREEN_MARGIN ? "left" : at.x > 1 - MARKS_SCREEN_MARGIN ? "right" : "";
    const along = at.y < MARKS_SCREEN_MARGIN ? "up" : at.y > 1 - MARKS_SCREEN_MARGIN ? "down" : "";
    const side = along === "" ? across : across === "" ? along : `${along}${across === "left" ? "Left" : "Right"}`;
    return side === "" ? MARKS_HERE : (`ui.marks.where.${side}` as TextKey);
  };
  /** Events after which a mark may be wrong: something stands or fell, a road came or went, a house's water or the coming flood changed. */
  const MARKS_CHANGE: ReadonlySet<string> = new Set(["roadsChanged", "buildingAdded", "buildingRemoved", "buildingBurnt", "buildingCollapsed", "buildingRebuilt", "houseTierChanged", "houseAbandoned", "floodForecast", "floodChanged"]);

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

  /** Where the pointer was at the last ghost: while the turn button is pressed the hint stays there, not over the button. */
  let ghostAt: { readonly x: number; readonly y: number } = { x: 0, y: 0 };
  const sink: ToolSink = {
    preview(preview) {
      if (preview !== null && !controller.peeking) ghostAt = { ...options.pointer() };
      shown = preview;
      options.onPreview?.(preview);
      const rect = preview !== null && preview.tool === "plot" && preview.valid && plotKind(preview.id) ? preview.pieces[0] : undefined;
      const spoils = content !== undefined && preview !== null && preview.valid && preview.tool === "building" && preview.pieces[0] !== undefined ? neighbourLines(view, content, preview.id, preview.pieces[0]) : [];
      const lots = preview !== null && preview.valid && (preview.tool === "lots" || preview.tool === "building") && houseKind(preview.id) ? lotLines(preview) : [];
      const own = preview?.valid === true ? preview.ownPath : undefined;
      const path: FloodLine[] = own === undefined ? [] : [{ key: "ui.hint.ownPath", params: { path: { key: "ui.hint.ownPath.tiles", count: own.tiles.length }, rings: { key: "ui.status.rings", count: own.cost } }, warn: false }];
      const crew = preview !== null && preview.valid && preview.tool === "building" ? [...path, ...crewLines(preview.id)] : [];
      bridge.setHint(hintOf(preview, ghostAt, content, {
        // A loan beyond the limit (`lentWhenNone`) is told as one: what is left is counted to the town's own limit.
        purse: hasPurse ? { funds: view.funds, debtLimit: Math.max(view.funds - view.spendable(inHand.kind === "road" ? null : inHand.id), view.city().debtLimit) } : null,
        ...(preview === null || preview.valid || marks === null ? {} : { where: whereMarks(preview.pieces[0]) }),
        ...(preview?.tool !== "building" || preview.pieces[0] === undefined || options.tileToClient === undefined ? {} : { beside: outlineSides(preview.pieces[0], options.tileToClient) }),
        ...(rect === undefined
          ? lots.length + spoils.length + crew.length === 0 ? {} : { ground: [...lots, ...spoils, ...crew] }
          : { ground: floodOutlook.ghostLines(rect, view.plotGround(preview?.id ?? "", rect.x, rect.y, rect.x + rect.w - 1, rect.y + rect.h - 1)) }),
      }));
      updateReach();
    },
    aimed(tile) {
      aimedAt = tile === null ? "" : `${String(tile.x)},${String(tile.y)}`;
      if (refusedAt !== aimedAt) dropRefusal();
    },
    send: (command) => loop.enqueue(command).ticket,
    refuse(reason, tile: Tile | null, params) {
      const at = options.pointer();
      const said = explainRefusal(content, inHand.id, reason, params, whereMarks(tile));
      refusedAt = aimedAt;
      bridge.showRefusal(said.key as TextKey, at.x, at.y, said.params);
    },
    askConfirm(request) {
      const one = request.buildings === 1 && request.kinds.length === 1;
      // A stretch of road alone has no buildings to count; its tiles stand in the list of kinds.
      // One building is named by its kind alone: a count of one says nothing more.
      const { monument } = request;
      const lines: { key: TextKey; params?: TextParams }[] = request.buildings > 0 && !one ? [{ key: "ui.confirm.demolish.buildings", params: { count: request.buildings } }] : [];
      if (request.occupiedHouses > 0 && !one) lines.push({ key: "ui.confirm.demolish.houses", params: { count: request.occupiedHouses } });
      for (const { nameKey, count } of request.kinds) lines.push({ key: "ui.confirm.demolish.kind", params: { name: { key: nameKey }, count } });
      // What goes for good, in amounts (browser round 3, efficiency player D-3).
      const { goods, harvest, crops, residents, workers, packAnimals = 0 } = request.lost;
      if (residents > 0) lines.push({ key: "ui.confirm.demolish.residents", params: { people: { key: "ui.status.residents", count: residents } } });
      for (const [key, lost] of [["stock", goods], ["harvest", harvest], ["crop", crops]] as const) {
        for (const { nameKey, amount } of lost) lines.push({ key: `ui.confirm.demolish.${key}`, params: { good: { key: nameKey }, amount } });
      }
      if (packAnimals > 0) lines.push({ key: packAnimals === 1 ? "ui.confirm.demolish.donkey" : "ui.confirm.demolish.donkeys", params: { count: packAnimals } });
      if (workers > 0) lines.push({ key: "ui.confirm.demolish.workers", params: { count: workers } });
      if (monument !== undefined) lines.push({ key: "ui.confirm.demolish.monument", params: { building: { key: monument } } });
      if (request.refund !== null) lines.push(request.refund === 0 ? { key: "ui.hint.refundNone" } : { key: "ui.confirm.demolish.refund", params: { count: request.refund } });
      bridge.askConfirm({ titleKey: one ? "ui.confirm.demolish.titleOne" : "ui.confirm.demolish.title", lines, acceptKey: "ui.confirm.demolish.accept", declineKey: "ui.confirm.demolish.decline", ...(monument === undefined ? {} : { typeKey: monument }) });
    },
    closeConfirm: () => bridge.clearConfirm(),
    offerUndo(placement) {
      // Something was placed: what was refused before it is no longer the news.
      if (placement !== null) dropRefusal();
      // No chip for an undo the core would not take, now or when a family has set out for the lot (breaker D-7 of mission 2).
      if (placement === null || !canUndo(placement)) bridge.clearUndo();
      else bridge.offerUndo(placement.nameKey as TextKey, undefined, () => canUndo(placement));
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
      turn = undefined;
      options.onLevelGround?.(tool.kind === "building" || tool.kind === "lots" || tool.kind === "plot" || tool.kind === "fun");
      bridge.setTool(choiceOf(tool));
      updateReach();
      updateMarks(false);
    },
    turned(next) {
      const kind = content.buildings.find((found) => found.id === inHand.id);
      const swaps = kind !== undefined && kind.w !== kind.h && (turn ?? 0) % 2 !== next % 2;
      turn = next;
      // A square building, or one turned by half, lies on the same tiles.
      if (swaps) updateMarks(true);
    },
    putFun: (at) => options.fun?.put(at),
    select: selectThing,
  };
  const plainWorld = createSimToolWorld(view, content);
  const { fun } = options;
  const world: ToolWorld = fun === undefined ? plainWorld : { ...plainWorld, fun: (id) => (id === fun.id ? fun.facts : null), demolishCount: withFun(plainWorld.demolishCount, fun) };
  const controller = createToolController({
    // People are drawn larger than their tile, so the picture is asked before the ground.
    world: { ...world, thingAt: (tile) => options.personAtPointer?.() ?? world.thingAt(tile) }, commands, sink,
    ...(options.tunables === undefined ? {} : { tunables: options.tunables }),
  });

  bridge.connectShell({
    chooseTool: (choice) => controller.choose(choice),
    undoLast: () => controller.undo(),
    answerConfirm: (accepted) => controller.answerConfirm(accepted),
    turnTool: () => controller.rotate(),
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
      if (action === "switchOff" || action === "switchOn") {
        loop.enqueue({ kind: "switchBuilding", x, y, on: action === "switchOn" });
        return;
      }
      if (action === "turn") {
        // From the heading it is seen with to the next one it can take: a quarter further, or
        // a half where a quarter would lay it on other ground.
        const { w, h } = view.buildings;
        const turn = (headingOf(view.grid, view.buildings, slot) + (w[slot] === h[slot] ? 1 : 2)) % 4;
        const reason = view.canTurn(x, y, turn);
        if (reason === null) loop.enqueue({ kind: "turnBuilding", x, y, turn });
        else sink.refuse(reason, { x, y });
        return;
      }
      // One tile of the footprint is enough: the command removes every building it touches.
      controller.demolishArea({ x, y, w: 1, h: 1 });
    },
    setStoreLimit(selection, good, limit) {
      const slot = selection.kind === "building" ? view.buildings.slotOf(selection.id) : -1;
      if (slot >= 0) loop.enqueue(goodPolicyCommand(view, slot, good, limit === null ? { policy: "take", limit: 0 } : { policy: "limit", limit }));
    },
    copyStoreLimits(selection) {
      const slot = selection.kind === "building" ? view.buildings.slotOf(selection.id) : -1;
      if (slot >= 0) for (const command of copyPolicies(view, content, slot)) loop.enqueue(command);
    },
  });
  const stops = [
    loop.onCommandResults((results) => {
      controller.commandResults(results);
      // What a store was told and does not do is said like any other refusal (FR-UI-04).
      const refused = results.find((result) => result.rejection !== null && result.command?.kind === "setGoodPolicy");
      if (refused?.rejection) sink.refuse(refused.rejection.reason, { x: refused.rejection.x, y: refused.rejection.y });
    }),
    // The town changed: what the ghost says may no longer be true.
    loop.onEvents((events) => {
      controller.refresh();
      updateReach();
      if (marked !== "" && (events === undefined || events.some((event) => MARKS_CHANGE.has(event.kind)))) updateMarks(true);
    }),
  ];
  return {
    controller,
    disconnect() {
      for (const stop of stops) stop();
    },
  };
}
