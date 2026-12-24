import { describe, expect, it } from "vitest";

import { compileViewSigns, loadViewSigns, rawViewSigns } from "./viewSigns";

const raw = rawViewSigns as Record<string, unknown>;

describe("view sign tunables", () => {
  it("compile, and tell an empty store from one that holds a little", () => {
    expect(loadViewSigns().storeLevels[0]).toBe(1);
  });

  it("refuse a missing note, an unknown key, levels that do not rise and a flashing ring", () => {
    expect(() => compileViewSigns({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileViewSigns({ ...raw, bobb: 1 })).toThrow("bobb");
    expect(() => compileViewSigns({ ...raw, storeLevels: [30, 30] })).toThrow("rise");
    expect(() => compileViewSigns({ ...raw, markPulseHundredths: 10 })).toThrow("markPulseHundredths");
  });
});
