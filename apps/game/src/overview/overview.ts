// The overview of the valley and the map's layers, joined (D_desktop_controls): it keeps what is
// open and which layer is shown, draws the canvas the interface gives it, hands the layer to
// the view, and tells the interface where the frame of the view lies.
//
// What it costs. Nothing is drawn while nothing changed: the town's changes are told to
// `touched`, and the canvas is drawn anew at most every `redrawMs`, and only while it is open.
// A move of the view draws nothing: the frame is an element of the page, told only when it lies
// elsewhere. A turn of the view draws once. A layer is worked out when it is chosen and when
// the town changed while it is shown, one pass over the tiles and the buildings.
//
// Both are the interface's: neither the city nor its save knows of them (FR-OVER-07). Whether
// the overview is open in a full window is kept with the player's settings.

import type { ContentDb, OverviewDef } from "@rc/content";
import type { LayerRequest } from "@rc/render-babylon";
import type { SimView } from "@rc/sim-core";
import type { OverviewBridge, OverviewFrame, OverviewSample } from "@rc/ui";

import type { FloodOutlook } from "../guide/floodOutlook";
import { LAYER_IDS, LAYER_NAMES, layerPicture, type LayerId, type LayerPicture } from "./layers";
import type { OverviewPicture } from "./draw";
import { createProjection, type OverviewProjection, type Point } from "./projection";
import { firesOf, paintTiles } from "./tiles";

/** The view as it is now, in the terms the overview needs. */
export interface OverviewPose {
  readonly centreX: number;
  readonly centreY: number;
  /** Quarter turns, 0 to 3. */
  readonly heading: number;
  /** The size of the window's map in CSS pixels, and the CSS pixels of one tile's length across it. */
  readonly width: number;
  readonly height: number;
  readonly tilePixels: number;
}

export interface OverviewOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly flood: Pick<FloodOutlook, "reachSure" | "reachNow">;
  readonly tuning: OverviewDef;
  readonly pose: () => OverviewPose;
  /** Moves the middle of the view to a place of the map. */
  readonly moveView: (x: number, y: number) => void;
  /** Shows a layer on the ground of the town, or none. */
  readonly showLayer: (layer: LayerRequest | null) => void;
  readonly draw: (canvas: HTMLCanvasElement, picture: OverviewPicture, projection: OverviewProjection, pixelRatio: number) => void;
  readonly pixelRatio: () => number;
  readonly now: () => number;
  readonly caps: { layer(slot: number): string | null; readonly fold: string | null; readonly next: string | null };
  /** Whether it stands open in a full window, and whether the window is one now. */
  readonly startsOpen: boolean;
  readonly fullWindow: boolean;
  /** Told when the player folded or opened it in a full window. */
  readonly keepOpen?: (open: boolean) => void;
}

/** What it has done, for the browser checks. */
export interface OverviewFacts {
  readonly open: boolean;
  readonly layer: LayerId | null;
  /** Times the canvas was drawn and the layer worked out, and what the last of each took, in milliseconds. */
  readonly draws: number;
  readonly drawMs: number;
  readonly layerRuns: number;
  readonly layerMs: number;
}

export interface Overview extends OverviewBridge {
  /** The town changed: something was built or burns, a day has passed. */
  touched(): void;
  /** Once a frame. */
  frame(): void;
  toggle(): void;
  /** The window became full, or small. In a small one the overview folds; a full one gets back what it had. */
  windowChanged(full: boolean): void;
  nextLayer(): void;
  layerAt(slot: number): void;
  facts(): OverviewFacts;
}

const sameFrame = (a: OverviewFrame | null, b: OverviewFrame): boolean =>
  a !== null && Math.abs(a.left - b.left) < 1e-4 && Math.abs(a.top - b.top) < 1e-4 && Math.abs(a.width - b.width) < 1e-4 && Math.abs(a.height - b.height) < 1e-4;

export function createOverview(options: OverviewOptions): Overview {
  const { view, content, flood, tuning } = options;
  const { width, height } = view.grid;
  const entry: Point | null = view.entryTile < 0 ? null : { x: view.entryTile % width, y: Math.floor(view.entryTile / width) };
  const listeners = new Set<(now: OverviewSample) => void>();
  const watchers = new Set<(frame: OverviewFrame) => void>();
  let inFull = options.fullWindow;
  /** What the player chose for a full window. */
  let openInFull = options.startsOpen;
  /** In a low and a tall window it starts folded every time: it takes the town's room there. */
  let open = inFull && openInFull;
  let chosen: LayerId | null = null;
  let picture: LayerPicture | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let tiles: ImageData | null = null;
  let projection: OverviewProjection | null = null;
  /** What the canvas was last drawn for: its size and the view's quarter turn. */
  let drawnFor = "";
  let drawnAt = Number.NEGATIVE_INFINITY;
  let layerAt = Number.NEGATIVE_INFINITY;
  let stale = true;
  let layerStale = false;
  let frame: OverviewFrame | null = null;
  const done = { draws: 0, drawMs: 0, layerRuns: 0, layerMs: 0 };

  const sample = (): OverviewSample => ({
    open,
    layers: LAYER_IDS.map((id, slot) => ({ id, nameKey: LAYER_NAMES[id], cap: options.caps.layer(slot) })),
    layer: picture === null ? null : { id: picture.id, nameKey: LAYER_NAMES[picture.id], aboutKey: picture.aboutKey, steps: picture.steps },
    caps: { fold: options.caps.fold, next: options.caps.next },
  });
  const tell = (): void => {
    const now = sample();
    for (const listener of listeners) listener(now);
  };
  const workOut = (): void => {
    const start = options.now();
    const before = picture;
    picture = chosen === null ? null : layerPicture(chosen, { view, content, flood, tuning });
    options.showLayer(picture === null ? null : { tiles: picture.tiles, colours: picture.steps.map((step) => step.colour), plates: picture.plates });
    layerStale = false;
    layerAt = start;
    stale = true;
    if (picture !== null) {
      done.layerRuns += 1;
      done.layerMs = options.now() - start;
    }
    // The words of a legend change with the layer, and with the Reading (this year, next year).
    if (before?.id !== picture?.id || before?.steps.some((step, i) => step.labelKey !== picture?.steps[i]?.labelKey) === true) tell();
  };
  const choose = (id: LayerId | null): void => {
    if (chosen === id) return;
    chosen = id;
    workOut();
  };
  const setOpen = (next: boolean): void => {
    if (open === next) return;
    open = next;
    stale = true;
    if (inFull) {
      openInFull = next;
      options.keepOpen?.(next);
    }
    tell();
  };
  const draw = (at: HTMLCanvasElement, pose: OverviewPose, ratio: number): void => {
    const start = options.now();
    const wide = Math.max(1, Math.round(at.clientWidth * ratio));
    const high = Math.max(1, Math.round(at.clientHeight * ratio));
    if (at.width !== wide) at.width = wide;
    if (at.height !== high) at.height = high;
    projection = createProjection(width, height, pose.heading, wide, high, tuning.marginHundredths / 100);
    tiles ??= new ImageData(width, height);
    paintTiles(view, content, picture, tuning.greyPercent, tiles.data);
    options.draw(at, { tiles, fires: firesOf(view), entry }, projection, ratio);
    stale = false;
    drawnAt = start;
    done.draws += 1;
    done.drawMs = options.now() - start;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      listener(sample());
      return () => void listeners.delete(listener);
    },
    watchFrame(listener) {
      watchers.add(listener);
      if (frame !== null) listener(frame);
      return () => void watchers.delete(listener);
    },
    attach(next) {
      canvas = next;
      drawnFor = "";
      stale = true;
    },
    setOpen,
    toggle: () => setOpen(!open),
    windowChanged(full) {
      if (full === inFull) return;
      inFull = full;
      const next = full ? openInFull : false;
      if (open === next) return;
      open = next;
      stale = true;
      tell();
    },
    toggleLayer(id) {
      const found = LAYER_IDS.find((known) => known === id);
      if (found !== undefined) choose(chosen === found ? null : found);
    },
    clearLayer: () => choose(null),
    layerAt(slot) {
      const found = LAYER_IDS[slot];
      if (found !== undefined) choose(chosen === found ? null : found);
    },
    nextLayer() {
      // After the last one, none: the key goes round without a second key to end it.
      choose(LAYER_IDS[chosen === null ? 0 : LAYER_IDS.indexOf(chosen) + 1] ?? null);
    },
    moveTo(x, y) {
      if (canvas === null || projection === null) return;
      const at = projection.toMap(x * canvas.width, y * canvas.height);
      const clamp = (value: number, most: number): number => Math.min(most - 1, Math.max(0, value));
      options.moveView(clamp(at.x, width), clamp(at.y, height));
    },
    touched() {
      stale = true;
      layerStale = chosen !== null;
    },
    frame() {
      const now = options.now();
      if (layerStale && now - layerAt >= tuning.redrawMs) workOut();
      if (!open || canvas === null) return;
      const pose = options.pose();
      const ratio = options.pixelRatio();
      const shape = `${String(canvas.clientWidth)}x${String(canvas.clientHeight)}@${String(ratio)}/${String(pose.heading)}/${String(chosen)}`;
      // A turn, a new size and a new layer are drawn at once; the town's changes wait their time.
      if (shape !== drawnFor || (stale && now - drawnAt >= tuning.redrawMs)) {
        drawnFor = shape;
        draw(canvas, pose, ratio);
      }
      if (projection === null) return;
      // The frame in shares of the canvas: the projection counts in the canvas's own pixels.
      const next = projection.frame({ x: pose.centreX, y: pose.centreY }, pose.width, pose.height, pose.tilePixels);
      if (sameFrame(frame, next)) return;
      frame = next;
      for (const watcher of watchers) watcher(next);
    },
    facts: () => ({ open, layer: chosen, ...done }),
  };
}
