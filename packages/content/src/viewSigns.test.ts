import { describe, expect, it } from "vitest";

import { SIGN_KINDS } from "./signPictures";
import { compileViewSigns, loadViewSigns, rawViewSigns } from "./viewSigns";

const raw = rawViewSigns as Record<string, unknown>;

describe("view sign tunables", () => {
  it("compile, and tell an empty store from one that holds a little", () => {
    expect(loadViewSigns().storeLevels[0]).toBe(1);
  });

  it("refuse a missing note, an unknown key, levels that do not rise and a flashing ring", () => {
    expect(() => compileViewSigns({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileViewSigns({ ...raw, bob: 1 })).toThrow("bob");
    expect(() => compileViewSigns({ ...raw, storeLevels: [30, 30] })).toThrow("rise");
    expect(() => compileViewSigns({ ...raw, markPulseHundredths: 10 })).toThrow("markPulseHundredths");
  });

  it("give every kind of sign its number of full ones, and never a size that cannot be read", () => {
    expect(Object.keys(loadViewSigns().fullSigns)).toEqual([...SIGN_KINDS]);
    expect(() => compileViewSigns({ ...raw, fullSigns: { noHands: 3 } })).toThrow("noRoad");
    expect(() => compileViewSigns({ ...raw, fullSignSpacing: { noHands: 0, noRoad: 0, fireRisk: -1 } })).toThrow("fireRisk");
    expect(() => compileViewSigns({ ...raw, signPixels: [2] })).toThrow("signPixels");
  });
});
