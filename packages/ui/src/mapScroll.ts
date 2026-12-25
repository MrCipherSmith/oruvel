// The one setting of the map's input on screen (D_hands_free_and_folding_notices): what
// scrolling over the map does. The game guesses the device from what a scroll carries; this
// row of the settings (the page of the interface) is where a player whose device is guessed wrong says it outright.
//
// A port of its own beside `UiBridge`, built as the voice's is (voice.ts): the shell pushes
// the setting when it changed, the interface calls back with what the player asked for.

import { signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

/** By the device, always a zoom, always a move of the map. */
export type MapScrollChoice = "auto" | "zoom" | "pan";

/** The shell's side of the setting. */
export interface MapScrollBridge {
  /** Registers the receiver of the setting and sends it the current one at once. Returns "stop". */
  subscribe(listener: (choice: MapScrollChoice) => void): () => void;
  set(choice: MapScrollChoice): void;
}

export const MAP_SCROLLS: readonly MapScrollChoice[] = ["auto", "zoom", "pan"];

/** What each setting is called. */
export const MAP_SCROLL_KEYS: Readonly<Record<MapScrollChoice, TextKey>> = {
  auto: "ui.menu.scroll.auto",
  zoom: "ui.menu.scroll.zoom",
  pan: "ui.menu.scroll.pan",
};

/** Null without a shell: the settings then have no such row. */
export const mapScroll = signal<MapScrollChoice | null>(null);

let port: MapScrollBridge | null = null;
let stop: (() => void) | null = null;

/** Joins the interface to the shell's setting, or with null takes the row away. */
export function connectMapScroll(next: MapScrollBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  if (next === null) {
    mapScroll.value = null;
    return;
  }
  stop = next.subscribe((choice) => {
    mapScroll.value = choice;
  });
}

export function setMapScroll(choice: MapScrollChoice): void {
  port?.set(choice);
}
