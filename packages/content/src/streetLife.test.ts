import { describe, expect, it } from "vitest";

import { loadBaseContent } from "./base";
import { compileStreetLife, loadStreetLife, rawStreetLife } from "./streetLife";

const raw = rawStreetLife as Record<string, unknown>;

describe("street life tunables", () => {
  it("compile, and fit the walkers' speed and the outing they are cut from", () => {
    const def = loadStreetLife();
    // The farthest way out and back fits into one outing with the pause at home.
    expect(2 * (def.reachTiles + 1) * def.ticksPerTile + def.homeTicks).toBeLessThanOrEqual(def.outingTicks);
    expect(def.ticksPerTile).toBe(loadBaseContent().walkers.ticksPerTile);
    expect(def.townspeopleMax).toBeLessThan(def.townspeopleUntil);
    expect(def.townspeopleUntil).toBeLessThan(def.figuresMax);
  });

  it("refuse a missing note, an unknown key and scales that do not rise", () => {
    expect(() => compileStreetLife({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileStreetLife({ ...raw, sharePercnt: 1 })).toThrow("sharePercnt");
    expect(() => compileStreetLife({ ...raw, figureHeights: [{ pixelsPerTile: 36, hundredths: 80 }, { pixelsPerTile: 24, hundredths: 90 }] })).toThrow("rise");
  });
});
