import { describe, expect, it } from "vitest";

import { loadBaseContent } from "./base";
import { loadFigures } from "./figures";
import { compilePackAnimals, loadPackAnimals, rawPackAnimals } from "./packAnimals";

const raw = rawPackAnimals as Record<string, unknown>;

describe("the table of pack animals", () => {
  it("names leaders that have a figure, and buildings of the content", () => {
    const { followers, yards } = loadPackAnimals();
    const { kinds } = loadFigures();
    for (const id of Object.keys(followers)) expect(kinds[id], id).toBeDefined();
    const buildings = loadBaseContent().buildings.map((building) => building.id);
    for (const id of Object.keys(yards)) expect(buildings, id).toContain(id);
  });

  it("tells the callers and the guests apart by what their animals carry", () => {
    expect(loadPackAnimals().loads).toEqual({ drover: "jars", naveth_carter: "sacks", soku_carter: "pots", ilmeshta: "lamps", berrolum: "skins" });
    // The Dorruvan have a cart and no animal; whoever has animals of their own leads some.
    expect(Object.keys(loadPackAnimals().animals)).toEqual(["ilmeshta", "berrolum"]);
    expect(() => compilePackAnimals({ ...raw, animals: { dorruvan: { size: 100, breadth: 100, coats: ["wood_dark"], blankets: ["wood_dark"] } } })).toThrow("leads no animal");
    expect(() => compilePackAnimals({ ...raw, loads: { drover: "jars" } })).toThrow("what they carry");
    expect(() => compilePackAnimals({ ...raw, loads: { drover: "jars", naveth_carter: "stones", soku_carter: "pots", ilmeshta: "lamps", berrolum: "skins" } })).toThrow("naveth_carter");
  });

  it("refuses a missing note, unknown keys and a place without numbers", () => {
    expect(() => compilePackAnimals({ ...raw, _note: "" })).toThrow("note");
    expect(() => compilePackAnimals({ ...raw, second: 1 })).toThrow("second");
    expect(() => compilePackAnimals({ ...raw, yards: { granary: { right: 1 } } })).toThrow("front");
    expect(() => compilePackAnimals({ ...raw, followers: { drover: 0 } })).toThrow("drover");
  });
});
