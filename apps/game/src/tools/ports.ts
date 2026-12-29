// The ports of the tool state machine (M1-35). The tools are pure logic: they read the
// town through `ToolWorld`, build commands through `ToolCommands` and speak to the rest of
// the shell through `ToolSink`. Nothing here knows the renderer, the DOM or the interface;
// `simPorts.ts` connects the ports to the real things.
//
// Validity always comes from the simulation (FR-UI-03, REN-X5, SIM-M15): the tools decide
// only which tiles a gesture covers. Reasons are text keys (SIM-M10, SIM-M11).

import type { TextKey } from "@rc/content";
import type { Command } from "@rc/sim-core";
import type { SelectionRef, TextParams } from "@rc/ui";

import type { Tile } from "../input/viewPort";

/** A reason code: a text key of the message catalogues. */
export type ReasonCode = string;

/** A rectangle of tiles: north-west corner and size. */
export interface TileRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface BuildingFacts {
  readonly nameKey: string;
  /** Footprint in tiles. */
  readonly w: number;
  readonly h: number;
  /** Rings for one; for a drawn plot, see `drawn`. */
  readonly cost: number;
  /** Set for a kind that is drawn as a rectangle and is that rectangle (a flood plot). */
  readonly drawn: { readonly minSide: number; readonly maxSide: number; readonly costPerTile: number } | null;
  /** True for a kind that is laid out many at a time by dragging a rectangle (house lots). */
  readonly byRectangle: boolean;
  /** Whether the player may turn it while it is placed: it has a front, and it is placed one at a time. */
  readonly turns: boolean;
}

export interface RoadFacts {
  readonly nameKey: string;
  /** Rings per tile. */
  readonly cost: number;
  /** For a road that is laid only near houses worth it: how many tiles from one. */
  readonly paveReach?: number;
  /** For a bridge: it goes straight, and over water alone. */
  readonly bridge?: true;
}

/** One thing a clearing would remove. */
export interface ClearedThing extends TileRect {
  /** Building id, or -1 for a road tile. */
  readonly building: number;
}

/** How many things of one building or road kind a clearing would remove. */
export interface ClearedKind {
  readonly nameKey: string;
  readonly count: number;
}

export interface LostGood {
  readonly nameKey: string;
  readonly amount: number;
}

/** What a clearing destroys beside the buildings; goods in the order of the content. */
export interface ClearingLoss {
  /** Goods in stores, stalls and workshops. */
  readonly goods: readonly LostGood[];
  /** A cut harvest that still lies on its plot. */
  readonly harvest: readonly LostGood[];
  /** A crop that stands: the harvest it would most likely give, by the plot's own forecast. */
  readonly crops: readonly LostGood[];
  /** People of the houses: they leave the town (the core sends nobody to another house). */
  readonly residents: number;
  /** Hands at work there now. */
  readonly workers: number;
  /** Pack animals that live there, and go with it; absent for none. */
  readonly packAnimals?: number;
}

export interface DemolishCount {
  /** The core's reason against it, or null. */
  readonly reason: ReasonCode | null;
  /** Everything that would go, each building with its whole footprint. */
  readonly things: readonly ClearedThing[];
  /** The same by kind: buildings in the order of the content, then roads. */
  readonly kinds: readonly ClearedKind[];
  readonly buildings: number;
  readonly roadTiles: number;
  /** Houses with residents among the buildings (FR-ROAD-07). */
  readonly occupiedHouses: number;
  /** Other buildings among them that hold goods, have workers or a standing crop: a store with grain, a plot with its harvest, a staffed well. */
  readonly inUse: number;
  /** What would be gone for good, in amounts. */
  readonly lost: ClearingLoss;
  /** Rings returned, or null while the core does not say. */
  readonly refund: number | null;
  /** The name of a complete monument among them: it goes only with a word typed by the player (FR-MONU-09). */
  readonly monument?: TextKey;
  /** The hippo pen lies there too: it goes without a command. */
  readonly fun?: true;
}

/** Something for the picture only that the player may place, one of a kind (D_hippo_pen). */
export interface FunFacts {
  readonly w: number;
  readonly h: number;
  /** Null when it may stand with its north-west corner there, else the reason. */
  check(x: number, y: number): ReasonCode | null;
}

/** The read side: the town as the tools need to see it. */
export interface ToolWorld {
  building(id: string): BuildingFacts | null;
  road(id: string): RoadFacts | null;
  fun?(id: string): FunFacts | null;
  /**
   * Null when the building may stand with its north-west corner there, else the reason. `turn`
   * here and below: the heading the player chose (0 to 3 quarter turns), whose odd values swap
   * the footprint's sides; left out, the building looks at its road.
   */
  checkBuilding(id: string, x: number, y: number, turn?: number): ReasonCode | null;
  /**
   * For a place where the building may stand: the core's warning that it would not work as
   * it stands there (no road beside a building that needs one), or null. A text key.
   */
  warnBuilding(id: string, x: number, y: number, turn?: number): ReasonCode | null;
  /**
   * The shortest path that would join a building on this rectangle to a road, from the building
   * to the road, in at most `most` new tiles; null when there is none. A shell without it leaves
   * the warning.
   */
  pathToRoad?(rect: TileRect, most: number): { readonly road: string; readonly tiles: readonly Tile[] } | null;
  /** The heading a building on this rectangle is shown with while the player has chosen none: 0 to 3 quarter turns. */
  facing(rect: TileRect): number;
  /** Null when a drawn plot may cover the rectangle, else the reason. */
  checkPlot(id: string, rect: TileRect): ReasonCode | null;
  /** Null when the tile may carry the road, else the reason. */
  checkRoadTile(road: string, x: number, y: number): ReasonCode | null;
  /**
   * Null when the whole path may be laid, else the reason and the tile it is about. It finds what
   * no single tile shows: a slope between two tiles of the path that is too steep.
   */
  checkRoadPath(road: string, path: readonly number[]): { readonly reason: ReasonCode; readonly x: number; readonly y: number } | null;
  /** The tiles of water a bridge would go over for a tap or a drag, from one bank to the other as far as a bridge may; empty when it meets no water. */
  crossing(road: string, from: Tile, to: Tile): readonly Tile[];
  /** Whether the tile already carries this road kind (it then costs nothing). */
  hasRoad(road: string, x: number, y: number): boolean;
  /** The same object as long as neither the rectangle nor the town changes. */
  demolishCount(rect: TileRect): DemolishCount;
  /**
   * Rings that may still be spent on a building kind, or on a road for null: the purse plus the
   * debt the Council allows for it (the core's answer), or null while the core keeps no purse.
   */
  spendable(building: string | null): number | null;
  /** What a click on a tile selects: a walker on it, the building that stands there, or the tile. */
  thingAt(tile: Tile): SelectionRef;
}

/** What a placement put down; the undo names it (FR-ROAD-08). */
export interface Placement {
  readonly kind: "road" | "lots" | "plot" | "building";
  /** Road or building kind id. */
  readonly id: string;
  readonly nameKey: string;
  /** The pieces that were accepted: one rectangle per building, the tiles of a road as its path. */
  readonly pieces: readonly TileRect[];
  /** A road's path as x,y pairs, or that of the path a building brought along; empty otherwise. */
  readonly path: readonly number[];
}

/** Builds the commands the core understands. See `simPorts.ts` for what it understands today. */
export interface ToolCommands {
  placeRoad(road: string, path: readonly number[]): Command;
  placeBuilding(id: string, x: number, y: number, turn?: number): Command;
  /**
   * The commands for a rectangle of lots: either one per lot, in the order given, or one
   * for the whole `area` (the smallest rectangle around every lot of the drag).
   */
  placeLots(id: string, lots: readonly Tile[], area: TileRect): readonly Command[];
  /** Null when the core cannot place a drawn plot. */
  placePlot(id: string, rect: TileRect): Command | null;
  /** `monument`: the player typed the name of the complete monument that goes with it. */
  demolish(rect: TileRect, monument?: boolean): Command;
  /** Null when the core has no undo. */
  undo(placement: Placement): readonly Command[] | null;
}

export type ToolKind = "inspect" | "road" | "lots" | "plot" | "building" | "demolish" | "fun";

export interface ToolState {
  readonly kind: ToolKind;
  /** Road or building kind id; empty for inspect and demolish. */
  readonly id: string;
}

export interface PreviewPiece extends TileRect {
  /** The core's answer for this piece. */
  readonly valid: boolean;
  readonly reason: ReasonCode | null;
  /** A road tile that is already there: drawn, but neither paid nor laid again. */
  readonly existing?: boolean;
}

/** A request to the renderer: draw this ghost (FR-UI-03). */
export interface ToolPreview {
  readonly tool: ToolKind;
  readonly id: string;
  readonly pieces: readonly PreviewPiece[];
  /** One building only: the heading the player chose, 0 to 3; left out while it looks at its road. */
  readonly turn?: number;
  /** Whether releasing now would send a command. */
  readonly valid: boolean;
  /** One line on why not, when `valid` is false. */
  readonly reason: ReasonCode | null;
  readonly reasonParams?: TextParams;
  /** Rings the gesture would cost now. */
  readonly cost: number;
  /** A valid preview only: what is placed would not work as it stands, and why (a text key). */
  readonly warning?: ReasonCode;
  readonly warningParams?: TextParams;
  /** One building only: the path it brings along to a road near by, from the building on; its price is in `cost`. */
  readonly ownPath?: { readonly road: string; readonly tiles: readonly Tile[]; readonly cost: number };
  /** Demolish only: what would go. */
  readonly demolish?: DemolishCount;
}

export interface ConfirmRequest {
  readonly kind: "demolish";
  readonly buildings: number;
  readonly roadTiles: number;
  readonly occupiedHouses: number;
  readonly inUse: number;
  readonly lost: ClearingLoss;
  readonly kinds: readonly ClearedKind[];
  readonly refund: number | null;
  readonly monument?: TextKey;
}

/** The write side: everything the tools ask of the rest of the shell. */
export interface ToolSink {
  /** Draw this ghost; null takes it away. */
  preview(preview: ToolPreview | null): void;
  /** The tile the pointer is on now, told before every preview; null off the map. A refusal is about the tile it was raised on. */
  aimed?(tile: Tile | null): void;
  /** Queue a command; returns its ticket. The outcome comes back through `ToolController.commandResults`. */
  send(command: Command): number;
  /** Stand the fun thing in hand there, or take the one that stands away with null. No command: the town knows nothing of it. */
  putFun?(at: Tile | null): void;
  /** Show a refusal at the pointer; nothing fails silently (FR-UI-04). `tile` is what the reason is about. */
  refuse(reason: ReasonCode, tile: Tile | null, params?: TextParams): void;
  /** Ask before a destructive action (FR-UI-12); the answer comes back through `answerConfirm`. */
  askConfirm(request: ConfirmRequest): void;
  /** The question is no longer open. */
  closeConfirm(): void;
  /** A placement was accepted and can be taken back; null withdraws the offer. */
  offerUndo(placement: Placement | null): void;
  /**
   * A clearing was accepted. True when the shell can take it back (`clearingUndo.ts`) and has
   * offered that; without this member, or after false, a clearing withdraws every offer.
   */
  offerClearingUndo?(): boolean;
  /** Takes the last clearing back. False, with nothing changed, when that is no longer possible. */
  undoClearing?(): boolean;
  toolChanged(tool: ToolState): void;
  /** The player chose a heading for the tool in hand. A change of the tool forgets it without a word of its own. */
  turned?(turn: number): void;
  select(selection: SelectionRef | null): void;
}
