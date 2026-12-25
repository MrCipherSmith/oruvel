// The overview of the valley (PRD 9.1, "Valley glance"; D_desktop_controls): a small map of the
// whole valley in the lower left, with the frame of the view on it, and under it the map's
// layers. A port of its own beside `UiBridge`, built as the voice's is (voice.ts).
//
// The interface owns the plate, its buttons and the canvas element; the shell draws on the
// canvas and says where the frame of the view lies. A press or a drag on the canvas is told
// to the shell as a point in shares of the canvas, so that the interface knows no tile.

import { signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

import type { TextParams } from "./text/format";

/** A box in shares of the canvas, 0 to 1; it may reach beyond the canvas. */
export interface OverviewFrame {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** One step of a layer in its legend: a swatch and a word. */
export interface LayerStep {
  readonly labelKey: TextKey;
  readonly labelParams?: TextParams;
  /** "#rrggbb", from the palette. */
  readonly colour: string;
  /** Ground is washed as a whole; a building carries a plate whose size, a share of its footprint, grows with the trouble. */
  readonly on: "ground" | "building";
  readonly share: number;
  /** Dark bars across the plate of a building: none, one for "take care", two for "trouble". The second sign beside the size, for eyes that do not tell the hues. */
  readonly bars?: 0 | 1 | 2;
}

export interface LayerSample {
  readonly id: string;
  readonly nameKey: TextKey;
  /** One sentence: what the layer shows. */
  readonly aboutKey: TextKey;
  readonly steps: readonly LayerStep[];
}

export interface LayerName { readonly id: string; readonly nameKey: TextKey }

/** The way of a good through the town, on the map (D_stores_and_overview): its parts with their plates and how many buildings each has. */
export interface ChainSample {
  /** The good's id: its name, picture and numbers are those of the stores' page. */
  readonly good: string;
  readonly parts: readonly { readonly role: string; readonly step: LayerStep; readonly count: number }[];
}

export interface OverviewSample {
  readonly open: boolean;
  /** The three layers at hand: those chosen last, each in its place until another takes it. */
  readonly layers: readonly (LayerName & { readonly cap: string | null })[];
  /** All layers of this town, by the question they answer. */
  readonly groups: readonly { readonly id: string; readonly nameKey: TextKey; readonly layers: readonly LayerName[] }[];
  readonly layer: LayerSample | null;
  /** The way of a good that is shown in the place of a layer, or null. */
  readonly chain?: ChainSample | null;
  /** The layer that fits what is in hand or selected. It is offered, never shown by itself. */
  readonly offer: LayerName | null;
  /** The caps of "fold" and "next layer". */
  readonly caps: { readonly fold: string | null; readonly next: string | null };
}

export interface OverviewBridge {
  subscribe(listener: (now: OverviewSample) => void): () => void;
  /** Told where the frame of the view lies, whenever it moved: apart from the sample, because it changes with every frame of a pan. */
  watchFrame(listener: (frame: OverviewFrame) => void): () => void;
  /** The canvas to draw on, or null when there is none now. */
  attach(canvas: HTMLCanvasElement | null): void;
  setOpen(open: boolean): void;
  /** Shows a layer, or none when it is the one shown. */
  toggleLayer(id: string): void;
  clearLayer(): void;
  /** Shows the way of a good (by id) on the map and moves the view to it, or takes it away. */
  showChain?(good: string | null): void;
  /** Moves the view to the next building with this part in the way that is shown. */
  nextInChain?(role: string): void;
  /** Moves the view's middle to a point of the canvas, in shares of it. */
  moveTo(x: number, y: number): void;
}

export const overview = signal<OverviewSample | null>(null);
export const overviewFrame = signal<OverviewFrame | null>(null);
/** The list of all layers stands open in the plate, in the place of the map and the legend. */
export const layerListOpen = signal(false);

let port: OverviewBridge | null = null;
let stops: (() => void)[] = [];

export const overviewPort = (): OverviewBridge | null => port;

/** Joins the interface to the shell's overview, or with null takes it away. */
export function connectOverview(next: OverviewBridge | null): void {
  for (const stop of stops) stop();
  stops = [];
  port = next;
  if (next === null) {
    overview.value = null;
    overviewFrame.value = null;
    layerListOpen.value = false;
    return;
  }
  stops = [
    next.subscribe((now) => {
      overview.value = now;
      if (!now.open) layerListOpen.value = false;
    }),
    next.watchFrame((frame) => {
      overviewFrame.value = frame;
    }),
  ];
}

/** Escape and the right click, when nothing else is open: the list of layers closes, then the layer goes. False when there was neither. */
export function closeOverviewLayer(): boolean {
  if (layerListOpen.value) {
    layerListOpen.value = false;
    return true;
  }
  if (port !== null && (overview.value?.chain ?? null) !== null) {
    port.showChain?.(null);
    return true;
  }
  if (port === null || (overview.value?.layer ?? null) === null) return false;
  port.clearLayer();
  return true;
}
