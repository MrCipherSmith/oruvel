// The page's box from what a browser reports: the cases seen on a device and the ones a
// browser may produce (no visual viewport, a zoomed page, a report of nothing).
import { describe, expect, it } from "vitest";

import { WINDOW_TUNABLES } from "./tunables";
import { factsLine, fitViewBox, sameBox, windowClassOf, type ViewBox, type ViewportReport, type VisualReport } from "./viewBox";

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

function report(more: Partial<ViewportReport> = {}): ViewportReport {
  return { innerWidth: 1280, innerHeight: 800, layoutWidth: 1280, layoutHeight: 800, visual: null, safe: NONE, pixelRatio: 1, ...more };
}

const visual = (width: number, height: number, more: Partial<VisualReport> = {}): VisualReport => ({ width, height, offsetLeft: 0, offsetTop: 0, scale: 1, ...more });

describe("the page's box", () => {
  it("is the window where the browser has no visual viewport", () => {
    expect(fitViewBox(report(), null)).toEqual({ left: 0, top: 0, width: 1280, height: 800, safe: NONE });
  });

  it("is the whole window on a desktop, where the visible part is the window", () => {
    const box = fitViewBox(report({ innerWidth: 1024, innerHeight: 640, layoutWidth: 1024, layoutHeight: 640, visual: visual(1024, 640) }), null);
    expect(box).toEqual({ left: 0, top: 0, width: 1024, height: 640, safe: NONE });
    expect(windowClassOf(box)).toBe("full");
  });

  it("is the visible strip when the page is laid out higher than the browser shows (the phone held sideways)", () => {
    const measured = report({ innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378, visual: visual(826, 256), pixelRatio: 3 });
    const box = fitViewBox(measured, null);
    expect(box).toMatchObject({ left: 0, top: 0, width: 826, height: 256 });
    expect(windowClassOf(box)).toBe("low");
  });

  it("moves with the visible part when that is not at the top of the page", () => {
    const box = fitViewBox(report({ innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378, visual: visual(826, 256, { offsetTop: 61, offsetLeft: 4 }) }), null);
    expect(box).toMatchObject({ left: 4, top: 61, width: 826, height: 256 });
    // A browser that reports the part above the page (a bounce) does not pull the box out of it.
    expect(fitViewBox(report({ visual: visual(1280, 800, { offsetTop: -30, offsetLeft: -2 }) }), null)).toMatchObject({ left: 0, top: 0 });
  });

  it("keeps the box it had while the player has zoomed the page", () => {
    const before = fitViewBox(report({ visual: visual(1280, 800) }), null);
    const zoomed = fitViewBox(report({ visual: visual(640, 400, { offsetLeft: 200, offsetTop: 100, scale: 2 }) }), before);
    expect(zoomed).toEqual(before);
    // A scale within the tolerance is no zoom.
    const near = 1 + WINDOW_TUNABLES.zoomTolerance / 2;
    expect(fitViewBox(report({ visual: visual(1270, 794, { scale: near }) }), before)).toMatchObject({ width: 1270, height: 794 });
    // Zoomed from the first moment (a page opened zoomed): the laid-out page.
    expect(fitViewBox(report({ innerWidth: 640, innerHeight: 400, visual: visual(640, 400, { scale: 2 }) }), null)).toMatchObject({ left: 0, top: 0, width: 1280, height: 800 });
  });

  it("does not believe a visible part of nothing, or one that is not a number", () => {
    const before = fitViewBox(report({ visual: visual(826, 256) }), null);
    expect(fitViewBox(report({ visual: visual(0, 0) }), before)).toEqual(before);
    expect(fitViewBox(report({ visual: visual(826, WINDOW_TUNABLES.minBoxPx - 1) }), before)).toEqual(before);
    expect(fitViewBox(report({ visual: visual(Number.NaN, 256) }), before)).toEqual(before);
    expect(fitViewBox(report({ visual: visual(826, 256, { scale: Number.NaN }) }), before)).toEqual(before);
    expect(fitViewBox(report({ visual: visual(826, WINDOW_TUNABLES.minBoxPx) }), before)).toMatchObject({ height: WINDOW_TUNABLES.minBoxPx });
  });

  it("keeps the safe-area insets where the box reaches the edge of the page, and only what is still owed where it does not", () => {
    const safe = { top: 0, right: 59, bottom: 21, left: 59 };
    // The box is the whole page: every inset is kept in full.
    expect(fitViewBox(report({ innerWidth: 956, innerHeight: 440, layoutWidth: 956, layoutHeight: 440, visual: visual(956, 440), safe }), null).safe).toEqual(safe);
    // The box ends 122 px above the page's lower edge: the 21 px of the home bar lie below it already.
    expect(fitViewBox(report({ innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378, visual: visual(826, 256), safe }), null).safe).toEqual({ top: 0, right: 59, bottom: 0, left: 59 });
    // It ends 10 px above: 11 are still owed. The left edge is 20 px in: 39 are still owed.
    const part = fitViewBox(report({ innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378, visual: visual(806, 368, { offsetLeft: 20 }), safe }), null);
    expect(part.safe).toEqual({ top: 0, right: 59, bottom: 11, left: 39 });
    // An inset that is not a number counts as none.
    expect(fitViewBox(report({ safe: { ...safe, left: Number.NaN } }), null).safe.left).toBe(0);
  });
});

describe("the window class", () => {
  it("is low under the bound and full from it, by height alone", () => {
    const bound = WINDOW_TUNABLES.lowWindowHeightPx;
    expect(bound).toBe(500);
    expect(windowClassOf({ height: bound - 1 })).toBe("low");
    expect(windowClassOf({ height: bound })).toBe("full");
    expect([256, 375, 440].map((height) => windowClassOf({ height }))).toEqual(["low", "low", "low"]);
    expect([640, 768, 800, 1194, 1440].map((height) => windowClassOf({ height }))).toEqual(["full", "full", "full", "full", "full"]);
  });
});

describe("comparing boxes", () => {
  it("tells a change of any side or inset", () => {
    const box: ViewBox = { left: 0, top: 0, width: 826, height: 256, safe: NONE };
    expect(sameBox(box, { ...box, safe: { ...NONE } })).toBe(true);
    expect(sameBox(box, { ...box, height: 257 })).toBe(false);
    expect(sameBox(box, { ...box, top: 1 })).toBe(false);
    expect(sameBox(box, { ...box, safe: { ...NONE, left: 59 } })).toBe(false);
    expect(sameBox(null, box)).toBe(false);
    expect(sameBox(null, null)).toBe(true);
  });
});

describe("the line of reported numbers", () => {
  it("names every figure a photograph of a device must show", () => {
    const measured = report({
      innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378, visual: visual(826, 256), pixelRatio: 3, safe: { top: 0, right: 59, bottom: 21, left: 59 },
    });
    expect(factsLine(measured, fitViewBox(measured, null))).toBe("win 826x378 doc 826x378 vv 826x256+0+0 x1 safe 0 59 21 59 dpr 3 box 826x256+0+0 low");
  });

  it("says so where there is no visual viewport, and rounds to a tenth", () => {
    const plain = report({ innerWidth: 1279.96, pixelRatio: 1.25 });
    expect(factsLine(plain, fitViewBox(plain, null))).toBe("win 1280x800 doc 1280x800 vv none safe 0 0 0 0 dpr 1.3 box 1280x800+0+0 full");
  });
});
