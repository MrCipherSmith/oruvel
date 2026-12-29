// The tool state machine (M1-35): what a gesture on the map means with each tool in hand.
// Pure logic: tiles in, preview requests and commands out through the ports of `ports.ts`.
// The router (`input/router.ts`) calls it as its `ToolInput`.
//
//   inspect    a click selects what stands on the tile.
//   road       a drag lays an L-shaped path; the bend with fewer new tiles, Alt flips it.
//   lots       a drag fills a rectangle with a grid of lots; those that fit are placed.
//   plot       a drag draws the plot; a click places the smallest one.
//   building   the ghost follows the pointer; a click places one. One that needs a road beside
//              it and stands a few tiles off brings the missing path along, at one price.
//   fun        as a building, but free, one of a kind, without a command; then it is put down,
//              so that the next click is on what was placed (D_hippo_pen).
//   demolish   a drag clears a rectangle; it asks first when houses with residents, buildings
//              with goods or workers, many buildings or a long stretch of road would go.
//
// A mark on the ground keeps its promise (D_round_3_first_player). The tile under the pointer
// is the north-west corner of what is placed; where that does not fit, the footprint settles
// onto the nearest place that fits and still covers the tile (`settled`). So a click on any
// marked tile places something, and the ghost shows beforehand exactly where it will stand.
//
// A building in hand can be turned (`rotate`: the R key and the turn button,
// D_turn_buildings). Until the first press it looks at its road; a press goes on from the
// heading it is shown with to the next quarter, clockwise as seen from above. The chosen
// heading stays with the tool until the tool is put away or another is taken. A footprint
// that is not square swaps its sides with a quarter turn: `turnedPlace` says where it lies then.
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
  BuildingFacts, DemolishCount, Placement, PreviewPiece, ReasonCode, RoadFacts, TileRect, ToolCommands, ToolPreview, ToolSink, ToolState, ToolWorld,
} from "./ports";
import { TOOL_TUNABLES, type ToolTunables } from "./tunables";

/** Reasons the shell itself gives; each is a text key of the catalogues. */
export const SHELL_REASONS = {
  nothingToUndo: "reject.undo.nothing",
  notYet: "ui.refuse.notYet",
  letGoOffMap: "ui.refuse.letGoOffMap",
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
/** The core's word for a tile with no house near it that is worth a paved street. */
const PAVING_FAR: ReasonCode = "reject.road.pavingNeedsHouses";

/** The word for a stretch of which only a part is near enough: that part is paved. */
const PAVING_PART: ReasonCode = "ui.hint.paving.part";

/** The outcome of a command, as the loop reports it (`CommandResult` of the loop fits). */
export interface ToolCommandResult {
  readonly ticket: number;
  readonly rejection: { readonly reason: string; readonly x: number; readonly y: number } | null;
}

export interface ToolController extends ToolInput {
  readonly tool: ToolState;
  /** The heading the player chose for the building in hand, 0 to 3 quarter turns; null while it looks at its road. */
  readonly turn: number | null;
  /** The ghost stands where the pointer last was on the map, because its turn button is pressed. */
  readonly peeking: boolean;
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
  let turn: number | null = null;
  /** The heading and the tile the last ghost of a building was shown with: where a press goes on from when the pointer is on the turn button. */
  let shownTurn = 0;
  let shownTile: Tile | null = null;
  /** The ghost of a building that is turned while the pointer is off the map: it shows until the pointer is back. */
  let peeking = false;
  let mods: GestureMods = NO_MODS;
  let hoverTile: Tile | null = null;
  /** A drag in progress: where it began and where the pointer is. */
  let gesture: { readonly start: Tile; end: Tile } | null = null;
  /** A demolish that waits for the player's answer. */
  let asking: { readonly rect: TileRect; readonly monument: boolean } | null = null;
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

  /** A bridge is one thing from bank to bank: the core answers for the whole of it, and all of it is shown as refused. */
  const planBridge = (road: RoadFacts, from: Tile, to: Tile): Plan => {
    const found = world.crossing(tool.id, from, to);
    const tiles = found.length === 0 ? [to] : found;
    const path = pathPairs(tiles);
    const reason = world.checkRoadPath(tool.id, path)?.reason ?? null;
    const laid = tiles.map((tile) => world.hasRoad(tool.id, tile.x, tile.y));
    const fresh = laid.filter((is) => !is).length;
    const pieces = tiles.map((tile, i) => pieceAt({ x: tile.x, y: tile.y, w: 1, h: 1 }, laid[i] === true ? null : reason, laid[i]));
    return { preview: priced(pieces, fresh * road.cost, reason ?? (fresh === 0 ? SHELL_REASONS.roadNothingToDo : null), undefined, true), at: to, path };
  };

  const planRoad = (from: Tile, to: Tile): Plan => {
    const road = world.road(tool.id);
    if (road === null) return { preview: priced([], 0, SHELL_REASONS.unknownRoad, undefined, false), at: to };
    if (road.bridge === true) return planBridge(road, from, to);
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
    // What stops the whole stretch is told before a tile that is only passed over.
    const blocked = pieces.find((piece) => !piece.valid && piece.reason !== PAVING_FAR) ?? firstBlocked(pieces);
    const reason = blocked?.reason ?? refused?.reason ?? (fresh === 0 ? SHELL_REASONS.roadNothingToDo : null);
    // Tiles too far from a good house are passed over by the core, as lots are that do not fit: the rest is paved, and the preview says how much.
    if (fresh > 0 && reason === PAVING_FAR) {
      const preview = priced(pieces, fresh * road.cost, null, undefined, true);
      const part = { count: fresh, total: single.filter((piece) => piece.existing !== true).length, reach: { key: "guide.span.tiles", count: road.paveReach ?? 0 } };
      return { preview: preview.valid ? { ...preview, warning: PAVING_PART, warningParams: part } : preview, at: to, path };
    }
    return { preview: priced(pieces, fresh * road.cost, reason, undefined, true), at: blocked === undefined ? to : cornerOf(blocked), path };
  };

  /**
   * Where a footprint with swapped sides lies for a tile. It turns about the middle of the
   * place it has unturned (`base`), as a thing turned by hand does; beside a road the nearest
   * place that still works is taken, so that a store by the road stays by the road. Looked
   * through are the places that cover the tile, which keeps the promise of the marks, and
   * those about the middle of `base`. It depends on the tile alone and not on the turns
   * before, so four presses end where they began.
   */
  const turnedPlace = (tile: Tile, base: Tile, w: number, h: number, heading: number): Tile => {
    const works = (at: Tile, chosen: number | undefined): boolean => world.warnBuilding(tool.id, at.x, at.y, chosen) === null;
    const baseWorks = world.checkBuilding(tool.id, base.x, base.y) === null && works(base, undefined);
    const covers = (x: number, y: number): boolean => x <= tile.x && x + h > tile.x && y <= tile.y && y + w > tile.y;
    const places: Tile[] = [];
    for (let y = tile.y - w + 1; y <= tile.y; y++) for (let x = tile.x - h + 1; x <= tile.x; x++) places.push({ x, y });
    const [midX, midY] = [base.x * 2 + w, base.y * 2 + h];
    for (const y of [Math.floor((midY - w) / 2), Math.ceil((midY - w) / 2)]) {
      for (const x of [Math.floor((midX - h) / 2), Math.ceil((midX - h) / 2)]) if (!covers(x, y)) places.push({ x, y });
    }
    let best = base;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const at of places) {
      const reason = world.checkBuilding(tool.id, at.x, at.y, heading);
      const covering = covers(at.x, at.y);
      // Refused everywhere: the place under the pointer says why.
      if (reason !== null && reason !== WANTS_ROAD && !covering) continue;
      const rank = reason === null ? (baseWorks && !works(at, heading) ? 1 : 0) : reason === WANTS_ROAD ? 2 : 3;
      const distance = Math.abs(at.x * 2 + h - midX) + Math.abs(at.y * 2 + w - midY);
      const steps = Math.abs(at.x - base.x) + Math.abs(at.y - base.y);
      const score = ((rank * 256 + distance) * 2 + (covering ? 0 : 1)) * 256 + steps;
      if (score >= bestScore) continue;
      best = at;
      bestScore = score;
    }
    return best;
  };

  const planBuilding = (facts: BuildingFacts, tile: Tile): Plan => {
    const chosen = turn ?? undefined;
    const swapped = chosen !== undefined && chosen % 2 === 1 && facts.w !== facts.h;
    // An even turn covers what no turn covers, so the same place answers for both.
    const base = settled(tile, tile, facts.w, facts.h, (x, y) => world.checkBuilding(tool.id, x, y));
    const at = swapped ? turnedPlace(tile, base, facts.w, facts.h, chosen) : base;
    const rect = { x: at.x, y: at.y, w: swapped ? facts.h : facts.w, h: swapped ? facts.w : facts.h };
    const piece = pieceAt(rect, world.checkBuilding(tool.id, at.x, at.y, chosen));
    const priceTag = priced([piece], facts.cost, piece.reason, undefined, true);
    const preview: ToolPreview = turn === null ? priceTag : { ...priceTag, turn };
    // Allowed, but it would stand idle: the preview says so before the rings are spent.
    const warning = preview.valid ? world.warnBuilding(tool.id, at.x, at.y, chosen) : null;
    // A road near by: the building brings the missing path along (D_no_traps_in_building). A purse
    // that pays for the building alone leaves the warning as it was.
    const found = warning === null ? null : (world.pathToRoad?.(rect, tunables.ownPathTiles) ?? null);
    const pathCost = found === null ? 0 : found.tiles.length * (world.road(found.road)?.cost ?? 0);
    const [forBuilding, forRoad] = [world.spendable(tool.id), world.spendable(null)];
    const ownPath = found !== null && (forRoad === null || pathCost <= forRoad) && (forBuilding === null || facts.cost + pathCost <= forBuilding) ? { ...found, cost: pathCost } : null;
    shownTile = tile;
    shownTurn = facts.turns ? (turn ?? world.facing(rect)) : 0;
    if (ownPath !== null) return { preview: { ...preview, cost: preview.cost + pathCost, ownPath }, at };
    return { preview: warning === null ? preview : { ...preview, warning }, at };
  };

  const planFun = (tile: Tile): Plan => {
    const facts = world.fun?.(tool.id) ?? null;
    if (facts === null) return { preview: priced([], 0, SHELL_REASONS.unknownBuilding, undefined, false), at: tile };
    const { w, h } = facts;
    const middle = { x: tile.x - Math.floor((w - 1) / 2), y: tile.y - Math.floor((h - 1) / 2) };
    const at = settled(tile, middle, w, h, facts.check);
    const piece = pieceAt({ x: at.x, y: at.y, w, h }, facts.check(at.x, at.y));
    return { preview: { tool: "fun", id: tool.id, pieces: [piece], valid: piece.valid, reason: piece.reason, cost: 0 }, at };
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
    const reason = count.reason ?? (count.buildings + count.roadTiles > 0 || count.fun === true ? null : SHELL_REASONS.nothingThere);
    const preview: ToolPreview = { tool: "demolish", id: "", pieces: [pieceAt(rect, reason)], valid: reason === null, reason, cost: 0, demolish: count };
    cleared = { rect, preview };
    return { preview, at: to, rect };
  };

  /** The plan for the gesture in progress, or for the tile under a resting pointer. */
  const plan = (): Plan | null => {
    const resting = hoverTile ?? (peeking ? shownTile : null);
    const from = gesture?.start ?? resting;
    const to = gesture?.end ?? resting;
    if (from === null || to === null) return null;
    const isClick = from.x === to.x && from.y === to.y;
    switch (tool.kind) {
      case "inspect":
        return null;
      case "road":
        return planRoad(from, to);
      case "demolish":
        return planDemolish(from, to);
      case "fun":
        return planFun(to);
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
    if (changed) {
      turn = null;
      shownTurn = 0;
      shownTile = null;
      peeking = false;
    }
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

  const sendDemolish = (rect: TileRect, monument = false): void => {
    const { fun, buildings, roadTiles } = world.demolishCount(rect);
    if (fun === true) sink.putFun?.(null);
    // Nothing but the pen: the core would only say that nothing stands there.
    if (fun === true && buildings + roadTiles === 0) return;
    track(newBatch("demolish", null), commands.demolish(rect, monument), null);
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
        const { ownPath } = preview;
        const batch = newBatch("place", { kind: tool.kind, id: tool.id, nameKey: facts.nameKey, pieces: sent, path: ownPath === undefined ? [] : pathPairs(ownPath.tiles) });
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
          // The path first: the building then looks at it, and is the placement the core can take back.
          if (ownPath !== undefined) track(batch, commands.placeRoad(ownPath.road, batch.placement?.path ?? []), null);
          track(batch, commands.placeBuilding(tool.id, planned.at?.x ?? 0, planned.at?.y ?? 0, turn ?? undefined), null);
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
    if (count.occupiedHouses > 0 || count.inUse > 0 || muchGoes || count.monument !== undefined) {
      // The ghost stays while the question is open (FR-ROAD-07, FR-UI-12).
      asking = { rect, monument: count.monument !== undefined };
      sink.preview(planned.preview);
      sink.askConfirm({
        kind: "demolish", buildings: count.buildings, roadTiles: count.roadTiles, occupiedHouses: count.occupiedHouses, inUse: count.inUse, lost: count.lost,
        kinds: count.kinds, refund: count.refund, ...(count.monument === undefined ? {} : { monument: count.monument }),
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
    if (tool.kind === "fun" && planned.preview.valid && planned.at !== null) {
      sink.putFun?.(planned.at);
      return setTool(INSPECT);
    }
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
    } else if (batch.kind === "undo") {
      // What was placed is in use: the chip goes with the refusal (breaker D-7 of mission 2). The placement is kept, so that asking again gives the same reason.
      sink.offerUndo(null);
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
    get turn() {
      return turn;
    },
    get peeking() {
      return peeking;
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
      if (choice.kind === "fun") return setTool({ kind: "fun", id: choice.id });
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
      if (tile !== null) peeking = false;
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
    letGoOffMap() {
      // Whatever lay under its last tile: on the way to a plate the pointer often passes over a
      // house, and the word of that refusal goes away with the ghost (D_breaker_mission_2).
      const begun = gesture !== null;
      gesture = null;
      // Nothing is aimed at until the pointer is over the map again: the word stays until then.
      hoverTile = null;
      show();
      if (begun) sink.refuse(SHELL_REASONS.letGoOffMap, null);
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
      if (tool.kind !== "building" || asking !== null || world.building(tool.id)?.turns !== true) return;
      turn = (shownTurn + 1) % 4;
      shownTurn = turn;
      // Pressed on purpose: it is shown also over what was just placed, and also while the
      // pointer is on the button and not on the map.
      quietTile = null;
      peeking = hoverTile === null;
      sink.turned?.(turn);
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
      const asked = asking;
      if (asked === null) return;
      asking = null;
      sink.closeConfirm();
      // The pointer was over the question: nothing is aimed at until it moves over the map again.
      hoverTile = null;
      if (accepted) sendDemolish(asked.rect, asked.monument);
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
