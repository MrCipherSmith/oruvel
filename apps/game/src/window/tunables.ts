// Numbers of the page's box (the part of the screen the browser really shows) that are
// nobody's rule. Each with the reason for its starting value; all provisional until the game
// has been looked at on the two devices of the touch track.

export interface WindowTunables {
  /**
   * A window lower than this many CSS pixels is a "low" window: the interface takes its
   * compact arrangement (one-line status, the guide folded, the letter with a fixed foot).
   */
  readonly lowWindowHeightPx: number;
  /**
   * How far the page's own zoom may be from 1 and still count as "not zoomed". While the
   * player has zoomed the page with two fingers, the box keeps the size it had before: the
   * zoom is theirs, to read small text, and a layout that shrank with it would undo it.
   */
  readonly zoomTolerance: number;
  /**
   * The smallest box that is believed, in CSS pixels a side. Some browsers report a visible
   * area of nothing while a tab is in the background or a turn of the device is under way.
   */
  readonly minBoxPx: number;
}

export const WINDOW_TUNABLES: WindowTunables = {
  // The same bound as the handheld window class of the touch plan (shorter side under 500).
  // A phone held sideways showed 256 px of height in a browser tab and has 440 at full
  // height (first pictures from a device, 2026-12-24): both must get the same arrangement.
  // The smallest window supported with a mouse is 1024 x 640, so nothing changes there; a
  // tablet's shorter side is 700 or more.
  lowWindowHeightPx: 500,
  // Browsers report the scale as a float that is rarely exactly 1 after a zoom was undone;
  // one hundredth is far below the smallest zoom a hand can make on purpose.
  zoomTolerance: 0.01,
  // A fifth of the lowest window measured (256): less than that shows no control whole.
  minBoxPx: 50,
};
