// A new version of the game that waits (INF-M4): the shell says so and saves before it
// reloads; the interface shows one card among its other notices, which the player may put away
// until the page is opened again.

import { batch, computed, signal } from "@preact/signals";

/** "ready" waits for the player, "saving" is on its way, "failed": the town was not saved, so nothing was reloaded. */
export type NewVersionState = "ready" | "saving" | "failed";

export interface NewVersionBridge {
  /** Registers the receiver and sends it the state at once; null when no version waits. Returns "stop". */
  subscribe(listener: (state: NewVersionState | null) => void): () => void;
  /** Saves the town, then reloads into the new version. */
  apply(): void;
}

const waiting = signal<NewVersionState | null>(null);
const putAway = signal(false);
/** What the card says, or null for no card. */
export const newVersion = computed<NewVersionState | null>(() => (putAway.value ? null : waiting.value));

let port: NewVersionBridge | null = null;
let stop: (() => void) | null = null;

export function connectNewVersion(next: NewVersionBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  batch(() => {
    waiting.value = null;
    putAway.value = false;
  });
  if (next === null) return;
  stop = next.subscribe((state) => {
    waiting.value = state;
  });
}

export const applyNewVersion = (): void => port?.apply();
export const putNewVersionAway = (): void => {
  putAway.value = true;
};
