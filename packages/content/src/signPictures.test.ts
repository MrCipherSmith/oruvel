import { describe, expect, it } from "vitest";

import { compileSignPictures, loadSignPictures, rawSignPictures, SIGN_FORMS, SIGN_PICTURES, triangulate } from "./signPictures";

const raw = rawSignPictures as { signs: Record<string, Record<string, unknown>> } & Record<string, unknown>;

const areaOf = (points: readonly number[], triangles: readonly number[]): number => {
  let sum = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a = 0, b = 0, c = 0] = triangles.slice(i, i + 3);
    const at = (corner: number, axis: number): number => points[corner * 2 + axis] ?? 0;
    sum += Math.abs((at(b, 0) - at(a, 0)) * (at(c, 1) - at(a, 1)) - (at(c, 0) - at(a, 0)) * (at(b, 1) - at(a, 1))) / 2;
  }
  return sum;
};

describe("pictures of the signs over buildings", () => {
  it("cuts an outline with a notch into triangles that cover it once", () => {
    const notched = [0, 0, 4, 0, 4, 4, 2, 1, 0, 4];
    expect(triangulate(notched)).toHaveLength(9);
    expect(areaOf(notched, triangulate(notched))).toBeCloseTo(10);
    const other = [0, 4, 2, 1, 4, 4, 4, 0, 0, 0];
    expect(areaOf(other, triangulate(other))).toBeCloseTo(10);
  });

  it("have the tip of the pointer at the foot and the picture inside the face", () => {
    const { pictures, pointer, border } = loadSignPictures();
    for (const kind of SIGN_PICTURES) {
      for (const form of SIGN_FORMS) {
        const [edge, rim, face, ...drawn] = pictures[kind][form].shapes;
        const ys = (points: readonly number[] = []): number[] => points.filter((_, i) => i % 2 === 1);
        expect(Math.min(...ys(face?.points))).toBeCloseTo(0);
        expect(Math.max(...ys(edge?.points))).toBeCloseTo(1 + pointer + border);
        expect(rim?.slot).not.toBe(face?.slot);
        for (const shape of drawn) {
          for (let i = 0; i < shape.points.length; i += 2) {
            expect(Math.abs(shape.points[i] ?? 9)).toBeLessThan(0.5);
            expect(Math.abs((shape.points[i + 1] ?? 9) - pointer - 0.5)).toBeLessThan(0.5);
          }
        }
      }
    }
  });

  it("differ by more than their colours", () => {
    const { pictures } = loadSignPictures();
    const outlines = SIGN_PICTURES.flatMap((kind) => SIGN_FORMS.map((form) => JSON.stringify(pictures[kind][form].shapes.slice(3).map((shape) => shape.points))));
    expect(new Set(outlines).size).toBe(outlines.length);
  });

  it("refuse a missing note, a missing sign, an unknown shape and an outline that crosses itself", () => {
    const withFull = (full: unknown): unknown => ({ ...raw, signs: { ...raw.signs, noRoad: { ...raw.signs["noRoad"], full } } });
    expect(() => compileSignPictures({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileSignPictures({ ...raw, signs: { noHands: raw.signs["noHands"] } })).toThrow("noRoad");
    expect(() => compileSignPictures(withFull([{ blob: "accent_white" }]))).toThrow("blob");
    expect(() => compileSignPictures(withFull([{ poly: "accent_white", points: [[0, 0], [9, 9], [9, 0], [0, 9]] }]))).toThrow("cross");
  });
});
