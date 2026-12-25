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
  /** The unit of the legacy notch count of a wheel event (`wheelDeltaY`): one notch of a wheel. */
  readonly wheelNotchUnit: number;
  /** How many legacy units a browser states for one pixel that two fingers scrolled on a surface. */
  readonly surfaceNotchPerPx: number;
  /**
   * Pixels of the first event of a scroll from which it is read as a wheel's notch, when
   * the event carries nothing else to tell by.
   */
  readonly wheelNotchMinPx: number;
  /** Quiet time after which the next wheel event is read anew: a scroll of one hand on one device is over. */
  readonly wheelGestureGapMs: number;
  /** Pixels a pointer may move with the space bar held before the release of the bar no longer pauses. */
  readonly spaceDragSlopPx: number;
  /** Pixels from an edge of the window within which a resting mouse pointer moves the view that way. */
  readonly edgeBandPx: number;
  /** How long the pointer rests there before the view starts to move. */
  readonly edgeDwellMs: number;
  /** How much faster the pan keys move the view while Shift is held. */
  readonly fastPanFactor: number;
  /** The pace of the pan keys and of the edge, by the player's setting, times the view's own speed (700 pixels a second). */
  readonly panPace: Readonly<Record<PanPace, number>>;
  /** Milliseconds for which a place that a notice has just left takes no press for the map (`vacated.ts`). */
  readonly noticeGraceMs: number;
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
  // The legacy field counts 120 for one notch of a wheel in every browser that has it: that
  // is what the field was made for, and why a whole multiple of it says "a wheel".
  wheelNotchUnit: 120,
  // For a surface the same field is the pixels times three in the browsers that fill it from
  // pixels (40 pixels are counted as one notch). A multiple of 120 that is exactly three
  // times the pixels can be either device, and is told by what came just before it.
  surfaceNotchPerPx: 3,
  // One notch of a wheel is reported as 100 or 120 pixels where the browser reports pixels;
  // the first events of two fingers that start to move are a few pixels each. 50 lies well
  // between, for an event that brings no legacy count (see `wheelKind.ts`).
  wheelNotchMinPx: 50,
  // The same silence as the zoom's (`zoomSettleMs`): a scroll with its inertia sends an
  // event every frame, so 180 ms without one is the end of the hand's movement.
  wheelGestureGapMs: 180,
  // The mouse's click slop: a hand that only rests on the mouse while the bar is pressed to
  // pause does not turn the pause into a drag.
  spaceDragSlopPx: 4,
  // The panels stand 10 px from the edges of the window: a band of 8 lies outside all of them,
  // so a hand on its way to a button never rests in it.
  edgeBandPx: 8,
  // A pointer on its way out of the window (to a tab, to the address) crosses the band in one
  // or two frames; a pointer that waits there means it. A quarter of a second is past the
  // first and still answers at once.
  edgeDwellMs: 250,
  // At the default pace the keys cross a window of 1280 px in a second and a half; two and a
  // half times that is a window in 0.6 s: fast, and the ground can still be followed by eye.
  fastPanFactor: 2.5,
  // "usual" is a fifth above the speed the keys had before there was a choice (the owner asked
  // for faster movement); the other two are far enough from it to be told apart at once.
  panPace: { calm: 0.7, usual: 1.2, quick: 2 },
  // The time from seeing a thing to the press on it: about a third of a second for a hand that
  // rests on the mouse, twice that for one that has to travel. Longer would swallow presses
  // that were meant for the map.
  noticeGraceMs: 700,
};

/**
 * The "Scroll gesture" setting (FR-UI-16): what a scroll over the map does. "auto" reads
 * each scroll (`wheelKind.ts`): a wheel that turns in notches zooms, two fingers on a
 * surface move the view. "zoom" and "pan" are the player's own word when that reading is
 * wrong for their device: every scroll zooms, or every scroll moves the view. A pinch
 * zooms in all three.
 */
export type ScrollGesture = "auto" | "zoom" | "pan";

export const SCROLL_GESTURES: readonly ScrollGesture[] = ["auto", "zoom", "pan"];

/** The "Pace of the map" setting (D_desktop_controls): for the pan keys and the edge of the window. */
export type PanPace = "calm" | "usual" | "quick";

export const PAN_PACES: readonly PanPace[] = ["calm", "usual", "quick"];

export interface InputSettings {
  readonly scrollGesture: ScrollGesture;
  /** Whether a mouse pointer that rests at the edge of the window moves the view (PRD 9.3, FR-SET-01). */
  readonly edgeScroll: boolean;
  readonly panPace: PanPace;
}

/**
 * "auto" (D_hands_free_and_folding_notices): the device is read from each event, so a
 * laptop's trackpad moves the map and a mouse's wheel zooms without a rehearsal. This
 * replaces the built-in "zoom" of PRD 9.3, which left a trackpad with no way to move the map
 * but the keys.
 *
 * The edge of the window is on (D_desktop_controls), which replaces the "off by default" of
 * PRD 9.3: the owner asked for it by name, and the short rest before it starts, with the menu's
 * switch, answers the reason it was off.
 */
export const DEFAULT_INPUT_SETTINGS: InputSettings = { scrollGesture: "auto", edgeScroll: true, panPace: "usual" };
