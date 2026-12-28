import type { FoodOutlookSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { foodCell } from "./foodOutlook";

const outlook = (state: FoodOutlookSample["state"], allTenths: number, harvestTenths: number | null): FoodOutlookSample =>
  ({ state, line: { key: "line" }, storesTenths: 0, allTenths, harvestTenths, fields: null, fieldsShort: false });
const cell = (...of: Parameters<typeof outlook>) => foodCell(outlook(...of), 250, 40);

describe("the food's cell in the top bar", () => {
  it("rounds so that its two figures never contradict what is said of them", () => {
    // Short by a hair: the food is rounded down and the way to the harvest up.
    expect(cell("short", 70, 71)).toMatchObject({ months: 7, harvestMonths: 8 });
    expect(cell("short", 42, 70)).toMatchObject({ months: 4, harvestMonths: 7 });
    // Enough by a hair: both down.
    expect(cell("close", 72, 71)).toMatchObject({ months: 7, harvestMonths: 7 });
    for (let food = 0; food <= 140; food++) {
      for (let until = 1; until <= 100; until++) {
        const short = food < until;
        const { months, harvestMonths } = cell(short ? "short" : "lasts", food, until);
        expect((months ?? 0) < (harvestMonths ?? 0), `${String(food)} against ${String(until)}`).toBe(short);
      }
    }
  });

  it("has no way to the harvest during it, and no months where nobody lives", () => {
    expect(cell("harvest", 14, 0)).toMatchObject({ months: 1, harvestMonths: null, gone: false });
    expect(cell("nobody", 0, null)).toMatchObject({ months: null, harvestMonths: null, gone: false });
    expect(cell("short", 0, 30)).toMatchObject({ months: 0, harvestMonths: 3, gone: true });
  });

  it("says how many fields the goal asks for until the town is that large", () => {
    expect(cell("lasts", 90, 30).goalFields).toEqual({ key: "ui.status.food.goal", params: { people: 250, fields: { key: "guide.span.fields", count: 5 } } });
    expect(foodCell(outlook("lasts", 90, 30), 250, 250).goalFields).toBeUndefined();
    expect(foodCell(outlook("lasts", 90, 30), 0, 40).goalFields).toBeUndefined();
  });
});
