import { describe, expect, it } from "vitest";

import { compileOverview, loadOverview, rawOverview } from "./overview";

const raw = rawOverview as Record<string, unknown>;

describe("overview tunables", () => {
  it("compile, with the plates growing with the trouble", () => {
    const def = loadOverview();
    expect(def.plateLow).toBeLessThan(def.plateHigh);
    expect(def.siltSteps[0]).toBe(1);
  });

  it("refuse a missing note, an unknown key, steps that do not rise and plates of one size", () => {
    expect(() => compileOverview({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileOverview({ ...raw, redraw: 1 })).toThrow("redraw");
    expect(() => compileOverview({ ...raw, siltSteps: [1, 90, 90] })).toThrow("rise");
    expect(() => compileOverview({ ...raw, siltSteps: [1, 90] })).toThrow("siltSteps");
    expect(() => compileOverview({ ...raw, plateMid: 92 })).toThrow("grow");
    expect(() => compileOverview({ ...raw, desirabilitySteps: [0, 10, 30] })).toThrow("below 0");
    expect(() => compileOverview({ ...raw, traceWidths: [8, 11, 15] })).toThrow("broadest");
  });
});
