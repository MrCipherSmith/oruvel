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
   * A window narrower than this many CSS pixels is a "tall" window, whatever its height: a
   * phone held upright. The interface takes its upright arrangement (the status as one strip
   * at the top, the dock in two rows at the bottom, panels as sheets from the lower edge).
   * The width is asked before the height.
   */
  readonly tallWindowWidthPx: number;
  /**
   * A full window higher than wide and at most this many CSS pixels wide has the shape of a
   * tablet held upright: pause and speed stand at the lower edge, by the thumb.
   */
  readonly uprightTabletWidthPx: number;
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
  /**
   * How many CSS pixels a window may exceed a bound of the screen and still count as within
   * it, where sizes are compared to tell whether the page lies under an inset
   * (`insetsUnderPage`).
   */
  readonly insetSlackPx: number;
}

export const WINDOW_TUNABLES: WindowTunables = {
  // The same bound as the handheld window class of the touch plan (shorter side under 500).
  // A phone held sideways showed 256 px of height in a browser tab and has 440 at full
  // height (first pictures from a device, 2026-12-24): both must get the same arrangement.
  // The smallest window supported with a mouse is 1024 x 640, so nothing changes there; a
  // tablet's shorter side is 700 or more.
  lowWindowHeightPx: 500,
  // The same number as above and for the same reason: the shorter side of a handheld window
  // is under 500. The phones the upright arrangement was drawn for are 402 and 440 px wide;
  // a phone held sideways is 667 px wide or more and stays "low"; a tablet held upright is
  // 744 px wide or more and keeps the wide arrangement until it gets one of its own.
  tallWindowWidthPx: 500,
  // Tablets held upright are 744 to 1032 px wide; a computer's display turned upright is 1080
  // or more, and there the mouse keeps the arrangement it has.
  uprightTabletWidthPx: 1040,
  // Browsers report the scale as a float that is rarely exactly 1 after a zoom was undone;
  // one hundredth is far below the smallest zoom a hand can make on purpose.
  zoomTolerance: 0.01,
  // A fifth of the lowest window measured (256): less than that shows no control whole.
  minBoxPx: 50,
  // Browsers report sizes in fractions of a pixel, and a page set exactly between two strips
  // must not fail the comparison by a rounding: one pixel is below any inset there is (the
  // smallest recorded is 20).
  insetSlackPx: 1,
};
