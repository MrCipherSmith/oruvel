import { describe, expect, it } from "vitest";

import { homeScreenWay, type HomeScreenFacts } from "./homeScreen";

const TAB: HomeScreenFacts = { ownWindow: false, fromIcon: undefined, touchPoints: 5, byFinger: true, canAsk: false };

describe("the way to the Home Screen", () => {
  it.each<[string, Partial<HomeScreenFacts>, ReturnType<typeof homeScreenWay>]>([
    ["the Share sheet in a tab on a phone or a tablet that has the mark", { fromIcon: false }, "share"],
    ["the browser's own question once it was handed over", { canAsk: true }, "ask"],
    ["none while the browser has not handed it over", {}, null],
    ["none when opened from the icon", { fromIcon: true }, null],
    ["none in a window of its own", { ownWindow: true, canAsk: true }, null],
    ["none on a computer with the mark but no touch screen", { fromIcon: false, touchPoints: 0, byFinger: false }, null],
    ["none on a computer that could install it: the browser offers that itself", { byFinger: false, canAsk: true }, null],
  ])("is %s", (_, facts, way) => {
    expect(homeScreenWay({ ...TAB, ...facts })).toBe(way);
  });
});
