import { describe, expect, it } from "vitest";

import { figuresOfWalker } from "./posts.js";

describe("the people of one walker", () => {
  it("are one, or as many as came together, up to the size of the drawn company", () => {
    expect(figuresOfWalker(1, 40)).toBe(1); // a carrier's load is no crowd
    expect([0, 1, 9].map((amount) => figuresOfWalker(3, amount, 2))).toEqual([3, 3, 3]); // a drover's animals are always there
    expect([0, 1, 3, 4, 9].map((amount) => figuresOfWalker(4, amount))).toEqual([1, 1, 3, 4, 4]);
  });
});
