// The page's box: the rectangle of the page that the browser really shows, in which the map
// and the interface are laid out. Pure: numbers in, numbers out; `pageBox.ts` reads the
// browser and applies the answer.
//
// Why not simply the window: a phone's browser may state one height and show less of it (a
// tab measured on a phone held sideways was laid out about 378 px high and showed 256; touch
// plan, section 13). The visible part is what `window.visualViewport` describes, so the box
// follows it: its size, and its offset inside the stated window when the visible part is
// moved (an on-screen keyboard, a browser bar). The page's own zoom is left alone.

import { WINDOW_TUNABLES, type WindowTunables } from "./tunables";

/** Distances from the four edges, in CSS pixels. */
export interface Edges {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** `window.visualViewport`, as far as it is used. */
export interface VisualReport {
  readonly width: number;
  readonly height: number;
  readonly offsetLeft: number;
  readonly offsetTop: number;
  readonly scale: number;
}

/** What the browser says about the window at one moment. */
export interface ViewportReport {
  /** `window.innerWidth` and `innerHeight`. */
  readonly innerWidth: number;
  readonly innerHeight: number;
  /** The size the page is laid out in: the root element's client size. */
  readonly layoutWidth: number;
  readonly layoutHeight: number;
  /** Null where the browser has no visual viewport. */
  readonly visual: VisualReport | null;
  /** The safe-area insets as the style sheet resolves them, measured from the edges of the laid-out page. */
  readonly safe: Edges;
  readonly pixelRatio: number;
  /**
   * `screen.width` and `screen.height` as the browser states them, or null where it states
   * none. Some browsers keep the two as they are for the device held upright, whichever way
   * it is held.
   */
  readonly screen?: { readonly width: number; readonly height: number } | null;
}

/** The box, and how far a control must keep from each of its edges (cut-outs, the home bar). */
export interface ViewBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly safe: Edges;
}

/**
 * "tall": narrower than `tallWindowWidthPx`, the upright arrangement of a phone. "low": not
 * narrow, and lower than `lowWindowHeightPx`: the compact arrangement of a phone held
 * sideways. "full": everything else. The size alone decides, never the device or the pointer.
 */
export type WindowClass = "tall" | "low" | "full";

const sane = (value: number): boolean => Number.isFinite(value);

/**
 * The insets the page really lies under: what the browser reports, less the side insets of a
 * page that the browser has already moved clear of them.
 *
 * Why: a browser may lay the page out beside the camera's cut-out, in a narrower window, and
 * still report the cut-out's inset. Padding by it then keeps the distance twice. Recorded
 * from a phone held sideways in a browser tab (2026-12-24): a screen of 956 x 440, a window
 * of 826 x 378 that began 62 px from the screen's left edge, with the browser's own column
 * of 68 px at the right, and the insets top 0, right 0, bottom 20, left 62. The left 62 was
 * already kept by the browser; the bottom 20 was real (the window reached the screen's lower
 * edge, the browser's bar of 62 px was above it).
 *
 * The rule, from sizes alone because a page is not told where on the screen it lies: with
 * `m` the larger of the left and the right inset, a window wider than the screen less `2m`
 * must lie under one of the two strips of `m` at the screen's sides, so both insets stay. A
 * window that fits between the two strips is taken to lie between them, and both are dropped:
 * it could lie under one of them only beside a column of the browser at least `2m` wide.
 *
 * What the rule does not touch, and where it can be wrong:
 * - Top and bottom stay as reported, always. A browser's own bar is often higher than twice
 *   an inset (62 px over an inset of 20 in the recorded case), so the height says nothing:
 *   the same test would have dropped the real inset of that very report.
 * - A cut-out at one side only, a page under it, and a column of the browser at the other
 *   side twice as wide as the inset: the inset would be dropped wrongly. None is known.
 * - No screen size, or one that makes no sense: the report stands.
 * - A window in part of a screen (two apps side by side on a tablet, a desktop window) has
 *   no side insets, so there is nothing to drop. The page's own zoom does not enter: the
 *   width is the larger of the window's and the laid-out page's, and a zoom makes neither
 *   larger than the page at rest.
 * - The screen's two sizes are matched to the window by size, not by name: a window wider
 *   than the screen's shorter side lies along the longer one; any other is measured against
 *   the shorter side, which drops less.
 */
export function insetsUnderPage(report: ViewportReport, tunables: WindowTunables = WINDOW_TUNABLES): Edges {
  const clean = (inset: number): number => (sane(inset) && inset > 0 ? inset : 0);
  const stated: Edges = { top: clean(report.safe.top), right: clean(report.safe.right), bottom: clean(report.safe.bottom), left: clean(report.safe.left) };
  const strip = Math.max(stated.left, stated.right);
  const screen = report.screen ?? null;
  if (strip === 0 || screen === null || !sane(screen.width) || !sane(screen.height)) return stated;
  const [short, long] = screen.width <= screen.height ? [screen.width, screen.height] : [screen.height, screen.width];
  const widths = [report.innerWidth, report.layoutWidth].filter(sane);
  if (short <= 0 || widths.length === 0) return stated;
  const width = Math.max(...widths);
  const across = width > short + tunables.insetSlackPx ? long : short;
  // A window wider than the screen it is said to be on: nothing to go by.
  if (width > across + tunables.insetSlackPx) return stated;
  return width + 2 * strip <= across + tunables.insetSlackPx ? { ...stated, left: 0, right: 0 } : stated;
}

/**
 * The box for a report. `previous` is the box in use, or null at the start: it is kept while
 * the page is zoomed, and while the browser reports a visible area too small to be believed.
 */
export function fitViewBox(report: ViewportReport, previous: ViewBox | null, tunables: WindowTunables = WINDOW_TUNABLES): ViewBox {
  const stated = { left: 0, top: 0, width: report.innerWidth, height: report.innerHeight };
  const { visual } = report;
  let rect = stated;
  if (visual !== null) {
    const zoomed = !sane(visual.scale) || Math.abs(visual.scale - 1) > tunables.zoomTolerance;
    const believable = [visual.width, visual.height, visual.offsetLeft, visual.offsetTop].every(sane) && visual.width >= tunables.minBoxPx && visual.height >= tunables.minBoxPx;
    if (zoomed || !believable) {
      // Zoomed by the player, or nothing to go by: what was there stays; at the start, the laid-out page.
      rect = previous ?? { left: 0, top: 0, width: report.layoutWidth, height: report.layoutHeight };
    } else {
      rect = { left: Math.max(0, visual.offsetLeft), top: Math.max(0, visual.offsetTop), width: visual.width, height: visual.height };
    }
  }
  // An inset is measured from an edge of the laid-out page. Where the box ends before that
  // edge, the distance between the two is already kept, and only the rest is still owed.
  const owed = (inset: number, gap: number): number => Math.max(0, (sane(inset) ? inset : 0) - Math.max(0, gap));
  // Only the insets the page really lies under (`insetsUnderPage`).
  const under = insetsUnderPage(report, tunables);
  const safe: Edges = {
    top: owed(under.top, rect.top),
    left: owed(under.left, rect.left),
    right: owed(under.right, report.layoutWidth - (rect.left + rect.width)),
    bottom: owed(under.bottom, report.layoutHeight - (rect.top + rect.height)),
  };
  return { ...rect, safe };
}

export function sameBox(a: ViewBox | null, b: ViewBox | null): boolean {
  if (a === null || b === null) return a === b;
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height
    && a.safe.top === b.safe.top && a.safe.right === b.safe.right && a.safe.bottom === b.safe.bottom && a.safe.left === b.safe.left;
}

/** The width is asked first: a window that is both narrow and low (a small phone upright in a tab with its keyboard out) is "tall". */
export function windowClassOf(box: Pick<ViewBox, "width" | "height">, tunables: WindowTunables = WINDOW_TUNABLES): WindowClass {
  if (box.width < tunables.tallWindowWidthPx) return "tall";
  return box.height < tunables.lowWindowHeightPx ? "low" : "full";
}

/** A tablet held upright, by the size alone: a full window, higher than wide, no wider than such a tablet. */
export function heldUpright(box: ViewBox, tunables: WindowTunables = WINDOW_TUNABLES): boolean {
  return windowClassOf(box, tunables) === "full" && box.height > box.width && box.width <= tunables.uprightTabletWidthPx;
}

const round = (value: number): string => (sane(value) ? String(Math.round(value * 10) / 10) : "?");

/**
 * One line of what the browser reports, for a photograph of the device (`?debug=1`). Not a
 * text of the game: figures and the browser's own property names, the same in every language.
 *
 *   win 826x378 doc 826x378 vv 826x378+0+0 x1 safe 0 0 20 62 dpr 3 scr 956x440 box 826x378+0+0 pad 0 0 20 0 low
 *
 * `win` is the inner size, `doc` the laid-out page, `vv` the visual viewport with its offset
 * and scale, `safe` the insets top, right, bottom, left as the browser reports them, `scr`
 * the screen as the browser states it (not turned to the window), `box` what the page uses
 * and `pad` the insets it keeps inside that box, in the same order as `safe`.
 */
export function factsLine(report: ViewportReport, box: ViewBox, tunables: WindowTunables = WINDOW_TUNABLES): string {
  const size = (width: number, height: number): string => `${round(width)}x${round(height)}`;
  const { visual, safe } = report;
  return [
    `win ${size(report.innerWidth, report.innerHeight)}`,
    `doc ${size(report.layoutWidth, report.layoutHeight)}`,
    visual === null ? "vv none" : `vv ${size(visual.width, visual.height)}+${round(visual.offsetLeft)}+${round(visual.offsetTop)} x${round(visual.scale)}`,
    `safe ${[safe.top, safe.right, safe.bottom, safe.left].map(round).join(" ")}`,
    `dpr ${round(report.pixelRatio)}`,
    report.screen == null ? "scr none" : `scr ${size(report.screen.width, report.screen.height)}`,
    `box ${size(box.width, box.height)}+${round(box.left)}+${round(box.top)}`,
    `pad ${[box.safe.top, box.safe.right, box.safe.bottom, box.safe.left].map(round).join(" ")}`,
    windowClassOf(box, tunables),
  ].join(" ");
}
