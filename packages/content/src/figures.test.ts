import { describe, expect, it } from "vitest";

import { loadBaseContent } from "./base";
import { compileFigures, loadFigures, rawFigures } from "./figures";
import { MISSIONS } from "./missions";
import { loadStreetLife } from "./streetLife";

const raw = rawFigures as Record<string, unknown> & { kinds: Record<string, object>; measures: { adult: object; child: object } };

describe("the table of figures", () => {
  it("has a row for every walker kind of every mission, the leaders of the caravans and the guests too, and no other", async () => {
    const contents = await Promise.all(MISSIONS.map((mission) => mission.content()));
    const walkers = new Set(contents.flatMap((content) => content.walkers.kinds.map((kind) => kind.id)));
    expect([...walkers]).toEqual(expect.arrayContaining(["drover", "naveth_carter", "soku_carter", "ilmeshta", "dorruvan", "berrolum"]));
    // The caravans of the trade routes have their figure before a mission has them; a boat is no person (render-babylon, boatLayer.ts).
    walkers.add("route_leader");
    expect(Object.keys(loadFigures().kinds).sort()).toEqual([...walkers].sort());
  });

  it("lets a free adult walk, not trot, at every zoom step", () => {
    const { gaits, sizeSpread } = loadFigures();
    const { ticksPerTile } = loadBaseContent().walkers;
    for (const { hundredths } of loadStreetLife().figureHeights) {
      const height = hundredths / 100;
      expect(10 / ticksPerTile / (height * gaits.walk.stride), String(hundredths)).toBeLessThanOrEqual(gaits.walk.loopsMax);
      // The smallest adult may be a little quicker, but stays under a scurry.
      expect(10 / ticksPerTile / (height * (1 - sizeSpread) * gaits.walk.stride)).toBeLessThan(2.4);
    }
  });

  it("refuses a missing note, unknown words and joints out of order", () => {
    expect(() => compileFigures({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileFigures({ ...raw, fadeTick: 1 })).toThrow("fadeTick");
    expect(() => compileFigures({ ...raw, kinds: { warden: { ...raw.kinds["warden"], cut: "toga" } } })).toThrow("cut");
    expect(() => compileFigures({ ...raw, measures: { ...raw.measures, adult: { ...raw.measures.adult, knee: 600 } } })).toThrow("rise");
  });
});
