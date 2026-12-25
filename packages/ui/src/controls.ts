// The controls on a computer (D_desktop_controls): whether the edge of the window moves the
// map, the pace of the map, and the list of the game's keys. They stand in the settings
// (settings.ts); what a scroll does has its own port (mapScroll.ts).
//
// Built as the other small settings are: the shell pushes the settings when they changed, the
// interface calls back with what the player asked for, and the caps of the keys come from the
// shell's one hotkey table.

import { signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

export type MapPaceChoice = "calm" | "usual" | "quick";

export interface ControlsSnapshot {
  /** A mouse pointer that rests at the edge of the window moves the map. */
  readonly edgeScroll: boolean;
  readonly pace: MapPaceChoice;
}

export interface KeyRow {
  readonly labelKey: TextKey;
  readonly caps: readonly string[];
  /** The caps are the two ends of a run of keys. */
  readonly range?: boolean;
}

/** The shell's side. */
export interface ControlsBridge {
  readonly keys: readonly KeyRow[];
  /** Registers the receiver of the settings and sends it the current ones at once. Returns "stop". */
  subscribe(listener: (now: ControlsSnapshot) => void): () => void;
  setEdgeScroll(on: boolean): void;
  setPace(pace: MapPaceChoice): void;
}

export const MAP_PACES: readonly MapPaceChoice[] = ["calm", "usual", "quick"];
export const MAP_PACE_KEYS: Readonly<Record<MapPaceChoice, TextKey>> = {
  calm: "ui.controls.pace.calm",
  usual: "ui.controls.pace.usual",
  quick: "ui.controls.pace.quick",
};

/** Null without a shell: the page then has neither the rows nor the keys. */
export const controls = signal<ControlsSnapshot | null>(null);
export const keyRows = signal<readonly KeyRow[]>([]);

let port: ControlsBridge | null = null;
let stop: (() => void) | null = null;

/** Joins the interface to the shell's settings, or with null takes the rows away. */
export function connectControls(next: ControlsBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  keyRows.value = next?.keys ?? [];
  if (next === null) {
    controls.value = null;
    return;
  }
  stop = next.subscribe((now) => {
    controls.value = now;
  });
}

export function setEdgeScroll(on: boolean): void {
  port?.setEdgeScroll(on);
}

export function setPace(pace: MapPaceChoice): void {
  port?.setPace(pace);
}
