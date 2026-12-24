import { loadBaseContent, textCatalogues } from "@rc/content";
import { describe, expect, it } from "vitest";

import { allModelFiles } from "./modelTable.js";
import { clipOf, gameFigure, POSES } from "./figure.js";
import { PEOPLE_PROPS, ROLE_LOOKS, TIER_CLOTHS, TIER_TUNICS, walkerThing } from "./roles.js";

describe("how people look", () => {
  it("has a look for every walker kind of the content, and no two alike", () => {
    const looks = loadBaseContent().walkers.kinds.map((kind) => {
      const role = ROLE_LOOKS[kind.id];
      expect(role, kind.id).toBeDefined();
      const { hat, cloth, carries, pulls } = role?.loaded ?? { hat: null, cloth: "", carries: [], pulls: null };
      expect(carries.length > 0 || pulls !== null, `${kind.id} carries nothing`).toBe(true);
      return JSON.stringify([hat, cloth, carries.map((carried) => carried.prop), pulls]);
    });
    expect(new Set(looks).size).toBe(looks.length);
  });

  it("has words in both languages for what every kind visibly carries, also without goods", () => {
    for (const kind of loadBaseContent().walkers.kinds) {
      for (const loaded of [true, false]) {
        const look = ROLE_LOOKS[kind.id]?.[loaded ? "loaded" : "empty"];
        const thing = walkerThing(kind.id, loaded);
        // Words exactly where there is a prop: nobody who holds something "carries nothing".
        expect(thing !== null, kind.id).toBe((look?.carries.length ?? 0) > 0 || (look?.pulls ?? null) !== null);
        if (thing === null) continue;
        expect(textCatalogues.ru[`street.thing.${thing}`], thing).toBeDefined();
        expect(textCatalogues.en[`street.thing.${thing}`], thing).toBeDefined();
      }
    }
    expect(walkerThing("no_such_kind", true)).toBeNull();
  });

  it("loads every prop", () => {
    for (const file of Object.values(PEOPLE_PROPS)) expect(allModelFiles()).toContain(file);
  });

  it("dresses every tier that mission 1 can reach, without a service's accent colour", () => {
    expect(TIER_TUNICS.length).toBe(TIER_CLOTHS.length);
    expect(TIER_TUNICS.length).toBeGreaterThan(loadBaseContent().missions[0]?.maxHousingTier ?? 0);
    expect(TIER_TUNICS.flat().filter((slot) => slot.startsWith("accent_"))).toEqual([]);
  });

  it("has a walking and a standing clip per pose, and a figure one unit tall", () => {
    const figure = gameFigure();
    expect(figure.clips.length).toBe(POSES.length * 2);
    for (const pose of POSES) {
      expect(figure.clips[clipOf(pose, true)]?.name).toBe(`${pose}-walk`);
      expect(figure.clips[clipOf(pose, false)]?.name).toBe(`${pose}-stand`);
    }
    expect(Math.max(...figure.parts.map((part) => part.center[1] + part.size[1] / 2))).toBeCloseTo(1, 2);
  });
});
