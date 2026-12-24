import { describe, expect, it } from "vitest";
import { bounds, triangleCount } from "./geometry.js";
import { slotIndex } from "./palette.js";
import { evaluateRecipe, evaluateRecipeIcon, iconOutput, listOutputs, parseRecipe } from "./recipe.js";
import { heightLimit, sizeLimitBytes, triangleBudget } from "./style.js";

const base = {
  schema: 1,
  id: "test_house",
  category: "buildings",
  footprint: [2, 2],
  variants: [{ id: "plain" }, { id: "plastered", swap: { mud_brick_mid: "lime_wash" } }],
  attach: { door: [0, 0, 1] },
  parts: [
    { part: "battered_wall", params: { w: 1.6, d: 1.2, h: 0.8 } },
    { part: "flat_roof", at: [0, 0.8, 0], params: { w: 1.5, d: 1.1 } },
    { part: "stair", at: [0.5, 0, 0.8], params: { run: 0.8 }, only: ["plastered"] },
  ],
};

const monument = {
  schema: 1,
  id: "test_stone",
  category: "monuments",
  footprint: [3, 3],
  progress: { slices: 3 },
  parts: [
    { part: "stepped_block", params: { w: 2, d: 2, h: 0.6 } },
    { part: "frame", at: [0, 0.6, 0], progress: { from: 2, until: 3 }, note: "scaffold, gone when finished" },
    { part: "column", at: [0, 0.6, 0], params: { h: 2, r: 0.2 }, progress: { from: 3 } },
  ],
};

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

describe("recipe schema", () => {
  it("accepts a valid recipe and keeps its data", () => {
    const r = parseRecipe(clone(base));
    expect(r.id).toBe("test_house");
    expect(r.footprint).toEqual([2, 2]);
    expect(r.parts.length).toBe(3);
    expect(r.attach?.["door"]).toEqual([0, 0, 1]);
  });

  it("rejects raw colours: recipes name palette slots only (AST-M4)", () => {
    const bad = clone(base) as { parts: { slots?: Record<string, string> }[] };
    bad.parts[0]!.slots = { wall: "#C49A6C" };
    expect(() => parseRecipe(bad)).toThrow(/not a palette slot name/);
  });

  it("rejects unknown keys, parts, params, roles and variants, and names the field", () => {
    const cases: [(r: Record<string, unknown> & { parts: Record<string, unknown>[] }) => void, RegExp][] = [
      [(r) => { r["colour"] = "red"; }, /unknown key "colour"/],
      [(r) => { r.parts[0]!["part"] = "pagoda"; }, /parts\[0\]\.part: Unknown part "pagoda"/],
      [(r) => { r.parts[0]!["params"] = { w: 99 }; }, /parts\[0\]\.params: .*outside/],
      [(r) => { r.parts[0]!["params"] = { width: 1 }; }, /has no param "width"/],
      [(r) => { r.parts[0]!["slots"] = { roof: "lime_wash" }; }, /no colour role "roof"/],
      [(r) => { r.parts[2]!["only"] = ["tier9"]; }, /"tier9" is not a variant/],
      [(r) => { r.parts[0]!["progress"] = { from: 1 }; }, /no progress slices/],
      [(r) => { r["footprint"] = [2.5, 2]; }, /footprint/],
      [(r) => { r["category"] = "ships"; }, /category/],
      [(r) => { r["schema"] = 2; }, /schema/],
      [(r) => { r["id"] = "Test House"; }, /id/],
      [(r) => { r["parts"] = []; }, /parts/],
    ];
    for (const [mutate, message] of cases) {
      const r = clone(base) as unknown as Record<string, unknown> & { parts: Record<string, unknown>[] };
      mutate(r);
      expect(() => parseRecipe(r)).toThrow(message);
    }
  });

  it("checks progress ranges", () => {
    const bad = clone(monument);
    bad.parts[1]!.progress = { from: 3, until: 3 };
    expect(() => parseRecipe(bad)).toThrow(/from < until/);
  });
});

describe("recipe evaluation", () => {
  it("names one output per variant and slice", () => {
    expect(listOutputs(parseRecipe(clone(base))).map((o) => o.name)).toEqual(["test_house_plain", "test_house_plastered"]);
    expect(listOutputs(parseRecipe(clone(monument))).map((o) => o.name)).toEqual(["test_stone_p1", "test_stone_p2", "test_stone_p3"]);
    const single = clone(base) as Partial<typeof base>;
    delete single.variants;
    single.parts = base.parts.slice(0, 2);
    expect(listOutputs(parseRecipe(single))).toEqual([{ name: "test_house", variant: null, slice: null }]);
  });

  it("builds variants from one recipe: filtered parts and swapped slots (AST-M9)", () => {
    const r = parseRecipe(clone(base));
    const plain = evaluateRecipe(r, { variant: "plain", slice: null });
    const plastered = evaluateRecipe(r, { variant: "plastered", slice: null });
    expect(triangleCount(plain)).toBe(8 + 26);
    expect(triangleCount(plastered)).toBe(8 + 26 + 5 * 8);
    expect(Array.from(plain.slots)).toContain(slotIndex("mud_brick_mid"));
    expect(Array.from(plastered.slots)).not.toContain(slotIndex("mud_brick_mid"));
    expect(Array.from(plastered.slots)).toContain(slotIndex("lime_wash"));
    expect(() => evaluateRecipe(r, { variant: "tier9", slice: null })).toThrow(/no variant/);
  });

  it("reveals progress slices of one recipe", () => {
    const r = parseRecipe(clone(monument));
    const counts = [1, 2, 3].map((slice) => triangleCount(evaluateRecipe(r, { variant: null, slice })));
    const steps = 3 * 8 + 2 * 8 + 2;
    expect(counts).toEqual([steps, steps + 26, steps + 36]);
    expect(bounds(evaluateRecipe(r, { variant: null, slice: 3 }).positions).max[1]).toBeCloseTo(2.6, 2);
    expect(() => evaluateRecipe(r, { variant: null, slice: null })).toThrow(/slice/);
  });

  it("places parts with offset and rotation and is reproducible", () => {
    const r = parseRecipe({
      schema: 1, id: "t", category: "props", footprint: [1, 1],
      parts: [{ part: "stair", at: [0, 0, 0.2], rotY: 90, params: { w: 0.2, run: 0.4, rise: 0.4, steps: 2 } }],
    });
    const g = evaluateRecipe(r, { variant: null, slice: null });
    // The stair climbs towards +X locally; turned 90 degrees it climbs towards -Z.
    const b = bounds(g.positions);
    expect([b.min[2], b.max[2]].map((v) => Math.round(v * 1000))).toEqual([0, 400]);
    expect([b.min[0], b.max[0]].map((v) => Math.round(v * 1000))).toEqual([-100, 100]);
    const again = evaluateRecipe(r, { variant: null, slice: null });
    expect(Array.from(again.positions)).toEqual(Array.from(g.positions));
  });
});

describe("recipe icon", () => {
  const path = {
    schema: 1,
    id: "test_path",
    category: "ground",
    footprint: [1, 1],
    variants: ["single", "end", "straight", "corner", "tee", "cross"].map((id) => ({ id })),
    icon: { path: ["##", ".#"] },
    parts: [
      { part: "path_tile", params: { pz: 0, px: 0, nz: 0, nx: 0 }, only: ["single"] },
      { part: "path_tile", params: { pz: 1, px: 0, nz: 0, nx: 0 }, only: ["end"] },
      { part: "path_tile", params: { pz: 1, px: 0, nz: 1, nx: 0 }, only: ["straight"] },
      { part: "path_tile", params: { pz: 1, px: 1, nz: 0, nx: 0 }, only: ["corner"] },
      { part: "path_tile", params: { pz: 1, px: 1, nz: 0, nx: 1 }, only: ["tee"] },
      { part: "path_tile", params: { pz: 1, px: 1, nz: 1, nx: 1 }, only: ["cross"] },
    ],
  };

  it("is the first variant unless the recipe names another; of a monument, the finished slice", () => {
    expect(iconOutput(parseRecipe(clone(base))).name).toBe("test_house_plain");
    const chosen = parseRecipe({ ...clone(base), icon: { variant: "plastered" } });
    expect(iconOutput(chosen).name).toBe("test_house_plastered");
    expect(evaluateRecipeIcon(chosen).name).toBe("test_house_plastered");
    expect(triangleCount(evaluateRecipeIcon(chosen).geometry)).toBe(8 + 26 + 5 * 8);
    expect(iconOutput(parseRecipe(clone(monument))).name).toBe("test_stone_p3");
    expect(() => parseRecipe({ ...clone(base), icon: { variant: "tier9" } })).toThrow(/icon\.variant/);
    expect(() => parseRecipe({ ...clone(base), icon: {} })).toThrow(/exactly one/);
    expect(() => parseRecipe({ ...clone(base), icon: { size: 64 } })).toThrow(/unknown key "size"/);
  });

  it("shows a path kind as a stretch of path laid from its pieces", () => {
    const r = parseRecipe(clone(path));
    const icon = evaluateRecipeIcon(r);
    expect(icon.name).toBe("test_path");
    const count = (variant: string): number => triangleCount(evaluateRecipe(r, { variant, slice: null }));
    expect(triangleCount(icon.geometry)).toBe(2 * count("end") + count("corner"));
    const b = bounds(icon.geometry.positions);
    expect([b.min[0], b.max[0], b.min[2], b.max[2]].map((v) => Math.round(v * 100))).toEqual([-84, 84, -84, 84]);
    expect(() => parseRecipe({ ...clone(path), icon: { path: ["#.", "#"] } })).toThrow(/equally long/);
    expect(() => parseRecipe({ ...clone(path), icon: { path: [".."] } })).toThrow(/no path tile/);
    expect(() => parseRecipe({ ...clone(base), icon: { path: ["#"] } })).toThrow(/1x1 footprint/);
    expect(() => parseRecipe({ ...clone(path), variants: path.variants.slice(1), parts: path.parts.slice(1) })).toThrow(/"single" is missing/);
  });
});

describe("figure and goods categories", () => {
  it("have their own budgets", () => {
    expect(triangleBudget("figures", 1, 1)).toBe(500);
    expect(heightLimit("figures", 1, 1)).toBeCloseTo(0.9, 9);
    expect(sizeLimitBytes("figures", 1, 1)).toBe(64096);
    expect(triangleBudget("goods", 1, 1)).toBe(120);
    expect(heightLimit("goods", 1, 1)).toBe(0.6);
    const r = parseRecipe({ schema: 1, id: "t", category: "figures", footprint: [1, 1], parts: [{ part: "figure" }] });
    expect(r.category).toBe("figures");
  });
});
