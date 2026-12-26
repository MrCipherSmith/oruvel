// The Valley Map (D_valley_map; PRD 9.1, FR-TRAD-01, FR-MISS-11): the river as a ribbon with the towns this mission has to do with,
// and the finished towns on their cord. It lies over the whole game, as the Almanac does, and the clock stands meanwhile. What a
// partner buys and sells is the trade page's own sample; here is only where the towns stand and what they are to the player.
//
// Which town's words are open is interface state and lives here.

import { batch, computed, signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

import * as store from "./store";
import { councilPage, town } from "./town";

/** A point of the picture: along the river from its upper end to the sea, and across the valley; each 0 to 100. */
export type MapPoint = readonly [along: number, across: number];

export interface MapPlaceSample {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly at: MapPoint;
  /** The player's own town. */
  readonly here: boolean;
  /** It trades: its words are those of the partner with the same id in the trade page's sample. */
  readonly partner: boolean;
  /** It asks for something now: the request of the requests page is its. */
  readonly asks: boolean;
  /** A town the player has finished, as it stood on that day; null for any other. */
  readonly won: { readonly year: number; readonly residents: number | null; readonly kept?: number } | null;
}

export interface ValleyMapSample {
  /** The middle of the water, from the upper end to the sea. */
  readonly river: readonly MapPoint[];
  readonly places: readonly MapPlaceSample[];
}

/** The shell's side: the key that opens the map, and the clock that stands while it is open. */
export interface ValleyMapBridge {
  /** The cap of the key, for the words of the button, and its code; null without one. */
  readonly hotkey: string | null;
  readonly hotkeyCode: string | null;
  setOpen(open: boolean): void;
}

const asked = signal(false);
/** The town whose words are open, by the player's own press; null: the one that matters most. */
export const mapPlace = signal<string | null>(null);
export const mapHotkey = signal<string | null>(null);
export const mapHotkeyCode = signal<string | null>(null);

let port: ValleyMapBridge | null = null;

/** The map that is drawn, or null while it is closed. */
export const valleyMap = computed<ValleyMapSample | null>(() => (asked.value ? (town.value?.map ?? null) : null));
export const valleyMapOpen = (): boolean => valleyMap.value !== null;

/** The town whose words stand beside the map: the chosen one, else who asks for something, else the partner the trade page would open, else the player's own. */
export const mapPlaceShown = computed<MapPlaceSample | null>(() => {
  const places = valleyMap.value?.places ?? [];
  const next = town.value?.trade?.next ?? null;
  return places.find((place) => place.id === mapPlace.value) ?? places.find((place) => place.asks) ?? places.find((place) => place.id === next) ?? places.find((place) => place.here) ?? null;
});

/** Joins the interface to the shell's clock and key, or with null takes them away. */
export function connectValleyMap(next: ValleyMapBridge | null): void {
  port = next;
  batch(() => {
    mapHotkey.value = next?.hotkey ?? null;
    mapHotkeyCode.value = next?.hotkeyCode ?? null;
    mapPlace.value = null;
    asked.value = false;
  });
}

/** Opens the map, at a town where one is named; the town's sheet goes. Nothing in a mission without a map. */
export function openValleyMap(place: string | null = null): void {
  if (town.value?.map == null || asked.value) return;
  batch(() => {
    store.statusNote.value = null;
    store.openCategory.value = null;
    councilPage.value = null;
    mapPlace.value = place;
    asked.value = true;
  });
  port?.setOpen(true);
}

export function closeValleyMap(): void {
  if (!asked.value) return;
  asked.value = false;
  port?.setOpen(false);
}

export function toggleValleyMap(): void {
  if (asked.value) closeValleyMap();
  else openValleyMap();
}

/** Escape and the right click. False when the map was not open. */
export function closeValleyMapLayer(): boolean {
  const open = valleyMapOpen();
  closeValleyMap();
  return open;
}

/** The river's place across the valley at a point along it: smooth between the points of the data. */
export function riverAt(river: readonly MapPoint[], along: number): number {
  const next = river.findIndex((point) => point[0] >= along);
  const to = river[next === -1 ? river.length - 1 : next];
  const from = river[Math.max(0, (next === -1 ? river.length : next) - 1)];
  if (to === undefined || from === undefined) return 50;
  if (to === from || to[0] === from[0]) return to[1];
  const part = Math.min(1, Math.max(0, (along - from[0]) / (to[0] - from[0])));
  // A smooth step: the river has no corners at the points.
  return from[1] + (to[1] - from[1]) * part * part * (3 - 2 * part);
}

const STRETCH = 1.25;
/** The water between two places along the river, as points close enough to look like a curve. */
export function stretchOf(river: readonly MapPoint[], from: number, to: number): MapPoint[] {
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / STRETCH));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const along = from + ((to - from) * i) / steps;
    return [along, riverAt(river, along)] as const;
  });
}
