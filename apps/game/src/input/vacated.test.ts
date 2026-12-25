// D-5 of docs/playtest/browser-round-3/first-time-player.md: a click aimed at a chip that has
// just gone built on the map behind it.
import { describe, expect, it } from "vitest";

import { createVacated, type PlateBox } from "./vacated";

const box = (left: number, top: number, width = 100, height = 20): PlateBox => ({ left, top, right: left + width, bottom: top + height });

describe("the places notices have just left", () => {
  it("holds the place of a chip that went for a moment, and then it is the map's again", () => {
    const places = createVacated(700);
    places.update([box(10, 500), box(10, 530)], 1000);
    expect(places.justLeft(50, 510, 1000)).toBe(false);
    places.update([box(10, 530)], 2000);
    expect(places.justLeft(50, 510, 2300)).toBe(true);
    expect(places.justLeft(50, 510, 2701)).toBe(false);
    // Beside it the map is the map.
    expect(places.justLeft(200, 510, 2300)).toBe(false);
  });

  it("a chip that moved left its old place; where another stands now nothing was left", () => {
    const places = createVacated(700);
    places.update([box(10, 500), box(10, 530)], 0);
    places.update([box(10, 470), box(10, 500)], 100);
    expect(places.justLeft(50, 540, 200)).toBe(true);
    expect(places.justLeft(50, 510, 200)).toBe(false);
  });

  it("a notice that stands still leaves nothing, however often it is looked at", () => {
    const places = createVacated(700);
    for (let now = 0; now < 1000; now += 100) places.update([box(10.2, 500), box(300, 20)], now);
    places.update([box(10, 500)], 1000);
    expect(places.justLeft(50, 510, 1100)).toBe(false);
    expect(places.justLeft(350, 30, 1100)).toBe(true);
  });
});
