// The browser side of the page's box, with stand-ins for the window and the root element:
// what is written for the style sheets, when listeners hear of a change, and the debug line.
import { describe, expect, it } from "vitest";

import { startPageBox, type Listenable } from "./pageBox";
import type { ViewportReport, VisualReport } from "./viewBox";

function target(): Listenable & { fire(type: string): void; readonly types: string[] } {
  const listeners = new Map<string, (() => void)[]>();
  return {
    addEventListener: (type, listener) => void listeners.set(type, [...(listeners.get(type) ?? []), listener]),
    fire: (type) => {
      for (const listener of listeners.get(type) ?? []) listener();
    },
    get types() {
      return [...listeners.keys()].sort();
    },
  };
}

function setup(first: Partial<ViewportReport>, withVisual = true) {
  const state: { report: ViewportReport } = {
    report: { innerWidth: 1280, innerHeight: 800, layoutWidth: 1280, layoutHeight: 800, visual: null, safe: { top: 0, right: 0, bottom: 0, left: 0 }, pixelRatio: 1, ...first },
  };
  const win = target();
  const visual = withVisual ? target() : null;
  const properties = new Map<string, string>();
  const attributes = new Map<string, string>();
  const facts: string[] = [];
  let writes = 0;
  const box = startPageBox({
    window: win,
    visual,
    read: () => state.report,
    setProperty: (name, value) => {
      writes += 1;
      properties.set(name, value);
    },
    setAttribute: (name, value) => void attributes.set(name, value),
    showFacts: (line) => void facts.push(line),
  });
  return {
    box, win, visual, properties, attributes, facts,
    writes: () => writes,
    set: (more: Partial<ViewportReport>): void => {
      state.report = { ...state.report, ...more };
    },
  };
}

const seen = (width: number, height: number, more: Partial<VisualReport> = {}): VisualReport => ({ width, height, offsetLeft: 0, offsetTop: 0, scale: 1, ...more });

describe("the page's box in a browser", () => {
  it("writes the box, the insets and the window class at the start", () => {
    const { box, properties, attributes, facts } = setup({ innerWidth: 826, innerHeight: 378, layoutWidth: 826, layoutHeight: 378, visual: seen(826, 256), safe: { top: 0, right: 59, bottom: 21, left: 59 } });
    expect(Object.fromEntries(properties)).toEqual({
      "--rc-view-left": "0px", "--rc-view-top": "0px", "--rc-view-width": "826px", "--rc-view-height": "256px",
      "--rc-safe-top": "0px", "--rc-safe-right": "59px", "--rc-safe-bottom": "0px", "--rc-safe-left": "59px",
    });
    expect(attributes.get("data-rc-window")).toBe("low");
    expect(box.windowClass).toBe("low");
    expect(box.box).toMatchObject({ width: 826, height: 256 });
    expect(facts).toEqual(["win 826x378 doc 826x378 vv 826x256+0+0 x1 safe 0 59 21 59 dpr 1 scr none box 826x256+0+0 pad 0 59 0 59 low"]);
  });

  it("listens to the window and to its visible part", () => {
    const { win, visual } = setup({});
    expect(win.types).toEqual(["load", "orientationchange", "pageshow", "resize"]);
    expect(visual?.types).toEqual(["resize", "scroll"]);
  });

  it("measures again at each of those events and tells whoever asked, once per change", () => {
    const { box, win, visual, properties, attributes, set, writes } = setup({ visual: seen(1280, 800) });
    let heard = 0;
    const stop = box.onChange(() => {
      // The style sheets know before the listener runs: the game resizes its view from them.
      expect(properties.get("--rc-view-height")).toBe(`${String(box.box.height)}px`);
      heard += 1;
    });
    expect(attributes.get("data-rc-window")).toBe("full");
    expect(attributes.get("data-rc-held")).toBe("no");
    const written = writes();
    // Nothing changed: nothing is written and nobody is called.
    win.fire("resize");
    visual?.fire("scroll");
    expect([heard, writes()]).toEqual([0, written]);
    // The browser's bars came in: the visible part is lower.
    set({ visual: seen(1280, 420) });
    visual?.fire("resize");
    expect(heard).toBe(1);
    expect(properties.get("--rc-view-height")).toBe("420px");
    expect(attributes.get("data-rc-window")).toBe("low");
    // It moved inside the page.
    set({ visual: seen(1280, 420, { offsetTop: 90 }) });
    visual?.fire("scroll");
    expect(heard).toBe(2);
    expect(properties.get("--rc-view-top")).toBe("90px");
    // The device was turned.
    set({ innerWidth: 440, innerHeight: 956, layoutWidth: 440, layoutHeight: 956, visual: seen(440, 956) });
    win.fire("orientationchange");
    expect(heard).toBe(3);
    // Upright the phone is narrow: the mark is "tall", and the style sheets have it.
    expect(box.windowClass).toBe("tall");
    expect(attributes.get("data-rc-window")).toBe("tall");
    stop();
    set({ visual: seen(440, 700) });
    win.fire("resize");
    expect(heard).toBe(3);
    expect(box.box.height).toBe(700);
  });

  it("keeps its box while the page is zoomed, and shows the browser's numbers all the same", () => {
    const { box, visual, facts, set } = setup({ innerWidth: 826, innerHeight: 256, layoutWidth: 826, layoutHeight: 256, visual: seen(826, 256) });
    set({ visual: seen(413, 128, { offsetLeft: 100, offsetTop: 50, scale: 2 }) });
    visual?.fire("resize");
    expect(box.box).toMatchObject({ left: 0, top: 0, width: 826, height: 256 });
    expect(facts[facts.length - 1]).toBe("win 826x256 doc 826x256 vv 413x128+100+50 x2 safe 0 0 0 0 dpr 1 scr none box 826x256+0+0 pad 0 0 0 0 low");
  });

  it("works where the browser has no visual viewport: the window's own resize is enough", () => {
    const { box, win, set, properties } = setup({}, false);
    expect(box.box).toMatchObject({ width: 1280, height: 800 });
    set({ innerWidth: 1024, innerHeight: 640, layoutWidth: 1024, layoutHeight: 640 });
    win.fire("resize");
    expect(properties.get("--rc-view-width")).toBe("1024px");
    box.refresh();
    expect(box.box).toMatchObject({ width: 1024, height: 640 });
  });
});
