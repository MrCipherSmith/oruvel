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
}

/** The box, and how far a control must keep from each of its edges (cut-outs, the home bar). */
export interface ViewBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly safe: Edges;
}

/** "low": lower than `lowWindowHeightPx`, the compact arrangement. The size alone decides, never the device or the pointer. */
export type WindowClass = "low" | "full";

const sane = (value: number): boolean => Number.isFinite(value);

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
  const safe: Edges = {
    top: owed(report.safe.top, rect.top),
    left: owed(report.safe.left, rect.left),
    right: owed(report.safe.right, report.layoutWidth - (rect.left + rect.width)),
    bottom: owed(report.safe.bottom, report.layoutHeight - (rect.top + rect.height)),
  };
  return { ...rect, safe };
}

export function sameBox(a: ViewBox | null, b: ViewBox | null): boolean {
  if (a === null || b === null) return a === b;
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height
    && a.safe.top === b.safe.top && a.safe.right === b.safe.right && a.safe.bottom === b.safe.bottom && a.safe.left === b.safe.left;
}

export function windowClassOf(box: Pick<ViewBox, "height">, tunables: WindowTunables = WINDOW_TUNABLES): WindowClass {
  return box.height < tunables.lowWindowHeightPx ? "low" : "full";
}

const round = (value: number): string => (sane(value) ? String(Math.round(value * 10) / 10) : "?");

/**
 * One line of what the browser reports, for a photograph of the device (`?debug=1`). Not a
 * text of the game: figures and the browser's own property names, the same in every language.
 *
 *   win 826x378 doc 826x378 vv 826x256+0+0 x1 safe 0 59 21 59 dpr 3 box 826x256+0+0 low
 *
 * `win` is the inner size, `doc` the laid-out page, `vv` the visual viewport with its offset
 * and scale, `safe` the insets top, right, bottom, left, `box` what the page uses.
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
    `box ${size(box.width, box.height)}+${round(box.left)}+${round(box.top)} ${windowClassOf(box, tunables)}`,
  ].join(" ");
}
