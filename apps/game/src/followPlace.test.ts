import { describe, expect, it } from "vitest";

import { centreFor, placeBeside } from "./followPlace";
import { createProjection } from "./overview/projection";

const map = { left: 0, top: 0, right: 667, bottom: 375 };

describe("the place of a followed person", () => {
  it("is the middle of the map while the panel leaves it free", () => {
    expect(placeBeside(map, null)).toEqual({ x: 333.5, y: 187.5 });
    expect(placeBeside({ left: 0, top: 0, right: 402, bottom: 874 }, { left: 0, top: 650, right: 402, bottom: 874 })).toEqual({ x: 201, y: 437 });
  });

  it("goes beside a panel that covers the middle, or above it, whichever part is larger", () => {
    expect(placeBeside(map, { left: 277, top: 111, right: 543, bottom: 265 })).toEqual({ x: 138.5, y: 187.5 });
    expect(placeBeside({ left: 0, top: 0, right: 402, bottom: 600 }, { left: 0, top: 320, right: 402, bottom: 600 })).toEqual({ x: 201, y: 160 });
  });

  it("moves the view's middle so that the person is drawn there, from every heading", () => {
    for (let heading = 0; heading < 4; heading++) {
      const at = { x: 40.25, y: 33.5 };
      const off = { x: -195, y: 20 };
      const centre = centreFor(at, off, heading, 40);
      const drawn = createProjection(96, 96, heading, 400, 300);
      const share = 40 / drawn.scale;
      expect((drawn.toCanvas(at.x, at.y).x - drawn.toCanvas(centre.x, centre.y).x) * share).toBeCloseTo(off.x, 6);
      expect((drawn.toCanvas(at.x, at.y).y - drawn.toCanvas(centre.x, centre.y).y) * share).toBeCloseTo(off.y, 6);
    }
    expect(centreFor({ x: 3, y: 4 }, { x: 0, y: 0 }, 2, 40)).toEqual({ x: 3, y: 4 });
  });
});
