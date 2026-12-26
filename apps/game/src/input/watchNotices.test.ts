// @vitest-environment happy-dom
// D-8 of docs/playtest/mission-2-round-1/breaker.md: the second press of a double click on the deal
// opened the house that stood under the shop.
import { beforeEach, describe, expect, it } from "vitest";

import { watchNotices } from "./vacated";

const button = (testId: string, left: number): HTMLElement => {
  const element = document.createElement("button");
  element.dataset["testid"] = testId;
  element.getBoundingClientRect = () => ({ left, top: 300, right: left + 80, bottom: 330 }) as DOMRect;
  return element;
};

describe("the buttons that shut a window over the map", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  for (const testId of ["shop-deal", "shop-later", "shop-close", "confirm-accept", "confirm-decline"]) {
    it(`${testId}: a second press where it stood does not reach the map, even before the next frame`, async () => {
      let now = 0;
      const shut = button(testId, 100);
      const other = button("shop-good-more", 400);
      document.body.append(shut, other);
      const watched = watchNotices(document.body, 700, () => now);
      expect(watched.justLeft(120, 310)).toBe(false);
      shut.remove();
      other.remove();
      await Promise.resolve();
      now = 150;
      expect(watched.justLeft(120, 310)).toBe(true);
      // The arrows shut nothing, so the ground under them is the map's at once.
      expect(watched.justLeft(420, 310)).toBe(false);
      now = 900;
      expect(watched.justLeft(120, 310)).toBe(false);
      watched.stop();
    });
  }
});
