import { describe, expect, it } from "vitest";
import { civicSpan, distanceTo, lotStrips, overlaps, parentStreet, rankSites, streetPath, streetPaths } from "./layout";
import type { Ground, SiteRules } from "./layout";

const rules: SiteRules = {
  rowMin: 0, rowMax: 100, plainDepth: 6, plainHalfWidth: 2, pointsPerPlainTile: 2, pointsPerRoadTile: 3,
  streetLength: 10, homesWithin: 6, civicColumns: 2, offsets: [0, 6], lotsWanted: 12,
};

/** Columns 0..7 are floodplain that every flood reaches, the rest is dry; `wetRows` are plain right across. */
function ground(height: number, wetRows: readonly number[] = []): Ground {
  const width = 30;
  const dry = new Uint8Array(width * height);
  const plain = new Uint8Array(width * height);
  const reached = new Int32Array(width * height).fill(1000);
  for (let t = 0; t < dry.length; t++) {
    const wet = t % width < 8 || wetRows.includes(Math.trunc(t / width));
    (wet ? plain : dry)[t] = 1;
  }
  return { width, height, dry, plain, lot: dry, watered: dry, reached };
}

const site = { row: 10, edge: 8, x0: 8, x1: 21, score: 0, lots: 0 };

describe("site choice", () => {
  it("starts the street on the first dry column beside the plain and prefers the row nearest to the entry", () => {
    const sites = rankSites(ground(30), 25, 0, rules);
    expect(sites[0]).toMatchObject({ row: 2, x0: 8, x1: 17, lots: 12 });
  });

  it("puts ground without room for all the lots behind ground that has it", () => {
    // Row 9 is under the plain: only rows from 12 on have both streets on dry ground, or rows whose streets miss it.
    const sites = rankSites(ground(30, [9]), 25, 0, rules);
    const best = sites[0];
    expect(best?.lots).toBe(12);
    expect(sites.at(-1)?.lots).toBeLessThan(12);
  });

  it("begins the homes where the ground is level, and the main street still at the plain", () => {
    // Columns 8..11 climb in bands one tile wide: no 2x2 lot stands on them.
    const base = ground(30);
    const lot = Uint8Array.from(base.dry, (v, t) => (v === 1 && t % base.width >= 12 ? 1 : 0));
    const site = rankSites({ ...base, lot }, 25, 0, rules)[0];
    expect(site).toMatchObject({ edge: 8, x0: 11, x1: 20, lots: 12 });
  });

  it("does not count level lots that no well can serve", () => {
    const base = ground(30);
    const watered = Uint8Array.from(base.dry, (_, t) => (t % base.width <= 12 ? 1 : 0));
    // Columns 9..12 hold two lots on each side of both streets, the other half of the street none.
    expect(rankSites({ ...base, watered }, 25, 0, rules)[0]?.lots).toBeLessThan(12);
  });

  it("finds nothing where no street fits", () => {
    expect(rankSites(ground(4), 25, 0, rules)).toEqual([]);
  });
});

describe("streets and strips", () => {
  it("keeps the civic columns and the end columns free of lots", () => {
    const [c0, c1] = civicSpan(site, 2);
    expect(c1 - c0).toBe(1);
    for (const strip of lotStrips(site, 0, 2)) {
      expect(strip.x0).toBeGreaterThan(site.x0);
      expect(strip.x1).toBeLessThan(site.x1);
      expect(overlaps(strip, { x0: c0, y0: 0, x1: c1, y1: 99 })).toBe(false);
      expect((strip.x1 - strip.x0 + 1) % 2).toBe(0);
    }
  });

  it.each([[0, 6], [0, -6], [6, 12]])("draws the street from %i to %i as an unbroken path that ends where it can join", (from, to) => {
    const path = streetPath(site, from, to);
    for (let i = 2; i < path.length; i += 2) {
      expect(Math.abs((path[i] as number) - (path[i - 2] as number)) + Math.abs((path[i + 1] as number) - (path[i - 1] as number))).toBe(1);
    }
    expect(path.slice(0, 2)).toEqual([site.x0, site.row + from]);
    expect(path.slice(-2)).toEqual([site.x1, site.row + from]);
  });

  it("offers the street with one link where the loop is too steep", () => {
    const [loop, west, east] = streetPaths(site, 0, 6);
    expect(loop).toEqual(streetPath(site, 0, 6));
    expect(west?.slice(0, 2)).toEqual([site.x0, 10]);
    expect(west?.slice(-2)).toEqual([site.x1, 16]);
    expect(east?.slice(0, 2)).toEqual([site.x0, 16]);
    expect(east?.slice(-2)).toEqual([site.x1, 10]);
  });

  it("hangs a street on its nearest open neighbour of the same side", () => {
    expect(parentStreet([0, 6, -6], 12)).toBe(6);
    expect(parentStreet([0, 6], -6)).toBe(0);
  });

  it("measures distance with diagonals as one step", () => {
    const rect = { x0: 5, y0: 5, x1: 6, y1: 6 };
    expect(distanceTo(5, 6, rect)).toBe(0);
    expect(distanceTo(3, 2, rect)).toBe(3);
    expect(distanceTo(9, 7, rect)).toBe(3);
  });
});
