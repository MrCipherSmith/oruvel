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
// At hand are three layers, the ones chosen last (D_layers_and_routes): a layer chosen from the
// list takes the place of the one unused longest, so that the other two stay where the hand knows
// them. What is in hand or selected is told to `aim`: the layer that fits it is offered, not
// shown, and the last walks of a selected service building are drawn (`rounds.ts`). While a layer
// is shown its plates hang over the homes, and the marks of the walks wait.
//
// The way of a good (D_stores_and_overview) is a picture of its own (`chain.ts`), asked for by the
// stores' page of the town's sheet and not by the list of layers. It takes the place of a layer
// while it is shown, and a layer that is chosen takes its place.
//
// Both are the interface's: neither the city nor its save knows of them (FR-OVER-07). Whether
// the overview is open in a full window is kept with the player's settings.

import type { ContentDb, MissionSpec, OverviewDef } from "@rc/content";
import type { LayerRequest, WalkLine } from "@rc/render-babylon";
import type { SimView } from "@rc/sim-core";
import type { InspectorData, OverviewBridge, OverviewFrame, OverviewSample, SelectionRef } from "@rc/ui";

import type { FloodOutlook } from "../guide/floodOutlook";
import { chainPicture, chainValue, type ChainPicture } from "./chain";
import { LAYER_GROUPS, LAYER_NAMES, groupOf, layerOfKind, layerPicture, layerValue, offeredLayers, type LayerId, type LayerPicture } from "./layers";
import { WALK_COLOURS, roundPicture, roundSteps, type RoundPicture } from "./rounds";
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
  /** The mission that is played: how far houses may rise decides what they wait for. */
  readonly mission?: MissionSpec | null;
  /** Moves the middle of the view to a place of the map. */
  readonly moveView: (x: number, y: number) => void;
  /** Moves the view to a building's place and rings it; without it the view is only moved. */
  readonly showPlace?: (x: number, y: number) => void;
  /** Shows a layer on the ground of the town, or none. */
  readonly showLayer: (layer: LayerRequest | null) => void;
  /** Draws the last walks of a service building on the roads, newest first, or none. */
  readonly showWalks?: (walks: readonly WalkLine[]) => void;
  /** The panel of what is selected says something of the layer: told when that may have changed. */
  readonly wordsChanged?: () => void;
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
  /** The good whose way is shown, by id, and its buildings by their part. */
  readonly chain: { readonly good: string; readonly parts: Readonly<Record<string, number>> } | null;
  /** Times the canvas was drawn and the layer worked out, and what the last of each took, in milliseconds. */
  readonly draws: number;
  readonly drawMs: number;
  readonly layerRuns: number;
  readonly layerMs: number;
  /** The layers at hand and the one offered; the walks drawn, and the homes marked as passed by them and as missed. */
  readonly row: readonly LayerId[];
  readonly offer: LayerId | null;
  readonly walks: number;
  readonly passed: number;
  readonly missed: number;
}

/** The first layers at hand: what a young town asks about. */
const FIRST_ROW: readonly LayerId[] = ["water", "food", "fire"];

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
  /** What is selected and the building kind in hand (by id), or null for each: decides what is offered and whose walks are drawn. */
  aim(selection: SelectionRef | null, inHand: string | null): void;
  /** What the shown layer and the walks say of a selected thing, for its panel. */
  wordsFor(selection: SelectionRef): Pick<InspectorData, "layer" | "rounds">;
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
  /** The good whose way is shown, by its index, or -1; its picture; and for each part the building the view was moved to last. */
  let chainOf = -1;
  let chain: ChainPicture | null = null;
  const visited = new Map<string, number>();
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
  const offered = offeredLayers(view, content);
  const row: LayerId[] = FIRST_ROW.filter((id) => offered.includes(id));
  /** The same three, the one used longest ago first. */
  let used: LayerId[] = [...row].reverse();
  let offer: LayerId | null = null;
  /** The building whose walks are drawn, or -1. */
  let walker = -1;
  let rounds: RoundPicture | null = null;
  const source = { view, content, flood, tuning };
  const nameOf = (id: LayerId): { id: LayerId; nameKey: string } => ({ id, nameKey: LAYER_NAMES[id] });
  const groups = LAYER_GROUPS.flatMap((group) => {
    const layers = offered.filter((id) => groupOf(id) === group).map(nameOf);
    return layers.length === 0 ? [] : [{ id: group, nameKey: `ui.layers.group.${group}`, layers }];
  });
  const done = { draws: 0, drawMs: 0, layerRuns: 0, layerMs: 0 };

  const sample = (): OverviewSample => ({
    open,
    layers: row.map((id, slot) => ({ ...nameOf(id), cap: options.caps.layer(slot) })),
    groups, offer: offer === null ? null : nameOf(offer),
    layer: picture === null ? null : { id: picture.id, nameKey: LAYER_NAMES[picture.id], aboutKey: picture.aboutKey, steps: picture.steps },
    chain: chain === null ? null : { good: content.goods[chain.good]?.id ?? "", parts: chain.parts.map(({ role, step, buildings }) => ({ role, step, count: buildings.length })) },
    caps: { fold: options.caps.fold, next: options.caps.next },
  });
  const tell = (): void => {
    const now = sample();
    for (const listener of listeners) listener(now);
  };
  /** The plates and the wash of the layer; without a layer, the marks of the walks. */
  const hang = (): void => {
    if (chain !== null) options.showLayer({ tiles: [], colours: [], plates: chain.plates });
    else if (picture !== null) options.showLayer({ tiles: picture.tiles, colours: picture.steps.map((step) => step.colour), plates: picture.plates });
    else if (rounds !== null && rounds.plates.length > 0) options.showLayer({ tiles: [], colours: [], plates: rounds.plates });
    else options.showLayer(null);
  };
  const readRounds = (): void => {
    rounds = walker < 0 ? null : roundPicture(view, content, tuning, view.buildings.slotOf(walker));
    options.showWalks?.((rounds?.walks ?? []).map((tiles, i) => ({ tiles, colour: WALK_COLOURS[Math.min(i, WALK_COLOURS.length - 1)] ?? "" })));
  };
  /** What the interface says of the way: told anew only when this changed. */
  const chainWords = (): string => (chain === null ? "" : [chain.good, ...chain.parts.map(({ role, buildings }) => `${role} ${String(buildings.length)}`)].join());
  const workOut = (): void => {
    const start = options.now();
    const before = picture;
    const said = chainWords();
    chain = chainOf < 0 ? null : chainPicture(source, options.mission ?? null, chainOf);
    picture = chosen === null ? null : layerPicture(chosen, source);
    readRounds();
    hang();
    layerStale = false;
    layerAt = start;
    stale = true;
    if (picture !== null) {
      done.layerRuns += 1;
      done.layerMs = options.now() - start;
    }
    // The words of a legend change with the layer, and with the Reading (this year, next year).
    if (before?.id !== picture?.id || before?.steps.some((step, i) => step.labelKey !== picture?.steps[i]?.labelKey) === true || said !== chainWords()) tell();
    options.wordsChanged?.();
  };
  const choose = (id: LayerId | null): void => {
    if (chosen === id && chainOf < 0) return;
    chosen = id;
    chainOf = -1;
    if (id !== null) {
      // It takes the place of the one that was used longest ago; the others stay where they are.
      if (!row.includes(id)) {
        const oldest = used[0];
        row[oldest === undefined ? row.length : row.indexOf(oldest)] = id;
        used = used.slice(1);
      }
      used = [...used.filter((one) => one !== id), id];
    }
    workOut();
  };
  const middleOf = (building: number): Point | null => {
    const { buildings } = view;
    const slot = buildings.slotOf(building);
    return slot < 0 ? null : { x: (buildings.x[slot] ?? 0) + ((buildings.w[slot] ?? 1) - 1) / 2, y: (buildings.y[slot] ?? 0) + ((buildings.h[slot] ?? 1) - 1) / 2 };
  };
  const lookAt = (building: number): void => {
    const at = middleOf(building);
    if (at !== null) options.moveView(at.x, at.y);
  };
  /** The building of a list that lies nearest to a place. */
  const nearest = (list: readonly number[], to: Point): number | undefined =>
    list.map((building) => ({ building, at: middleOf(building) })).reduce<{ building: number; far: number } | null>((best, { building, at }) => {
      const far = at === null ? Number.POSITIVE_INFINITY : Math.hypot(at.x - to.x, at.y - to.y);
      return best === null || far < best.far ? { building, far } : best;
    }, null)?.building;
  const showChain = (id: string | null): void => {
    const good = id === null ? -1 : content.goods.findIndex((one) => one.id === id);
    if (good < 0 && chainOf < 0) return;
    chainOf = good;
    chosen = null;
    visited.clear();
    workOut();
    // The view goes to the middle of the way, where most of it is seen at once: the houses are everywhere, so they do not count.
    const works = chain?.parts.filter(({ role }) => role === "makes" || role === "stores" || role === "sells").flatMap((part) => part.buildings) ?? [];
    const places = works.flatMap((building) => middleOf(building) ?? []);
    if (places.length === 0) return;
    const mean = { x: places.reduce((sum, at) => sum + at.x, 0) / places.length, y: places.reduce((sum, at) => sum + at.y, 0) / places.length };
    const middle = nearest(works, mean);
    if (middle !== undefined) lookAt(middle);
  };
  const toggle = (id: LayerId | undefined): void => {
    if (id !== undefined) choose(chosen === id ? null : id);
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
    paintTiles(view, content, chain === null ? picture : { steps: chain.steps, tiles: [], plates: chain.plates }, tuning.greyPercent, tiles.data);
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
    toggleLayer: (id) => toggle(offered.find((known) => known === id)),
    clearLayer: () => choose(null),
    showChain,
    nextInChain(role) {
      const list = chain?.parts.find((part) => part.role === role)?.buildings ?? [];
      const last = visited.get(role);
      const { centreX, centreY } = options.pose();
      // First the nearest one to what is seen now, then one after the other.
      const next = last === undefined ? nearest(list, { x: centreX, y: centreY }) : list[(list.indexOf(last) + 1) % list.length];
      const at = next === undefined ? null : middleOf(next);
      if (next === undefined || at === null) return;
      visited.set(role, next);
      (options.showPlace ?? options.moveView)(at.x, at.y);
    },
    layerAt: (slot) => toggle(row[slot]),
    nextLayer() {
      // With something in hand or selected the key shows the layer that fits it, and takes it off again.
      if (offer !== null) toggle(offer);
      // Else it goes round the layers at hand; after the last one, none: no second key is needed to end it.
      else choose(row[chosen === null ? 0 : row.indexOf(chosen) + 1] ?? null);
    },
    aim(selection, inHand) {
      const { buildings } = view;
      const slot = selection?.kind === "building" ? buildings.slotOf(selection.id) : -1;
      const kind = inHand !== null ? content.buildings.find((one) => one.id === inHand) : slot < 0 ? undefined : content.buildings[buildings.kind[slot] ?? -1];
      const fits = kind === undefined ? null : layerOfKind(kind, content);
      const next = fits !== null && offered.includes(fits) ? fits : null;
      const walks = inHand === null && slot >= 0 && kind?.patrol != null ? buildings.idAt(slot) : -1;
      if (walks !== walker) {
        const had = rounds !== null;
        walker = walks;
        readRounds();
        if (picture === null && chain === null && (had || rounds !== null)) hang();
      }
      if (next === offer) return;
      offer = next;
      tell();
    },
    wordsFor(selection) {
      if (selection.kind === "walker") return {};
      const slot = selection.kind === "building" ? view.buildings.slotOf(selection.id) : -1;
      if (selection.kind === "building" && slot < 0) return {};
      const tile = selection.kind === "tile" ? selection.y * width + selection.x : (view.buildings.y[slot] ?? 0) * width + (view.buildings.x[slot] ?? 0);
      const part = chain === null || slot < 0 ? undefined : chain.parts.find(({ buildings }) => buildings.includes(view.buildings.idAt(slot)));
      const says = picture === null ? null : layerValue(picture, source, { slot, tile });
      const own = rounds !== null && selection.kind === "building" && selection.id === walker ? rounds : null;
      const steps = roundSteps(tuning);
      return {
        ...(chain === null || part === undefined ? {} : { layer: { nameKey: content.goods[chain.good]?.nameKey ?? "", step: part.step, value: chainValue(source, chain.good, slot) } }),
        ...(picture === null || says === null ? {} : { layer: { nameKey: LAYER_NAMES[picture.id], ...says } }),
        ...(own === null ? {} : {
          rounds: {
            walks: own.walks.map((_, i) => WALK_COLOURS[Math.min(i, WALK_COLOURS.length - 1)] ?? ""),
            marks: own.walks.length === 0 || picture !== null || chain !== null ? [] : [{ step: steps.passed, count: own.passed }, { step: steps.missed, count: own.missed }].filter((mark) => mark.count > 0),
          },
        }),
      };
    },
    moveTo(x, y) {
      if (canvas === null || projection === null) return;
      const at = projection.toMap(x * canvas.width, y * canvas.height);
      const clamp = (value: number, most: number): number => Math.min(most - 1, Math.max(0, value));
      options.moveView(clamp(at.x, width), clamp(at.y, height));
    },
    touched() {
      stale = true;
      layerStale = chosen !== null || chainOf >= 0 || walker >= 0;
    },
    frame() {
      const now = options.now();
      if (layerStale && now - layerAt >= tuning.redrawMs) workOut();
      if (!open || canvas === null) return;
      const pose = options.pose();
      const ratio = options.pixelRatio();
      const shape = `${String(canvas.clientWidth)}x${String(canvas.clientHeight)}@${String(ratio)}/${String(pose.heading)}/${String(chosen)}/${String(chainOf)}`;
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
    facts: () => ({
      open, layer: chosen, chain: chain === null ? null : { good: content.goods[chain.good]?.id ?? "", parts: Object.fromEntries(chain.parts.map(({ role, buildings }) => [role, buildings.length])) }, ...done, row: [...row], offer, walks: rounds?.walks.length ?? 0, passed: rounds?.passed ?? 0, missed: rounds?.missed ?? 0,
    }),
  };
}
