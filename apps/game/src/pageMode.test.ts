// The address decides which part of the page starts: the bare root is the game.
import { describe, expect, it } from "vitest";

import { DEFAULT_SEED, pageMode, readGameParams } from "./pageMode";

describe("pageMode", () => {
  it.each([
    ["", "game"], ["?lang=en", "game"], ["?debug=1&sw=0&dpr=1&seed=4&new=1", "game"],
    ["?game=1&seed=10&overlay=0", "devGame"], ["?save=only&sw=0", "savePanel"], ["?lost=evening", "lostTown"],
    ["?scene=base&save=1", "spike"], ["?scene=stress", "spike"], ["?run=30", "spike"], ["?overlay=0", "spike"],
  ])("%s opens %s", (search, mode) => {
    expect(pageMode(search)).toBe(mode);
  });
});

describe("readGameParams", () => {
  it("is Russian, continues the last city and gives no debug handle by default", () => {
    expect(readGameParams("")).toEqual({ language: null, newCity: false, seed: DEFAULT_SEED, debug: false, scroll: null, picture: null, townspeople: true, offersFast: true, allMissions: false });
    expect(readGameParams("?missions=all").allMissions).toBe(true);
  });
  it("reads its parameters and ignores a seed that is no 32-bit number", () => {
    expect(readGameParams("?lang=en&new=1&seed=77&debug=1&scroll=pan")).toEqual({ language: "en", newCity: true, seed: 77, debug: true, scroll: "pan", picture: null, townspeople: true, offersFast: false, allMissions: false });
    expect(readGameParams("?debug=1&townspeople=0").townspeople).toBe(false);
    expect(readGameParams("?townspeople=0").townspeople).toBe(true);
    expect(readGameParams("?seed=-3").seed).toBe(DEFAULT_SEED);
    expect(readGameParams("?seed=x").seed).toBe(DEFAULT_SEED);
  });
  it("takes a wish for the title's picture, and leaves any other word to the device", () => {
    expect(readGameParams("?title=1&picture=still").picture).toBe("still");
    expect(readGameParams("?picture=living").picture).toBe("living");
    expect(readGameParams("?picture=1").picture).toBeNull();
  });
  it("takes the language in capitals too, and any other word as Russian", () => {
    expect(readGameParams("?lang=EN").language).toBe("en");
    expect(readGameParams("?lang=En").language).toBe("en");
    expect(readGameParams("?lang=ru").language).toBe("ru");
    expect(readGameParams("?lang=de").language).toBeNull();
  });

  it("offers the fast picture to players, and to a browser check only when it asks", () => {
    expect(readGameParams("?debug=1&offer=1").offersFast).toBe(true);
  });
});
