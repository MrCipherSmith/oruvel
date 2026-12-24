// Shell values of the input layer (PRD 9.3, "Scroll gesture"). They are settings of the
// shell, not simulation data, and never reach the core. All are provisional until the
// installation rehearsal (EX-11), which fixes the scroll default on the player's device.

export interface InputTunables {
  /** `ui.zoomStepDelta`: accumulated wheel distance, in CSS pixels, that makes one zoom step. */
  readonly zoomStepDelta: number;
  /** `ui.zoomSettleMs`: quiet time after which a scroll gesture counts as over. */
  readonly zoomSettleMs: number;
  /** Factor on pinch deltas before they are accumulated. */
  readonly pinchGain: number;
  /** Pixels for one line and one page of a wheel that reports lines or pages. */
  readonly wheelLinePx: number;
  readonly wheelPagePx: number;
  /** Pixels a pressed pointer may move and still count as a click. */
  readonly clickSlopPx: number;
}

export const INPUT_TUNABLES: InputTunables = {
  // Half of what one notch of a common mouse wheel reports (about 100): one notch is always
  // one step, and a deliberate two-finger swipe of half a finger's width is one as well,
  // while the few pixels of a resting finger never add up to a step.
  zoomStepDelta: 48,
  // Inertia sends an event every frame (about 16 ms) until it has died away, so a silence
  // of 180 ms means the flick is over; two deliberate wheel notches are further apart.
  zoomSettleMs: 180,
  // A pinch reports about a quarter of the distance of a scroll of the same hand movement.
  pinchGain: 4,
  // The browsers' own conversion for line mode, and half a small window for page mode.
  wheelLinePx: 16,
  wheelPagePx: 400,
  // A hand on a trackpad moves a few pixels while clicking; more than that is a drag.
  clickSlopPx: 4,
};

/** The "Scroll gesture" setting (FR-UI-16): what a wheel or a two-finger scroll does over the map. */
export type ScrollGesture = "zoom" | "pan";

export interface InputSettings {
  readonly scrollGesture: ScrollGesture;
}

/** Until the rehearsal the built-in default is "zoom" (PRD 9.3). */
export const DEFAULT_INPUT_SETTINGS: InputSettings = { scrollGesture: "zoom" };
