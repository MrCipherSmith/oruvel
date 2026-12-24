import { afterEach, describe, expect, it, vi } from "vitest";

import { loadKitModels, readKitModel } from "./kitModel";
import { planValley } from "./valleyPlan";

/** A model file of one triangle: places and normals as floats, colours as bytes, as the format allows. */
function modelFile(): ArrayBuffer {
  const json = JSON.stringify({
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 0, byteOffset: 12, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: 5121, count: 3, type: "VEC4", normalized: true },
      { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" },
    ],
    bufferViews: [{ byteOffset: 0, byteLength: 72, byteStride: 24 }, { byteOffset: 72, byteLength: 12 }, { byteOffset: 84, byteLength: 6 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3 }] }],
  });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4, " "));
  const file = new ArrayBuffer(20 + text.length + 8 + 92);
  const view = new DataView(file);
  view.setUint32(12, text.length, true);
  new Uint8Array(file).set(text, 20);
  const start = 20 + text.length + 8;
  [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0].forEach((value, i) => view.setFloat32(start + i * 4, value, true));
  [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255].forEach((value, i) => view.setUint8(start + 72 + i, value));
  [2, 1, 0].forEach((value, i) => view.setUint16(start + 84 + i * 2, value, true));
  return file;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the kit's models in the title's picture", () => {
  it("are read through the file's accessors", () => {
    const { vertices, indices } = readKitModel(modelFile());
    expect([...indices]).toEqual([2, 1, 0]);
    expect([...vertices.slice(9, 18)]).toEqual([1, 0, 0, 0, 1, 0, 0, 1, 0]);
  });

  it("are left out one by one when they do not come, and missed only when none does", async () => {
    vi.stubGlobal("fetch", (url: string) => Promise.resolve(url === "kit/here.glb" ? new Response(modelFile()) : new Response("", { status: 404 })));
    expect([...(await loadKitModels(["here", "gone", "here"], "kit/")).keys()]).toEqual(["here"]);
    await expect(loadKitModels(["gone"], "kit/")).rejects.toThrow(/404/);
  });

  it("are asked for by names the kit has recipes for", () => {
    const recipes = Object.keys(import.meta.glob("../../../../../assets/recipes/**/*.json", { query: "?raw", import: "default", eager: true })).map((path) => path.split("/recipes/")[1]?.replace(".json", "") ?? "");
    expect(recipes).toContain("buildings/well");
    const plan = planValley();
    const left = planValley("leftEvening");
    const names = new Set([...plan.things, ...left.things].map((thing) => thing.model));
    // A recipe with variants builds one file for each: "house_lot" gives "house_lot_tier2".
    for (const name of names) expect(recipes.some((recipe) => name === recipe || name.startsWith(`${recipe}_`)), name).toBe(true);
    expect(planValley()).toEqual(plan);
  });

  it("show one light and one family on the evening after a town was left, on the same ground", () => {
    const left = planValley("leftEvening");
    expect(left.things).toHaveLength(planValley().things.length);
    expect(left.things.filter((thing) => thing.light > 0)).toHaveLength(1);
    expect(left.walks.map((walk) => walk.walker)).toEqual(["leaving_family"]);
    expect(planValley("leftEvening")).toEqual(left);
  });
});
