import type { ContentDb } from "@rc/content";
import { describe, expect, it } from "vitest";

import { DECK_LEVELS, createDecks } from "./decks.js";
import type { GroundField } from "./groundMath.js";
import { emptyRoadShape, roadShapeAt, walkHeight } from "./roadShape.js";

const [LAND, RIVER] = [0, 1];
const content = { roads: [{ id: "path", bridge: null }, { id: "bridge", bridge: { maxSpan: 4, over: [RIVER] } }] } as unknown as ContentDb;
/** Two banks on level 4, a bed of 3 beside them and of 2 in the middle. */
const field: GroundField = { width: 6, height: 2, heightStep: 0.25, steps: [4, 3, 2, 2, 3, 4, 4, 3, 2, 2, 3, 4] };
const terrain = [LAND, RIVER, RIVER, RIVER, RIVER, LAND, LAND, RIVER, RIVER, RIVER, RIVER, LAND];
const road = [1, 2, 2, 2, 2, 1, 0, 0, 0, 0, 0, 0];

describe("the planks of a bridge", () => {
  it("lie level over a river of any depth, and the ground below keeps its height", () => {
    const decks = createDecks(field, content);
    decks.refresh(road);
    expect(Array.from(decks.field.steps)).toEqual([4, 6, 6, 6, 6, 4, 4, 3, 2, 2, 3, 4]);
    expect(field.steps[2]).toBe(2);
    decks.refresh(new Array<number>(12).fill(0));
    expect(Array.from(decks.field.steps)).toEqual(Array.from(field.steps));
  });

  it("are reached by a ramp on the path of either bank, and walked on level", () => {
    const decks = createDecks(field, content);
    decks.refresh(road);
    const shape = emptyRoadShape();
    roadShapeAt(road, decks.field, 1, 0, shape);
    expect([shape.ramp, ...shape.arms]).toEqual([0, 0, 0, 0, 0]);
    roadShapeAt(road, decks.field, 0, 0, shape);
    expect(Math.max(shape.ramp, ...shape.arms)).toBe(DECK_LEVELS - 1);
    expect([walkHeight(road, decks.field, 1, 2, 0.3), walkHeight(road, decks.field, 2, 3, 0.9)]).toEqual([1.5, 1.5]);
  });

  it("are shown in a preview before they are laid", () => {
    const decks = createDecks(field, content);
    decks.refresh(new Array<number>(12).fill(0));
    const then = decks.planned(terrain, [{ x: 1, y: 0 }, { x: 2, y: 0 }]);
    expect(Array.from(then.steps).slice(0, 4)).toEqual([4, 6, 6, 2]);
    expect(decks.planned(terrain, [{ x: 0, y: 0 }])).toBe(decks.field);
  });
});
