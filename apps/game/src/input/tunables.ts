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
  /** Pixels a finger may move between going down and lifting and still count as a tap. */
  readonly tapSlopPx: number;
  /** The ratio by which the distance between two fingers changes for one zoom step. */
  readonly pinchStepRatio: number;
  /**
   * How much of that ratio, counted in zoom steps, the fingers must pass before the step is
   * taken (and before two fingers count as a pinch at all): 0.5 would be "the nearest step".
   */
  readonly pinchStepShare: number;
  /** Degrees the line between two fingers turns for a quarter turn of the view (and before two fingers count as a twist). */
  readonly twistStepDeg: number;
  /** Two fingers closer together than this many pixels give no angle that is read. */
  readonly twistMinSpanPx: number;
  /**
   * Which way the view's quarter turn goes when the fingers turn clockwise on the screen:
   * the turn that carries the ground the way the fingers went.
   */
  readonly twistTurn: 1 | -1;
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
  // A fingertip covers about 40 px of the screen and rolls as it lifts: the touch plan's
  // figure (section 7.1, "about 10 px"), two and a half times the mouse's slop.
  tapSlopPx: 10,
  // The view's own zoom steps are 1.5 apart (16, 24, 36, 54, 81, 120 px for a tile): with the
  // same ratio the picture grows about as much as the fingers spread.
  pinchStepRatio: 1.5,
  // A little past halfway to the next step (fingers 1.28 times as far apart): the step
  // comes while the hand is still moving, and the tenth beyond the half on either side
  // keeps a hand that rests at the bound from zooming in and out.
  pinchStepShare: 0.6,
  // A pinch made with thumb and finger swings its line by 10 to 15 degrees without meaning
  // to; a turn of the wrist is 30 degrees and more. 25 lies between: a pinch does not turn
  // the view, and a deliberate twist needs no second try. Not tried on a device yet.
  twistStepDeg: 25,
  // About the width of one fingertip: closer than that the two points are nearly one, and
  // the angle between them jumps with every pixel.
  twistMinSpanPx: 48,
  // Measured in a browser (the touch layout check repeats it): with 1 a tile that stands to
  // the lower right of the view's middle stands to its lower left after the turn, which is
  // the way the ground under fingers turning clockwise would go. With -1 it went up.
  twistTurn: 1,
};

/** The "Scroll gesture" setting (FR-UI-16): what a wheel or a two-finger scroll does over the map. */
export type ScrollGesture = "zoom" | "pan";

export interface InputSettings {
  readonly scrollGesture: ScrollGesture;
}

/** Until the rehearsal the built-in default is "zoom" (PRD 9.3). */
export const DEFAULT_INPUT_SETTINGS: InputSettings = { scrollGesture: "zoom" };
