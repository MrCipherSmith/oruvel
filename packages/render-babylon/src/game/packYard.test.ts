import { bounds, evaluateRecipe, listOutputs, parseRecipe } from "@rc/asset-kit";
import { loadPackAnimals } from "@rc/content";
import { describe, expect, it } from "vitest";

import { DONKEY_REACH } from "./figure/donkeyBody.js";
import { yardPlace, type YardPlace } from "./packYard.js";

declare global {
  interface ImportMeta {
    /** The bundler of the tests reads a file's text here: this package knows no file system. */
    glob(pattern: string, options: { readonly query: "?raw"; readonly import: "default"; readonly eager: true }): Readonly<Record<string, string>>;
  }
}

const def = loadPackAnimals();
const size = def.yardHeight;
const FOOTPRINT = [2, 3] as const;

interface Box { readonly low: readonly number[]; readonly high: readonly number[]; readonly what: string }

/** The animal in the frame of the model (x right, y up, z to the front): its trunk on its legs, and the head that is higher. */
function animal(): readonly Box[] {
  const yard = def.yards["granary"];
  if (yard === undefined) throw new Error("no yard for the granary");
  const place: YardPlace = { x: 0, y: 0, faceX: 0, faceY: 1 };
  // With the front to the south the tile's axes are the model's, from the corner of the footprint.
  yardPlace(yard, 0, 0, ...FOOTPRINT, 0, place);
  const [x, z] = [place.x - 1, place.y - 1.5];
  const box = (what: string, from: number, to: number, aside: number, low: number, high: number): Box => {
    const ends = [from, to].map((along) => [x + place.faceX * along * size, z + place.faceY * along * size] as const);
    const half = [Math.abs(place.faceY) * aside * size, Math.abs(place.faceX) * aside * size] as const;
    const at = (k: 0 | 1): readonly number[] => ends.map((end) => end[k]);
    return {
      what, low: [Math.min(...at(0)) - half[0], yard.lift + low * size, Math.min(...at(1)) - half[1]],
      high: [Math.max(...at(0)) + half[0], yard.lift + high * size, Math.max(...at(1)) + half[1]],
    };
  };
  return [box("trunk", -DONKEY_REACH.behind, 0.32, DONKEY_REACH.aside * 0.9, 0, 0.62), box("head", 0.3, DONKEY_REACH.ahead, 0.1, 0.55, 1.05)];
}

const meet = (a: Box, b: Box): boolean => [0, 1, 2].every((k) => (a.low[k] ?? 0) < (b.high[k] ?? 0) - 1e-3 && (b.low[k] ?? 0) < (a.high[k] ?? 0) - 1e-3);

describe("the donkey in a granary's yard", () => {
  const recipe = parseRecipe(JSON.parse(Object.values(import.meta.glob("../../../../assets/recipes/buildings/granary.json", { query: "?raw", import: "default", eager: true }))[0] ?? ""));

  it.each(listOutputs(recipe).map((output) => [output.variant ?? "", output] as const))("stands in nothing, whatever the stores hold: %s", (_, output) => {
    const here = recipe.parts.filter((part) => part.only === undefined || part.only.includes(output.variant ?? ""));
    expect(here.length).toBeGreaterThan(10);
    for (const part of here) {
      const { positions } = evaluateRecipe({ ...recipe, parts: [part] }, output);
      const { min, max } = bounds(positions);
      // The floor of the yard is what it stands on.
      if (max[1] <= def.yards["granary"]!.lift + 1e-6) continue;
      const what: Box = { what: `${part.part} ${part.note ?? ""}`, low: min, high: max };
      for (const piece of animal()) expect(meet(piece, what), `${piece.what} in ${what.what}`).toBe(false);
    }
  });

  it("goes round with the building and stays on its lot, off the road, for each of the four headings", () => {
    const yard = def.yards["granary"]!;
    const seen = new Set<string>();
    for (let turns = 0; turns < 4; turns++) {
      const [w, h] = turns % 2 === 0 ? FOOTPRINT : [FOOTPRINT[1], FOOTPRINT[0]];
      const place: YardPlace = { x: 0, y: 0, faceX: 0, faceY: 1 };
      yardPlace(yard, 10, 20, w, h, turns, place);
      for (const along of [-DONKEY_REACH.behind, DONKEY_REACH.ahead]) {
        for (const aside of [-DONKEY_REACH.aside, DONKEY_REACH.aside]) {
          const x = place.x + (place.faceX * along - place.faceY * aside) * size;
          const y = place.y + (place.faceY * along + place.faceX * aside) * size;
          expect(x).toBeGreaterThan(10.05);
          expect(x).toBeLessThan(10 + w - 0.05);
          expect(y).toBeGreaterThan(20.05);
          expect(y).toBeLessThan(20 + h - 0.05);
        }
      }
      // It is on the side of the yard's front, and to the right of it as the model has it.
      const front = [[0, 1], [-1, 0], [0, -1], [1, 0]][turns] ?? [0, 1];
      expect((place.x - 10 - w / 2) * (front[0] ?? 0) + (place.y - 20 - h / 2) * (front[1] ?? 0)).toBeCloseTo(yard.front, 5);
      seen.add(`${String(place.faceX)},${String(place.faceY)}`);
    }
    expect(seen.size).toBe(4);
  });
});
