import { describe, expect, it } from "vitest";

import { compileTroubleLook, FIRE_CURVES, loadTroubleLook, rawTroubleLook } from "./troubleLook";

const raw = rawTroubleLook as Record<string, Record<string, unknown>>;

describe("the look of a trouble", () => {
  it("compiles, with a curve for everything that changes in a fire", () => {
    const look = loadTroubleLook();
    for (const name of FIRE_CURVES) expect(look.curves[name].length, name).toBeGreaterThan(0);
  });

  it("refuses a missing note, an unknown key, points that do not rise and a flicker faster than three a second", () => {
    expect(() => compileTroubleLook({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileTroubleLook({ ...raw, glowing: 1 })).toThrow("glowing");
    expect(() => compileTroubleLook({ ...raw, stageFrom: [0, 40, 20, 80] })).toThrow("rise");
    expect(() => compileTroubleLook({ ...raw, curves: { ...raw["curves"], soot: [[50, 0], [50, 10]] } })).toThrow("rise");
    expect(() => compileTroubleLook({ ...raw, tongues: { ...raw["tongues"], swayTicks: 13 } })).toThrow("swayTicks");
  });

  it("tells the smoke of a hearth from the smoke of a fire", () => {
    const { home, smoke } = loadTroubleLook();
    expect(home.rise * 2).toBeLessThan(smoke.rise);
    expect(home.to * 2).toBeLessThan(smoke.to);
  });
});
