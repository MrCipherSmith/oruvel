// The tool state machine (M1-35): what a gesture on the map means with each tool in hand.
// Pure logic: tiles in, preview requests and commands out through the ports of `ports.ts`.
// The router (`input/router.ts`) calls it as its `ToolInput`.
//
//   inspect    a click selects what stands on the tile.
//   road       a drag lays an L-shaped path; the bend with fewer new tiles, Alt flips it.
//   lots       a drag fills a rectangle with a grid of lots; those that fit are placed.
//   plot       a drag draws the plot; a click places the smallest one.
//   building   the ghost follows the pointer; a click places one.
//   demolish   a drag clears a rectangle; it asks first when houses with residents, buildings
//              with goods or workers, many buildings or a long stretch of road would go.
//
// A mark on the ground keeps its promise (D_round_3_first_player). The tile under the pointer
// is the north-west corner of what is placed; where that does not fit, the footprint settles
// onto the nearest place that fits and still covers the tile (`settled`). So a click on any
// marked tile places something, and the ghost shows beforehand exactly where it will stand.
//
// The tool stays in hand after a gesture, so that the next one can follow at once; it is put
// down by Escape, a right click or its button in the dock (D_tools_stay).
// The simulation has the last word on every command; its refusal reason is shown at the
// pointer (FR-UI-04), as is every reason the preview already knew.

import type { ToolChoice, TextParams } from "@rc/ui";

import type { GestureMods, ToolInput } from "../input/router";
import type { Tile } from "../input/viewPort";
import { lotGrid, pathPairs, rectOf, roadPath } from "./geometry";
import type {
  BuildingFacts, DemolishCount, Placement, PreviewPiece, ReasonCode, TileRect, ToolCommands, ToolPreview, ToolSink, ToolState, ToolWorld,
} from "./ports";
import { TOOL_TUNABLES, type ToolTunables } from "./tunables";

/** Reasons the shell itself gives; each is a text key of the catalogues. */
export const SHELL_REASONS = {
  nothingToUndo: "reject.undo.nothing",
  notYet: "ui.refuse.notYet",
  plotTooSmall: "ui.refuse.plotTooSmall",
  plotTooLarge: "ui.refuse.plotTooLarge",
  cannotAfford: "ui.refuse.cannotAfford",
  roadNothingToDo: "reject.road.nothingToDo",
  nothingThere: "reject.demolish.nothingThere",
  unknownRoad: "reject.content.unknownRoad",
  unknownBuilding: "reject.content.unknownBuilding",
} as const;

/** The core's word for ground that takes the building and only wants a road: the faint marks. */
const WANTS_ROAD: ReasonCode = "reject.building.tooFarFromRoad";

/** The outcome of a command, as the loop reports it (`CommandResult` of the loop fits). */
export interface ToolCommandResult {
  readonly ticket: number;
  readonly rejection: { readonly reason: string; readonly x: number; readonly y: number } | null;
}

export interface ToolController extends ToolInput {
  readonly tool: ToolState;
  /** The ghost's turn in quarter turns, 0 to 3 (R). No command carries it yet. */
  readonly rotation: number;
  /** Takes a tool in hand; null puts it down (inspect). */
  choose(choice: ToolChoice | null): void;
  /** Takes back the last placement (FR-ROAD-08), or the last clearing where the shell can. */
  undo(): void;
  /**
   * Demolishes a rectangle without a drag (the inspector's "demolish"): the same count,
   * the same question when it is needed, the same command.
   */
  demolishArea(rect: TileRect): void;
  /** The player's answer to `ToolSink.askConfirm`. */
  answerConfirm(accepted: boolean): void;
  /** Outcomes of commands sent through the sink, in any grouping. */
  commandResults(results: readonly ToolCommandResult[]): void;
  /** The town changed: the ghost is checked again. */
  refresh(): void;
}

export interface ToolControllerDeps {
  readonly world: ToolWorld;
  readonly commands: ToolCommands;
  readonly sink: ToolSink;
  readonly tunables?: Partial<ToolTunables>;
}

const INSPECT: ToolState = { kind: "inspect", id: "" };
const NO_MODS: GestureMods = { flipBend: false };

/** Commands of one gesture that are still waiting for their outcome. */
interface Batch {
  readonly kind: "place" | "demolish" | "undo";
  readonly placement: Placement | null;
  /** The piece each ticket stands for; a ticket without pieces (a road, a rect command) stands for all. */
  readonly pieceOf: Map<number, TileRect | null>;
  readonly accepted: TileRect[];
  waiting: number;
  rejection: ToolCommandResult["rejection"];
}

/** What a release would do: the ghost plus the commands behind it. */
interface Plan {
  readonly preview: ToolPreview;
  /** The tile a refusal is about. */
  readonly at: Tile | null;
  readonly path?: readonly number[];
  readonly lots?: readonly Tile[];
  readonly rect?: TileRect;
}

export function createToolController(deps: ToolControllerDeps): ToolController {
  const { world, commands, sink } = deps;
  const tunables: ToolTunables = { ...TOOL_TUNABLES, ...deps.tunables };

  let tool: ToolState = INSPECT;
  let rotation = 0;
  let mods: GestureMods = NO_MODS;
  let hoverTile: Tile | null = null;
  /** A drag in progress: where it began and where the pointer is. */
  let gesture: { readonly start: Tile; end: Tile } | null = null;
  /** A demolish that waits for the player's answer. */
  let asking: TileRect | null = null;
  let lastPlacement: Placement | null = null;
  /**
   * The tile on which a gesture just sent its commands. What was placed now stands there,
   * so the preview of the next one would say "something stands here" at the very place of
   * a success: nothing is shown for this tile until the pointer has left it or pressed again.
   */
  let quietTile: Tile | null = null;
  /** The last accepted gesture was a clearing, and the shell offered to take it back. */
  let clearingOffered = false;
  const batches = new Map<number, Batch>();

  const pieceAt = (rect: TileRect, reason: ReasonCode | null, existing = false): PreviewPiece =>
    existing ? { ...rect, valid: reason === null, reason, existing: true } : { ...rect, valid: reason === null, reason };
  const cornerOf = (rect: TileRect): Tile => ({ x: rect.x, y: rect.y });

  /** Adds the purse to a preview: valid pieces that cannot be paid for are still refused. */
  const priced = (
    pieces: readonly PreviewPiece[], cost: number, reason: ReasonCode | null, params: TextParams | undefined, sendable: boolean,
  ): ToolPreview => {
    const funds = world.spendable(tool.kind === "road" ? null : tool.id);
    let valid = sendable && reason === null;
    let why = reason;
    let whyParams = params;
    if (valid && funds !== null && cost > funds) {
      valid = false;
      why = SHELL_REASONS.cannotAfford;
      whyParams = { missing: cost - funds };
    }
    const preview: ToolPreview = { tool: tool.kind, id: tool.id, pieces, valid, reason: why, cost };
    return whyParams === undefined ? preview : { ...preview, reasonParams: whyParams };
  };

  const firstBlocked = (pieces: readonly PreviewPiece[]): PreviewPiece | undefined => pieces.find((piece) => !piece.valid);

  /**
   * Where a footprint stands for the tile it is asked for: the corner given, when it fits
   * there; else the nearest corner from which the footprint covers the tile and fits; else
   * the nearest that only wants a road; else the corner given, whose refusal is then said.
   */
  const settled = (tile: Tile, corner: Tile, w: number, h: number, check: (x: number, y: number) => ReasonCode | null): Tile => {
    let best = corner;
    let bestRank = 2;
    let bestSteps = 0;
    for (let y = tile.y - h + 1; y <= tile.y; y++) {
      for (let x = tile.x - w + 1; x <= tile.x; x++) {
        const reason = check(x, y);
        const rank = reason === null ? 0 : reason === WANTS_ROAD ? 1 : 2;
        const steps = Math.abs(x - corner.x) + Math.abs(y - corner.y);
        if (rank > bestRank || rank === 2 || (rank === bestRank && steps >= bestSteps)) continue;
        best = { x, y };
        bestRank = rank;
        bestSteps = steps;
      }
    }
    return best;
  };

  const planRoad = (from: Tile, to: Tile): Plan => {
    const road = world.road(tool.id);
    if (road === null) return { preview: priced([], 0, SHELL_REASONS.unknownRoad, undefined, false), at: to };
    const tiles = roadPath(from, to, mods.flipBend, (tile) => world.hasRoad(tool.id, tile.x, tile.y));
    let fresh = 0;
    const path = pathPairs(tiles);
    const single = tiles.map((tile) => {
      const existing = world.hasRoad(tool.id, tile.x, tile.y);
      const reason = existing ? null : world.checkRoadTile(tool.id, tile.x, tile.y);
      if (!existing && reason === null) fresh += 1;
      return pieceAt({ x: tile.x, y: tile.y, w: 1, h: 1 }, reason, existing);
    });
    // Every tile may be free and the path still too steep between two of them.
    const refused = firstBlocked(single) === undefined ? world.checkRoadPath(tool.id, path) : null;
    const pieces = refused === null ? single : single.map((piece) =>
      piece.x === refused.x && piece.y === refused.y ? { ...piece, valid: false, reason: refused.reason } : piece);
    const blocked = firstBlocked(pieces);
    const reason = blocked?.reason ?? refused?.reason ?? (fresh === 0 ? SHELL_REASONS.roadNothingToDo : null);
    return { preview: priced(pieces, fresh * road.cost, reason, undefined, true), at: blocked === undefined ? to : cornerOf(blocked), path };
  };

  const planBuilding = (facts: BuildingFacts, tile: Tile): Plan => {
    const at = settled(tile, tile, facts.w, facts.h, (x, y) => world.checkBuilding(tool.id, x, y));
    const piece = pieceAt({ x: at.x, y: at.y, w: facts.w, h: facts.h }, world.checkBuilding(tool.id, at.x, at.y));
    const preview = priced([piece], facts.cost, piece.reason, undefined, true);
    // Allowed, but it would stand idle: the preview says so before the rings are spent.
    const warning = preview.valid ? world.warnBuilding(tool.id, at.x, at.y) : null;
    return { preview: warning === null ? preview : { ...preview, warning }, at };
  };

  const planLots = (facts: BuildingFacts, from: Tile, to: Tile): Plan => {
    const check = (x: number, y: number): ReasonCode | null => world.checkBuilding(tool.id, x, y);
    const lay = (grid: readonly Tile[]): PreviewPiece[] => grid.map((lot) => pieceAt({ x: lot.x, y: lot.y, w: facts.w, h: facts.h }, check(lot.x, lot.y)));
    const grid = lotGrid(from, to, facts.w, facts.h);
    let pieces = lay(grid);
    const first = grid[0];
    if (first !== undefined && !pieces.some((piece) => piece.valid)) {
      // No lot fits where the drag began: the whole grid settles with its first lot.
      const corner = settled(from, first, facts.w, facts.h, check);
      if (corner.x !== first.x || corner.y !== first.y) pieces = lay(grid.map((lot) => ({ x: lot.x + corner.x - first.x, y: lot.y + corner.y - first.y })));
    }
    const fitting = pieces.filter((piece) => piece.valid);
    const blocked = firstBlocked(pieces);
    // Lots fill what they can (FR-HOUS-01): only a rectangle where none fits is refused.
    const reason = fitting.length > 0 ? null : (blocked?.reason ?? null);
    const lots = fitting.map(cornerOf);
    return {
      preview: priced(pieces, fitting.length * facts.cost, reason, undefined, fitting.length > 0),
      at: fitting.length > 0 || blocked === undefined ? to : cornerOf(blocked),
      lots,
      rect: boundsOf(pieces),
    };
  };

  const planPlot = (facts: BuildingFacts, from: Tile, to: Tile, isClick: boolean): Plan => {
    const drawn = facts.drawn ?? { minSide: 1, maxSide: 1, costPerTile: facts.cost };
    // A click, and the ghost before a drag, stand for the smallest plot.
    const least = drawn.minSide;
    const rect = isClick
      ? { ...settled(from, from, least, least, (x, y) => world.checkPlot(tool.id, { x, y, w: least, h: least })), w: least, h: least }
      : rectOf(from, to);
    let reason: ReasonCode | null;
    let params: TextParams | undefined;
    if (Math.min(rect.w, rect.h) < drawn.minSide) {
      reason = SHELL_REASONS.plotTooSmall;
      params = { min: drawn.minSide };
    } else if (Math.max(rect.w, rect.h) > drawn.maxSide) {
      reason = SHELL_REASONS.plotTooLarge;
      params = { w: rect.w, h: rect.h, max: drawn.maxSide };
    } else {
      reason = world.checkPlot(tool.id, rect);
    }
    return { preview: priced([pieceAt(rect, reason)], rect.w * rect.h * drawn.costPerTile, reason, params, true), at: to, rect };
  };

  const planDemolish = (from: Tile, to: Tile): Plan => planDemolishRect(rectOf(from, to), to);
  /** The last demolish preview: shown again while the pointer moves over the same thing. */
  let cleared: { readonly rect: TileRect; readonly preview: ToolPreview } | null = null;
  const planDemolishRect = (rect: TileRect, to: Tile): Plan => {
    const count: DemolishCount = world.demolishCount(rect);
    if (cleared !== null && cleared.preview.demolish === count && sameRect(cleared.rect, rect)) return { preview: cleared.preview, at: to, rect };
    const reason = count.reason ?? (count.buildings + count.roadTiles > 0 ? null : SHELL_REASONS.nothingThere);
    const preview: ToolPreview = { tool: "demolish", id: "", pieces: [pieceAt(rect, reason)], valid: reason === null, reason, cost: 0, demolish: count };
    cleared = { rect, preview };
    return { preview, at: to, rect };
  };

  /** The plan for the gesture in progress, or for the tile under a resting pointer. */
  const plan = (): Plan | null => {
    const from = gesture?.start ?? hoverTile;
    const to = gesture?.end ?? hoverTile;
    if (from === null || to === null) return null;
    const isClick = from.x === to.x && from.y === to.y;
    switch (tool.kind) {
      case "inspect":
        return null;
      case "road":
        return planRoad(from, to);
      case "demolish":
        return planDemolish(from, to);
      default: {
        const facts = world.building(tool.id);
        if (facts === null) return { preview: priced([], 0, SHELL_REASONS.unknownBuilding, undefined, false), at: to };
        if (tool.kind === "lots") return planLots(facts, from, to);
        if (tool.kind === "plot") return planPlot(facts, from, to, isClick);
        // One building: the ghost stands where the pointer is, also during a drag.
        return planBuilding(facts, to);
      }
    }
  };

  const show = (): void => {
    sink.aimed?.(hoverTile);
    if (asking !== null) return; // the ghost of the question stays as it is
    if (quietTile !== null && gesture === null) {
      if (hoverTile !== null && hoverTile.x === quietTile.x && hoverTile.y === quietTile.y) return sink.preview(null);
      quietTile = null;
    }
    sink.preview(plan()?.preview ?? null);
  };

  const setTool = (next: ToolState): void => {
    gesture = null;
    quietTile = null;
    if (asking !== null) {
      asking = null;
      sink.closeConfirm();
    }
    const changed = next.kind !== tool.kind || next.id !== tool.id;
    tool = next;
    rotation = 0;
    if (changed) sink.toolChanged(tool);
    show();
  };

  // A paused town answers a command while it is being sent, before its ticket is known here:
  // those answers wait until the gesture's commands are all out.
  let sending = false;
  const early: ToolCommandResult[] = [];

  const track = (batch: Batch, command: Parameters<ToolSink["send"]>[0], piece: TileRect | null): void => {
    sending = true;
    const ticket = sink.send(command);
    sending = false;
    batch.pieceOf.set(ticket, piece);
    batch.waiting += 1;
    batches.set(ticket, batch);
  };

  const newBatch = (kind: Batch["kind"], placement: Placement | null): Batch =>
    ({ kind, placement, pieceOf: new Map(), accepted: [], waiting: 0, rejection: null });

  const sendDemolish = (rect: TileRect): void => {
    track(newBatch("demolish", null), commands.demolish(rect), null);
    answerEarly();
  };

  /** Sends what the plan holds. Returns false when nothing was sent. */
  const commit = (planned: Plan): boolean => {
    const { preview } = planned;
    if (!preview.valid) {
      if (preview.reason !== null) sink.refuse(preview.reason, planned.at, preview.reasonParams);
      return false;
    }
    const sent = preview.pieces.filter((piece) => piece.valid);
    switch (tool.kind) {
      case "road": {
        const road = world.road(tool.id);
        if (road === null || planned.path === undefined) return false;
        const placement: Placement = { kind: "road", id: tool.id, nameKey: road.nameKey, pieces: sent, path: planned.path };
        track(newBatch("place", placement), commands.placeRoad(tool.id, planned.path), null);
        return true;
      }
      case "lots":
      case "plot":
      case "building": {
        const facts = world.building(tool.id);
        if (facts === null) return false;
        const batch = newBatch("place", { kind: tool.kind, id: tool.id, nameKey: facts.nameKey, pieces: sent, path: [] });
        if (tool.kind === "plot") {
          const command = planned.rect === undefined ? null : commands.placePlot(tool.id, planned.rect);
          if (command === null) {
            sink.refuse(SHELL_REASONS.notYet, planned.at);
            return false;
          }
          track(batch, command, null);
        } else if (tool.kind === "lots") {
          const lots = planned.lots ?? [];
          const lotCommands = commands.placeLots(tool.id, lots, planned.rect ?? { x: 0, y: 0, w: 0, h: 0 });
          // One command per lot names its lot; one command for the whole rectangle names them all.
          lotCommands.forEach((command, index) => track(batch, command, lotCommands.length === lots.length ? (sent[index] ?? null) : null));
        } else {
          track(batch, commands.placeBuilding(tool.id, planned.at?.x ?? 0, planned.at?.y ?? 0), null);
        }
        return batch.waiting > 0;
      }
      case "demolish":
        return commitDemolish(planned);
      default:
        return false;
    }
  };

  /** Sends a valid demolish plan, or asks first. Returns false when nothing was sent. */
  const commitDemolish = (planned: Plan): boolean => {
    const rect = planned.rect;
    const count = planned.preview.demolish;
    if (rect === undefined || count === undefined) return false;
    // Asked first: people, goods or workers would go, or more than a slip of the hand takes.
    const muchGoes = count.buildings > tunables.demolishConfirmCount || count.roadTiles > tunables.demolishConfirmRoadTiles;
    if (count.occupiedHouses > 0 || count.inUse > 0 || muchGoes) {
      // The ghost stays while the question is open (FR-ROAD-07, FR-UI-12).
      asking = rect;
      sink.preview(planned.preview);
      sink.askConfirm({
        kind: "demolish", buildings: count.buildings, roadTiles: count.roadTiles, occupiedHouses: count.occupiedHouses, inUse: count.inUse, lost: count.lost,
        kinds: count.kinds, refund: count.refund,
      });
      return false;
    }
    sendDemolish(rect);
    return true;
  };

  /** A gesture ended on a tile: place, and keep the tool for the next one. */
  const finish = (): void => {
    const planned = plan();
    const end = gesture?.end ?? null;
    gesture = null;
    if (planned === null) return;
    quietTile = commit(planned) ? end : null;
    answerEarly();
    show();
  };

  const settle = (batch: Batch): void => {
    if (batch.kind === "place" && batch.placement !== null) {
      const whole = [...batch.pieceOf.values()].every((piece) => piece === null);
      const pieces = whole ? (batch.rejection === null ? batch.placement.pieces : []) : batch.accepted;
      if (pieces.length > 0) {
        lastPlacement = { ...batch.placement, pieces };
        clearingOffered = false;
        sink.offerUndo(lastPlacement);
      }
    } else if (batch.rejection === null) {
      // After an undo there is nothing to take back (FR-ROAD-08); after a clearing there is
      // the clearing itself, where the shell can go back to the town before it.
      lastPlacement = null;
      clearingOffered = batch.kind === "demolish" && sink.offerClearingUndo?.() === true;
      if (!clearingOffered) sink.offerUndo(null);
    }
    const refused = batch.rejection;
    // Nothing was placed after all: the tile is aimed at as before.
    if (refused !== null) quietTile = null;
    if (refused !== null) sink.refuse(refused.reason, refused.x < 0 || refused.y < 0 ? null : { x: refused.x, y: refused.y });
  };

  const take = (results: readonly ToolCommandResult[]): void => {
    for (const result of results) {
      const batch = batches.get(result.ticket);
      if (batch === undefined) continue;
      batches.delete(result.ticket);
      batch.waiting -= 1;
      if (result.rejection !== null) batch.rejection ??= result.rejection;
      else {
        const piece = batch.pieceOf.get(result.ticket);
        if (piece !== null && piece !== undefined) batch.accepted.push(piece);
      }
      if (batch.waiting === 0) settle(batch);
    }
  };
  /** Takes the answers that came while the commands of a gesture were still being sent. */
  const answerEarly = (): void => {
    if (early.length > 0) take(early.splice(0));
  };

  return {
    get tool() {
      return tool;
    },
    get rotation() {
      return rotation;
    },
    get inHand() {
      return tool.kind !== "inspect";
    },
    get stretches() {
      return tool.kind === "road" || tool.kind === "lots" || tool.kind === "plot" || tool.kind === "demolish";
    },
    get wouldSend() {
      return asking === null && plan()?.preview.valid === true;
    },

    choose(choice) {
      if (choice === null) return setTool(INSPECT);
      if (choice.kind === "demolish") return setTool({ kind: "demolish", id: "" });
      if (choice.kind === "road") return setTool({ kind: "road", id: choice.id });
      const facts = world.building(choice.id);
      if (facts === null) {
        sink.refuse(SHELL_REASONS.unknownBuilding, null);
        return;
      }
      setTool({ kind: facts.drawn !== null ? "plot" : facts.byRectangle ? "lots" : "building", id: choice.id });
    },

    hover(tile, next) {
      mods = next;
      hoverTile = tile;
      if (gesture === null) show();
    },
    press(tile, next) {
      mods = next;
      if (asking !== null || tool.kind === "inspect") return;
      hoverTile = tile;
      quietTile = null;
      gesture = tile === null ? null : { start: tile, end: tile };
      show();
    },
    drag(tile, next) {
      mods = next;
      if (gesture === null || tile === null) return;
      gesture.end = tile;
      hoverTile = tile;
      show();
    },
    release(tile, next) {
      mods = next;
      if (gesture === null) return;
      if (tile !== null) {
        gesture.end = tile;
        hoverTile = tile;
      }
      finish();
    },
    abort() {
      gesture = null;
      show();
    },
    click(tile) {
      sink.select(tile === null ? null : world.thingAt(tile));
    },
    modifiers(next) {
      mods = next;
      if (tool.kind !== "inspect") show();
    },
    cancel() {
      if (tool.kind === "inspect") return false;
      setTool(INSPECT);
      return true;
    },
    confirm() {
      // Enter stands for a click on the tile under the pointer.
      if (tool.kind === "inspect" || asking !== null || hoverTile === null) return;
      quietTile = null;
      if (gesture === null) gesture = { start: hoverTile, end: hoverTile };
      finish();
    },
    rotate() {
      if (tool.kind === "inspect") return;
      rotation = (rotation + 1) % 4;
      show();
    },

    undo() {
      if (clearingOffered) {
        clearingOffered = false;
        sink.offerUndo(null);
        if (sink.undoClearing?.() === true) {
          show();
          return;
        }
      }
      if (lastPlacement === null) {
        sink.refuse(SHELL_REASONS.nothingToUndo, null);
        return;
      }
      const undoCommands = commands.undo(lastPlacement);
      if (undoCommands === null || undoCommands.length === 0) {
        sink.refuse(SHELL_REASONS.notYet, null);
        return;
      }
      const batch = newBatch("undo", lastPlacement);
      for (const command of undoCommands) track(batch, command, null);
      answerEarly();
    },

    demolishArea(rect) {
      if (asking !== null) return;
      const planned = planDemolishRect(rect, { x: rect.x, y: rect.y });
      if (!planned.preview.valid) {
        if (planned.preview.reason !== null) sink.refuse(planned.preview.reason, planned.at);
        return;
      }
      commitDemolish(planned);
    },

    answerConfirm(accepted) {
      const rect = asking;
      if (rect === null) return;
      asking = null;
      sink.closeConfirm();
      // The pointer was over the question: nothing is aimed at until it moves over the map again.
      hoverTile = null;
      if (accepted) sendDemolish(rect);
      show();
    },

    commandResults(results) {
      if (sending) early.push(...results);
      else take(results);
      show();
    },

    refresh() {
      show();
    },
  };
}

const sameRect = (a: TileRect, b: TileRect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

function boundsOf(pieces: readonly TileRect[]): TileRect {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const piece of pieces) {
    x0 = Math.min(x0, piece.x);
    y0 = Math.min(y0, piece.y);
    x1 = Math.max(x1, piece.x + piece.w - 1);
    y1 = Math.max(y1, piece.y + piece.h - 1);
  }
  return pieces.length === 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
