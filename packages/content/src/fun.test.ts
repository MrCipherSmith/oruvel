import { describe, expect, it } from "vitest";

import { compileFun, HIPPO_PEN, loadFun, rawFun } from "./fun";
import { textCatalogues } from "./base";

const raw = rawFun as { hippoPen: Record<string, unknown> };

describe("what is only there to amuse", () => {
  it("compiles, and has its words in both languages", () => {
    expect(loadFun().hippoPen.sizes).toHaveLength(3);
    for (const catalogue of Object.values(textCatalogues)) {
      for (const part of ["name", "purpose", "ground"]) expect(catalogue[`fun.${HIPPO_PEN}.${part}`]).toBeTruthy();
    }
  });

  it("refuses a missing note, an unknown key and more animals than there are places", () => {
    expect(() => compileFun({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileFun({ ...raw, hippoPen: { ...raw.hippoPen, cost: 5 } })).toThrow("cost");
    expect(() => compileFun({ ...raw, hippoPen: { ...raw.hippoPen, sizes: [100, 90, 80, 70] } })).toThrow("three");
  });
});
