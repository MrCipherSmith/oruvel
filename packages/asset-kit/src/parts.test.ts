import { describe, expect, it } from "vitest";
import { bounds, triangleCount, type Geometry } from "./geometry.js";
import { PALETTE, slotIndex } from "./palette.js";
import { PART_NAMES, getPart, partGeometry } from "./parts/index.js";
import { STYLE } from "./style.js";

function tris(g: Geometry): number {
  return triangleCount(g);
}

/** Calls fn with the three corner positions and the geometric normal of every triangle. */
function eachTriangle(g: Geometry, fn: (p: number[][], n: number[], slot: number) => void): void {
  for (let t = 0; t < g.indices.length; t += 3) {
    const p: number[][] = [];
    for (let v = 0; v < 3; v++) {
      const i = g.indices[t + v] ?? 0;
      p.push([g.positions[i * 3] ?? 0, g.positions[i * 3 + 1] ?? 0, g.positions[i * 3 + 2] ?? 0]);
    }
    const [a, b, c] = p as [number[], number[], number[]];
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const w = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
    fn(p, n, g.slots[g.indices[t] ?? 0] ?? 0);
  }
}

/** True when every triangle faces away from the point (cx, cy, cz). */
function facesOutwardFrom(g: Geometry, centre: number[]): boolean {
  let ok = true;
  eachTriangle(g, (p, n) => {
    const mid = [0, 1, 2].map((a) => (p[0]![a]! + p[1]![a]! + p[2]![a]!) / 3);
    const d = (mid[0]! - centre[0]!) * n[0]! + (mid[1]! - centre[1]!) * n[1]! + (mid[2]! - centre[2]!) * n[2]!;
    if (d <= 0) ok = false;
  });
  return ok;
}

function slotsUsed(g: Geometry): Set<number> {
  return new Set(Array.from(g.slots));
}

describe("every part", () => {
  it("includes the ten parts of the S2 definition", () => {
    for (const name of [
      "battered_wall", "flat_roof", "doorway", "awning", "stair", "storage_jar", "dome", "column", "palm", "reed_clump",
    ]) {
      expect(PART_NAMES).toContain(name);
    }
    expect(PART_NAMES.length).toBeGreaterThanOrEqual(10);
  });

  for (const name of PART_NAMES) {
    describe(name, () => {
      const g = partGeometry(name);

      it("builds a valid mesh with default params", () => {
        expect(tris(g)).toBeGreaterThan(0);
        expect(g.positions.length).toBe(g.normals.length);
        expect(g.slots.length).toBe(g.positions.length / 3);
        for (const i of g.indices) expect(i).toBeLessThan(g.slots.length);
        for (const s of g.slots) expect(s).toBeLessThan(PALETTE.length);
        for (const v of g.positions) expect(Number.isFinite(v)).toBe(true);
        for (let i = 0; i < g.normals.length; i += 3) {
          expect(Math.hypot(g.normals[i] ?? 0, g.normals[i + 1] ?? 0, g.normals[i + 2] ?? 0)).toBeCloseTo(1, 5);
        }
      });

      it("stands on the ground and has no face lying on the ground", () => {
        expect(bounds(g.positions).min[1]).toBe(0);
        eachTriangle(g, (p) => {
          expect(p[0]![1] === 0 && p[1]![1] === 0 && p[2]![1] === 0).toBe(false);
        });
      });

      it("is reproducible", () => {
        const again = partGeometry(name);
        expect(Array.from(again.positions)).toEqual(Array.from(g.positions));
        expect(Array.from(again.normals)).toEqual(Array.from(g.normals));
        expect(Array.from(again.indices)).toEqual(Array.from(g.indices));
        expect(Array.from(again.slots)).toEqual(Array.from(g.slots));
      });

      it("rejects unknown and out-of-range params and unknown colours", () => {
        const def = getPart(name);
        expect(() => partGeometry(name, { params: { no_such_param: 1 } })).toThrow(/has no param/);
        const first = Object.entries(def.params)[0];
        if (first !== undefined) {
          expect(() => partGeometry(name, { params: { [first[0]]: first[1].max + 1 } })).toThrow(/outside/);
        }
        const role = Object.keys(def.slots)[0] ?? "";
        expect(() => partGeometry(name, { slots: { [role]: "#FF00FF" as never } })).toThrow(/not a palette slot/);
        expect(() => partGeometry(name, { slots: { no_such_role: "lime_wash" } })).toThrow(/no colour role/);
      });
    });
  }
});

describe("battered_wall", () => {
  it("leans inwards by the batter on every side", () => {
    const g = partGeometry("battered_wall", { params: { w: 2, d: 1, h: 1, batter: 0.1, top: 1 } });
    expect(tris(g)).toBe(10);
    expect(bounds(g.positions).min).toEqual([-1, 0, -0.5]);
    let topMaxX = 0;
    for (let i = 0; i < g.positions.length; i += 3) {
      if (g.positions[i + 1] === 1) topMaxX = Math.max(topMaxX, g.positions[i] ?? 0);
    }
    expect(topMaxX).toBeCloseTo(0.9, 3);
    expect(facesOutwardFrom(g, [0, 0.5, 0])).toBe(true);
  });

  it("has no top by default and can carry a painted band", () => {
    expect(tris(partGeometry("battered_wall"))).toBe(8);
    const g = partGeometry("battered_wall", { params: { band: 0.1, bandAt: 0.4 }, slots: { band: "accent_madder" } });
    expect(tris(g)).toBe(24);
    expect(slotsUsed(g).has(slotIndex("accent_madder"))).toBe(true);
    expect(() => partGeometry("battered_wall", { params: { band: 0.3, bandAt: 0.7 } })).toThrow(/band/);
    expect(() => partGeometry("battered_wall", { params: { w: 0.1, h: 2, batter: 0.3 } })).toThrow(/minimum feature/);
  });
});

describe("flat_roof", () => {
  it("has a floor inside a parapet", () => {
    const g = partGeometry("flat_roof", { params: { w: 1, d: 2, slab: 0.06, parapet: 0.1, rim: 0.07 } });
    expect(tris(g)).toBe(26);
    const b = bounds(g.positions);
    expect(b.max[1]).toBeCloseTo(0.16, 2);
    expect([b.min[0], b.max[0], b.min[2], b.max[2]]).toEqual([-0.5, 0.5, -1, 1]);
    let floorUp = 0;
    eachTriangle(g, (p, n, slot) => {
      if (slot === slotIndex("mud_brick_light")) {
        expect(n[1]).toBeGreaterThan(0);
        expect(p[0]![1]).toBeCloseTo(0.06, 2);
        floorUp += 1;
      }
    });
    expect(floorUp).toBe(2);
  });

  it("is a plain slab without a parapet", () => {
    expect(tris(partGeometry("flat_roof", { params: { parapet: 0 } }))).toBe(10);
  });
});

describe("doorway", () => {
  it("is a frame around a dark recess that faces the front", () => {
    const g = partGeometry("doorway", { params: { w: 0.3, h: 0.5, depth: 0.1, frame: 0.07, lean: 0 } });
    expect(tris(g)).toBe(20);
    const b = bounds(g.positions);
    expect(b.min[2]).toBe(0);
    expect(b.max[2]).toBeCloseTo(0.1, 2);
    expect(b.max[0]).toBeCloseTo(0.22, 2);
    expect(b.max[1]).toBeCloseTo(0.57, 2);
    let dark = 0;
    eachTriangle(g, (p, n, slot) => {
      if (slot === slotIndex("opening_dark")) {
        dark += 1;
        expect(n[2]).toBeGreaterThan(0);
        expect(p[0]![2]).toBeCloseTo(0.025, 2);
      }
    });
    expect(dark).toBe(2);
  });

  it("leans its back with a battered wall", () => {
    const g = partGeometry("doorway", { params: { h: 0.5, frame: 0.07, lean: 0.1 } });
    expect(bounds(g.positions).min[2]).toBeCloseTo(-0.057, 2);
  });
});

describe("awning", () => {
  it("slopes down to the front and stands on two poles", () => {
    const g = partGeometry("awning", { params: { w: 0.8, d: 0.5, h: 0.6, drop: 0.1 } });
    expect(tris(g)).toBe(12 + 2 * 8);
    const b = bounds(g.positions);
    expect(b.max[1]).toBeCloseTo(0.6, 2);
    expect(b.min[2]).toBe(0);
    expect(b.max[2]).toBeCloseTo(0.5, 2);
  });

  it("can have no poles, four poles and coloured stripes", () => {
    expect(tris(partGeometry("awning", { params: { poles: 0 } }))).toBe(12);
    expect(tris(partGeometry("awning", { params: { poles: 4 } }))).toBe(12 + 4 * 8);
    expect(() => partGeometry("awning", { params: { poles: 3 } })).toThrow(/poles/);
    const g = partGeometry("awning", { params: { poles: 0, stripes: 4 }, slots: { cloth: "accent_saffron", stripe: "accent_white" } });
    expect(tris(g)).toBe(4 * 8 + 4);
    expect(slotsUsed(g)).toEqual(new Set([slotIndex("accent_saffron"), slotIndex("accent_white")]));
  });
});

describe("stair", () => {
  it("climbs towards +X in equal steps", () => {
    const g = partGeometry("stair", { params: { w: 0.3, rise: 0.8, run: 1, steps: 4 } });
    expect(tris(g)).toBe(4 * 8);
    const b = bounds(g.positions);
    expect(b.max[1]).toBeCloseTo(0.8, 2);
    expect([b.min[0], b.max[0]]).toEqual([-0.5, 0.5]);
    // The highest tread is at the +X end.
    let xAtTop = -1;
    for (let i = 0; i < g.positions.length; i += 3) {
      if ((g.positions[i + 1] ?? 0) > 0.79) xAtTop = Math.max(xAtTop, g.positions[i] ?? 0);
    }
    expect(xAtTop).toBe(0.5);
    expect(tris(partGeometry("stair", { params: { steps: 4, back: 1 } }))).toBe(4 * 8 + 2);
  });
});

describe("storage_jar", () => {
  it("is a smooth body with a dark mouth, no wider than its radius", () => {
    const g = partGeometry("storage_jar", { params: { r: 0.2, h: 0.4, segs: 8 } });
    expect(tris(g)).toBe(4 * 8 * 2 + 6);
    const b = bounds(g.positions);
    expect(b.max[0]).toBeLessThanOrEqual(0.2 + STYLE.grid);
    expect(b.max[1]).toBeCloseTo(0.4, 2);
    expect(slotsUsed(g).has(slotIndex("opening_dark"))).toBe(true);
    // Smooth: the body shares vertices between neighbouring faces (fewer than 4 per quad).
    expect(g.positions.length / 3).toBeLessThan(4 * 8 * 4);
  });
});

describe("toppled_jar", () => {
  it("lies on the ground with its dark mouth to the front", () => {
    const g = partGeometry("toppled_jar", { params: { r: 0.1, len: 0.26, segs: 8 } });
    const b = bounds(g.positions);
    expect(b.min[1]).toBeGreaterThanOrEqual(-STYLE.grid);
    expect(b.max[1]).toBeLessThanOrEqual(0.2 + STYLE.grid);
    expect(b.max[2] - b.min[2]).toBeCloseTo(0.26, 1);
    expect(slotsUsed(g).has(slotIndex("opening_dark"))).toBe(true);
  });
});

describe("dome", () => {
  it("closes at the top and faces outwards", () => {
    const g = partGeometry("dome", { params: { r: 0.5, h: 0.4, segs: 10, rings: 3 } });
    expect(tris(g)).toBe(10 * 2 * 2 + 10);
    expect(bounds(g.positions).max[1]).toBeCloseTo(0.4, 2);
    expect(facesOutwardFrom(g, [0, 0, 0])).toBe(true);
    // The top vertex is shared and its normal points up.
    let found = false;
    for (let i = 0; i < g.positions.length; i += 3) {
      if ((g.positions[i + 1] ?? 0) > 0.399) {
        found = true;
        expect(g.normals[i + 1]).toBeGreaterThan(0.99);
      }
    }
    expect(found).toBe(true);
  });
});

describe("column", () => {
  it("has a plinth, a tapered shaft and a capital", () => {
    const g = partGeometry("column", { params: { r: 0.1, h: 1, taper: 0.8, segs: 8 } });
    expect(tris(g)).toBe(10 + 16 + 10);
    const b = bounds(g.positions);
    expect(b.max[1]).toBe(1);
    expect(b.max[0]).toBeCloseTo(0.13, 2);
    expect(slotsUsed(g).size).toBe(2);
    expect(() => partGeometry("column", { params: { h: 0.1 } })).toThrow(/no shaft/);
  });
});

describe("palm", () => {
  it("changes with the seed and stays inside its reach", () => {
    const a = partGeometry("palm", { seed: 1 });
    const b = partGeometry("palm", { seed: 2 });
    expect(tris(a)).toBe(30 + 3 + 7 * 6);
    expect(Array.from(a.positions)).not.toEqual(Array.from(b.positions));
    const box = bounds(a.positions);
    const reach = 0.42 + 0.08 + 0.01;
    expect(Math.max(box.max[0], -box.min[0], box.max[2], -box.min[2])).toBeLessThanOrEqual(reach);
    expect(box.max[1]).toBeGreaterThan(1.1);
    expect(slotsUsed(a).size).toBe(3);
  });
});

describe("reed_clump", () => {
  it("changes with the seed and stays inside its radius plus the lean", () => {
    const a = partGeometry("reed_clump", { seed: 1, params: { r: 0.2, h: 0.5, blades: 7 } });
    const b = partGeometry("reed_clump", { seed: 9, params: { r: 0.2, h: 0.5, blades: 7 } });
    expect(tris(a)).toBe(7 * 9);
    expect(Array.from(a.positions)).not.toEqual(Array.from(b.positions));
    const box = bounds(a.positions);
    expect(box.max[1]).toBeLessThanOrEqual(0.5);
    expect(Math.max(box.max[0], -box.min[0], box.max[2], -box.min[2])).toBeLessThanOrEqual(0.2 + 0.5 * 0.2);
    expect(slotsUsed(a).size).toBe(2);
  });
});

describe("supporting parts", () => {
  it("block is a closed box without a bottom", () => {
    const g = partGeometry("block", { params: { w: 1, d: 2, h: 0.5 } });
    expect(tris(g)).toBe(10);
    expect(facesOutwardFrom(g, [0, 0.25, 0])).toBe(true);
  });

  it("stepped_block steps in on the chosen sides", () => {
    const all = partGeometry("stepped_block", { params: { w: 2, d: 2, h: 0.9, steps: 3, inset: 0.2 } });
    expect(tris(all)).toBe(3 * 8 + 2 * 8 + 2);
    const face = partGeometry("stepped_block", { params: { w: 2, d: 2, h: 0.9, steps: 3, inset: 0.2, backFlush: 1, sideFlush: 1 } });
    // Only the front ledges remain; the collapsed ledge faces are dropped.
    expect(tris(face)).toBe(3 * 8 + 2 * 2 + 2);
    expect(bounds(face.positions).min[2]).toBe(-1);
  });

  it("ramp, block_stack, ring_wall and frame build what their params say", () => {
    expect(tris(partGeometry("ramp"))).toBe(4);
    expect(tris(partGeometry("block_stack", { params: { nx: 2, nz: 2, layers: 2, missing: 0 } }))).toBe(8 * 8 + 4 * 2);
    expect(tris(partGeometry("block_stack", { params: { nx: 2, nz: 2, layers: 2, missing: 1 } }))).toBe(7 * 8 + 4 * 2);
    const ring = partGeometry("ring_wall", { params: { segs: 8 } });
    expect(tris(ring)).toBe(8 * 2 * 3 + 6);
    expect(slotsUsed(ring).has(slotIndex("river_clear"))).toBe(true);
    expect(tris(partGeometry("frame"))).toBe(8 + 8 + 10);
    expect(tris(partGeometry("frame", { params: { hang: 0.3 } }))).toBe(8 + 8 + 10 + 8);
  });
});

describe("ground parts", () => {
  it("path_tile draws a track that faces up, a verge and sides, and leaves arm ends open", () => {
    const cross = partGeometry("path_tile", { params: { pz: 1, px: 1, nz: 1, nx: 1 } });
    // 16 outline points: a fan of 16, and a verge quad and a side quad on each of the 12 closed edges.
    expect(tris(cross)).toBe(16 + 12 * 2 + 12 * 2);
    const straight = partGeometry("path_tile");
    expect(tris(straight)).toBe(4 + 2 * 2 + 2 * 2);
    const b = bounds(straight.positions);
    expect([b.min[2], b.max[2], b.max[0], b.max[1]]).toEqual([-0.5, 0.5, 0.33984375, 0.0400390625]);
    eachTriangle(cross, (p, n, slot) => {
      if (slot !== slotIndex("mud_brick_dark")) expect(n[1]).toBeGreaterThan(0);
      // No face stands on a tile edge: a neighbour's arm continues there.
      const onEdge = (axis: number): boolean => p.every((q) => Math.abs(q[axis]!) === 0.5);
      expect(onEdge(0) || onEdge(2)).toBe(false);
    });
    expect(slotsUsed(cross).size).toBe(3);
    expect(() => partGeometry("path_tile", { params: { w: 0.9, fillet: 0.1 } })).toThrow(/do not fit/);

    // Pieces join: every arm meets its tile edge in the same points, whatever the piece.
    const onEdge = (g: Geometry, axis: 0 | 2, at: number): string[] => {
      const found = new Set<string>();
      for (let i = 0; i < g.positions.length; i += 3) {
        if (g.positions[i + axis] === at) found.add(`${g.positions[i + (axis === 0 ? 2 : 0)]},${g.positions[i + 1]}`);
      }
      return [...found].sort();
    };
    const end = partGeometry("path_tile", { params: { pz: 1, nz: 0 } });
    const corner = partGeometry("path_tile", { params: { pz: 1, px: 1, nz: 0 } });
    const profile = onEdge(straight, 2, 0.5);
    expect(profile.length).toBe(6);
    for (const [g, axis, at] of [
      [straight, 2, -0.5], [end, 2, 0.5], [corner, 2, 0.5], [corner, 0, 0.5], [cross, 0, -0.5], [cross, 2, -0.5],
    ] as const) {
      expect(onEdge(g, axis, at)).toEqual(profile);
    }
  });

  it("ridge_rows spaces rows evenly so that tiles join, and cuts them into pieces", () => {
    const g = partGeometry("ridge_rows", { params: { rows: 5, base: 0.2, top: 0.06, h: 0.05, ends: 0 } });
    expect(tris(g)).toBe(5 * 6);
    const b = bounds(g.positions);
    expect([b.min[0], b.max[0], b.min[2], b.max[2]]).toEqual([-0.5, 0.5, -0.5, 0.5]);
    expect(tris(partGeometry("ridge_rows", { params: { rows: 2, ends: 1 } }))).toBe(2 * 10);
    expect(tris(partGeometry("ridge_rows", { params: { rows: 2, top: 0, ends: 1 } }))).toBe(2 * 6);
    const cut = partGeometry("ridge_rows", { params: { rows: 1, segs: 2, gap: 0.1, ends: 0 } });
    expect(tris(cut)).toBe(2 * 10);
    // Half a gap at each end of the row, so that the gaps repeat across tiles.
    expect(bounds(cut.positions).max[0]).toBeCloseTo(0.45, 3);
    expect(() => partGeometry("ridge_rows", { params: { rows: 10, base: 0.2 } })).toThrow(/overlap/);
  });

  it("rock and rubble change with the seed and stay inside their size", () => {
    const a = partGeometry("rock", { seed: 1 });
    const b = partGeometry("rock", { seed: 2 });
    expect(tris(a)).toBe(6 * 5);
    expect(Array.from(a.positions)).not.toEqual(Array.from(b.positions));
    const box = bounds(a.positions);
    expect(Math.max(box.max[0], -box.min[0], box.max[2], -box.min[2])).toBeLessThanOrEqual(0.3);
    expect(box.max[1]).toBeLessThanOrEqual(0.3);
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = partGeometry("rubble", { seed, params: { w: 0.9, d: 0.5, count: 9, size: 0.18, h: 0.1 } });
      expect(tris(r)).toBe(9 * 10);
      const rb = bounds(r.positions);
      expect(Math.max(rb.max[0], -rb.min[0])).toBeLessThanOrEqual(0.45 + STYLE.grid);
      expect(Math.max(rb.max[2], -rb.min[2])).toBeLessThanOrEqual(0.25 + STYLE.grid);
      expect(rb.max[1]).toBeLessThanOrEqual(0.1 * 1.5 * 1.45 + STYLE.grid);
    }
    expect(() => partGeometry("rubble", { params: { w: 0.2, size: 0.3 } })).toThrow(/too large/);
  });
});

describe("town parts", () => {
  it("paved_tile takes the place of a path_tile: the same bounds, slabs a little out of the bed and clear of the tile edge", () => {
    for (const arms of [{ pz: 0, px: 0, nz: 0, nx: 0 }, { pz: 1, px: 0, nz: 0, nx: 0 }, { pz: 1, px: 1, nz: 0, nx: 0 }, { pz: 1, px: 1, nz: 1, nx: 1 }]) {
      const dirt = bounds(partGeometry("path_tile", { params: arms }).positions);
      const paved = partGeometry("paved_tile", { params: arms });
      const box = bounds(paved.positions);
      for (const axis of [0, 2] as const) {
        expect(box.min[axis]).toBeCloseTo(dirt.min[axis], 6);
        expect(box.max[axis]).toBeCloseTo(dirt.max[axis], 6);
      }
      const bed = dirt.max[1];
      expect(box.max[1]).toBeGreaterThan(bed);
      for (let i = 0; i < paved.positions.length; i += 3) {
        if ((paved.positions[i + 1] ?? 0) <= bed + 1e-6) continue;
        expect(Math.max(Math.abs(paved.positions[i] ?? 1), Math.abs(paved.positions[i + 2] ?? 1))).toBeLessThan(0.5 - 1e-3);
      }
    }
  });

  it("refuses what would hang below the ground", () => {
    expect(() => partGeometry("cord_rack", { params: { h: 0.6, len: 0.7 } })).toThrow(/below the ground/);
    expect(() => partGeometry("balance", { params: { h: 0.4, drop: 0.46 } })).toThrow(/below the ground/);
    expect(() => partGeometry("pennant", { params: { h: 0.5, len: 0.8 } })).toThrow(/longer than the pole/);
  });
});

describe("silo and ridge_roof", () => {
  it("silo is a drum under a dome with a lid, as tall as asked", () => {
    const g = partGeometry("silo", { params: { r: 0.4, h: 1, segs: 10, rings: 3 } });
    expect(tris(g)).toBe(10 * 2 + 10 * 2 * 3 + 10 * 2 + 8);
    const b = bounds(g.positions);
    expect(b.max[1]).toBe(1);
    expect(b.max[0]).toBeLessThanOrEqual(0.4 + STYLE.grid);
    expect(slotsUsed(g).size).toBe(3);
    expect(facesOutwardFrom(g, [0, 0.3, 0])).toBe(true);
    const closed = partGeometry("silo", { params: { lid: 0 } });
    expect(slotsUsed(closed).size).toBe(2);
    expect(bounds(closed.positions).max[1]).toBe(1);
  });

  it("ridge_roof is an A-frame with a dark opening in the front gable", () => {
    const g = partGeometry("ridge_roof", { params: { w: 1, d: 1, h: 0.5, courses: 2, pole: 0 } });
    // Two slopes of two bands, a back gable, and a front gable in three pieces around the opening.
    expect(tris(g)).toBe(8 + 1 + 1 + 1 + 3 + 2);
    const b = bounds(g.positions);
    expect([b.min[0], b.max[0], b.min[2], b.max[2], b.max[1]]).toEqual([-0.5, 0.5, -0.5, 0.5, 0.5]);
    let dark = 0;
    eachTriangle(g, (p, n, slot) => {
      if (slot === slotIndex("opening_dark")) {
        dark += 1;
        expect(n[2]).toBeGreaterThan(0);
        expect(p[0]![2]).toBe(0.5);
      }
    });
    expect(dark).toBe(2);
    expect(facesOutwardFrom(g, [0, 0.1, 0])).toBe(true);
    const walled = partGeometry("ridge_roof", { params: { eave: 0.3, door: 0, pole: 0.06, over: 0.1 } });
    expect(bounds(walled.positions).max[1]).toBeCloseTo(0.3 + 0.5 + 0.03, 2);
    expect(bounds(walled.positions).max[2]).toBeCloseTo(0.45 + 0.1, 2);
    expect(() => partGeometry("ridge_roof", { params: { door: 0.7 } })).toThrow(/does not fit/);
  });
});

describe("reed_clump mass", () => {
  it("can stand in a tuft and have thicker blades, without changing the default clump", () => {
    const plain = partGeometry("reed_clump", { seed: 4 });
    const again = partGeometry("reed_clump", { seed: 4, params: { blade: 0.035, tuft: 0 } });
    expect(Array.from(again.positions)).toEqual(Array.from(plain.positions));
    const massed = partGeometry("reed_clump", { seed: 4, params: { blade: 0.055, tuft: 0.14 } });
    expect(tris(massed)).toBe(tris(plain) + 6 * 2 + 4);
    expect(slotsUsed(massed).has(slotIndex("marsh_olive"))).toBe(true);
    expect(() => partGeometry("reed_clump", { params: { r: 0.08, blade: 0.08 } })).toThrow(/too thick/);
    expect(() => partGeometry("reed_clump", { params: { h: 0.2, tuft: 0.3 } })).toThrow(/tuft/);
  });
});

describe("figure", () => {
  it("is a person of walker height by default, facing +Z, with the headwear colour on top", () => {
    const g = partGeometry("figure", { slots: { headwear: "accent_madder" } });
    const box = bounds(g.positions);
    expect(box.max[1]).toBeCloseTo(STYLE.walkerHeight, 3);
    expect(box.max[0]).toBeCloseTo(-box.min[0], 3);
    let top = -1;
    eachTriangle(g, (p, n, slot) => {
      if (p.every((v) => Math.abs(v[1]! - box.max[1]) < 1e-6) && n[1]! > 0) top = slot;
    });
    expect(top).toBe(slotIndex("accent_madder"));
    // The flap of the headcloth hangs behind the head: the figure faces +Z.
    let flapBack = 0;
    eachTriangle(g, (p, _n, slot) => {
      if (slot === slotIndex("accent_madder")) flapBack = Math.min(flapBack, ...p.map((v) => v[2]!));
    });
    expect(flapBack).toBeLessThan(box.min[2] + 1e-6);
    expect(tris(g)).toBeLessThan(120);
  });

  it("changes dress, arms and headwear by its params", () => {
    const tunic = partGeometry("figure");
    const robe = partGeometry("figure", { params: { robe: 2 } });
    expect(tris(robe)).toBe(tris(tunic) - 2 * 8);
    const kilt = partGeometry("figure", { params: { robe: 0 } });
    expect(tris(kilt)).toBe(tris(tunic));
    const forward = bounds(partGeometry("figure", { params: { armR: 1, armL: 1 } }).positions);
    expect(forward.max[2]).toBeCloseTo(0.2, 3);
    const raised = bounds(partGeometry("figure", { params: { armR: 2, head: 0 } }).positions);
    expect(raised.max[1]).toBeGreaterThan(STYLE.walkerHeight);
    expect(raised.min[0]).toBeLessThan(-raised.max[0] + 1e-6);
    const hat = partGeometry("figure", { params: { head: 2 }, slots: { headwear: "reed_dry" } });
    expect(bounds(hat.positions).max[1]).toBeCloseTo(1.1 * STYLE.walkerHeight, 2);
    expect(bounds(hat.positions).max[0]).toBeGreaterThan(0.15);
    const sash = partGeometry("figure", { params: { sash: 1 }, slots: { sash: "accent_saffron" } });
    expect(slotsUsed(sash).has(slotIndex("accent_saffron"))).toBe(true);
    expect(slotsUsed(tunic).has(slotIndex("reed_dark"))).toBe(false);
  });

  it("keeps a child's limbs at the minimum feature size", () => {
    const child = partGeometry("figure", { params: { h: 0.29 } });
    expect(bounds(child.positions).max[1]).toBeCloseTo(0.29, 3);
    let thinnest = Infinity;
    eachTriangle(child, (p, n) => {
      // Width of the faces that look along +Z: leg and arm fronts.
      if (n[2]! > 0 && Math.abs(n[0]!) < 1e-9 && Math.abs(n[1]!) < 1e-9) {
        const xs = p.map((v) => v[0]!);
        thinnest = Math.min(thinnest, Math.max(...xs) - Math.min(...xs));
      }
    });
    expect(thinnest).toBeGreaterThanOrEqual(STYLE.minFeature - STYLE.grid);
  });
});

describe("carried things", () => {
  it("rod rises from the origin and leans towards +Z with level ends", () => {
    const upright = bounds(partGeometry("rod", { params: { len: 0.8, t: 0.04 } }).positions);
    expect([upright.max[1], upright.max[2] - upright.min[2]].map((v) => Math.round(v * 100))).toEqual([80, 4]);
    const leaning = partGeometry("rod", { params: { len: 0.5, t: 0.04, tilt: 60 } });
    const box = bounds(leaning.positions);
    expect(box.max[1]).toBeCloseTo(0.25, 2);
    expect(box.max[2]).toBeCloseTo(0.5 * Math.sin(Math.PI / 3) + 0.04, 2);
    expect(tris(leaning)).toBe(10);
    expect(() => partGeometry("rod", { params: { tilt: 80 } })).toThrow(/outside/);
  });

  it("basket, sack and sheaf are round, as tall and wide as asked, and show their load", () => {
    const basket = partGeometry("basket", { params: { r: 0.1, h: 0.08, segs: 6 }, slots: { load: "river_clear" } });
    expect(tris(basket)).toBe(12 + 12 + 4);
    expect(bounds(basket.positions).max[1]).toBeCloseTo(0.08, 3);
    expect(slotsUsed(basket)).toEqual(new Set([slotIndex("reed_dry"), slotIndex("reed_dark"), slotIndex("river_clear")]));
    expect(() => partGeometry("basket", { params: { r: 0.05, rim: 0.04 } })).toThrow(/minimum feature/);

    const tied = partGeometry("sack", { params: { r: 0.1, h: 0.2 } });
    const open = partGeometry("sack", { params: { r: 0.1, h: 0.2, open: 1 } });
    expect(bounds(tied.positions).max[1]).toBeCloseTo(0.2, 3);
    expect(bounds(open.positions).max[1]).toBeCloseTo(0.224, 3);
    expect(slotsUsed(tied).has(slotIndex("crop_gold"))).toBe(false);
    expect(slotsUsed(open).has(slotIndex("crop_gold"))).toBe(true);
    expect(Math.max(...Array.from(tied.positions).filter((_, i) => i % 3 === 0))).toBeLessThanOrEqual(0.1 + STYLE.grid);

    const sheaf = partGeometry("sheaf", { params: { r: 0.1, h: 0.4 } });
    expect(bounds(sheaf.positions).max[1]).toBeCloseTo(0.4, 3);
    expect(slotsUsed(sheaf)).toEqual(new Set([slotIndex("reed_dry"), slotIndex("reed_dark"), slotIndex("crop_gold")]));
  });

  it("hand_cart stands on two wheels with its handles towards -Z", () => {
    const g = partGeometry("hand_cart", { params: { w: 0.28, l: 0.34, bed: 0.2, wheel: 0.1, board: 0.05, handle: 0.16, t: 0.04 } });
    const box = bounds(g.positions);
    expect(box.min[1]).toBe(0);
    expect(box.max[1]).toBeCloseTo(0.25, 3);
    expect(box.max[0]).toBeCloseTo(0.14 + 0.04, 3);
    expect(box.max[2]).toBeCloseTo(0.17, 3);
    expect(box.min[2]).toBeCloseTo(-0.17 - 0.16, 3);
    // Only wheel corners touch the ground.
    eachTriangle(g, (p, _n, slot) => {
      if (p.some((v) => v[1] === 0)) expect(slot).toBe(slotIndex("wood_dark"));
    });
    const flat = partGeometry("hand_cart", { params: { board: 0, handle: 0 } });
    // Two side boards; a front board and two handles without the ends that lie flat against other wood.
    expect(tris(g) - tris(flat)).toBe(2 * 10 + 6 + 2 * 8);
    expect(() => partGeometry("hand_cart", { params: { bed: 0.08, t: 0.05 } })).toThrow(/too low/);
  });
});

/** Triangles of a mesh whose three corners all use one palette slot. */
function trisOf(g: Geometry, slot: Parameters<typeof slotIndex>[0]): number {
  let n = 0;
  for (let i = 0; i < g.indices.length; i += 3) if (g.slots[g.indices[i] ?? 0] === slotIndex(slot)) n += 1;
  return n;
}

describe("river trade parts", () => {
  it("trough is a rectangular rim around a lower surface", () => {
    const g = partGeometry("trough", { params: { w: 0.8, d: 0.5, h: 0.2, t: 0.07, fill: 0.14 } });
    expect(tris(g)).toBe(8 + 8 + 8 + 2);
    const b = bounds(g.positions);
    expect([b.min[0], b.max[0], b.min[2], b.max[2], b.max[1]].map((v) => Math.round(v * 1000))).toEqual([-400, 400, -250, 250, 200]);
    let water = 0;
    eachTriangle(g, (p, n, slot) => {
      if (slot !== slotIndex("river_clear")) return;
      expect(n[1]).toBeGreaterThan(0);
      expect(p[0]![1]).toBeCloseTo(0.14, 2);
      water += 1;
    });
    expect(water).toBe(2);
    expect(tris(partGeometry("trough", { params: { h: 0.2, fill: 0.2 } }))).toBe(8 + 8 + 2);
    expect(() => partGeometry("trough", { params: { h: 0.1, fill: 0.2 } })).toThrow(/above the rim/);
    expect(() => partGeometry("trough", { params: { w: 0.16, t: 0.07 } })).toThrow(/minimum feature/);
  });

  it("sweep balances a beam on a post, with the bucket under its high end", () => {
    const g = partGeometry("sweep", { params: { post: 0.8, beam: 1, back: 0.25, tilt: 30, t: 0.05, line: 0.6, bucket: 0.08, weight: 0.16 } });
    const b = bounds(g.positions);
    expect(b.min[1]).toBe(0);
    expect(b.max[1]).toBeCloseTo(0.8 + 0.75 * 0.5 + 0.025 / Math.cos(Math.PI / 6), 2);
    expect(b.max[2]).toBeCloseTo(0.75 * Math.cos(Math.PI / 6) - 0.02 + 0.08 * Math.sin(Math.PI / 3), 2);
    expect(b.min[2]).toBeCloseTo(-0.25 * Math.cos(Math.PI / 6) - 0.08, 2);
    // The water in the bucket lies under the high end, above the ground.
    eachTriangle(g, (p, n, slot) => {
      if (slot !== slotIndex("river_clear")) return;
      expect(n[1]).toBeGreaterThan(0);
      expect(p[0]![1]).toBeGreaterThan(0.4);
      expect(p[0]![2]).toBeGreaterThan(0.5);
    });
    expect(slotsUsed(g).has(slotIndex("river_clear"))).toBe(true);
    expect(() => partGeometry("sweep", { params: { post: 0.7, line: 2 } })).toThrow(/bucket would hang below/);
    expect(() => partGeometry("sweep", { params: { post: 0.3, tilt: 45, weight: 0.4, line: 0.1 } })).toThrow(/weight would hang below/);
  });

  it("yoke hangs a jar from each end of a pole, on a stand or carried", () => {
    const params = { w: 0.6, h: 0.44, t: 0.045, jar: 0.085, jarH: 0.2, drop: 0.06, segs: 6 };
    const stand = partGeometry("yoke", { params: { ...params, posts: 1 } });
    const carried = partGeometry("yoke", { params: { ...params, posts: 0 } });
    expect(tris(stand) - tris(carried)).toBe(2 * 8);
    const b = bounds(stand.positions);
    expect(b.max[1]).toBeCloseTo(0.44, 3);
    // The jars hang just inside the ends of the pole and reach a little past them.
    expect(b.max[0]).toBeCloseTo(0.3 - 0.045 + 0.085, 3);
    expect(b.min[0]).toBeCloseTo(-b.max[0], 6);
    // Only the posts reach the ground; the jars hang clear of it.
    eachTriangle(stand, (p, _n, slot) => {
      if (p.some((v) => v[1] === 0)) expect(slot).toBe(slotIndex("wood_dark"));
    });
    // A carried yoke with no slack stands on its jars.
    const low = partGeometry("yoke", { params: { ...params, h: 0.305, posts: 0 } });
    expect(bounds(low.positions).min[1]).toBe(0);
    let jars = 0;
    eachTriangle(low, (p, _n, slot) => {
      if (slot === slotIndex("opening_dark")) jars += 1;
      if (p.some((v) => v[1] === 0)) expect(slot).toBe(slotIndex("terracotta"));
    });
    expect(jars).toBe(2 * 4);
    expect(() => partGeometry("yoke", { params: { ...params, h: 0.2 } })).toThrow(/below the ground/);
    expect(() => partGeometry("yoke", { params: { ...params, w: 0.25 } })).toThrow(/too short/);
  });

  it("reed_stook is as tall as asked and no wider than its foot", () => {
    const b = bounds(partGeometry("reed_stook", { params: { r: 0.25, h: 1 } }).positions);
    expect(b.max[1]).toBeCloseTo(1, 3);
    expect(b.max[0]).toBeCloseTo(0.25, 3);
  });

  it("reed_stack piles one bundle fewer on each layer", () => {
    const count = (base: number, layers: number): number => tris(partGeometry("reed_stack", { params: { base, layers } }));
    const one = count(1, 1);
    expect(count(3, 2)).toBe(5 * one);
    expect(count(3, 3)).toBe(6 * one);
    expect(() => count(2, 3)).toThrow(/more layers/);
  });

  it("woven_basket can be open, lidded or unfinished", () => {
    const top = (params: Record<string, number>): number => bounds(partGeometry("woven_basket", { params: { h: 0.3, ...params } }).positions).max[1];
    expect(top({})).toBeCloseTo(0.3, 3);
    expect(top({ lid: 0.1 })).toBeCloseTo(0.4, 3);
    expect(top({ stakes: 0.5 })).toBeCloseTo(0.8, 3);
    expect(trisOf(partGeometry("woven_basket", { params: { lid: 0.1 } }), "opening_dark")).toBe(0);
    expect(() => top({ lid: 0.1, stakes: 0.5 })).toThrow(/no lid/);
  });

  it("cut_bank stays inside its size, is highest at the peak and leaves the front open", () => {
    for (const seed of [1, 2, 3]) {
      const g = partGeometry("cut_bank", { seed, params: { w: 1.8, d: 1.6, h: 0.8, rough: 0.3 } });
      const b = bounds(g.positions);
      expect(b.min[0]).toBeGreaterThanOrEqual(-0.9);
      expect(b.max[0]).toBeLessThanOrEqual(0.9);
      expect(b.min[2]).toBeGreaterThanOrEqual(-0.8);
      expect(b.max[2]).toBeLessThanOrEqual(0.8);
      expect(b.max[1]).toBeLessThanOrEqual(0.8);
      let highest: readonly [number, number] = [0, 0];
      let y = 0;
      for (let i = 0; i < g.positions.length; i += 3) {
        const [px, py, pz] = [g.positions[i] ?? 0, g.positions[i + 1] ?? 0, g.positions[i + 2] ?? 0];
        // Nothing stands in the opening straight ahead.
        if (Math.abs(px) < 0.2) expect(pz).toBeLessThan(0);
        if (py > y) [y, highest] = [py, [px, pz]];
      }
      expect(highest[1]).toBeLessThan(0.2);
    }
    expect(() => partGeometry("cut_bank", { params: { h: 0.3, low: 0.5 } })).toThrow(/least height/);
  });
});
