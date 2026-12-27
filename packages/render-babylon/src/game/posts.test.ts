import { describe, expect, it } from "vitest";

import { figuresOfWalker, postsSeen } from "./posts.js";

describe("the people of one walker", () => {
  it("are one, or as many as came together, up to the size of the drawn company; one that carries nothing is whole", () => {
    expect(figuresOfWalker(1, 40)).toBe(1); // a carrier's load is no crowd
    expect([1, 3, 4, 9].map((amount) => figuresOfWalker(4, amount))).toEqual([1, 3, 4, 4]);
    expect([figuresOfWalker(1, 0), figuresOfWalker(2, 0)]).toEqual([1, 2]);
  });
});

describe("those who stand at their work", () => {
  it("are all drawn while there is room, then as many as fit, and nobody once the streets are full", () => {
    expect([0, 180, 190, 210, 240, 260].map((others) => postsSeen(50, others, 240))).toEqual([50, 50, 50, 30, 0, 0]);
  });
});
