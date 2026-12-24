// What the hint says while clearing, in both languages.
import { textCatalogues } from "@rc/content";
import { describe, expect, it } from "vitest";

import type { ClearingKindSample } from "../bridge";
import { clearingText } from "./clearing";
import { createFormatter } from "./format";

const en = createFormatter("en", textCatalogues.en);
const ru = createFormatter("ru", textCatalogues.ru);
const kind = (nameKey: string, count: number): ClearingKindSample => ({ nameKey: nameKey as ClearingKindSample["nameKey"], count });

describe("clearingText", () => {
  it("names one thing without a number, and what comes back", () => {
    const clearing = { kinds: [kind("building.house_lot.name", 1)], refund: 10 };
    expect(clearingText(en, clearing)).toEqual({ what: "Demolish: House lot", refund: "Back to the treasury: 10 rings" });
    expect(clearingText(ru, clearing)).toEqual({ what: "Снос: Участок", refund: "Вернётся в казну: 10 колец" });
  });

  it("says in words that nothing comes back", () => {
    const clearing = { kinds: [kind("road.road_dirt.name", 1)], refund: 0 };
    expect(clearingText(en, clearing).refund).toBe("Nothing comes back to the treasury");
    expect(clearingText(ru, clearing).refund).toBe("В казну ничего не вернётся");
  });

  it("counts several of a kind, and only counts what is past the fourth kind", () => {
    const kinds = [kind("building.house_lot.name", 2), kind("building.food_stall.name", 1), kind("road.road_dirt.name", 5)];
    expect(clearingText(en, { kinds, refund: 1 }).what).toBe("Demolish: House lot × 2, Food stall, Dirt path × 5");
    const more = [...kinds, kind("building.well.name", 1), kind("building.granary.name", 2), kind("road.road_paved.name", 7)];
    expect(clearingText(en, { kinds: more, refund: 1 }).what).toBe("Demolish: House lot × 2, Food stall, Dirt path × 5, Well and 9 more");
    expect(clearingText(ru, { kinds: more, refund: 1 }).what).toBe("Снос: Участок × 2, Съестная лавка, Тропа × 5, Колодец и ещё 9");
  });
});
