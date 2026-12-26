import { describe, expect, it } from "vitest";

import raw from "../data/valley-map.json";
import { MISSIONS } from "./missions";
import { loadValleyMap, routeTexts } from "./routesSet";
import { compileValleyMap } from "./valleyMap";

describe("the places of the Valley Map", () => {
  const { places } = loadValleyMap();

  it("has every town that has a name for trade or for a request, and no other", () => {
    const named = Object.keys(routeTexts.ru).flatMap((key) => /^place\.(\w+)\.name$/.exec(key)?.[1] ?? []);
    const known = places.map((place) => place.id);
    expect(named.filter((id) => !known.includes(id))).toEqual([]);
    expect(known.filter((id) => !named.includes(id) && places.find((place) => place.id === id)?.mission === null)).toEqual([]);
  });

  it("knows the player's towns by their missions", () => {
    for (const { id } of MISSIONS) expect(places.some((place) => place.mission === id), id).toBe(true);
  });

  it("keeps two signs with their names apart", () => {
    for (const a of places) for (const b of places) {
      if (a.id >= b.id) continue;
      const along = Math.abs(a.at[0] - b.at[0]);
      const across = Math.abs(a.at[1] - b.at[1]);
      expect(along >= 15 || across >= 40, `${a.id} and ${b.id}`).toBe(true);
    }
  });

  it("refuses a river that runs back, a place twice and a point outside the picture", () => {
    expect(() => compileValleyMap({ ...raw, river: [[0, 40], [50, 40], [40, 40], [100, 40]] })).toThrow(/further down/);
    expect(() => compileValleyMap({ ...raw, river: [[0, 40], [90, 40]] })).toThrow(/0 to 100/);
    expect(() => compileValleyMap({ ...raw, places: [raw.places[0], raw.places[0]] })).toThrow();
    expect(() => compileValleyMap({ ...raw, elsewhere: [101, 0] })).toThrow();
  });
});
