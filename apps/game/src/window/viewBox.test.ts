// The page's box from what a browser reports: the cases seen on a device and the ones a
// browser may produce (no visual viewport, a zoomed page, a report of nothing).
import { describe, expect, it } from "vitest";

import { WINDOW_TUNABLES } from "./tunables";
import { factsLine, fitViewBox, heldUpright, insetsUnderPage, sameBox, windowClassOf, type ViewBox, type ViewportReport, type VisualReport } from "./viewBox";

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

  it("has the shape of a tablet held upright only when it is one: not a phone, not a display turned upright", () => {
    const held = (width: number, height: number): boolean => heldUpright({ left: 0, top: 0, width, height, safe: NONE });
    expect([held(744, 1060), held(820, 1100), held(1032, 1290)]).toEqual([true, true, true]);
    expect([held(402, 780), held(1100, 820), held(1080, 1860)]).toEqual([false, false, false]);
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
  it("is low under the bound of height and full from it, in a window that is not narrow", () => {
    const bound = WINDOW_TUNABLES.lowWindowHeightPx;
    expect(bound).toBe(500);
    expect(windowClassOf({ width: 826, height: bound - 1 })).toBe("low");
    expect(windowClassOf({ width: 826, height: bound })).toBe("full");
    expect([256, 375, 440].map((height) => windowClassOf({ width: 826, height }))).toEqual(["low", "low", "low"]);
    expect([640, 768, 800, 1194, 1440].map((height) => windowClassOf({ width: 1024, height }))).toEqual(["full", "full", "full", "full", "full"]);
  });

  it("is tall under the bound of width, whatever the height: the width is asked first", () => {
    const bound = WINDOW_TUNABLES.tallWindowWidthPx;
    expect(bound).toBe(500);
    expect(windowClassOf({ width: bound - 1, height: 874 })).toBe("tall");
    expect(windowClassOf({ width: bound, height: 874 })).toBe("full");
    // The phones the upright arrangement was drawn for, a tab on one of them, and a small phone.
    expect([[402, 874], [440, 956], [402, 690], [375, 667]].map(([width = 0, height = 0]) => windowClassOf({ width, height }))).toEqual(["tall", "tall", "tall", "tall"]);
    // Narrow and low at once (the keyboard is out): still tall, not low.
    expect(windowClassOf({ width: 402, height: 380 })).toBe("tall");
  });

  it("leaves a phone held sideways low, and a tablet and a desktop full", () => {
    expect([[826, 256], [667, 375], [956, 440]].map(([width = 0, height = 0]) => windowClassOf({ width, height }))).toEqual(["low", "low", "low"]);
    expect([[744, 1133], [834, 1194], [1024, 640], [1920, 1080]].map(([width = 0, height = 0]) => windowClassOf({ width, height }))).toEqual(["full", "full", "full", "full"]);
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
    expect(factsLine(measured, fitViewBox(measured, null))).toBe("win 826x378 doc 826x378 vv 826x256+0+0 x1 safe 0 59 21 59 dpr 3 scr none box 826x256+0+0 pad 0 59 0 59 low");
  });

  it("says so where there is no visual viewport, and rounds to a tenth", () => {
    const plain = report({ innerWidth: 1279.96, pixelRatio: 1.25 });
    expect(factsLine(plain, fitViewBox(plain, null))).toBe("win 1280x800 doc 1280x800 vv none safe 0 0 0 0 dpr 1.3 scr none box 1280x800+0+0 pad 0 0 0 0 full");
  });

  it("names the tall window of a phone held upright", () => {
    const upright = report({ innerWidth: 402, innerHeight: 874, layoutWidth: 402, layoutHeight: 874, visual: visual(402, 690), pixelRatio: 3 });
    expect(factsLine(upright, fitViewBox(upright, null))).toBe("win 402x874 doc 402x874 vv 402x690+0+0 x1 safe 0 0 0 0 dpr 3 scr none box 402x690+0+0 pad 0 0 0 0 tall");
  });

  it("shows the screen as the browser states it, and the insets the page keeps beside those reported", () => {
    const line = factsLine(RECORDED_SIDEWAYS, fitViewBox(RECORDED_SIDEWAYS, null));
    expect(line).toBe("win 826x378 doc 826x378 vv 826x378+0+0 x1 safe 0 0 20 62 dpr 3 scr 956x440 box 826x378+0+0 pad 0 0 20 0 low");
    // What the phone showed before the screen was in the line is the line's start, figure for figure.
    expect(line.replace(/ scr \S+/, "").replace(/ pad( \S+){4}/, "")).toBe(RECORDED_SIDEWAYS_LINE);
  });
});

/**
 * The first line read from a device (2026-12-24): a phone of 956 x 440 points held sideways,
 * in a tab of a browser that keeps a bar of 62 points above the page and a column of 68
 * points at its right. The page began 62 points from the screen's left edge, beside the
 * camera's cut-out, and reached the screen's lower edge. The screen's size was measured on
 * the picture; the line did not show it yet.
 */
const RECORDED_SIDEWAYS_LINE = "win 826x378 doc 826x378 vv 826x378+0+0 x1 safe 0 0 20 62 dpr 3 box 826x378+0+0 low";
const RECORDED_SIDEWAYS: ViewportReport = {
  innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378,
  visual: { width: 826, height: 378, offsetLeft: 0, offsetTop: 0, scale: 1 },
  safe: { top: 0, right: 0, bottom: 20, left: 62 },
  pixelRatio: 3,
  screen: { width: 956, height: 440 },
};

describe("the insets the page really lies under", () => {
  const sides = (left: number, right: number, more: Partial<ViewportReport["safe"]> = {}) => ({ top: 0, bottom: 0, ...more, left, right });

  it("the recorded phone: the left inset was already kept by the browser and is dropped; the bottom one is real and stays", () => {
    expect(insetsUnderPage(RECORDED_SIDEWAYS)).toEqual({ top: 0, right: 0, bottom: 20, left: 0 });
    expect(fitViewBox(RECORDED_SIDEWAYS, null)).toEqual({ left: 0, top: 0, width: 826, height: 378, safe: { top: 0, right: 0, bottom: 20, left: 0 } });
  });

  it("the same phone where the browser states the screen as for the device held upright", () => {
    expect(insetsUnderPage({ ...RECORDED_SIDEWAYS, screen: { width: 440, height: 956 } })).toEqual({ top: 0, right: 0, bottom: 20, left: 0 });
  });

  it("a page over the whole screen lies under both strips: the insets stay", () => {
    const whole = report({ innerWidth: 956, innerHeight: 440, layoutWidth: 956, layoutHeight: 440, safe: sides(62, 62, { bottom: 20 }), screen: { width: 956, height: 440 } });
    expect(insetsUnderPage(whole)).toEqual({ top: 0, right: 62, bottom: 20, left: 62 });
    // In a browser's tab with its bar above: lower than the screen, as wide as the screen.
    const tab = report({ innerWidth: 956, innerHeight: 378, layoutWidth: 956, layoutHeight: 378, safe: sides(62, 62, { bottom: 20 }), screen: { width: 440, height: 956 } });
    expect(insetsUnderPage(tab)).toEqual({ top: 0, right: 62, bottom: 20, left: 62 });
  });

  it("a page beside a column of the browser that still reaches under the cut-out keeps its inset", () => {
    // The recorded browser, had it not moved the page: 888 px from the screen's left edge.
    const under = report({ innerWidth: 888, innerHeight: 378, layoutWidth: 888, layoutHeight: 378, safe: sides(62, 0, { bottom: 20 }), screen: { width: 956, height: 440 } });
    expect(insetsUnderPage(under)).toEqual({ top: 0, right: 0, bottom: 20, left: 62 });
    // One pixel wider than what fits between the two strips: it lies under one of them.
    expect(insetsUnderPage({ ...under, innerWidth: 834, layoutWidth: 834 }).left).toBe(62);
    // Exactly between them, also when the sizes come in fractions: clear of both.
    expect(insetsUnderPage({ ...under, innerWidth: 832.4, layoutWidth: 832.4, safe: sides(62, 62) })).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it("never drops the top or the bottom inset, whatever the heights say", () => {
    // The height of the recorded window leaves room for twice the bottom inset, and the inset is real.
    expect(insetsUnderPage(RECORDED_SIDEWAYS).bottom).toBe(20);
    const upright = report({ innerWidth: 440, innerHeight: 760, layoutWidth: 440, layoutHeight: 760, safe: { top: 62, right: 0, bottom: 34, left: 0 }, screen: { width: 440, height: 956 } });
    expect(insetsUnderPage(upright)).toEqual({ top: 62, right: 0, bottom: 34, left: 0 });
  });

  it("the page's own zoom changes nothing: the laid-out width counts while the window's shrinks", () => {
    const whole = report({ innerWidth: 956, innerHeight: 440, layoutWidth: 956, layoutHeight: 440, safe: sides(62, 62), screen: { width: 956, height: 440 } });
    const zoomed = { ...whole, innerWidth: 478, innerHeight: 220, visual: visual(478, 220, { scale: 2 }) };
    expect(insetsUnderPage(zoomed)).toEqual(insetsUnderPage(whole));
    const recordedZoomed = { ...RECORDED_SIDEWAYS, innerWidth: 413, innerHeight: 189, visual: visual(413, 189, { scale: 2 }) };
    expect(insetsUnderPage(recordedZoomed)).toEqual(insetsUnderPage(RECORDED_SIDEWAYS));
  });

  it("leaves a report with no side insets as it is: a desktop window, two apps side by side on a tablet", () => {
    const desktop = report({ innerWidth: 1024, innerHeight: 640, layoutWidth: 1024, layoutHeight: 640, screen: { width: 1920, height: 1080 } });
    expect(insetsUnderPage(desktop)).toEqual(NONE);
    const split = report({ innerWidth: 507, innerHeight: 1004, layoutWidth: 507, layoutHeight: 1004, safe: { top: 24, right: 0, bottom: 20, left: 0 }, screen: { width: 1024, height: 1366 } });
    expect(insetsUnderPage(split)).toEqual({ top: 24, right: 0, bottom: 20, left: 0 });
  });

  it("a window that could lie along either side of the screen is measured against the shorter one", () => {
    // 430 px wide with strips of 30: against 440 it lies under one, against 956 it would not.
    const narrow = report({ innerWidth: 430, innerHeight: 300, layoutWidth: 430, layoutHeight: 300, safe: sides(30, 30), screen: { width: 440, height: 956 } });
    expect(insetsUnderPage(narrow)).toEqual({ top: 0, right: 30, bottom: 0, left: 30 });
  });

  it("with no screen, a senseless one, or a window larger than its screen, the report stands", () => {
    const safe = sides(62, 0);
    for (const screen of [undefined, null, { width: Number.NaN, height: 440 }, { width: 0, height: 0 }, { width: 700, height: 300 }]) {
      const said = report({ innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378, safe, ...(screen === undefined ? {} : { screen }) });
      expect(insetsUnderPage(said)).toEqual({ top: 0, right: 0, bottom: 0, left: 62 });
    }
  });

  it("reads an inset that is no number, or below nothing, as none", () => {
    const odd = report({ safe: { top: Number.NaN, right: -4, bottom: 20, left: Number.POSITIVE_INFINITY }, screen: { width: 1920, height: 1080 } });
    expect(insetsUnderPage(odd)).toEqual({ top: 0, right: 0, bottom: 20, left: 0 });
  });
});
