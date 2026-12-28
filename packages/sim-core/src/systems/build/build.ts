// The building commands: lay a road along a path, place a building, draw a plot, fill a
// rectangle with house lots, clear an area, and take the last placement back. Each handler
// checks everything first and changes state only when the whole command is valid, so a
// rejected command leaves no trace. Handlers never throw for a player mistake; they return
// a reason code (SIM-M10).
//
// MONEY (FR-ECON-04, FR-ECON-05). A placement costs rings: a road its kind's cost per tile
// it changes, a building its kind's cost, a drawn plot its cost per tile. It is refused when
// the purse would fall below the debt limit; a mission may lend for some kinds of building only
// (`debtSelective`, `debtKinds`: decision D_council_pays_for_deeds), and then everything else,
// roads too, is refused when the purse would fall below zero. THE FIRST of what a town
// cannot live without is always lent for: see `lentAlways`. Clearing pays back `refundPercent` of the cost
// while fewer than `fullRefundDays` day changes have passed since the placement (the day of
// the placement and the days after it; no clock, and no day passes while paused). A
// building remembers its tick and what was paid; a road tile carries the days it has left
// in the stored layer `roadFresh`, counted down once a day.
//
// UNDO (FR-ROAD-08). The state keeps the pieces of the last placement: the road tiles with
// the value each held before, or the ids of the buildings. "undoLastPlacement" clears
// exactly those pieces and gives the whole cost back. It is accepted only while nothing has
// used them: no walker stood on or was routed over the road tiles (`undoUsed`), the
// buildings hold no resident, worker, goods or walker; and no later command touched them (a
// later placement replaces the record, a clearing that meets a piece drops it). No
// snapshot is kept and no clock is read.
// A better surface laid over a road is another matter (decision D_breaker_mission_2): people walked
// there before, and they go on walking on the old road when the surface is taken up. So their
// steps on such a tile are no use of the placement; what ends its undo is time: it can be taken
// back while the surface is as new as clearing asks for the whole refund, so that nobody walks on
// it for a year and then has the rings back.
//
// HEADINGS (decision D_turn_buildings). A building may be placed with a heading of the player's
// choice, or be turned where it stands ("turnBuilding"). No rule reads which way it looks. Only
// the footprint follows: an odd quarter turn lays a kind's width along the other side, and
// every question about the place is asked for the rectangle as it would lie. A building that
// stands keeps its ground, so one that is not square is turned by half only.
//
// THE MISSION (FR-MISS-02). A mission may list the roads and buildings the player may
// place; a kind that is not on its list is refused with a reason of its own before anything
// else about the place is looked at. All money goes through the ledger (systems/mission).
import type { BridgeDef, BuildingKindDef, ContentDb, PavingDef } from "@rc/content";
import type {
  DemolishAreaCommand, PlaceBuildingCommand, PlaceRectCommand, PlaceRoadCommand, RejectReason, TurnBuildingCommand,
} from "../../api/commands";
import { RUIN_REBUILT, RUIN_RUBBLE, buildingWalker, swapsSides } from "../../entities/buildings";
import { MAX_SLOTS, NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import { wideRowSum } from "../../entities/tables";
import type { Grid } from "../../grid/grid";
import { buildRegions } from "../../grid/regions";
import type { Derived } from "../../kernel/derived";
import { SimInvariantError } from "../../kernel/errors";
import type { SimContext, SimState } from "../../kernel/state";
import { despawnWalker, dropBuilding, newBuilding } from "../city/entities";
import { dayOfTick, hasGroundwater, kindOf, placementWarningAt, roadTileWithin, siteFits } from "../city/rules";
import { setRoad, stampDesirability, stampsNow } from "../desirability/desirability";
import { siteComplete } from "../works/site";
import { BOOK_CLEARED, enterAllHeld } from "../goods/book";
import { ANNAL_LEFT_CLEARED, tally } from "../mission/annals";
import { LEDGER_CONSTRUCTION, book, buildingAllowed, roadAllowed } from "../mission/mission";
import { hallOpen } from "../mission/steps";
import { treeAt } from "../mission/guest-state";
import { fellTree } from "../mission/trees";
import { besideOpenWater, takesBoats } from "../trade/open-water";
import { onRound } from "../walkers/tasks";

export const UNDO_NONE = 0;
export const UNDO_ROAD = 1;
export const UNDO_BUILDINGS = 2;

/** Why a command was refused. One reused object: read it before the next command runs. */
export interface Failure {
  reason: RejectReason;
  x: number;
  y: number;
}

const failure: Failure = { reason: "reject.command.malformed", x: -1, y: -1 };

export function fail(reason: RejectReason, x: number, y: number): Failure {
  failure.reason = reason;
  failure.x = x;
  failure.y = y;
  return failure;
}

function indexOfId(table: readonly { readonly id: string }[], id: string): number {
  for (let i = 0; i < table.length; i++) if ((table[i] as { id: string }).id === id) return i;
  return -1;
}

/**
 * Called after the `road` layer changed: routes found before are no longer valid, and a
 * road piece can join or split regions.
 */
function roadsChanged(ctx: SimContext): void {
  const derived = ctx.derived;
  const grid = ctx.state.grid;
  derived.roads.roadVersion += 1;
  derived.regionCount = buildRegions(grid, derived.walkable, grid.layers.region, derived.stack);
}

/** The kind index `canAfford` takes for a road. */
export const ROAD_PURCHASE = -1;

/** True when a building of a kind stands that can be used. Rubble cannot. */
function anyStands(state: SimState, kindIndex: number): boolean {
  const b = state.buildings;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] === 1 && b.ruin[i] !== RUIN_RUBBLE && b.kind[i] === kindIndex) return true;
  }
  return false;
}

/**
 * True when the Council lends the price of a kind wherever the purse stands (decision
 * D_m2_streets_and_crown): a kind the town rules name (`lentWhenNone`), while none of it stands.
 * Without a hall and a reckoner a town earns nothing, and without water, bread and a watch it
 * empties, so a purse at its limit would have no way back. It is a loan like any other: the
 * price is owed, nothing else can be bought and no wages are paid below the limit until the tax
 * has brought the purse back. One that burnt down counts as gone, also for rebuilding it.
 */
function lentAlways(state: SimState, content: ContentDb, kindIndex: number): boolean {
  if (content.town === null || state.sandbox === 1 || !content.town.lentWhenNone.includes(kindIndex)) return false;
  return !anyStands(state, kindIndex);
}

/** The lowest the purse may go for a building kind, or for a road (ROAD_PURCHASE). */
export function purseFloor(state: SimState, content: ContentDb, kindIndex: number): number {
  if (lentAlways(state, content, kindIndex)) {
    const from = state.funds < state.debtLimit ? state.funds : state.debtLimit;
    return from - (content.buildings[kindIndex] as BuildingKindDef).cost;
  }
  return state.debtSelective === 1 && (kindIndex < 0 || state.debtKinds[kindIndex] !== 1) ? 0 : state.debtLimit;
}

/** True when the purse can pay `cost` for a kind without falling below its floor. A sandbox purse never refuses. */
export function canAfford(state: SimState, content: ContentDb, cost: number, kindIndex: number): boolean {
  return state.sandbox === 1 || cost <= 0 || state.funds - cost >= purseFloor(state, content, kindIndex);
}

function clearUndo(state: SimState): void {
  state.undoKind = UNDO_NONE;
  state.undoRefund = 0;
  state.undoUsed = 0;
  if (state.undoPieces.length !== 0) state.undoPieces = new Int32Array(0);
}

/** Tells the undo record that a walker stands on, or is routed over, a road tile. A tile that was a road before is not used by it (see UNDO). */
export function noteRoadUse(state: SimState, tile: number): void {
  if (state.undoKind !== UNDO_ROAD || state.undoUsed === 1) return;
  const pieces = state.undoPieces;
  for (let i = 0; i < pieces.length; i += 2) {
    if (pieces[i] === tile) {
      if (pieces[i + 1] === 0) state.undoUsed = 1;
      return;
    }
  }
}

// ---------------------------------------------------------------- place road along a path

/** What laying a road along a path would cost, or why it cannot be laid. One reused object. */
export interface RoadCheck {
  failure: Failure | null;
  /** Rings the placement costs. */
  cost: number;
  /** Tiles that would change. */
  changes: number;
}

const roadCheck: RoadCheck = { failure: null, cost: 0, changes: 0 };

function roadFail(reason: RejectReason, x: number, y: number): RoadCheck {
  roadCheck.failure = fail(reason, x, y);
  roadCheck.cost = 0;
  roadCheck.changes = 0;
  return roadCheck;
}

/** The tile beside (x, y) on a side (0 north, 1 east, 2 south, 3 west), or -1 beyond the valley's edge. */
export function neighbourTile(grid: Grid, x: number, y: number, side: number): number {
  if (side === 0) return y > 0 ? (y - 1) * grid.width + x : -1;
  if (side === 1) return x + 1 < grid.width ? y * grid.width + x + 1 : -1;
  if (side === 2) return y + 1 < grid.height ? (y + 1) * grid.width + x : -1;
  return x > 0 ? y * grid.width + x - 1 : -1;
}

/**
 * A road that is a better surface (`RoadKindDef.paving`, PRD FR-ROAD-02) is laid where a path
 * runs already, tile by tile, and only in a neighbourhood that is worth it: a house of `minTier`
 * or better, with people in it, stands within `radius` tiles. Paving that lies stays when the house is gone.
 * A path that leads on past the neighbourhood is paved as far as it may be (decision D_m2_early_years):
 * its tiles too far from such a house keep their path and cost nothing, as house lots do that find no
 * room in their rectangle. Only a path with no tile near one is refused for that.
 */
function checkPaving(state: SimState, content: ContentDb, paving: PavingDef, x: number, y: number): Failure | null {
  const grid = state.grid;
  if (grid.layers.road[y * grid.width + x] === 0) return fail("reject.road.pavingNeedsRoad", x, y);
  const b = state.buildings;
  const r = paving.radius;
  for (let ty = y - r < 0 ? 0 : y - r; ty <= y + r && ty < grid.height; ty++) {
    for (let tx = x - r < 0 ? 0 : x - r; tx <= x + r && tx < grid.width; tx++) {
      const id = grid.layers.occupant[ty * grid.width + tx] as number;
      const slot = id === NO_ENTITY ? -1 : resolveId(b, id);
      if (slot >= 0 && (b.residents[slot] as number) > 0 && (b.tier[slot] as number) >= paving.minTier && kindOf(content, b, slot).role === "house") return null;
    }
  }
  return fail("reject.road.pavingNeedsHouses", x, y);
}

/**
 * A bridge (`RoadKindDef.bridge`, FR-ROAD-05; decision D_footbridge) is drawn like any road, along a straight path, and is laid on the
 * water of it alone. Each stretch of water must be crossed whole, from bank to bank, and be `maxSpan` tiles long at most. A BANK is ground that
 * takes a road, with no building on it; whether a road lies there yet is not asked, because it may be laid afterwards. The ground tiles of the path are only where
 * the hand drew: they cost nothing and stay as they are. A single tile of water shows no direction, so the way in which it has two banks counts.
 */
function checkBridge(state: SimState, content: ContentDb, derived: Derived, roadKind: number, bridge: BridgeDef, path: readonly number[]): RoadCheck {
  const grid = state.grid;
  const { width, height } = grid;
  const { terrain, road, occupant } = grid.layers;
  const count = path.length >> 1;
  const seen = derived.stack;
  const isWater = (t: number): boolean => bridge.over.includes(terrain[t] as number);
  const isBank = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const t = y * width + x;
    return content.terrain[terrain[t] as number]?.roadable === true && occupant[t] === NO_ENTITY;
  };
  const x0 = path[0] as number;
  const y0 = path[1] as number;
  let dx = count > 1 ? (path[2] as number) - x0 : 0;
  let dy = count > 1 ? (path[3] as number) - y0 : 0;
  for (let i = 0; i < count; i++) {
    const x = path[i * 2] as number;
    const y = path[i * 2 + 1] as number;
    if (x < 0 || y < 0 || x >= width || y >= height) return roadFail("reject.place.outOfBounds", x, y);
    if (x !== x0 + dx * i || y !== y0 + dy * i || dx * dx + dy * dy > 1) return roadFail("reject.bridge.notStraight", x, y);
  }
  if (count === 1) {
    dx = isBank(x0 - 1, y0) && isBank(x0 + 1, y0) ? 1 : 0;
    dy = 1 - dx;
  }
  const maxStep = content.roads[roadKind]?.maxStep ?? 0;
  let changes = 0;
  let crossed = false;
  for (let i = 0; i < count; i++) {
    const x = x0 + dx * i;
    const y = y0 + dy * i;
    if (!isWater(y * width + x)) continue;
    let span = 1;
    while (i + span < count && isWater((y + dy * span) * width + x + dx * span)) span++;
    if (span > bridge.maxSpan) return roadFail("reject.bridge.tooWide", x + dx * bridge.maxSpan, y + dy * bridge.maxSpan);
    const [ax, ay, bx, by] = [x - dx, y - dy, x + dx * span, y + dy * span];
    if (!isBank(ax, ay)) return roadFail("reject.bridge.noBanks", x, y);
    if (!isBank(bx, by)) return roadFail("reject.bridge.noBanks", bx - dx, by - dy);
    const climb = (grid.layers.height[by * width + bx] as number) - (grid.layers.height[ay * width + ax] as number);
    if (climb > maxStep || -climb > maxStep) return roadFail("reject.road.tooSteep", x, y);
    crossed = true;
    for (let k = 0; k < span; k++) {
      const t = (y + dy * k) * width + x + dx * k;
      if (road[t] === 0) seen[changes++] = t;
    }
    i += span - 1;
  }
  if (!crossed) return roadFail("reject.bridge.noWater", x0, y0);
  if (changes === 0) return roadFail("reject.road.nothingToDo", x0, y0);
  const cost = changes * (content.roads[roadKind]?.cost ?? 0);
  if (!canAfford(state, content, cost, ROAD_PURCHASE)) return roadFail("reject.funds.short", x0, y0);
  roadCheck.failure = null;
  roadCheck.cost = cost;
  roadCheck.changes = changes;
  return roadCheck;
}

/** True for a value of the road layer that is a bridge: it lies level with its banks, whatever the ground under the water is. */
export const isBridge = (content: ContentDb, value: number): boolean => value !== 0 && (content.roads[value - 1]?.bridge ?? null) !== null;

/** Shared by the command and by the view's `canPlaceRoad`. A tile named twice in the path counts once. */
export function checkPlaceRoad(state: SimState, content: ContentDb, derived: Derived, roadId: string, path: readonly number[]): RoadCheck {
  const grid = state.grid;
  const roadKind = indexOfId(content.roads, roadId);
  if (roadKind < 0) return roadFail("reject.content.unknownRoad", -1, -1);
  if (!roadAllowed(state, roadKind)) return roadFail("reject.mission.roadNotAllowed", path[0] ?? -1, path[1] ?? -1);
  const value = roadKind + 1;
  const count = path.length >> 1;
  if (count < 1 || count > grid.width * grid.height || (path.length & 1) !== 0) return roadFail("reject.command.malformed", -1, -1);

  const bridge = content.roads[roadKind]?.bridge ?? null;
  if (bridge !== null) return checkBridge(state, content, derived, roadKind, bridge, path);

  const { terrain, road, occupant } = grid.layers;
  const paving = content.roads[roadKind]?.paving ?? null;
  const seen = derived.stack;
  const mark = derived.mark;
  let changes = 0;
  let prevX = 0;
  let prevY = 0;
  let broken: Failure | null = null;
  /** Where in the path the first tile lies that a paving passes over for want of a good house; -1 for none. */
  let far = -1;
  for (let i = 0; i < count; i++) {
    const x = path[i * 2] as number;
    const y = path[i * 2 + 1] as number;
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) { broken = fail("reject.place.outOfBounds", x, y); break; }
    if (i > 0) {
      const dx = x - prevX;
      const dy = y - prevY;
      if (dx * dx + dy * dy !== 1) { broken = fail("reject.road.pathBroken", x, y); break; }
    }
    prevX = x;
    prevY = y;
    const t = y * grid.width + x;
    const terrainKind = content.terrain[terrain[t] as number];
    if (terrainKind === undefined) throw new SimInvariantError(`tile ${String(t)} has no terrain kind`);
    if (!terrainKind.roadable) { broken = fail("reject.road.terrain", x, y); break; }
    if (occupant[t] !== NO_ENTITY) { broken = fail("reject.road.occupied", x, y); break; }
    if (road[t] !== value) {
      if (paving !== null) {
        const refused = checkPaving(state, content, paving, x, y);
        if (refused?.reason === "reject.road.pavingNeedsHouses") { if (far < 0) far = i; continue; }
        if (refused !== null) { broken = refused; break; }
      }
      // Count a tile once however often the path crosses it.
      if (mark[t] === 0) {
        mark[t] = 1;
        seen[changes++] = t;
      }
    }
  }
  // A new road tile and a road tile beside it (one that lies there or one this path lays) may
  // differ by the kind's `maxStep` in ground height at most. A road that lies there already
  // is only being resurfaced and is not judged again.
  if (broken === null) {
    const height = grid.layers.height;
    const maxStep = content.roads[roadKind]?.maxStep ?? 0;
    for (let k = 0; k < changes && broken === null; k++) {
      const t = seen[k] as number;
      if (road[t] !== 0) continue;
      const x = t % grid.width;
      const y = (t / grid.width) | 0;
      const here = height[t] as number;
      for (let side = 0; side < 4; side++) {
        const n = neighbourTile(grid, x, y, side);
        if (n < 0 || (road[n] === 0 && mark[n] === 0) || isBridge(content, road[n] as number)) continue;
        const step = (height[n] as number) - here;
        if (step > maxStep || -step > maxStep) { broken = fail("reject.road.tooSteep", x, y); break; }
      }
    }
  }
  for (let k = 0; k < changes; k++) mark[seen[k] as number] = 0;
  if (broken !== null) {
    roadCheck.failure = broken;
    roadCheck.cost = 0;
    roadCheck.changes = 0;
    return roadCheck;
  }
  if (changes === 0 && far >= 0) return roadFail("reject.road.pavingNeedsHouses", path[far * 2] as number, path[far * 2 + 1] as number);
  if (changes === 0) return roadFail("reject.road.nothingToDo", path[0] as number, path[1] as number);
  const cost = changes * (content.roads[roadKind]?.cost ?? 0);
  if (!canAfford(state, content, cost, ROAD_PURCHASE)) return roadFail("reject.funds.short", path[0] as number, path[1] as number);
  roadCheck.failure = null;
  roadCheck.cost = cost;
  roadCheck.changes = changes;
  return roadCheck;
}

export function placeRoad(ctx: SimContext, cmd: PlaceRoadCommand): Failure | null {
  const state = ctx.state;
  const content = ctx.content;
  const grid = state.grid;
  const check = checkPlaceRoad(state, content, ctx.derived, cmd.road, cmd.path);
  if (check.failure !== null) return check.failure;
  const value = indexOfId(content.roads, cmd.road) + 1;
  const road = grid.layers.road;
  // The tiles that change stand in `derived.stack`, in path order (checkPlaceRoad).
  const changed = ctx.derived.stack;
  const pieces = new Int32Array(check.changes * 2);
  let x0 = grid.width;
  let y0 = grid.height;
  let x1 = -1;
  let y1 = -1;
  for (let i = 0; i < check.changes; i++) {
    const t = changed[i] as number;
    pieces[i * 2] = t;
    pieces[i * 2 + 1] = road[t] as number;
    setRoad(grid, content, t, value);
    const x = t % grid.width;
    const y = (t / grid.width) | 0;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  book(state, LEDGER_CONSTRUCTION, -check.cost);
  noteFreshRoads(ctx, pieces);
  state.undoKind = UNDO_ROAD;
  state.undoRefund = check.cost;
  state.undoUsed = 0;
  state.undoPieces = pieces;
  // A walker that already stands on one of the tiles has used it.
  const walkers = state.walkers;
  for (let w = 0; w < walkers.highWater && state.undoUsed === 0; w++) {
    if (walkers.alive[w] !== 1) continue;
    noteRoadUse(state, walkers.fromTile[w] as number);
    noteRoadUse(state, walkers.toTile[w] as number);
  }
  roadsChanged(ctx);
  ctx.events.push({ kind: "roadsChanged", x0, y0, x1, y1 });
  return null;
}

// ------------------------------------------------------------------------ place building

function tileAllows(content: ContentDb, derived: Derived, kindIndex: number, kind: BuildingKindDef, terrainIndex: number): boolean {
  const terrainKind = content.terrain[terrainIndex];
  if (terrainKind === undefined) throw new SimInvariantError(`terrain ${String(terrainIndex)} has no kind`);
  if (!terrainKind.buildable) return false;
  const list = kind.placeOn as readonly number[] | null | undefined;
  if (list !== null && list !== undefined) {
    for (let i = 0; i < list.length; i++) if (list[i] === terrainIndex) return true;
    return false;
  }
  // A kind without a list stands on dry ground only (FR-FLOD-06).
  const flood = derived.flood;
  return flood === null || flood.floodable[terrainIndex] !== 1 || flood.placeOn[kindIndex * flood.terrainCount + terrainIndex] === 1;
}

/** What a kind costs with a footprint of w x h: its own cost, and for a drawn plot its cost per tile. */
export function placementCost(kind: BuildingKindDef, w: number, h: number): number {
  return kind.cost + (kind.plot === null ? 0 : w * h * kind.plot.costPerTile);
}

/** What a site rule asks for, by the first resource or terrain it names; any other rule of the data has the general sentence. */
const SITE_REASONS: readonly { readonly id: string; readonly reason: RejectReason }[] = [
  { id: "clay", reason: "reject.building.siteClay" },
  { id: "reeds", reason: "reject.building.siteReeds" },
  { id: "river", reason: "reject.building.siteRiver" },
];

function siteReason(content: ContentDb, kind: BuildingKindDef): RejectReason {
  if (kind.monument !== null && kind.monument !== undefined) return "reject.site.bank";
  const site = kind.site;
  // Fresh water of either sort: the carriers dip it from the river or from a marsh.
  const id = site === null ? undefined : (site.resources[0] ?? content.terrain[site.terrain[0] ?? -1]?.id);
  if (id === "river" && site !== null && site.terrain.length > 1) return "reject.building.siteWater";
  for (let i = 0; i < SITE_REASONS.length; i++) if (SITE_REASONS[i]?.id === id) return SITE_REASONS[i]?.reason as RejectReason;
  return "reject.building.site";
}

/**
 * Whether a building of a kind may stand on the rectangle (x, y, w, h). `spent` is what
 * earlier pieces of the same command already cost.
 */
export function checkPlaceRect(
  state: SimState, content: ContentDb, derived: Derived, kindIndex: number, x: number, y: number, w: number, h: number, spent: number,
): Failure | null {
  return checkRect(state, content, derived, kindIndex, x, y, w, h, spent, true);
}

/** `checkPlaceRect`; with `askRoad` false the question "is a road near enough" is left out (see `placeableCells`). */
function checkRect(
  state: SimState, content: ContentDb, derived: Derived, kindIndex: number, x: number, y: number, w: number, h: number, spent: number, askRoad: boolean,
): Failure | null {
  const kind = content.buildings[kindIndex];
  if (kind === undefined) return fail("reject.content.unknownBuilding", -1, -1);
  const site = kind.monument !== null && kind.monument !== undefined;
  if (!buildingAllowed(state, kindIndex)) return fail(site ? "reject.site.notAllowed" : "reject.mission.buildingNotAllowed", x, y);
  if (kind.role === "hall" && !hallOpen(state, content)) return fail("reject.mission.hallTooSoon", x, y);
  const grid = state.grid;
  if (x < 0 || y < 0 || x + w > grid.width || y + h > grid.height) return fail("reject.place.outOfBounds", x, y);
  const { terrain, road, occupant, height } = grid.layers;
  // The whole footprint lies on one level: nothing is built across a step in the ground.
  const level = height[y * grid.width + x] as number;
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      const t = ty * grid.width + tx;
      if (!tileAllows(content, derived, kindIndex, kind, terrain[t] as number)) return fail("reject.building.terrain", tx, ty);
      if (road[t] !== 0) return fail("reject.building.road", tx, ty);
      if (occupant[t] !== NO_ENTITY) return fail("reject.building.occupied", tx, ty);
      if (height[t] !== level) return fail(site ? "reject.site.uneven" : "reject.building.uneven", tx, ty);
    }
  }
  // A pit stands beside its clay, a camp beside its reeds, the carriers near the river (FR-PROD-01).
  if (!siteFits(state, kind, x, y, w, h)) return fail(takesBoats(kind) ? "reject.route.bank" : siteReason(content, kind), x, y);
  // A dock needs more than a river: water a boat can come in by (FR-TRAD-02).
  if (takesBoats(kind) && !besideOpenWater(grid, derived.openWater, kind, x, y, w, h)) return fail("reject.route.closedWater", x, y);
  // A kind that is served from a distance must have a road in that distance (FR-ROAD-03).
  if (askRoad && kind.roadAccess === "within" && roadTileWithin(grid, x, y, w, h, kind.roadDistance, false) < 0) {
    return fail("reject.building.tooFarFromRoad", x, y);
  }
  // Under every tile: a grove is wider than a well, and all its roots must reach it.
  if (kind.needsGroundwater && state.sandbox === 0) {
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) if (!hasGroundwater(grid, content, tx, ty)) return fail("reject.building.groundwater", tx, ty);
    }
  }
  if (state.buildings.count >= MAX_SLOTS) return fail("reject.building.limit", x, y);
  // One of its kind in a town (the hall). Its rubble still counts: it is rebuilt or cleared first.
  if (kind.onePerTown) {
    const b = state.buildings;
    for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && b.kind[i] === kindIndex) return fail(site ? "reject.site.second" : "reject.building.onePerTown", x, y);
  }
  const price = spent + placementCost(kind, w, h);
  if (!canAfford(state, content, price, kindIndex)) return fail("reject.funds.short", x, y);
  // The Council lends for buildings and not for roads (decision D_m2_opens): a hall bought on debt with
  // no road beside it could never be joined to one, gather no tax and so never pay the debt back.
  if (askRoad && content.town !== null && state.sandbox === 0 && price > 0 && state.funds < price && placementWarningAt(grid, kind, x, y, w, h) !== null) {
    return fail("reject.funds.lentByRoad", x, y);
  }
  return null;
}

/** A tile that some footprint of the kind which would be accepted now covers. */
export const CELL_ACCEPTED = 1;
/** A tile no accepted footprint covers, but one would if a road lay near enough: the only thing against it is "reject.building.tooFarFromRoad" or "reject.funds.lentByRoad". */
export const CELL_NEEDS_ROAD = 2;

/**
 * Where a kind may stand now, tile by tile, by the placement check itself: the tools mark
 * it on the ground while the kind is in hand, so that a player who cannot sweep the map with
 * a pointer sees where to go (owner's session on a phone: "I cannot tell where to put the
 * well, nowhere is allowed"; decision D_food_and_fields). Every position of the kind's
 * footprint is asked (a plot kind: its smallest rectangle), and each tile of an accepted
 * footprint is marked. The purse is not asked: what the town can pay is not a fact about
 * the ground. With a heading (`turn`) the footprint lies as it does with that heading. `out` has one entry per tile and is written whole: 0, CELL_ACCEPTED or
 * CELL_NEEDS_ROAD.
 */
export function placeableCells(state: SimState, content: ContentDb, derived: Derived, building: string, out: Uint8Array, turn?: number): void {
  out.fill(0);
  const kindIndex = indexOfId(content.buildings, building);
  const kind = content.buildings[kindIndex];
  if (kind === undefined) return;
  const grid = state.grid;
  const w = kind.plot === null ? placedW(kind, turn) : kind.plot.minSide;
  const h = kind.plot === null ? placedH(kind, turn) : kind.plot.minSide;
  const taken = (refused: Failure | null): boolean => refused === null || refused.reason === "reject.funds.short";
  for (let y = 0; y + h <= grid.height; y++) {
    for (let x = 0; x + w <= grid.width; x++) {
      const refused = checkRect(state, content, derived, kindIndex, x, y, w, h, 0, true);
      let mark = 0;
      if (taken(refused)) mark = CELL_ACCEPTED;
      else if (refused !== null && (refused.reason === "reject.building.tooFarFromRoad" || refused.reason === "reject.funds.lentByRoad") && taken(checkRect(state, content, derived, kindIndex, x, y, w, h, 0, false))) mark = CELL_NEEDS_ROAD;
      if (mark === 0) continue;
      for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
          const t = ty * grid.width + tx;
          if (out[t] !== CELL_ACCEPTED) out[t] = mark;
        }
      }
    }
  }
}

/** How a heading a command may carry is kept in the column `turnPlusOne`; none chosen is 0. */
const turnColumn = (turn: number | undefined): number => (turn === undefined ? 0 : turn + 1);

/** Tiles from west to east, and from north to south, of a kind placed with a heading. */
export function placedW(kind: BuildingKindDef, turn: number | undefined): number {
  return swapsSides(turnColumn(turn)) ? kind.h : kind.w;
}
export function placedH(kind: BuildingKindDef, turn: number | undefined): number {
  return swapsSides(turnColumn(turn)) ? kind.w : kind.h;
}

/** Whether a kind has a front to turn: a drawn plot is the ground itself, and a garden looks the same from every side. */
export function hasFront(kind: BuildingKindDef): boolean {
  return kind.plot === null && kind.role !== "garden";
}

/**
 * Whether a building kind may stand with its north-west corner on (x, y), at its kind's
 * own size, laid as the heading `turn` lays it. Shared by the command and by the view's `canPlaceBuilding`, so the interface
 * never re-implements it.
 */
export function checkPlaceBuilding(
  state: SimState, content: ContentDb, derived: Derived, building: string, x: number, y: number, turn?: number,
): Failure | null {
  const kindIndex = indexOfId(content.buildings, building);
  const kind = content.buildings[kindIndex];
  if (kind === undefined) return fail("reject.content.unknownBuilding", -1, -1);
  if (turn !== undefined && !hasFront(kind)) return fail("reject.turn.noFront", x, y);
  return checkPlaceRect(state, content, derived, kindIndex, x, y, placedW(kind, turn), placedH(kind, turn), 0);
}

export function stampOccupant(grid: Grid, x: number, y: number, w: number, h: number, value: number): void {
  const occupant = grid.layers.occupant;
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) occupant[ty * grid.width + tx] = value;
  }
}

/** Puts a checked building on the map and returns its id. */
function raise(ctx: SimContext, kindIndex: number, x: number, y: number, w: number, h: number, turn?: number): number {
  const state = ctx.state;
  const kind = ctx.content.buildings[kindIndex];
  if (kind === undefined) throw new SimInvariantError("building kind vanished between check and placement");
  const slot = newBuilding(state, kindIndex, x, y, w, h, dayOfTick(ctx.content, state.tick));
  if (slot < 0) throw new SimInvariantError("building store full after the limit check passed");
  state.buildings.turnPlusOne[slot] = turnColumn(turn);
  book(state, LEDGER_CONSTRUCTION, -placementCost(kind, w, h));
  if (kind.plot !== null) {
    // A plot grows the first crop of its kind; the choice in the inspector comes with the other crops.
    const crop = kind.plot.crops[0];
    state.buildings.cropPlusOne[slot] = crop === undefined ? 0 : crop.good + 1;
  }
  const id = idOfSlot(state.buildings, slot);
  stampOccupant(state.grid, x, y, w, h, id);
  if (stampsNow(kind, state.works, slot)) stampDesirability(state.grid, state.grid.layers.desirability, kind, x, y, w, h, 1);
  ctx.events.push({ kind: "buildingAdded", id, building: kindIndex, x, y });
  return id;
}

function rememberBuildings(state: SimState, ids: readonly number[], cost: number): void {
  state.undoKind = UNDO_BUILDINGS;
  state.undoRefund = cost;
  state.undoUsed = 0;
  state.undoPieces = Int32Array.from(ids);
}

export function placeBuilding(ctx: SimContext, cmd: PlaceBuildingCommand): Failure | null {
  const state = ctx.state;
  const refused = checkPlaceBuilding(state, ctx.content, ctx.derived, cmd.building, cmd.x, cmd.y, cmd.turn);
  if (refused !== null) return refused;
  const kindIndex = indexOfId(ctx.content.buildings, cmd.building);
  const kind = ctx.content.buildings[kindIndex] as BuildingKindDef;
  const w = placedW(kind, cmd.turn);
  const h = placedH(kind, cmd.turn);
  const id = raise(ctx, kindIndex, cmd.x, cmd.y, w, h, cmd.turn);
  rememberBuildings(state, [id], placementCost(kind, w, h));
  return null;
}

/** Why the building on a tile cannot be turned to a heading, or null. Shared by the command and by the view's `canTurn`. */
export function checkTurn(state: SimState, content: ContentDb, x: number, y: number, turn: number): Failure | null {
  const grid = state.grid;
  if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return fail("reject.place.outOfBounds", x, y);
  const b = state.buildings;
  const id = grid.layers.occupant[y * grid.width + x] as number;
  const slot = id === NO_ENTITY ? -1 : resolveId(b, id);
  if (slot < 0) return fail("reject.turn.nothingThere", x, y);
  if (b.ruin[slot] === RUIN_RUBBLE) return fail("reject.turn.rubble", x, y);
  const kind = kindOf(content, b, slot);
  if (!hasFront(kind)) return fail("reject.turn.noFront", x, y);
  // It keeps its ground: a heading that would lay the footprint the other way is not to be had.
  if (kind.w !== kind.h && swapsSides(turnColumn(turn)) !== swapsSides(b.turnPlusOne[slot] as number)) return fail("reject.turn.quarter", x, y);
  return null;
}

/**
 * Turns a building that stands. Only the column changes: its hands, its goods, its walkers and the
 * record of the last placement are left alone, so a placement that was turned can still be
 * taken back whole.
 */
export function turnBuilding(ctx: SimContext, cmd: TurnBuildingCommand): Failure | null {
  const state = ctx.state;
  const refused = checkTurn(state, ctx.content, cmd.x, cmd.y, cmd.turn);
  if (refused !== null) return refused;
  const b = state.buildings;
  const slot = resolveId(b, state.grid.layers.occupant[cmd.y * state.grid.width + cmd.x] as number);
  b.turnPlusOne[slot] = turnColumn(cmd.turn);
  ctx.events.push({
    kind: "buildingTurned", id: idOfSlot(b, slot), building: b.kind[slot] as number,
    x: b.x[slot] as number, y: b.y[slot] as number, turn: cmd.turn,
  });
  return null;
}

/** A rectangle with its corners in order, as two corners may come in any order. */
interface Rect { x: number; y: number; w: number; h: number }
const rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

function orderRect(cmd: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }): Rect {
  rect.x = cmd.x0 < cmd.x1 ? cmd.x0 : cmd.x1;
  rect.y = cmd.y0 < cmd.y1 ? cmd.y0 : cmd.y1;
  rect.w = (cmd.x0 < cmd.x1 ? cmd.x1 - cmd.x0 : cmd.x0 - cmd.x1) + 1;
  rect.h = (cmd.y0 < cmd.y1 ? cmd.y1 - cmd.y0 : cmd.y0 - cmd.y1) + 1;
  return rect;
}

/**
 * Whether a drawn plot may cover a rectangle (FR-FARM-01): the kind must be a plot kind and
 * each side must lie between its smallest and largest.
 */
export function checkPlacePlot(
  state: SimState, content: ContentDb, derived: Derived, building: string, cmd: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number },
): Failure | null {
  const kindIndex = indexOfId(content.buildings, building);
  const kind = content.buildings[kindIndex];
  if (kind === undefined) return fail("reject.content.unknownBuilding", -1, -1);
  const r = orderRect(cmd);
  if (!buildingAllowed(state, kindIndex)) return fail("reject.mission.buildingNotAllowed", r.x, r.y);
  if (kind.plot === null) return fail("reject.building.wrongKind", r.x, r.y);
  if (r.w < kind.plot.minSide || r.h < kind.plot.minSide || r.w > kind.plot.maxSide || r.h > kind.plot.maxSide) {
    return fail("reject.plot.size", r.x, r.y);
  }
  return checkPlaceRect(state, content, derived, kindIndex, r.x, r.y, r.w, r.h, 0);
}

export function placePlot(ctx: SimContext, cmd: PlaceRectCommand): Failure | null {
  const refused = checkPlacePlot(ctx.state, ctx.content, ctx.derived, cmd.building, cmd);
  if (refused !== null) return refused;
  const kindIndex = indexOfId(ctx.content.buildings, cmd.building);
  const kind = ctx.content.buildings[kindIndex] as BuildingKindDef;
  const r = orderRect(cmd);
  const id = raise(ctx, kindIndex, r.x, r.y, r.w, r.h);
  rememberBuildings(ctx.state, [id], placementCost(kind, r.w, r.h));
  return null;
}

/** What filling a rectangle with lots would do. One reused object. */
export interface LotsCheck {
  failure: Failure | null;
  /** Lots that would be placed, and what they cost together. */
  count: number;
  cost: number;
}

const lotsCheck: LotsCheck = { failure: null, count: 0, cost: 0 };
/** North-west corners (tile indices) of the lots the last `checkPlaceLots` found. */
let lotTiles = new Int32Array(64);

/**
 * House lots fill a dragged rectangle in a grid from its north-west corner (FR-HOUS-01). A
 * lot that cannot stand (ground, a step in the ground, a road in the way, too far from a road, an empty purse) is
 * left out; the command is refused, with the first lot's reason, only when no lot can
 * stand. A rectangle smaller than one lot means one lot at its corner.
 */
export function checkPlaceLots(
  state: SimState, content: ContentDb, derived: Derived, building: string, cmd: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number },
): LotsCheck {
  lotsCheck.count = 0;
  lotsCheck.cost = 0;
  const kindIndex = indexOfId(content.buildings, building);
  const kind = content.buildings[kindIndex];
  if (kind === undefined) {
    lotsCheck.failure = fail("reject.content.unknownBuilding", -1, -1);
    return lotsCheck;
  }
  const r = orderRect(cmd);
  if (!buildingAllowed(state, kindIndex)) {
    lotsCheck.failure = fail("reject.mission.buildingNotAllowed", r.x, r.y);
    return lotsCheck;
  }
  if (kind.role !== "house") {
    lotsCheck.failure = fail("reject.building.wrongKind", r.x, r.y);
    return lotsCheck;
  }
  const x = r.x;
  const y = r.y;
  const across = r.w < kind.w ? 1 : (r.w / kind.w) | 0;
  const down = r.h < kind.h ? 1 : (r.h / kind.h) | 0;
  if (across * down > lotTiles.length) lotTiles = new Int32Array(across * down * 2);
  let firstReason: RejectReason | null = null;
  let firstX = -1;
  let firstY = -1;
  const price = placementCost(kind, kind.w, kind.h);
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const lx = x + i * kind.w;
      const ly = y + j * kind.h;
      const refused = checkPlaceRect(state, content, derived, kindIndex, lx, ly, kind.w, kind.h, lotsCheck.cost);
      if (refused !== null) {
        if (firstReason === null) {
          firstReason = refused.reason;
          firstX = refused.x;
          firstY = refused.y;
        }
        continue;
      }
      if (state.buildings.count + lotsCheck.count >= MAX_SLOTS) continue;
      lotTiles[lotsCheck.count++] = ly * state.grid.width + lx;
      lotsCheck.cost += price;
    }
  }
  lotsCheck.failure = lotsCheck.count > 0 ? null : fail(firstReason ?? "reject.building.limit", firstX, firstY);
  return lotsCheck;
}

export function placeLots(ctx: SimContext, cmd: PlaceRectCommand): Failure | null {
  const state = ctx.state;
  const check = checkPlaceLots(state, ctx.content, ctx.derived, cmd.building, cmd);
  if (check.failure !== null) return check.failure;
  const kindIndex = indexOfId(ctx.content.buildings, cmd.building);
  const kind = ctx.content.buildings[kindIndex] as BuildingKindDef;
  const ids: number[] = [];
  const width = state.grid.width;
  for (let i = 0; i < check.count; i++) {
    const t = lotTiles[i] as number;
    ids.push(raise(ctx, kindIndex, t % width, (t / width) | 0, kind.w, kind.h));
  }
  rememberBuildings(state, ids, check.cost);
  return null;
}

/**
 * Removes one building: its patrol walkers, its footprint in the occupant layer, its slot. Returns
 * nothing back. The goods it holds are lost with it and written into the book under `lostAs`.
 */
export function demolishBuilding(ctx: SimContext, slot: number, lostAs: number = BOOK_CLEARED): void {
  const state = ctx.state;
  const buildings = state.buildings;
  const kindIndex = buildings.kind[slot] as number;
  const kind = ctx.content.buildings[kindIndex];
  if (kind === undefined) throw new SimInvariantError(`building ${String(slot)} has no kind`);
  const id = idOfSlot(buildings, slot);
  const x = buildings.x[slot] as number;
  const y = buildings.y[slot] as number;
  const w = buildings.w[slot] as number;
  const h = buildings.h[slot] as number;
  const walker = resolveId(state.walkers, buildingWalker(buildings, slot));
  if (walker >= 0) despawnWalker(ctx, walker);
  if (kind.patrolWalkers > 1) {
    const owner = idOfSlot(buildings, slot) + 1;
    for (let w = 0; w < state.walkers.highWater; w++) {
      if (state.walkers.alive[w] === 1 && state.walkers.ownerPlusOne[w] === owner && onRound(state.walkers, w)) despawnWalker(ctx, w);
    }
  }
  // A larder is not trade: what a house holds was used when it was handed in.
  if (kind.role !== "house") enterAllHeld(ctx, lostAs, slot);
  stampOccupant(state.grid, x, y, w, h, NO_ENTITY);
  fellTree(state, id);
  if (stampsNow(kind, state.works, slot)) stampDesirability(state.grid, state.grid.layers.desirability, kind, x, y, w, h, -1);
  // The people of a house that burnt down have left it by now: these are of a house the player cleared.
  tally(state, ANNAL_LEFT_CLEARED, buildings.residents[slot] as number);
  dropBuilding(state, slot);
  ctx.events.push({ kind: "buildingRemoved", id, building: kindIndex, x, y });
}

/** What clearing the building in a slot pays back now. */
export function refundOf(state: SimState, content: ContentDb, slot: number): number {
  const b = state.buildings;
  // Rubble is worth nothing.
  if (b.ruin[slot] === RUIN_RUBBLE) return 0;
  const age = dayOfTick(content, state.tick) - (b.builtDay[slot] as number);
  if (age >= content.economy.fullRefundDays) return 0;
  // The price is the one in the data now: nothing is stored per building. A building
  // rebuilt from rubble was paid for with the rebuilding share only.
  const price = placementCost(kindOf(content, b, slot), b.w[slot] as number, b.h[slot] as number);
  const paid = b.ruin[slot] === RUIN_REBUILT ? ((price * content.risk.rebuildCostPercent) / 100) | 0 : price;
  return ((paid * content.economy.refundPercent) / 100) | 0;
}

// ------------------------------------------------------------------------- demolish area

/** What clearing an area would do. One reused object. */
export interface DemolishCheck {
  failure: Failure | null;
  buildings: number;
  roadTiles: number;
  refund: number;
  /** Slot of a complete monument in the area, or -1: it goes only when the command says so by name (FR-MONU-09). */
  monument: number;
}
const demolishCheck: DemolishCheck = { failure: null, buildings: 0, roadTiles: 0, refund: 0, monument: -1 };
const area = { x0: 0, y0: 0, x1: 0, y1: 0 };

function clipArea(grid: Grid, cmd: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }): boolean {
  area.x0 = cmd.x0 < cmd.x1 ? cmd.x0 : cmd.x1;
  area.x1 = cmd.x0 < cmd.x1 ? cmd.x1 : cmd.x0;
  area.y0 = cmd.y0 < cmd.y1 ? cmd.y0 : cmd.y1;
  area.y1 = cmd.y0 < cmd.y1 ? cmd.y1 : cmd.y0;
  if (area.x1 < 0 || area.y1 < 0 || area.x0 >= grid.width || area.y0 >= grid.height) return false;
  if (area.x0 < 0) area.x0 = 0;
  if (area.y0 < 0) area.y0 = 0;
  if (area.x1 >= grid.width) area.x1 = grid.width - 1;
  if (area.y1 >= grid.height) area.y1 = grid.height - 1;
  return true;
}

/** Counts what a clearing would remove and pay back, for the preview (FR-ROAD-07). Changes nothing. */
export function checkDemolish(state: SimState, content: ContentDb, cmd: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }): DemolishCheck {
  const grid = state.grid;
  demolishCheck.buildings = 0;
  demolishCheck.roadTiles = 0;
  demolishCheck.refund = 0;
  demolishCheck.monument = -1;
  if (!clipArea(grid, cmd)) {
    demolishCheck.failure = fail("reject.place.outOfBounds", cmd.x0, cmd.y0);
    return demolishCheck;
  }
  const { road, occupant } = grid.layers;
  const b = state.buildings;
  // Road tiles laid within the refund window pay back too.
  const fresh = state.freshRoads;
  const today = dayOfTick(content, state.tick);
  for (let k = 0; k < fresh.length; k += 2) {
    const t = fresh[k] as number;
    const x = t % grid.width;
    const y = (t / grid.width) | 0;
    if (x < area.x0 || x > area.x1 || y < area.y0 || y > area.y1 || road[t] === 0) continue;
    if (today - (fresh[k + 1] as number) >= content.economy.fullRefundDays) continue;
    demolishCheck.refund += (((content.roads[(road[t] as number) - 1]?.cost ?? 0) * content.economy.refundPercent) / 100) | 0;
  }
  for (let y = area.y0; y <= area.y1; y++) {
    for (let x = area.x0; x <= area.x1; x++) {
      const t = y * grid.width + x;
      const id = occupant[t] as number;
      if (id !== NO_ENTITY) {
        const slot = resolveId(b, id);
        if (slot < 0) throw new SimInvariantError(`tile ${String(t)} names a building that does not exist`);
        // Count a building at the first of its tiles the area meets, row by row.
        const bx = b.x[slot] as number;
        const by = b.y[slot] as number;
        const firstX = bx > area.x0 ? bx : area.x0;
        const firstY = by > area.y0 ? by : area.y0;
        if (x === firstX && y === firstY) {
          demolishCheck.buildings += 1;
          demolishCheck.refund += refundOf(state, content, slot);
          if (demolishCheck.monument < 0 && siteComplete(state, content, slot)) demolishCheck.monument = slot;
        }
      }
      if (road[t] !== 0) demolishCheck.roadTiles += 1;
    }
  }
  demolishCheck.failure = demolishCheck.buildings + demolishCheck.roadTiles === 0 ? fail("reject.demolish.nothingThere", area.x0, area.y0) : null;
  return demolishCheck;
}

export function demolishArea(ctx: SimContext, cmd: DemolishAreaCommand): Failure | null {
  const state = ctx.state;
  const content = ctx.content;
  const grid = state.grid;
  const check = checkDemolish(state, content, cmd);
  if (check.failure !== null) return check.failure;
  if (check.monument >= 0 && cmd.monument !== true) return fail("reject.demolish.monument", state.buildings.x[check.monument] as number, state.buildings.y[check.monument] as number);
  const { x0, y0, x1, y1 } = area;
  const { road, occupant } = grid.layers;

  // Row by row, west to east: buildings go in the order their first tile is met.
  let rx0 = grid.width;
  let ry0 = grid.height;
  let rx1 = -1;
  let ry1 = -1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const t = y * grid.width + x;
      const occupantId = occupant[t] as number;
      if (occupantId !== NO_ENTITY) {
        const slot = resolveId(state.buildings, occupantId);
        if (slot < 0) throw new SimInvariantError(`tile ${String(t)} names a building that does not exist`);
        demolishBuilding(ctx, slot);
      }
      if (road[t] !== 0) {
        setRoad(grid, content, t, 0);
        if (x < rx0) rx0 = x;
        if (y < ry0) ry0 = y;
        if (x > rx1) rx1 = x;
        if (y > ry1) ry1 = y;
      }
    }
  }
  book(state, LEDGER_CONSTRUCTION, check.refund);
  // A clearing that met a piece of the last placement ends its undo.
  if (state.undoKind === UNDO_ROAD) {
    const pieces = state.undoPieces;
    for (let i = 0; i < pieces.length; i += 2) {
      const t = pieces[i] as number;
      const x = t % grid.width;
      const y = (t / grid.width) | 0;
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        clearUndo(state);
        break;
      }
    }
  } else {
    forgetGoneBuildings(state);
  }
  if (rx1 >= 0) {
    dropFreshRoads(state, null);
    roadsChanged(ctx);
    ctx.events.push({ kind: "roadsChanged", x0: rx0, y0: ry0, x1: rx1, y1: ry1 });
  }
  return null;
}

/** Ends the undo of a placement of buildings one of which no longer exists (cleared, or burnt down). */
export function forgetGoneBuildings(state: SimState): void {
  if (state.undoKind !== UNDO_BUILDINGS) return;
  const pieces = state.undoPieces;
  for (let i = 0; i < pieces.length; i++) {
    if (resolveId(state.buildings, pieces[i] as number) < 0) {
      clearUndo(state);
      return;
    }
  }
}

// ------------------------------------------------------------------- undo last placement

/** True while nobody and nothing has used a building. */
function buildingUnused(state: SimState, slot: number): boolean {
  const b = state.buildings;
  return b.residents[slot] === 0 && b.arriving[slot] === 0 && b.staff[slot] === 0 && b.walkerPlusOne[slot] === 0
    && b.walkersOut[slot] === 0 && b.state[slot] === 0 && b.work[slot] === 0 && b.packAnimal[slot] === 0 && wideRowSum(state.stock, slot) === 0 && treeAt(state.guests, idOfSlot(b, slot)) === null;
}

/** False when the last road drag laid a surface over a road and clearing it no longer gives the whole cost back (see UNDO). */
function surfaceNew(state: SimState): boolean {
  const pieces = state.undoPieces;
  const fresh = state.freshRoads;
  let i = 0;
  while (i < pieces.length && pieces[i + 1] === 0) i += 2;
  // The tiles of one drag were laid on one day: one of them answers for all.
  if (i >= pieces.length) return true;
  for (let k = 0; k < fresh.length; k += 2) if (fresh[k] === pieces[i]) return true;
  return false;
}

/** Null when the last placement can be taken back now, else the reason. Shared with the view's `canUndo`. */
export function checkUndo(state: SimState): Failure | null {
  if (state.undoKind === UNDO_NONE) return fail("reject.undo.nothing", -1, -1);
  const pieces = state.undoPieces;
  const width = state.grid.width;
  if (state.undoKind === UNDO_ROAD) {
    if (state.undoUsed === 1 || !surfaceNew(state)) return fail("reject.undo.used", ((pieces[0] ?? 0) % width), (((pieces[0] ?? 0) / width) | 0));
    return null;
  }
  for (let i = 0; i < pieces.length; i++) {
    const slot = resolveId(state.buildings, pieces[i] as number);
    if (slot < 0) throw new SimInvariantError("the undo record names a building that does not exist");
    if (!buildingUnused(state, slot)) return fail("reject.undo.used", state.buildings.x[slot] as number, state.buildings.y[slot] as number);
  }
  return null;
}

export function undoLastPlacement(ctx: SimContext): Failure | null {
  const state = ctx.state;
  const refused = checkUndo(state);
  if (refused !== null) return refused;
  const grid = state.grid;
  const pieces = state.undoPieces;
  if (state.undoKind === UNDO_ROAD) {
    const mark = ctx.derived.mark;
    let x0 = grid.width;
    let y0 = grid.height;
    let x1 = -1;
    let y1 = -1;
    for (let i = 0; i < pieces.length; i += 2) {
      const t = pieces[i] as number;
      setRoad(grid, ctx.content, t, pieces[i + 1] as number);
      mark[t] = 1;
      const x = t % grid.width;
      const y = (t / grid.width) | 0;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    // The tiles of the drag leave the list of fresh tiles (a tile that was a road before keeps no refund).
    dropFreshRoads(state, mark);
    for (let i = 0; i < pieces.length; i += 2) mark[pieces[i] as number] = 0;
    roadsChanged(ctx);
    ctx.events.push({ kind: "roadsChanged", x0, y0, x1, y1 });
  } else {
    for (let i = 0; i < pieces.length; i++) demolishBuilding(ctx, resolveId(state.buildings, pieces[i] as number));
  }
  book(state, LEDGER_CONSTRUCTION, state.undoRefund);
  clearUndo(state);
  return null;
}

// ------------------------------------------------------------------------- daily upkeep

/**
 * Keeps the entries of the fresh-road list whose tile still has a road and, if `marked` is
 * given, is not marked in it.
 */
function dropFreshRoads(state: SimState, marked: Uint8Array | null): void {
  const fresh = state.freshRoads;
  const road = state.grid.layers.road;
  let kept = 0;
  for (let k = 0; k < fresh.length; k += 2) {
    const t = fresh[k] as number;
    if (road[t] === 0 || (marked !== null && marked[t] === 1)) continue;
    fresh[kept] = t;
    fresh[kept + 1] = fresh[k + 1] as number;
    kept += 2;
  }
  if (kept !== fresh.length) state.freshRoads = fresh.slice(0, kept);
}

/** Enters the tiles of a road drag (`pieces`: pairs of tile and previous road) as laid today. */
function noteFreshRoads(ctx: SimContext, pieces: Int32Array): void {
  const state = ctx.state;
  if (ctx.content.economy.fullRefundDays <= 0) return;
  const mark = ctx.derived.mark;
  // A tile laid again (another kind of road) counts from today: its older entry goes.
  for (let i = 0; i < pieces.length; i += 2) mark[pieces[i] as number] = 1;
  dropFreshRoads(state, mark);
  for (let i = 0; i < pieces.length; i += 2) mark[pieces[i] as number] = 0;
  const today = dayOfTick(ctx.content, state.tick);
  const old = state.freshRoads;
  const next = new Int32Array(old.length + pieces.length);
  next.set(old);
  for (let i = 0; i < pieces.length; i += 2) {
    next[old.length + i] = pieces[i] as number;
    next[old.length + i + 1] = today;
  }
  state.freshRoads = next;
}

/** First tick of a day: road tiles whose refund days are over leave the list of fresh tiles. */
export function ageRoads(ctx: SimContext): void {
  const state = ctx.state;
  const fresh = state.freshRoads;
  if (fresh.length === 0) return;
  const today = dayOfTick(ctx.content, state.tick);
  const days = ctx.content.economy.fullRefundDays;
  let drop = 0;
  while (drop < fresh.length && today - (fresh[drop + 1] as number) >= days) drop += 2;
  if (drop > 0) state.freshRoads = fresh.slice(drop);
}
