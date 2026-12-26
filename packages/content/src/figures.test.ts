import { describe, expect, it } from "vitest";

import { loadBaseContent } from "./base";
import { compileFigures, loadFigures, rawFigures } from "./figures";
import { MISSIONS } from "./missions";
import { loadStreetLife } from "./streetLife";

const raw = rawFigures as Record<string, unknown> & { kinds: Record<string, object>; measures: { adult: object; child: object } };

/**
 * People of mission 2 who have no look of their own yet (roadmap M2-26): the map draws them in plain
 * clothes, and the Almanac has no portrait of them. No level may add to them; one that gets its look is taken off.
 */
const IN_PLAIN_CLOTHES = ["water_carrier", "healer", "mender", "reckoner"];

describe("the table of figures", () => {
  it("has a row for every walker kind of every mission, the leaders of the caravans and the guests too, and no other", async () => {
    const contents = await Promise.all(MISSIONS.map((mission) => mission.content()));
    const walkers = new Set(contents.flatMap((content) => content.walkers.kinds.map((kind) => kind.id)));
    expect([...walkers]).toEqual(expect.arrayContaining(["drover", "naveth_carter", "soku_carter", "ilmeshta", "dorruvan", "berrolum"]));
    expect([...Object.keys(loadFigures().kinds), ...IN_PLAIN_CLOTHES].sort()).toEqual([...walkers].sort());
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
