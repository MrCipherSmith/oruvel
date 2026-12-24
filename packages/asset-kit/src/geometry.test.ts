import { describe, expect, it } from "vitest";
import { Soup, bounds, finalize, triangleCount } from "./geometry.js";
import { STYLE } from "./style.js";

describe("geometry kernel", () => {
  it("turns a quad into four shared vertices with one normal", () => {
    const soup = new Soup();
    soup.poly([[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], 3);
    const g = finalize(soup);
    expect(g.positions.length).toBe(12);
    expect(triangleCount(g)).toBe(2);
    expect(Array.from(g.normals)).toEqual([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
    expect(Array.from(g.slots)).toEqual([3, 3, 3, 3]);
  });

  it("keeps a hard edge between flat faces and shares normals inside a smooth group", () => {
    const flat = new Soup();
    flat.poly([[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], 0);
    flat.poly([[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], 0);
    expect(finalize(flat).positions.length / 3).toBe(8);

    const smooth = new Soup();
    const group = smooth.group();
    smooth.poly([[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], 0, group);
    smooth.poly([[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], 0, group);
    const g = finalize(smooth);
    expect(g.positions.length / 3).toBe(6);
    // The shared edge gets the average of up and +X.
    expect(g.normals[0]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(g.normals[1]).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it("snaps positions to the style grid and drops collapsed triangles", () => {
    const soup = new Soup();
    soup.poly([[0.00049, 0, 0], [0, 0, 1.00001], [1, 0, 1]], 0);
    soup.poly([[0, 0, 0], [0.0001, 0, 0], [0, 0.0001, 0]], 0);
    const g = finalize(soup);
    expect(triangleCount(g)).toBe(1);
    for (const v of g.positions) expect(Number.isInteger(v / STYLE.grid)).toBe(true);
    expect(g.positions[5]).toBe(1);
  });

  it("flips a face that looks away from where it should", () => {
    const soup = new Soup();
    soup.polyToward([[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [0, 1, 0], 0);
    expect(finalize(soup).normals[1]).toBe(1);
  });

  it("appends with an exact quarter turn, scale and offset", () => {
    const part = new Soup();
    part.poly([[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], 0);
    const soup = new Soup();
    soup.append(part, { at: [10, 2, 0], rotY: 90, scale: 2 });
    const b = bounds(finalize(soup).positions);
    // +Z turns towards +X, +X towards -Z.
    expect(b.min).toEqual([10, 2, -2]);
    expect(b.max).toEqual([12, 2, 0]);
    expect(() => soup.append(part, { scale: 0 })).toThrow();
  });

  it("gives every face a unit normal and is reproducible", () => {
    const build = () => {
      const soup = new Soup();
      const group = soup.group();
      soup.poly([[0.3, 0, 0.1], [0.2, 0.7, 0.9], [0.9, 0.4, 0.2]], 1, group);
      soup.poly([[0.3, 0, 0.1], [0.9, 0.4, 0.2], [0.5, -0.4, 0.4]], 2, group);
      return finalize(soup);
    };
    const a = build();
    const b = build();
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.normals)).toEqual(Array.from(b.normals));
    for (let i = 0; i < a.normals.length; i += 3) {
      expect(Math.hypot(a.normals[i] ?? 0, a.normals[i + 1] ?? 0, a.normals[i + 2] ?? 0)).toBeCloseTo(1, 5);
    }
  });
});
