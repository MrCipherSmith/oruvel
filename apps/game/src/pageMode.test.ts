// The address decides which part of the page starts: the bare root is the game.
import { describe, expect, it } from "vitest";

import { DEFAULT_SEED, pageMode, readGameParams } from "./pageMode";

describe("pageMode", () => {
  it.each([
    ["", "game"], ["?lang=en", "game"], ["?debug=1&sw=0&dpr=1&seed=4&new=1", "game"], ["?debug=1&title=1&picture=still&missions=all&scroll=pan", "game"],
    ["?debug=1&game=1&seed=10&overlay=0", "devGame"], ["?debug=1&save=only&sw=0", "savePanel"],
    ["?debug=1&scene=base&save=1", "spike"], ["?scene=stress&debug=1", "spike"], ["?debug=1&run=30", "spike"], ["?debug=1&overlay=0", "spike"],
    // The preview of a lost town's last screen is gone; `pnpm shot --lost` comes to the real one.
    ["?debug=1&lost=evening", "game"],
  ])("%s opens %s", (search, mode) => {
    expect(pageMode(search)).toBe(mode);
  });

  it("is the game for a player, whichever dev entry the address names", () => {
    const named = ["game=1", "save=only", "save=1", "scene=base", "scene=stress&run=full", "run=soak", "kit=1", "lost=evening", "overlay=1", "time=3&paused=1&cam=1,2,3&size=10x10&lineup=1&add=5&soak=9"];
    for (const debug of ["", "&debug=0", "&debug=", "&debug=yes"]) for (const query of named) expect(pageMode(`?${query}${debug}`), `${query}${debug}`).toBe("game");
  });
});

describe("readGameParams", () => {
  it("is Russian, continues the last city and gives no debug handle by default", () => {
    expect(readGameParams("")).toEqual({ language: null, newCity: false, seed: DEFAULT_SEED, debug: false, scroll: null, picture: null, townspeople: true, offersFast: true, showsHints: true, allMissions: false, fast: null });
    expect(readGameParams("?missions=all").allMissions).toBe(true);
  });
  it("reads its parameters and ignores a seed that is no 32-bit number", () => {
    expect(readGameParams("?lang=en&new=1&seed=77&debug=1&scroll=pan")).toEqual({ language: "en", newCity: true, seed: 77, debug: true, scroll: "pan", picture: null, townspeople: true, offersFast: false, showsHints: false, allMissions: false, fast: null });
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

  it("gives hints to players, and to a browser check only when it asks", () => {
    expect(readGameParams("?debug=1&hints=1").showsHints).toBe(true);
  });
  it("lets the page live faster for a test only: beside debug=1, by a whole number in bounds", () => {
    expect(readGameParams("?debug=1&fast=16").fast).toEqual({ factor: 16, draws: true });
    expect(readGameParams("?debug=1&fast=16&draw=0").fast).toEqual({ factor: 16, draws: false });
    for (const search of ["?fast=16", "?debug=0&fast=16", "?fast=16&missions=all", "?debug=1", "?debug=1&fast=0", "?debug=1&fast=2.5", "?debug=1&fast=65", "?debug=1&fast=x"]) expect(readGameParams(search).fast, search).toBeNull();
  });
  it("offers the fast picture to players, and to a browser check only when it asks", () => {
    expect(readGameParams("?debug=1&offer=1").offersFast).toBe(true);
  });
});
